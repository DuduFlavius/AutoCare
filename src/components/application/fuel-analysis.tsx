'use client';
import { useState } from 'react';
import { Fuel, Droplets, Gauge, Receipt } from 'lucide-react';
import { SignaturePlot } from './signature-plot';
import { fuelIntervals, readFuelFill } from '@/lib/fuel-log';
import { financeGroup } from '@/lib/finance-overview';
import type { dashboard } from '@/lib/service';

type Row = Awaited<ReturnType<typeof dashboard>>['records'][number];

export function FuelAnalysis({rows, en, locale, money, from, to}:{
  rows:Row[];en:boolean;locale:string;money:(bani:number)=>string;from?:string;to:string;
}) {
  const [view,setView]=useState<'consumption'|'price'|'cost'|'history'>('consumption');
  const t=(ro:string,english:string)=>en?english:ro;
  const number=new Intl.NumberFormat(locale,{maximumFractionDigits:2});
  const day=new Intl.DateTimeFormat(locale,{day:'numeric',month:'short',year:'2-digit',timeZone:'UTC'});
  const monthDate=new Intl.DateTimeFormat(locale,{month:'short',year:'2-digit',timeZone:'UTC'});
  const label=(s:string)=>day.format(new Date(s+'T12:00:00Z'));
  const eligible=rows.filter(row=>!row.cancelled&&row.kind==='expense'&&financeGroup(row)==='Combustibil'&&row.date&&row.date<=to);
  const active=eligible.filter(row=>!from||row.date!>=from).sort((a,b)=>a.date!.localeCompare(b.date!));
  const recorded=active.flatMap(row=>{const fill=readFuelFill(row.parts);return fill?[{row,fill}]:[];});
  const priced=recorded.filter(({row})=>row.amountKnown!==false);
  const liters=recorded.reduce((sum,{fill})=>sum+fill.liters,0);
  const pricedLiters=priced.reduce((sum,{fill})=>sum+fill.liters,0);
  const cost=priced.reduce((sum,{row})=>sum+row.amountBani,0);
  const perVehicle=new Map<string,Row[]>();
  for (const row of eligible) {
    const same=perVehicle.get(row.vehicleId);
    if(same)same.push(row);else perVehicle.set(row.vehicleId,[row]);
  }
  const intervals=[...perVehicle.values()].flatMap(list=>fuelIntervals(list)).filter(row=>!from||row.date>=from).sort((a,b)=>a.date.localeCompare(b.date));
  const measured=intervals.reduce((sum,row)=>sum+row.distance,0);
  const used=intervals.reduce((sum,row)=>sum+row.liters,0);
  const costed=intervals.filter(row=>row.costBani!==null);
  const measuredCost=costed.reduce((sum,row)=>sum+(row.costBani??0),0);
  const paidDistance=costed.reduce((sum,row)=>sum+row.distance,0);
  const months=new Map<string,number>();
  for (const row of active) if(row.amountKnown!==false) {
    const month=row.date!.slice(0,7);
    months.set(month,(months.get(month)??0)+row.amountBani);
  }
  const consumption=(value:number)=>number.format(value)+' L/100 km';
  const unit=(value:number)=>money(value)+' / L';
  const metrics=[
    [Gauge,t('Consum mediu','Average consumption'),measured?consumption(100*used/measured):'—'],
    [Fuel,t('Preț mediu pe litru','Average price per litre'),pricedLiters?unit(cost/pricedLiters):'—'],
    [Receipt,t('Cost per kilometru','Cost per kilometre'),paidDistance?money(measuredCost/paidDistance)+' / km':'—'],
    [Droplets,t('Cantitate înregistrată','Recorded volume'),recorded.length?number.format(liters)+' L':'—'],
  ] as const;
  const points=view==='price'?priced.map(({row,fill})=>({key:row.id,label:label(row.date!),value:row.amountBani/fill.liters}))
    :view==='cost'?[...months].map(([key,value])=>({key,label:monthDate.format(new Date(key+'-01T12:00:00Z')),value}))
    :intervals.map((row,i)=>({key:String(i),label:label(row.date),value:100*row.liters/row.distance,detail:number.format(row.distance)+' km'}));
  return <section className="rg-fuel-analysis" aria-label={t('Analiza alimentărilor','Fuel analysis')}>
    <header className="sig-fuel-summary">
      <div className="sig-fuel-primary"><Gauge size={25} aria-hidden="true"/><div><h3>{metrics[0][1]}</h3><strong>{metrics[0][2]}</strong></div></div>
      <dl>{metrics.slice(1).map(([Icon,name,value])=><div key={name}><Icon size={18} aria-hidden="true"/><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
    </header>
    <div className="sig-fuel-series"><nav aria-label={t('Statistici combustibil','Fuel statistics')}>
      {([
        ['consumption',t('Consum','Consumption')],['price',t('Preț pe litru','Price per litre')],['cost',t('Cost lunar','Monthly cost')],['history',t('Istoric','History')],
      ] as const).map(([id,name])=><button type="button" key={id} aria-pressed={id===view} onClick={()=>setView(id)}>{name}</button>)}
    </nav>
    {view==='history'?<div className="rg-fuel-ledger">
      {active.length?<table><thead><tr><th>{t('Data','Date')}</th><th>{t('Cantitate','Volume')}</th><th>{t('Cost','Cost')}</th></tr></thead>
      <tbody>{[...active].reverse().map(row=>{const fill=readFuelFill(row.parts);return <tr key={row.id}><td>{label(row.date!)}</td><td>{fill?number.format(fill.liters)+' L':'—'}</td><td>{row.amountKnown===false?'—':money(row.amountBani)}</td></tr>;})}</tbody></table>
      :<p>{t('Nu există alimentări în acest interval.','No fill-ups in this period.')}</p>}
    </div>:<SignaturePlot accent="fuel" key={view+':'+from+':'+to} points={points} title={t('Statistici alimentări','Fuel statistics')}
      mode={view==='price'?'line':'bar'} zeroBaseline={view!=='price'}
      selectLabel={t('Alege punctul din grafic','Choose chart point')}
      format={view==='price'?unit:view==='cost'?money:consumption}
      empty={t('Nu sunt suficiente date confirmate pentru acest grafic.','There is not enough confirmed data for this chart.')}/>}
    </div><small>{t('Consumul și costul pe kilometru folosesc intervale închise între două plinuri pentru același vehicul.','Consumption and cost per kilometre use completed intervals between two full tanks for the same vehicle.')}</small>
  </section>;
}
