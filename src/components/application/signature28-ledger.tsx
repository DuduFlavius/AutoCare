'use client';

import {useEffect, useRef, useState, type FormEvent, type ReactNode} from 'react';
import {Activity, BatteryCharging, CircleAlert, CircleDot, ClipboardCheck, Plus, TrendingUp} from 'lucide-react';
import {batteryAnomaly, estimateMarket, obdSystem, signatureEntry, type SignatureEntry, type StoredSignatureEntry} from '@/lib/signature28';
import {signatureRequest, ToolPanel, type SignatureData, type Translate} from './signature27-tools';
import {SignaturePlot} from './signature-plot';
import {NativeObd} from './signature28-obd-native';
import {FilterSelect} from '../filter-select';
import {SignatureActions, SignatureDialog} from '../signature-form';

export type Ledger = {
  rows: StoredSignatureEntry[];
  status: string;
  retry: () => void;
  busy: boolean;
  save: (entry: SignatureEntry) => Promise<boolean>;
  remove: (id:string) => Promise<void>;
};

export function useSignatureLedger(accountId:string, vehicleId:string) {
  const [rows,setRows] = useState<StoredSignatureEntry[]>([]);
  const [status,setStatus] = useState('');
  const [busy,setBusy] = useState(false);
  const [loading,setLoading] = useState(Boolean(vehicleId));
  const [reload,setReload] = useState(0);
  const scope = useRef(vehicleId);
  scope.current = vehicleId;
  const saving = useRef(false);
  const pendingId = useRef<{key:string; id:string} | null>(null);
  const path = 'signature28/entries';
  const refresh = (signal?:AbortSignal) => signatureRequest<StoredSignatureEntry[]>(accountId,path+'?vehicle='+encodeURIComponent(vehicleId),{signal});

  useEffect(() => {
    const controller = new AbortController();
    if(!vehicleId)return;
    void signatureRequest<StoredSignatureEntry[]>(accountId,path+'?vehicle='+encodeURIComponent(vehicleId),{signal:controller.signal})
      .then(data => {if (!controller.signal.aborted) {setRows(data);setStatus('');}})
      .catch(() => {if (!controller.signal.aborted) setStatus('load-error');})
      .finally(() => {if (!controller.signal.aborted) setLoading(false);});
    return () => controller.abort();
  },[accountId,vehicleId,reload]);

  return {rows, status, busy:busy||loading||status==='load-error',
    retry() {
      setLoading(true);
      setStatus('');
      setReload(value=>value+1);
    },
    async save(entry:SignatureEntry) {
      if (!vehicleId || loading || saving.current) return false;
      const parsed = signatureEntry.safeParse(entry);
      if (!parsed.success) {setStatus('invalid');return false;}
      const key = JSON.stringify([vehicleId,parsed.data]);
      if (pendingId.current?.key !== key) pendingId.current = {key,id:crypto.randomUUID()};
      saving.current = true;
      setBusy(true);
      try {
        await signatureRequest(accountId,path,{method:'POST',body:{vehicleId,id:pendingId.current.id,entry:parsed.data}});
        const updated = await refresh();
        if (scope.current === vehicleId) {setRows(updated);setStatus('saved');}
        pendingId.current = null;
        return true;
      } catch {
        if (scope.current === vehicleId) setStatus('unavailable');
        return false;
      } finally {saving.current = false;setBusy(false);}
    },
    async remove(id:string) {
      if (loading || saving.current) return;
      saving.current = true;
      setBusy(true);
      try {
        await signatureRequest(accountId,path+'/'+id,{method:'DELETE'});
        if (scope.current === vehicleId) {setRows(current=>current.filter(row=>row.id!==id));setStatus('saved');}
      } catch {setStatus('unavailable');}
      finally {saving.current = false;setBusy(false);}
    },
  };
}

export function EntryForm({onSave, children, ledger,t,title}:{
  onSave:(form:FormData)=>SignatureEntry;children:ReactNode;ledger:Ledger;t:Translate;title?:string;
}) {
  const [open,setOpen]=useState(false);
  const close=()=>{if (!ledger.busy) setOpen(false);};
  async function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    if (await ledger.save(onSave(new FormData(form)))) {
      form.reset();
      setOpen(false);
    }
  }
  const fields=<>{children}
    <label>{t('Data','Date')}<input type="date" name="date" required/></label>
  </>;
  const message=ledger.status==='saved' ? t('Salvat.','Saved.') :
    ledger.status==='invalid' ? t('Verifică valorile introduse.','Check the entered values.') :
    t('Cererea nu a reușit. Verifică sursa, data și conexiunea.','Request failed. Check source, date and connection.');
  const loadingError=ledger.status==='load-error'&&<div role="status">{t('Înregistrările nu s-au încărcat.','Records failed to load.')}{' '}
    <button type="button" onClick={ledger.retry}>{t('Reîncearcă','Retry')}</button></div>;
  if (!title) return <form className="ac-driver-form" onSubmit={submit}>
    {fields}<button className="button primary" disabled={ledger.busy}>{t('Salvează','Save')}</button>
    {loadingError}{ledger.status&&ledger.status!=='load-error'&&<p role="status">{message}</p>}
  </form>;
  return <>
    <div><button type="button" className="button primary" disabled={ledger.busy} onClick={()=>setOpen(true)}><Plus size={16}/> {title}</button></div>
    {loadingError}{!open&&ledger.status==='saved'&&<p role="status">{message}</p>}
    {open&&<SignatureDialog title={title} icon={Plus} compact busy={ledger.busy} onClose={close}>
      <form className="sf-form" onSubmit={submit}>
        <div className="sf-body"><div className="sf2-group"><div className="sf2-group-content">{fields}
          {ledger.status&&ledger.status!=='saved'&&<p className="sf-error" role="alert">{message}</p>}
        </div></div></div>
        <SignatureActions busy={ledger.busy} onCancel={close} label={t('Salvează','Save')}/>
      </form>
    </SignatureDialog>}
  </>;
}
export const field = (form:FormData,key:string) => String(form.get(key) ?? '');
const numeric = (form:FormData,key:string) => Number(field(form,key));
const optional = (form:FormData,key:string) => field(form,key) === '' ? null : numeric(form,key);
const trustedLink = (href:string,label:string) => <a href={href} target="_blank" rel="noopener noreferrer">{label}</a>;

function RemoveEntry({id,ledger,t}:{id:string;ledger:Ledger;t:Translate}) {
  return <button type="button" disabled={ledger.busy} onClick={()=>{
    if (window.confirm(t('Ștergi această înregistrare?','Delete this entry?'))) void ledger.remove(id);
  }}>{t('Șterge','Delete')}</button>;
}

export function MarketValue({car,ledger,t}:{car:SignatureData['vehicles'][number];ledger:Ledger;t:Translate}) {
  const [currency,setCurrency] = useState<'RON'|'EUR'>(t('RON','EUR') as 'RON'|'EUR');
  const range = estimateMarket(ledger.rows.filter(row=>row.kind==='market'),car,currency);
  const money = (value:number) => new Intl.NumberFormat(t('ro-RO','en-GB'),{style:'currency',currency,maximumFractionDigits:0}).format(value);
  return <ToolPanel id="signature28-market" title="AutoCare Market Value" icon={<TrendingUp size={20}/>}>
    <p>{t('Adaugă oferte verificabile pentru aceeași marcă, model și motorizare. Intervalul folosește cel puțin trei surse distincte în aceeași lună, cu an și kilometraj apropiate. Prețurile cerute pot diferi de cele de vânzare.',
      'Add verifiable listings for the same make, model and engine. The range uses at least three distinct sources from the same month, with similar model year and mileage. Asking prices may differ from sale prices.')}</p>
    <label>{t('Moneda comparației','Comparison currency')}<FilterSelect value={currency} onChange={event=>setCurrency(event.target.value as 'RON'|'EUR')}><option>RON</option><option>EUR</option></FilterSelect></label>
    {range.latest ? <dl>
      <dt>{t('Interval estimat','Estimated range')} · {range.latest.month}</dt>
      <dd>{money(range.latest.low)} – {money(range.latest.high)} · {range.latest.count} {t('oferte','listings')}</dd>
      <dt>{t('Mediana ofertelor','Median asking price')}</dt><dd>{money(range.latest.median)}</dd>
      {range.changePercent !== null && <><dt>{t('Variația medianei între luni','Median change across months')}</dt><dd>{range.changePercent.toFixed(1)}%</dd></>}
    </dl> : <p>{t('Nu există încă suficiente oferte comparabile pentru o estimare.','There are not enough comparable listings for an estimate yet.')}</p>}
    {range.history.length > 1 && <SignaturePlot points={range.history.slice().reverse().map(row=>({key:row.month,label:row.month,value:row.median}))}
      title={t('Evoluția ofertei mediane','Median asking prices over time')} format={money} empty="" selectLabel={t('Alege punctul','Select data point')} compact/>}
    <EntryForm ledger={ledger} t={t} title={t('Adaugă o ofertă','Add a listing')} onSave={form=>({kind:'market',date:field(form,'date'),price:numeric(form,'price'),
      currency,year:numeric(form,'year'),mileage:numeric(form,'mileage'),url:field(form,'url')})}>
      <label className="check"><input type="checkbox" required/>{t('Am comparat marca, modelul și motorizarea cu vehiculul selectat.','I checked the make, model and engine against the selected vehicle.')}</label>
      <label>{t('Prețul cerut','Asking price')} ({currency})<input name="price" type="number" step=".01" min=".01" required/></label>
      <label>{t('Anul din ofertă','Listing model year')}<input name="year" type="number" min="1900" max="2100" required/></label>
      <label>{t('Kilometrajul din ofertă','Listing mileage')}<input name="mileage" type="number" min="0" required/></label>
      <label>{t('Sursa ofertei (HTTPS)','Listing source (HTTPS)')}<input name="url" type="url" required/></label>
    </EntryForm>
    <ul className="ac-driver-list">{ledger.rows.filter(row=>row.kind==='market').map(row=><li key={row.id}>
      <span>{row.date} · {row.year} · {row.mileage.toLocaleString(t('ro-RO','en-GB'))} km · {row.price} {row.currency} · {trustedLink(row.url,t('Ofertă','Listing'))}</span>
      <RemoveEntry id={row.id} ledger={ledger} t={t}/>
    </li>)}</ul>
  </ToolPanel>;
}

export function RecallMonitor({accountId,vehicleId,ledger,t}:{accountId:string;vehicleId:string;ledger:Ledger;t:Translate}) {
  const [result,setResult] = useState<{id:string;component:string;summary:string;url:string}[] | null>(null);
  const [status,setStatus] = useState('');
  async function check() {
    setStatus('wait');
    setResult(null);
    try {
      setResult(await signatureRequest(accountId,'signature28/us-recalls/'+vehicleId));
      setStatus('');
    } catch {setStatus('unavailable');}
  }
  const recalls = ledger.rows.filter(row=>row.kind==='recall');
  const current = recalls.filter((row,index)=>recalls.findIndex(item=>item.campaign.toUpperCase()===row.campaign.toUpperCase())===index);
  return <ToolPanel id="signature28-recall" title="AutoCare Recall Monitor" icon={<CircleAlert size={20}/>}>
    <p>{t('Pentru un vehicul din România, confirmă eligibilitatea VIN la rețeaua producătorului. Căutarea NHTSA verifică doar marca, modelul și anul pentru piața SUA.',
      'For a Romanian vehicle, confirm VIN eligibility with the manufacturer’s dealer network. The NHTSA lookup only checks make, model and model year for the US market.')}</p>
    {trustedLink('https://www.rarom.ro/?page_id=300784',t('Campanii de rechemare RAR','Romanian Automotive Register recalls'))}
    <button type="button" disabled={status==='wait'} onClick={check}>{t('Caută în baza SUA (NHTSA)','Search the US database (NHTSA)')}</button>
    {status==='unavailable' && <p role="status">{t('Sursa NHTSA este momentan indisponibilă.','The NHTSA source is temporarily unavailable.')}</p>}
    {result && (result.length ? <ul className="ac-driver-list">{result.map(row=><li key={row.id}>
      <details><summary>{row.id} · {row.component}</summary><p lang="en">{row.summary}</p>{trustedLink(row.url,t('Campanie NHTSA','NHTSA campaign'))}</details>
    </li>)}</ul> : <p>{t('Sursa SUA nu a returnat campanii pentru această combinație.','The US source returned no campaigns for this combination.')}</p>)}
    {current.some(row=>row.resolution!=='completed') && <p role="status">{t('Ai campanii confirmate în așteptare.','You have confirmed campaigns awaiting completion.')}</p>}
    <EntryForm ledger={ledger} t={t} title={t('Înregistrează o campanie confirmată','Record a confirmed campaign')} onSave={form=>({kind:'recall',date:field(form,'date'),campaign:field(form,'campaign'),
      url:field(form,'url'),resolution:field(form,'resolution') as 'confirmed'|'booked'|'completed'})}>
      <label>{t('ID campanie confirmată pentru mașină','Confirmed vehicle campaign ID')}<input name="campaign" minLength={3} maxLength={100} required/></label>
      <label>{t('Referință oficială RAR / NHTSA / CE','Official RAR / NHTSA / EC reference')}<input name="url" type="url" required/></label>
      <label>{t('Stare','Status')}<FilterSelect name="resolution">
        <option value="confirmed">{t('Confirmată','Confirmed')}</option><option value="booked">{t('Programată','Booked')}</option>
        <option value="completed">{t('Rezolvată','Completed')}</option>
      </FilterSelect></label>
    </EntryForm>
    <ul className="ac-driver-list">{recalls.map(row=><li key={row.id}>
      <span>{row.date} · {trustedLink(row.url,row.campaign)} · {{confirmed:t('Confirmată','Confirmed'),booked:t('Programată','Booked'),completed:t('Rezolvată','Completed')}[row.resolution]}</span>
      <RemoveEntry id={row.id} ledger={ledger} t={t}/>
    </li>)}</ul>
  </ToolPanel>;
}

export function BatteryReadings({ledger,t}:{ledger:Ledger;t:Translate}) {
  const readings = ledger.rows.filter(row=>row.kind==='battery');
  const rest = readings.filter(row=>row.context==='resting');
  const latest = rest[0];
  const obd = ledger.rows.filter(row=>row.kind==='obd').filter(row=>row.voltage!==null);
  const source = {'adapter-live':t('Adaptor conectat','Connected adapter'),'adapter-export':t('Export adaptor','Adapter export'),
    'workshop-report':t('Raport service','Workshop report')};
  return <ToolPanel id="signature28-battery-readings" title="Battery Monitor" icon={<BatteryCharging size={20}/>}>
    <p>{t('Tensiunea măsurată. Starea de sănătate a bateriei necesită un test separat.','Measured voltage. Battery health requires a separate test.')}</p>
    {latest && batteryAnomaly(latest.voltage,rest.slice(1,11).map(row=>row.voltage)) &&
      <p role="status">{t('Ultima citire în repaus diferă cu cel puțin 0,5 V de istoricul tău.','The latest resting reading differs by at least 0.5 V from your history.')}</p>}
    {!!rest.length && <SignaturePlot points={rest.slice(0,30).reverse().map(row=>({key:row.id,label:row.date,value:row.voltage}))}
      title={t('Tensiune în repaus','Resting voltage')} format={value=>value.toFixed(2)+' V'} empty="" selectLabel={t('Alege punctul','Select data point')} compact/>}
    <EntryForm ledger={ledger} t={t} title={t('Adaugă o măsurătoare','Add a reading')} onSave={form=>({kind:'battery',date:field(form,'date'),
      voltage:numeric(form,'voltage'),context:field(form,'context') as 'resting'|'running'|'unknown'})}>
      <label>{t('Tensiune măsurată (V)','Measured voltage (V)')}<input name="voltage" type="number" min="1" max="35" step=".01" required/></label>
      <label>{t('Condiții de măsurare','Measurement conditions')}<FilterSelect name="context">
        <option value="resting">{t('În repaus','Resting')}</option><option value="running">{t('Motor pornit','Engine running')}</option>
        <option value="unknown">{t('Necunoscute','Unknown')}</option>
      </FilterSelect></label>
    </EntryForm>
    <ul className="ac-driver-list">{readings.map(row=><li key={row.id}>
      <span>{row.date} · {row.voltage} V · {t('Manual','Manual')} · {{resting:t('În repaus','Resting'),running:t('Motor pornit','Engine running'),unknown:t('Necunoscute','Unknown')}[row.context]}</span>
      <RemoveEntry id={row.id} ledger={ledger} t={t}/>
    </li>)}{obd.map(row=><li key={row.id}>{row.date} · {row.voltage} V · {source[row.source]} · {t('Condiții necunoscute','Conditions unknown')}</li>)}</ul>
  </ToolPanel>;
}

export function ObdConnect({ledger,t,ask}:{ledger:Ledger;t:Translate;ask:()=>void}) {
  const systems = {powertrain:t('Motor și transmisie','Powertrain'),chassis:t('Șasiu','Chassis'),
    body:t('Caroserie','Body'),network:t('Rețea','Network')};
  const source = {'adapter-live':t('Adaptor conectat','Connected adapter'),'adapter-export':t('Export adaptor','Adapter export'),
    'workshop-report':t('Raport service','Workshop report')};
  return <ToolPanel id="signature28-obd" title="AutoCare OBD Connect" icon={<Activity size={20}/>}>
    <p>{t('Importă coduri și citiri dintr-un raport de service sau un export al adaptorului. Pe Android QA poți încerca o citire la cerere cu un adaptor compatibil.',
      'Import codes and readings from a workshop report or adapter export. On Android QA, try an on-demand read with a compatible adapter.')}</p>
    <details><summary>{t('Citește dintr-un adaptor','Read from an adapter')}</summary><NativeObd ledger={ledger} t={t}/></details>
    <EntryForm ledger={ledger} t={t} title={t('Importă un raport','Import a report')} onSave={form=>({kind:'obd',date:field(form,'date'),
      codes:[...new Set(field(form,'codes').toUpperCase().split(/[\s,;]+/).filter(Boolean))],
      voltage:optional(form,'voltage'),rpm:optional(form,'rpm'),coolant:optional(form,'coolant'),
      source:field(form,'source') as 'adapter-export'|'workshop-report'})}>
      <label>{t('Coduri DTC separate prin spații','Space-separated DTC codes')}<input name="codes" maxLength={240}/></label>
      <label>{t('Tensiune (V)','Voltage (V)')}<input name="voltage" type="number" min="1" max="35" step=".01"/></label>
      <label>{t('Turație (rpm)','Engine speed (rpm)')}<input name="rpm" type="number" min="0" max="16000"/></label>
      <label>{t('Lichid răcire (°C)','Coolant (°C)')}<input name="coolant" type="number" min="-40" max="215"/></label>
      <label>{t('Origine','Source')}<FilterSelect name="source"><option value="adapter-export">{t('Export adaptor','Adapter export')}</option><option value="workshop-report">{t('Raport service','Workshop report')}</option></FilterSelect></label>
    </EntryForm>
    <ul className="ac-driver-list">{ledger.rows.filter(row=>row.kind==='obd').map(row=><li key={row.id}>
      <span>{row.date} · {source[row.source]} · {row.codes.map(code=>code+' ('+systems[obdSystem(code)]+')').join(', ')}
        {row.voltage!==null && ' · '+row.voltage+' V'}{row.rpm!==null && ' · '+row.rpm+' rpm'}{row.coolant!==null && ' · '+row.coolant+' °C'}</span>
      <RemoveEntry id={row.id} ledger={ledger} t={t}/>
    </li>)}</ul>
    <button type="button" onClick={ask}>{t('Consultă AutoCare AI pentru codurile înregistrate','Ask AutoCare AI about recorded codes')}</button>
  </ToolPanel>;
}

export function TyreMeasurements({ledger,t,history}:{ledger:Ledger;t:Translate;history:ReactNode}) {
  const positions = {'front-left':t('Față stânga','Front left'),'front-right':t('Față dreapta','Front right'),
    'rear-left':t('Spate stânga','Rear left'),'rear-right':t('Spate dreapta','Rear right')};
  const rows = ledger.rows.filter(row=>row.kind==='tyre');
  return <ToolPanel id="signature28-tyres" title="Tire Manager" icon={<CircleDot size={20}/>}>
    {history}
    <h4><ClipboardCheck size={16}/> {t('Uzură măsurată','Measured tread wear')}</h4>
    <EntryForm ledger={ledger} t={t} onSave={form=>({kind:'tyre',date:field(form,'date'),depth:numeric(form,'depth'),
      position:field(form,'position') as keyof typeof positions,mileage:numeric(form,'mileage')})}>
      <label>{t('Poziție','Position')}<FilterSelect name="position">{Object.entries(positions).map(([id,label])=><option key={id} value={id}>{label}</option>)}</FilterSelect></label>
      <label>{t('Adâncime profil (mm)','Tread depth (mm)')}<input name="depth" type="number" min="0" max="30" step=".1" required/></label>
      <label>{t('Kilometraj','Odometer')}<input name="mileage" type="number" min="0" max="3000000" required/></label>
    </EntryForm>
    <ul className="ac-driver-list">{rows.map(row=><li key={row.id}>
      <span>{row.date} · {positions[row.position]} · {row.depth} mm · {row.mileage} km</span>
      <RemoveEntry id={row.id} ledger={ledger} t={t}/>
    </li>)}</ul>
  </ToolPanel>;
}
