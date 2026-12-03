'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { ArrowDownToLine, Bell, Eye, Radio } from 'lucide-react';
import { useApplicationLanguage } from './application-locale';
import { requestConfirmation } from './premium-dialogs';
import type { ReleaseDraft } from '@/lib/update-center';

type Item = {id:string; details:ReleaseDraft; approvedAt?:string};
type Overview = {releases:Item[]; distribution:[string,number][]; configured:boolean};

async function request(path='',payload?:unknown) {
  const response=await fetch('/api/v1/founder/releases'+path, {
    method:payload?'POST':'GET',headers:payload?{'Content-Type':'application/json'}:undefined,
    body:payload?JSON.stringify(payload):undefined,cache:'no-store',
  });
  const result=await response.json();
  if (!response.ok) throw new Error(result.error||String(response.status));
  return result;
}

export default function FounderReleaseCenter() {
  const en=useApplicationLanguage()==='en';
  const t=(ro:string,english:string)=>en?english:ro;
  const [data,setData]=useState<Overview>();
  const [platform,setPlatform]=useState<ReleaseDraft['platform']>('direct');
  const [draft,setDraft]=useState<ReleaseDraft>();
  const [previewLanguage,setPreviewLanguage]=useState<'ro'|'en'>('ro');
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  const [error,setError]=useState(false);
  useEffect(()=>{
    let live=true;
    void request().then(result=>{if(live)setData(result);}).catch(err=>{if(live){setError(true);setStatus(err.message);}});
    return ()=>{live=false;};
  },[]);

  const run=async(path:string,payload:unknown,message:string)=>{
    setBusy(true);setStatus('');setError(false);
    try {await request(path,payload);setData(await request());setStatus(message);}
    catch(err){setError(true);setStatus((err as Error).message);}
    finally{setBusy(false);}
  };
  function edit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values=new FormData(event.currentTarget);
    const field=(key:string)=>String(values.get(key)??'').trim();
    const lines=(key:string)=>field(key).split('\n').map(line=>line.trim()).filter(Boolean);
    const next:ReleaseDraft={
      platform,version:field('version'),
      ...(platform==='web'?{build:field('build')}:{versionCode:Number(field('versionCode'))}),
      title:{ro:field('title-ro'),en:field('title-en')},changes:{ro:lines('changes-ro'),en:lines('changes-en')},
      snoozeHours:Number(field('snooze')),critical:values.has('critical'),
    };
    setDraft(next);
  }
  return <section className="card uc-founder">
    <header><ArrowDownToLine size={25}/><h2>{t('Centrul de versiuni','Release Center')}</h2>
      <p>{t('Pregătește notele, verifică publicarea și anunță utilizatorii eligibili.','Prepare release notes, validate publication and announce it to eligible users.')}</p>
    </header>
    <div className="uc-founder-editor">
      <form className="uc-founder-form" onSubmit={edit}>
        <label>{t('Platformă','Platform')}<select value={platform} onChange={event=>setPlatform(event.target.value as ReleaseDraft['platform'])}>
          <option value="direct">Android APK</option><option value="web">Web</option><option value="play">Google Play</option>
        </select></label>
        <label>{t('Versiune','Version')}<input name="version" placeholder="1.7.6" required pattern="[0-9]+[.][0-9]+[.][0-9]+"/></label>
        {platform==='web'?<label>Commit SHA<input name="build" minLength={40} maxLength={40} pattern="[a-f0-9]{40}" required/></label>:
          <label>{t('Cod de versiune','Version code')}<input name="versionCode" type="number" min={1} required/></label>}
        <label>{t('Amânare în ore','Snooze in hours')}<input name="snooze" type="number" min="1" max="168" defaultValue="24" required/></label>
        <label>{t('Titlu în română','Romanian title')}<input name="title-ro" minLength={2} maxLength={85} required/></label>
        <label>{t('Titlu în engleză','English title')}<input name="title-en" minLength={2} maxLength={85} required/></label>
        <label>{t('Noutăți în română, câte una pe rând','Romanian notes, one item per line')}<textarea name="changes-ro" rows={4} maxLength={3900} required/></label>
        <label>{t('Noutăți în engleză, câte una pe rând','English notes, one item per line')}<textarea name="changes-en" rows={4} maxLength={3900} required/></label>
        <label className="uc-critical"><input type="checkbox" name="critical"/>{t('Actualizare critică','Critical update')}</label>
        <button type="submit"><Eye size={16}/> {t('Previzualizează','Preview')}</button>
      </form>
      {draft && <section className="uc-founder-preview">
        <label>{t('Limba previzualizării','Preview language')}<select value={previewLanguage} onChange={event=>setPreviewLanguage(event.target.value==='en'?'en':'ro')}><option value="ro">Română</option><option value="en">English</option></select></label>
        <article className="uc-preview-notice"><Bell size={17}/><strong>{draft.title[previewLanguage]}</strong><p>{draft.changes[previewLanguage][0]}</p></article>
        <article className="uc-preview-window"><div className="uc-hero"><span>AutoCare</span><h2>{previewLanguage==='en'?'Update Center':'Centrul de actualizare'}</h2></div><div className="uc-content">
          <strong>{draft.version} · {draft.title[previewLanguage]}</strong><ul>{draft.changes[previewLanguage].map((line,i)=><li key={i}>{line}</li>)}</ul>
          <div className="uc-versions"><span>{previewLanguage==='en'?'Later':'Mai târziu'}</span><b>{previewLanguage==='en'?'Update now':'Actualizează acum'}</b></div>
        </div></article>
        <div className="uc-founder-actions">
          <button type="button" disabled={busy} onClick={()=>void run('',draft,t('Ciorna a fost salvată.','Draft saved.'))}>{t('Salvează ciorna','Save draft')}</button>
          <button type="button" disabled={busy||!data?.configured} onClick={async()=>{
            if (await requestConfirmation(t('Trimiți notificarea de test doar dispozitivelor acestui cont?','Send the test notification only to this account’s devices?')))
              void run('/test',draft,t('Firebase a acceptat notificarea de test.','Firebase accepted the test notification.'));
          }}>{t('Testează pe contul meu','Test on my account')}</button>
        </div>
      </section>}
    </div>
    {status && <p role={error?'alert':'status'}>{status}</p>}
    <section className="uc-founder-list"><h3><Radio size={17}/>{t('Versiuni','Releases')}</h3>
      {!data && !error && <p role="status">{t('Se încarcă…','Loading…')}</p>}
      {data?.releases.map(row=><article key={row.id}><div><strong>{row.details.version} · {row.details.title[en?'en':'ro']}</strong><p>{row.details.platform} · {row.approvedAt?t('Publicată','Published'):t('Ciornă','Draft')}</p></div>
        {!row.approvedAt && <button type="button" disabled={busy||row.details.platform==='play'} onClick={async()=>{
          if (await requestConfirmation(t('Validezi versiunea publică? Pentru APK, Firebase va anunța dispozitivele eligibile la următoarea rulare programată.','Validate the public release? For APK releases, Firebase will notify eligible devices at the next scheduled run.')))
            void run('/approve',{id:row.id},t('Publicarea a fost validată.','Publication validated.'));
        }}>{t('Validează și publică','Validate and publish')}</button>}
      </article>)}
      {!!data && !data.releases.length && <p>{t('Nu există versiuni înregistrate.','No releases have been registered.')}</p>}
    </section>
    <section className="uc-founder-list"><h3>{t('Versiuni pe dispozitive cu notificări active','Versions on devices with notifications enabled')}</h3>
      {data?.distribution.map(([version,count])=><article key={version}><span>{version}</span><strong>{count}</strong></article>)}
      {!!data && !data.distribution.length && <p>{t('Nu sunt dispozitive cu versiune raportată.','No devices have reported a version.')}</p>}
    </section>
  </section>;
}
