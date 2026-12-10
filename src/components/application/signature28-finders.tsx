'use client';

import {useCallback,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {ChevronDown, SlidersHorizontal, Fuel, MapPin, Navigation, ParkingCircle, Crosshair, Phone, Search, Star, Wrench, X} from 'lucide-react';
import {signature27Qa, signature30Enabled} from '@/lib/premium-release-flags';
import {defaultAutoPointsArea,finderRadii,type AutoPoint, type FinderRadius, type FinderService, type MapArea} from '@/lib/auto-points';
import type {PricedStation} from '@/lib/fuel-price-source';
import {offerRoute,routeHandoffEvent} from '@/lib/route-handoff';
import type {Coordinate,DrivingRoute} from '@/lib/road-navigation';
import {segmentMeters,type GPSFix} from '@/lib/gps-tracking';
import {fuelTypes} from '@/lib/signature28';
import {ToolPanel,type Translate} from './signature27-tools';
import {signatureRequest} from './signature-request';
import {LocationPicker,locationMapArea,resolvePickedPlace,type ChosenLocation} from './location-picker';
import {EntryForm,field,type Ledger} from './signature28-ledger';
import RoadMapView from '../road-map';
import './signature33.css';
import {FilterSelect} from '../filter-select';
import {finderTabs,type FinderMode} from '@/lib/workspace';
import {groupFinderPins} from '@/lib/finder-map';
import {SmartParkingQa,type ParkingSpot} from './smart-parking-qa';
import './unified-finder.css';
import {SignatureDialog} from '../signature-form';

type FuelKind = typeof fuelTypes[number];
type Speciality = FinderService|'tyres';
const emptyTrack: GPSFix[] = [];
const fuelTags:Record<FuelKind,string> = {
  'petrol-standard':'octane_95','petrol-premium':'octane_98','diesel-premium':'diesel:premium',
  diesel:'diesel',e10:'e10',e5:'e5',lpg:'lpg',cng:'cng',
};
const priceAge = 48*60*60*1000;
const initialFinderArea={...defaultAutoPointsArea,zoom:8};
const mapZoom:Record<FinderRadius,number> = {5:12,10:11,25:10,50:9,100:8};

function freshPrice(point:PricedStation) {
  const stamp=Date.parse(point.providerQuote?.updated??'');
  return stamp<=Date.now()+60_000&&Date.now()-stamp<priceAge ? point.providerQuote?.price??Infinity : Infinity;
}

export function AutomotiveFinder({mode,accountId,ledger,t,money,navigate,smartDriveAvailable,unified}:{mode:FinderMode;accountId:string;
  unified?:{modes:FinderMode[];onMode:(mode:FinderMode)=>void;language:'ro'|'en';vehicleOptions:ReactNode;canSavePrice:boolean};
  ledger:Ledger;t:Translate;money:(bani:number)=>string;navigate:(tab:string)=>void|boolean|Promise<void|boolean>;smartDriveAvailable?:boolean}) {
  const [category,setCategory]=useState<Speciality>('general');
  const [fuel,setFuel]=useState<FuelKind>('diesel');
  const [zoom,setZoom]=useState(initialFinderArea.zoom);
  const updateZoom=useCallback((area:MapArea)=>setZoom(area.zoom),[]);
  const [cameraTarget,setCameraTarget]=useState<MapArea>();
  const [spot,setSpot]=useState<ParkingSpot|null>(null);
  const [picking,setPicking]=useState(false);
  const [resolving,setResolving]=useState(false);
  const pickRequest=useRef<AbortController|null>(null);
  useEffect(()=>{
    return ()=>{
      pickRequest.current?.abort();
      pickRequest.current=null;
    };
  },[mode]);
  const [resultMode,setResultMode]=useState<FinderMode>(mode);
  const [refreshVersion,setRefreshVersion]=useState(0);
  const [radius,setRadius]=useState<FinderRadius>(10);
  const [origin,setOrigin]=useState<ChosenLocation|null>(null);
  const [points,setPoints]=useState<PricedStation[]>([]);
  const [status,setStatus]=useState<'idle'|'loading'|'done'|'provider'>('idle');
  const [priceUnavailable,setPriceUnavailable]=useState(false);
  const [selectedId,setSelectedId]=useState('');
  const [litres,setLitres]=useState('');
  const [previewRoute,setPreviewRoute]=useState<DrivingRoute|null>(null);
  const [routeStatus,setRouteStatus]=useState<'idle'|'loading'|'unavailable'|'none'>('idle');
  const previewRequest=useRef<AbortController|null>(null);
  useEffect(()=>()=>previewRequest.current?.abort(),[]);
  const [sort,setSort]=useState<'distance'|'price'>('distance');
  const [expanded,setExpanded]=useState(mode==='parking');
  const sheetRef=useRef<HTMLElement>(null);
  const listRef=useRef<HTMLUListElement>(null);
  const selectedRef=useRef<HTMLLIElement>(null);
  const [filterOpen,setFilterOpen]=useState(false);
  const [nameFilter,setNameFilter]=useState('');
  const [savedOnly,setSavedOnly]=useState(false);
  const [favoriteIds,setFavoriteIds]=useState<string[]>([]);
  const favoriteKey='autocare-finder-favorites:'+accountId+':'+mode;
  useEffect(()=>{
    try{
      const data:unknown=JSON.parse(localStorage.getItem(favoriteKey)??'[]');
      setFavoriteIds(Array.isArray(data)?data.filter((id):id is string=>typeof id==='string').slice(0,40):[]);
    }catch{setFavoriteIds([]);}
  },[favoriteKey]);

  const locale=t('ro-RO','en-GB');
  const fuelLabels={'petrol-standard':t('Benzină standard','Standard petrol'),'petrol-premium':t('Benzină premium','Premium petrol'),
    'diesel-premium':t('Motorină premium','Premium diesel'),diesel:t('Motorină standard','Standard diesel'),e10:t('Benzină E10','E10 petrol'),e5:t('Benzină E5','E5 petrol'),lpg:'GPL / LPG',cng:'GNC / CNG'};
  const serviceLabels=useMemo<Record<Speciality,string>>(()=>({general:t('Service general','General repair'),mechanic:t('Mecanică','Mechanical repairs'),
    electrical:t('Electrică','Electrical'),diagnostics:t('Diagnoză','Diagnostics'),tyres:t('Vulcanizare','Tyre service'),
    inspection:t('ITP','Vehicle inspection'),body:t('Tinichigerie','Bodywork'),climate:t('Climatizare','Air conditioning')}),[t]);
  const dist=useCallback((point:AutoPoint)=>origin?segmentMeters(origin,point)/1000:0,[origin]);
  const formattedDistance=(point:AutoPoint)=>dist(point).toLocaleString(locale,{maximumFractionDigits:1})+' km';
  const visible=useMemo(()=>{
    const normalized=(value:string)=>value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
    const searchTerms=normalized(nameFilter.trim()).split(/\s+/).filter(Boolean);
    return (mode===resultMode&&mode!=='parking'?points:[]).filter(point=>dist(point)<=radius&&
      (!savedOnly||favoriteIds.includes(point.id))&&
      searchTerms.every(term=>normalized([point.name,point.address,...(point.services??[]).map(type=>serviceLabels[type]),
        point.category==='tyres'?serviceLabels.tyres:''].filter(Boolean).join(' ')).includes(term))&&
      (mode==='service'||point.providerQuote||point.fuels?.includes(fuelTags[fuel])||!point.fuels?.length))
      .sort((a,b)=>(sort==='price'&&mode==='fuel'?freshPrice(a)-freshPrice(b)||0:0)||dist(a)-dist(b));
  },[dist,favoriteIds,fuel,mode,nameFilter,points,radius,resultMode,savedOnly,serviceLabels,sort]);
  const priced=mode==='fuel'?visible.map(freshPrice).filter(Number.isFinite):[];
  const lowestPrice=priced.length?Math.min(...priced):Infinity;
  const highestPrice=priced.length?Math.max(...priced):Infinity;
  const nearest=visible.reduce<PricedStation|undefined>((best,item)=>!best||dist(item)<dist(best)?item:best,undefined);
  const cheapest=visible.find(item=>Number.isFinite(lowestPrice)&&freshPrice(item)===lowestPrice);
  const markers=useMemo(()=>{
    const pins:AutoPoint[]=visible.map(item=>({...item,mapSelected:item.id===selectedId,
      mapLabel:(item.id===selectedId||item===nearest||item===cheapest)&&Number.isFinite(freshPrice(item))&&item.providerQuote
        ?item.providerQuote.price.toLocaleString(locale,{minimumFractionDigits:2})+' RON':undefined}));
    if(mode==='parking'&&spot)pins.push({...spot,id:'parked-vehicle',category:'parking',name:t('Vehicul parcat','Parked vehicle'),mapSelected:true});
    if(origin)pins.push({...origin,id:'finder-origin',category:mode,name:origin.name,mapOrigin:true});
    return pins;
  },[cheapest,locale,mode,nearest,origin,selectedId,spot,t,visible]);
  const unifiedMap=!!unified;
  const clustered=useMemo(()=>unifiedMap?groupFinderPins(markers,zoom,t('Locații grupate','Grouped locations')):markers,[markers,t,unifiedMap,zoom]);
  const point=visible.find(item=>item.id===selectedId);
  const note=ledger.rows.find(row=>row.kind==='fuel'&&row.station===point?.id&&row.fuel===fuel);
  const quote=point?.providerQuote;
  const isFresh=point&&Number.isFinite(freshPrice(point));
  const total=quote&&isFresh&&+litres>0&&+litres<=200?money(Math.round(quote.price*(+litres)*100)):null;
  const savings=total&&quote?.price===lowestPrice&&highestPrice>lowestPrice
    ?money(Math.round((highestPrice-lowestPrice)*Number(litres)*100)):null;
  const locked=status==='loading'&&mode===resultMode;

  useEffect(()=>{
    const list=listRef.current;
    const selected=selectedRef.current;
    if(!list||!selected)return;
    const offset=selected.getBoundingClientRect().top-list.getBoundingClientRect().top;
    if(offset<0||offset+selected.offsetHeight>list.clientHeight){
      list.scrollTop+=offset;
    }
  },[selectedId,expanded]);

  function toggleFavorite(id:string) {
    const next=favoriteIds.includes(id)?favoriteIds.filter(value=>value!==id):[id,...favoriteIds].slice(0,40);
    try{localStorage.setItem(favoriteKey,JSON.stringify(next));setFavoriteIds(next);}catch{/* Persistence remains optional. */}
  }

  function selectPoint(id:string) {
    previewRequest.current?.abort();
    previewRequest.current=null;
    setPreviewRoute(null);
    setRouteStatus('idle');
    setSelectedId(id);
    if(sheetRef.current)sheetRef.current.scrollTop=0;
    if(id&&unified)setExpanded(true);
  }

  async function showRoute(station:PricedStation) {
    if(!origin||previewRequest.current)return;
    const controller=new AbortController();
    previewRequest.current=controller;
    setRouteStatus('loading');
    setPreviewRoute(null);
    try {
      const [route]=await signatureRequest<DrivingRoute[]>(accountId,'smartdrive/directions',{
        method:'POST',signal:controller.signal,body:{
          start:{latitude:origin.latitude,longitude:origin.longitude},
          end:{latitude:station.latitude,longitude:station.longitude},accuracy:origin.accuracy??0,
        },
      });
      if(!controller.signal.aborted){
        setPreviewRoute(route??null);
        setRouteStatus(route?'idle':'none');
      }
    } catch (error) {
      if(!controller.signal.aborted)setRouteStatus(error instanceof Error&&error.message==='422'?'none':'unavailable');
    } finally {
      if(previewRequest.current===controller)previewRequest.current=null;
    }
  }

  function openPoint(item:PricedStation){
    selectPoint(item.id);
    if(unified&&mode==='service'&&origin&&(origin.accuracy??0)<=500)void showRoute(item);
  }

  useEffect(()=>{
    previewRequest.current?.abort();
    previewRequest.current=null;
    setPreviewRoute(null);
    setRouteStatus('idle');
    setSelectedId('');
    setResultMode(mode);
    setPoints([]);
    setPriceUnavailable(false);
    if(!origin||mode==='parking'){
      setStatus('idle');
      return;
    }
    const controller=new AbortController();
    const signal=controller.signal;
    setStatus('loading');
    async function load(zone:ChosenLocation) {
      try {
        const coordinate={latitude:zone.latitude,longitude:zone.longitude,radius};
        const prices=mode==='fuel'?await signatureRequest<PricedStation[]>(accountId,'signature28/fuel',
          {method:'POST',signal,body:{...coordinate,fuel}}).catch(()=>{
            if(!signal.aborted)setPriceUnavailable(true);
            return [];
          }):[];
        if(signal.aborted)return;
        const result=prices.length?prices:await signatureRequest<PricedStation[]>(accountId,'smartdrive/auto-points',
          {method:'POST',signal,body:{...coordinate,category:mode==='fuel'?'fuel':category==='tyres'?'tyres':'service',
            ...(mode==='service'&&category!=='tyres'?{speciality:category}:{})}});
        if(!signal.aborted){setPoints(result);setStatus('done');}
      }catch{if(!signal.aborted)setStatus('provider');}
    }
    void load(origin);
    return ()=>controller.abort();
  },[accountId,category,fuel,mode,origin,radius,refreshVersion]);

  function search(){setRefreshVersion(value=>value+1);}

  function changeZone(zone:ChosenLocation){
    pickRequest.current?.abort();
    pickRequest.current=null;
    setPicking(false);
    setResolving(false);
    setOrigin(zone);
    setNameFilter('');
    setSavedOnly(false);
    setCameraTarget(locationMapArea(zone,mapZoom[radius]));
  }

  async function pickZone(point:Coordinate){
    pickRequest.current?.abort();
    const controller=new AbortController();
    pickRequest.current=controller;
    setResolving(true);
    const zone=await resolvePickedPlace(accountId,point,t,controller.signal);
    if(!controller.signal.aborted)changeZone(zone);
  }

  function changeMode(next:FinderMode){
    setPicking(false);
    setResolving(false);
    setNameFilter('');
    setSavedOnly(false);
    setFilterOpen(false);
    setExpanded(next==='parking');
    unified?.onMode(next);
  }

  function name(item:PricedStation) {
    return item.name??(mode==='fuel'?t('Stație fără nume','Unnamed station'):t('Service fără nume','Unnamed workshop'));
  }

  async function sendDestination(target:'travel'|'smartdrive', station:PricedStation) {
    const destination={latitude:station.latitude,longitude:station.longitude,name:name(station),details:station.address??''};
    const legacy=target==='travel'?document.getElementById('signature27-travel'):null;
    if(!legacy&&await navigate(target==='travel'?'AutoCare Travel':'Plan întreținere')===false)return;
    if(!offerRoute(target,accountId,destination))return;
    window.dispatchEvent(new Event(routeHandoffEvent));
    legacy?.scrollIntoView({block:'start'});
  }

  const service = mode==='service';
  const parking=mode==='parking';
  const categoryIcons={fuel:Fuel,service:Wrench,parking:ParkingCircle};
  const categoryLabels={fuel:t('Alimentare','Fuel'),service:t('Service-uri','Workshops'),parking:t('Parcare','Parking')};
  const tools=<div className="ac-discovery-toolbar"><LocationPicker compact accountId={accountId} t={t} label={t('Zonă de căutare','Search area')} value={origin}
        onChange={changeZone} mapPicker={unified?{open:picking,onToggle:()=>{
          pickRequest.current?.abort();setResolving(false);setPicking(value=>!value);
        }}:undefined}/>
        <div className="ac-v34-finder-command"><button type="button" onClick={()=>setFilterOpen(true)} aria-label={t('Filtre și sortare','Filters and sorting')}><SlidersHorizontal size={17}/> {radius} km</button>
          <button type="button" className="primary" data-retry={status==='provider'} disabled={!origin||locked} onClick={search}>
            <Search size={16}/> {locked?t('Se caută…','Searching…'):t('Caută în zonă','Search area')}
          </button></div>
      </div>;
  const map=<div className="ac-discovery-map ac-finder-map" id="finder-map">
          <RoadMapView points={emptyTrack} active={false} english={locale==='en-GB'}
            initialArea={initialFinderArea} cameraTarget={cameraTarget} onAreaChange={updateZoom}
            onDestination={picking&&!parking?zone=>void pickZone(zone):undefined}
            autoPoints={clustered} plannedRoute={point?previewRoute?.geometry.coordinates:undefined}
            onAutoPoint={id=>{
              if(id==='finder-origin')return;
              if(id==='parked-vehicle'){setExpanded(true);return;}
              const cluster=clustered.find(pin=>pin.id===id&&pin.mapCount);
              if(cluster){setCameraTarget(locationMapArea(cluster,Math.min(zoom+2,18)));return;}
              const item=visible.find(point=>point.id===id);
              if(item)openPoint(item);
            }}/>
          {picking&&!parking&&<span className="rg-finder-picking" role="status">{resolving?t('Se identifică zona…','Finding the area…'):t('Atinge harta pentru a alege zona','Tap the map to choose an area')}</span>}
          {(origin||parking&&spot)&&<button className="rg-finder-recenter" type="button" aria-label={t('Recentrează harta','Recenter map')}
            onClick={()=>parking&&spot?setCameraTarget(locationMapArea(spot,17)):origin&&setCameraTarget(locationMapArea(origin,mapZoom[radius]))}>
            <Crosshair size={19} aria-hidden="true"/>
          </button>}
        </div>;
  const results=<section className="ac-discovery-sheet" data-expanded={expanded} data-selected={!!point}>
          <div className="ac-discovery-grip" aria-hidden="true"/>
          <header><div><h4>{mode==='fuel'?t('Stații în apropiere','Nearby stations'):t('Service-uri în apropiere','Nearby workshops')}</h4>
            <small>{origin?origin.name+' · '+radius+' km':t('Alege zona pentru căutare','Choose a search area')}</small>
            {status==='done'&&<small> · {visible.length} {t('rezultate','results')}</small>}
            {status==='loading'&&<small role="status"> · {t('Se caută…','Searching…')}</small>}</div>
            <button type="button" className="ac-discovery-expand" aria-expanded={expanded}
              onClick={()=>setExpanded(!expanded)}><ChevronDown size={16}/> {expanded?t('Restrânge','Collapse'):t('Extinde lista','Expand list')}</button>
            {expanded&&<button type="button" className="ac-discovery-map-shortcut" aria-controls="finder-map"
              onClick={()=>{setExpanded(false);document.getElementById('finder-map')?.scrollIntoView({block:'start'});}}>
              {t('Hartă','Map')}</button>}
          </header>
          <div className="rg-atlas-messages" aria-live="polite">
      {status==='provider'&&<p role="status">{t('Harta locațiilor este temporar indisponibilă.','Location data is temporarily unavailable.')}</p>}
      {status==='done'&&priceUnavailable&&<p role="status">{t('Prețurile sunt temporar indisponibile. Poți consulta locațiile de pe hartă.','Prices are temporarily unavailable. You can still browse locations on the map.')}</p>}
      {status==='done'&&!visible.length&&<p role="status">{t('Nu există rezultate confirmate pentru acest filtru și această zonă.','There are no confirmed results for this filter and area.')}</p>}
          </div>
          {point&&<section className="ac-finder-place" aria-label={name(point)}>
        <header><MapPin size={20}/><div><h4>{name(point)}</h4><small>{point.address??t('Adresă nepublicată','Address unavailable')} · {formattedDistance(point)}</small></div>
          <button type="button" className="rg-atlas-close" aria-label={t('Închide detaliile','Close details')} onClick={()=>selectPoint('')}><X size={17}/></button>
        </header>
        {point.hours&&<p>{point.hours}</p>}
        <div className="ac-finder-inline">
          <button type="button" aria-pressed={favoriteIds.includes(point.id)} onClick={()=>toggleFavorite(point.id)}>
            <Star size={16}/> {t('Favorite','Favourites')}</button>
          {point.phone&&<a href={'tel:'+point.phone}><Phone size={16}/> {t('Sună','Call')} · {point.phone}</a>}
          {point.website&&<a href={point.website} target="_blank" rel="noopener noreferrer">{t('Site','Website')}</a>}
          <a href={'https://www.google.com/maps/dir/?api=1&destination='+point.latitude+','+point.longitude}
            target="_blank" rel="noopener noreferrer"><Navigation size={16}/> {t('Navighează','Get directions')}</a>
          {smartDriveAvailable&&<button type="button" onClick={()=>void sendDestination('smartdrive',point)}>SmartDrive</button>}
          <button type="button" disabled={routeStatus==='loading'||(origin?.accuracy??0)>500} onClick={()=>void showRoute(point)}>
            {routeStatus==='loading'?t('Se calculează…','Planning…'):t('Previzualizează traseul','Preview route')}
          </button>
          {(signature27Qa()||signature30Enabled('travel'))&&<button type="button" onClick={()=>void sendDestination('travel',point)}>{t('Planifică în Travel','Plan in Travel')}</button>}
        </div>
        {routeStatus==='unavailable'&&<small role="status">{t('Rutarea este temporar indisponibilă.','Routing is temporarily unavailable.')}</small>}
        {routeStatus==='none'&&<small role="status">{t('Nu există traseu auto între locații.','No driving route connects these places.')}</small>}
        {previewRoute&&<small role="status">{(previewRoute.distance/1000).toLocaleString(locale,{maximumFractionDigits:1})} km · {Math.ceil(previewRoute.duration/60)} min · {t('De la zona aleasă','From the selected area')}</small>}
        {mode==='fuel'&&<>
          {quote?<p>{quote.price.toLocaleString(locale,{minimumFractionDigits:2})} RON/L · <time dateTime={quote.updated}>{new Date(quote.updated).toLocaleString(locale)}</time> ·
            {' '}<a href={quote.source} target="_blank" rel="noopener noreferrer">AutoMetric.ro · CC BY 4.0</a>{!isFresh&&' · '+t('Preț vechi','Outdated price')}</p>
            :<p>{t('Prețul actual nu este disponibil pentru acest carburant.','A current price is unavailable for this fuel.')}</p>}
          {isFresh&&<details><summary>{t('Estimează alimentarea','Estimate refuelling')}</summary>
            <label>{t('Cantitate (litri)','Quantity (litres)')}<input type="number" step=".1" min=".1" max="200" value={litres} onChange={event=>setLitres(event.target.value)}/></label>
            {total&&<p>{t('Cost estimat','Estimated cost')} · <strong>{total}</strong></p>}
            {savings&&<p>{t('Economie față de cel mai mare preț recent din rezultate, înainte de costul deplasării','Savings versus the highest recent price in these results, before travel costs')} · <strong>{savings}</strong></p>}
          </details>}
          {note?.kind==='fuel'&&<p>{t('Observație personală','Personal observation')} · {note.price} RON/L · {note.date} ·
            {' '}<a href={note.url} target="_blank" rel="noopener noreferrer">{t('Sursă','Source')}</a></p>}
          {!quote&&(!unified||unified.canSavePrice)&&<EntryForm ledger={ledger} t={t} title={t('Adaugă preț observat','Add observed price')}
            onSave={form=>({kind:'fuel',date:field(form,'date'),station:point.id,fuel,price:+field(form,'price'),url:field(form,'url')})}>
            <label>{t('Preț observat (RON/L)','Observed price (RON/L)')}<input name="price" type="number" min=".01" max="100" step=".01" required/></label>
            <label>{t('Sursa prețului (HTTPS)','Price source (HTTPS)')}<input name="url" type="url" required/></label>
          </EntryForm>}
          {note&&!quote&&<button type="button" disabled={ledger.busy} onClick={()=>{
            if(window.confirm(t('Ștergi această observație de preț?','Delete this price observation?')))void ledger.remove(note.id);
          }}>{t('Șterge observația','Delete observation')}</button>}
        </>}
      </section>}
          {status==='done'&&<div className="ac-discovery-list-tools">
            <label>{t('Filtrează după nume, adresă sau specializare','Filter by name, address or specialty')}
              <input type="search" value={nameFilter} onChange={event=>{setNameFilter(event.target.value);selectPoint('');}}/></label>
            <button type="button" aria-pressed={savedOnly} onClick={()=>{setSavedOnly(!savedOnly);selectPoint('');}}><Star size={16}/> {t('Favorite','Favourites')}</button>
          </div>}
          <ul ref={listRef} className="ac-finder-results-list" aria-label={t('Locații găsite','Locations found')}>
            {visible.map(item=><li key={item.id} ref={item.id===selectedId?selectedRef:undefined}>
              <button type="button" aria-pressed={item.id===selectedId} onClick={()=>openPoint(item)}>
                <span className="ac-discovery-result-icon">{mode==='fuel'?<Fuel size={18}/>:<Wrench size={18}/>}</span>
                <span className="ac-discovery-result-copy"><strong>{name(item)}</strong>
                  <small>{item.address??t('Adresă nepublicată','Address unavailable')} · {formattedDistance(item)}</small>
                  {mode==='service'&&item.services?.length? <small>{item.services.map(type=>serviceLabels[type]).join(' · ')}</small> : null}
                  {mode==='service'&&item.category==='tyres'&&<small>{serviceLabels.tyres}</small>}
                  {item.id===nearest?.id&&<span className="ac-discovery-best">{t('Cel mai aproape','Nearest')}</span>}
                  {item.providerQuote&&<span>{item.providerQuote.price.toLocaleString(locale,{minimumFractionDigits:2})} RON/L
                    {!Number.isFinite(freshPrice(item))&&' · '+t('Preț vechi','Outdated price')} · <time dateTime={item.providerQuote.updated}>{new Date(item.providerQuote.updated).toLocaleDateString(locale)}</time></span>}
                  {Number.isFinite(lowestPrice)&&freshPrice(item)===lowestPrice&&
                    <span className="ac-discovery-best">{t('Cel mai mic preț recent','Lowest recent price')}</span>}
                </span>
              </button>
            </li>)}
          </ul>
        </section>;

  const atlas=<div className="rg-s35-atlas" data-finder={mode} data-unified={!!unified} data-sheet-expanded={expanded}>
      <div className="rg-s35-atlas-layout">
        <header className="rg-s35-atlas-controls">
          {unified&&<nav className="rg-finder-categories" aria-label={t('Categorii Finder','Finder categories')}>
            {unified.modes.map(next=>{
              const Icon=categoryIcons[next];
              return <button key={next} type="button" aria-pressed={mode===next} onClick={()=>mode!==next&&changeMode(next)}>
                <Icon size={19} aria-hidden="true"/>{categoryLabels[next]}
              </button>;
            })}
          </nav>}
          {!parking&&tools}
          {!parking&&(service?<div className="rg-s35-filter-rail" role="group" aria-label={t('Specializări','Specialties')}>
            {(['general','mechanic','electrical','tyres','diagnostics','inspection','climate','body'] as const).map(key=><button
              key={key} type="button" aria-pressed={category===key} onClick={()=>setCategory(key)}>
              {serviceLabels[key]}</button>)}
          </div>:<div className="rg-s35-filter-rail" role="group" aria-label={t('Carburant','Fuel')}>
            {(['diesel','petrol-standard','lpg','e10'] as const).map(key=><button
              key={key} type="button" aria-pressed={fuel===key} onClick={()=>setFuel(key)}>
              {fuelLabels[key]}</button>)}
          </div>)}
        </header>
        <div className="rg-s35-atlas-map" role="region" aria-label={t('Harta Finder','Finder map')}>{map}</div>
        <aside className="rg-s35-atlas-results" ref={sheetRef}>
          {parking&&unified?<section className="rg-finder-parking">
            <button type="button" className="rg-finder-parking-toggle" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
              <ParkingCircle size={18}/>{t('Locul de parcare','Parking spot')}<ChevronDown size={16}/>
            </button>
            <div className="rg-finder-parking-content">
              <SmartParkingQa accountId={accountId} language={unified.language} onSpot={setSpot}
                onRecenter={place=>setCameraTarget(locationMapArea(place,17))}/>
            </div>
          </section>:<>
            {results}
            {status==='loading'&&<div className="rg-atlas-skeleton" aria-hidden="true"><span/><span/><span/></div>}
            {status==='idle'&&<div className="rg-s35-atlas-empty"><MapPin size={24}/><p>{t('Alege zona pentru căutare','Choose a search area')}</p></div>}
          </>}
        </aside>
      </div>

      {filterOpen&&!parking&&<SignatureDialog title={t('Filtre și sortare','Filters and sorting')} icon={SlidersHorizontal}
        compact busy={false} onClose={()=>setFilterOpen(false)}><div className="sf-body">
      <div className="ac-finder-filters">
        <fieldset className="ac-finder-radius"><legend>{t('Rază','Radius')}</legend>
          {finderRadii.map(value=><button type="button" key={value} disabled={locked} aria-pressed={radius===value}
            onClick={()=>{setRadius(value);}}>{value} km</button>)}
        </fieldset>
        <div className="ac-finder-inline">
          {mode==='service'?<label>{t('Specializare','Specialisation')}
            <FilterSelect value={category} disabled={locked} onChange={event=>{setCategory(event.target.value as Speciality);}}>
              {Object.entries(serviceLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}
            </FilterSelect></label>:<>
            <label>{t('Carburant','Fuel')}<FilterSelect value={fuel} disabled={locked}
              onChange={event=>{setFuel(event.target.value as FuelKind);}}>
              {fuelTypes.map(type=><option key={type} value={type}>{fuelLabels[type]}</option>)}
            </FilterSelect></label>
            <label>{t('Sortează','Sort by')}<FilterSelect value={sort} onChange={event=>setSort(event.target.value as typeof sort)}>
              <option value="distance">{t('Distanță','Distance')}</option><option value="price">{t('Preț recent','Recent price')}</option>
            </FilterSelect></label>
          </>}
        </div>
      </div>
        {mode==='fuel'&&unified?.vehicleOptions}
        <button type="button" className="button primary" onClick={()=>setFilterOpen(false)}>{t('Arată rezultatele','Show results')}</button>
      </div></SignatureDialog>}
      {!unified&&<small><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> · {t('Distanțe în linie dreaptă','Straight-line distances')}</small>}
    </div>;
  if(unified)return atlas;
  return <ToolPanel id={'signature28-'+mode} title={finderTabs[mode]}
    icon={service?<Wrench size={20}/>:<Fuel size={20}/>}>{atlas}</ToolPanel>;
}
