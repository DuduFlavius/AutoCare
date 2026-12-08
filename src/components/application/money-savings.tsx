'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Pencil, Plus, Shield, Target } from 'lucide-react';
import { requestConfirmation } from '../premium-dialogs';
import { SignatureActions, SignatureDialog, SignatureGroup } from '../signature-form';
import { useApplicationLanguage, useApplicationLocale } from '../application-locale';
import { emptySavings, savingsProgress, type VehicleSavings } from '@/lib/finance-savings';
import { formatDisplayMoney, ronBaniFromEuroCents, type DisplayCurrency, type ExchangeRate } from '@/lib/exchange-rate';

type Bucket = keyof VehicleSavings;
type Editor = { bucket: Bucket; mode: 'balance' | 'details' };

export default function MoneySavings({vehicleId,accountId,preview,money,currency,rate}:{
  vehicleId:string;accountId:string;preview:boolean;money:(bani:number)=>string;currency:DisplayCurrency;rate:ExchangeRate|null;
}) {
  const en=useApplicationLanguage()==='en';
  const locale=useApplicationLocale();
  const t=(ro:string,english:string)=>en?english:ro;
  const [values,setValues]=useState<VehicleSavings>(emptySavings);
  const [phase,setPhase]=useState<'loading'|'ready'|'saving'|'saved'|'unavailable'|'error'>(preview?'ready':'loading');
  const [attempt,setAttempt]=useState(0);
  const [editor,setEditor]=useState<Editor|null>(null);
  const saving=useRef<AbortController|null>(null);
  const endpoint='/api/v1/finance/savings?'+new URLSearchParams({vehicleId});
  const exchange=currency==='EUR'?rate:null;
  const inputCurrency=exchange?'EUR':'RON';
  const inUnits=(amount:number)=>(amount/100/(exchange?Number(exchange.ronPerEuro):1)).toFixed(2);
  const title=(bucket:Bucket)=>bucket==='repair'?t('Fond pentru reparații','Repair fund'):t('Obiectiv de economisire','Savings goal');
  const percent=new Intl.NumberFormat(locale,{style:'percent',maximumFractionDigits:0});
  useEffect(()=>{
    if(preview)return;
    const controller=new AbortController();
    fetch(endpoint,{cache:'no-store',signal:controller.signal,headers:{'X-AutoCare-Account':accountId}}).then(response=>{
      if(!response.ok)throw Error();
      return response.json();
    }).then(data=>{
      if(!controller.signal.aborted){setValues(data);setPhase('ready');}
    }).catch(()=>{if(!controller.signal.aborted)setPhase('unavailable');});
    return ()=>{controller.abort();saving.current?.abort();};
  },[endpoint,accountId,preview,attempt]);
  const [dirty,setDirty]=useState(false);
  async function close() {
    if(saving.current || dirty && !await requestConfirmation(t('Renunți la modificări?','Discard the changes?')))return;
    setEditor(null);setDirty(false);setPhase('ready');
  }
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(preview||saving.current||!editor)return;
    const {bucket,mode}=editor;
    const current=values[bucket];
    const body=new FormData(event.currentTarget);
    const read=(key:string,previous:number)=>{
      const raw=body.get(key);
      if(raw===null || Number(raw)===Number(inUnits(previous)))return previous;
      const cents=Math.round(Number(raw)*100);
      return exchange?ronBaniFromEuroCents(cents,exchange):cents;
    };
    const amounts={savedBani:read('saved',current.savedBani),targetBani:read('target',current.targetBani)};
    const value=mode==='balance'?{savedBani:amounts.savedBani}:bucket==='goal'?{...amounts,title:String(body.get('title')??'')}:amounts;
    const controller=new AbortController();
    saving.current=controller;
    setPhase('saving');
    try {
      const response=await fetch(endpoint,{method:'PATCH',headers:{'Content-Type':'application/json','X-AutoCare-Account':accountId},
        signal:controller.signal,body:JSON.stringify({[bucket]:value})});
      if(!response.ok)throw Error();
      const saved=await response.json();
      if(!controller.signal.aborted){setValues(saved);setEditor(null);setDirty(false);setPhase('saved');}
    } catch { if(!controller.signal.aborted)setPhase('error'); }
    finally {saving.current=null;}
  }
  function open(bucket:Bucket,mode:Editor['mode']) {
    setDirty(false);setPhase('ready');setEditor({bucket,mode});
  }
  return <section className="ac-savings" aria-label={t('Fond și economii','Repair fund and savings')}>
    <p>{t('Urmărește soldurile și țintele separat de cheltuielile înregistrate.','Track balances and goals separately from recorded expenses.')}</p>
    {phase==='loading' ? <p role="status">{t('Se încarcă…','Loading…')}</p> : phase==='unavailable' ?
      <p role="alert">{t('Soldurile nu au putut fi încărcate.','Could not load savings.')} <button type="button" onClick={()=>{setPhase('loading');setAttempt(x=>x+1);}}>{t('Reîncearcă','Retry')}</button></p> :
      <div className="ac-savings-grid">
        {(['repair','goal'] as const).map(key=>{
          const bucket=values[key], progress=savingsProgress(bucket);
          const Icon=key==='repair'?Shield:Target;
          const name=key==='goal'?values.goal.title:'';
          const configured=!!name||bucket.targetBani>0||bucket.savedBani>0;
          return <article className="ac-savings-card" key={key}>
            <header><span className="ac-premium-icon"><Icon size={20}/></span><div><h3>{name||title(key)}</h3>{name&&<small>{title(key)}</small>}</div></header>
            <dl><div><dt>{t('Economisit','Saved')}</dt><dd>{money(bucket.savedBani)}</dd></div><div><dt>{t('Țintă','Target')}</dt><dd>{bucket.targetBani>0?money(bucket.targetBani):'—'}</dd></div></dl>
            {progress.ratio===null?<p>{t('Adaugă o țintă pentru a urmări progresul.','Set a target to track progress.')}</p>:<>
              <progress max={1} value={progress.ratio} aria-label={name||title(key)}/>
              <div className="ac-savings-progress"><b>{percent.format(progress.ratio)}</b><span>{money(progress.remaining)} {t('rămași','remaining')}</span></div>
            </>}
            <footer>
              {configured&&<button type="button" disabled={preview} onClick={()=>open(key,'balance')}><Plus size={16}/> {t('Actualizează soldul','Update balance')}</button>}
              <button type="button" disabled={preview} onClick={()=>open(key,'details')}><Pencil size={15}/> {configured?t('Editează','Edit'):t('Configurează','Set up')}<span className="sr-only"> {title(key)}</span></button>
            </footer>
          </article>;
        })}
      </div>}
    {phase==='saved'&&<small role="status">{t('Salvat.','Saved.')}</small>}
    {editor&&<SignatureDialog title={editor.mode==='balance'?t('Actualizează economiile','Update savings'):title(editor.bucket)}
      compact icon={editor.bucket==='repair'?Shield:Target} busy={phase==='saving'} onClose={()=>void close()}>
      <form className="sf-form" aria-busy={phase==='saving'} onChange={()=>setDirty(true)} onSubmit={save}>
        <div className="sf-body"><SignatureGroup title={title(editor.bucket)} icon={editor.bucket==='repair'?Shield:Target}>
          {editor.bucket==='goal'&&editor.mode==='details'&&<label>{t('Numele obiectivului','Goal name')}<input name="title" defaultValue={values.goal.title} maxLength={80}/></label>}
          <label>{t('Economisit','Saved')} ({inputCurrency})<input name="saved" inputMode="decimal" type="number" step=".01" min={0} required
            max={exchange?Math.floor(100_000_000/Number(exchange.ronPerEuro))/100:1_000_000} defaultValue={inUnits(values[editor.bucket].savedBani)}/></label>
          {editor.mode==='details'&&<label>{t('Țintă','Target')} ({inputCurrency})<input name="target" inputMode="decimal" type="number" step=".01" min={0} required
            max={exchange?Math.floor(100_000_000/Number(exchange.ronPerEuro))/100:1_000_000} defaultValue={inUnits(values[editor.bucket].targetBani)}/></label>}
          {exchange&&<small>{formatDisplayMoney(locale,'RON',null)(Number(exchange.ronPerEuro)*100)} / EUR · {exchange.date}</small>}
          {phase==='error'&&<small className="sf-error" role="alert">{t('Salvarea a eșuat. Valorile introduse sunt încă aici.','Could not save. Your input is still here.')}</small>}
        </SignatureGroup></div>
        <SignatureActions onCancel={()=>void close()} busy={phase==='saving'} label={t('Salvează','Save')}/>
      </form>
    </SignatureDialog>}
  </section>;
}
