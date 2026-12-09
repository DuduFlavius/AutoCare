'use client';

import {useEffect,useState} from 'react';
import {BellRing,CheckCircle2,Clock3,ShieldAlert} from 'lucide-react';
import {ActionMenu} from '../action-menu';
import styles from './premium-experiences.module.css';
import {signature27Qa, signature30Enabled, signature31Enabled} from '@/lib/premium-release-flags';
import type {premiumSmartAlerts} from '@/lib/premium-smart-alerts';

type Result = Awaited<ReturnType<typeof premiumSmartAlerts>>;
type Preferences = Result['preferences'];

export function PremiumSmartAlerts({accountId,en,money,overview=false}:{
  accountId:string; en:boolean; overview?:boolean; money:(bani:number)=>string;
}) {
  const [result,setResult]=useState<Result|null>(null);
  const [draft,setDraft]=useState<Preferences|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const [reload,setReload]=useState(0);
  const [filter,setFilter]=useState<'all'|'priority'|'deadlines'|'info'>('all');
  const t=(ro:string,english:string)=>en?english:ro;
  useEffect(()=>{
    const request=new AbortController();
    fetch('/api/v1/notifications/premium',{signal:request.signal,cache:'no-store',headers:{'X-AutoCare-Account':accountId}})
      .then(async response=>{
        if(!response.ok) throw Error();
        return await response.json() as Result;
      })
      .then(next=>{if(!request.signal.aborted){setResult(next);setDraft(next.preferences);setError(false);}})
      .catch(()=>{if(!request.signal.aborted)setError(true);});
    return ()=>request.abort();
  },[accountId,reload]);
  async function save(change:{preferences:Preferences}|{dismiss:string}) {
    if(busy)return;
    setBusy(true);setError(false);
    try {
      const response=await fetch('/api/v1/notifications/premium',{
        method:'PATCH',headers:{'Content-Type':'application/json','X-AutoCare-Account':accountId},body:JSON.stringify(change),
      });
      if(!response.ok) throw Error();
      const next=await response.json() as Result;
      setResult(next);setDraft(next.preferences);
    } catch {setError(true);}
    finally {setBusy(false);}
  }
  const alerts=result?.alerts.filter(item=>overview||!item.inDeadlineCenter)??[];
  const group=(item:Result['alerts'][number])=>item.kind==='recall'||item.kind==='battery'||item.kind==='tread'
    ||(item.remainingKm??1)<0?'priority':item.kind==='maintenance'||item.kind==='document'?'deadlines':'info';
  const priorities={priority:0,deadlines:1,info:2};
  const visible=filter==='all'?(overview?[...alerts].sort((a,b)=>priorities[group(a)]-priorities[group(b)]):alerts):alerts.filter(item=>group(item)===filter);
  const filters=[
    {id:'all',label:t('Toate','All alerts'),icon:BellRing,total:alerts.length},
    {id:'priority',label:t('De verificat cu prioritate','Priority checks'),icon:ShieldAlert,total:alerts.filter(item=>group(item)==='priority').length},
    {id:'deadlines',label:t('Termene','Deadlines'),icon:Clock3,total:alerts.filter(item=>group(item)==='deadlines').length},
    {id:'info',label:t('Informative','Informational'),icon:CheckCircle2,total:alerts.filter(item=>group(item)==='info').length},
  ] as const;
  const labels={
    recall:t('Campanie de rechemare confirmată','Confirmed recall campaign'),
    tread:t('Profil măsurat la cel mult 3 mm','Measured tread at or below 3 mm'),
    battery:t('Tensiune neobișnuită a bateriei','Unusual battery voltage'),
    document:t('Termen document','Document deadline'),
    maintenance:t('Termen întreținere','Maintenance due'),
    spring:t('Verifică anvelopele pentru sezonul cald','Check tyres for the warm season'),
    autumn:t('Verifică anvelopele pentru sezonul rece','Check tyres for the cold season'),
    goal:t('Obiectiv de economisire atins','Savings goal reached'),
    repair:t('Fond de reparații complet','Repair fund target reached'),
    unusual:t('Cheltuială neobișnuită','Unusual expense'),
    budget:t('Bugetul lunar a fost atins','Monthly budget reached'),
  };
  return <section className={'card autocare-notifications '+styles.alerts} aria-labelledby="smart-alerts-heading" data-workspace-ui>
    {overview?<header className={styles.hero}><BellRing size={23}/><div>
      <h3 id="smart-alerts-heading">{t('Alerte active','Active alerts')}</h3>
      <p>{t('Verificări, termene și informări pentru garajul tău.','Checks, deadlines and updates for your garage.')}</p>
    </div></header>:<h3 id="smart-alerts-heading"><BellRing size={18} aria-hidden="true"/> AutoCare Smart Alerts</h3>}
    {overview&&result&&<div className={styles.alertFilters} role="group" aria-label={t('Filtrează alertele','Filter alerts')}>
      {filters.map(({id,label,icon:Icon,total})=><button type="button" key={id} aria-pressed={filter===id} onClick={()=>setFilter(id)}><Icon size={16}/><span>{label}</span><strong>{total}</strong></button>)}
    </div>}
    <div className={overview?"ac-v34-alert-workbench":undefined}>
    <div className="ac-v34-alert-inbox">
    {error&&<p role="alert">{t('Alertele nu au putut fi actualizate.', 'Alerts could not be updated.')} <button type="button" onClick={()=>setReload(value=>value+1)}>{t('Reîncearcă','Retry')}</button></p>}
    {result ? (
      <div className="autocare-notifications-list">
        {visible.length ? visible.map(item=><article key={item.id} className="ac-alert-row" data-priority={group(item)}>
          {group(item)==='priority'?<ShieldAlert size={18} aria-hidden="true"/>:group(item)==='deadlines'?<Clock3 size={18} aria-hidden="true"/>:<BellRing size={17} aria-hidden="true"/>}
          <div className="autocare-notification-content"><strong>{labels[item.kind]}</strong>
            <small data-user-content>{[item.vehicle,item.subject,
              item.dueDate,
              item.remainingKm===undefined ? undefined : item.remainingKm<0
                ? t(`${Math.abs(item.remainingKm)} km depășiți`,`${Math.abs(item.remainingKm)} km overdue`)
                : t(`${item.remainingKm} km rămași`,`${item.remainingKm} km remaining`),
              item.amountBani===undefined?undefined:money(item.amountBani)].filter(Boolean).join(' · ')}</small>
          </div>
          <ActionMenu label={t('Opțiuni alertă','Alert options')} disabled={busy}>
            <button type="button" onClick={()=>void save({dismiss:item.id})}>{t('Elimină','Dismiss')}</button>
          </ActionMenu>
        </article>) : <p>{alerts.length?t('Nicio alertă în această categorie.','No alerts in this category.'):t('Nu ai alerte Premium active.','There are no active Premium alerts.')}</p>}
      </div>
    ) : !error && <p role="status">{t('Se încarcă…','Loading…')}</p>}
    </div>
    {draft && <details className={overview?"ac-v34-alert-settings":undefined}>
      <summary>{t('Preferințe Smart Alerts','Smart Alerts preferences')}</summary>
      <form className="stack" onSubmit={event=>{event.preventDefault();void save({preferences:draft});}}>
        {([
          ['documents',t('Termene documente','Document deadlines')],
          ['maintenance',t('Termene întreținere','Maintenance deadlines')],
          ['seasonal',t('Anvelope sezoniere','Seasonal tyres')],
          ['goals',t('Obiective și fond de reparații','Savings goals and repair fund')],
          ['unusual',t('Cheltuieli neobișnuite','Unusual expenses')],
          ['budgets',t('Buget lunar atins','Monthly budget reached')],
          ...(signature27Qa() || signature31Enabled('recall') ? [
            ['recall',t('Campanii de rechemare confirmate','Confirmed recalls')],
          ] as const : []),
          ...(signature27Qa() || signature31Enabled('battery') ? [
            ['battery',t('Tensiune neobișnuită a bateriei','Unusual battery voltage')],
          ] as const : []),
          ...(signature27Qa() || signature30Enabled('tyre') ? [
            ['tread',t('Profil măsurat la cel mult 3 mm','Measured tread at or below 3 mm')],
          ] as const : []),
        ] as const).map(([key,label])=><label key={key} className="check"><input type="checkbox" checked={draft[key]??true} onChange={event=>setDraft({...draft,[key]:event.target.checked})}/>{label}</label>)}
        {draft.seasonal&&<>
          <label>{t('Luna pentru sezonul cald (1–12)','Warm season month (1–12)')}<input type="number" min="1" max="12" required value={draft.springMonth || ''} onChange={event=>setDraft({...draft,springMonth:Number(event.target.value)})}/></label>
          <label>{t('Luna pentru sezonul rece (1–12)','Cold season month (1–12)')}<input type="number" min="1" max="12" required value={draft.autumnMonth || ''} onChange={event=>setDraft({...draft,autumnMonth:Number(event.target.value)})}/></label>
          {draft.springMonth===draft.autumnMonth&&<p>{t('Alege luni diferite pentru cele două sezoane.','Choose a different month for each season.')}</p>}
        </>}
        <button type="submit" disabled={busy||draft.springMonth===draft.autumnMonth}>{t('Salvează preferințele','Save preferences')}</button>
      </form>
    </details>}
    </div>
  </section>;
}
