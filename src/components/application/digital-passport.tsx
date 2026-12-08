'use client';

import { useEffect, useState } from 'react';
import { CarFront, Download, FileText, Gauge, History, ShieldCheck, Wrench } from 'lucide-react';
import { FilterSelect } from '../filter-select';
import PremiumCareTools from '../premium-care-tools';
import { useApplicationLanguage, useApplicationLocale } from '../application-locale';
import { documentDownloadError, downloadDocument } from '@/lib/document-download-client';
import { isPlannedService } from '@/lib/planned-service';
import { translateApplicationCopy } from '@/lib/application-language';
import type { dashboard } from '@/lib/service';
import { SignaturePlot } from './signature-plot';
import './premium-workspaces.css';

type Data = Awaited<ReturnType<typeof dashboard>>;
type RecordRow = Data['records'][number];
type Reading = { id:string; recordedAt:string; odometer:number };
type View = 'overview'|'documents'|'service'|'timeline'|'sharing';

export function DigitalPassport({ data, initialVehicleId, today, currency, preview, money, onRecord, onVehicle, onGarage }: {
  data: Data; initialVehicleId?:string|null; today:string; currency:'RON'|'EUR'; preview:boolean; money:(bani:number)=>string;
  onRecord:(record:RecordRow)=>void; onVehicle:(id:string)=>void; onGarage:()=>void;
}) {
  const language=useApplicationLanguage();
  const locale=useApplicationLocale();
  const t=(ro:string,en:string)=>language==='en'?en:ro;
  const cars=data.vehicles.filter(car=>!car.archived);
  const car=cars.find(item=>item.id===initialVehicleId)??cars.find(item=>item.id===data.primaryVehicleId)??cars[0];
  const vehicle=car?.id;
  const [view,setView]=useState<View>('overview');
  const [limit,setLimit]=useState(12);
  const [mileage,setMileage]=useState<{vehicle:string;rows:Reading[];error?:true}>();
  const [attempt,setAttempt]=useState(0);
  const [pdf,setPdf]=useState<{pending?:boolean;message?:string;error?:boolean}>({});
  useEffect(()=>{
    if(!vehicle||preview)return;
    const controller=new AbortController();
    fetch('/api/v1/smartdrive/vehicles/'+encodeURIComponent(vehicle)+'/readings?history=full',
      {cache:'no-store',signal:controller.signal,headers:{'X-AutoCare-Account':data.profile.userId}})
      .then(async response=>{if(!response.ok)throw Error();return response.json() as Promise<Reading[]>;})
      .then(rows=>{if(!controller.signal.aborted)setMileage({vehicle,rows});})
      .catch(()=>{if(!controller.signal.aborted)setMileage({vehicle,rows:[],error:true});});
    return()=>controller.abort();
  },[vehicle,preview,attempt,data.profile.userId]);
  if(!car)return <div className="ac-passport-page ac-empty-premium"><CarFront size={28}/><h2>{t('Dosarul începe în Garaj','Your passport starts in the garage')}</h2><p>{t('Adaugă un vehicul pentru a-i organiza documentele și istoricul.','Add a vehicle to organise its documents and history.')}</p><button className="primary" type="button" onClick={onGarage}>{t('Deschide Garajul','Open garage')}</button></div>;

  const date=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'UTC'});
  const timestamp=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:data.profile.timezone});
  const day=(value:string|null)=>value?date.format(new Date(value.slice(0,10)+'T12:00:00Z')):'—';
  const km=(value:number)=>value.toLocaleString(locale)+' km';
  const records=data.records.filter(record=>record.vehicleId===car.id&&!record.cancelled)
    .sort((a,b)=>(b.date??'').localeCompare(a.date??'')||a.id.localeCompare(b.id));
  const documents=records.filter(record=>record.kind==='document')
    .sort((a,b)=>(a.expiresAt??'9999').localeCompare(b.expiresAt??'9999')||(b.date??'').localeCompare(a.date??''));
  const services=records.filter(record=>record.kind==='service');
  const readings=mileage?.vehicle===vehicle?mileage?.rows??[]:[];
  const history: {id:string;date:string|null;title:string;record?:RecordRow;detail:string}[]=[
    ...records.filter(row=>!isPlannedService(row,today)).map(record=>({
      id:record.id,date:record.date,title:record.title,record,detail:translateApplicationCopy(record.category,language),
    })),
    ...readings.map(reading=>({id:reading.id,date:timestamp.format(new Date(reading.recordedAt)),title:t('Citire kilometraj','Odometer reading'),detail:km(reading.odometer)})),
  ];
  history.sort((a,b)=>(b.date??'').localeCompare(a.date??''));
  const mileagePoints=readings.slice(0,30).reverse().map(row=>({key:row.id,label:day(timestamp.format(new Date(row.recordedAt))),value:row.odometer}));
  async function exportPdf() {
    if(preview||pdf.pending||!vehicle)return;
    setPdf({pending:true});
    const params=new URLSearchParams({format:'pdf',report:'annual',passport:'1',vehicleId:vehicle,vehicleScope:'active',archived:'active',language,currency});
    try {
      await downloadDocument('/api/v1/export?'+params,'autocare-digital-passport.pdf','application/pdf');
      setPdf({message:t('Export PDF pregătit.','PDF export ready.')});
    } catch (error) {setPdf({message:documentDownloadError(error,language==='en'),error:true});}
  }
  function selectView(next:View) {setView(next);setLimit(12);}
  const tabs: {id:View;label:string}[]=[
    {id:'overview',label:t('Dosar','Dossier')},{id:'documents',label:t('Documente','Documents')},
    {id:'service',label:t('Service','Maintenance')},{id:'timeline',label:t('Cronologie','Timeline')},
    {id:'sharing',label:t('Distribuire','Sharing')},
  ];
  function recordList(list:RecordRow[]) {
    return list.length?<ul className="ac-passport-list">{list.slice(0,limit).map(row=>{
      const doc=row.kind==='document';
      const status=row.status.state==='expired'?t('Expirat','Expired'):row.status.state==='soon'?t('Expiră curând','Expiring soon'):
        row.status.state==='valid'?t('Valabil','Valid'):t('Fără termen','No expiry');
      return <li key={row.id}><span className="ac-premium-icon">{doc?<FileText size={17}/>:<Wrench size={17}/>}</span>
        <div><button type="button" className="ac-record-title" onClick={()=>onRecord(row)}>{row.title}</button><small>{day(row.date)}{row.odometer!=null?' · '+km(row.odometer):''}</small></div>
        <div className="ac-passport-row-detail">{doc?<><span data-state={row.status.state}>{status}</span><small>{day(row.expiresAt)}</small></>:
          <><span>{isPlannedService(row,today)?t('Planificată','Planned'):t('Înregistrată','Recorded')}</span>{row.amountKnown&&<small>{money(row.amountBani)}</small>}</>}</div></li>;
    })}</ul>:<p className="ac-empty-inline">{t('Nu există încă înregistrări în această secțiune.','There are no entries in this section yet.')}</p>;
  }
  return <div className="ac-passport-page ac-premium-workspace" data-workspace-ui>
    <div className="ac-premium-intro">
      <div><ShieldCheck size={23}/><p>{t('Identitate, documente și istoric într-un singur dosar.','Identity, records and history in one dossier.')}</p></div>
      <label>{t('Vehicul','Vehicle')}<FilterSelect value={vehicle} onChange={event=>{setView('overview');setLimit(12);setPdf({});onVehicle(event.target.value);}}>
        {cars.map(item=><option key={item.id} value={item.id}>{item.brand} {item.model} · {item.plate}</option>)}
      </FilterSelect></label>
    </div>
    <section className="rg-passport-identity ac-passport-identity" aria-label={t('Identitatea vehiculului','Vehicle identity')}>
      <div className="ac-passport-vehicle"><span className="ac-passport-symbol"><CarFront size={29}/></span><div><h2>{car.brand} {car.model}</h2><p>{car.year} <span>·</span> {car.plate}</p></div></div>
      <dl><div><dt>VIN</dt><dd>{car.vin||'—'}</dd></div><div><dt>{t('Motorizare','Engine')}</dt><dd>{car.engine||translateApplicationCopy(car.fuel,language)||'—'}</dd></div>
        <div><dt>{t('Kilometraj de bord','Odometer')}</dt><dd>{km(car.odometer)}</dd></div></dl>
      <button type="button" disabled={preview||pdf.pending} onClick={()=>void exportPdf()}><Download size={17}/> {pdf.pending?t('Se pregătește…','Preparing…'):t('Exportă dosarul PDF','Export dossier PDF')}</button>
      {pdf.message&&<small role={pdf.error?'alert':'status'}>{pdf.message}</small>}
    </section>
    <nav className="signature-view-nav" aria-label={t('Secțiunile dosarului','Dossier sections')}>
      {tabs.map(({id,label})=><button type="button" key={id} aria-pressed={view===id} onClick={()=>selectView(id)}>{label}</button>)}
    </nav>
    {view==='overview'&&<div className="ac-passport-grid">
      <section className="ac-premium-panel"><h3><Gauge size={18}/> {t('Evoluția kilometrajului','Odometer history')}</h3>
        {!preview&&mileage?.vehicle!==vehicle?<p role="status">{t('Se încarcă citirile…','Loading readings…')}</p>:
          mileage?.error?<p role="alert">{t('Citirile sunt indisponibile.','Readings are unavailable.')} <button type="button" onClick={()=>{setMileage(undefined);setAttempt(attempt+1);}}>{t('Reîncearcă','Retry')}</button></p>:
          <SignaturePlot key={vehicle} points={mileagePoints} mode="step" title={t('Citiri de bord','Odometer readings')} selectLabel={t('Alege citirea','Choose reading')} format={km} empty={t('Nu ai citiri de kilometraj salvate.','No odometer readings have been saved.')} compact/>}
      </section>
      <section className="ac-premium-panel ac-passport-access"><h3>{t('Dosarul digital','Digital dossier')}</h3>
        {([[FileText,documents.length,'documents',t('Documente','Documents')],[Wrench,services.length,'service',t('Revizii și intervenții','Services and repairs')],[History,history.length,'timeline',t('Evenimente în cronologie','Timeline events')]] as const).map(([Icon,count,next,name])=>
          <button type="button" key={next} onClick={()=>selectView(next)}><Icon size={18}/> <span>{name}</span><strong>{count}</strong></button>)}
      </section>
    </div>}
    {(view==='documents'||view==='service')&&<section className="ac-premium-panel">
      <h3>{view==='documents'?t('Documente și valabilitate','Documents and validity'):t('Revizii și intervenții','Services and repairs')}</h3>
      {recordList(view==='documents'?documents:services)}
      {(view==='documents'?documents:services).length>limit&&<button type="button" onClick={()=>setLimit(limit+12)}>{t('Arată mai multe','Show more')}</button>}
    </section>}
    {view==='timeline'&&<section className="ac-premium-panel"><h3>{t('Istoricul vehiculului','Vehicle timeline')}</h3>
      {!preview&&mileage?.vehicle!==vehicle&&<p role="status">{t('Se încarcă citirile…','Loading readings…')}</p>}
      {mileage?.vehicle===vehicle&&mileage?.error&&<p role="alert">{t('Cronologia nu include citirile de kilometraj momentan.','The timeline is temporarily missing odometer readings.')}</p>}
      {history.length?<ol className="ac-passport-list">{history.slice(0,limit).map(item=><li key={item.id}><span className="ac-premium-icon"><History size={17}/></span>
        <div>{item.record?<button type="button" className="ac-record-title" onClick={()=>onRecord(item.record!)}>{item.title}</button>:<strong>{item.title}</strong>}<small>{item.detail}</small></div>
        <time dateTime={item.date??undefined}>{day(item.date)}</time></li>)}</ol>:<p>{t('Nu există încă evenimente înregistrate.','No events have been recorded yet.')}</p>}
      {history.length>limit&&<button type="button" onClick={()=>setLimit(limit+12)}>{t('Arată mai multe','Show more')}</button>}
    </section>}
    {view==='sharing'&&<PremiumCareTools key={data.profile.userId+':'+vehicle} initialVehicleId={vehicle} data={data} language={language} money={money} preview={preview} display="share"/>}
  </div>;
}
