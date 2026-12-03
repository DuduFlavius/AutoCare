'use client';
import {translateApplicationCopy} from '@/lib/application-language';
import {ActionMenu} from '../action-menu';
import {FilterSelect} from '../filter-select';
import {DocumentActions, DocumentSheetAction} from '../document-actions';
import {PremiumAttachment} from '../premium-attachment';
import { useState, useRef } from 'react';
import { SignatureActions, SignatureDialog } from '../signature-form';
import { requestConfirmation } from '../premium-dialogs';
import { CarFront, Download, FileText, Plus, Search, ShieldCheck, Upload, ClipboardCheck, Route, CreditCard } from 'lucide-react';
import type { dashboard } from '@/lib/service';
import { documentCounts, filterRecords } from '@/lib/record-filters';
import { useApplicationLanguage, useApplicationLocale } from '../application-locale';
type Data=Awaited<ReturnType<typeof dashboard>>;
type Row=Data['records'][number];
export function DocumentVault({data,vehicleId,onVehicle,onEdit,onCreate,onArchive,onDelete,onRestore,onHistory,onUpload,onDeleteFile,onRenewals,preview,busy}:{
 onDelete?:(row:Row)=>void;onRenewals?:()=>void;data:Data;vehicleId:string;onVehicle:(id:string)=>void;onEdit:(row:Row)=>void;onCreate:()=>void;onArchive:(row:Row)=>void;onRestore:(row:Row)=>void;onHistory:(row:Row)=>void;onUpload:(row:Row,file:File,uploadId:string)=>Promise<void>;onDeleteFile:(file:Data['attachments'][number])=>void;preview:boolean;busy:boolean;
}){
 const en=useApplicationLanguage()==='en',locale=useApplicationLocale(),t=(ro:string,english:string)=>en?english:ro;
 const [uploadRow,setUploadRow]=useState<Row|null>(null),[uploadFile,setUploadFile]=useState<File|null>(null),[uploadError,setUploadError]=useState(''),[uploading,setUploading]=useState(false);
 const uploadRequest=useRef<{ id: string; file: File } | null>(null);
 const uploadLock=useRef(false);
 async function closeUpload() {
   if(uploadLock.current)return;
   if(uploadFile && !await requestConfirmation(t('Renunți la atașamentul nesalvat?', 'Discard the unsaved attachment?'))) return;
   uploadRequest.current=null;
   setUploadRow(null);
 }
 const [query,setQuery]=useState(''),[category,setCategory]=useState(''),[state,setState]=useState(''),[archived,setArchived]=useState(false);
 const scoped=data.records.filter(row=>row.kind==='document'&&(!vehicleId||row.vehicleId===vehicleId));
 const stats=documentCounts(scoped,new Date(),data.profile.timezone);
 const categories=[...new Set(['ITP','RCA','CASCO','Rovinietă',...scoped.map(row=>row.category)])];
 const filtered=filterRecords(scoped,{q:query,category,status:state,archived:archived?'all':'active'},new Date(),data.profile.timezone);
 const rows=query.trim()?filtered:filtered.sort((a,b)=>(a.status.days??Infinity)-(b.status.days??Infinity));
 const exportUrl=(format:string)=>'/api/v1/export?'+new URLSearchParams({format,kind:'document',...(vehicleId?{vehicleId}:{}),...(category?{category}:{}),...(state?{status:state}:{}),...(query?{q:query}:{}),archived:archived?'all':'active'});
 const day=(date:string|null)=>date?new Date(date+'T12:00:00Z').toLocaleDateString(locale,{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'UTC'}):t('Necompletat','Not provided');
 return <div className="rg-document-screen" data-workspace-ui>
<div className="rg-vault-topline"><div className="rg-vault-category-tabs" role="group" aria-label={t('Categorie document','Document category')}><button type="button" aria-pressed={!category} onClick={()=>setCategory('')}>{t('Toate','All')}</button>{categories.map(value=><button type="button" key={value} aria-pressed={category===value} onClick={()=>setCategory(value)}>{translateApplicationCopy(value,en?'en':'ro')}</button>)}</div><button className="primary rg-desktop-upload" onClick={onCreate} disabled={!data.vehicles.some(v=>!v.archived)}><Plus size={18}/>{t("Încarcă document","Upload document")}</button></div>
<details className="rg-vault-tools"><summary><Search size={17}/>{t("Căutare și filtre","Search & filters")}</summary>  <div className="rg-vault-toolbar"><label className="rg-vault-car"><CarFront size={26}/><FilterSelect value={vehicleId} aria-label={t('Dosar vehicul','Vehicle folder')} onChange={e=>onVehicle(e.target.value)}><option value="">{t('Toate vehiculele','All vehicles')}</option>{data.vehicles.map(car=><option key={car.id} value={car.id}>{car.brand} {car.model} · {car.plate}</option>)}</FilterSelect></label><button className="rg-m-round" onClick={onCreate} disabled={!data.vehicles.some(car=>!car.archived)} aria-label={t('Adaugă document','Add document')}><Plus size={21}/></button></div>
  <div className="rg-vault-filters"><label className="rg-m-search"><Search size={17}/><input type="search" maxLength={200} value={query} onChange={e=>setQuery(e.target.value)} placeholder={t('Caută documente…','Search documents…')} aria-label={t('Caută documente','Search documents')}/></label><FilterSelect value={state} onChange={e=>setState(e.target.value)} aria-label={t('Starea documentului','Document status')}>{[['',t('Toate stările','All statuses')],['valid',t('Valabile','Valid')],['soon',t('Expiră curând','Expiring soon')],['expired',t('Expirate','Expired')],['incomplete',t('Fără termen','No expiry date')],['archived',t('Arhivate','Archived')]].map(([value,label])=><option key={value} value={value}>{label}</option>)}</FilterSelect><label className="rg-vault-archive-filter"><input type="checkbox" checked={archived} onChange={e=>setArchived(e.target.checked)}/>{t('Include arhivate','Include archived')}</label></div>
  {data.premium&&<div className="rg-vault-exports"><span>{t('Exportă dosarul','Export folder')}</span><a href={exportUrl('pdf')}><Download size={15}/> PDF</a><a href={exportUrl('csv')}><Download size={15}/> CSV</a></div>}
</details>
  <div className="ac-document-layout">
  <section className="ac-document-folder" aria-labelledby="document-folder-title">
    <header className="sig-vault-heading"><div><FileText size={22} aria-hidden="true"/><h2 id="document-folder-title">{t('Dosarul vehiculului','Vehicle folder')}</h2></div>
      <span>{rows.length.toLocaleString(locale)} {t('documente','documents')}</span></header>
  <div className="rg-vault-cards">{rows.map(row=>{
   const car=data.vehicles.find(vehicle=>vehicle.id===row.vehicleId),files=data.attachments.filter(file=>file.recordId===row.id);
   const Icon=row.category==='RCA'||row.category==='CASCO'?ShieldCheck:row.category==='ITP'?ClipboardCheck:row.category==='Rovinietă'?Route:row.category==='Permis'||row.category==='CIV'?CreditCard:FileText;
   const status=row.cancelled?t('Arhivat','Archived'):row.status.state==='valid'?t('Valabil','Valid'):row.status.state==='soon'?t('Expiră curând','Expiring soon'):row.status.state==='expired'?t('Expirat','Expired'):t('Termen necunoscut','Expiry unknown');
   return <article key={row.id} className="rg-vault-document" data-state={row.cancelled?'archived':row.status.state}>
    <header>
      <span className="rg-vault-type"><Icon size={22} aria-hidden="true"/></span>
      <div>
        <div className="ac-document-identity">
          <h3 data-user-content>{translateApplicationCopy(row.category,en?'en':'ro')}</h3>
          <small data-user-content>{car?[car.brand,car.model,car.plate].filter(Boolean).join(' · '):'—'}</small>
          <small>{row.expiresAt?t('Expirare ','Expiry ')+day(row.expiresAt):t('Fără dată de expirare','No expiry date')}</small>
        </div>
        <span className="rg-vault-status">{status}</span>
      </div>
    </header>
    <details className="ac-document-metadata">
      <summary>{t('Detalii document','Document details')}</summary>
      {row.title!==row.category&&<p data-user-content>{row.title}</p>}
      {row.provider&&<p data-user-content>{row.provider}</p>}
      {row.notes&&<p data-user-content>{row.notes}</p>}
      <dl>
        <div><dt>{t('Emis','Issued')}</dt><dd>{day(row.date)}</dd></div>
        {row.status.days!=null&&<div><dt>{row.status.days<0?t('Zile de la expirare','Days overdue'):t('Zile rămase','Days remaining')}</dt><dd>{Math.abs(row.status.days).toLocaleString(locale)}</dd></div>}
      </dl>
    </details>
    <footer><div className="sig-vault-files">{files[0]&&<DocumentActions file={files[0]} previewOnly/>}{!preview&&<DocumentSheetAction id={row.id}/>}</div>
     {!row.expiresAt&&!row.cancelled&&<button type="button" disabled={busy} onClick={()=>onEdit(row)}>{t('Adaugă data de expirare','Add an expiry date')}</button>}
     <ActionMenu label={t('Acțiuni pentru ','Actions for ')+row.category}><button onClick={()=>onEdit(row)}>{t('Editează','Edit')}</button><button disabled={preview||busy} onClick={()=>{setUploadRow(row);setUploadFile(null);setUploadError('');}}><Upload size={15}/>{t('Atașează document','Attach document')}</button><button onClick={()=>onHistory(row)}>{t('Istoric modificări','Change history')}</button><button disabled={preview||busy} onClick={()=>row.cancelled?onRestore(row):onArchive(row)}>{row.cancelled?t('Restaurează','Restore'):t('Arhivează','Archive')}</button>{files.map(file=><span className="ac-action-file" key={file.id}><strong data-user-content>{file.name}</strong><DocumentActions file={file}/><button disabled={preview||busy} onClick={()=>onDeleteFile(file)}>{t('Șterge atașamentul','Delete attachment')}</button></span>)}{onDelete&&<button className="ac-action-danger" disabled={busy} onClick={()=>onDelete(row)}>{t('Șterge definitiv','Delete permanently')}</button>}</ActionMenu>
    </footer>
   </article>;
  })}</div>
    {!rows.length&&<p className="ac-document-empty" role="status">{t('Niciun document nu corespunde filtrelor.','No documents match the filters.')}</p>}
  </section>
  <aside className="ac-document-validity" aria-labelledby="document-validity-title">
    <h2 id="document-validity-title">{t('Valabilitate','Validity')}</h2>
    <div className="ac-document-validity-metrics">
      <button type="button" aria-pressed={!state} onClick={()=>setState('')}>
        <small>{t('În dosar','In folder')}</small><strong>{stats.total.toLocaleString(locale)}</strong>
      </button>
      <button type="button" aria-pressed={state==='soon'} onClick={()=>setState(state==='soon'?'':'soon')}>
        <small>{t('Expiră curând','Expiring soon')}</small><strong>{stats.soon.toLocaleString(locale)}</strong>
      </button>
    </div>
    {(stats.expired>0||stats.incomplete>0)&&<div className="rg-vault-attention">
      {stats.expired>0&&<button type="button" aria-pressed={state==='expired'} onClick={()=>setState(state==='expired'?'':'expired')}>{stats.expired.toLocaleString(locale)} {t('expirate','expired')}</button>}
      {stats.incomplete>0&&<button type="button" aria-pressed={state==='incomplete'} onClick={()=>setState(state==='incomplete'?'':'incomplete')}>{stats.incomplete.toLocaleString(locale)} {t('fără termen completat','without expiry date')}</button>}
    </div>}
    {onRenewals&&<button type="button" className="ac-document-renewals" onClick={onRenewals}><ShieldCheck size={18}/>{t('Vezi opțiunile de reînnoire','View renewal options')}</button>}
  </aside>
  </div>
  <button className="rg-vault-upload" onClick={onCreate} disabled={!data.vehicles.some(v=>!v.archived)}><Plus size={18}/>{t('Încarcă document','Upload document')}</button>
 {uploadRow&&<SignatureDialog title={t('Atașează document','Attach document')} icon={Upload} compact busy={uploading} onClose={closeUpload}>
   <form className="sf-form" aria-busy={uploading} onSubmit={async event=>{
     event.preventDefault();
     if(!uploadFile || uploadLock.current || preview)return;
     uploadLock.current=true;
     if(uploadRequest.current?.file!==uploadFile)uploadRequest.current={id:crypto.randomUUID(),file:uploadFile};
     setUploading(true);
     setUploadError('');
     try {
       await onUpload(uploadRow,uploadFile,uploadRequest.current.id);
       uploadRequest.current=null;
       setUploadRow(null);
     } catch(cause) {
       setUploadError(cause instanceof Error ? cause.message : t('Încărcarea a eșuat. Reîncearcă.', 'Upload failed. Try again.'));
     } finally {
       uploadLock.current=false;
       setUploading(false);
     }
   }}>
     <div className="sf-body sf-stage">
       <p data-user-content>{uploadRow.category} · {data.vehicles.find(v=>v.id===uploadRow.vehicleId)?.plate}</p>
       <PremiumAttachment file={uploadFile} onChange={setUploadFile} disabled={uploading} uploading={uploading}/>
       {uploadError&&<p role="alert" className="sf-error">{uploadError}</p>}
     </div>
     <SignatureActions onCancel={closeUpload} disabled={!uploadFile||preview} busy={uploading}
       label={t('Salvează atașamentul','Save attachment')} status={t('Se încarcă…','Uploading…')}/>
   </form>
 </SignatureDialog>}
 </div>;
}
