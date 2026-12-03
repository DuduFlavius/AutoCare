'use client';
import { financeTimeline, type FinanceEntry } from '@/lib/finance-overview';
import { SignaturePlot } from './signature-plot';
import { useApplicationLanguage, useApplicationLocale } from '../application-locale';
export function MobileFinanceOverview({rows,today,money,period,onPeriod,variant="line"}:{rows:FinanceEntry[];today:string;money:(bani:number)=>string;period:string;onPeriod:(period:string)=>void;onFilters:()=>void;filtersOpen:boolean;variant?:"line"|"bars"}){
 const en=useApplicationLanguage()==='en',locale=useApplicationLocale();
 const length=period==='month'?1:period==='year'?Number(today.slice(5,7)):period==='6'?6:period==='24'?24:period==='all'?null:12;
 const report=financeTimeline(rows,today,length);
 const points=report.buckets.map(bucket=>({
   key:bucket.key,
   label:bucket.key.length===4?bucket.key:new Date(bucket.key+'-01T12:00:00Z').toLocaleDateString(locale,{month:'short',timeZone:'UTC'}),
   value:bucket.count?bucket.bani:null,
 }));
 return <div className="ac-mobile-finance" data-chart-variant={variant}><section className="ac-m-finance-total"><span>{en?'Total expenses':'Total cheltuieli'}</span><strong>{report.count?money(report.totalBani):'—'}</strong>
  <SignaturePlot compact mode={variant==='bars'?'bar':'line'} zeroBaseline accent="cost" points={points} format={money}
    title={en?'Recorded expenses by period':'Cheltuieli înregistrate pe perioade'}
    selectLabel={en?'Select an expense period':'Alege perioada pentru cheltuieli'}
    empty={en?'Add your first expense to see its history.':'Adaugă prima cheltuială pentru a vedea evoluția.'}/>
  <small>{en?'Recorded costs only':'Doar costurile înregistrate'}</small></section><div className="ac-m-finance-periods">{[['6',en?'6M':'6L'],['12',en?'1Y':'1A'],['24',en?'2Y':'2A'],['all',en?'All':'Tot']].map(([id,label])=><button key={id} aria-pressed={(id==='12'&&!['6','24','all','month'].includes(period))||period===id} onClick={()=>onPeriod(id)}>{label}</button>)}</div></div>;
}
