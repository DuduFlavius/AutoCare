'use client';

import '../signature-automotive.css';
import {useCallback,useEffect,useMemo,useRef,useState,type ReactNode} from 'react';
import {ArrowLeft, ChevronDown, ChevronUp, LayoutGrid, SlidersHorizontal, Fuel, MapPin, Navigation, ParkingCircle, Crosshair, Phone, Search, Star, Wrench, X, BadgeCheck, CarFront, CircleDot, Droplets, PlugZap, Settings2} from 'lucide-react';
import {signature27Qa, signature30Enabled} from '@/lib/premium-release-flags';
import {defaultAutoPointsArea,finderPlaceFeatures,finderRadii,type AutoPoint, type FinderPlaceFeature, type FinderRadius, type FinderService, type MapCameraTarget} from '@/lib/auto-points';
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
import {finderAccuracyPixels,finderAreaMoved,finderGpsMoved,finderResultCamera,groupFinderPins} from '@/lib/finder-map';
import {SmartParkingQa,type ParkingSpot} from './smart-parking-qa';
import './unified-finder.css';
import {SignatureDialog} from '../signature-form';
import {ActionMenu} from '../action-menu';
import {useFinderPosition} from './use-finder-position';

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

export type FinderView = {
  area: typeof initialFinderArea;
  zone: ChosenLocation|null;
  exploring: boolean;
  category: Speciality;
  fuel: FuelKind;
  radius: FinderRadius;
  feature: FinderPlaceFeature|'';
  sort: 'distance'|'price'|'name';
  sheet: 0|1|2;
  query: string;
  savedOnly: boolean;
};

function freshPrice(point:PricedStation) {
  const stamp=Date.parse(point.providerQuote?.updated??'');
  return stamp<=Date.now()+60_000&&Date.now()-stamp<priceAge ? point.providerQuote?.price??Infinity : Infinity;
}

export function AutomotiveFinder({mode,accountId,ledger,t,money,navigate,smartDriveAvailable,unified}:{mode:FinderMode;accountId:string;
  unified?:{modes:FinderMode[];onMode:(mode:FinderMode)=>void;onBack:()=>void;language:'ro'|'en';vehicleOptions:ReactNode;canSavePrice:boolean;view?:FinderView;onView:(view:FinderView)=>void};
  ledger:Ledger;t:Translate;money:(bani:number)=>string;navigate:(tab:string)=>void|boolean|Promise<void|boolean>;smartDriveAvailable?:boolean}) {
  const unifiedMap=!!unified;
  const [category,setCategory]=useState<Speciality>(unified?.view?.category??'general');
  const [fuel,setFuel]=useState<FuelKind>(unified?.view?.fuel??'diesel');
  const startingArea=useRef(unified?.view?.area??initialFinderArea);
  const [mapArea,setMapArea]=useState(startingArea.current);
  const zoom=Math.floor(mapArea.zoom);
  const [cameraTarget,setCameraTarget]=useState<MapCameraTarget>();
  const fitNextZone=useRef<ChosenLocation|null>(null);
  const [exploringMap,setExploringMap] = useState(unified?.view?.exploring??false);
  const {fix,state:gpsState,requestLocation}=useFinderPosition(!!unified);
  const [manualZone,setManualZone]=useState<ChosenLocation|null>(unified?.view?.zone??null);
  const [gpsZone,setGpsZone]=useState<GPSFix|null>(null);
  const [gpsLabel,setGpsLabel]=useState<{zone:ChosenLocation;name:string;details:string}|null>(null);
  const gpsName=t('În apropierea ta','Near you');
  const deviceLocation=useMemo(()=>fix?{...fix,name:t('Locația mea','My location')}:null,[fix,t]);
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
  const [radius,setRadius]=useState<FinderRadius>(unified?.view?.radius??10);
  const autoZone=useMemo<ChosenLocation|null>(()=>gpsZone&&({
    latitude:gpsZone.latitude,longitude:gpsZone.longitude,accuracy:gpsZone.accuracy,name:gpsName,details:'',
  }),[gpsZone,gpsName]);
  const gpsZoneName=gpsLabel?.zone===autoZone?gpsLabel?.name??gpsName:gpsName;
  const origin=manualZone??autoZone;
  const routeOrigin=fix??origin;
  const cockpitBack=useRef<HTMLButtonElement>(null);
  useEffect(()=>{
    if(unifiedMap)cockpitBack.current?.focus({preventScroll:true});
  },[unifiedMap]);
  useEffect(()=>{
    if(!fix){setGpsZone(null);return;}
    if (gpsZone && (exploringMap || !finderGpsMoved(gpsZone,fix))) return;
    if (!manualZone && !exploringMap) setCameraTarget(locationMapArea(fix,mapZoom[radius]));
    setGpsZone(fix);
  },[fix,gpsZone,manualZone,radius,exploringMap]);
  useEffect(()=>{
    if(!autoZone||manualZone)return;
    const controller=new AbortController();
    const timer=window.setTimeout(()=>void resolvePickedPlace(accountId,{latitude:autoZone.latitude,longitude:autoZone.longitude},t,controller.signal,gpsName)
      .then(label=>{if(!controller.signal.aborted)setGpsLabel({...label,zone:autoZone});}),250);
    return ()=>{window.clearTimeout(timer);controller.abort();};
  },[accountId,autoZone,gpsName,manualZone,t]);
  const [points,setPoints]=useState<PricedStation[]>([]);
  const [status,setStatus]=useState<'idle'|'loading'|'done'|'provider'>('idle');
  const [priceUnavailable,setPriceUnavailable]=useState(false);
  const [selectedId,setSelectedId]=useState('');
  const [litres,setLitres]=useState('');
  const [previewRoute,setPreviewRoute]=useState<DrivingRoute|null>(null);
  const [routeStatus,setRouteStatus]=useState<'idle'|'loading'|'unavailable'|'none'>('idle');
  const previewRequest=useRef<AbortController|null>(null);
  const previewStartGps=useRef(false);
  useEffect(()=>()=>previewRequest.current?.abort(),[]);
  const [feature,setFeature]=useState<FinderPlaceFeature|''>(unified?.view?.feature??'');
  const [sort,setSort]=useState<'distance'|'price'|'name'>(unified?.view?.sort??'distance');
  const sheetOpenedForMode=useRef<FinderMode|null>(unified?.view?mode:null);
  const [sheetLevel,setSheetLevel]=useState<0|1|2>(unified?.view?.sheet??0);
  const expanded=sheetLevel>0;
  const [categoriesOpen,setCategoriesOpen]=useState(false);
  const dragStart=useRef<number|null>(null);
  function stepSheet(direction:-1|1) {
    if(direction===-1&&sheetLevel===1)setParkingDetails(false);
    setSheetLevel(current=>Math.max(0,Math.min(2,current+direction)) as 0|1|2);
  }
  const [parkingDetails,setParkingDetails]=useState(false);
  const sheetRef=useRef<HTMLElement>(null);
  const listRef=useRef<HTMLUListElement>(null);
  const selectedRef=useRef<HTMLLIElement>(null);
  const [filterOpen,setFilterOpen]=useState(false);
  const [nameFilter,setNameFilter]=useState(unified?.view?.query??'');
  const [savedOnly,setSavedOnly]=useState(unified?.view?.savedOnly??false);

  const saveFinderView=unified?.onView;
  useEffect(()=>{
    saveFinderView?.({area:mapArea,zone:manualZone,exploring:exploringMap,category,fuel,radius,
      feature,sort,sheet:sheetLevel,query:nameFilter,savedOnly});
  },[saveFinderView,mapArea,manualZone,exploringMap,category,fuel,radius,feature,sort,sheetLevel,nameFilter,savedOnly]);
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
  const features=useMemo(()=>mode===resultMode
    ?[...new Set(points.flatMap(item=>item.finderFeatures??[]))]:[],[mode,points,resultMode]);
  const featureLabel=(key:FinderPlaceFeature)=>t(finderPlaceFeatures[key][0],finderPlaceFeatures[key][1]);
  const visible=useMemo(()=>{
    const normalized=(value:string)=>value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
    const searchTerms=normalized(nameFilter.trim()).split(/\s+/).filter(Boolean);
    return (mode===resultMode?points:[]).filter(point=>dist(point)<=radius&&
      (!savedOnly||favoriteIds.includes(point.id))&&(!feature||point.finderFeatures?.includes(feature))&&
      searchTerms.every(term=>normalized([point.name,point.address,...(point.services??[]).map(type=>serviceLabels[type]),
        point.category==='tyres'?serviceLabels.tyres:''].filter(Boolean).join(' ')).includes(term))&&
      (mode!=='fuel'||point.providerQuote||point.fuels?.includes(fuelTags[fuel])||!point.fuels?.length))
      .sort((a,b)=>{
        if(sort==='price'&&mode==='fuel')return (freshPrice(a)-freshPrice(b)||0)||dist(a)-dist(b);
        if(sort==='name')return Number(!a.name)-Number(!b.name)||(a.name??'').localeCompare(b.name??'',locale)||dist(a)-dist(b);
        return dist(a)-dist(b);
      });
  },[dist,favoriteIds,feature,fuel,locale,mode,nameFilter,points,radius,resultMode,savedOnly,serviceLabels,sort]);
  const priced=mode==='fuel'?visible.map(freshPrice).filter(Number.isFinite):[];
  const lowestPrice=priced.length?Math.min(...priced):Infinity;
  const highestPrice=priced.length?Math.max(...priced):Infinity;
  const nearest=visible.reduce<PricedStation|undefined>((best,item)=>!best||dist(item)<dist(best)?item:best,undefined);
  const cheapest=visible.find(item=>Number.isFinite(lowestPrice)&&freshPrice(item)===lowestPrice);
  const markers=useMemo(()=>{
    const pins:AutoPoint[]=visible.map(item=>({...item,mapSelected:item.id===selectedId,
      mapLabel:(item.id===selectedId||item===nearest||item===cheapest)&&Number.isFinite(freshPrice(item))&&item.providerQuote
        ?item.providerQuote.price.toLocaleString(locale,{minimumFractionDigits:2})+' RON':undefined}));
    if(mode==='parking'&&spot)pins.push({...spot,id:'parked-vehicle',category:'parking',name:t('Vehicul parcat','Parked vehicle'),mapVehicle:true,mapSelected:true});
    if(origin&&(!fix||manualZone)) pins.push({...origin,id:'finder-search-origin',category:mode==='inspection'?'service':mode,name:origin.name,mapOrigin:true});
    if(deviceLocation) pins.push({...deviceLocation,id:'finder-origin',category:mode==='inspection'?'service':mode,name:deviceLocation.name,mapOrigin:true,mapUser:true,mapAccuracyPixels:finderAccuracyPixels(deviceLocation.latitude,mapArea.zoom,deviceLocation.accuracy)});
    return pins;
  },[cheapest,deviceLocation,fix,locale,manualZone,mapArea.zoom,mode,nearest,origin,selectedId,spot,t,visible]);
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
  },[selectedId,sheetLevel]);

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
    if(id&&unified)setSheetLevel(current=>current===2?2:1);
  }

  async function showRoute(station:PricedStation) {
    if(!routeOrigin||previewRequest.current)return;
    previewStartGps.current=!!fix;
    const controller=new AbortController();
    previewRequest.current=controller;
    setRouteStatus('loading');
    setPreviewRoute(null);
    try {
      const [route]=await signatureRequest<DrivingRoute[]>(accountId,'smartdrive/directions',{
        method:'POST',signal:controller.signal,body:{
          start:{latitude:routeOrigin.latitude,longitude:routeOrigin.longitude},
          end:{latitude:station.latitude,longitude:station.longitude},accuracy:routeOrigin.accuracy??0,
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

  function openPoint(item:PricedStation, fromList=false){
    setParkingDetails(false);
    selectPoint(item.id);
    if (unified && fromList) {
      exploreMap();
      if(!origin||segmentMeters(origin,item)<40)setCameraTarget(locationMapArea(item,Math.max(14,mapArea.zoom)));
      else setCameraTarget(finderResultCamera([origin,item])??locationMapArea(item,14));
    }
    if(unified&&routeOrigin&&(routeOrigin.accuracy??0)<=500)void showRoute(item);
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
    if(!origin||mode==='inspection'){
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
        const result=prices.length?prices:await signatureRequest<PricedStation[]>(accountId,unifiedMap?'finder/locations':'smartdrive/auto-points',
          {method:'POST',signal,body:{...coordinate,category:mode==='service'&&category==='tyres'?'tyres':mode,
            ...(mode==='service'&&category!=='tyres'?{speciality:category}:{})}});
        if(!signal.aborted){
          setPoints(result);
          setStatus('done');
          if(unifiedMap&&result.length&&sheetOpenedForMode.current!==mode){
            sheetOpenedForMode.current=mode;
            setSheetLevel(current=>current===0?1:current);
          }
          if(unifiedMap&&fitNextZone.current===zone){
            fitNextZone.current=null;
            const frame=finderResultCamera(result);
            if(frame)setCameraTarget(frame);
          }
        }
      }catch{if(!signal.aborted)setStatus('provider');}
    }
    void load(origin);
    return ()=>controller.abort();
  },[accountId,category,fuel,mode,origin,radius,refreshVersion,unifiedMap]);

  function search(){setRefreshVersion(value=>value+1);}

  function changeZone(zone:ChosenLocation){
    pickRequest.current?.abort();
    pickRequest.current=null;
    setPicking(false);
    setResolving(false);

    fitNextZone.current=zone;
    setExploringMap(false);
    setManualZone(zone);
    setNameFilter('');
    setSavedOnly(false);
    setCameraTarget(locationMapArea(zone,mapZoom[radius]));
  }

  function useMyLocation() {
    setExploringMap(false);
    pickRequest.current?.abort();
    pickRequest.current=null;
    setPicking(false);
    setResolving(false);
    fitNextZone.current=null;
    setManualZone(null);
    if(fix){
      setGpsZone(fix);
      setCameraTarget(locationMapArea(fix,mapZoom[radius]));
    } else {
      setGpsZone(null);
      requestLocation();
    }
  }

  function exploreMap() {
    setExploringMap(true);
    fitNextZone.current = null;
  }

  function recenterMap() {
    if (fix) {
      setExploringMap(false);
      if (!manualZone) setGpsZone(fix);
      setCameraTarget(locationMapArea(fix,Math.max(14,mapArea.zoom)));
    } else if (unified) useMyLocation();
    else if (mode === 'parking' && spot) setCameraTarget(locationMapArea(spot,17));
    else if (origin) setCameraTarget(locationMapArea(origin,mapZoom[radius]));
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
    pickRequest.current?.abort();
    pickRequest.current=null;
    fitNextZone.current=null;
    setPicking(false);
    setResolving(false);
    setNameFilter('');
    setSavedOnly(false);
    setFilterOpen(false);
    setFeature('');
    setParkingDetails(false);
    sheetOpenedForMode.current=null;
    setSheetLevel(0);
    unified?.onMode(next);
  }

  const categoryIcons={fuel:Fuel,service:Wrench,parking:ParkingCircle,inspection:BadgeCheck,tyres:CircleDot,wash:Droplets,charging:PlugZap,parts:Settings2};
  const categoryLabels={fuel:t('Alimentare','Fuel'),service:t('Service','Repair shops'),parking:t('Parcare','Parking'),
    inspection:'ITP',tyres:t('Vulcanizare','Tyre service'),wash:t('Spălătorii','Car washes'),
    charging:t('Încărcare EV','EV charging'),parts:t('Piese auto','Car parts')};
  const categoryDescriptions={
    fuel:t('Stații și prețuri disponibile','Stations and reported prices'),
    service:t('Ateliere și specializări','Workshops and specialties'),
    parking:t('Parcări și locul mașinii','Public parking and your saved spot'),
    inspection:t('Registrul oficial RAR','Official RAR register'),
    tyres:t('Ateliere de anvelope','Tyre workshops'),
    wash:t('Locuri pentru spălarea mașinii','Places to wash your car'),
    charging:t('Stații și conectori','Stations and connectors'),
    parts:t('Magazine de piese și accesorii','Parts and accessory shops'),
  };
  const mainCategories:FinderMode[]=unified?.modes.filter(next=>next==='fuel'||next==='service'||next==='parking')??[];
  const quickCategories=mainCategories.includes(mode)?mainCategories:[...mainCategories.slice(0,2),mode];
  const resultTitles:Record<Exclude<FinderMode,'inspection'>,string>={fuel:t('Stații în apropiere','Nearby stations'),
    service:t('Service-uri în apropiere','Nearby workshops'),parking:t('Parcări publice','Public parking'),
    tyres:t('Vulcanizări în apropiere','Nearby tyre shops'),wash:t('Spălătorii în apropiere','Nearby car washes'),
    charging:t('Stații de încărcare','Charging stations'),parts:t('Magazine de piese','Car parts shops')};
  const ResultIcon=categoryIcons[mode];
  const name=(item:PricedStation)=>item.name??t('Locație fără denumire','Unnamed location');

  async function sendDestination(target:'travel'|'smartdrive', station:PricedStation) {
    const destination={latitude:station.latitude,longitude:station.longitude,name:name(station),details:station.address??''};
    const legacy=target==='travel'?document.getElementById('signature27-travel'):null;
    if(!legacy&&await navigate(target==='travel'?'AutoCare Travel':'Plan întreținere')===false)return;
    const plan=target==='smartdrive'&&fix&&previewStartGps.current&&previewRoute&&selectedId===station.id?{route:previewRoute}:undefined;
    if(!offerRoute(target,accountId,{...destination,...(plan&&{plan})}))return;
    window.dispatchEvent(new Event(routeHandoffEvent));
    legacy?.scrollIntoView({block:'start'});
  }

  const service = mode==='service';
  const parking=mode==='parking';
  const inspection=mode==='inspection';
  const tools=<div className="ac-discovery-toolbar"><LocationPicker compact accountId={accountId} t={t} label={t('Zonă de căutare','Search area')} value={manualZone??(autoZone?{...autoZone,name:gpsZoneName,details:gpsLabel?.details??''}:null)}
        saved={unifiedMap} onLocate={unifiedMap?useMyLocation:undefined}
        onChange={changeZone} bias={unified?mapArea:undefined} mapPicker={unified?{open:picking,onToggle:()=>{
          pickRequest.current?.abort();setResolving(false);setPicking(value=>!value);
        }}:undefined}/>
        <div className="ac-v34-finder-command"><button type="button" onClick={()=>setFilterOpen(true)} aria-label={t('Filtre și sortare','Filters and sorting')}><SlidersHorizontal size={17}/> {radius} km</button>
          <button type="button" className="primary" data-retry={status==='provider'} disabled={!origin||locked} onClick={search}>
            <Search size={16}/> {locked?t('Se caută…','Searching…'):t('Caută în zonă','Search area')}
          </button></div>
      </div>;
  const map=<div className="ac-discovery-map ac-finder-map" id="finder-map">
          <RoadMapView finder={unifiedMap} points={emptyTrack} active={false} english={locale==='en-GB'}
            initialArea={startingArea.current} cameraTarget={cameraTarget} onAreaChange={setMapArea} onUserExplore={unified ? exploreMap : undefined}
            onDestination={picking&&!inspection?zone=>void pickZone(zone):undefined}
            autoPoints={clustered} plannedRoute={point?previewRoute?.geometry.coordinates:undefined}
            onAutoPoint={id=>{
              if(id==='finder-origin'||id==='finder-search-origin')return;
              if(id==='parked-vehicle'){selectPoint('');setParkingDetails(true);setSheetLevel(1);return;}
              const cluster=clustered.find(pin=>pin.id===id&&pin.mapCount);
              if(cluster){setCameraTarget(locationMapArea(cluster,Math.min(zoom+2,18)));return;}
              const item=visible.find(point=>point.id===id);
              if(item)openPoint(item);
            }}/>
          {picking&&!inspection&&<span className="rg-finder-picking" role="status">{resolving?t('Se identifică zona…','Finding the area…'):t('Atinge harta pentru a alege zona','Tap the map to choose an area')}</span>}
          {unified&&exploringMap&&!picking&&!resolving&&!point&&!inspection&&status!=='loading'&&
            finderAreaMoved(mapArea,origin??initialFinderArea,radius)&&
            <button type="button" className="rg-finder-search-here" onClick={()=>void pickZone({
              latitude:mapArea.latitude,longitude:mapArea.longitude,
            })}><Search size={16} aria-hidden="true"/>{t('Caută în această zonă','Search this area')}</button>}
          {(unified||origin||parking&&spot)&&<button className="rg-finder-recenter" type="button" aria-label={t('Recentrează harta','Recenter map')}
            onClick={recenterMap}>
            <Crosshair size={19} aria-hidden="true"/>
          </button>}
        </div>;
  const results=<section className="ac-discovery-sheet" data-expanded={expanded} data-selected={!!point}>
          <div className="ac-discovery-grip" aria-hidden="true"
            onPointerDown={event=>{dragStart.current=event.clientY;event.currentTarget.setPointerCapture(event.pointerId);}}
            onPointerUp={event=>{
              const delta=dragStart.current==null?0:event.clientY-dragStart.current;
              dragStart.current=null;
              if(Math.abs(delta)>24)stepSheet(delta<0?1:-1);
            }}
            onPointerCancel={()=>{dragStart.current=null;}}/>
          <header><div><h4>{inspection?'ITP':resultTitles[mode]}</h4>
            <small>{origin?(manualZone?.name??gpsZoneName)+' · '+radius+' km':t('Rezultate din apropiere','Nearby results')}</small>
            {status==='done'&&<small> · {visible.length} {t('rezultate','results')}</small>}
            {status==='loading'&&<small role="status"> · {t('Se caută…','Searching…')}</small>}</div>
            <div className="rg-finder-sheet-steps" role="group" aria-label={t('Dimensiune rezultate','Results panel size')}>
              {sheetLevel<2&&<button type="button" className="ac-discovery-expand" onClick={()=>stepSheet(1)}
                aria-label={sheetLevel===0?t('Extinde lista','Expand list'):t('Arată lista completă','Show full list')}><ChevronUp size={19}/></button>}
              {sheetLevel>0&&<button type="button" className="ac-discovery-expand" onClick={()=>stepSheet(-1)}
                aria-label={t('Restrânge lista','Collapse list')}><ChevronDown size={19}/></button>}
            </div>
          </header>
          <div className="rg-atlas-messages" aria-live="polite">
      {unified&&!fix&&<p role="status">{gpsState==='denied'
        ?t('Accesul la locație este blocat. Activează-l în setări sau caută o adresă.','Location access is blocked. Enable it in settings or search for an address.')
        :gpsState==='unavailable'?t('GPS indisponibil. Reîncearcă sau caută o adresă.','GPS is unavailable. Try again or search for an address.')
        :gpsState==='prompt'?t('Activează locația pentru rezultate din apropiere.','Enable location for nearby results.')
        :t('Se caută poziția GPS…','Finding your GPS position…')}</p>}
      {status==='provider'&&<p role="status">{t('Harta locațiilor este temporar indisponibilă.','Location data is temporarily unavailable.')}</p>}
      {status==='done'&&priceUnavailable&&<p role="status">{t('Prețurile sunt temporar indisponibile. Poți consulta locațiile de pe hartă.','Prices are temporarily unavailable. You can still browse locations on the map.')}</p>}
      {status==='done'&&mode==='fuel'&&visible.length>0&&!priceUnavailable&&<p>
        {Number.isFinite(lowestPrice)
          ?t('Prețuri raportate în ultimele 48 h. Verifică prețul la pompă.','Prices reported in the past 48 hours. Check the price at the pump.')
          :t('Niciun preț raportat în ultimele 48 h pentru aceste rezultate.','No prices reported in the past 48 hours for these results.')}
      </p>}
      {status==='done'&&!visible.length&&<p role="status">{t('Nu există rezultate confirmate pentru acest filtru și această zonă.','There are no confirmed results for this filter and area.')}</p>}
          </div>
          {point&&<section className="ac-finder-place" data-workspace-back aria-label={name(point)}>
        <header><span className="rg-finder-category-icon" data-category={mode}><ResultIcon size={20} aria-hidden="true"/></span>
          <div><h4>{name(point)}</h4><small>{point.address??t('Adresă nepublicată','Address unavailable')} · {formattedDistance(point)}</small></div>
          <button type="button" className="rg-atlas-close" data-workspace-back-close aria-label={t('Închide detaliile','Close details')} onClick={()=>selectPoint('')}><X size={17}/></button>
        </header>
        {service&&!!point.services?.length&&<p className="rg-finder-specialties">
          {point.services.map(key=><span key={key}>{serviceLabels[key]}</span>)}
        </p>}
        {point.hours&&<p>{point.hours}</p>}
        {point.finderFeatures?.length?<div className="ac-403-location-facts">{point.finderFeatures.map(key=><span key={key}>{featureLabel(key)}</span>)}</div>:null}
        {parking&&<small>{t('Locație cartografiată. Locurile libere nu sunt raportate în timp real.','Mapped location. Live space availability is not reported.')}</small>}
        <div className="ac-finder-inline rg-finder-place-actions">
          {smartDriveAvailable&&<button className="button primary" type="button" onClick={()=>void sendDestination('smartdrive',point)}>
            <Navigation size={16}/> {t('Navighează cu SmartDrive','Navigate with SmartDrive')}
          </button>}
          <a className={smartDriveAvailable?'button':'button primary'} href={'https://www.google.com/maps/dir/?api=1&destination='+point.latitude+','+point.longitude}
            target="_blank" rel="noopener noreferrer"><Navigation size={16}/> {t('Navighează','Get directions')}</a>
          <ActionMenu label={t('Acțiuni pentru locație','Location actions')}>
            <button type="button" aria-pressed={favoriteIds.includes(point.id)} onClick={()=>toggleFavorite(point.id)}>
              <Star size={16}/> {favoriteIds.includes(point.id)?t('Elimină din favorite','Remove favourite'):t('Salvează în favorite','Save favourite')}
            </button>
            {point.phone&&<a href={'tel:'+point.phone}><Phone size={16}/> {t('Sună','Call')} · {point.phone}</a>}
            {point.website&&<a href={point.website} target="_blank" rel="noopener noreferrer">{t('Site','Website')}</a>}
            <button type="button" disabled={!routeOrigin||routeStatus==='loading'||(routeOrigin.accuracy??0)>500} onClick={()=>void showRoute(point)}>
              {routeStatus==='loading'?t('Se calculează…','Planning…'):t('Previzualizează traseul','Preview route')}
            </button>
            {(signature27Qa()||signature30Enabled('travel'))&&<button type="button" onClick={()=>void sendDestination('travel',point)}>{t('Planifică în Travel','Plan in Travel')}</button>}
          </ActionMenu>
        </div>
        {routeStatus==='unavailable'&&<small role="status">{t('Rutarea este temporar indisponibilă.','Routing is temporarily unavailable.')}</small>}
        {routeStatus==='none'&&<small role="status">{t('Nu există traseu auto între locații.','No driving route connects these places.')}</small>}
        {previewRoute&&<small role="status">{(previewRoute.distance/1000).toLocaleString(locale,{maximumFractionDigits:1})} km · {Math.ceil(previewRoute.duration/60)} min · {previewStartGps.current?t('De la poziția GPS','From your GPS position'):t('De la zona aleasă','From the selected area')}</small>}
        {mode==='fuel'&&<>
          {quote?<div className="ac-403-fuel-quote"><strong>{quote.price.toLocaleString(locale,{minimumFractionDigits:2})} RON/L</strong><span>{fuelLabels[fuel]}</span><time dateTime={quote.updated}>{new Date(quote.updated).toLocaleString(locale)}</time> ·
            {' '}<a href={quote.source} target="_blank" rel="noopener noreferrer">AutoMetric.ro · CC BY 4.0</a>{!isFresh&&' · '+t('Preț vechi','Outdated price')}</div>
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
              <input type="search" placeholder={t('Caută în rezultate…','Search results…')} value={nameFilter} onChange={event=>{setNameFilter(event.target.value);selectPoint('');}}/></label>
            <button type="button" aria-pressed={savedOnly} onClick={()=>{setSavedOnly(!savedOnly);selectPoint('');}}><Star size={16}/> {t('Favorite','Favourites')}</button>
          </div>}
          <ul ref={listRef} className="ac-finder-results-list" aria-label={t('Locații găsite','Locations found')}>
            {visible.map(item=><li key={item.id} ref={item.id===selectedId?selectedRef:undefined}>
              <button type="button" aria-pressed={item.id===selectedId} onClick={()=>openPoint(item,true)}>
                <span className="rg-finder-category-icon" data-category={mode}><ResultIcon size={18} aria-hidden="true"/></span>
                <span className="ac-discovery-result-copy"><strong>{name(item)}</strong>
                  <small>{item.address??t('Adresă nepublicată','Address unavailable')} · {formattedDistance(item)}</small>
                  {mode==='service'&&item.services?.length? <small>{item.services.map(type=>serviceLabels[type]).join(' · ')}</small> : null}
                  {mode==='service'&&item.category==='tyres'&&<small>{serviceLabels.tyres}</small>}
                  {item.hours&&<small>{item.hours}</small>}
                  {!!item.finderFeatures?.length&&<small>{item.finderFeatures.map(featureLabel).join(' · ')}</small>}
                  {item.id===nearest?.id&&<span className="ac-discovery-best">{t('Cel mai aproape','Nearest')}</span>}
                  {Number.isFinite(lowestPrice)&&freshPrice(item)===lowestPrice&&
                    <span className="ac-discovery-best">{t('Cel mai mic preț recent','Lowest recent price')}</span>}
                </span>
                {item.providerQuote&&<span className="rg-finder-result-price">
                  <strong>{item.providerQuote.price.toLocaleString(locale,{minimumFractionDigits:2})} <small>RON/L</small></strong>
                  <time dateTime={item.providerQuote.updated}>{new Date(item.providerQuote.updated).toLocaleDateString(locale)}</time>
                  {!Number.isFinite(freshPrice(item))&&<small>{t('Preț vechi','Outdated price')}</small>}
                </span>}
              </button>
            </li>)}
          </ul>
        </section>;

  const atlas=<div className={unified?"rg-s35-atlas ac-403 rg-finder-cockpit":"rg-s35-atlas ac-403"} data-finder={mode} data-unified={!!unified} data-sheet-expanded={expanded} data-sheet-level={sheetLevel}>
      <div className="rg-s35-atlas-layout">
        <header className="rg-s35-atlas-controls">
          {unified&&<div className="rg-finder-masthead">
            <button type="button" ref={cockpitBack} onClick={unified.onBack} aria-label={t('Înapoi în AutoCare','Back to AutoCare')}><ArrowLeft size={20}/></button>
            <h1>AutoCare Finder</h1>
            <span className="rg-finder-gps-state" data-ready={!!fix}><span aria-hidden="true"/>{fix?t('GPS ±','GPS ±')+Math.round(fix.accuracy)+' m':t('GPS indisponibil','GPS unavailable')}</span>
          </div>}
          {!inspection&&tools}
          {unified&&<div className="rg-finder-category-toolbar">
            <nav className="rg-finder-categories" aria-label={t('Categorii Finder','Finder categories')}>
              {quickCategories.map(next=>{
                const Icon=categoryIcons[next];
                return <button key={next} type="button" aria-pressed={mode===next} onClick={()=>mode!==next&&changeMode(next)}>
                  <Icon size={17} aria-hidden="true"/><span>{categoryLabels[next]}</span>
                </button>;
              })}
            </nav>
            <button type="button" className="rg-finder-all" aria-label={t('Toate categoriile','All categories')}
              aria-haspopup="dialog" aria-expanded={categoriesOpen} onClick={()=>setCategoriesOpen(true)}><LayoutGrid size={18} aria-hidden="true"/></button>
          </div>}
          {!unified&&<div className="ac-403-finder-heading"><span><ResultIcon size={22} aria-hidden="true"/></span>
            <div><h3>{categoryLabels[mode]}</h3><p>{categoryDescriptions[mode]}</p></div>
          </div>}

          {service?<div className="rg-s35-filter-rail" role="group" aria-label={t('Specializări','Specialties')}>
            {(['general','mechanic','electrical','tyres','diagnostics','inspection','climate','body'] as const).map(key=><button
              key={key} type="button" aria-pressed={category===key} onClick={()=>setCategory(key)}>
              {serviceLabels[key]}</button>)}
          </div>:mode==='fuel'?<div className="rg-s35-filter-rail" role="group" aria-label={t('Carburant','Fuel')}>
            {(['diesel','petrol-standard','lpg','e10'] as const).map(key=><button
              key={key} type="button" aria-pressed={fuel===key} onClick={()=>setFuel(key)}>
              {fuelLabels[key]}</button>)}
          </div>:features.length>0?<div className="rg-s35-filter-rail" role="group" aria-label={t('Opțiuni locație','Location features')}>
            <button type="button" aria-pressed={!feature} onClick={()=>{setFeature('');selectPoint('');}}>{t('Toate','All')}</button>
            {features.map(key=><button key={key} type="button" aria-pressed={feature===key} onClick={()=>{setFeature(key);selectPoint('');}}>{featureLabel(key)}</button>)}
          </div>:null}
        </header>
        <div className="rg-s35-atlas-map" role="region" aria-label={t('Harta Finder','Finder map')}>{map}</div>
        <aside className="rg-s35-atlas-results" ref={sheetRef}>
          {inspection?<section className="rg-finder-registry">
            <BadgeCheck aria-hidden="true"/>
            <h4>{t('Stații ITP autorizate','Authorised inspection stations')}</h4>
            <p>{t('Verifică autorizația stației în registrul RAR. Integrarea coordonatelor autorizate pe hartă nu este disponibilă.', 'Check the station’s authorisation in the official RAR register. Verified station coordinates are not available in Finder.')}</p>
            <a className="button primary" href="https://www.rarom.ro/?page_id=888" target="_blank" rel="noopener noreferrer">{t('Deschide registrul RAR','Open the RAR register')}</a>
          </section>:<>
            {parking&&unified&&<section className="rg-finder-parking" data-sheet-open={parkingDetails}>

            <button type="button" className="rg-finder-parking-toggle" aria-expanded={parkingDetails} onClick={()=>{selectPoint('');setParkingDetails(!parkingDetails);setSheetLevel(parkingDetails?0:1);}}>
              <CarFront size={18}/>{t('Mașina mea','My car')}<ChevronDown size={16}/>
            </button>
            <div className="rg-finder-parking-content">
              <SmartParkingQa accountId={accountId} language={unified.language} onSpot={setSpot}
                onRecenter={place=>setCameraTarget(locationMapArea(place,17))}/>
            </div>
          </section>}
            {results}
            {status==='done'&&<small className="rg-finder-attribution">
              <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a>{' · '}{t('Distanțe în linie dreaptă','Straight-line distances')}
            </small>}
            {status==='loading'&&<div className="rg-atlas-skeleton" aria-hidden="true"><span/><span/><span/></div>}
            {status==='idle'&&!unified&&<div className="rg-s35-atlas-empty"><MapPin size={24}/><p>{t('Alege zona pentru căutare','Choose a search area')}</p></div>}
          </>}
        </aside>
      </div>

      {categoriesOpen&&unified&&<SignatureDialog title={t('Toate categoriile','All categories')} icon={LayoutGrid}
        compact busy={false} onClose={()=>setCategoriesOpen(false)}>
        <div className="sf-body rg-finder-category-picker">{unified.modes.map(next=>{
          const Icon=categoryIcons[next];
          return <button type="button" key={next} aria-pressed={next===mode}
            onClick={()=>{if(next!==mode)changeMode(next);setCategoriesOpen(false);}}>
            <span className="rg-finder-category-icon" data-category={next}><Icon size={19} aria-hidden="true"/></span>
            <span><strong>{categoryLabels[next]}</strong><small>{categoryDescriptions[next]}</small></span>
          </button>;
        })}</div>
      </SignatureDialog>}
      {filterOpen&&!inspection&&<SignatureDialog title={t('Filtre și sortare','Filters and sorting')} icon={SlidersHorizontal}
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
            </FilterSelect></label>:mode==='fuel'?<>
            <label>{t('Carburant','Fuel')}<FilterSelect value={fuel} disabled={locked}
              onChange={event=>{setFuel(event.target.value as FuelKind);}}>
              {fuelTypes.map(type=><option key={type} value={type}>{fuelLabels[type]}</option>)}
            </FilterSelect></label>
            <label>{t('Sortează','Sort by')}<FilterSelect value={sort} onChange={event=>setSort(event.target.value as typeof sort)}>
              <option value="distance">{t('Distanță','Distance')}</option><option value="price">{t('Preț recent','Recent price')}</option><option value="name">{t('Nume','Name')}</option>
            </FilterSelect></label>
          </>:null}
          {mode!=='fuel'&&<label>{t('Sortează','Sort by')}<FilterSelect value={sort==='price'?'distance':sort} onChange={event=>setSort(event.target.value as 'distance'|'name')}>
            <option value="distance">{t('Distanță','Distance')}</option><option value="name">{t('Nume','Name')}</option>
          </FilterSelect></label>}
        </div>
      </div>
        {mode==='fuel'&&unified?.vehicleOptions}
        <div className="ac-v34-finder-command">
          <button type="button" disabled={locked} onClick={()=>{setRadius(10);setCategory('general');setFuel('diesel');setSort('distance');setFeature('');setNameFilter('');setSavedOnly(false);selectPoint('');}}>{t('Resetează filtrele','Reset filters')}</button>
          <button type="button" className="button primary" onClick={()=>setFilterOpen(false)}>{t('Arată rezultatele','Show results')}</button>
        </div>
      </div></SignatureDialog>}
      {!unified&&<small><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors</a> · {t('Distanțe în linie dreaptă','Straight-line distances')}</small>}
    </div>;
  if(unified)return atlas;
  return <ToolPanel id={'signature28-'+mode} title={finderTabs[mode]}
    icon={service?<Wrench size={20}/>:<Fuel size={20}/>}>{atlas}</ToolPanel>;
}
