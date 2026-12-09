import {z} from 'zod';
import {date} from './validation';

export const fuelTypes = ['petrol-standard', 'petrol-premium', 'e10', 'e5', 'diesel', 'diesel-premium', 'lpg', 'cng'] as const;
const sourceUrl = z.url({protocol: /^https$/}).max(500).refine(raw => {
  const url = new URL(raw);
  return !url.username && !url.password;
});
const readingContext = z.enum(['resting', 'running', 'unknown']);
const amount = z.number().positive().max(10000000).finite();
const obdCode = z.string().regex(/^[PCBU][0-3][0-9A-F]{3}$/);
const diagnostics = z.object({
  kind: z.literal('obd'), date,
  codes: z.array(obdCode).max(30).refine(values => new Set(values).size === values.length),
  voltage: z.number().min(1).max(35).nullable(),
  rpm: z.number().int().min(0).max(16384).nullable(),
  coolant: z.number().min(-40).max(215).nullable(),
  speed: z.number().int().min(0).max(255).optional(),
  load: z.number().min(0).max(100).optional(),
  source: z.enum(['adapter-export', 'workshop-report', 'adapter-live']),
}).strict().refine(value => value.codes.length || value.voltage !== null || value.rpm !== null || value.coolant !== null || value.speed !== undefined || value.load !== undefined);

export const signatureEntry = z.discriminatedUnion('kind', [
  z.object({kind:z.literal('market'), date, price:amount, currency:z.enum(['RON','EUR']),
    year:z.number().int().min(1900).max(2100), mileage:z.number().int().min(0).max(3000000),
    engine:z.string().trim().min(1).max(100).optional(),url:sourceUrl}).strict(),
  z.object({kind:z.literal('fuel'), date, station:z.string().regex(/^(?:(node|way|relation)\/[1-9]\d{0,15}|autometric\/[A-Za-z0-9_-]{1,48})$/),
    fuel:z.enum(fuelTypes), price:z.number().positive().max(100), url:sourceUrl}).strict(),
  z.object({kind:z.literal('recall'), date, campaign:z.string().trim().min(3).max(100),
    resolution:z.enum(['confirmed','booked','completed']), url:sourceUrl}).strict(),
  z.object({kind:z.literal('battery'), date, voltage:z.number().min(1).max(35), context:readingContext}).strict(),
  z.object({kind:z.literal('tyre'), date, position:z.enum(['front-left','front-right','rear-left','rear-right']),
    depth:z.number().min(0).max(30), mileage:z.number().int().min(0).max(3000000)}).strict(),
  diagnostics,
]);
export type SignatureEntry = z.infer<typeof signatureEntry>;
export type StoredSignatureEntry = SignatureEntry & {id:string; vehicleId:string; recordedAt:string};

export function officialRecallReference(raw: string) {
  const host = new URL(raw).hostname.toLowerCase();
  return ['nhtsa.gov', 'rarom.ro', 'ec.europa.eu'].some(domain => host === domain || host.endsWith('.' + domain));
}

export const marketYearWindows = [0,1] as const;
export const marketMileageWindows = [15000,30000] as const;
export function estimateMarket<T extends Extract<SignatureEntry,{kind:'market'}>>(entries: T[], vehicle: {year:number; odometer:number;engine?:string|null}, currency: 'RON'|'EUR',
  options:{yearWindow?:typeof marketYearWindows[number];mileageWindow?:typeof marketMileageWindows[number];engineOnly?:boolean}={}) {
  const mileageTolerance = options.mileageWindow ?? Math.max(30000, Math.round(vehicle.odometer * .25));
  const engineKey=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]/g,'');
  const candidates = entries.filter(row => row.currency === currency && Math.abs(row.year - vehicle.year) <= (options.yearWindow??1) &&
    Math.abs(row.mileage - vehicle.odometer) <= mileageTolerance &&
    (!options.engineOnly || Boolean(row.engine && vehicle.engine && engineKey(row.engine)===engineKey(vehicle.engine))))
    .sort((a,b) => b.date.localeCompare(a.date));
  const getRange = (rows: typeof candidates) => {
    const pricesByListing = new Map<string, number>();
    for (const row of rows) {
      const url = new URL(row.url);
      url.hash = '';
      for (const key of [...url.searchParams.keys()]) {
        if (/^(utm_.+|fbclid|gclid)$/i.test(key)) url.searchParams.delete(key);
      }
      url.searchParams.sort();
      if (!pricesByListing.has(url.href)) pricesByListing.set(url.href, row.price);
    }
    const prices = [...pricesByListing.values()].sort((a,b) => a-b);
    if (prices.length < 3) return null;
    const middle = Math.floor(prices.length / 2);
    return {prices,count:prices.length, low:prices[0], high:prices.at(-1)!, median:prices.length % 2 ? prices[middle] : (prices[middle - 1] + prices[middle]) / 2};
  };
  const months = [...new Set(candidates.map(row => row.date.slice(0,7)))];
  const history = months.flatMap(month => {
    const range = getRange(candidates.filter(row => row.date.startsWith(month)));
    return range ? [{month,...range}] : [];
  });
  const latest = history[0];
  const earliest = history.at(-1);
  return {candidates, history, latest, changePercent: latest && earliest && latest !== earliest
    ? (latest.median / earliest.median - 1) * 100 : null};
}

export function batteryAnomaly(voltage: number, readings: number[]) {
  if (readings.length < 3) return false;
  const sorted = readings.slice().sort((a,b) => a-b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  return Math.abs(voltage - median) >= .5;
}

export function fuelSaving(price: number, reference: number, litres: number) {
  return Math.round((reference - price) * litres * 100);
}

export function obdSystem(code: string) {
  return ({P:'powertrain', C:'chassis', B:'body', U:'network'} as const)[code[0] as 'P'|'C'|'B'|'U'];
}
