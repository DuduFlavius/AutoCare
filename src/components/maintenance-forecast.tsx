'use client';

import { predictEnabled } from '@/lib/premium-release-flags';
import {FilterSelect} from '@/components/filter-select';

import { useState } from 'react';
import { CalendarClock, Gauge, History, Route, Wrench } from 'lucide-react';
import ServiceForecastCards from './service-forecast-cards';
import {currentHomeMaintenance} from '@/lib/application-home';
import {isPlannedService} from '@/lib/planned-service';
import {localDate} from '@/lib/config';
import {completedMaintenance,historicalOilForecast,savedMaintenanceBudget} from '@/lib/predict-history';
import { maintenanceTargets } from '@/lib/maintenance-schedule';
import { useApplicationLanguage,useApplicationLocale } from './application-locale';
import type { dashboard } from '@/lib/service';
type Data = Awaited<ReturnType<typeof dashboard>>;
export default function MaintenanceForecast({
  data,
  records,
  preview,
  onUpdateMileage,
  onUpgrade,
  vehicleId,
  dashboard=false,
}: {
  data: Data;
  records: Data['records'];
  preview: boolean;
  vehicleId?: string;
  dashboard?:boolean;
  onUpdateMileage?: () => void;
  onUpgrade?: () => void;
}) {
  const locale=useApplicationLocale();
  const en = useApplicationLanguage() === 'en',
    [selected, setSelected] = useState('');
  const [view,setView]=useState<'plan'|'history'>('plan');
  const cars = data.vehicles.filter((v) => !v.archived);
  const car = cars.find((v) => v.id === (vehicleId ?? selected)) || cars[0];
  if (!data.premium)
    return (
      <section className="card ac-premium-locked" data-workspace-ui>
        <h3>
          {en ? 'Keep your next service in sight.' : 'Nu pierde din vedere următoarea revizie.'}
        </h3>
        <p>
          {en
            ? 'Premium combines time and mileage intervals, remaining days and kilometers, and configurable reminders in one workspace.'
            : 'Premium reunește intervalele după timp și kilometraj, zilele și kilometrii rămași și mementourile configurabile într-un singur spațiu.'}
        </p>
        {onUpgrade && (
          <button type="button" onClick={onUpgrade}>
            {en ? 'Discover Premium' : 'Descoperă Premium'}
          </button>
        )}
      </section>
    );
  if (!car) return dashboard?<section className="card rg-predict-empty" data-workspace-ui>
    <Wrench size={20} aria-hidden="true"/>
    <h3>{en?'Add a vehicle to plan maintenance':'Adaugă un vehicul pentru planificarea întreținerii'}</h3>
  </section>:null;
  const predictive=predictEnabled();
  const carRecords=records.filter((r)=>r.kind==='service'&&!r.cancelled&&r.vehicleId===car.id);
  const today=localDate(new Date(),data.profile.timezone);
  const source=predictive ? [...currentHomeMaintenance(carRecords.filter(record=>!isPlannedService(record,today))),
    ...carRecords.filter(record=>isPlannedService(record,today))] : carRecords;
  const services=source.flatMap(record=>{
    const planned=predictive && isPlannedService(record,today);
    const targets=maintenanceTargets(planned?{...record,expiresAt:record.date,nextKm:null}:record);
    return targets.map((target,index)=>({...target,budgetBani:predictive&&index===0?savedMaintenanceBudget(record.parts):null}));
  });
  const history=dashboard ? completedMaintenance(carRecords,car.id,today)
    .sort((a,b)=>b.date!.localeCompare(a.date!)||a.id.localeCompare(b.id)) : [];
  const costFormat=new Intl.NumberFormat(locale,{style:'currency',currency:'RON'});
  const dateFormat=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'UTC'});
  const fromHistory=predictive ? historicalOilForecast(carRecords,car.id,today) : null;
  return (
    <section className="card ac-all-maintenance-forecast" data-workspace-ui>
      {dashboard?<section className="ac-signature-panel rg-s37-forecast-summary" aria-label={en?'Maintenance overview':'Rezumat întreținere'}>
        <header className="rg-predict-vehicle">
          <span><Gauge size={25} aria-hidden="true"/></span>
          <div>
            <h3 data-user-content>{car.brand} {car.model}</h3>
            <strong>{car.odometer.toLocaleString(locale)} <small>km</small></strong>
            <p>{en?'Recorded mileage':'Kilometraj înregistrat'}</p>
          </div>
        </header>
        <dl className="ac-signature-kpis">
          <div><dt><CalendarClock size={16} aria-hidden="true"/>{en?'Saved thresholds':'Praguri salvate'}</dt>
            <dd>{services.filter(service=>service.nextKm!==null||service.expiresAt).length}</dd></div>
          <div><dt><Route size={16} aria-hidden="true"/>{en?'Forecasts from history':'Estimări din istoric'}</dt><dd>{fromHistory?1:0}</dd></div>
        </dl>
      </section>:<header>
        <h3>{en ? 'Maintenance · days & mileage' : 'Întreținere · zile și kilometri'}</h3>
        <p className="micro">
          {en
            ? 'For every saved service threshold, using confirmed mileage.'
            : 'Pentru fiecare prag salvat, pe baza kilometrajului confirmat.'}
        </p>
      </header>}
      {cars.length > 1 && !vehicleId && (
        <label>
          {en ? 'Vehicle' : 'Mașină'}
          <FilterSelect value={car.id} onChange={(event) => setSelected(event.target.value)}>
            {cars.map((v) => (
              <option key={v.id} value={v.id}>
                {v.brand} {v.model} · {v.plate}
              </option>
            ))}
          </FilterSelect>
        </label>
      )}
      {dashboard&&<div className="ac-signature-actions" role="group" aria-label={en?'Predict workspace':'Secțiuni Predict'}>
        <button type="button" aria-pressed={view==='plan'} onClick={()=>setView('plan')}>
          <CalendarClock size={17} aria-hidden="true"/>{en?'Maintenance plan':'Plan de întreținere'}
        </button>
        <button type="button" aria-pressed={view==='history'} onClick={()=>setView('history')}>
          <History size={17} aria-hidden="true"/>{en?'Service history':'Istoric intervenții'}
        </button>
      </div>}
      {dashboard&&view==='history'?<section className="ac-signature-panel rg-predict-history" aria-label={en?'Completed services':'Intervenții efectuate'}>
        <h4>{en?'Completed services':'Intervenții efectuate'}</h4>
        {history.length?<ol className="ac-driver-list">{history.slice(0,20).map(record=><li key={record.id}>
          <div><time dateTime={record.date!}>{dateFormat.format(new Date(record.date+'T12:00:00Z'))}</time>
            <strong data-user-content>{record.title}</strong></div>
          <div>{record.odometer!==null&&<span>{record.odometer.toLocaleString(locale)} km</span>}
            {record.amountKnown&&<span>{costFormat.format(record.amountBani/100)}</span>}</div>
        </li>)}</ol>:<p>{en?'No completed services for this vehicle.':'Nu există intervenții efectuate pentru acest vehicul.'}</p>}
        {history.length>20&&<p className="micro">{en?'Showing the 20 most recent entries.':'Sunt afișate ultimele 20 de intervenții.'}</p>}
      </section>:(services.length || fromHistory ? (
        <ServiceForecastCards
          vehicleId={car.id}
          currentKm={car.odometer}
          services={fromHistory ? [...services,fromHistory] : services}
          preview={preview}
          timezone={data.profile.timezone}
          onUpdateMileage={onUpdateMileage}
          dashboard={dashboard}
        />
      ) : (
        <p className="micro">
          {en
            ? 'Add a next mileage, a kilometer interval or a calendar deadline when editing a service record.'
            : 'Completează următorul kilometraj, un interval în kilometri sau un termen calendaristic la editarea intervenției.'}
        </p>
      ))}
      {view==='plan'&&<p className="micro">
        {en
          ? 'Intervals depend on the exact engine and maintenance schedule. For brakes and other wear parts, follow inspection results.'
          : 'Intervalele depind de motorul exact și de planul de service. Pentru frâne și alte piese de uzură, respectă rezultatul verificărilor.'}{' '}
        <a
          href="https://www.ford.ro/service/service-si-intretinere/accidente-si-reparatii/intervale"
          target="_blank"
          rel="noopener noreferrer"
        >
          {en ? 'Example: Ford service intervals' : 'Exemplu: intervalele de service Ford'}
        </a>
      </p>}
    </section>
  );
}
