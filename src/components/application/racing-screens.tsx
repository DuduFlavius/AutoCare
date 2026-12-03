'use client';
import { relevantResults } from '@/lib/relevant-search';
import {useState} from 'react';
import {Wrench,Files,CalendarDays,ChevronLeft,ChevronRight,Plus} from 'lucide-react';
import type {dashboard} from '@/lib/service';
import {upcomingMaintenance} from '@/lib/application-home';
import {isPlannedService,calendarRecordDate} from '@/lib/planned-service';
import {useApplicationLanguage,useApplicationLocale} from '../application-locale';
import {FilterSelect} from '../filter-select';
import {PremiumDateInput} from '../premium-date-input';
type Data=Awaited<ReturnType<typeof dashboard>>;type Row=Data['records'][number];
export function RacingMaintenance({data,vehicleId,onVehicle,onOpen,onCreate,today,money}:{data:Data;money:(bani:number)=>string;vehicleId:string;onVehicle:(id:string)=>void;onOpen:(row:Row)=>void;onCreate:()=>void;today:string}){
 const en=useApplicationLanguage()==='en',locale=useApplicationLocale();const [historyDate,setHistoryDate]=useState(''),[historyQuery,setHistoryQuery]=useState('');const cars=data.vehicles.filter(v=>!v.archived),selected=cars.find(v=>v.id===vehicleId)||cars[0];
 const rows=data.records.filter(r=>!r.cancelled&&(!selected||r.vehicleId===selected.id)&&r.kind==='service');
 const completed=rows.filter(r=>r.date&&r.date<=today&&!isPlannedService(r,today));const known=[...new Map(completed.map(r=>[r.id,r])).values()].filter(r=>r.amountKnown!==false),costs={count:known.length,totalBani:known.reduce((sum,r)=>sum+r.amountBani,0)},next=selected?upcomingMaintenance(rows,selected.odometer,null,data.profile.timezone)[0]:null;
 const historyRows=relevantResults(rows.filter(r=>!isPlannedService(r,today)).filter(r=>!historyDate||r.date===historyDate).sort((a,b)=>(b.date||'').localeCompare(a.date||'')),historyQuery,r=>[r.title,r.category,r.notes]);
 const scheduled=rows.filter(row=>isPlannedService(row,today));
 const nextRecord=next&&rows.find(row=>row.id===next.service.id||next.service.id.startsWith(row.id+':'));
 const remaining=next?.status.remainingKm;
 const interval=nextRecord?.odometer!=null&&next?.service.nextKm!=null?next.service.nextKm-nextRecord.odometer:null;
 const progress=remaining!=null&&interval!=null&&interval>0?Math.max(0,Math.min(interval,interval-remaining)):null;
 const dateText=(value:string)=>new Date(value+'T12:00:00Z').toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
 const entry=(row:Row)=><button type="button" key={row.id} onClick={()=>onOpen(row)}>
   <Files size={20} aria-hidden="true"/>
   <span><strong data-user-content>{row.title}</strong><small>{row.date?dateText(row.date):null}{row.odometer!=null?' · '+row.odometer.toLocaleString(locale)+' km':''}</small></span>
   {row.amountKnown&&<span>{money(row.amountBani)}</span>}
   <ChevronRight size={17} aria-hidden="true"/>
 </button>;
 return <section className="rg-maintenance-mobile ac-signature-maintenance">
   <div className="ac-service-tools">
     <FilterSelect aria-label={en?'Vehicle':'Vehicul'} value={selected?.id||''} onChange={event=>onVehicle(event.target.value)}>{cars.map(car=><option key={car.id} value={car.id}>{car.brand} {car.model} · {car.plate}</option>)}</FilterSelect>
     <button type="button" className="primary" onClick={onCreate}><Plus size={18}/>{en?'Add maintenance':'Adaugă intervenție'}</button>
   </div>
   <div className="ac-service-layout">
     <div className="ac-service-plan">
       {next&&<section className="ac-service-panel" aria-labelledby="maintenance-next-title">
         <h2 id="maintenance-next-title">{en?'Next deadline':'Termenul cel mai apropiat'}</h2>
         <button type="button" className="rg-m-next-service" disabled={!nextRecord} onClick={()=>{if(nextRecord)onOpen(nextRecord);}}>
           <Wrench size={24} aria-hidden="true"/>
           <span><strong data-user-content>{next.service.title}</strong><small>{next.service.nextKm!=null?next.service.nextKm.toLocaleString(locale)+' km':next.raw||'—'}</small></span>
           <ChevronRight size={18} aria-hidden="true"/>
         </button>
         {remaining!=null&&<p><strong>{Math.abs(remaining).toLocaleString(locale)} km</strong> {remaining>=0?(en?'remaining':'rămași'):(en?'overdue':'peste termen')}</p>}
         {progress!=null&&interval!=null&&<progress value={progress} max={interval} aria-label={en?'Service interval progress':'Progresul intervalului de întreținere'}/>}
       </section>}
       <section className="ac-service-panel rg-maintenance-history">
         <h2>{en?'Maintenance plan':'Plan de întreținere'}</h2>
         {scheduled.length?scheduled.map(entry):<p>{en?'No work is scheduled for this vehicle.':'Nu sunt intervenții programate pentru acest vehicul.'}</p>}
       </section>
     </div>
     <section className="ac-service-panel rg-maintenance-history ac-maintenance-timeline">
       <div className="ac-service-history-title">
         <h2>{en?'Service history':'Istoric intervenții'}</h2>
         <div className="ac-service-history-count"><strong>{completed.length}</strong><small>{en?'Service entries':'Intervenții'}</small></div>
         {costs.count>0&&<small>{en?'Recorded costs':'Cost înregistrat'} · {money(costs.totalBani)}</small>}
       </div>
       <div className="ac-maintenance-filters">
         <label>{en?'Date':'Data'}<PremiumDateInput type="date" value={historyDate} onChange={event=>setHistoryDate(event.target.value)}/></label>
         <label>{en?'Search work':'Caută intervenția'}<input type="search" value={historyQuery} onChange={event=>setHistoryQuery(event.target.value)} placeholder={en?'Oil, brakes, repair…':'Ulei, frâne, reparație…'}/></label>
         {(historyDate||historyQuery)&&<button type="button" onClick={()=>{setHistoryDate('');setHistoryQuery('');}}>{en?'Clear filters':'Șterge filtrele'}</button>}
       </div>
       {historyRows.length?historyRows.map(entry):<p>{en?'No interventions found for these filters.':'Nu există intervenții pentru filtrele selectate.'}</p>}
     </section>
   </div>
 </section>;

}
export function RacingCalendar({data,onOpen,onCreate,today}:{data:Data;onOpen:(row:Row)=>void;onCreate:(day:string)=>void;today:string}){
 const en=useApplicationLanguage()==='en',locale=useApplicationLocale();const [month,setMonth]=useState(today.slice(0,7)),[selected,setSelected]=useState(today),[vehicle,setVehicle]=useState('');
 const [year,m]=month.split('-').map(Number),days=new Date(Date.UTC(year,m,0)).getUTCDate(),offset=(new Date(Date.UTC(year,m-1,1)).getUTCDay()+6)%7;
 const rows=data.records.filter(r=>!r.cancelled&&(!vehicle||r.vehicleId===vehicle)&&data.vehicles.some(v=>!v.archived&&v.id===r.vehicleId));
 const events=rows.filter(r=>calendarRecordDate(r,today)===selected);
 const move=(delta:number)=>{const n=new Date(Date.UTC(year,m-1+delta,1)).toISOString().slice(0,7);setMonth(n);setSelected(n+'-01');};
 return <section className="rg-calendar ac-signature-calendar"><div className="ac-service-tools"><FilterSelect value={vehicle} aria-label={en?'Calendar vehicle':'Mașina din calendar'} onChange={e=>setVehicle(e.target.value)}><option value="">{en?'All vehicles':'Toate mașinile'}</option>{data.vehicles.filter(v=>!v.archived).map(v=><option key={v.id} value={v.id}>{v.brand} {v.model} · {v.plate}</option>)}</FilterSelect><button type="button" className="primary" onClick={()=>onCreate(selected)}><Plus size={18}/>{en?'Add event':'Adaugă eveniment'}</button></div><div className="rg-month"><header><button aria-label={en?'Previous month':'Luna precedentă'} onClick={()=>move(-1)}><ChevronLeft size={19}/></button><strong>{new Date(Date.UTC(year,m-1,1)).toLocaleDateString(locale,{month:'long',year:'numeric',timeZone:'UTC'})}</strong><button aria-label={en?'Next month':'Luna următoare'} onClick={()=>move(1)}><ChevronRight size={19}/></button></header><div className="rg-month-grid">{Array.from({length:7},(_,i)=><small key={'weekday'+i}>{new Date(Date.UTC(2026,10,16+i)).toLocaleDateString(locale,{weekday:'short',timeZone:'UTC'})}</small>)}{Array.from({length:offset},(_,i)=><span key={'gap'+i}/>)}{Array.from({length:days},(_,i)=>{const day=month+'-'+String(i+1).padStart(2,'0');return <button key={day} aria-label={day} aria-pressed={selected===day} data-events={rows.some(r=>calendarRecordDate(r,today)===day)} onClick={()=>setSelected(day)}>{i+1}</button>;})}</div></div><div className="rg-calendar-events"><h2>{new Date(selected+'T12:00:00Z').toLocaleDateString(locale,{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})}</h2>{events.map(r=><button key={r.id} onClick={()=>onOpen(r)}><CalendarDays size={24}/><span><strong data-user-content>{r.title}</strong><small data-user-content>{data.vehicles.find(v=>v.id===r.vehicleId)?.plate} · {r.kind==='document'?(en?'Document expiry':'Expirare document'):(en?'Maintenance':'Întreținere')}</small></span><ChevronRight size={17}/></button>)}{!events.length&&<p>{en?'No events for this day.':'Niciun eveniment în această zi.'}</p>}</div></section>;
}
