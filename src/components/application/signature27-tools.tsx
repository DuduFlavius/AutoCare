'use client';

import '../signature-automotive.css';
import {useEffect, useRef, useState, type ReactNode} from 'react';
import {ArrowDownUp, Bookmark, MapPin, CircleHelp, Route, Users, Navigation, Gauge, Wrench, Fuel, Clock3, Coins} from 'lucide-react';
import type {dashboard} from '@/lib/service';
import type {DrivingRoute} from '@/lib/road-navigation';
import {segmentMeters,type GPSFix} from '@/lib/gps-tracking';
import type {AutoPoint} from '@/lib/auto-points';
import RoadMapView from '../road-map';
import {parseSavedDestinations} from '@/lib/drive-destinations';
import './signature33.css';
import {LocationPicker,locationMapArea,type ChosenLocation} from './location-picker';
import {homeDocument} from '@/lib/application-home';
import {localDate} from '@/lib/config';
import {offerRoute,takeRoute,routeHandoffEvent} from '@/lib/route-handoff';
import {obdSystem} from '@/lib/signature28';
import {isPlannedService} from '@/lib/planned-service';
import {FilterSelect} from '../filter-select';
import {SignatureMapWorkspace} from './signature34-studio';
import {SignatureDialog} from '../signature-form';
import {ActionMenu} from '../action-menu';
import {requestConfirmation} from '../premium-dialogs';
import styles from './premium-experiences.module.css';

export type SignatureData = Awaited<ReturnType<typeof dashboard>>;
export type Translate = (ro: string, en: string) => string;

export function ToolPanel({id, title, icon, children}: {id: string; title: string; icon: ReactNode; children: ReactNode}) {
  return <section className="card stack ac-driver-tool" aria-labelledby={id} data-workspace-ui>
    <h3 id={id}>{icon}{title}</h3>
    {children}
  </section>;
}

export function CarSelect({cars, value, change, t}: {
  cars: SignatureData['vehicles']; value: string; change: (id: string) => void; t: Translate;
}) {
  return <label>{t('Vehicul', 'Vehicle')}<FilterSelect value={value} onChange={event => change(event.target.value)} required>
    <option value="">{t('Alege vehiculul', 'Select a vehicle')}</option>
    {cars.filter(car => !car.archived).map(car => <option key={car.id} value={car.id}>{car.brand} {car.model}</option>)}
  </FilterSelect></label>;
}

import {signatureRequest} from './signature-request';
export {signatureRequest} from './signature-request';

type Grant = {id: string; role: 'owner' | 'guest'; state: 'pending' | 'active'; brand: string | null; model: string | null; guestEmail: string | null};
export function FamilyGarage({accountId,t}:{accountId:string;t:Translate}) {
  const [cars,setCars] = useState<Grant[]>([]);
  useEffect(() => {
    let request:AbortController|undefined;
    function refresh() {
      request?.abort();
      const controller = new AbortController();
      request = controller;
      setCars([]);
      if (document.hidden) return;
      signatureRequest<Grant[]>(accountId,'signature27/family',{signal:controller.signal}).then(rows => {
        if (!controller.signal.aborted) setCars(rows.filter(row=>row.role==='guest' && row.state==='active'));
      }).catch(() => {});
    }
    refresh();
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',refresh);
    const interval = window.setInterval(() => { if (!document.hidden) refresh(); }, 60000);
    return () => {
      window.clearInterval(interval);
      request?.abort();
      window.removeEventListener('focus',refresh);
      document.removeEventListener('visibilitychange',refresh);
    };
  },[accountId]);
  if (!cars.length) return null;
  return <ToolPanel id="family-garage" title={t('Vehicule partajate cu mine','Vehicles shared with me')} icon={<Users size={20}/>}>
    <ul className="ac-driver-list">{cars.map(car=><li key={car.id}>{car.brand} {car.model}</li>)}</ul>
  </ToolPanel>;
}
export function FamilyTool({data, accountId, t}: {data: SignatureData; accountId: string; t: Translate}) {
  const [grants, setGrants] = useState<Grant[]>([]);
  const [vehicle, setVehicle] = useState('');
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [inviteOpen,setInviteOpen]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [accessFilter,setAccessFilter]=useState<'all'|'active'|'pending'>('all');
  const [refresh, setRefresh] = useState(0);
  const [status, setStatus] = useState('');
  const endpoint = 'signature27/family';

  useEffect(() => {
    const controller = new AbortController();
    signatureRequest<Grant[]>(accountId, endpoint, {signal: controller.signal}).then(rows => {
      if (!controller.signal.aborted) {setGrants(rows);setLoaded(true);}
    }).catch(() => {
      if (!controller.signal.aborted) setStatus('unavailable');
    });
    return () => controller.abort();
  }, [accountId, refresh]);

  async function mutate(method: string, id?: string) {
    setBusy(true);
    setStatus('');
    try {
      await signatureRequest(accountId, endpoint + (id ? '/' + id : ''), {
        method, body: id ? undefined : {vehicleId: vehicle, email},
      });
      if (!id) {setEmail('');setInviteOpen(false);}
      setRefresh(value => value + 1);
      setStatus('saved');
    } catch {setStatus('error');}
    finally {setBusy(false);}
  }

  return <ToolPanel id="signature27-family" icon={<Users size={20}/>} title="AutoCare Family">
    <header className={styles.hero}><Users size={24}/><div>
      <h4>{t('Garaj partajat','Shared garage')}</h4>
      <p>{t('După acceptare, membrul vede marca și modelul. Documentele și fișierele rămân private.', 'After accepting, a member can see the make and model. Your documents and files remain private.')}</p>
    </div>
    {data.premium&&<button type="button" className="button primary" aria-expanded={inviteOpen} onClick={()=>setInviteOpen(!inviteOpen)}>{inviteOpen?t('Închide','Close'):t('Invită un membru','Invite a member')}</button>}
    </header>
    {loaded&&<dl className={styles.metrics}>
      <div><dt>{t('Acces activ','Active access')}</dt><dd>{grants.filter(grant=>grant.state==='active').length}</dd></div>
      <div><dt>{t('Invitații în așteptare','Pending invitations')}</dt><dd>{grants.filter(grant=>grant.state==='pending').length}</dd></div>
    </dl>}
    {data.premium&&inviteOpen&&<SignatureDialog title={t('Invită un membru','Invite a member')} icon={Users} compact busy={busy} onClose={()=>{if(!busy)setInviteOpen(false);}}>
      <form className="sf-body ac-v34-invite-form" onSubmit={event=>{event.preventDefault();void mutate('POST');}}>
      <CarSelect cars={data.vehicles} value={vehicle} change={setVehicle} t={t}/>
      <label>{t('Emailul membrului','Member email')}<input type="email" required maxLength={254} value={email} onChange={event=>setEmail(event.target.value)}/></label>
      <button className="button primary" disabled={busy}>{t('Creează invitația','Create invitation')}</button>
      {status==='error'&&<p role="alert">{t('Verifică vehiculul și contul destinatar.','Check the vehicle and recipient account.')}</p>}
    </form></SignatureDialog>}
    {!loaded&&status!=='unavailable'&&<p role="status">{t('Se încarcă invitațiile…','Loading invitations…')}</p>}
    {loaded&&grants.length===0&&<p className={styles.empty}>{t('Momentan nu ai invitații sau vehicule partajate.','There are no invitations or shared vehicles yet.')}</p>}
    {grants.length>0&&<div className="ac-family-access-filters" role="group" aria-label={t('Filtrează accesul','Filter access')}>
      {([
        ['all',t('Toate','All')],['active',t('Acces activ','Active access')],['pending',t('Invitații','Invitations')],
      ] as const).map(([id,label])=><button type="button" key={id} aria-pressed={accessFilter===id} onClick={()=>setAccessFilter(id)}>{label}</button>)}
    </div>}
    <ul className="ac-driver-list">{grants.filter(grant=>accessFilter==='all'||grant.state===accessFilter).map(grant => <li key={grant.id}>
      <span>{grant.role === 'guest' && grant.state === 'pending' ? t('Invitație pentru un vehicul', 'Vehicle invitation') : grant.brand + ' ' + grant.model}
        {grant.guestEmail && <> · {grant.guestEmail}</>}
        {grant.state === 'pending' && <> · {t('În așteptare', 'Pending')}</>}</span>
      <div className="row">
        {grant.role === 'guest' && grant.state === 'pending' && <button type="button" disabled={busy} onClick={() => mutate('POST', grant.id)}>{t('Acceptă', 'Accept')}</button>}
        <ActionMenu label={t('Opțiuni acces','Access options')} disabled={busy}>
          <button type="button" onClick={async()=>{if(await requestConfirmation(t('Retragi accesul la acest vehicul?','Remove access to this vehicle?')))void mutate('DELETE',grant.id);}}>
            {grant.role==='owner'?t('Revocă','Revoke'):t('Elimină','Remove')}
          </button>
        </ActionMenu>
      </div>
    </li>)}</ul>
    {loaded&&accessFilter!=='all'&&!grants.some(grant=>grant.state===accessFilter)&&<p role="status">{t('Nu există accesuri pentru filtrul ales.','No entries match this filter.')}</p>}
    <button className="button" type="button" disabled={busy} onClick={() => {setStatus(''); setRefresh(value => value + 1);}}>{t('Reîncarcă invitațiile', 'Refresh invitations')}</button>
    {status && <p role="status">{status === 'saved' ? t('Modificare salvată.', 'Change saved.') :
      status === 'error' ? t('Acțiunea nu a reușit. Verifică vehiculul și contul destinatar.', 'The action failed. Check the vehicle and recipient account.') :
      t('Lista invitațiilor este indisponibilă.', 'Invitations are unavailable.')}</p>}
  </ToolPanel>;
}

export function MechanicTool({data, t, navigate, onAskVehicle}: {data: SignatureData; t: Translate; navigate: (tab: string) => void; onAskVehicle:(id:string,question:string)=>void}) {
  const [vehicle, setVehicle] = useState(()=>data.vehicles.find(car=>car.id===data.primaryVehicleId&&!car.archived)?.id??data.vehicles.find(car=>!car.archived)?.id??'');
  const [area, setArea] = useState('service');
  const [symptom,setSymptom] = useState('');
  const [dtc,setDtc] = useState('');
  const code=dtc.trim().toUpperCase();
  const validCode=/^[PCBU][0-3][0-9A-F]{3}$/.test(code);
  const systems={powertrain:t('Motor și transmisie','Powertrain'),chassis:t('Șasiu','Chassis'),
    body:t('Caroserie','Body'),network:t('Rețea','Network')};
  const car = data.vehicles.find(row => row.id === vehicle && !row.archived);
  const today = localDate(new Date(), data.profile?.timezone ?? 'Europe/Bucharest');
  const history = data.records.filter(row => car && row.vehicleId === car.id && !row.cancelled &&
    row.kind === 'service' && row.date && row.date <= today && !isPlannedService(row, today))
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 5);
  const notes = {
    service: t('Notează când apare problema, cât durează și dacă a început după o lucrare. Compară cu istoricul de mai jos.', 'Note when the problem occurs, how long it lasts, and whether it followed recent work. Compare with the history below.'),
    noise: t('Notează dacă zgomotul apare la rece, la virare sau odată cu viteza. O înregistrare făcută în siguranță poate ajuta service-ul.', 'Note whether the noise occurs on a cold start, when turning, or with speed. A recording made safely can help the workshop.'),
    warning: t('Identifică simbolul exact în manualul vehiculului înainte să decizi dacă poți continua deplasarea.', 'Identify the exact symbol in the owner’s manual before deciding whether you can continue driving.'),
  };
  return <ToolPanel id="signature27-mechanic" icon={<CircleHelp size={20}/>} title="Mechanic AI">
    <div className="ac-finder">
    <section className="ac-diagnostic-hero"><small>{t('Asistent de diagnoză','Diagnostic assistant')}</small>
      <strong>{car?car.brand+' '+car.model:t('Alege un vehicul','Choose a vehicle')}</strong>
      <p>{t('Simptome, observații și lucrări recente.','Symptoms, observations and recent maintenance.')}</p>
    </section>
    <div className="ac-finder-inline">
      <CarSelect cars={data.vehicles} value={vehicle} change={id=>{setVehicle(id);setSymptom('');setDtc('');}} t={t}/>
      <label>{t('Simptom', 'Symptom')}<FilterSelect value={area} onChange={event => setArea(event.target.value)}>
        <option value="service">{t('Comportament neobișnuit', 'Unusual behaviour')}</option>
        <option value="noise">{t('Zgomot sau vibrații', 'Noise or vibration')}</option>
        <option value="warning">{t('Martor de bord', 'Dashboard warning')}</option>
      </FilterSelect></label>
    </div>
    {car && <><div className="ac-finder-place"><strong>{t('Ce să urmărești','What to check')}</strong><p>{notes[area as keyof typeof notes]}</p></div>
      <div className="ac-module-sections"><details>
        <summary>{t('Descrie problema sau adaugă un cod DTC','Describe the issue or add a DTC')}</summary>
        <div className="ac-driver-form">
          <label>{t('Observații','Observations')}<textarea rows={3} maxLength={420} value={symptom} onChange={event=>setSymptom(event.target.value)}/></label>
          <label>{t('Cod DTC citit','Recorded DTC')}<input maxLength={5} autoCapitalize="characters" value={dtc} onChange={event=>setDtc(event.target.value)}/></label>
        </div>
        {validCode&&<p>{code} · {systems[obdSystem(code)]}. {t('Codul indică sistemul. Confirmarea cauzei necesită verificări.','The code identifies a system. Confirming the cause requires further checks.')}</p>}
        {!!code&&!validCode&&<p role="status">{t('Format așteptat: P0300.','Expected format: P0300.')}</p>}
      </details>
      <details><summary>{t('Lucrări recente','Recent maintenance')} · {history.length}</summary>
      {history.length ? <ul className="ac-driver-list">{history.map(row => <li key={row.id}><strong>{row.title}</strong><time dateTime={row.date ?? undefined}>{row.date}</time></li>)}</ul> :
        <p>{t('Vehiculul nu are lucrări înregistrate.', 'No maintenance has been recorded for this vehicle.')}</p>}</details></div>
      <div className="ac-finder-inline"><button className="button primary" type="button" disabled={!!code&&!validCode} onClick={()=>onAskVehicle(car.id,({
        service:t('Analizează istoricul de service al vehiculului selectat și spune ce date lipsesc pentru un comportament neobișnuit.','Review the selected vehicle service history and identify what information is missing for unusual behaviour.'),
        noise:t('Consultă istoricul de întreținere pentru zgomot sau vibrații și separă observațiile de ipoteze.','Review the maintenance history for noise or vibration and separate observations from possibilities.'),
        warning:t('Verifică dacă sunt coduri OBD înregistrate pentru acest vehicul și ce informații trebuie confirmate.','Check whether this vehicle has recorded OBD codes and which information should be confirmed.'),
      })[area as keyof typeof notes] + (symptom.trim() ? '\n'+t('Observație a utilizatorului','User observation')+': '+symptom.trim() : '') +
        (validCode ? '\n'+t('Cod raportat de utilizator','User-reported code')+': '+code : ''))}>{t('Deschide în AutoCare AI','Open in AutoCare AI')}</button>
      <button className="button" type="button" onClick={() => navigate('Întreținere')}>{t('Deschide întreținerea', 'Open maintenance')}</button></div>
    </>}</div>
  </ToolPanel>;
}

const routeMapTrack:GPSFix[]=[];
type SavedTravel={start:ChosenLocation;end:ChosenLocation;waypoint?:ChosenLocation;vehicle:string};
const travelDefaultMap={latitude:45.8,longitude:24.9,zoom:6.5};


export function TravelTool({data,accountId,t,money,navigate,smartDriveAvailable=true}: {
  data:SignatureData;accountId:string;t:Translate;money:(bani:number)=>string;
  navigate:(tab:string)=>boolean|void|Promise<boolean|void>;smartDriveAvailable?:boolean;
}) {
  const [vehicle,setVehicle]=useState(()=>data.vehicles.find(car=>car.id===data.primaryVehicleId&&!car.archived)?.id??data.vehicles.find(car=>!car.archived)?.id??'');
  const [start,setStart]=useState<ChosenLocation|null>(null);
  const [end,setEnd]=useState<ChosenLocation|null>(null);
  const [routes,setRoutes]=useState<DrivingRoute[]>([]);
  const [routeIndex,setRouteIndex]=useState(0);
  const route=routes[routeIndex];
  const [waypoint,setWaypoint]=useState<ChosenLocation|null>(null);
  const [showWaypoint,setShowWaypoint]=useState(false);
  const [fuelType,setFuelType]=useState<'diesel'|'petrol-standard'|'lpg'>('diesel');
  const [saved,setSaved]=useState<SavedTravel[]>([]);
  const [saveMessage,setSaveMessage]=useState('');
  const key='autocare-travel-plans:'+accountId;
  useEffect(()=>{
    try{
      const data:unknown=JSON.parse(localStorage.getItem(key)??'[]');
      setSaved(Array.isArray(data)?data.slice(0,12).flatMap(item=>{
        if(!item||typeof item.vehicle!=='string')return [];
        const [start]=parseSavedDestinations([item.start]),[end]=parseSavedDestinations([item.end]);
        const [waypoint]=parseSavedDestinations([item.waypoint]);
        return start&&end?[{start:{...start,details:start.details??''},end:{...end,details:end.details??''},vehicle:item.vehicle,
          ...(waypoint?{waypoint:{...waypoint,details:waypoint.details??''}}:{})}]:[];
      }):[]);
    }catch{setSaved([]);}
  },[key]);

  const [consumption,setConsumption]=useState('');
  const [fuelPrice,setFuelPrice]=useState('');
  const [status,setStatus]=useState<'idle'|'loading'|'unavailable'|'no-route'>('idle');
  const [stops,setStops]=useState<AutoPoint[]>([]);
  const [stopState,setStopState]=useState<'idle'|'loading'|'unavailable'|'partial'|'done'>('idle');
  const [selectedStop,setSelectedStop]=useState<AutoPoint|null>(null);
  const stopRequest=useRef<AbortController|null>(null);
  const routeRequest=useRef<AbortController|null>(null);
  useEffect(()=>{
    function receive(){
      const incoming=takeRoute('travel',accountId);
      if(incoming){routeRequest.current?.abort();stopRequest.current?.abort();setRoutes([]);setRouteIndex(0);setStops([]);setStopState('idle');setStatus('idle');setSelectedStop(null);setEnd(incoming);}
    }
    receive();
    window.addEventListener(routeHandoffEvent,receive);
    return ()=>{window.removeEventListener(routeHandoffEvent,receive);routeRequest.current?.abort();stopRequest.current?.abort();};
  },[accountId]);
  const locale=t('ro-RO','en-GB');
  const today=localDate(new Date(),data.profile?.timezone??'Europe/Bucharest');

  function reset() {
    routeRequest.current?.abort();
    stopRequest.current?.abort();
    setRoutes([]);setRouteIndex(0);setStatus('idle');setStops([]);setStopState('idle');setSelectedStop(null);
  }

  async function plan() {
    if(!start||!end||status==='loading')return;
    reset();
    const controller=new AbortController();
    routeRequest.current=controller;
    setStatus('loading');
    try {
      const points=waypoint?[start,waypoint,end]:[start,end];
      const variants=await Promise.all(points.slice(0,-1).map(async (source,index)=>{
        const target=points[index+1];
        return signatureRequest<DrivingRoute[]>(accountId,'smartdrive/directions',{
          method:'POST',signal:controller.signal,body:{
            start:{latitude:source.latitude,longitude:source.longitude},end:{latitude:target.latitude,longitude:target.longitude},
            accuracy:source.accuracy!==undefined&&source.accuracy<=500?source.accuracy:0,
          },
        });
      }));
      const segments=variants.map(options=>options[0]);
      const trip=segments.every(Boolean)?segments.reduce((previous,segment)=>({
        ...previous,distance:previous.distance+segment.distance,duration:previous.duration+segment.duration,
        geometry:{coordinates:[...previous.geometry.coordinates,...segment.geometry.coordinates]},
        legs:[...previous.legs,...segment.legs],
      })):null;
      if(controller.signal.aborted)return;
      setRoutes(waypoint?(trip?[trip]:[]):variants[0]);
      setStatus(trip?'idle':'no-route');
    }catch(error){
      if(!controller.signal.aborted)setStatus(error instanceof Error&&error.message==='422'?'no-route':'unavailable');
    }
  }

  function selectVariant(index:number) {
    stopRequest.current?.abort();
    setStops([]);setStopState('idle');setSelectedStop(null);
    setRouteIndex(index);
  }

  function save() {
    if(!start||!end)return;
    const plan={start,end,vehicle,...(waypoint?{waypoint}:{})};
    const next=[plan,...saved.filter(item=>item.start.name!==start.name||item.end.name!==end.name)].slice(0,12);
    try{localStorage.setItem(key,JSON.stringify(next));setSaved(next);setSaveMessage(t('Călătorie salvată pe dispozitiv.','Journey saved on this device.'));}
    catch{setSaveMessage(t('Salvarea nu este disponibilă pe acest dispozitiv.','Saving is unavailable on this device.'));}
  }

  async function searchStops(category:'fuel'|'service') {
    if(!route||stopState==='loading')return;
    const controller=new AbortController();
    stopRequest.current?.abort();
    stopRequest.current=controller;
    setStops([]);setSelectedStop(null);setStopState('loading');
    const line=route.geometry.coordinates;
    // Query a small number of route anchors and identify the limited search in the UI.
    const samples=[line[0],line[Math.floor((line.length-1)/2)],line.at(-1)!];
    const unique=samples.filter((point,index)=>samples.findIndex(candidate=>segmentMeters(
      {latitude:point[1],longitude:point[0]},{latitude:candidate[1],longitude:candidate[0]})<3000)===index);
    const responses=await Promise.allSettled(unique.map(([longitude,latitude])=>signatureRequest<AutoPoint[]>(accountId,'smartdrive/auto-points',{
      method:'POST',signal:controller.signal,body:{longitude,latitude,category,radius:5},
    })));
    if(controller.signal.aborted)return;
    const results=responses.flatMap(result=>result.status==='fulfilled'?result.value:[]);
    setStops([...new Map(results.map(item=>[item.id,item])).values()].slice(0,40));
    const failed=responses.filter(item=>item.status==='rejected').length;
    setStopState(failed===responses.length?'unavailable':failed?'partial':'done');
  }

  const litres=route&&+consumption>0&&+consumption<=100?route.distance/1000*+consumption/100:null;
  const cost=litres!==null&&+fuelPrice>0&&+fuelPrice<=1000?money(Math.round(litres*+fuelPrice*100)):null;
  const duration=(seconds:number)=>{
    const minutes=Math.ceil(seconds/60);
    return minutes>=60?Math.floor(minutes/60)+' h '+(minutes%60)+' min':minutes+' min';
  };
  return <ToolPanel id="signature27-travel" icon={<Route size={20}/>} title="AutoCare Travel">
    <div className="ac-finder ac-travel ac-journey ac-403 ac-403-journey">
      <SignatureMapWorkspace tone="journey" label={t('Hartă traseu','Route map')} sheetLabel={t('Detalii traseu','Route details')}
        tools={<div className="ac-v34-journey-command"><header className="ac-journey-controls"><div className="ac-travel-places">
        <LocationPicker compact accountId={accountId} t={t} label={t('Plecare','Start')} value={start}
          disabled={status==='loading'} onChange={point=>{reset();setStart(point);}}/>
        <LocationPicker compact accountId={accountId} t={t} label={t('Destinație','Destination')} value={end} bias={start}
          usePosition={false} disabled={status==='loading'} onChange={point=>{reset();setEnd(point);}}/>
        <button type="button" className="ac-journey-swap" disabled={(!start&&!end)||status==='loading'} onClick={()=>{reset();setStart(end);setEnd(start);}}
          aria-label={t('Inversează plecarea și destinația','Swap start and destination')}><ArrowDownUp size={18}/></button>
      </div>
      <div className="ac-finder-inline">
        <button className="primary" type="button" disabled={!start||!end||status==='loading'||(start.accuracy??0)>500} onClick={plan}>
          <Route size={17}/> {status==='loading'?t('Se calculează…','Planning…'):t('Calculează traseul','Plan route')}
        </button>
        <button type="button" onClick={()=>{setShowWaypoint(!showWaypoint);if(showWaypoint){reset();setWaypoint(null);}}}
          disabled={status==='loading'}>{showWaypoint?t('Elimină oprirea','Remove stop'):t('Adaugă o oprire','Add a stop')}</button>
      </div>
      {showWaypoint&&<LocationPicker compact accountId={accountId} t={t} label={t('Oprire intermediară','Intermediate stop')}
        value={waypoint} bias={start} usePosition={false} disabled={status==='loading'} onChange={point=>{reset();setWaypoint(point);}}/>}
      </header>
      {(start?.accuracy??0)>500&&<p role="status">{t('Poziția este prea aproximativă pentru rutare. Alege o adresă sau un punct pe hartă.','The position is too approximate for routing. Choose an address or point on the map.')}</p>}
      {status==='unavailable'&&<p role="status">{t('Rutarea este temporar indisponibilă. Poți păstra punctele și reîncerca.','Routing is temporarily unavailable. You can keep the locations and try again.')}</p>}
      {status==='no-route'&&<p role="status">{t('Nu există un traseu auto între locațiile selectate.','No driving route connects the selected locations.')}</p>}
        </div>}
        map={<div className="ac-finder-map ac-journey-map" key={start?start.latitude+':'+start.longitude:'journey'}>
        <RoadMapView points={routeMapTrack} active={false} english={locale==='en-GB'} initialArea={start?locationMapArea(start,11):travelDefaultMap}
          plannedRoute={route?.geometry.coordinates} routeStart={start?[start.longitude,start.latitude]:undefined} destination={end}
          alternateRoutes={routes.length>1?routes.flatMap((variant,index)=>index===routeIndex?[]:[{index,coordinates:variant.geometry.coordinates}]):undefined}
          onSelectRoute={selectVariant} autoPoints={stops} onAutoPoint={id=>setSelectedStop(stops.find(item=>item.id===id)??null)}/>
      </div>}
        sheet={<div className="ac-v34-itinerary">
          <h4>{t('Itinerar','Itinerary')}</h4>
          <div className="ac-v34-itinerary-stops">
            <span><MapPin size={16}/> <strong>{start?.name??t('Alege punctul de plecare','Choose starting point')}</strong></span>
            {waypoint&&<span><MapPin size={16}/> <strong>{waypoint.name}</strong></span>}
            <span><Navigation size={16}/> <strong>{end?.name??t('Alege destinația','Choose destination')}</strong></span>
          </div>
          <details className="ac-v34-routing-settings"><summary>{t('Vehicul și carburant','Vehicle and fuel')}</summary><div className="ac-finder-inline">
        <CarSelect cars={data.vehicles} value={vehicle} change={setVehicle} t={t}/>
        <label>{t('Carburant','Fuel')}<FilterSelect value={fuelType} onChange={event=>{setFuelType(event.target.value as typeof fuelType);setFuelPrice('');}}>
          <option value="diesel">{t('Motorină','Diesel')}</option><option value="petrol-standard">{t('Benzină','Petrol')}</option><option value="lpg">GPL / LPG</option>
        </FilterSelect></label>
          </div></details>
      {route&&start&&end&&<>
        {routes.length>1&&<div className="rg-atlas-variants" role="group" aria-label={t('Trasee disponibile','Available routes')}>
          {routes.map((variant,index)=><button type="button" key={index} aria-pressed={index===routeIndex} onClick={()=>selectVariant(index)}>
            <strong>{index===0?t('Recomandat','Recommended'):t('Alternativa','Alternative')+' '+index}</strong>
            <span>{duration(variant.duration)} · {(variant.distance/1000).toLocaleString(locale,{maximumFractionDigits:1})} km</span>
          </button>)}
        </div>}
        <div className="ac-travel-summary">
          <div><Route size={17}/><strong>{(route.distance/1000).toLocaleString(locale,{maximumFractionDigits:1})} km</strong><small>{t('Distanță','Distance')}</small></div>
          <div><Clock3 size={17}/><strong>{duration(route.duration)}</strong><small>{t('Durată estimată','Estimated duration')}</small></div>
          <div><Fuel size={17}/><strong>{litres===null?'—':litres.toLocaleString(locale,{maximumFractionDigits:1})+' l'}</strong><small>{t('Consum estimat','Estimated consumption')}</small></div>
          <div><Coins size={17}/><strong>{cost??'—'}</strong><small>{t('Cost estimat','Estimated cost')}</small></div>
        </div>
        <div><button type="button" onClick={save}><Bookmark size={17}/> {t('Salvează călătoria','Save journey')}</button></div>
        {saveMessage&&<small role="status">{saveMessage}</small>}
        {smartDriveAvailable&&<div><button type="button" className="primary" onClick={async()=>{
          if(await navigate('Plan întreținere')===false)return;
          if(offerRoute('smartdrive',accountId,{...end,plan:{route,...(waypoint&&{stop:{...waypoint,details:waypoint.details??''}})}}))window.dispatchEvent(new Event(routeHandoffEvent));
        }}><Navigation size={17}/> {t('Deschide în SmartDrive','Open in SmartDrive')}</button></div>}
        {smartDriveAvailable&&waypoint&&<small>{t('Ruta cu oprire rămâne disponibilă în Travel. Trimiterea opririlor către SmartDrive necesită suport suplimentar.','The route with a stop remains available in Travel. SmartDrive transfer does not yet support waypoints.')}</small>}
        <details><summary><Gauge size={17}/> {t('Consum și cost','Consumption and cost')}</summary>
          <div className="ac-finder-inline">
            <label>{t('Consum mediu (l/100 km)','Average consumption (l/100 km)')}<input type="number" step=".1" min=".1" max="100" value={consumption} onChange={event=>setConsumption(event.target.value)}/></label>
            <label>{t('Preț pe litru (RON)','Price per litre (RON)')}<input type="number" step=".01" min=".01" max="1000" value={fuelPrice} onChange={event=>setFuelPrice(event.target.value)}/></label>
          </div>
          <small>{t('Taxele de drum nu sunt incluse. Nu sunt disponibile date verificate pentru traseul selectat.','Road tolls are excluded. Verified data is unavailable for the selected route.')}</small>
        </details>
        <details><summary>{t('Opriri pe traseu','Stops along the route')}</summary>
          <div className="ac-finder-inline">
            <button type="button" disabled={stopState==='loading'} onClick={()=>void searchStops('fuel')}><Fuel size={16}/> {t('Stații de alimentare','Fuel stations')}</button>
            <button type="button" disabled={stopState==='loading'} onClick={()=>void searchStops('service')}><Wrench size={16}/> {t('Service-uri','Workshops')}</button>
          </div>
          <small>{t('Rezultate din OpenStreetMap în jurul câtorva repere ale traseului.','OpenStreetMap results near a few points along the route.')}</small>
          {stopState==='loading'&&<p role="status">{t('Se caută opriri…','Finding stops…')}</p>}
          {(stopState==='partial'||stopState==='unavailable')&&<p role="status">{t('Unele repere nu au putut fi verificate.','Some route points could not be checked.')}</p>}
          {stopState==='done'&&!stops.length&&<p role="status">{t('Nu am găsit opriri la reperele verificate.','No stops were found near the checked points.')}</p>}
          {selectedStop&&<p><strong>{selectedStop.name??t('Locație fără nume','Unnamed location')}</strong> {selectedStop.address}</p>}
          {!!stops.length&&<ul className="ac-finder-results-list">{stops.map(point=><li key={point.id}><button type="button"
            onClick={()=>setSelectedStop(point)}>{point.name??t('Locație fără nume','Unnamed location')}{point.address&&' · '+point.address}</button></li>)}</ul>}
        </details>
      </>}
      {!!saved.length&&<details><summary>{t('Călătorii salvate pe dispozitiv','Journeys saved on this device')} · {saved.length}</summary>
        <ul className="ac-finder-results-list">{saved.map((item,index)=><li key={index}><button type="button" onClick={()=>{
          reset();setStart(item.start);setEnd(item.end);setVehicle(item.vehicle);setWaypoint(item.waypoint??null);setShowWaypoint(Boolean(item.waypoint));setSaveMessage('');
        }}>{item.start.name} → {item.end.name}</button></li>)}</ul>
      </details>}
      {vehicle&&<details><summary>{t('Documentele vehiculului','Vehicle documents')}</summary>
        <ul className="ac-driver-list">{['RCA','ITP','Rovinietă'].map(category=>{
          const document=homeDocument(data.records,vehicle,category,today);
          return <li key={category}><span>{category==='Rovinietă'?t('Rovinietă','Romanian vignette'):category}</span>
            <span>{document?.expiresAt??t('Fără expirare înregistrată','No expiry date recorded')}</span></li>;
        })}</ul>
      </details>}
        </div>}/>
    </div>
  </ToolPanel>;
}
