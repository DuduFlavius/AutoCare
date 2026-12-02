'use client';
import type {ReactNode} from 'react';
import {FirstVehicleBenefits} from './empty-state';
import {homeDocument,selectActiveVehicle,upcomingMaintenance} from '@/lib/application-home';
import {fuelConsumption} from '@/lib/fuel-log';
import {mileageSeries} from '@/lib/mileage-history';
import type {OdometerReading} from '@/lib/smartdrive-metrics';
import {FilterSelect} from '../filter-select';
import {SignatureDonut, SignaturePlot} from './signature-plot';
import { CalendarDays, CarFront, ChevronRight, Files, Fuel, Gauge, Plus, Sparkles, Coins, Wrench, ShieldCheck } from 'lucide-react';
import type { dashboard } from '@/lib/service';
import { useApplicationLanguage, useApplicationLocale } from '../application-locale';
import { financeOverview } from '@/lib/finance-overview';
import { isPlannedService } from '@/lib/planned-service';
import { translateApplicationCopy } from '@/lib/application-language';
import { parseServiceDetails } from '@/lib/service-details';
import { documentStatus, localDate } from '@/lib/config';

type Data=Awaited<ReturnType<typeof dashboard>>;
type RecordRow=Data['records'][number];
export function MobileCockpit({data,selectedVehicle,onSelectVehicle,navigate,onDrill=(tab)=>navigate(tab),onVehicle,onCreate,onRecord,onNextService,money,exchangeNote,smartDrive,readings=[]}:{
 data:Data;selectedVehicle:string;onSelectVehicle:(id:string)=>void;onDrill?:(tab:string,vehicleId:string,ids:string[],label:string)=>void;navigate:(tab:string)=>void;onVehicle:(id:string)=>void;
 onCreate:(kind:'vehicle'|'service'|'document'|'expense',vehicleId?:string)=>void;onRecord:(row:RecordRow)=>void;onNextService:()=>void;money:(bani:number)=>string;exchangeNote:string;smartDrive?:ReactNode;readings?:OdometerReading[];
}){
 const en=useApplicationLanguage()==='en',locale=useApplicationLocale();
 const t=(ro:string,enText:string)=>en?enText:ro;
 const car=selectActiveVehicle(data.vehicles,selectedVehicle);
 const today=localDate(new Date(),data.profile.timezone);
 const rows=data.records.filter(row=>row.vehicleId===car?.id&&!row.cancelled);
 const finance=financeOverview(rows,today,car?.id??'');
 const next=car?upcomingMaintenance(rows,car.odometer,null,data.profile.timezone)[0]:undefined;
 const recent=[...finance.entries].filter(row=>row.date&&row.date<=today).sort((a,b)=>(b.date??'').localeCompare(a.date??'')).slice(0,3);
 const date=(value:string)=>new Date(value+'T12:00:00Z').toLocaleDateString(locale,{day:'numeric',month:'short',timeZone:'UTC'});
 const active=data.vehicles.filter(row=>!row.archived);
 const consumption=fuelConsumption(rows.filter(row=>row.date&&row.date<=today));
 const km=(value:number)=>value.toLocaleString(locale,{maximumFractionDigits:0})+' km';
 const monthStart=today.slice(0,7)+'-01';
 const trendStart=new Date(monthStart+'T12:00:00Z');
 trendStart.setUTCMonth(trendStart.getUTCMonth()-5);
 const history=mileageSeries(readings.map((row,i)=>({...row,id:String(i),createdAt:row.recordedAt,source:''})),data.profile.timezone,trendStart.toISOString().slice(0,10),today);
 const monthlyDistance=history.rows.filter(row=>row.date>=monthStart);
 const monthly=mileageSeries(monthlyDistance,data.profile.timezone,monthStart,today);
 const first=Date.parse(trendStart.toISOString().slice(0,10)), last=Date.parse(today);
 const monthLabels=new Intl.DateTimeFormat(locale,{month:'short',timeZone:'UTC'});
 const position=(date:string)=>(Date.parse(date)-first)/Math.max(1,last-first);
 const plot=history.rows.map(row=>({key:row.id,label:date(row.date),position:position(row.date),value:row.odometer}));
 const axisTicks=Array.from({length:6},(_,i)=>{
   const tick=new Date(trendStart);
   tick.setUTCMonth(tick.getUTCMonth()+i);
   return {label:monthLabels.format(tick),position:position(tick.toISOString().slice(0,10))};
 });
 const planned=rows.filter(row=>isPlannedService(row,today)&&!parseServiceDetails(row.parts??'').completedBy);
 const colors=['#12825c','#398cad','#8f6394','#688239','#a56e2c','#627ab9','#ad554c','#64746c'];
 const breakdown=finance.categories('month').filter(item=>item.bani>0).sort((a,b)=>b.bani-a.bani).map((item,i)=>({...item,key:item.group,amount:item.bani,color:colors[i]}));
 const firstVehicle=data.vehicles.length===0;
 return <div className="rg-mobile-home" data-empty-garage={!car||undefined} data-first-vehicle={firstVehicle||undefined} data-workspace-ui>
  {firstVehicle?<><section className="ac-home-empty-garage ac-home-first-vehicle" aria-labelledby="home-empty-garage-title">
   <div className="ac-home-empty-garage-content">
    <h2 id="home-empty-garage-title">{t('Fiecare călătorie începe aici.','Every journey starts here.')}</h2>
    <p>{t('Ține documentele, reviziile și cheltuielile mașinii într-un singur loc.','Keep your car’s documents, servicing and expenses in one place.')}</p>
    <button type="button" className="rg-m-primary" onClick={()=>onCreate('vehicle')}><Plus size={18} aria-hidden="true"/>{t('Adaugă primul vehicul','Add your first vehicle')}</button>
   </div>
   <img className="ac-home-empty-garage-image" src="/images/autocare-empty-garage.webp" alt="" width={1200} height={800} decoding="async"/>
  </section><FirstVehicleBenefits navigate={navigate}/></>:!car?<section className="rg-m-empty ac-home-empty-garage" aria-labelledby="home-empty-garage-title">
   <span className="ac-home-empty-garage-icon" aria-hidden="true"><CarFront size={28}/></span>
   <h2 id="home-empty-garage-title">{t('Garajul tău începe aici','Your garage starts here')}</h2>
   <p>{t('Adaugă mașina pentru a organiza documentele și întreținerea.','Add your vehicle to organize documents and maintenance.')}</p>
   <button type="button" className="rg-m-primary" onClick={()=>onCreate('vehicle')}><Plus size={18} aria-hidden="true"/>{t('Adaugă vehicul','Add vehicle')}</button>
  </section>:<>
   <div className="rg-reborn-home">
    <div className="rg-home-vehicle">
      <button type="button" onClick={()=>onVehicle(car.id)}><CarFront size={17} aria-hidden="true"/><span data-user-content>{car.brand} {car.model} · {car.plate}</span><ChevronRight size={17} aria-hidden="true"/></button>
      {active.length>1&&<FilterSelect aria-label={t('Schimbă vehiculul','Switch vehicle')} value={car.id} onChange={event=>onSelectVehicle(event.target.value)}>{active.map(vehicle=><option key={vehicle.id} value={vehicle.id}>{vehicle.brand} {vehicle.model} · {vehicle.plate}</option>)}</FilterSelect>}
    </div>
    <div className="rg-home-snapshot">
      <button type="button" className="rg-home-odometer" onClick={()=>onVehicle(car.id)}>
        <span className="rg-home-metric-label"><Gauge size={16} aria-hidden="true"/>{t('Kilometraj actual','Current odometer')}</span><strong>{km(car.odometer)}</strong>
        {monthly.distance!=null&&<small>+{km(monthly.distance)} {t('luna aceasta','this month')}</small>}
      </button>
      {[
        {Icon:Coins,label:t('Cheltuieli în luna curentă','Current month expenses'),value:finance.monthKnown?money(finance.monthBani):'—',run:()=>onDrill('Cheltuieli',car.id,finance.entries.map(r=>r.id),t('Cheltuielile mașinii','Vehicle expenses'))},
        {Icon:Fuel,label:t('Consum mediu confirmat','Confirmed average consumption'),value:consumption?consumption.litersPer100Km.toLocaleString(locale,{maximumFractionDigits:2})+' L/100 km':'—',run:()=>navigate('Rapoarte')},
        {Icon:Wrench,label:t('Întrețineri active','Planned maintenance'),value:planned.length.toLocaleString(locale),run:()=>navigate('Întreținere')},
      ].map(({Icon,label,value,run})=><button type="button" key={label} onClick={run}><span className="rg-home-metric-label"><Icon size={16} aria-hidden="true"/>{label}</span><strong>{value}</strong></button>)}
    </div>
    <div className="rg-home-workbench">
      <section className="rg-home-insights">
        <header><div><h2>{t('Evoluția kilometrajului','Mileage trend')}</h2><small className="rg-home-trend-range">{t('6 luni','6 months')}</small></div><button type="button" onClick={()=>navigate('Kilometraj')}>{t('Detalii','Details')}<ChevronRight size={16}/></button></header>
        <SignaturePlot key={car.id} title={t('Citiri din ultimele 6 luni','Readings from the last 6 months')} points={plot} format={km} axisTicks={axisTicks} compact
          selectLabel={t('Alege citirea','Choose reading')} empty={t('Citirile confirmate din ultimele 6 luni vor apărea aici.','Confirmed readings from the last 6 months will appear here.')}/>
        {exchangeNote&&<small>{exchangeNote}</small>}
      </section>
      <section className="rg-home-distribution">
        <header><h2>{t('Distribuția cheltuielilor','Expense breakdown')}</h2></header>
        {breakdown.length>0?<div className="rg-home-donut">
          <SignatureDonut segments={breakdown} label={t('Luna curentă','This month')} total={money(finance.monthBani).replace(/[\u00a0\u202f]/g,' ')}/>
          <ul>{breakdown.map(item=><li key={item.key}><i aria-hidden="true" style={{background:item.color}}/><span>{translateApplicationCopy(item.group,en?'en':'ro')}</span><strong>{Math.round(item.share)}%</strong></li>)}</ul>
        </div>:<p>{t('Cheltuielile din luna curentă vor apărea aici.','This month’s expenses will appear here.')}</p>}
      </section>
    </div>
    <div className="rg-home-activity">
      <section className="rg-home-secondary rg-home-attention">
        <header><h2>{t('Întreținere și documente','Maintenance and documents')}</h2></header>
        <button type="button" className="rg-home-service-row" onClick={onNextService}><Wrench size={20}/><span><strong>{next?.service.title??t('Planifică o intervenție','Schedule maintenance')}</strong><small>{next?.status.remainingKm!=null?km(Math.max(0,next.status.remainingKm)):next?.raw?date(next.raw):t('Următoarea intervenție','Next maintenance')}</small></span><ChevronRight size={16}/></button>
        {['ITP','RCA','Rovinietă','CASCO'].map(category=>{
          const record=homeDocument(rows,car.id,category,today),status=documentStatus(record?.expiresAt??null,new Date(),data.profile.timezone);
          const badge=!record?t('Lipsește','Missing'):record.date&&record.date>today?t('Începe mai târziu','Starts later'):status.days==null?t('Fără termen','No expiry'):status.days<0?t('Expirat','Expired'):status.days<=30?date(record.expiresAt!):t('Valabil','Valid');
          return <button type="button" className="rg-home-doc-row" key={category} onClick={()=>onDrill('Documente',car.id,record?[record.id]:[],category)}><ShieldCheck size={18}/><span>{category==='Rovinietă'?t('Rovinietă','Vignette'):category}</span><small>{badge}</small><ChevronRight size={15}/></button>;
        })}
      </section>
      <section className="rg-home-secondary">
        <header><h2>{t('Cheltuieli recente','Recent expenses')}</h2><button type="button" onClick={()=>navigate('Cheltuieli')}>{t('Vezi toate','View all')}<ChevronRight size={16}/></button></header>
        {recent.length?<ul>{recent.map(row=><li key={row.id}><button type="button" onClick={()=>onRecord(row)}><span data-user-content>{row.title}</span><strong>{row.amountKnown===false?'—':money(row.amountBani)}</strong></button></li>)}</ul>:<p>{t('Cheltuielile înregistrate vor apărea aici.','Your recorded expenses will appear here.')}</p>}
      </section>
      <section className="rg-home-secondary">
        <header><h2>{t('Acțiuni rapide','Quick actions')}</h2></header>
        <div className="rg-home-actions">
      {[
        {Icon:Files,title:t('Adaugă document','Add document'),run:()=>onCreate('document',car.id)},
        {Icon:Wrench,title:t('Adaugă intervenție','Add maintenance'),run:()=>onCreate('service',car.id)},
        {Icon:Coins,title:t('Adaugă cheltuială','Add expense'),run:()=>onCreate('expense',car.id)},
        {Icon:ShieldCheck,title:t('RCA și rovinietă','Insurance and vignette'),run:()=>navigate('RCA & Rovinietă')},
        {Icon:CalendarDays,title:t('Calendar','Calendar'),run:()=>navigate('Calendar')},
        {Icon:Sparkles,title:'AutoCare AI',run:()=>navigate(data.premium?'AutoCare AI':'Premium')},
      ].map(({Icon,title,run})=><button type="button" key={title} onClick={run}><Icon size={17}/>{title}</button>)}
        </div>
      </section>
    </div>
    {smartDrive}
   </div>
  </>}
  {!car&&smartDrive}
 </div>;
}
