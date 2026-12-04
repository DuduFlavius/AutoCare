'use client';

import {useEffect, useState} from 'react';
import { financeOverview, type FinanceEntry } from '@/lib/finance-overview';
import { useApplicationLanguage } from '../application-locale';

export default function MoneyVehicleComparison({cars, rows, today, accountId, preview, money}: {
  cars: ReadonlyArray<{id:string; brand:string;model:string;plate:string}>;
  rows: FinanceEntry[];
  today:string;
  accountId:string;
  preview:boolean;
  money:(bani:number)=>string;
}) {
  const en = useApplicationLanguage() === 'en';
  const t = (ro:string, english:string) => en ? english : ro;
  const [results,setResults] = useState<{key:string; distances:Record<string,number>|null}>();
  const [year,month] = today.slice(0,7).split('-').map(Number);
  const from = new Date(Date.UTC(year,month-2,1)).toISOString().slice(0,10);
  const to = new Date(Date.UTC(year,month-1,0)).toISOString().slice(0,10);
  const key = accountId + ':' + from + ':' + to;
  useEffect(()=>{
    if (preview || cars.length < 2) return;
    const controller = new AbortController();
    const query = new URLSearchParams({from,to});
    void fetch('/api/v1/reports/distances?' + query, {
      signal:controller.signal,cache:'no-store',headers:{'X-AutoCare-Account':accountId},
    }).then(response => response.ok ? response.json() : null)
      .then(distances=>{if(!controller.signal.aborted)setResults({key,distances});})
      .catch(()=>{if(!controller.signal.aborted)setResults({key,distances:null});});
    return ()=>controller.abort();
  },[accountId,cars.length,from,key,preview,to]);
  if (cars.length < 2) return null;
  const distances = results?.key === key ? results.distances : null;
  const number = new Intl.NumberFormat(en ? 'en-GB' : 'ro-RO',{maximumFractionDigits:1});
  return <section className="ac-finance-card rg-money-projection">
    <h3>{t('Comparație între vehicule','Vehicle comparison')}</h3>
    <p>{t('Ultima lună încheiată','Last completed month')} · {from} – {to}</p>
    <dl>{cars.map(car=>{
      const report = financeOverview(rows,today,car.id);
      const distance = distances?.[car.id];
      const cost = report.previousMonthKnown ? report.previousMonthBani : null;
      const perKm = cost !== null && distance != null && distance > 0 ? Math.round(cost/distance) : null;
      return <div key={car.id}>
        <dt data-user-content>{car.brand} {car.model} · {car.plate}</dt>
        <dd>{cost === null ? '—' : money(cost)}</dd>
        <small>{distance == null ? t('Citiri insuficiente','Insufficient readings') : number.format(distance) + ' km'}
          {perKm !== null && ' · ' + money(perKm) + '/km'}</small>
      </div>;
    })}</dl>
    <p>{t('Costul pe km folosește distanța dintre citirile confirmate din lună. Citirile pot acoperi doar o parte din lună.',
      'Cost per km uses the distance between confirmed readings within the month. Readings may cover only part of the month.')}</p>
  </section>;
}
