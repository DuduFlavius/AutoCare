'use client';

import { predictEnabled } from '@/lib/premium-release-flags';
import {FilterSelect} from '@/components/filter-select';

import { useState } from 'react';
import { CalendarClock, Gauge, Route, Wrench } from 'lucide-react';
import ServiceForecastCards from './service-forecast-cards';
import {currentHomeMaintenance} from '@/lib/application-home';
import {parseServiceDetails} from '@/lib/service-details';
import {isPlannedService} from '@/lib/planned-service';
import {localDate} from '@/lib/config';
import {historicalOilForecast} from '@/lib/predict-history';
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
    const cost=Number(parseServiceDetails(record.parts??'').budgetEstimat);
    return targets.map((target,index)=>({...target,budgetBani:predictive&&index===0&&Number.isFinite(cost)&&cost>=0 ? Math.round(cost*100):null}));
  });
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
      {services.length || fromHistory ? (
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
      )}
      <p className="micro">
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
      </p>
    </section>
  );
}
