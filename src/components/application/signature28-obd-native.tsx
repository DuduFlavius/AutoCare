'use client';

import {useState} from 'react';
import {Capacitor,registerPlugin} from '@capacitor/core';
import {localDate} from '@/lib/config';
import type {Translate} from './signature27-tools';
import type {Ledger} from './signature28-ledger';
import {FilterSelect} from '../filter-select';

type Adapter = {id:string;name:string};
type Snapshot = {codes:string[];rpm:number|null;coolant:number|null;voltage:number|null};
const obd = registerPlugin<{
  pairedDevices():Promise<{devices:Adapter[]}>;
  readSnapshot(config:{id:string}):Promise<Snapshot>;
}>('AutoCareObd');

export function NativeObd({t,ledger}:{t:Translate;ledger:Ledger}) {
  const [adapters,setAdapters] = useState<Adapter[]>([]);
  const [selected,setSelected] = useState('');
  const [reading,setReading] = useState<Snapshot|null>(null);
  const [status,setStatus] = useState('');
  const [busy,setBusy] = useState(false);
  if (!Capacitor.isNativePlatform() || !Capacitor.isPluginAvailable('AutoCareObd')) return <p>{t('Citirea din adaptor este disponibilă în aplicația Android QA.', 'Adapter reads are available in the Android QA app.')}</p>;
  async function getDevices() {
    setBusy(true);
    setStatus('');
    setReading(null);
    setSelected('');
    try {
      const result = await obd.pairedDevices();
      setAdapters(result.devices);
      if (!result.devices.length) setStatus('none');
    } catch {setStatus('error');}
    finally {setBusy(false);}
  }
  async function read() {
    setBusy(true);
    setStatus('');
    setReading(null);
    try {setReading(await obd.readSnapshot({id:selected}));}
    catch {setStatus('error');}
    finally {setBusy(false);}
  }
  return <section className="stack" aria-label={t('Adaptor OBD Android','Android OBD adapter')}>
    <p>{t('Selectează un adaptor OBD Bluetooth Classic deja asociat, conectat la vehiculul ales. Pornește citirea cu mașina staționată.',
      'Select a paired Bluetooth Classic OBD adapter connected to the selected vehicle. Start the read with the vehicle stationary.')}</p>
    <div className="row">
      <button type="button" disabled={busy||ledger.busy} onClick={getDevices}>{t('Listează adaptoarele asociate','List paired adapters')}</button>
      {adapters.length>0 && <label>{t('Adaptor','Adapter')}<FilterSelect value={selected} onChange={event=>{setSelected(event.target.value);setReading(null);}}>
        <option value="">{t('Alege adaptorul','Select an adapter')}</option>
        {adapters.map(adapter=><option key={adapter.id} value={adapter.id}>{adapter.name}</option>)}
      </FilterSelect></label>}
      <button type="button" disabled={!selected||busy||ledger.busy} onClick={read}>
        {busy?t('În curs…','In progress…'):t('Citește parametrii disponibili','Read available parameters')}</button>
    </div>
    {status==='none' && <p role="status">{t('Nu există dispozitive Bluetooth Classic asociate.','No paired Bluetooth Classic devices were found.')}</p>}
    {status==='error' && <p role="status">{t('Citirea a eșuat. Verifică permisiunea, adaptorul și compatibilitatea.','Reading failed. Check permission, the adapter and compatibility.')}</p>}
    {reading && <div className="stack">
      <p>{t('Citire la cerere','On-demand reading')} · {reading.codes.join(', ')}
        {reading.rpm!==null && ' · '+reading.rpm+' rpm'}{reading.coolant!==null && ' · '+reading.coolant+' °C'}
        {reading.voltage!==null && ' · '+reading.voltage+' V'}</p>
      <button type="button" className="button primary" disabled={ledger.busy} onClick={async()=>{
        if (await ledger.save({kind:'obd',date:localDate(new Date(),'Europe/Bucharest'),
          ...reading,source:'adapter-live'})) setReading(null);
      }}>{t('Asociază și salvează citirea','Assign and save reading')}</button>
    </div>}
  </section>;
}
