'use client';

import {useEffect,useState} from 'react';
import {BellRing} from 'lucide-react';
import {signature27Qa, signature30Enabled, signature31Enabled} from '@/lib/premium-release-flags';
import type {premiumSmartAlerts} from '@/lib/premium-smart-alerts';

type Result = Awaited<ReturnType<typeof premiumSmartAlerts>>;
type Preferences = Result['preferences'];

export function PremiumSmartAlerts({accountId,en,money}:{
  accountId:string; en:boolean; money:(bani:number)=>string;
}) {
  const [result,setResult]=useState<Result|null>(null);
  const [draft,setDraft]=useState<Preferences|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState(false);
  const [reload,setReload]=useState(0);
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
  const alerts=result?.alerts.filter(item=>!item.inDeadlineCenter)??[];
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
  return <section className="card autocare-notifications" aria-labelledby="smart-alerts-heading" data-workspace-ui>
    <h3 id="smart-alerts-heading"><BellRing size={18} aria-hidden="true"/> AutoCare Smart Alerts</h3>
    <p>{t('Alerte pentru kilometraj, anvelope, economii și bugete. Termenele documentelor și ale lucrărilor sunt afișate în Centrul de termene.','Alerts for mileage, tyres, savings and budgets. Document and service dates appear in the deadlines center.')}</p>
    {error&&<p role="alert">{t('Alertele nu au putut fi actualizate.', 'Alerts could not be updated.')} <button type="button" onClick={()=>setReload(value=>value+1)}>{t('Reîncearcă','Retry')}</button></p>}
    {result ? (
      <div className="autocare-notifications-list">
        {alerts.length ? alerts.map(item=><article key={item.id} className="ac-alert-row">
          <BellRing size={17} aria-hidden="true"/>
          <div className="autocare-notification-content"><strong>{labels[item.kind]}</strong>
            <small data-user-content>{[item.vehicle,item.subject,
              item.dueDate,
              item.remainingKm===undefined ? undefined : item.remainingKm<0
                ? t(`${Math.abs(item.remainingKm)} km depășiți`,`${Math.abs(item.remainingKm)} km overdue`)
                : t(`${item.remainingKm} km rămași`,`${item.remainingKm} km remaining`),
              item.amountBani===undefined?undefined:money(item.amountBani)].filter(Boolean).join(' · ')}</small>
          </div>
          <button type="button" disabled={busy} onClick={()=>void save({dismiss:item.id})}>{t('Elimină','Dismiss')}</button>
        </article>) : <p>{t('Nu ai alerte Premium active.','There are no active Premium alerts.')}</p>}
      </div>
    ) : !error && <p role="status">{t('Se încarcă…','Loading…')}</p>}
    {draft && <details>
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
  </section>;
}
