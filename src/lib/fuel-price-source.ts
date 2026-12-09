import {z} from 'zod';
import type {AutoPoint,FinderRadius} from './auto-points';
import {segmentMeters} from './gps-tracking';
import {fuelTypes} from './signature28';

const datasetOrigin = 'https://www.autometric.ro';
const dataset = datasetOrigin + '/data/exports/latest.json';
export const fuelProviderGrades = {
  'petrol-standard':'benzina-standard',
  'petrol-premium':'benzina-premium',
  'diesel':'motorina-standard',
  'diesel-premium':'motorina-premium',
  'lpg':'gpl',
} as const;
export type FinderFuel = typeof fuelTypes[number];
const rowSchema = z.object({
  station_id:z.string().regex(/^[A-Za-z0-9_-]{1,48}$/),
  brand:z.string().trim().max(160),network:z.string().trim().max(160),
  city:z.string().trim().max(130),address:z.string().trim().max(200).nullable(),
  lat:z.coerce.number().min(43.5).max(48.5),
  lng:z.coerce.number().min(20).max(30),
  fuel_slug:z.enum(Object.values(fuelProviderGrades)),
  unit:z.literal('L'),
  last_updated:z.iso.datetime({offset:true}),
  price_ron_per_unit:z.number().positive().max(100),
});
type PriceRow = z.infer<typeof rowSchema>;
export type PricedStation = AutoPoint & {providerQuote?: {price:number;updated:string;source:string}};
type Coordinate = {latitude:number;longitude:number};

export function parseFuelDataset(data:unknown) {
  const format = z.object({rows:z.array(z.unknown()).max(30000)});
  return format.parse(data).rows.flatMap(row=>{
    const value=rowSchema.safeParse(row);
    return value.success?[value.data]:[];
  });
}

export function nearbyPriceStations(rows:PriceRow[],coordinate:Coordinate,fuel:FinderFuel,now=Date.now(),radius?:FinderRadius):PricedStation[] {
  const code=fuelProviderGrades[fuel as keyof typeof fuelProviderGrades];
  if (!code) return [];
  const stations=new Map<string, PriceRow>();
  const near=rows.filter(row=>row.fuel_slug===code && Date.parse(row.last_updated)<=now+60000)
    .map(row=>({row,distance:segmentMeters(coordinate,{latitude:row.lat,longitude:row.lng})}))
    .filter(item=>item.distance<=(radius?radius*1000:8000))
    .sort((a,b)=>a.distance-b.distance || Date.parse(b.row.last_updated)-Date.parse(a.row.last_updated));
  for (const {row} of near) {
    const previous=stations.get(row.station_id);
    if (!previous || Date.parse(row.last_updated)>Date.parse(previous.last_updated)) stations.set(row.station_id,row);
  }
  return [...stations.values()].slice(0,20).map(row=>({
    id:'autometric/'+row.station_id,latitude:row.lat,longitude:row.lng,category:'fuel',
    name:[row.network,row.brand].filter(Boolean).join(' · ') || null,address:[row.address,row.city].filter(Boolean).join(', '),
    fuels:[fuel],providerQuote:{price:row.price_ron_per_unit,updated:row.last_updated,source:datasetOrigin+'/preturi-carburanti'},
  }));
}

let cached:{rows:PriceRow[]; expiresAt:number}|null=null;
let loading:Promise<PriceRow[]>|null=null;

async function fetchFuelRows() {
  const response=await fetch(dataset,{signal:AbortSignal.timeout(8000),redirect:'error',cache:'no-store'});
  if (!response.ok || !response.body) throw new Error('Fuel price source unavailable');
  const reader=response.body.getReader();
  const decoder=new TextDecoder();
  let total=0;
  let json='';
  try{
    while (true) {
      const result=await reader.read();
      if (result.done) break;
      total+=result.value.byteLength;
      if (total>7_000_000) throw new Error('Fuel dataset size exceeded');
      json+=decoder.decode(result.value,{stream:true});
    }
    const rows=parseFuelDataset(JSON.parse(json+decoder.decode()));
    cached={rows,expiresAt:Date.now()+300000};
    return rows;
  } finally {await reader.cancel().catch(()=>{});}
}

export async function publishedFuelPrices(coordinate:Coordinate,fuel:FinderFuel,radius?:FinderRadius) {
  if (!(fuel in fuelProviderGrades) || coordinate.latitude<42.5 || coordinate.latitude>49.5 ||
      coordinate.longitude<18.5 || coordinate.longitude>31.5) return [];
  if (!cached || cached.expiresAt<=Date.now()) {
    loading??=fetchFuelRows().finally(()=>{loading=null;});
    return nearbyPriceStations(await loading,coordinate,fuel,Date.now(),radius);
  }
  return nearbyPriceStations(cached.rows,coordinate,fuel,Date.now(),radius);
}
