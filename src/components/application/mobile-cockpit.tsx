'use client';
import type {ReactNode} from 'react';
import {FirstVehicleBenefits} from './empty-state';
import {homeDocument,selectActiveVehicle,upcomingMaintenance} from '@/lib/application-home';
import {fuelConsumption} from '@/lib/fuel-log';
import {mileageSeries} from '@/lib/mileage-history';
import type {OdometerReading} from '@/lib/smartdrive-metrics';
import {FilterSelect} from '../filter-select';
import {HomeExpenses} from './home-expenses';
import { CalendarDays, CarFront, ChevronRight, Files, Fuel, Navigation, Plus, Coins, Sparkles, Wrench, ShieldCheck } from 'lucide-react';
import type { dashboard } from '@/lib/service';
import { useApplicationLanguage, useApplicationLocale } from '../application-locale';
import {formatVehicleName} from '@/lib/vehicle-display';
import { financeOverview } from '@/lib/finance-overview';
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
 const datedExpenses=finance.entries.filter(row=>row.date&&row.date<=today).sort((a,b)=>(b.date??'').localeCompare(a.date??''));
 const recent=datedExpenses.slice(0,3);
 const date=(value:string)=>new Date(value+'T12:00:00Z').toLocaleDateString(locale,{day:'numeric',month:'short',timeZone:'UTC'});
 const lastKnownExpense=datedExpenses.find(row=>row.amountKnown!==false);
 const monthExpenseLabel=t('Cheltuieli în luna curentă','Current month expenses');
 const expenseLabel=finance.monthKnown||!lastKnownExpense?monthExpenseLabel:t('Ultima cheltuială','Latest expense');
 const expenseValue=finance.monthKnown?money(finance.monthBani):lastKnownExpense?money(lastKnownExpense.amountBani):t('Fără sume înregistrate','No amounts recorded');
 const expenseNote=finance.monthKnown?undefined:lastKnownExpense
   ? date(lastKnownExpense.date!)+' · '+t('Fără sume luna aceasta','No amounts this month')
   : t('Adaugă o cheltuială din Acțiuni rapide','Add an expense from Quick actions');
 const active=data.vehicles.filter(row=>!row.archived);
 const consumption=fuelConsumption(rows.filter(row=>row.date&&row.date<=today));
 const km=(value:number)=>value.toLocaleString(locale,{maximumFractionDigits:0})+' km';
 const monthStart=today.slice(0,7)+'-01';
 const monthly=mileageSeries(readings.map((row,i)=>({...row,id:String(i),createdAt:row.recordedAt,source:''})),data.profile.timezone,monthStart,today);
 const documents=rows.filter(row=>row.kind==='document'&&(!row.date||row.date<=today)&&(!row.expiresAt||row.expiresAt>=today));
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
    <section className="rg-home-vehicle ac-selected-vehicle">
      <div className="ac-selected-heading">
        <div className="ac-selected-identity">
          <small>{t('Vehicul selectat','Selected vehicle')}</small>
          <h2 data-user-content>{formatVehicleName(car.brand,car.model)}</h2>
          {car.plate&&<span className="ac-native-plate" data-user-content>{car.plate.toUpperCase()}</span>}
        </div>
        {active.length>1
          ? <FilterSelect aria-label={t('Schimbă vehiculul','Switch vehicle')} value={car.id} onChange={event=>onSelectVehicle(event.target.value)}>{active.map(vehicle=><option key={vehicle.id} value={vehicle.id}>{vehicle.brand} {vehicle.model} · {vehicle.plate}</option>)}</FilterSelect>
          : <button type="button" className="ac-selected-name" onClick={()=>onVehicle(car.id)}><CarFront size={17} aria-hidden="true"/>{t('Vezi vehiculul','View vehicle')}</button>}
      </div>
      <button type="button" className="ac-selected-odometer" onClick={()=>navigate('Kilometraj')}>
        <strong>{car.odometer.toLocaleString(locale,{maximumFractionDigits:0})} <span>km</span></strong>
        <span>{t('Kilometraj înregistrat','Recorded mileage')}</span>
        {monthly.distance!=null&&<small>+{km(monthly.distance)} {t('luna aceasta','this month')}</small>}
      </button>
    </section>
    <section className="rg-home-secondary rg-home-entry" aria-labelledby="home-quick-access-title">
      <header><h2 id="home-quick-access-title">{t('Acces rapid','Quick access')}</h2></header>
      <nav className="ac-home-primary-actions" aria-label={t('Acces rapid','Quick access')}>
        {[
          {Icon:Navigation,label:'SmartDrive',tab:'Plan întreținere'},
          {Icon:Sparkles,label:'AutoCare AI',tab:'AutoCare AI'},
          {Icon:Files,label:t('Documente','Documents'),tab:'Documente'},
          {Icon:Wrench,label:t('Întreținere','Maintenance'),tab:'Întreținere'},
        ].map(({Icon,label,tab},i)=><button type="button" key={tab} className={i===1?'rg-home-ai-entry':undefined} onClick={()=>navigate(tab)}><span><Icon size={19} aria-hidden="true"/></span>{label}</button>)}
      </nav>
    </section>
    <div className="rg-home-workbench">
      <HomeExpenses key={car.id} entries={finance.entries} today={today} money={money} exchangeNote={exchangeNote}
        onOpen={()=>onDrill('Cheltuieli',car.id,finance.entries.map(row=>row.id),t('Cheltuielile mașinii','Vehicle expenses'))}/>
    </div>
    <section className="rg-home-snapshot" aria-label={t('Indicatori vehicul','Vehicle metrics')}>
      {[
        {Icon:Coins,label:expenseLabel,value:expenseValue,note:expenseNote,empty:!finance.monthKnown&&!lastKnownExpense,run:()=>onDrill('Cheltuieli',car.id,finance.entries.map(r=>r.id),t('Cheltuielile mașinii','Vehicle expenses'))},
        {Icon:Fuel,label:t('Consum mediu confirmat','Confirmed average consumption'),value:consumption?consumption.litersPer100Km.toLocaleString(locale,{maximumFractionDigits:2})+' L/100 km':t('Date insuficiente','Insufficient data'),note:consumption?undefined:t('Necesită două plinuri cu kilometraj diferit','Requires two full fills at different odometer readings'),empty:!consumption,run:()=>navigate('Rapoarte')},
        {Icon:Files,label:t('Documente valabile','Valid documents'),value:documents.length.toLocaleString(locale),run:()=>navigate('Documente')},
      ].map(({Icon,label,value,note,empty,run})=><button type="button" key={label} data-incomplete={empty||undefined} onClick={run}>
        <span className="ac-metric-symbol"><Icon size={17} aria-hidden="true"/></span>
        <span className="ac-metric-copy"><span className="rg-home-metric-label">{label}</span>{note&&<small className="rg-home-metric-note">{note}</small>}</span><strong>{value}</strong>
      </button>)}
    </section>
    <div className="rg-home-activity">
      <section className="rg-home-secondary rg-home-attention">
        <header><h2>{t('Următoarele acțiuni','Next actions')}</h2></header>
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
