'use client';

import {signature27Qa, signature30Enabled} from '@/lib/premium-release-flags';
import {useState, type FormEvent} from 'react';
import {Fuel, MapPin, Wrench} from 'lucide-react';
import type {AutoPoint} from '@/lib/auto-points';
import type {PricedStation} from '@/lib/fuel-price-source';
import {offerRoute,routeHandoffEvent} from '@/lib/route-handoff';
import {segmentMeters} from '@/lib/gps-tracking';
import {fuelSaving,fuelTypes} from '@/lib/signature28';
import {signatureRequest, ToolPanel, type Translate} from './signature27-tools';
import {EntryForm,field,type Ledger} from './signature28-ledger';
import RoadMapView from '../road-map';
import {FilterSelect} from '../filter-select';

type Coordinate = {latitude:number;longitude:number};
type FuelKind = typeof fuelTypes[number];
const noTrack: [] = [];

export function AutomotiveFinder({mode,accountId,ledger,t,money,navigate,smartDriveAvailable}:{mode:'fuel'|'service';accountId:string;
  ledger:Ledger;t:Translate;money:(bani:number)=>string;navigate:(tab:string)=>void|boolean|Promise<void|boolean>;smartDriveAvailable?:boolean}) {
  const [category,setCategory] = useState<'service'|'tyres'>('service');
  const [fuel,setFuel] = useState<FuelKind>('diesel');
  const [position,setPosition] = useState<Coordinate|null>(null);
  const [origin,setOrigin] = useState<Coordinate|null>(null);
  const [points,setPoints] = useState<PricedStation[]>([]);
  const [status,setStatus] = useState('');
  const [priceUnavailable,setPriceUnavailable] = useState(false);
  const [selectedId,setSelectedId] = useState('');
  const [litres,setLitres] = useState('');
  const [price,setPrice] = useState('');
  const [showMap,setShowMap] = useState(false);
  const labels = {'petrol-standard':t('Benzină standard','Standard petrol'),'petrol-premium':t('Benzină premium','Premium petrol'),
    'diesel-premium':t('Motorină premium','Premium diesel'),diesel:t('Motorină standard','Standard diesel'),e10:t('Benzină E10','E10 petrol'),e5:t('Benzină E5','E5 petrol'),lpg:'GPL / LPG',cng:'GNC / CNG'};
  const matchingGrade = ({'petrol-standard':'octane_95','petrol-premium':'octane_98','diesel-premium':'diesel:premium'})[fuel as 'petrol-standard'|'petrol-premium'|'diesel-premium'] ?? fuel;
  const visible = points.filter(point=>mode==='service' || !!point.providerQuote || point.fuels?.includes(matchingGrade) || !point.fuels?.length);
  const point = visible.find(item=>item.id===selectedId);
  const note = ledger.rows.filter(row=>row.kind==='fuel').find(row=>row.station===point?.id && row.fuel===fuel);
  const quote = point?.providerQuote ?? (note ? {price:note.price,updated:note.date+'T23:59:59Z',source:note.url} : undefined);
  const locked = status === 'loading';
  const roundedDist = (a:AutoPoint) => position ? (segmentMeters(position,a)/1000).toLocaleString(t('ro-RO','en-GB'),{maximumFractionDigits:1}) : '';
  const isFresh = quote && Date.now() - Date.parse(quote.updated) < 48*60*60*1000;
  const saving = quote && isFresh && +price>0 && +price<=100 && +litres>0 && +litres<=200
    ? fuelSaving(quote.price,+price,+litres) : null;

  function changeArea(next:Coordinate) {
    setOrigin(next);
    setPosition(null);
    setPoints([]);
    setSelectedId('');
    setShowMap(false);
    setStatus('');
  }

  function locate() {
    setStatus('locating');
    if (!navigator.geolocation) {setStatus('location');return;}
    navigator.geolocation.getCurrentPosition(({coords})=>{
      if (coords.accuracy>2000 || Math.abs(coords.latitude)>85) {setStatus('location');return;}
      changeArea({latitude:coords.latitude,longitude:coords.longitude});
    },()=>setStatus('location'),{timeout:10000});
  }

  function setStart(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const latitude = +field(form,'latitude');
    const longitude = +field(form,'longitude');
    if (field(form,'latitude').trim()&&field(form,'longitude').trim()&&Number.isFinite(latitude)&&Number.isFinite(longitude)&&Math.abs(latitude)<=85&&Math.abs(longitude)<=180)
      changeArea({latitude,longitude});
  }

  async function search() {
    if (!origin || locked) return;
    setPosition(origin);
    setPoints([]);
    setSelectedId('');
    setStatus('loading');
    setPriceUnavailable(false);
    try {
      const prices = mode==='fuel' ? await signatureRequest<PricedStation[]>(accountId,'signature28/fuel',
        {method:'POST',body:{...origin,fuel}}).catch(()=>{setPriceUnavailable(true);return [];}) : [];
      const result = prices.length ? prices : await signatureRequest<PricedStation[]>(accountId,'smartdrive/auto-points',
        {method:'POST',body:{...origin,category:mode==='fuel'?'fuel':category}});
      setPoints(result.slice().sort((a,b)=>segmentMeters(origin,a)-segmentMeters(origin,b)));
      setStatus('done');
    } catch {setStatus('provider');}
  }

  async function sendDestination(target:'travel'|'smartdrive', station:PricedStation) {
    const name=station.name ?? (mode==='fuel'?t('Stație de alimentare','Fuel station'):t('Service auto','Workshop'));
    const destination={latitude:station.latitude,longitude:station.longitude,name,details:station.address??''};
    const legacy=target==='travel' ? document.getElementById('signature27-travel') : null;
    if (!legacy && await navigate(target==='travel'?'AutoCare Travel':'Plan întreținere')===false) return;
    if (!offerRoute(target,accountId,destination)) return;
    window.dispatchEvent(new Event(routeHandoffEvent));
    legacy?.scrollIntoView({block:'start'});
  }

  return <ToolPanel id={'signature28-'+mode} title={mode==='fuel'?'AutoCare Fuel Finder':'AutoCare Service Finder'}
    icon={mode==='fuel'?<Fuel size={20}/>:<Wrench size={20}/>}>
    <p>{mode==='fuel'?t('Prețuri stații din AutoMetric.ro, unde sunt disponibile. Distanțele sunt în linie dreaptă.',
      'Station prices from AutoMetric.ro where available. Distances are straight-line distances.'):
      t('Locații din OpenStreetMap. Distanța afișată este în linie dreaptă.',
      'Locations from OpenStreetMap. Displayed distances are straight-line distances.')}</p>
    <div className="row"><button type="button" disabled={locked||status==='locating'} onClick={locate}><MapPin size={16}/> {t('Folosește locația mea','Use my location')}</button></div>
    <details><summary>{t('Introdu coordonatele','Enter coordinates')}</summary>
      <form className="ac-driver-form" onSubmit={setStart}>
        <label>{t('Latitudine','Latitude')}<input name="latitude" type="number" step="any" min="-85" max="85" required/></label>
        <label>{t('Longitudine','Longitude')}<input name="longitude" type="number" step="any" min="-180" max="180" required/></label>
        <button disabled={locked}>{t('Setează zona','Set search area')}</button>
      </form>
    </details>
    {origin && <p>{t('Zona de căutare','Search area')} · {origin.latitude.toFixed(5)}, {origin.longitude.toFixed(5)}</p>}
    {mode==='service' ? <label>{t('Specializare','Specialisation')}<FilterSelect value={category} disabled={locked} onChange={event=>{
      setCategory(event.target.value as 'service'|'tyres');setPoints([]);setStatus('');
    }}><option value="service">{t('Reparații auto','Vehicle repairs')}</option><option value="tyres">{t('Anvelope','Tyres')}</option></FilterSelect></label> :
      <label>{t('Carburant','Fuel')}<FilterSelect value={fuel} disabled={locked} onChange={event=>{setFuel(event.target.value as FuelKind);setPoints([]);setSelectedId('');setStatus('');}}>
        {fuelTypes.map(type=><option key={type} value={type}>{labels[type]}</option>)}
      </FilterSelect></label>}
    <button type="button" className="button primary" disabled={!origin||locked} onClick={search}>
      {locked?t('Se caută…','Searching…'):t('Caută în zonă','Search this area')}</button>
    {status==='location' && <p role="status">{t('Locația nu este disponibilă. Poți introduce coordonatele.','Location is unavailable. You can enter coordinates.')}</p>}
    {status==='provider' && <p role="status">{t('OpenStreetMap nu a răspuns momentan.','OpenStreetMap is temporarily unavailable.')}</p>}
    {status==='done'&&priceUnavailable&&<p role="status">{t('Sursa prețurilor este temporar indisponibilă. Poți consulta locațiile de pe hartă.','The price source is temporarily unavailable. You can still browse locations on the map.')}</p>}
    {status==='done' && !visible.length && <p role="status">{t('Nu există rezultate pentru filtrul ales.','No results match the selected filter.')}</p>}
    {visible.length>0 && <button type="button" aria-expanded={showMap} onClick={()=>setShowMap(value=>!value)}>
      {showMap?t('Ascunde harta','Hide map'):t('Arată harta','Show map')}</button>}
    {showMap && position && visible.length>0 && <div className="ac-finder-map" key={position.latitude+','+position.longitude}>
      <RoadMapView points={noTrack} active={false} english={t('ro','en')==='en'} initialArea={{...position,zoom:13}}
        autoPoints={visible} onAutoPoint={setSelectedId}/>
    </div>}
    <ul className="ac-driver-list ac-finder-results">{visible.slice(0,20).map(item=><li key={item.id}>
      <button type="button" aria-pressed={item.id===selectedId} onClick={()=>setSelectedId(item.id)}>
        {item.name ?? t('Locație fără nume','Unnamed location')} · {roundedDist(item)} km
      </button>
      {mode==='fuel' && !item.fuels?.length && <small>{t('Carburanți neconfirmați','Fuel grades unavailable')}</small>}
    </li>)}</ul>
    {point && <section className="stack" aria-label={point.name ?? t('Locație selectată','Selected location')}>
      <strong>{point.name ?? t('Locație selectată','Selected location')}</strong>
      {point.address && <span>{point.address}</span>}
      {point.hours && <span>{point.hours}</span>}
      <div className="row">
        {point.phone && <a href={'tel:'+point.phone}>{point.phone}</a>}
        {point.website && <a href={point.website} target="_blank" rel="noopener noreferrer">{t('Site','Website')}</a>}
        {!point.providerQuote && <a href={'https://www.openstreetmap.org/'+point.id} target="_blank" rel="noopener noreferrer">OpenStreetMap</a>}
        <a href={'https://www.google.com/maps/dir/?api=1&destination='+point.latitude+','+point.longitude}
          target="_blank" rel="noopener noreferrer">{t('Navighează','Get directions')}</a>
      </div>
      {smartDriveAvailable&&<button type="button" onClick={()=>void sendDestination('smartdrive',point)}>{t('Deschide în SmartDrive','Open in SmartDrive')}</button>}
      {mode==='fuel' && <>
        {(signature27Qa()||signature30Enabled('travel'))&&<button type="button" onClick={()=>void sendDestination('travel',point)}>{t('Planifică în AutoCare Travel','Plan in AutoCare Travel')}</button>}
        {quote ? <p>{quote.price} RON/L · <time dateTime={quote.updated}>{new Date(quote.updated).toLocaleString(t('ro-RO','en-GB'))}</time> · <a href={quote.source} target="_blank" rel="noopener noreferrer">
          {point.providerQuote?'AutoMetric.ro · CC BY 4.0':t('Observație personală · sursă','Personal observation · source')}</a> {isFresh?'':t('(preț vechi)','(outdated price)')}</p>
          :<p>{t('Niciun preț cu sursă salvată pentru acest carburant.','No sourced price has been saved for this fuel.')}</p>}
        {isFresh && <div className="ac-driver-form">
          <label>{t('Preț de comparație (RON/L)','Comparison price (RON/L)')}<input type="number" step=".01" min=".01" max="100" value={price} onChange={event=>setPrice(event.target.value)}/></label>
          <label>{t('Volum (litri)','Volume (litres)')}<input type="number" step=".1" min=".1" max="200" value={litres} onChange={event=>setLitres(event.target.value)}/></label>
          {saving!==null && <p>{saving>=0?t('Economie la pompă','Pump savings'):t('Cost suplimentar la pompă','Extra pump cost')} · {money(Math.abs(saving))}</p>}
        </div>}
        {!point.providerQuote && <EntryForm ledger={ledger} t={t} title={t('Adaugă preț observat','Add observed price')} onSave={form=>({kind:'fuel',date:field(form,'date'),station:point.id,
          fuel,price:+field(form,'price'),url:field(form,'url')})}>
          <label>{t('Preț observat (RON/L)','Observed price (RON/L)')}<input name="price" type="number" min=".01" max="100" step=".01" required/></label>
          <label>{t('Sursa prețului (HTTPS)','Price source (HTTPS)')}<input name="url" type="url" required/></label>
        </EntryForm>}
        {note && !point.providerQuote && <button type="button" disabled={ledger.busy} onClick={()=>{
          if (window.confirm(t('Ștergi această observație de preț?','Delete this price observation?'))) void ledger.remove(note.id);
        }}>{t('Șterge observația','Delete observation')}</button>}
      </>}
      {mode==='service' && <p>{t('Recenziile nu sunt disponibile din sursa de hartă.','Reviews are unavailable from the map source.')}</p>}
    </section>}
    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>
  </ToolPanel>;
}
