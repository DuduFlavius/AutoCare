'use client';

import {useEffect, useState, type FormEvent} from 'react';
import {Building2} from 'lucide-react';
import type {fleetReport,FleetInput} from '@/lib/signature28-business';
import {signatureRequest, ToolPanel, type SignatureData, type Translate} from './signature27-tools';

type Fleet = {id:string;name:string;role:'owner'|'driver'};
const blank = (): FleetInput => ({name:'',vehicleIds:[],drivers:[]});
const toggle = (items:string[],id:string) => items.includes(id) ? items.filter(value=>value!==id) : [...items,id];
const path = 'signature28/business';

export function BusinessWorkspace({data,accountId,t,money}:{data:SignatureData;accountId:string;t:Translate;money:(bani:number)=>string}) {
  const [list,setList] = useState<Fleet[]>([]);
  const [selected,setSelected] = useState('');
  const [draft,setDraft] = useState<FleetInput>(blank);
  const [report,setReport] = useState<Awaited<ReturnType<typeof fleetReport>>|null>(null);
  const [status,setStatus] = useState('');
  const [busy,setBusy] = useState(false);
  const [version,setVersion] = useState(0);
  const cars = data.vehicles.filter(car=>!car.archived);

  useEffect(()=>{
    const controller = new AbortController();
    signatureRequest<Fleet[]>(accountId,path,{signal:controller.signal}).then(rows=>{
      if (!controller.signal.aborted) setList(rows);
    }).catch(()=>{if (!controller.signal.aborted) setStatus('unavailable');});
    return ()=>controller.abort();
  },[accountId,version]);

  useEffect(()=>{
    if (!selected) return;
    const controller = new AbortController();
    signatureRequest<Awaited<ReturnType<typeof fleetReport>>>(accountId,path+'/'+selected,{signal:controller.signal}).then(result=>{
      if (controller.signal.aborted) return;
      setReport(result);
      if (result.configuration) setDraft({name:result.name,vehicleIds:result.configuration.vehicleIds,drivers:result.configuration.drivers});
    }).catch(()=>{
      if (!controller.signal.aborted) {
        setReport(null);
        setStatus('unavailable');
      }
    });
    return ()=>controller.abort();
  },[accountId,selected,version]);

  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setStatus('');
    try {
      const current = report?.configuration;
      const result = await signatureRequest<{id:string}>(accountId,path+(current?'/'+selected:''),{
        method:current?'PUT':'POST',body:current?{fleet:draft,revision:current.revision}:draft,
      });
      setSelected(result.id);
      setVersion(value=>value+1);
      setStatus('saved');
    } catch {setStatus('unavailable');}
    finally {setBusy(false);}
  }
  function changeDriver(index:number, apply:(driver:FleetInput['drivers'][number])=>FleetInput['drivers'][number]) {
    setDraft(value=>({...value,drivers:value.drivers.map((driver,at)=>index===at?apply(driver):driver)}));
  }

  return <ToolPanel id="signature28-business" title="AutoCare Business" icon={<Building2 size={20}/>}>
    <label>{t('Organizație','Organisation')}<select value={selected} disabled={busy} onChange={event=>{
      setReport(null);setDraft(blank());setStatus('');setSelected(event.target.value);
    }}>
      <option value="">{data.premium?t('Flotă nouă','New fleet'):t('Selectează flota','Select a fleet')}</option>
      {list.map(row=><option key={row.id} value={row.id}>{row.name} · {row.role==='owner'?t('Administrator','Owner'):t('Șofer','Driver')}</option>)}
    </select></label>
    {!!selected && <button type="button" disabled={busy} onClick={()=>{setStatus('');setVersion(value=>value+1);}}>{t('Actualizează flota','Refresh fleet')}</button>}
    {report && <>
      <h4>{report.name} · {report.role==='owner'?t('Administrator','Owner'):t('Șofer','Driver')}</h4>
      {report.role==='owner' && <>
        <strong>{t('Total cheltuieli flotă','Total fleet expenses')} · {money(report.cars.reduce((sum,car)=>sum+(car.totalBani??0),0))}</strong>
        <a className="button" href={'/api/v1/'+path+'/'+report.id+'/csv'}>{t('Descarcă raportul CSV','Download CSV report')}</a>
      </>}
      <ul className="ac-driver-list">{report.cars.map(car=><li key={car.id}>
        <div><strong>{car.brand} {car.model}</strong> · {car.plate}
          <ul>{car.documents.map((doc,index)=><li key={doc.title+doc.expiresAt+index}>{doc.title} · <time dateTime={doc.expiresAt}>{doc.expiresAt}</time></li>)}</ul>
        </div>
        {car.totalBani!==null && <strong>{money(car.totalBani)}</strong>}
      </li>)}</ul>
    </>}
    {data.premium && (!selected || report?.configuration) && <form className="stack" onSubmit={save}>
      <label>{t('Numele flotei','Fleet name')}<input minLength={2} maxLength={100} required value={draft.name}
        onChange={event=>setDraft({...draft,name:event.target.value})}/></label>
      <fieldset><legend>{t('Vehicule în flotă','Fleet vehicles')}</legend>
        {cars.map(car=><label key={car.id}><input type="checkbox" checked={draft.vehicleIds.includes(car.id)} onChange={()=>setDraft(value=>{
          const vehicleIds = toggle(value.vehicleIds,car.id);
          return {...value,vehicleIds,drivers:value.drivers.map(driver=>({...driver,vehicleIds:driver.vehicleIds.filter(id=>vehicleIds.includes(id))}))};
        })}/> {car.brand} {car.model} · {car.plate}</label>)}
      </fieldset>
      {draft.drivers.map((driver,index)=><fieldset key={index}><legend>{t('Șofer','Driver')} {index+1}</legend>
        <label>{t('Emailul contului verificat','Verified account email')}<input type="email" required maxLength={254}
          value={driver.email} onChange={event=>changeDriver(index,value=>({...value,email:event.target.value}))}/></label>
        {cars.filter(car=>draft.vehicleIds.includes(car.id)).map(car=><label key={car.id}>
          <input type="checkbox" checked={driver.vehicleIds.includes(car.id)}
            onChange={()=>changeDriver(index,value=>({...value,vehicleIds:toggle(value.vehicleIds,car.id)}))}/> {car.brand} {car.model} · {car.plate}
        </label>)}
        <button type="button" onClick={()=>setDraft(value=>({...value,drivers:value.drivers.filter((_,at)=>at!==index)}))}>
          {t('Elimină accesul șoferului','Remove driver access')}</button>
      </fieldset>)}
      <div className="row">
        <button type="button" disabled={!draft.vehicleIds.length||draft.drivers.length>=15}
          onClick={()=>setDraft(value=>({...value,drivers:[...value.drivers,{email:'',vehicleIds:[]}]}))}>
          {t('Adaugă șofer','Add driver')}</button>
        <button className="button primary" disabled={busy||!draft.vehicleIds.length||draft.drivers.some(row=>!row.vehicleIds.length)}>
          {selected?t('Salvează flota și permisiunile','Save fleet and permissions'):t('Creează flota','Create fleet')}</button>
      </div>
      <p>{t('Șoferii văd numai vehiculele atribuite și termenele documentelor.','Drivers see only assigned vehicles and document deadlines.')}</p>
    </form>}
    {status && <p role="status">{status==='saved'?t('Flota a fost salvată.','Fleet saved.'):
      t('Cererea nu a reușit. Verifică permisiunile și reîncarcă flota.','Request failed. Check permissions and reload the fleet.')}</p>}
  </ToolPanel>;
}
