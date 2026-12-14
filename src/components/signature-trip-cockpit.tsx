'use client';
import dynamic from 'next/dynamic';
import {ArrowLeft, Gauge, History, LocateFixed, Map as MapIcon, Timer} from 'lucide-react';
import {useId,useState,type ReactNode} from 'react';
import {driveDuration} from '@/lib/drive-display';
import type {GPSFix} from '@/lib/gps-tracking';
import type {GPSSignal} from '@/lib/gps-status';
import './signature-automotive.css';

const RoadMap=dynamic(()=>import('./road-map'),{ssr:false});

export default function SignatureTripCockpit({locale,visible,position,points,meters,seconds,speed,average,maximum,accuracy,signal,recording,paused,odometer,vehicle,controls,options,messages,onBack,onHistory}:{
 locale:string;visible:boolean;position:GPSFix|null;points:GPSFix[];meters:number;seconds:number;speed:number|null;average:number|null;maximum:number|null;accuracy:number|null;signal:GPSSignal;recording:boolean;paused:boolean;odometer:number|null;
 vehicle:ReactNode;controls:ReactNode;options:ReactNode;messages:ReactNode;onBack:()=>void;onHistory?:()=>void;
}){
 const en=locale.startsWith('en');
 const t=(ro:string,english:string)=>en?english:ro;
 const [mapOpen,setMapOpen]=useState(false);
 const mapId=useId();
 const tripState=paused?'paused':recording?'recording':'idle';
 const km=(n:number)=>n.toLocaleString(locale,{maximumFractionDigits:2});
 const currentSpeed=speed==null?null:Math.round(speed);
 const sweep=currentSpeed==null?0:Math.min(currentSpeed/160,1)*250;
 const signalLabel=signal==='connected'?t('GPS stabil','GPS ready'):signal==='weak'?t('Semnal slab','Weak signal'):signal==='stale'?t('Semnal pierdut','Signal lost'):signal==='searching'||signal==='requesting'?t('Caută semnal','Acquiring GPS'):t('GPS indisponibil','GPS unavailable');
 return <section className="ac-403 ac-403-tracker" aria-label="Trip Tracker">
  <header className="ac-403-tracker-heading">
   <button type="button" className="ac-403-icon-button" onClick={onBack} aria-label={t('Înapoi la SmartDrive','Back to SmartDrive')}><ArrowLeft size={22}/></button>
   <div><h2>Trip Tracker</h2><p className="ac-403-trip-state" data-state={tripState} role="status">{paused?t('În pauză','Paused'):recording?t('Se înregistrează','Recording'):t('Pregătit de înregistrare','Ready to record')}</p></div>
   {onHistory&&<button type="button" className="ac-403-icon-button" onClick={onHistory} aria-label={t('Istoricul deplasărilor','Trip history')}><History size={22}/></button>}
  </header>
  <div className="ac-403-cockpit">
   <section className="ac-403-instruments">
    <div className="ac-403-instrument-top"><div className="rg-trip-vehicle">{vehicle}</div><span data-signal={signal}><LocateFixed size={15}/>{signalLabel}</span></div>
    <div className="ac-403-dial" aria-label={t('Viteza GPS','GPS speed')}>
      <svg viewBox="0 0 220 145" aria-hidden="true">
        <path d="M37 134a87 87 0 1 1 146 0" pathLength="250" className="ac-403-dial-track"/>
        <path d="M37 134a87 87 0 1 1 146 0" pathLength="250" className="ac-403-dial-arc" strokeDasharray={sweep+' 250'}/>
      </svg>
      <div><output>{currentSpeed??'—'}</output><small>km/h</small></div>
    </div>
    <dl className="ac-403-trip-metrics">
     <div><dt>{t('Distanță parcursă','Distance recorded')}</dt><dd>{km(meters/1000)} <small>km</small></dd></div>
     <div><dt><Timer size={15}/>{t('Durată','Elapsed time')}</dt><dd>{driveDuration(seconds)}</dd></div>
    </dl>
    <div className="ac-403-instrument-actions">{controls}</div>
    <div className="ac-trip-notices">{messages}</div>
   </section>
   <div className="ac-403-trip-context">
    <dl className="ac-403-trip-readouts">
     <div><dt>{t('Medie','Average')}</dt><dd>{average==null?'—':km(average)+' km/h'}</dd></div>
     <div><dt>{t('Maximă','Maximum')}</dt><dd>{maximum==null?'—':km(maximum)+' km/h'}</dd></div>
     <div><dt>{t('Precizie GPS','GPS accuracy')}</dt><dd>{accuracy==null?'—':'± '+Math.round(accuracy)+' m'}</dd></div>
    </dl>
    <details className="ac-403-trip-options"><summary><Gauge size={17}/>{t('Kilometraj și sincronizare','Odometer and sync')}</summary>
     <dl className="ac-403-trip-readouts">
      <div><dt>{t('La plecare','At departure')}</dt><dd>{odometer==null?'—':km(odometer)+' km'}</dd></div>
      <div><dt>{t('Estimat la final','Estimated at finish')}</dt><dd>{odometer==null?'—':km(odometer+meters/1000)+' km'}</dd></div>
     </dl>{options}
    </details>
    <section className="ac-403-trip-map">
     <button type="button" aria-expanded={mapOpen} aria-controls={mapId} onClick={()=>setMapOpen(value=>!value)}><MapIcon size={19}/>{mapOpen?t('Restrânge harta','Collapse map'):t('Vezi traseul parcurs','Show recorded route')}</button>
     <div id={mapId} hidden={!mapOpen}>{mapOpen&&visible&&<RoadMap english={en} visible={visible} history points={points} active={false} position={position}/>}</div>
    </section>
   </div>
  </div>
 </section>;
}
