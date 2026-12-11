'use client';
import './reference-home.css';
import dynamic from 'next/dynamic';
import './home-expenses.css';
import {ArrowUpRight, Sparkles, Gauge} from 'lucide-react';
import SmartDriveHomeCard from './smartdrive-home-card';
import type {dashboard} from '@/lib/service';
import {selectActiveVehicle,upcomingMaintenance} from '@/lib/application-home';
import {useApplicationLanguage} from '../application-locale';
import {useMileageUsage} from '../use-mileage-usage';
import {MobileCockpit} from './mobile-cockpit';
type Data=Awaited<ReturnType<typeof dashboard>>;
type Row=Data['records'][number];
const AndroidHome = dynamic(() => import('./android-home'));
export type ApplicationHomeProps={android?:boolean;androidSmartDrive?:boolean;onOpenTracker?:()=>void;data:Data;name:string;selectedVehicle:string;onSelectVehicle:(id:string)=>void;onDrill:(tab:string,vehicleId:string,ids:string[],label:string)=>void;navigate:(tab:string)=>void;onVehicle:(id:string)=>void;onCreate:(kind:'vehicle'|'service'|'document'|'expense',vehicleId?:string)=>void;onRecord:(row:Row)=>void;onRefresh:()=>Promise<void>;money:(bani:number)=>string;exchangeNote:string;preview:boolean};
export default function ApplicationHome(props:ApplicationHomeProps){
 const {data,name,selectedVehicle,navigate,onRecord,preview}=props;
 const en=useApplicationLanguage()==='en',t=(ro:string,english:string)=>en?english:ro;
 const car=selectActiveVehicle(data.vehicles.filter(v=>!v.archived),selectedVehicle);
 const usage=useMileageUsage(car?.id??'',car?.odometer??0,preview);
 if(props.android) return <AndroidHome {...props} readings={usage.readings??[]} dailyKm={usage.dailyKm}/>;
 const rows=data.records.filter(r=>!r.cancelled&&r.vehicleId===car?.id);
 const next=car?upcomingMaintenance(rows,car.odometer,usage.dailyKm,data.profile.timezone)[0]:undefined;
 const openNext=()=>{const r=rows.find(r=>r.id===next?.service.id||next?.service.id.startsWith(r.id+':'));if(r)onRecord(r);else navigate('Întreținere');};
 return <section className="rg-home-reference" data-populated={!!car}><header className="rg-home-welcome"><div><h1 id="workspace-page-title" tabIndex={-1}>{t('Bine ai revenit,','Welcome back,')} {name.trim().split(/\s+/)[0]}!</h1><p>{t('Iată rezumatul garajului tău.','Here’s your garage at a glance.')}</p></div><div className="rg-home-welcome-actions">
   {props.onOpenTracker&&<button type="button" onClick={props.onOpenTracker}><Gauge size={18}/>Trip Tracker</button>}
   <button type="button" className="rg-home-welcome-garage" onClick={()=>navigate('Garaj')}>{t('Garajul meu','My garage')}</button>
   {!car&&<button type="button" className="rg-home-ai-entry" onClick={()=>navigate('AutoCare AI')}><Sparkles size={17} aria-hidden="true"/>AutoCare AI<ArrowUpRight size={15} aria-hidden="true"/></button>}
 </div></header><MobileCockpit {...props} readings={usage.readings??[]} onNextService={openNext} smartDrive={<SmartDriveHomeCard android={!!props.androidSmartDrive} showAndroidAvailability={data.vehicles.length===0} ownerId={data.profile.userId} preview={preview} onOpen={()=>navigate(props.androidSmartDrive?'Plan întreținere':'Kilometraj')}/>}/></section>;
}
