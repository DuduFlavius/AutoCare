'use client';
import './signature-automotive.css';
import {SignaturePlot} from './application/signature-plot';
import {EmptyState} from './application/empty-state';
import {requestConfirmation} from '@/components/premium-dialogs';

import {FilterSelect} from './filter-select';
import './application/maintenance-timeline.css';
import {PremiumDateInput} from './premium-date-input';
import {useApplicationLocale} from './application-locale';
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { clearTripRoutes, readTripRoute } from '@/lib/local-trip-routes';
import { driveDuration } from '@/lib/drive-display';
import MapStage from './map-stage';
import { Gauge, History, Bell, Route, Clock3 } from 'lucide-react';
import { mileageMetrics } from '@/lib/smartdrive-metrics';
const RoadMapView = dynamic(() => import('./road-map'), { ssr: false });
type Vehicle = { id: string; brand: string; model: string; plate?: string; odometer: number };
type Reading = { id: string; odometer: number; recordedAt: string; source: string };
type Trip = { id: string; distanceMeters: number; durationSeconds: number; startedAt: string };
type TripStats = { count: number; meters: number; seconds: number };
type Preferences = { frequencyDays: number; enabled: boolean };
async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch('/api/v1/' + path, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || 'Nu s-au putut încărca datele.');
  return json as T;
}
export default function SmartDriveHistory({ vehicles, preview, onUpdateMileage, ownerId, timezone, onStart, hasSavedTrips }: { onStart?:()=>void; hasSavedTrips:boolean; vehicles: Vehicle[]; preview: boolean; ownerId: string; timezone: string; onUpdateMileage:(vehicleId:string)=>void }) {

  const locale=useApplicationLocale();
  const english = locale.startsWith('en');
  const t = (ro: string, en: string) => english ? en : ro;
  const [revision,setRevision]=useState(0);
  useEffect(()=>{const refresh=()=>setRevision(v=>v+1);window.addEventListener('autocare-trips-updated',refresh);return()=>window.removeEventListener('autocare-trips-updated',refresh);},[]);
  const [selected, setSelected] = useState('');
  const [routeResult, setRouteResult] = useState<{ id: string; points: Awaited<ReturnType<typeof readTripRoute>> } | null>(null);
  const [clearingRoutes, setClearingRoutes] = useState(false);
  const [resultVehicle, setResultVehicle] = useState('');
  const [selectedTripId, setSelectedTripId] = useState('');
  const [tripDate, setTripDate] = useState('');
  const [page, setPage] = useState(0);
  const [tripError, setTripError] = useState('');
  const [stats, setStats] = useState<{ path: string; value: TripStats } | null>(null);
  const [statsError, setStatsError] = useState(false);
  const [tripResult, setTripResult] = useState<{ key: string; trips: Trip[] } | null>(null);
  const [readings, setReadings] = useState<Reading[]>([]);
  const [readingDate,setReadingDate]=useState('');
  const [prefs, setPrefs] = useState<Preferences>({ frequencyDays: 3, enabled: true });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const vehicleId = vehicles.some(v => v.id === selected) ? selected : (vehicles[0]?.id || '');
  useEffect(() => {
    if (preview || !vehicleId) return;
    let cancelled = false;
    Promise.all([
      request<Reading[]>('smartdrive/vehicles/' + vehicleId + '/readings'),
      request<Preferences>('smartdrive/preferences'),
    ]).then(([r,p]) => { if (!cancelled) { setReadings(r); setResultVehicle(vehicleId); setPrefs(p); setError(''); } })
      .catch(e => { if (!cancelled) setError(e instanceof Error ? e.message : 'Eroare SmartDrive.'); });
    return () => { cancelled = true; };
  }, [vehicleId, preview, revision, vehicles.map(v => v.odometer).join(',')]);
  const visibleReadings = resultVehicle === vehicleId ? readings : [];
  const tripQuery = new URLSearchParams({ page: String(page), ...(tripDate ? { date: tripDate } : {}) });
  const tripPath = 'smartdrive/vehicles/' + vehicleId + '/trips?' + tripQuery.toString();
  useEffect(() => {
    if (preview || !vehicleId) return;
    let cancelled = false;
    setTripError('');
    request<Trip[]>(tripPath).then(trips => {
      if (!cancelled) setTripResult({ key: tripPath, trips });
    }).catch(error => {
      if (!cancelled) setTripError(error.message);
    });
    return () => { cancelled = true; };
  }, [tripPath, vehicleId, preview, revision]);
  const statsPath = 'smartdrive/vehicles/' + vehicleId + '/trip-stats' + (tripDate ? '?' + new URLSearchParams({ date: tripDate }) : '');
  useEffect(() => {
    if (preview || !vehicleId) return;
    let cancelled = false;
    setStatsError(false);
    request<TripStats>(statsPath).then(value => {
      if (!cancelled) setStats({ path: statsPath, value });
    }).catch(() => { if (!cancelled) setStatsError(true); });
    return () => { cancelled = true; };
  }, [statsPath, vehicleId, preview, revision]);
  const totals = stats?.path === statsPath ? stats.value : null;
  const filteredTrips = tripResult?.key === tripPath ? tripResult.trips : [];
  const selectedTrip = filteredTrips.find(trip => trip.id === selectedTripId) ?? filteredTrips[0];
  const currentVehicle = vehicles.find(vehicle => vehicle.id === vehicleId);
  const tripId = selectedTrip?.id;
  useEffect(() => {
    if (preview || !tripId) return;
    let cancelled = false;
    void readTripRoute(ownerId, tripId).then(points => {
      if (!cancelled) setRouteResult({ id: tripId, points });
    });
    return () => { cancelled = true; };
  }, [ownerId, tripId, preview, revision]);
  const route = routeResult?.id === tripId ? routeResult?.points : undefined;
  async function clearRoutes() {
    if (!await requestConfirmation(t('Ștergi toate traseele păstrate pe acest dispozitiv?', 'Delete all routes stored on this device?'))) return;
    setClearingRoutes(true);
    try { await clearTripRoutes(ownerId); setRouteResult(null); setRevision(value => value + 1); }
    catch { setError(t('Traseele locale nu au putut fi șterse.', 'The local routes could not be deleted.')); }
    finally { setClearingRoutes(false); }
  }
  const { deltaKm, dailyKm, monthlyKm } = mileageMetrics(visibleReadings);
  const chronological=[...visibleReadings].sort((a,b)=>new Date(a.recordedAt).getTime()-new Date(b.recordedAt).getTime());
  const filteredReadings=readingDate?chronological.filter(r=>new Date(r.recordedAt).toLocaleDateString('en-CA',{timeZone:timezone})===readingDate):chronological;
  const readingPoints=filteredReadings.map(r=>({
    key:r.id,label:new Date(r.recordedAt).toLocaleDateString(locale,{day:'numeric',month:'short',timeZone:timezone}),
    value:r.odometer,tone:r.source==='manual'?'manual' as const:'gps' as const,
  }));
  const [selectedReading,setSelectedReading]=useState('');
  const activeReading=chronological.find(r=>r.id===selectedReading)??filteredReadings[filteredReadings.length-1];
  const save = async () => {
    if (preview) return;
    setBusy(true);
    try { const p = await request<Preferences>('smartdrive/preferences','PUT',prefs); setPrefs(p); setError(''); }
    catch(e) { setError(e instanceof Error ? e.message : 'Salvarea a eșuat.'); }
    finally { setBusy(false); }
  };
  const chartTrips=filteredTrips.slice(0,7);
  const chartMax=Math.max(1,...chartTrips.map(trip=>trip.distanceMeters));
  return <section className="ac-smartdrive-history ac-403">
    <div className="ac-smartdrive-history-head"><div><span className="ac-premium-kicker"><History size={17}/> SMARTDRIVE · ISTORIC</span><h3>{t('Citiri confirmate și călătorii', 'Trips and confirmed mileage')}</h3></div>
      {vehicles.length > 1 && <label>{t('Mașina', 'Vehicle')} <FilterSelect value={vehicleId} onChange={e => { setSelected(e.target.value); setPage(0); }}>{vehicles.map(v => <option data-user-content key={v.id} value={v.id}>{v.brand} {v.model}{v.plate ? ' · ' + v.plate : ''}</option>)}</FilterSelect></label>}</div>
    <section aria-label={t('Statistici GPS', 'GPS statistics')}>
      <p className="small muted">{tripDate ? t('Total pentru data selectată', 'Selected date totals') : t('Total pentru toate călătoriile mașinii', 'All trips for this vehicle')}</p>
      <div className="ac-smartdrive-history-metrics ac-trip-totals">
        <div><History size={18}/><span>{t('Călătorii', 'Trips')}</span><strong>{totals?.count.toLocaleString(locale) ?? '—'}</strong></div>
        <div><Route size={18}/><span>{t('Distanță', 'Distance')}</span><strong>{totals ? (totals.meters / 1000).toLocaleString(locale, { maximumFractionDigits: 2 }) + ' km' : '—'}</strong></div>
        <div><Clock3 size={18}/><span>{t('Durată', 'Duration')}</span><strong>{totals ? driveDuration(totals.seconds) : '—'}</strong></div>
      </div>
      {chartTrips.length>1&&<div className="ac-403-history-chart" aria-label={t('Distanța ultimelor deplasări afișate','Distance of recently listed trips')}>
        {chartTrips.map(trip=><button type="button" key={trip.id} aria-pressed={selectedTrip?.id===trip.id} onClick={()=>setSelectedTripId(trip.id)}>
          <span>{new Date(trip.startedAt).toLocaleDateString(locale,{timeZone:timezone,day:'numeric',month:'short'})}</span>
          <meter max={chartMax} value={trip.distanceMeters} aria-label={t('Distanță parcursă','Distance recorded')}/>
          <strong>{(trip.distanceMeters/1000).toLocaleString(locale,{maximumFractionDigits:2})} km</strong>
        </button>)}
      </div>}
      {statsError && <p className="small muted" role="status">{t('Statisticile nu s-au putut încărca.', 'Statistics could not be loaded.')}</p>}
    </section>
    {!hasSavedTrips && !tripDate && !page && !tripError && !statsError &&
       (preview || (tripResult?.key === tripPath && !filteredTrips.length && totals?.count === 0))
      ? <EmptyState module="smartdrive" note={onStart?undefined:['Navigația GPS este disponibilă în aplicația AutoCare pentru Android.','GPS navigation is available in the AutoCare Android app.']}
          action={onStart?undefined:['Descoperă aplicația Android','Explore the Android app']} onAction={onStart??(()=>window.location.assign(english?'/en/download':'/descarca'))}/>
      : <div className="ac-trip-history-cockpit">
      <div className="ac-trip-history-list">
        <label>{t('Data călătoriei', 'Trip date')} <PremiumDateInput type="date" value={tripDate} onChange={event => { setTripDate(event.target.value); setPage(0); }} /></label>
        {tripDate && <button type="button" onClick={() => { setTripDate(''); setPage(0); }}>{t('Toate datele', 'All dates')}</button>}
        {filteredTrips.map(trip => (
          <button type="button" key={trip.id} aria-pressed={selectedTrip?.id === trip.id} onClick={() => setSelectedTripId(trip.id)}>
            <small data-user-content>{currentVehicle?.brand} {currentVehicle?.model}{currentVehicle?.plate ? ' · ' + currentVehicle.plate : ''}</small><span>{new Date(trip.startedAt).toLocaleString(locale, { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' })}</span>
            <strong>{(trip.distanceMeters / 1000).toLocaleString(locale, { maximumFractionDigits: 2 })} km · {driveDuration(trip.durationSeconds)}</strong>
          </button>
        ))}
        {filteredTrips.length === 0 && <p className="small muted">{tripError || (preview || !vehicleId || tripResult?.key === tripPath ? t('Nu există călătorii salvate în această perioadă.', 'There are no saved trips in this period.') : t('Se încarcă istoricul…', 'Loading trip history…'))}</p>}
        {(page > 0 || filteredTrips.length === 100) && <nav className="ac-trip-pages" aria-label={t('Paginile istoricului', 'History pages')}>
          <button type="button" disabled={!page} onClick={() => setPage(page - 1)}>{t('Înapoi', 'Previous')}</button>
          <span>{page + 1}</span>
          <button type="button" disabled={filteredTrips.length < 100 || page >= 10000} onClick={() => setPage(page + 1)}>{t('Înainte', 'Next')}</button>
        </nav>}
      </div>
      <div className="ac-trip-history-map">
        {route && route.length > 1 ? (
          <MapStage title={t('Traseu salvat', 'Saved route')} english={english}>
            <RoadMapView key={selectedTrip.id} points={route} history active={false} english={english} />
            <div className="ac-trip-map-legend"><span>{t('Plecare', 'Start')}</span><span>{t('Sosire', 'End')}</span></div>
          </MapStage>
        ) : (
          <div className="ac-trip-map-empty">
            <Route size={28}/>
            <strong>{selectedTrip ? t('Harta traseului nu este disponibilă', 'Trip map unavailable') : t('Istoricul traseelor GPS', 'GPS trip history')}</strong>
            <p>{selectedTrip ? t('Coordonatele acestei călătorii nu sunt salvate pe acest dispozitiv.', 'This trip has no coordinates on this device.') : t('Călătoriile salvate vor apărea aici.', 'Saved trips will appear here.')}</p>
          </div>
        )}
        <p className="small muted">{t('Coordonatele rămân pe dispozitivul care a înregistrat traseul. Distanța și durata rămân în cont.', 'Coordinates stay on the recording device. Distance and duration stay in your account.')}</p>
        {!preview && vehicleId && (
          <button type="button" disabled={clearingRoutes} onClick={() => void clearRoutes()}>{t('Șterge traseele de pe dispozitiv', 'Delete routes from this device')}</button>
        )}
      </div>
    </div>}
    <div className="ac-mileage-history-callout">
      <div>
        <strong>{t('Următoarea citire de kilometraj', 'Next mileage reading')}</strong>
        <p className="small muted">{visibleReadings.length && Number.isFinite(Date.parse(visibleReadings[0].recordedAt)) ? (() => {
          const date = new Date(visibleReadings[0].recordedAt);
          date.setDate(date.getDate() + Math.max(1, prefs.frequencyDays));
          return date.getTime() <= Date.now()
            ? t('E timpul să introduci kilometrajul actual.', 'It is time to update your mileage.')
            : t('Actualizează kilometrajul în jurul datei de ', 'Update mileage around ') + date.toLocaleDateString(locale);
        })() : t('Introdu o primă citire pentru a calcula data următoarei actualizări.', 'Add your first reading to calculate the next update date.')}</p>
      </div>
      <button className="primary" type="button" disabled={!vehicleId} onClick={() => onUpdateMileage(vehicleId)}>{t('Introdu km acum', 'Enter mileage now')}</button>
    </div>
    <div className="ac-smartdrive-history-metrics">
      <div><Gauge size={19}/><span>{t('Diferență între citiri', 'Mileage between readings')}</span><strong>{deltaKm !== null ? deltaKm.toLocaleString(locale) + ' km' : '—'}</strong></div>
      <div><span>{t('Medie zilnică', 'Daily average')}</span><strong>{dailyKm === null ? t('Date insuficiente', 'Not enough data') : dailyKm.toLocaleString(locale,{maximumFractionDigits:1}) + t(' km/zi', ' km/day')}</strong></div>
      <div><span>{t('Medie lunară estimată (30 zile)', 'Estimated monthly average (30 days)')}</span><strong>{monthlyKm === null ? t('Date insuficiente', 'Not enough data') : monthlyKm.toLocaleString(locale,{maximumFractionDigits:0}) + ' km'}</strong></div>
    </div>
    <p className="ac-smartdrive-history-note">{t('Mediile folosesc numai citirile confirmate, nu distanțele GPS. Sunt necesare două citiri la cel puțin o zi distanță.', 'Averages use confirmed mileage readings, not GPS distances. At least two readings one day apart are required.')}</p>
    <div className="ac-smartdrive-history-columns">
      <div className="ac-mileage-timeline"><h4>{t('Evoluția kilometrajului', 'Mileage timeline')}</h4><label>{t('Caută după dată','Search by date')} <PremiumDateInput type="date" value={readingDate} onChange={e=>{setReadingDate(e.target.value);setSelectedReading('');}}/></label>{readingDate&&<button type="button" onClick={()=>{setReadingDate('');setSelectedReading('');}}>{t('Toate datele','All dates')}</button>}<SignaturePlot compact accent="distance" points={readingPoints} format={value=>value.toLocaleString(locale)+' km'}
        title={t('Graficul citirilor de kilometraj','Odometer readings chart')}
        selectLabel={t('Alege citirea de kilometraj','Select an odometer reading')}
        selectedIndex={filteredReadings.findIndex(reading=>reading.id===activeReading?.id)}
        onSelect={index=>setSelectedReading(filteredReadings[index].id)}
        empty={t('Nu există citiri pentru această selecție.','No saved readings match this selection.')}/>{activeReading&&<p className="ac-mileage-selected">{new Date(activeReading.recordedAt).toLocaleDateString(locale,{day:'numeric',month:'long',year:'numeric',timeZone:timezone})}: <strong>{activeReading.odometer.toLocaleString(locale)} km</strong></p>}{filteredReadings.length?filteredReadings.slice().reverse().map(r=><button type="button" className="ac-smartdrive-history-row ac-mileage-reading" key={r.id} onClick={()=>setSelectedReading(r.id)}><span>{new Date(r.recordedAt).toLocaleDateString(locale,{day:'numeric',month:'long',year:'numeric',timeZone:timezone})} · {r.source==='manual'?t('Manual','Manual'):r.source}</span><strong>{r.odometer.toLocaleString(locale)} km</strong></button>):<p>{readingDate?t('Nu există citire salvată în această zi. Nu estimăm kilometrajul.','No saved reading for this date. Mileage is not estimated.'):t('Nu există citiri salvate.','No saved readings.')}</p>}</div>
    </div>
    <div className="ac-smartdrive-reminder"><div><span className="ac-premium-kicker"><Bell size={17}/> REMINDER KILOMETRAJ</span><p>{t('Preferința este salvată în cont. Livrarea periodică necesită configurarea notificărilor automate.', 'Preferences are saved to your account. Scheduled delivery requires automatic notifications to be configured.')}</p></div>
      <label><input type="checkbox" checked={prefs.enabled} onChange={e => setPrefs(p => ({...p,enabled:e.target.checked}))}/> {t('Activ', 'Enabled')}</label>
      <label>{t('La fiecare', 'Every')} <FilterSelect value={prefs.frequencyDays} onChange={e => setPrefs(p => ({...p,frequencyDays:Number(e.target.value)}))}>{[1,2,3,5,7,14,30].map(n => <option key={n} value={n}>{n + ' ' + (english ? n === 1 ? 'day' : 'days' : n === 1 ? 'zi' : 'zile')}</option>)}</FilterSelect></label>
      <button type="button" disabled={busy || preview} onClick={save}>{busy ? t('Se salvează…', 'Saving…') : t('Salvează preferința', 'Save preference')}</button>
    </div>
    {error && <p role="alert" className="ac-smartdrive-history-error">{error}</p>}
  </section>;
}
