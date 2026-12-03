'use client';

import { useState } from 'react';
import { ArrowUpRight, ChartNoAxesCombined } from 'lucide-react';
import { AndroidHomeBreakdown, AndroidHomeChart, type HomePoint } from './android-home-chart';
import { expenseDay, expenseSelection } from '@/lib/finance-selection';
import { financeGroup, type FinanceEntry } from '@/lib/finance-overview';
import { fuelIntervals } from '@/lib/fuel-log';
import { confirmedMonthlyMileage, mileageSeries } from '@/lib/mileage-history';
import { translateApplicationCopy } from '@/lib/application-language';
import type { OdometerReading } from '@/lib/smartdrive-metrics';

const sections = [
  ['cost', 'Cheltuieli', 'Expenses'],
  ['mileage', 'Kilometraj', 'Odometer'],
  ['distance', 'Distanțe', 'Distance'],
  ['fuel', 'Consum', 'Fuel consumption'],
  ['service', 'Întreținere', 'Service costs'],
  ['category', 'Categorii', 'Categories'],
] as const;
type Section = typeof sections[number][0];
type View = { points: HomePoint[]; mode: 'bar'|'step'|'line'; format: (value: number) => string; headline?: string };

export function AndroidHomeTrends({ rows, entries, readings, today, timezone, en, locale, money, onOpen, onReports, cumulative=false }: {
  rows: FinanceEntry[]; entries: FinanceEntry[]; readings: OdometerReading[]; today:string; timezone:string;
  en:boolean; locale:string; money:(bani:number)=>string; onOpen:(section:Section)=>void; onReports?:()=>void; cumulative?:boolean;
}) {
  const [section, setSection] = useState<Section>('cost');
  const [period, setPeriod] = useState(6);
  const t=(ro:string,english:string)=>en?english:ro;
  const [year,month]=today.split('-').map(Number);
  const from = period ? new Date(Date.UTC(year, month - period, 1)).toISOString().slice(0, 10) : undefined;
  const active = expenseSelection(entries, today, from);
  const valid = rows.filter(row=>!row.cancelled&&row.date&&row.date<=today);
  const label = (day: string) => new Date(day+'T12:00:00Z').toLocaleDateString(locale,{day:'numeric', month:'short',timeZone:'UTC'});
  const monthLabel = (month:string) => new Date(month+'-01T12:00:00Z').toLocaleDateString(locale,{month:'short',...(period!==6&&{year:'2-digit'}),timeZone:'UTC'});
  const km = (value:number) => value.toLocaleString(locale,{maximumFractionDigits:0})+' km';
  const liters = (value:number) => value.toLocaleString(locale,{maximumFractionDigits:2})+' L/100 km';
  const availableReadings = mileageSeries(readings.map((row,i)=>({...row,id:String(i),createdAt:row.recordedAt,source:''})),timezone,from,today);
  const measured=confirmedMonthlyMileage(availableReadings.rows,from??'',today);
  const aggregate = (source: FinanceEntry[]) => {
    const months = new Map<string,number>();
    for (const row of source) {
      const key = row.date!.slice(0,7);
      months.set(key,(months.get(key)??0)+row.amountBani);
    }
    return [...months].sort(([a],[b])=>a.localeCompare(b)).map(([key,value])=>({key,label:monthLabel(key),value}));
  };
  const costsByMonth=aggregate(active.known);
  let balance=0;
  const costPoints=costsByMonth.map(point=>({...point,value:cumulative?(balance+=point.value):point.value}));
  const services = active.known.filter(row=>row.kind==='service');
  const fuel = fuelIntervals(valid.map(row=>({...row,category:financeGroup(row)}))).filter(row=>!from||row.date>=from);
  const readingStart=expenseDay(availableReadings.first?.date??today);
  const readingEnd=expenseDay(availableReadings.last?.date??today);
  const groups = new Map<string,number>();
  for (const row of active.known) {
    const key=financeGroup(row);
    groups.set(key,(groups.get(key)??0)+row.amountBani);
  }
  const categories=[...groups].sort((a,b)=>b[1]-a[1]).map(([key,value])=>({key,label:translateApplicationCopy(key,en?'en':'ro'),value}));
  const views:Record<Section,View>={
    cost:{points:costPoints,mode:cumulative?'step':'bar',format:money,headline:active.known.length?money(active.total):undefined},
    mileage:{points:availableReadings.rows.map(row=>({key:row.id,label:label(row.date),value:row.odometer,position:readingEnd===readingStart?undefined:(expenseDay(row.date)-readingStart)/(readingEnd-readingStart)})),mode:'line',format:km},
    distance:{points:measured.months.flatMap(row=>row.distance==null?[]:[{key:row.month,label:monthLabel(row.month),value:row.distance}]),mode:'bar',format:km,headline:availableReadings.distance==null?undefined:km(availableReadings.distance)},
    fuel:{points:fuel.map((row,i)=>({key:String(i),label:label(row.date),value:100*row.liters/row.distance})),mode:'line',format:liters},
    service:{points:aggregate(services),mode:'bar',format:money,headline:services.length?money(services.reduce((sum,row)=>sum+row.amountBani,0)):undefined},
    category:{points:categories,mode:'bar',format:money},
  };
  const current=views[section];
  const title=sections.find(row=>row[0]===section)![en?2:1];
  return <section className="a21-analytics" aria-label={t('Statistici vehicul','Vehicle statistics')}>
    <header className="a21-analytics-heading">
      <span className="a21-tile-icon"><ChartNoAxesCombined size={21}/></span>
      <h2>{title}</h2>
      <button type="button" className="a21-chart-link" onClick={()=>onOpen(section)} aria-label={t('Deschide modulul ','Open ')+title}>
        {current.headline&&<strong>{current.headline}</strong>}<ArrowUpRight size={17} aria-hidden="true"/>
      </button>
    </header>
    <div className="a21-chart-toolbar">
      <div className="a21-period" role="group" aria-label={t('Perioada graficului','Chart period')}>
        {[6,12,0].map(value=><button type="button" key={value} aria-pressed={period===value} onClick={()=>setPeriod(value)}>{value?value+t(' luni',' months'):t('Tot','All')}</button>)}
      </div>
      <label className="a21-chart-picker"><span className="sr-only">{t('Tip grafic','Chart type')}</span>
        <select value={section} onChange={event=>setSection(event.target.value as Section)}>
          {sections.map(item=><option key={item[0]} value={item[0]}>{item[en?2:1]}</option>)}
        </select>
      </label>
    </div>
    {section==='category'?<AndroidHomeBreakdown key={period} points={current.points} en={en} format={current.format}/>
      :<AndroidHomeChart key={section+':'+period} en={en} points={current.points} connectBars={section==='cost'&&!cumulative} mode={current.mode} format={current.format} title={title}/>}
    {section==='distance'&&measured.unallocated>0&&<p className="a21-chart-note">{t('Distanță confirmată între luni','Confirmed distance between months')} · {km(measured.unallocated)}</p>}
    {onReports&&<button className="a21-text-link" type="button" onClick={onReports}>{t('Deschide rapoartele','Open reports')}<ArrowUpRight size={15}/></button>}
  </section>;
}
