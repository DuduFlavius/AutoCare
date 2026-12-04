'use client';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useApplicationLanguage } from '../application-locale';
import { emptySavings, savingsProgress, type VehicleSavings } from '@/lib/finance-savings';

export default function MoneySavings({vehicleId,preview,money}:{vehicleId:string;preview:boolean;money:(bani:number)=>string}) {
  const en=useApplicationLanguage()==='en';
  const t=(ro:string,english:string)=>en?english:ro;
  const [values,setValues]=useState<VehicleSavings>(emptySavings);
  const [phase,setPhase]=useState<'loading'|'ready'|'saving'|'saved'|'unavailable'|'error'>(preview?'ready':'loading');
  const [attempt,setAttempt]=useState(0);
  const saving=useRef<AbortController|null>(null);
  const endpoint='/api/v1/finance/savings?'+new URLSearchParams({vehicleId});
  useEffect(()=>{
    if(preview)return;
    const controller=new AbortController();
    fetch(endpoint,{cache:'no-store',signal:controller.signal}).then(response=>{
      if(!response.ok)throw Error();
      return response.json();
    }).then(data=>{
      if(!controller.signal.aborted){setValues(data);setPhase('ready');}
    }).catch(()=>{if(!controller.signal.aborted)setPhase('unavailable');});
    return ()=>{controller.abort();saving.current?.abort();};
  },[endpoint,preview,attempt]);
  async function save(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(preview||saving.current)return;
    const body=new FormData(event.currentTarget);
    const read=(key:string)=>Math.round(Number(body.get(key))*100);
    const controller=new AbortController();
    saving.current=controller;
    setPhase('saving');
    try {
      const response=await fetch(endpoint,{method:'PUT',headers:{'Content-Type':'application/json'},signal:controller.signal,body:JSON.stringify({
        repair:{savedBani:read('repair-saved'),targetBani:read('repair-target')},
        goal:{title:body.get('title'),savedBani:read('goal-saved'),targetBani:read('goal-target')},
      })});
      if(!response.ok)throw Error();
      const saved=await response.json();
      if(!controller.signal.aborted){setValues(saved);setPhase('saved');}
    } catch { if(!controller.signal.aborted)setPhase('error'); }
    finally {saving.current=null;}
  }
  return <section className="ac-finance-card" aria-label={t('Fond și economii','Repair fund and savings')}>
    <h3>{t('Fond pentru reparații și economii','Repair fund and savings')}</h3>
    <p>{t('Introdu soldurile și țintele în RON. Sumele economisite sunt separate de cheltuieli.','Enter balances and targets in RON. Savings are tracked separately from expenses.')}</p>
    {phase==='loading' ? <p role="status">{t('Se încarcă…','Loading…')}</p> : phase==='unavailable' ?
      <p role="alert">{t('Soldurile nu au putut fi încărcate.','Could not load savings.')} <button type="button" onClick={()=>{setPhase('loading');setAttempt(x=>x+1);}}>{t('Reîncearcă','Retry')}</button></p> :
      <form className="stack" onSubmit={save}>
        {(['repair','goal'] as const).map(key=>{
          const bucket=values[key], progress=savingsProgress(bucket);
          const title=key==='repair'?t('Fond pentru reparații','Repair fund'):t('Obiectiv de economisire','Savings goal');
          return <fieldset key={key} className="stack" disabled={preview||phase==='saving'}>
            <legend>{title}</legend>
            {key==='goal' && <label>{t('Numele obiectivului','Goal name')}<input name="title" defaultValue={values.goal.title} maxLength={80}/></label>}
            <label>{t('Economisit','Saved')} (RON)<input name={key+'-saved'} inputMode="decimal" type="number" step=".01" min={0} max={1_000_000} defaultValue={bucket.savedBani/100} required/></label>
            <label>{t('Țintă','Target')} (RON)<input name={key+'-target'} inputMode="decimal" type="number" step=".01" min={0} max={1_000_000} defaultValue={bucket.targetBani/100} required/></label>
            {progress.ratio!==null&&<><progress value={progress.ratio} max={1} aria-label={title}/><small>{money(progress.remaining)} {t('rămași până la țintă','left to reach the target')}</small></>}
          </fieldset>;
        })}
        <button type="submit" className="primary" disabled={preview||phase==='saving'}>{phase==='saving'?t('Se salvează…','Saving…'):t('Salvează fondul și obiectivul','Save fund and goal')}</button>
        {phase==='saved'&&<small role="status">{t('Salvat.','Saved.')}</small>}
        {phase==='error'&&<small role="alert">{t('Salvarea a eșuat. Valorile introduse sunt încă aici.','Could not save. Your input is still here.')}</small>}
      </form>}
  </section>;
}
