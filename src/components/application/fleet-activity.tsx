'use client';

import {useEffect,useState} from 'react';
import {localDate} from '@/lib/config';
import type {fleetActivity} from '@/lib/signature28-business';
import {signatureRequest} from './signature-request';
import type {Translate} from './signature27-tools';

type Activity = Awaited<ReturnType<typeof fleetActivity>>;
export function FleetActivity({accountId,fleetId,view,t,money}:{
  accountId:string;fleetId:string;view:'expenses'|'trips';t:Translate;money:(bani:number)=>string;
}) {
  const currentMonth=localDate(new Date(),'Europe/Bucharest').slice(0,7);
  const [month,setMonth]=useState(currentMonth);
  const [retry,setRetry]=useState(0);
  const [result,setResult]=useState<{month:string;data:Activity|null}>();
  useEffect(()=>{
    const controller=new AbortController();
    signatureRequest<Activity>(accountId,'signature28/business/'+fleetId+'/activity?'+new URLSearchParams({month}),{signal:controller.signal})
      .then(data=>{if(!controller.signal.aborted)setResult({month,data});})
      .catch(()=>{if(!controller.signal.aborted)setResult({month,data:null});});
    return ()=>controller.abort();
  },[accountId,fleetId,month,retry]);

  const locale=t('ro-RO','en-GB');
  const current=result?.month===month?result:undefined;
  const activity=current?.data;
  const rows=view==='expenses'?activity?.expenses:activity?.trips;
  const byId=new Map(activity?.cars.map(car=>[car.id,car]));
  const count=view==='expenses'?activity?.expenseCount:activity?.tripCount;
  const distance=(meters:number)=>new Intl.NumberFormat(locale,{style:'unit',unit:'kilometer',maximumFractionDigits:2}).format(meters/1000);
  return <section className="ac-fleet-activity" aria-label={t('Activitatea flotei','Fleet activity')}>
    <label>{t('Luna raportului','Reporting month')}<input type="month" value={month} min="2000-01" max={currentMonth}
      onChange={event=>{const value=event.currentTarget.value;if(value&&event.currentTarget.validity.valid)setMonth(value);}}/></label>
    {!current&&<p role="status">{t('Se încarcă activitatea…','Loading activity…')}</p>}
    {current&&!activity&&<p role="alert">{t('Activitatea nu este disponibilă.','Activity is unavailable.')} <button type="button" onClick={()=>{setResult(undefined);setRetry(n=>n+1);}}>{t('Reîncearcă','Retry')}</button></p>}
    {activity&&<><dl className="ac-signature-kpis">
      <div><dt>{t('Cheltuieli înregistrate','Recorded expenses')}</dt><dd>{activity.expenseCount?money(activity.totalBani):'—'}</dd></div>
      <div><dt>{t('Curse GPS salvate','Saved GPS trips')}</dt><dd>{activity.tripCount}</dd></div>
      <div><dt>{t('Distanță în cursele salvate','Distance in saved trips')}</dt><dd>{activity.tripCount?distance(activity.totalMeters):'—'}</dd></div>
      <div><dt>{t('Carburant alimentat','Fuel purchased')}</dt><dd>{activity.litresPurchased===null?'—':new Intl.NumberFormat(locale,{style:'unit',unit:'liter',maximumFractionDigits:2}).format(activity.litresPurchased)}</dd></div>
      <div><dt>{t('Cost per km GPS salvat','Cost per saved GPS km')}</dt><dd>{activity.costPerGpsKmBani===null?'—':money(activity.costPerGpsKmBani)}</dd></div>
    </dl>
    {activity.costPerGpsKmBani!==null&&<p className="micro">{t('Cheltuielile lunii împărțite la distanța din cursele GPS salvate în aceeași lună.','Monthly expenses divided by distance from saved GPS trips in the same month.')}</p>}
    {rows?.length?<ul className="ac-driver-list">{rows.map(row=>{
      const car=byId.get(row.vehicleId);
      const isExpense='amountBani' in row;
      const date=isExpense?row.date:new Date(row.startedAt).toLocaleString(locale,{timeZone:'Europe/Bucharest',dateStyle:'medium',timeStyle:'short'});
      return <li key={row.id}><div>
        <strong data-user-content>{isExpense?row.title:[car?.brand,car?.model].filter(Boolean).join(' ')}</strong>
        <p>{date}{car&&' · '+car.plate}{isExpense?' · '+row.category:''}</p>
      </div><strong>{isExpense?money(row.amountBani):distance(row.distanceMeters)}</strong></li>;
    })}</ul>:<p>{view==='expenses'?t('Nu există cheltuieli cu valoare cunoscută în luna aleasă.','No expenses with a known amount for the selected month.'):t('Nu există curse GPS salvate în luna aleasă.','No saved GPS trips for the selected month.')}</p>}
    {rows&&count!==undefined&&count>rows.length&&<p>{t('Sunt afișate ultimele 50 de înregistrări. Totalurile acoperă întreaga lună.','Showing the latest 50 entries. Totals cover the entire month.')}</p>}
    </>}
  </section>;
}
