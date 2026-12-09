'use client';

import { useEffect, useRef, useState } from 'react';
import { CarFront, ChevronDown, Download, FileText, Gauge, History, Share2, Wrench } from 'lucide-react';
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
type ReadingPage = {rows:Reading[];total:number;next:number|null};
type ReadingState = ReadingPage & {vehicle:string};
const pageSize = 12;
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
  const [limit,setLimit]=useState(pageSize);
  const [mileage,setMileage]=useState<ReadingState>();
  const [offset,setOffset]=useState(0);
  const [attempt,setAttempt]=useState(0);
  const [readingError,setReadingError]=useState<number|null>(null);
  const [kmOpen,setKmOpen]=useState(false);
  const [pdf,setPdf]=useState<{pending?:boolean;message?:string;error?:boolean}>({});
  const selectedPanel = useRef<HTMLDivElement>(null);
  const wantsPanelFocus = useRef(false);
  useEffect(()=>{
    if(wantsPanelFocus.current) {
      selectedPanel.current?.focus({preventScroll:true});
      wantsPanelFocus.current=false;
    }
  },[view]);
  useEffect(()=>{
    if(!vehicle||preview)return;
    const controller=new AbortController();
    fetch('/api/v1/smartdrive/vehicles/'+encodeURIComponent(vehicle)+'/readings?passportOffset='+offset,
      {cache:'no-store',signal:controller.signal,headers:{'X-AutoCare-Account':data.profile.userId}})
      .then(async response=>{if(!response.ok)throw Error();return response.json() as Promise<ReadingPage>;})
      .then(page=>{
        if(controller.signal.aborted)return;
        setReadingError(null);
        setMileage(previous=>({
          ...page, vehicle,
          rows: offset && previous?.vehicle===vehicle
            ? [...new Map([...previous.rows,...page.rows].map(row=>[row.id,row])).values()]
            : page.rows,
        }));
      })
      .catch(()=>{if(!controller.signal.aborted)setReadingError(offset);});
    return()=>controller.abort();
  },[vehicle,preview,attempt,offset,data.profile.userId]);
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
  const mileagePage=mileage?.vehicle===vehicle?mileage:undefined;
  const readings=mileagePage?.rows??[];
  const moreReadings=mileagePage?.next;
  const waitingForMileage=!preview&&(mileagePage===undefined||offset===moreReadings);
  const limitDate=moreReadings!=null&&readings.length?timestamp.format(new Date(readings.at(-1)!.recordedAt)):null;
  const recordHistory=records.filter(row=>!isPlannedService(row,today));
  const history: {id:string;date:string|null;title:string;record?:RecordRow;detail:string}[]=[
    ...recordHistory.map(record=>({
      id:record.id,date:record.date,title:record.title,record,detail:translateApplicationCopy(record.category,language),
    })),
    ...readings.map(reading=>({id:reading.id,date:timestamp.format(new Date(reading.recordedAt)),title:t('Citire kilometraj','Odometer reading'),detail:km(reading.odometer)})),
  ];
  history.sort((a,b)=>(b.date??'').localeCompare(a.date??''));
  const publishedHistory=history.filter(item=>!limitDate||!!item.date&&item.date>limitDate);
  const groupedHistory=new Map<string,typeof history>();
  for (const item of publishedHistory.slice(0,limit)) {
    const month=item.date?.slice(0,7)??'';
    const group=groupedHistory.get(month);
    if(group)group.push(item);
    else groupedHistory.set(month,[item]);
  }
  const monthFormat=new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'});
  const mileagePoints=readings.slice(0,30).reverse().map(row=>({key:row.id,label:day(timestamp.format(new Date(row.recordedAt))),value:row.odometer}));
  const showMileageChart=()=>waitingForMileage&&!mileagePage&&readingError===null
    ? <p role="status">{t('Se încarcă citirile…','Loading readings…')}</p>
    : readingError===0&&!mileagePage
      ? <p role="alert">{t('Citirile sunt indisponibile.','Readings are unavailable.')} <button type="button" onClick={()=>{setReadingError(null);setAttempt(attempt+1);}}>{t('Reîncearcă','Retry')}</button></p>
      : <SignaturePlot key={vehicle} points={mileagePoints} mode="step" title={t('Citiri de bord','Odometer readings')} selectLabel={t('Alege citirea','Choose reading')} format={km} empty={t('Nu ai citiri de kilometraj salvate.','No odometer readings have been saved.')} compact/>;
  async function exportPdf() {
    if(preview||pdf.pending||!vehicle)return;
    setPdf({pending:true});
    const params=new URLSearchParams({format:'pdf',report:'annual',passport:'1',vehicleId:vehicle,vehicleScope:'active',archived:'active',language,currency});
    try {
      await downloadDocument('/api/v1/export?'+params,'autocare-digital-passport.pdf','application/pdf');
      setPdf({message:t('Export PDF pregătit.','PDF export ready.')});
    } catch (error) {setPdf({message:documentDownloadError(error,language==='en'),error:true});}
  }
  function selectView(next:View, focusPanel=false) {
    if(next===view)return;
    wantsPanelFocus.current=focusPanel;
    setView(next);
    setLimit(pageSize);
  }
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
    <section className="rg-passport-identity ac-passport-identity" aria-label={t('Identitatea vehiculului','Vehicle identity')}>
      <div className="ac-passport-vehicle">
        <span className="ac-passport-symbol"><CarFront size={22} aria-hidden="true"/></span>
        <div>
          {cars.length>1 ? <FilterSelect aria-label={t('Vehicul','Vehicle')} value={vehicle} onChange={event=>onVehicle(event.target.value)}>
            {cars.map(item=><option key={item.id} value={item.id}>{item.brand} {item.model}</option>)}
          </FilterSelect> : <h2>{car.brand} {car.model}</h2>}
          <p>{car.year} · {translateApplicationCopy(car.fuel,language)} · {car.plate}</p>
        </div>
      </div>
      <div className="ac-passport-odometer"><span>{t('Kilometraj de bord','Odometer')}</span><strong>{km(car.odometer)}</strong></div>
    <div className="ac-passport-actions">
      <button className="primary" type="button" disabled={preview||pdf.pending} onClick={()=>void exportPdf()}><Download size={17} aria-hidden="true"/> {pdf.pending?t('Se pregătește…','Preparing…'):t('Export PDF','Export PDF')}</button>
      {view!=='sharing'&&<button type="button" onClick={()=>selectView('sharing',true)}><Share2 size={17} aria-hidden="true"/> {t('Distribuie','Share')}</button>}
    </div>
      <details className="ac-passport-specs">
        <summary>{t('Detalii vehicul','Vehicle details')} <ChevronDown size={16} aria-hidden="true"/></summary>
        <dl><div><dt>VIN</dt><dd>{car.vin||'—'}</dd></div><div><dt>{t('Motorizare','Engine')}</dt><dd>{car.engine||translateApplicationCopy(car.fuel,language)||'—'}</dd></div></dl>
      </details>
    </section>
    {view==='overview'&&<div className="ac-passport-summary" aria-label={t('Rezumatul dosarului','Dossier summary')}>
      {([[FileText,documents.length,'documents',t('Documente','Documents')],[Wrench,services.length,'service',t('Service','Service')],[History,mileagePage?recordHistory.length+mileagePage.total:null,'timeline',t('Evenimente','Events')]] as const).map(([Icon,count,next,name])=>
        <button type="button" key={next} onClick={()=>selectView(next,true)}><Icon size={16} aria-hidden="true"/> <strong>{count??'—'}</strong><span>{name}</span></button>)}
    </div>}
    {pdf.message&&<small role={pdf.error?'alert':'status'}>{pdf.message}</small>}
    <nav className="signature-view-nav" aria-label={t('Secțiunile dosarului','Dossier sections')}>
      {tabs.map(({id,label})=><button type="button" key={id} aria-pressed={view===id} onClick={()=>selectView(id)}>{label}</button>)}
    </nav>
    <div className="ac-passport-content" ref={selectedPanel} tabIndex={-1}>
    {view==='overview'&&<>
      <details className="ac-premium-panel ac-passport-chart-mobile" onToggle={event=>setKmOpen(event.currentTarget.open)}>
        <summary><Gauge size={18} aria-hidden="true"/> {t('Evoluția kilometrajului','Odometer history')} <ChevronDown size={17} aria-hidden="true"/></summary>
        {kmOpen&&showMileageChart()}
      </details>
      <section className="ac-premium-panel ac-passport-chart-desktop">
        <h3><Gauge size={18} aria-hidden="true"/> {t('Evoluția kilometrajului','Odometer history')}</h3>
        {showMileageChart()}
      </section>
    </>}
    {(view==='documents'||view==='service')&&<section className="ac-premium-panel">
      <h3>{view==='documents'?t('Documente și valabilitate','Documents and validity'):t('Revizii și intervenții','Services and repairs')}</h3>
      {recordList(view==='documents'?documents:services)}
      {(view==='documents'?documents:services).length>limit&&<button type="button" onClick={()=>setLimit(limit+12)}>{t('Arată mai multe','Show more')}</button>}
    </section>}
    {view==='timeline'&&<section className="ac-premium-panel"><h3>{t('Istoricul vehiculului','Vehicle timeline')}</h3>
      {readingError!=null&&<p role="alert">{t('Citirile de kilometraj sunt indisponibile.','Odometer readings are unavailable.')} <button type="button" onClick={()=>{setReadingError(null);setAttempt(attempt+1);}}>{t('Reîncearcă','Retry')}</button></p>}
      {waitingForMileage&&readingError===null&&<p role="status">{t('Se încarcă citirile…','Loading readings…')}</p>}
      {[...groupedHistory].map(([month,items])=><section className="ac-passport-month" key={month}>
        <h4>{month?monthFormat.format(new Date(month+'-01T12:00:00Z')):t('Fără dată','Undated')}</h4>
        <ol className="ac-passport-list">{items.map(item=><li key={item.id}><span className="ac-premium-icon"><History size={17}/></span>
          <div>{item.record?<button type="button" className="ac-record-title" onClick={()=>onRecord(item.record!)}>{item.title}</button>:<strong>{item.title}</strong>}<small>{item.detail}</small></div>
          <time dateTime={item.date??undefined}>{day(item.date)}</time></li>)}</ol>
      </section>)}
      {!waitingForMileage&&readingError===null&&!history.length&&<p>{t('Nu există încă evenimente înregistrate.','No events have been recorded yet.')}</p>}
      {(publishedHistory.length>limit||moreReadings!=null)&&<button type="button" disabled={waitingForMileage} onClick={()=>{
        const next=limit+pageSize;
        setLimit(next);
        if(moreReadings!=null&&publishedHistory.length<next) {
          setReadingError(null);
          setOffset(moreReadings);
        }
      }}>{t('Arată mai multe','Show more')}</button>}
    </section>}
    {view==='sharing'&&<PremiumCareTools key={data.profile.userId+':'+vehicle} initialVehicleId={vehicle} data={data} language={language} money={money} preview={preview} display="share"/>}
    </div>
  </div>;
}
