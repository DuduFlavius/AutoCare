'use client';

import {useEffect,useRef,useState} from 'react';
import {Activity,BatteryMedium,Bluetooth,Gauge,Thermometer} from 'lucide-react';
import {Capacitor,registerPlugin} from '@capacitor/core';
import {localDate} from '@/lib/config';
import type {Translate} from './signature27-tools';
import type {Ledger} from './signature28-ledger';
import {FilterSelect} from '../filter-select';

type Adapter={id:string;name:string};
type Snapshot={codes:string[];rpm:number|null;coolant:number|null;voltage:number|null;load?:number;speed?:number};
const obd=registerPlugin<{
  pairedDevices():Promise<{devices:Adapter[]}>;
  connect(options:{id:string}):Promise<void>;
  readLive():Promise<Snapshot>;
  disconnect():Promise<void>;
}>('AutoCareObd');

export function NativeObd({t,ledger,vehicle}:{t:Translate;ledger:Ledger;vehicle:string}) {
  const available=Capacitor.isNativePlatform()&&Capacitor.isPluginAvailable('AutoCareObd');
  const [adapters,setAdapters]=useState<Adapter[]>([]);
  const [selected,setSelected]=useState('');
  const [reading,setReading]=useState<Snapshot|null>(null);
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
      setConnected(false);setMonitoring(false);setReading(null);setBusy(false);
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
        timer=window.setTimeout(()=>void read(),2500);
      }catch{
        if(active){setConnected(false);setMonitoring(false);setReading(null);setStatus('lost');}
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
    setConnected(false);setMonitoring(false);setReading(null);setBusy(false);
    await obd.disconnect().catch(()=>{});
  }
  const metrics=[
    {Icon:Gauge,label:t('Turație motor','Engine speed'),value:reading?.rpm,unit:'rpm'},
    {Icon:Thermometer,label:t('Temperatură lichid','Coolant temperature'),value:reading?.coolant,unit:'°C'},
    {Icon:BatteryMedium,label:t('Tensiune baterie','Battery voltage'),value:reading?.voltage,unit:'V'},
    {Icon:Activity,label:t('Sarcină motor','Engine load'),value:reading?.load,unit:'%'},
    {Icon:Gauge,label:t('Viteză','Vehicle speed'),value:reading?.speed,unit:'km/h'},
  ];
  const hasReadings=!!reading&&(reading.codes.length>0||metrics.some(metric=>metric.value!=null));
  return <>
    <section className="ac-diagnostic-hero">
      <small>{t('Vehicul selectat','Selected vehicle')}</small><strong>{vehicle}</strong>
      <p><Bluetooth size={17}/> {connected?t('Adaptor conectat','Adapter connected'):
        available?t('Adaptor neconectat','Adapter disconnected'):t('Citire Bluetooth disponibilă în Android QA','Bluetooth reads available in Android QA')}</p>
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
    <div className="ac-diagnostic-metrics" aria-label={t('Instrumente OBD','OBD instruments')}>
      {metrics.filter(metric=>!reading||metric.value!=null).map(({Icon,label,value,unit})=>
        <div key={label}><Icon size={17} aria-hidden="true"/><small>{label}</small>
          <strong>{value==null?'—':value.toLocaleString(t('ro-RO','en-GB'),{maximumFractionDigits:2})} <small>{unit}</small></strong></div>)}
    </div>
    {reading&&!hasReadings&&<p role="status">{t('Adaptorul nu a returnat parametri suportați sau coduri.','The adapter returned no supported parameters or codes.')}</p>}
    {hasReadings&&reading&&<><div className="ac-finder-inline">
      <button type="button" onClick={()=>setMonitoring(!monitoring)}>{monitoring?t('Pauză citiri','Pause readings'):t('Reia citirile','Resume readings')}</button>
      <button type="button" className="primary" disabled={ledger.busy} onClick={()=>void ledger.save({kind:'obd',
        date:localDate(new Date(),'Europe/Bucharest'),...reading,source:'adapter-live'})}>{t('Salvează instantaneul','Save snapshot')}</button>
    </div>
    {!!reading.codes.length&&<ul className="ac-diagnostic-codes" aria-label={t('Coduri citite','Read codes')}>{reading.codes.map(code=><li key={code}><strong>{code}</strong><small>{t('Cod observat în această sesiune','Code observed in this session')}</small></li>)}</ul>}</>}
  </>;
}
