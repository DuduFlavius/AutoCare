'use client';

import {useState} from 'react';
import { predictEnabled } from '@/lib/premium-release-flags';
import { useApplicationLanguage, useApplicationLocale } from './application-locale';
import DailyMileageInput from './daily-mileage-input';
import { rankMaintenanceForecasts } from '@/lib/maintenance-schedule';
import { CalendarClock, TrendingUp } from 'lucide-react';
import { useMileageUsage } from './use-mileage-usage';
import { forecastDuration } from '@/lib/service-forecast';
type Due = {
  id: string;
  title: string;
  nextKm: number | null;
  lastKm?: number | null;
  lastDate?: string | null;
  expiresAt?: string | Date | null;
  budgetBani?:number|null;
  historyIntervals?:number;
};
export default function ServiceForecastCards({
  vehicleId,
  currentKm,
  services,
  preview,
  timezone = 'Europe/Bucharest',
  onUpdateMileage,
  dashboard=false,
}: {
  vehicleId: string;
  currentKm: number;
  services: Due[];
  preview: boolean;
  timezone?: string;
  onUpdateMileage?: () => void;
  dashboard?:boolean;
}) {
  const language = useApplicationLanguage(),
    locale = useApplicationLocale(),
    en = language === 'en';
  const [view,setView]=useState<'thresholds'|'calendar'>('thresholds');
  const usage = useMileageUsage(vehicleId, currentKm, preview);
  const { confirmed, loading, lastReadingAt, dailyKm, manualDailyKm } = usage;
  if (!services.length) return null;
  const forecasts=rankMaintenanceForecasts(services,currentKm,dailyKm,timezone);
  const upcoming=forecasts.flatMap(({service,estimate,raw})=> {
    const date=raw && estimate?.basis==='time' ? raw : estimate?.estimatedDate;
    return date ? [{service,date}]:[];
  }).sort((a,b)=>a.date.localeCompare(b.date));
  const predictive=predictEnabled();
  const datedBudget=upcoming.filter(item=>item.service.budgetBani!=null);
  const formatMoney=new Intl.NumberFormat(locale,{style:'currency',currency:'RON'});
  return (
    <section
      className="ac-forecast-list"
      data-workspace-ui
      aria-label={en ? 'Maintenance estimates' : 'Estimări revizii'}
    >
      <header>
        <CalendarClock size={20} />
        <div>
          <h4>{en ? 'When is the next service due?' : 'Când urmează întreținerea?'}</h4>
          <p>
            {en
              ? 'The earlier of your mileage threshold and calendar deadline.'
              : 'Primul termen atins: kilometrajul sau data calendaristică.'}
          </p>
        </div>
      </header>
      <div className="forecast-reading-stamp">
        <p>
          {en ? 'Confirmed odometer: ' : 'Kilometraj confirmat: '}
          {new Intl.NumberFormat(locale).format(currentKm)} km
          <br />
          {lastReadingAt
            ? (en ? 'Latest reading: ' : 'Ultima citire: ') +
              new Date(lastReadingAt).toLocaleString(locale, { timeZone: timezone })
            : en
              ? 'No dated reading available. Update the odometer for a current estimate.'
              : 'Nu există o citire datată disponibilă. Actualizează kilometrajul pentru o estimare curentă.'}
        </p>
        {onUpdateMileage && (
          <button type="button" onClick={onUpdateMileage}>
            {en ? 'Update mileage' : 'Actualizează kilometrajul'}
          </button>
        )}
      </div>
      <DailyMileageInput key={vehicleId} usage={usage} />
      {dashboard&&predictive&&<div className="ac-signature-actions" role="group" aria-label={en?'Forecast view':'Vizualizare estimări'}>
        <button type="button" aria-pressed={view==='thresholds'} onClick={()=>setView('thresholds')}>{en?'Thresholds':'Praguri'}</button>
        <button type="button" aria-pressed={view==='calendar'} onClick={()=>setView('calendar')}>{en?'Calendar':'Calendar'}</button>
      </div>}
      {predictive&&(!dashboard||view==='calendar')&&<details open={dashboard?true:undefined} className="forecast-service-card">
        <summary>{en?'Predictive calendar':'Calendar predictiv'}</summary>
        {upcoming.length ? <ol>{upcoming.map(({service,date})=><li key={service.id}>
          <time dateTime={date}>{new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'UTC'}).format(new Date(date+'T12:00:00Z'))}</time>
          {' · '}<span data-user-content>{service.title}</span>
          {service.historyIntervals && <small>{en?' · Estimate from your service history':' · Estimare din istoricul tău'}</small>}
          {service.budgetBani!=null&&<> · {formatMoney.format(service.budgetBani/100)}</>}
        </li>)}</ol> : <p>{en?'No dated estimates yet.':'Nu sunt încă termene estimabile.'}</p>}
        {datedBudget.length>0&&<small>{en?'Total of saved estimates for dated items: ':'Totalul estimărilor salvate pentru lucrările cu termen: '}
          {formatMoney.format(datedBudget.reduce((sum,item)=>sum+item.service.budgetBani!,0)/100)}</small>}
      </details>}
      {(!dashboard||view==='thresholds')&&forecasts.map(
        ({ service, estimate, status, raw }) => {
          if (!estimate) return <article className="forecast-service-card" key={service.id}>
            <strong data-user-content>{service.title}</strong>
            <span className="forecast-maintenance-state">{en ? 'Interval not set' : 'Interval neconfigurat'}</span>
            <p>{en ? 'Set the oil change interval in kilometers or months in the service record. No deadline is guessed.' : 'Completează intervalul schimbului de ulei în kilometri sau luni la editarea intervenției. Nu estimăm un termen fără date.'}</p>
          </article>;
          const { remainingKm: kmLeft, calendarDays, progress } = status;
          const overdue = status.state === 'overdue',
            due = status.state === 'due';
          const soon =
            status.state === 'soon' ||
            (estimate.days !== null && estimate.days > 0 && estimate.days <= 30);
          const state = overdue
            ? en
              ? 'Overdue'
              : 'Depășit'
            : due
              ? en
                ? 'Due'
                : 'Scadent'
              : soon
                ? en
                  ? 'Due soon'
                  : 'Se apropie'
                : en
                  ? 'Within interval'
                  : 'În termen';
          return (
            <article className="forecast-service-card" key={service.id}>
              <strong data-user-content>
                {service.title || (en ? 'Scheduled maintenance' : 'Revizie programată')}
              </strong>
              <span
                className={
                  'forecast-maintenance-state ' +
                  (overdue || due ? 'is-due' : soon ? 'is-soon' : 'is-valid')
                }
              >
                {state}
              </span>
              <div className="forecast-result">
                <span>
                  {loading && manualDailyKm === null
                    ? en
                      ? 'Updating estimate…'
                      : 'Se actualizează estimarea…'
                    : forecastDuration(estimate.days, language)}
                </span>
                {estimate.remainingKm !== null && (
                  <small>
                    {new Intl.NumberFormat(locale).format(estimate.remainingKm)}{' '}
                    {en ? 'km remaining' : 'km rămași'}
                  </small>
                )}
              </div>
              <div className="forecast-thresholds">
                {calendarDays !== null && (
                  <small>
                    {en ? 'Calendar limit: ' : 'Limită de timp: '}
                    {Math.abs(calendarDays)} {en ? 'days' : 'zile'}
                    {calendarDays < 0
                      ? en
                        ? ' overdue'
                        : ' depășite'
                      : en
                        ? ' remaining'
                        : ' rămase'}{' '}
                    · {raw}
                  </small>
                )}
                {service.nextKm !== null && (
                  <small>
                    {en ? 'Mileage limit: ' : 'Prag kilometraj: '}
                    {new Intl.NumberFormat(locale).format(service.nextKm)} km
                    {kmLeft !== null && kmLeft < 0
                      ? ' · ' +
                        new Intl.NumberFormat(locale).format(Math.abs(kmLeft)) +
                        (en ? ' km overdue' : ' km depășiți')
                      : ''}
                  </small>
                )}
                {progress !== null && (
                  <label>
                    {status.progressBasis === 'time'
                      ? en
                        ? 'Time interval used'
                        : 'Interval de timp parcurs'
                      : en
                        ? 'Mileage interval used'
                        : 'Interval parcurs'}{' '}
                    · {progress}%
                    <progress max={100} value={progress} />
                  </label>
                )}
              </div>
              {estimate.estimatedDate && (
                <p>
                  {en ? 'Estimated date: ' : 'Dată estimată: '}
                  {new Date(estimate.estimatedDate + 'T12:00:00Z').toLocaleDateString(locale, {
                    timeZone: 'UTC',
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
              )}
              {service.historyIntervals ? <p className="micro">{en
                ? `Estimate from ${service.historyIntervals} comparable intervals in your service history. Confirm the interval with the manufacturer's maintenance schedule.`
                : `Estimare din ${service.historyIntervals} intervale comparabile din istoricul tău. Confirmă intervalul în planul de întreținere al producătorului.`}</p> : null}
              <small>
                {estimate.days === null
                  ? en
                    ? 'No reliable date yet.'
                    : 'Data nu poate fi estimată încă.'
                  : estimate.basis === 'both'
                    ? en
                      ? 'Based on the earlier mileage or calendar deadline.'
                      : 'Se ia în calcul termenul care apare primul: kilometraj sau dată.'
                    : estimate.basis === 'time'
                      ? en
                        ? 'Based on the saved calendar deadline.'
                        : 'Pe baza datei calendaristice salvate.'
                      : en
                        ? 'Based on confirmed mileage and daily usage.'
                        : 'Pe baza kilometrilor confirmați și a utilizării zilnice.'}
              </small>
            </article>
          );
        },
      )}
      <p className="forecast-source">
        <TrendingUp size={14} />
        {manualDailyKm !== null
          ? en
            ? `Using your saved average: ${manualDailyKm} km/day, for all maintenance on this vehicle.`
            : `Se folosește media salvată de tine: ${manualDailyKm} km/zi, pentru toată întreținerea acestei mașini.`
          : confirmed?.dailyKm != null
            ? en
              ? `Based on ${confirmed.samples} readings over ${Math.round(confirmed.sampleDays)} days.`
              : `Pe baza a ${confirmed.samples} citiri, pe ${Math.round(confirmed.sampleDays)} zile.`
            : en
              ? 'Two consistent readings at least a day apart are needed. You can enter your own daily average.'
              : 'Sunt necesare două citiri coerente, la cel puțin o zi distanță. Poți introduce propria medie zilnică.'}
      </p>
      <p className="micro">
        {en
          ? 'Planning estimate from the intervals saved in your service record. Check those intervals against your vehicle’s manufacturer schedule.'
          : 'Estimare pentru planificare, bazată pe intervalele salvate în fișa intervenției. Verifică dacă acestea corespund planului de service al producătorului.'}
      </p>
    </section>
  );
}
