'use client';

import {useEffect,useRef,useState} from 'react';
import {Activity,BatteryMedium,Bluetooth,Gauge,Thermometer} from 'lucide-react';
import {Capacitor,registerPlugin} from '@capacitor/core';
import {localDate} from '@/lib/config';
import type {Translate} from './signature27-tools';
import type {Ledger} from './signature28-ledger';
import {FilterSelect} from '../filter-select';
import './signature33.css';

type Adapter={id:string;name:string};
type Snapshot={codes:string[];rpm:number|null;coolant:number|null;voltage:number|null;load?:number;speed?:number};
const obd=registerPlugin<{
  pairedDevices():Promise<{devices:Adapter[]}>;
  connect(options:{id:string}):Promise<void>;
  readLive():Promise<Snapshot>;
  disconnect():Promise<void>;
}>('AutoCareObd');

const sampleSize=24;
function DiagnosticTrace({label,values}:{label:string;values:number[]}) {
  if(values.length<2)return null;
  const min=Math.min(...values),max=Math.max(...values);
  const points=values.map((value,index)=>[index/(values.length-1)*180,43-(value-min)/(max-min||1)*35].join(',')).join(' ');
  return <figure className="ac-obd-trace"><figcaption>{label}</figcaption>
    <svg viewBox="0 0 180 48" role="img" aria-label={label}><polyline points={points} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke"/></svg>
  </figure>;
}

const dialTicks = Array.from({length:25}, (_, index) => index);

function InstrumentScale({ratio}:{ratio:number|null}) {
  return <svg viewBox="0 0 160 150" aria-hidden="true" className="rg-s35-instrument-face">
    <circle cx="80" cy="75" r="72" className="rg-obd-bezel"/>
    <path d="M 33 122 A 66 66 0 1 1 127 122" className="rg-s35-dial-rail" pathLength={100}/>
    {ratio!==null&&<path d="M 33 122 A 66 66 0 1 1 127 122" className="rg-s35-dial-value" pathLength={100}
      strokeDasharray={String(ratio*100)+' 100'}/>}
    {dialTicks.map(tick=><line key={tick} x1={80} x2={80} y1={tick%4===0?18:22} y2={30}
      className={tick%4===0?'rg-s35-major-tick':undefined} transform={`rotate(${-135+tick*11.25} 80 75)`}/>)}
    {ratio!==null&&<circle cx="80" cy="9" r="3.3" className="rg-obd-dial-tip"
      transform={`rotate(${-135+ratio*270} 80 75)`}/>}
  </svg>;
}

export function NativeObd({t,ledger,vehicle}:{t:Translate;ledger:Ledger;vehicle:string}) {
  const available=Capacitor.isNativePlatform()&&Capacitor.isPluginAvailable('AutoCareObd');
  const [adapters,setAdapters]=useState<Adapter[]>([]);
  const [selected,setSelected]=useState('');
  const [reading,setReading]=useState<Snapshot|null>(null);
  const [samples,setSamples]=useState<Snapshot[]>([]);
  const [status,setStatus]=useState('');
  const [busy,setBusy]=useState(false);
  const [connected,setConnected]=useState(false);
  const [monitoring,setMonitoring]=useState(false);
  const generation=useRef(0);
  const activeRead=useRef<Promise<Snapshot>|null>(null);

  useEffect(()=>{
    if(!available)return;
    const disconnected=()=>{
      if(!document.hidden)return;
      generation.current++;
      setConnected(false);setMonitoring(false);setReading(null);setSamples([]);setBusy(false);
      void obd.disconnect().catch(()=>{});
    };
    document.addEventListener('visibilitychange',disconnected);
    return ()=>{
      generation.current++;
      document.removeEventListener('visibilitychange',disconnected);
      void obd.disconnect().catch(()=>{});
    };
  },[available,vehicle]);

  useEffect(()=>{
    if(!connected||!monitoring)return;
    let active=true;
    let timer:number|undefined;
    async function read() {
      try {
        const request=activeRead.current??=obd.readLive().finally(()=>{activeRead.current=null;});
        const sample=await request;
        if(!active)return;
        setReading(sample);
        setSamples(previous=>[...previous.slice(1-sampleSize),sample]);
        timer=window.setTimeout(()=>void read(),2500);
      }catch{
        if(active){setConnected(false);setMonitoring(false);setReading(null);setSamples([]);setStatus('lost');}
      }
    }
    void read();
    return ()=>{active=false;window.clearTimeout(timer);};
  },[connected,monitoring]);

  async function getDevices() {
    const revision=++generation.current;
    setBusy(true);setStatus('');setSelected('');setAdapters([]);
    try {
      const result=await obd.pairedDevices();
      if(revision!==generation.current)return;
      setAdapters(result.devices);
      if(!result.devices.length)setStatus('none');
    }catch{if(revision===generation.current)setStatus('error');}
    finally{if(revision===generation.current)setBusy(false);}
  }
  async function start() {
    setBusy(true);setStatus('');
    const revision=++generation.current;
    try{
      await obd.connect({id:selected});
      if(revision!==generation.current){await obd.disconnect();return;}
      setConnected(true);
      setMonitoring(true);
    }catch{if(revision===generation.current)setStatus('error');}
    finally{if(revision===generation.current)setBusy(false);}
  }
  async function disconnect() {
    generation.current++;
    setConnected(false);setMonitoring(false);setReading(null);setSamples([]);setBusy(false);
    await obd.disconnect().catch(()=>{});
  }
  const metrics=[
    {Icon:Gauge,label:t('Turație motor','Engine speed'),value:reading?.rpm,maximum:7000,area:'rpm',unit:'rpm'},
    {Icon:Thermometer,label:t('Temperatură lichid','Coolant temperature'),value:reading?.coolant,maximum:130,area:'coolant',unit:'°C'},
    {Icon:BatteryMedium,label:t('Tensiune baterie','Battery voltage'),value:reading?.voltage,maximum:18,area:'voltage',unit:'V'},
    {Icon:Activity,label:t('Sarcină motor','Engine load'),value:reading?.load,maximum:100,area:'load',unit:'%'},
    {Icon:Gauge,label:t('Viteză','Vehicle speed'),value:reading?.speed,maximum:160,area:'speed',unit:'km/h'},
  ];
  const hasReadings=!!reading&&(reading.codes.length>0||metrics.some(metric=>metric.value!=null));
  return <div className="rg-s35-obd-cockpit">
    <section className="ac-obd-connection">
      <div className="ac-obd-identity"><Bluetooth size={22} aria-hidden="true"/><div><strong>{vehicle}</strong>
      <p><i data-connected={connected}/> {connected?t('OBD conectat','OBD connected'):
        available?t('Adaptor neconectat','Adapter disconnected'):t('Citire Bluetooth disponibilă în Android QA','Bluetooth reads available in Android QA')}</p></div></div>
      {available&&<div className="ac-finder-inline">
        {connected?<button type="button" onClick={()=>void disconnect()}>{t('Deconectează','Disconnect')}</button>:
          <><button type="button" disabled={busy} onClick={()=>void getDevices()}>{t('Caută adaptoare asociate','Find paired adapters')}</button>
            {!!adapters.length&&<label>{t('Adaptor','Adapter')}<FilterSelect value={selected} disabled={busy} onChange={event=>setSelected(event.target.value)}>
              <option value="">{t('Alege adaptorul','Select an adapter')}</option>{adapters.map((adapter,index)=><option key={adapter.id} value={adapter.id}>{adapter.name||t('Dispozitiv asociat','Paired device')+' '+(index+1)}</option>)}
            </FilterSelect></label>}
            {selected&&<button type="button" disabled={busy} onClick={()=>void start()}>{t('Conectează adaptorul','Connect adapter')}</button>}</>}
      </div>}
      {status&&<small role="status">{status==='none'?t('Nu există adaptoare Bluetooth Classic asociate.','No Bluetooth Classic adapters are paired.'):
        status==='lost'?t('Conexiunea cu adaptorul s-a întrerupt.','The adapter connection was interrupted.'):
        t('Conectarea nu a reușit. Verifică adaptorul, permisiunile și versiunea APK QA.','Connection failed. Check the adapter, permissions and QA APK version.')}</small>}
    </section>
    <div className="rg-s35-obd-console" id="obd-dashboard">
      <div className="rg-s35-obd-status"><span><Activity size={17}/> {t('Telemetrie vehicul','Vehicle telemetry')}</span>
        <span><i data-live={connected&&monitoring}/> {connected&&monitoring?t('Citire activă','Live readings'):t('În așteptarea citirilor','Waiting for readings')}</span></div>
      <div className="rg-s35-obd-cluster" aria-label={t('Instrumente OBD','OBD instruments')}>
        {metrics.map(({Icon,label,value,unit,maximum,area})=>{
          const ratio=value==null?null:Math.min(1,Math.max(0,value/maximum));
          return <div key={area} className="rg-s35-instrument" data-meter={area}>
            <InstrumentScale ratio={ratio}/>
            <div className="rg-s35-instrument-display">
              <Icon size={16} aria-hidden="true"/>
              <strong>{value==null?'—':value.toLocaleString(t('ro-RO','en-GB'),{maximumFractionDigits:2})}</strong>
              <small>{unit}</small><span>{label}</span>
            </div>
          </div>;
        })}
      </div>
    </div>
    {!!samples.length&&<div className="ac-obd-traces" id="obd-live">
      <DiagnosticTrace label={t('Turație (rpm)','Engine speed (rpm)')} values={samples.flatMap(sample=>sample.rpm==null?[]:[sample.rpm])}/>
      <DiagnosticTrace label={t('Temperatură (°C)','Temperature (°C)')} values={samples.flatMap(sample=>sample.coolant==null?[]:[sample.coolant])}/>
    </div>}
    {reading&&!hasReadings&&<p role="status">{t('Adaptorul nu a returnat parametri suportați sau coduri.','The adapter returned no supported parameters or codes.')}</p>}
    {hasReadings&&reading&&<><div className="ac-finder-inline">
      <button type="button" onClick={()=>setMonitoring(!monitoring)}>{monitoring?t('Pauză citiri','Pause readings'):t('Reia citirile','Resume readings')}</button>
      <button type="button" className="primary" disabled={ledger.busy} onClick={()=>void ledger.save({kind:'obd',
        date:localDate(new Date(),'Europe/Bucharest'),...reading,source:'adapter-live'})}>{t('Salvează instantaneul','Save snapshot')}</button>
    </div>
    {!!reading.codes.length&&<ul className="ac-diagnostic-codes" aria-label={t('Coduri citite','Read codes')}>{reading.codes.map(code=><li key={code}><strong>{code}</strong><small>{t('Cod observat în această sesiune','Code observed in this session')}</small></li>)}</ul>}</>}
  </div>;
}
