'use client';

import {useEffect, useState, type FormEvent, type ReactNode} from 'react';
import {CircleHelp, Route, Users} from 'lucide-react';
import type {dashboard} from '@/lib/service';
import type {Coordinate, DrivingRoute} from '@/lib/road-navigation';
import {findSavedDrivePlaces} from '@/lib/drive-destinations';
import {homeDocument} from '@/lib/application-home';
import {localDate} from '@/lib/config';
import {offerRoute,takeRoute,routeHandoffEvent,type RouteDestination} from '@/lib/route-handoff';
import {obdSystem} from '@/lib/signature28';
import {isPlannedService} from '@/lib/planned-service';
import {FilterSelect} from '../filter-select';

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

export async function signatureRequest<T>(accountId: string, path: string, {method = 'GET', body, signal}: {
  method?: string; body?: unknown; signal?: AbortSignal;
} = {}): Promise<T> {
  const response = await fetch('/api/v1/' + path, {
    method, signal, cache: 'no-store',
    headers: {'x-autocare-account': accountId, ...(body ? {'Content-Type': 'application/json'} : {})},
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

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
  const [refresh, setRefresh] = useState(0);
  const [status, setStatus] = useState('');
  const endpoint = 'signature27/family';

  useEffect(() => {
    const controller = new AbortController();
    signatureRequest<Grant[]>(accountId, endpoint, {signal: controller.signal}).then(rows => {
      if (!controller.signal.aborted) setGrants(rows);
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
      if (!id) setEmail('');
      setRefresh(value => value + 1);
      setStatus('saved');
    } catch {setStatus('error');}
    finally {setBusy(false);}
  }

  return <ToolPanel id="signature27-family" icon={<Users size={20}/>} title="AutoCare Family">
    <p>{t('Invită un cont verificat din AutoCare. Membrul vede aici marca și modelul, după acceptare. Documentele și fișierele rămân private.',
      'Invite a verified AutoCare account. Members can see the make and model here after accepting. Documents and files remain private.')}</p>
    {data.premium && <form className="ac-driver-form" onSubmit={event => {event.preventDefault(); void mutate('POST');}}>
      <CarSelect cars={data.vehicles} value={vehicle} change={setVehicle} t={t}/>
      <label>{t('Emailul membrului', 'Member email')}<input type="email" required maxLength={254} value={email} onChange={event => setEmail(event.target.value)}/></label>
      <button className="button primary" disabled={busy}>{t('Creează invitația', 'Create invitation')}</button>
    </form>}
    <ul className="ac-driver-list">{grants.map(grant => <li key={grant.id}>
      <span>{grant.role === 'guest' && grant.state === 'pending' ? t('Invitație pentru un vehicul', 'Vehicle invitation') : grant.brand + ' ' + grant.model}
        {grant.guestEmail && <> · {grant.guestEmail}</>}
        {grant.state === 'pending' && <> · {t('În așteptare', 'Pending')}</>}</span>
      <div className="row">
        {grant.role === 'guest' && grant.state === 'pending' && <button type="button" disabled={busy} onClick={() => mutate('POST', grant.id)}>{t('Acceptă', 'Accept')}</button>}
        <button type="button" disabled={busy} onClick={() => mutate('DELETE', grant.id)}>{grant.role === 'owner' ? t('Revocă', 'Revoke') : t('Elimină', 'Remove')}</button>
      </div>
    </li>)}</ul>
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
    <p>{t('Verificare locală a simptomului și a istoricului salvat.', 'Local symptom checklist and saved maintenance history.')}</p>
    <div className="ac-driver-form">
      <CarSelect cars={data.vehicles} value={vehicle} change={id=>{setVehicle(id);setSymptom('');setDtc('');}} t={t}/>
      <label>{t('Simptom', 'Symptom')}<FilterSelect value={area} onChange={event => setArea(event.target.value)}>
        <option value="service">{t('Comportament neobișnuit', 'Unusual behaviour')}</option>
        <option value="noise">{t('Zgomot sau vibrații', 'Noise or vibration')}</option>
        <option value="warning">{t('Martor de bord', 'Dashboard warning')}</option>
      </FilterSelect></label>
    </div>
    {car && <><p>{notes[area as keyof typeof notes]}</p>
      <details>
        <summary>{t('Descrie problema sau adaugă un cod DTC','Describe the issue or add a DTC')}</summary>
        <div className="ac-driver-form">
          <label>{t('Observații','Observations')}<textarea rows={3} maxLength={420} value={symptom} onChange={event=>setSymptom(event.target.value)}/></label>
          <label>{t('Cod DTC citit','Recorded DTC')}<input maxLength={5} autoCapitalize="characters" value={dtc} onChange={event=>setDtc(event.target.value)}/></label>
        </div>
        {validCode&&<p>{code} · {systems[obdSystem(code)]}. {t('Codul indică sistemul. Confirmarea cauzei necesită verificări.','The code identifies a system. Confirming the cause requires further checks.')}</p>}
        {!!code&&!validCode&&<p role="status">{t('Format așteptat: P0300.','Expected format: P0300.')}</p>}
      </details>
      {history.length ? <ul className="ac-driver-list">{history.map(row => <li key={row.id}><strong>{row.title}</strong><time dateTime={row.date ?? undefined}>{row.date}</time></li>)}</ul> :
        <p>{t('Vehiculul nu are lucrări înregistrate.', 'No maintenance has been recorded for this vehicle.')}</p>}
      <button className="button primary" type="button" disabled={!!code&&!validCode} onClick={()=>onAskVehicle(car.id,({
        service:t('Analizează istoricul de service al vehiculului selectat și spune ce date lipsesc pentru un comportament neobișnuit.','Review the selected vehicle service history and identify what information is missing for unusual behaviour.'),
        noise:t('Consultă istoricul de întreținere pentru zgomot sau vibrații și separă observațiile de ipoteze.','Review the maintenance history for noise or vibration and separate observations from possibilities.'),
        warning:t('Verifică dacă sunt coduri OBD înregistrate pentru acest vehicul și ce informații trebuie confirmate.','Check whether this vehicle has recorded OBD codes and which information should be confirmed.'),
      })[area as keyof typeof notes] + (symptom.trim() ? '\n'+t('Observație a utilizatorului','User observation')+': '+symptom.trim() : '') +
        (validCode ? '\n'+t('Cod raportat de utilizator','User-reported code')+': '+code : ''))}>{t('Deschide în AutoCare AI','Open in AutoCare AI')}</button>
      <button className="button" type="button" onClick={() => navigate('Întreținere')}>{t('Deschide întreținerea', 'Open maintenance')}</button>
    </>}
  </ToolPanel>;
}

export function TravelTool({data, accountId, t, money, navigate, smartDriveAvailable = true}: {data: SignatureData; accountId: string; t: Translate; money: (bani: number) => string; navigate:(tab:string)=>boolean|void|Promise<boolean|void>; smartDriveAvailable?:boolean}) {
  const [vehicle, setVehicle] = useState('');
  const [query, setQuery] = useState('');
  const [start, setStart] = useState<(Coordinate & {accuracy: number}) | null>(null);
  const [results, setResults] = useState<RouteDestination[]>([]);
  const [route, setRoute] = useState<{destination: RouteDestination; geometry: DrivingRoute} | null>(null);
  const [consumption, setConsumption] = useState('');
  const [fuelPrice, setFuelPrice] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [station,setStation] = useState<RouteDestination|null>(null);
  useEffect(() => {
    function receive() {
      const incoming = takeRoute('travel',accountId);
      if (incoming) setStation(incoming);
    }
    receive();
    window.addEventListener(routeHandoffEvent,receive);
    return () => window.removeEventListener(routeHandoffEvent,receive);
  },[accountId]);
  const today = localDate(new Date(), data.profile?.timezone ?? 'Europe/Bucharest');
  const docs = ['RCA', 'ITP', 'Rovinietă'];

  function setDeparture(point: Coordinate & {accuracy: number}) {
    setStatus('');
    setRoute(null);
    setResults([]);
    setStart(point);
  }

  function manualDeparture(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const rawLatitude=String(fields.get('latitude')??'').trim();
    const rawLongitude=String(fields.get('longitude')??'').trim();
    const latitude=Number(rawLatitude),longitude=Number(rawLongitude);
    if (!rawLatitude || !rawLongitude || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        Math.abs(latitude) > 85 || Math.abs(longitude) > 180) return;
    setDeparture({latitude, longitude, accuracy: 0});
  }

  function locate() {
    setStatus('');
    if (!navigator.geolocation) {setStatus('location'); return;}
    setBusy(true);
    navigator.geolocation.getCurrentPosition(({coords}) => {
      setBusy(false);
      if (coords.accuracy > 500) {setStatus('location'); return;}
      setDeparture({latitude: coords.latitude, longitude: coords.longitude, accuracy: coords.accuracy});
    }, () => {setBusy(false); setStatus('location');}, {timeout: 12000, enableHighAccuracy: true});
  }

  function manualDestination(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const latitude = Number(fields.get('destination-latitude'));
    const longitude = Number(fields.get('destination-longitude'));
    if (!start || Math.abs(latitude) > 85 || Math.abs(longitude) > 180 ||
        !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
        !String(fields.get('destination-latitude') ?? '').trim() ||
        !String(fields.get('destination-longitude') ?? '').trim()) return;
    void plan({latitude,longitude,name:t('Destinație introdusă manual','Manually entered destination'),details:''});
  }

  async function search(event: FormEvent) {
    event.preventDefault();
    const searchTerm=query.trim();
    if (!start||busy||searchTerm.length<3) return;
    setBusy(true);
    setStatus('');
    setRoute(null);
    setResults([]);
    const useSavedPlaces=()=>{
      const saved=findSavedDrivePlaces(accountId,searchTerm);
      setResults(saved.map(place=>({...place,details:place.details??''})));
      return saved.length>0;
    };
    try {
      const destinations = await signatureRequest<RouteDestination[]>(accountId, 'smartdrive/destinations', {method: 'POST', body: {...start, query: searchTerm}});
      if(destinations.length)setResults(destinations);
      else setStatus(useSavedPlaces()?'saved-no-match':'empty');
    } catch {
      setStatus(useSavedPlaces()?'saved-destinations':'geocoder');
    } finally {setBusy(false);}
  }

  async function plan(destination: RouteDestination) {
    if (!start || busy) return;
    setBusy(true);
    setStatus('');
    setRoute(null);
    try {
      const [geometry] = await signatureRequest<DrivingRoute[]>(accountId, 'smartdrive/directions', {method: 'POST',
        body: {start, end: destination, accuracy: start.accuracy}});
      if (geometry) setRoute({destination, geometry});
      else setStatus('empty');
    } catch {setStatus('provider');}
    finally {setBusy(false);}
  }

  return <ToolPanel id="signature27-travel" icon={<Route size={20}/>} title="AutoCare Travel">
    <div className="ac-driver-form">
      <CarSelect cars={data.vehicles} value={vehicle} change={setVehicle} t={t}/>
      <button className="button" type="button" onClick={locate} disabled={busy}>{start ? t('Actualizează plecarea', 'Update starting point') : t('Pleacă din locația mea', 'Start from my location')}</button>
    </div>
    <details>
      <summary>{t('Introdu coordonatele de plecare', 'Enter starting coordinates')}</summary>
      <form className="ac-driver-form" onSubmit={manualDeparture}>
        <label>{t('Latitudine', 'Latitude')}<input name="latitude" type="number" step="any" min="-85" max="85" required/></label>
        <label>{t('Longitudine', 'Longitude')}<input name="longitude" type="number" step="any" min="-180" max="180" required/></label>
        <button className="button" disabled={busy}>{t('Setează plecarea', 'Set starting point')}</button>
      </form>
    </details>
    {start && <p role="status">{t('Plecare', 'Start')} · {start.latitude.toFixed(5)}, {start.longitude.toFixed(5)}</p>}
    {vehicle && <ul className="ac-driver-list" aria-label={t('Documentele vehiculului', 'Vehicle documents')}>{docs.map(category => {
      const doc = homeDocument(data.records, vehicle, category, today);
      return <li key={category}><span>{category === 'Rovinietă' ? t('Rovinietă', 'Romanian vignette') : category}</span>
        <span>{doc?.expiresAt ?? t('Fără expirare înregistrată', 'No expiry date recorded')}</span></li>;
    })}</ul>}
    <form className="ac-driver-form" onSubmit={search}>
      <label>{t('Destinație', 'Destination')}<input required minLength={3} maxLength={160} value={query} onChange={event => {setQuery(event.target.value); setResults([]); setRoute(null);setStatus('');}} disabled={busy}/></label>
      <button className="button primary" disabled={!start || busy}>{t('Caută destinația', 'Search destinations')}</button>
    </form>
    <details open={status === 'geocoder' ? true : undefined}>
      <summary>{t('Introdu coordonatele destinației','Enter destination coordinates')}</summary>
      <form className="ac-driver-form" onSubmit={manualDestination}>
        <label>{t('Latitudinea destinației','Destination latitude')}<input name="destination-latitude" type="number" step="any" min="-85" max="85" required/></label>
        <label>{t('Longitudinea destinației','Destination longitude')}<input name="destination-longitude" type="number" step="any" min="-180" max="180" required/></label>
        <button className="button" disabled={!start || busy}>{t('Calculează ruta către coordonate','Plan route to coordinates')}</button>
      </form>
    </details>
    {station && <div className="row">
      <button className="button" type="button" disabled={!start || busy} onClick={()=>void plan(station)}>
        {t('Calculează ruta către stație','Plan route to station')} · {station.name}
      </button>
      <button type="button" onClick={()=>setStation(null)}>{t('Elimină destinația','Remove destination')}</button>
      {!start && <small>{t('Setează mai întâi plecarea.','Set the starting point first.')}</small>}
    </div>}
    {results.length > 0 && <ul className="ac-driver-list">{results.map(destination => <li key={destination.name + destination.latitude + destination.longitude}>
      <button className="button" type="button" disabled={busy} onClick={() => plan(destination)}>{destination.name} {destination.details}</button>
    </li>)}</ul>}
    {route && <>
      <strong>{route.destination.name} · {(route.geometry.distance / 1000).toLocaleString(t('ro-RO','en-GB'), {maximumFractionDigits: 1})} km · {Math.ceil(route.geometry.duration / 60)} min</strong>
      {smartDriveAvailable ? <button type="button" className="button primary" onClick={async ()=>{
        if (await navigate('Plan întreținere') === false) return;
        if (offerRoute('smartdrive',accountId,route.destination)) window.dispatchEvent(new Event(routeHandoffEvent));
      }}>{t('Deschide traseul în SmartDrive','Open route in SmartDrive')}</button> :
        <p>{t('Deschide AutoCare pe Android pentru navigație SmartDrive.', 'Open AutoCare on Android for SmartDrive navigation.')}</p>}
      <div className="ac-driver-form">
        <label>{t('Consum mediu (l/100 km)', 'Average consumption (l/100 km)')}<input type="number" step=".1" min="0.1" max="100" value={consumption} onChange={event => setConsumption(event.target.value)}/></label>
        <label>{t('Preț pe litru (RON)', 'Price per litre (RON)')}<input type="number" step=".01" min=".01" max="1000" value={fuelPrice} onChange={event => setFuelPrice(event.target.value)}/></label>
      </div>
      {+consumption > 0 && +consumption <= 100 && +fuelPrice > 0 && +fuelPrice <= 1000 &&
        <p>{t('Combustibil estimat', 'Estimated fuel cost')} · {money(Math.round(route.geometry.distance / 1000 * +consumption * +fuelPrice))}</p>}
    </>}
    {status && <p role="status">{status === 'empty' ? t('Nu s-au găsit rezultate.', 'No results found.') :
      status === 'location' ? t('Poziția nu este disponibilă sau suficient de precisă.', 'A sufficiently accurate location is unavailable.') :
      status === 'saved-no-match' ? t('Căutarea online nu a găsit potriviri. Vezi destinațiile salvate pe dispozitiv.', 'Online search found no matches. Showing places saved on this device.') :
      status === 'saved-destinations' ? t('Căutarea online este indisponibilă. Sunt afișate destinațiile salvate pe acest dispozitiv.',
        'Online search is unavailable. Showing destinations saved on this device.') :
      status === 'geocoder' ? t('Căutarea după nume este indisponibilă. Poți calcula traseul folosind coordonatele destinației.',
        'Place search is unavailable. You can plan the route using the destination coordinates.') :
      t('Furnizorul de hărți este indisponibil.', 'The routing provider is unavailable.')}</p>}
  </ToolPanel>;
}
