'use client';

import { ArrowUpRight, CalendarDays, CarFront, ChevronRight, Coins, Files, Fuel, Gauge, Navigation, Plus, ShieldCheck, Sparkles, Wrench } from 'lucide-react';
import { useApplicationLanguage, useApplicationLocale } from '../application-locale';
import { FilterSelect } from '../filter-select';
import { formatVehicleName } from '@/lib/vehicle-display';
import { documentStatus, localDate } from '@/lib/config';
import { homeDocument, selectActiveVehicle, upcomingMaintenance } from '@/lib/application-home';
import { financeOverview, financeGroup } from '@/lib/finance-overview';
import { fuelConsumption } from '@/lib/fuel-log';
import { type OdometerReading } from '@/lib/smartdrive-metrics';
import { AndroidHomeTrends } from './android-home-trends';
import type { ApplicationHomeProps } from './home';

export default function AndroidHome({ data, name, selectedVehicle, onSelectVehicle, navigate, onDrill, onVehicle, onCreate, onRecord, money, androidSmartDrive, readings, dailyKm }: ApplicationHomeProps & {
  readings: OdometerReading[]; dailyKm: number|null;
}) {
  const language = useApplicationLanguage();
  const en = language==='en', locale = useApplicationLocale();
  const t=(ro:string,english:string)=>en?english:ro;
  const vehicles=data.vehicles.filter(row=>!row.archived);
  const car=selectActiveVehicle(vehicles,selectedVehicle);
  const now=new Date();
  const today=localDate(now,data.profile.timezone);
  const rows=data.records.filter(row=>!row.cancelled&&row.vehicleId===car?.id);
  const finance=financeOverview(rows,today,car?.id??'');
  const next=car?upcomingMaintenance(rows,car.odometer,dailyKm,data.profile.timezone)[0]:undefined;
  const nextRecord=rows.find(row=>row.id===next?.service.id||next?.service.id.startsWith(row.id+':'));
  const documented=car?['ITP','RCA','Rovinietă','CASCO'].map(category=>{
    const row=homeDocument(rows,car.id,category,today);
    const status=documentStatus(row?.expiresAt??null,now,data.profile.timezone);
    return {category, row, state:!row?'missing':row.date&&row.date>today?'future':status.state};
  }):[];
  const valid=rows.filter(row=>row.kind==='document'&&(!row.date||row.date<=today)&&row.expiresAt&&row.expiresAt>=today).length;
  const fuel=fuelConsumption(rows.filter(row=>row.date&&row.date<=today).map(row=>({...row,category:financeGroup(row)})));
  const recent=finance.entries.filter(row=>row.date&&row.date<=today).sort((a,b)=>(b.date??'').localeCompare(a.date??'')).slice(0,3);
  const number=(n:number,digits=0)=>n.toLocaleString(locale,{maximumFractionDigits:digits});
  const date=(day:string)=>new Date(day+'T12:00:00Z').toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});
  const due=next?.status.remainingKm!=null?number(Math.abs(next.status.remainingKm))+' km '+(next.status.remainingKm<0?t('peste termen','overdue'):t('rămași','remaining')):next?.raw?date(next.raw):null;
  const specification=car?[car.year,car.fuel,car.capacity?number(car.capacity/1000,1)+' L':null].filter(Boolean).join(' · '):'';
  const openExpenses=()=>{if(car)onDrill('Cheltuieli',car.id,finance.entries.map(row=>row.id),t('Cheltuielile mașinii','Vehicle expenses'));};
  return <div className="rg-signature-native-home a21-home" data-workspace-ui>
    <div className="a21-home-intro"><h1 id="workspace-page-title" tabIndex={-1}>{name.trim()?t('Bine ai revenit, ','Welcome back, ')+name.trim().split(/\s+/)[0]+'!':t('Bine ai revenit!','Welcome back!')}</h1>
      <p>{t('Totul despre vehiculul tău, într-un singur loc.','Everything about your vehicle in one place.')}</p>
    </div>
    {car?<section className="a21-cockpit" aria-label={t('Vehicul activ','Active vehicle')}>
      <svg className="a21-cockpit-sweep" aria-hidden="true" viewBox="0 0 360 200" preserveAspectRatio="xMidYMax slice"><path d="M75 200C186 188 214 63 376 77v123Z" fill="#39cce3" opacity=".14"/><path d="M75 200C186 188 214 63 376 77M129 200C210 182 223 97 370 87M22 124C200 130 263 102 303-8" fill="none" stroke="#77d7e9" opacity=".21"/></svg>
      <div className="a21-vehicle-row">
        <span className="a21-cockpit-icon"><CarFront size={27} aria-hidden="true"/></span>
        <div className="a21-vehicle-details"><span>{t('Vehicul activ','Active vehicle')}</span><h2 data-user-content>{formatVehicleName(car.brand,car.model)}</h2>
          {car.plate&&<strong className="a21-plate" data-user-content>{car.plate.toUpperCase()}</strong>}
          {specification&&<small data-user-content>{specification}</small>}
        </div>
        {vehicles.length>1?<div className="a21-vehicle-select"><FilterSelect aria-label={t('Schimbă vehiculul','Switch vehicle')} value={car.id} onChange={event=>onSelectVehicle(event.target.value)}>
          {vehicles.map(vehicle=><option key={vehicle.id} value={vehicle.id}>{formatVehicleName(vehicle.brand,vehicle.model)} · {vehicle.plate}</option>)}
        </FilterSelect></div>:<button className="a21-car-link" type="button" aria-label={t('Vezi vehiculul','View vehicle')} onClick={()=>onVehicle(car.id)}><ChevronRight size={22}/></button>}
      </div>
      <button type="button" className="a21-odometer" onClick={()=>navigate('Kilometraj')}>
        <Gauge size={26} aria-hidden="true"/><span><small>{t('Kilometraj actual','Current mileage')}</small><strong>{number(car.odometer)} <small>km</small></strong></span>
        <svg viewBox="0 0 84 54" aria-hidden="true"><path d="M8 45a34 34 0 0 1 68 0" fill="none" stroke="#5aa4b6" strokeWidth="7" strokeLinecap="round"/><path d="M8 45a34 34 0 0 1 41-33" fill="none" stroke="#68e1e9" strokeWidth="7" strokeLinecap="round"/><path d="m42 45 14-26" stroke="#c6f4fb" strokeWidth="3" strokeLinecap="round"/><circle cx="42" cy="45" r="5" fill="#c6f4fb"/></svg>
      </button>
    </section>:<section className="a21-cockpit a21-empty"><CarFront size={27}/><h2>{t('Adaugă primul vehicul','Add your first vehicle')}</h2><button className="primary" type="button" onClick={()=>onCreate('vehicle')}><Plus size={19}/>{t('Adaugă vehicul','Add vehicle')}</button></section>}
    {car&&<div className="a21-metrics">
      <button type="button" onClick={()=>navigate('Rapoarte')}><span className="a21-tile-icon"><Fuel size={22}/></span><span><small>{t('Consum mediu','Average fuel use')}</small><strong>{fuel?number(fuel.litersPer100Km,2)+' L/100 km':t('Date insuficiente','Insufficient data')}</strong></span></button>
      <button type="button" onClick={openExpenses}><span className="a21-tile-icon"><Coins size={22}/></span><span><small>{t('Cost / km','Cost / km')}</small><strong>{finance.costPerKm!=null?money(finance.costPerKm*100):t('Date insuficiente','Insufficient data')}</strong></span></button>
    </div>}
    <div className="a21-primary-actions">
      <button type="button" className="a21-drive" onClick={()=>navigate(androidSmartDrive?'Plan întreținere':'Kilometraj')}><span className="a21-tile-icon"><Navigation size={24}/></span><span><strong>SmartDrive</strong><small>{androidSmartDrive?t('Navigație și GPS','Navigation and GPS'):t('Istoric trasee','Trip history')}</small></span><ChevronRight size={16}/></button>
      <button type="button" className="a21-ai" onClick={()=>navigate('AutoCare AI')}><span className="a21-tile-icon"><Sparkles size={24}/></span><span><strong>AutoCare AI</strong><small>{t('Asistentul tău auto','Your car assistant')}</small></span><ChevronRight size={16}/></button>
    </div>
    {car&&<>
      <AndroidHomeTrends key={car.id} rows={rows} entries={finance.entries} readings={readings} today={today} timezone={data.profile.timezone} en={en} locale={locale} money={money}
        onOpen={section=>section==='cost'||section==='category'?openExpenses():navigate(section==='service'?'Întreținere':section==='fuel'?'Rapoarte':'Kilometraj')}
        onReports={()=>navigate('Rapoarte')}/>
      <div className="a21-care">
        <button type="button" onClick={()=>nextRecord?onRecord(nextRecord):navigate('Întreținere')}><span className="a21-tile-icon"><Wrench size={21}/></span><span><strong>{t('Întreținere','Maintenance')}</strong><small>{due??t('Vezi termenele','View deadlines')}</small></span><ChevronRight size={16}/></button>
        <button type="button" onClick={()=>navigate('Documente')}><span className="a21-tile-icon"><Files size={21}/></span><span><strong>{t('Documente','Documents')}</strong><small className="a21-valid">{number(valid)} {t('valabile','valid')}</small></span><ChevronRight size={16}/></button>
      </div>
      <details className="a21-more"><summary><ShieldCheck size={19}/>{t('Valabilitate documente','Document validity')}<ChevronRight size={17}/></summary><div>
        {documented.map(({category,row,state})=><button key={category} type="button" onClick={()=>onDrill('Documente',car.id,row?[row.id]:[],category)}>
          <span>{category==='Rovinietă'?t('Rovinietă','Vignette'):category}</span><small>{state==='missing'?t('Lipsește','Missing'):state==='future'?t('Începe mai târziu','Starts later'):row?.expiresAt?date(row.expiresAt):t('Fără termen','No expiry')}</small>
        </button>)}
      </div></details>
      <details className="a21-more"><summary><Coins size={19}/>{t('Cheltuieli recente','Recent expenses')}<ChevronRight size={17}/></summary><div>
        {recent.length?recent.map(row=><button key={row.id} type="button" onClick={()=>onRecord(row)}><span data-user-content>{row.title}</span><strong>{row.amountKnown===false?'—':money(row.amountBani)}</strong></button>):<small>{t('Nicio cheltuială înregistrată.','No expenses recorded.')}</small>}
      </div></details>
      <details className="a21-more"><summary><Plus size={19}/>{t('Acțiuni rapide','Quick actions')}<ChevronRight size={17}/></summary><div>
        <button type="button" onClick={()=>onCreate('document',car.id)}><Files size={18}/>{t('Adaugă document','Add document')}</button>
        <button type="button" onClick={()=>onCreate('service',car.id)}><Wrench size={18}/>{t('Adaugă intervenție','Add maintenance')}</button>
        <button type="button" onClick={()=>onCreate('expense',car.id)}><Coins size={18}/>{t('Adaugă cheltuială','Add expense')}</button>
        <button type="button" onClick={()=>navigate('RCA & Rovinietă')}><ShieldCheck size={18}/>{t('RCA și rovinietă','Insurance and vignette')}</button>
        <button type="button" onClick={()=>navigate('Calendar')}><CalendarDays size={18}/>{t('Calendar','Calendar')}</button>
        <button type="button" onClick={()=>onVehicle(car.id)}><CarFront size={18}/>{t('Detalii vehicul','Vehicle details')}<ArrowUpRight size={15}/></button>
      </div></details>
    </>}
  </div>;
}
