'use client';

import {useEffect, useState, type FormEvent} from 'react';
import {Building2,CarFront,Download,Pencil,Plus,Users} from 'lucide-react';
import {SignatureActions,SignatureDialog} from '../signature-form';
import {SignaturePlot} from './signature-plot';
import type {fleetReport,FleetInput} from '@/lib/signature28-business';
import {signatureRequest, ToolPanel, type SignatureData, type Translate} from './signature27-tools';

type Fleet = {id:string;name:string;role:'owner'|'driver'};
const blank = (): FleetInput => ({name:'',vehicleIds:[],drivers:[]});
const toggle = (items:string[],id:string) => items.includes(id) ? items.filter(value=>value!==id) : [...items,id];
const path = 'signature28/business';

export function BusinessWorkspace({data,accountId,t,money}:{data:SignatureData;accountId:string;t:Translate;money:(bani:number)=>string}) {
  const [list,setList] = useState<Fleet[]>([]);
  const [editor,setEditor]=useState(false);
  const [loading,setLoading]=useState(true);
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
      if (!controller.signal.aborted) {
        setList(rows);
        setSelected(current=>current&&rows.some(row=>row.id===current)?current:rows[0]?.id??'');
      }
    }).catch(()=>{if (!controller.signal.aborted) setStatus('unavailable');})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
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
      setEditor(false);
    } catch {setStatus('unavailable');}
    finally {setBusy(false);}
  }
  function changeDriver(index:number, apply:(driver:FleetInput['drivers'][number])=>FleetInput['drivers'][number]) {
    setDraft(value=>({...value,drivers:value.drivers.map((driver,at)=>index===at?apply(driver):driver)}));
  }

  const costs=report?.cars.flatMap(car=>car.totalBani===null?[]:[{key:car.id,label:car.brand+' '+car.model,value:car.totalBani,detail:car.plate}])??[];
  const documentCount=report?.cars.reduce((sum,car)=>sum+car.documents.length,0);
  return <ToolPanel id="signature28-business" title="AutoCare Business" icon={<Building2 size={20}/>}>
    <div className="ac-signature-business-grid">
      <section className="ac-signature-panel rg-fleet-selector" aria-label={t('Organizații','Organisations')}>
        <div className="ac-signature-panel-header"><h4>{t('Organizații','Organisations')}</h4>
          {data.premium&&<button type="button" disabled={busy||loading} onClick={()=>{setSelected('');setReport(null);setDraft(blank());setStatus('');setEditor(true);}}><Plus size={16}/> {t('Flotă nouă','New fleet')}</button>}
        </div>
        <ul className="rg-fleet-list">{list.map(row=><li key={row.id}><button type="button" aria-pressed={selected===row.id} disabled={busy} onClick={()=>{
          if(selected===row.id)return;
          setReport(null);setDraft(blank());setStatus('');setSelected(row.id);
        }}><Building2 size={18} aria-hidden="true"/><span><strong data-user-content>{row.name}</strong>
          <small>{row.role==='owner'?t('Administrator','Owner'):t('Șofer','Driver')}</small></span></button></li>)}</ul>
        {!list.length&&<p role="status">{loading?t('Se încarcă flotele…','Loading fleets…'):t('Nu ai flote disponibile.','No fleets available.')}</p>}
      </section>
      {report?<section className="ac-signature-panel" aria-label={report.name}>
        <header className="ac-signature-panel-header"><h4 data-user-content>{report.name}</h4>
          <div className="ac-signature-actions">
            {report.configuration&&data.premium&&<button type="button" onClick={()=>{setStatus('');setEditor(true);}}><Pencil size={15}/> {t('Configurează','Configure')}</button>}
            {report.role==='owner'&&<a className="button" href={'/api/v1/'+path+'/'+report.id+'/csv'}><Download size={15}/> CSV</a>}
          </div>
        </header>
        <dl className="ac-signature-kpis">
          <div><dt><CarFront size={15}/> {t('Vehicule vizibile','Visible vehicles')}</dt><dd>{report.cars.length}</dd></div>
          <div><dt>{t('Termene documente','Document deadlines')}</dt><dd>{documentCount}</dd></div>
          {report.configuration&&<div><dt><Users size={15}/> {t('Șoferi','Drivers')}</dt><dd>{report.configuration.drivers.length}</dd></div>}
          {report.role==='owner'&&<div><dt>{t('Cheltuieli flotă','Fleet costs')}</dt><dd>{money(costs.reduce((sum,car)=>sum+car.value,0))}</dd></div>}
        </dl>
        {report.role==='owner'&&costs.length>1&&<SignaturePlot title={t('Costuri pe vehicul','Costs by vehicle')} format={money} mode="bar"
          accent="cost" points={costs} empty={t('Nu sunt costuri înregistrate.','No recorded costs.')} selectLabel={t('Alege vehiculul din grafic','Choose a vehicle in the chart')}/>}
        <ul className="ac-driver-list">{report.cars.map(car=><li key={car.id}>
          <div><strong>{car.brand} {car.model}</strong> · {car.plate}
            {car.documents.length>0&&<details><summary>{t('Documente','Documents')} · {car.documents.length}</summary>
              <ul>{car.documents.map((doc,index)=><li key={doc.title+doc.expiresAt+index}>{doc.title} · <time dateTime={doc.expiresAt}>{doc.expiresAt}</time></li>)}</ul>
            </details>}
          </div>{car.totalBani!==null&&<strong>{money(car.totalBani)}</strong>}
        </li>)}</ul>
      </section>:<section className="ac-signature-panel rg-fleet-overview">
        <h4>{selected?t('Rezumatul flotei','Fleet overview'):t('Flote și permisiuni','Fleets and permissions')}</h4>
        <p role="status">{selected&&status!=='unavailable'?t('Se încarcă flota…','Loading fleet…'):t('Șoferii văd numai vehiculele atribuite și termenele documentelor.','Drivers see only assigned vehicles and document deadlines.')}</p>
      </section>}
    </div>
    {status==='unavailable'&&<p role="alert">{t('Cererea nu a reușit.','The request failed.')} <button type="button" onClick={()=>{setStatus('');setLoading(true);setVersion(value=>value+1);}}>{t('Reîncearcă','Retry')}</button></p>}
    {status==='saved'&&<p role="status">{t('Flota a fost salvată.','Fleet saved.')}</p>}
    {editor&&data.premium&&(!selected||report?.configuration)&&<SignatureDialog title={selected?t('Configurează flota','Configure fleet'):t('Flotă nouă','New fleet')}
      icon={Building2} busy={busy} onClose={()=>{if(!busy)setEditor(false);}}>
      <form className="sf-form" onSubmit={save}><div className="sf-body"><div className="sf2-group"><div className="sf2-group-content">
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
        <button type="button" disabled={!draft.vehicleIds.length||draft.drivers.length>=15}
          onClick={()=>setDraft(value=>({...value,drivers:[...value.drivers,{email:'',vehicleIds:[]}]}))}>
          {t('Adaugă șofer','Add driver')}</button>
        {status==='unavailable'&&<p role="alert">{t('Flota nu a fost salvată. Verifică datele și reîncearcă.','Could not save your fleet. Review the details and retry.')}</p>}
      </div></div></div><SignatureActions busy={busy} disabled={!draft.vehicleIds.length||draft.drivers.some(row=>!row.vehicleIds.length)}
        label={selected?t('Salvează flota','Save fleet'):t('Creează flota','Create fleet')} onCancel={()=>setEditor(false)}/>
      </form>
    </SignatureDialog>}
  </ToolPanel>;
}
