'use client';

import {useEffect, useState} from 'react';
import { financeComparisonPeriod, financeVehicleComparison, type FinanceEntry } from '@/lib/finance-overview';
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
  const [months, setMonths] = useState<1|3|6>(1);
  const { from, to } = financeComparisonPeriod(today, months);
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
    <label>
      {t('Perioada comparației', 'Comparison period')}{' '}
      <select value={months} onChange={event => {
        const value = Number(event.target.value);
        if (value === 1 || value === 3 || value === 6) setMonths(value);
      }}>
        <option value={1}>{t('Ultima lună încheiată','Last completed month')}</option>
        <option value={3}>{t('Ultimele 3 luni încheiate','Last 3 completed months')}</option>
        <option value={6}>{t('Ultimele 6 luni încheiate','Last 6 completed months')}</option>
      </select>
    </label>
    <p>{from} – {to}</p>
    <dl>{cars.map(car=>{
      const distance = distances?.[car.id];
      const { cost, perKm, measuredMonths } = financeVehicleComparison(rows, today, car.id, months, distance);
      return <div key={car.id}>
        <dt data-user-content>{car.brand} {car.model} · {car.plate}</dt>
        <dd>{cost === null ? '—' : money(cost)}</dd>
        <small>{distance == null ? t('Citiri insuficiente','Insufficient readings') : number.format(distance) + ' km'}
          {perKm !== null && ' · ' + money(perKm) + '/km'}</small>
        {measuredMonths < months && <small>{t('Luni cu costuri complete', 'Months with complete costs')} · {measuredMonths}/{months}</small>}
      </div>;
    })}</dl>
    <p>{t('Suma include lunile cu costuri complete. Costul pe km apare când toate lunile au costuri complete și există distanță confirmată. Citirile pot acoperi doar o parte din perioadă.',
      'The total includes months with complete costs. Cost per km is shown when all months have complete costs and a confirmed distance is available. Readings may cover only part of the period.')}</p>
  </section>;
}
