'use client';

import {useEffect, useRef, useState, type FormEvent, type ReactNode} from 'react';
import {Activity, BatteryCharging, CircleAlert, CircleDot, ClipboardCheck, CalendarDays, CarFront, Download, History, Plus, TrendingUp} from 'lucide-react';
import {batteryAnomaly, estimateMarket, obdSystem, signatureEntry, type SignatureEntry, type StoredSignatureEntry} from '@/lib/signature28';
import {signatureRequest, ToolPanel, type SignatureData, type Translate} from './signature27-tools';
import {SignaturePlot} from './signature-plot';
import {NativeObd} from './signature28-obd-native';
import {FilterSelect} from '../filter-select';
import {ActionMenu} from '../action-menu';
import {documentDownloadError,downloadDocument} from '@/lib/document-download-client';
import './signature33.css';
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
  const [loadedFor,setLoadedFor] = useState('');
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
    setLoading(true);
    setStatus('');
    void signatureRequest<StoredSignatureEntry[]>(accountId,path+'?vehicle='+encodeURIComponent(vehicleId),{signal:controller.signal})
      .then(data => {if (!controller.signal.aborted) {setRows(data);setLoadedFor(vehicleId);setStatus('');}})
      .catch(() => {if (!controller.signal.aborted) setStatus('load-error');})
      .finally(() => {if (!controller.signal.aborted) setLoading(false);});
    return () => controller.abort();
  },[accountId,vehicleId,reload]);

  const ready=!!vehicleId&&loadedFor===vehicleId;
  return {rows:ready?rows:[], status, busy:busy||loading||!ready||status==='load-error',
    retry() {
      setLoading(true);
      setStatus('');
      setReload(value=>value+1);
    },
    async save(entry:SignatureEntry) {
      if (!ready || loading || saving.current) return false;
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
      if (!ready || loading || saving.current) return;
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
  return <ActionMenu label={t('Acțiuni pentru înregistrare','Entry actions')} disabled={ledger.busy}>
    <button type="button" onClick={()=>{
      if(window.confirm(t('Ștergi această înregistrare?','Delete this entry?')))void ledger.remove(id);
    }}>{t('Șterge înregistrarea','Delete entry')}</button>
  </ActionMenu>;
}

function SignatureReportButton({kind,vehicle,t,params}:{
  kind:'market'|'obd'|'battery';vehicle:string;t:Translate;params?:Record<string,string>;
}) {
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  async function save(){
    setBusy(true);setError('');
    const query=new URLSearchParams({vehicle,language:t('ro','en'),...params});
    try{
      await downloadDocument('/api/v1/signature28/report/'+kind+'?'+query,'autocare-'+kind+'.pdf','application/pdf');
    }catch(error){setError(documentDownloadError(error,t('ro','en')==='en'));}
    finally{setBusy(false);}
  }
  return <><button type="button" disabled={busy} onClick={()=>void save()}><Download size={16}/> {t('Export PDF','Export PDF')}</button>
    {error&&<small role="alert">{error}</small>}</>;
}

export function MarketValue({car,ledger,t}:{car:SignatureData['vehicles'][number];ledger:Ledger;t:Translate}) {
  const [currency,setCurrency]=useState<'RON'|'EUR'>(t('RON','EUR') as 'RON'|'EUR');
  const [yearWindow,setYear]=useState<0|1>(1);
  const [mileageWindow,setMileage]=useState<15000|30000|undefined>();
  const [engineOnly,setEngineOnly]=useState(false);
  const options={yearWindow,mileageWindow,engineOnly};
  const listings=ledger.rows.filter(row=>row.kind==='market');
  const range=estimateMarket(listings,car,currency,options);
  const locale=t('ro-RO','en-GB');
  const month=(value:string)=>new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'})
    .format(new Date(value+'-01T12:00:00Z'));
  const money=(value:number)=>new Intl.NumberFormat(locale,{style:'currency',currency,maximumFractionDigits:0}).format(value);
  const current=range.latest;
  const histogram=current&&current.count>=8&&current.high>current.low?Array.from({length:5},(_,i)=>{
    const step=(current.high-current.low)/5;
    const low=current.low+i*step,high=i===4?current.high:low+step;
    const count=current.prices.filter(price=>price>=low&&(i===4?price<=high:price<high)).length;
    return {low,high,count};
  }):[];
  return <ToolPanel id="signature28-market" title="AutoCare Market Value" icon={<TrendingUp size={20}/>}>
    <div className="ac-finder">
      <div className="ac-v34-market-grid">
      <section className="ac-value-hero">
        <header><span><CarFront size={26}/></span><div><h4>{car.brand} {car.model}</h4>
          <small>{[car.year,car.engine??car.fuel,car.odometer.toLocaleString(locale)+' km'].filter(Boolean).join(' · ')}</small></div></header>
        <div className="ac-value-estimate">
          <small><TrendingUp size={17}/> {t('Valoare estimată','Estimated value')}</small>
          <strong>{range.latest?money(range.latest.median):'—'}</strong>
          <p>{range.latest?t('Estimare din prețurile cerute','Estimated from asking prices'):
            t('Pentru o evaluare sunt necesare trei oferte comparabile din aceeași lună.','A valuation needs three comparable listings from the same month.')}</p>
          {range.latest&&<><meter min={range.latest.low} max={Math.max(range.latest.low+1,range.latest.high)}
            value={range.latest.median} aria-label={t('Mediana în intervalul ofertelor','Median within the listing range')}/>
            <div className="ac-value-range"><div><strong>{money(range.latest.low)}</strong><small>{t('Limită inferioară','Lower bound')}</small></div>
              <div><strong>{money(range.latest.high)}</strong><small>{t('Limită superioară','Upper bound')}</small></div></div></>}
        </div>
      </section>
      {range.latest&&<div className="ac-v34-market-evidence"><div className="ac-valuation-metrics">
        <div><CarFront size={18}/><strong>{range.latest.count}</strong><small>{t('Oferte comparabile','Comparable listings')}</small></div>
        <div><CalendarDays size={18}/><strong>{month(range.latest.month)}</strong><small>{t('Perioada ofertelor','Listing period')}</small></div>
        <div><TrendingUp size={18}/><strong>{range.changePercent===null?'—':new Intl.NumberFormat(locale,{style:'percent',signDisplay:'exceptZero',maximumFractionDigits:1}).format(range.changePercent/100)}</strong><small>{t('Evoluție între luni','Change between months')}</small></div>
      </div>
      <section className="ac-value-chart" aria-label={t('Distribuția prețurilor pe piață','Market price distribution')}>
        <h4>{t('Distribuția prețurilor pe piață','Market price distribution')}</h4>
        {histogram.length?<SignaturePlot mode="bar" accent="cost" compact
          points={histogram.map(({low,high,count})=>({key:String(low),label:money(low),value:count,detail:money(low)+' – '+money(high)}))}
          title={t('Distribuția ofertelor','Listing distribution')} selectLabel={t('Alege intervalul','Choose a price range')}
          format={value=>new Intl.NumberFormat(locale,{maximumFractionDigits:1}).format(value)} empty=""/>:<p>{t('Sunt necesare minimum opt prețuri comparabile pentru a afișa distribuția.','At least eight comparable prices are needed to show the distribution.')}</p>}
      </section></div>}
      </div>
      <div className="ac-finder-inline">
        <button type="button" disabled={ledger.busy} onClick={ledger.retry}>{t('Actualizează evaluarea','Refresh valuation')}</button>
        {range.latest&&<SignatureReportButton kind="market" vehicle={car.id} t={t} params={{currency,yearWindow:String(yearWindow),
          ...(mileageWindow?{mileageWindow:String(mileageWindow)}:{}),...(engineOnly?{engineOnly:'1'}:{})}}/>}
      </div>
      <div className="ac-module-sections">
        <details><summary>{t('Filtre comparabile','Comparable filters')}</summary><div className="ac-finder-inline">
          <label>{t('Monedă','Currency')}<FilterSelect value={currency} onChange={event=>setCurrency(event.target.value as typeof currency)}><option>RON</option><option>EUR</option></FilterSelect></label>
          <label>{t('Anul modelului','Model year')}<FilterSelect value={String(yearWindow)} onChange={event=>setYear(event.target.value==='0'?0:1)}>
            <option value="1">{t('An apropiat (±1)','Similar year (±1)')}</option><option value="0">{t('Același an','Same year')}</option>
          </FilterSelect></label>
          <label>{t('Kilometraj','Mileage')}<FilterSelect value={String(mileageWindow??'')} onChange={event=>setMileage(event.target.value==='15000'?15000:event.target.value==='30000'?30000:undefined)}>
            <option value="">{t('Apropiat de vehicul','Similar to vehicle')}</option><option value="15000">±15.000 km</option><option value="30000">±30.000 km</option>
          </FilterSelect></label>
          {car.engine&&<label className="check"><input type="checkbox" checked={engineOnly} onChange={event=>setEngineOnly(event.target.checked)}/>{t('Aceeași motorizare înregistrată','Same recorded engine')}</label>}
        </div></details>
        {range.history.length>1&&<details><summary>{t('Istoricul evaluărilor','Valuation history')}</summary>
          <SignaturePlot points={range.history.slice().reverse().map(row=>({key:row.month,label:month(row.month),value:row.median}))}
            title={t('Evoluția ofertei mediane','Median asking prices over time')} format={money} empty="" selectLabel={t('Alege punctul','Select data point')} compact/>
        </details>}
        <details><summary>{t('Sursele ofertelor','Listing sources')} · {listings.length}</summary>
          <p>{t('Importul automat al anunțurilor nu este disponibil fără o sursă autorizată. Poți adăuga linkuri comparabile.','Automatic listing import requires an authorised source. You can add comparable links.')}</p>
          <ul className="ac-driver-list">{(range.candidates.length?range.candidates:listings).slice(0,30).map(row=><li key={row.id}>
            <span>{row.date} · {row.year} · {row.mileage.toLocaleString(locale)} km · {row.price} {row.currency} · {trustedLink(row.url,t('Ofertă','Listing'))}</span>
            <RemoveEntry id={row.id} ledger={ledger} t={t}/>
          </li>)}</ul>
        </details>
      </div>
      <EntryForm ledger={ledger} t={t} title={t('Adaugă o ofertă manual','Add a listing manually')}
        onSave={form=>({kind:'market',date:field(form,'date'),price:numeric(form,'price'),currency,
          year:numeric(form,'year'),mileage:numeric(form,'mileage'),url:field(form,'url'),
          ...(field(form,'engine').trim()?{engine:field(form,'engine').trim()}:{})})}>
        <label>{t('Prețul cerut','Asking price')} ({currency})<input name="price" type="number" step=".01" min=".01" required/></label>
        <label>{t('Anul din ofertă','Listing model year')}<input name="year" type="number" min="1900" max="2100" required/></label>
        <label>{t('Kilometrajul din ofertă','Listing mileage')}<input name="mileage" type="number" min="0" required/></label>
        <label>{t('Motorizare','Engine')}<input name="engine" maxLength={100} defaultValue={car.engine??''}/></label>
        <label>{t('Linkul ofertei','Listing link')}<input name="url" type="url" required/></label>
        <label className="check"><input type="checkbox" required/>{t('Am comparat marca, modelul și motorizarea.','I checked the make, model and engine.')}</label>
      </EntryForm>
    </div>
  </ToolPanel>;
}

export function RecallMonitor({accountId,car,ledger,t}:{accountId:string;car:SignatureData['vehicles'][number];ledger:Ledger;t:Translate}) {
  const vehicleId=car.id;
  const [checkedAt,setCheckedAt]=useState<Date>();
  const [result,setResult] = useState<{id:string;component:string;summary:string;url:string}[] | null>(null);
  const [status,setStatus] = useState('');
  async function check() {
    setStatus('wait');
    setResult(null);
    try {
      setResult(await signatureRequest(accountId,'signature28/us-recalls/'+vehicleId));
      setCheckedAt(new Date());
      setStatus('');
    } catch {setStatus('unavailable');}
  }
  const recalls = ledger.rows.filter(row=>row.kind==='recall');
  const current = recalls.filter((row,index)=>recalls.findIndex(item=>item.campaign.toUpperCase()===row.campaign.toUpperCase())===index);
  return <ToolPanel id="signature28-recall" title="AutoCare Recall Monitor" icon={<CircleAlert size={20}/>}>
    <div className="ac-finder"><div className="ac-v34-recall-grid"><section className="ac-diagnostic-hero">
      <small>{t('Siguranța vehiculului','Vehicle safety')}</small>
      <strong>{car.brand} {car.model}</strong>
      <small>{car.year} · {t('Campanii de rechemare','Recall campaigns')}</small>
      <p>{current.filter(row=>row.resolution!=='completed').length} · {t('Campanii confirmate în așteptare','Confirmed campaigns pending')}</p>
    </section>
    <section className="ac-v34-recall-sources"><h4>{t('Verifică sursele oficiale','Check official sources')}</h4>
    <p>{t('Pentru un vehicul din România, confirmă eligibilitatea VIN la rețeaua producătorului. Căutarea NHTSA verifică doar marca, modelul și anul pentru piața SUA.',
      'For a Romanian vehicle, confirm VIN eligibility with the manufacturer’s dealer network. The NHTSA lookup only checks make, model and model year for the US market.')}</p>
    <div className="ac-finder-inline">{trustedLink('https://www.rarom.ro/?page_id=300784',t('Campanii de rechemare RAR','Romanian Automotive Register recalls'))}
    <button type="button" disabled={status==='wait'} onClick={check}>{t('Caută în baza SUA (NHTSA)','Search the US database (NHTSA)')}</button></div>
    {checkedAt&&<small>{t('Ultima verificare SUA','Last US check')} · {checkedAt.toLocaleString(t('ro-RO','en-GB'))}</small>}
    {status==='unavailable' && <p role="status">{t('Sursa NHTSA este momentan indisponibilă.','The NHTSA source is temporarily unavailable.')}</p>}
    {result && (result.length ? <ul className="ac-driver-list">{result.map(row=><li key={row.id}>
      <details><summary>{row.id} · {row.component}</summary><p lang="en">{row.summary}</p>{trustedLink(row.url,t('Campanie NHTSA','NHTSA campaign'))}</details>
    </li>)}</ul> : <p>{t('Sursa SUA nu a returnat campanii pentru această combinație.','The US source returned no campaigns for this combination.')}</p>)}
    </section></div>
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
    <div className="ac-module-sections"><details><summary>{t('Istoricul campaniilor','Campaign history')} · {recalls.length}</summary>
    <ul className="ac-driver-list">{recalls.slice(0,30).map(row=><li key={row.id}>
      <span>{row.date} · {trustedLink(row.url,row.campaign)} · {{confirmed:t('Confirmată','Confirmed'),booked:t('Programată','Booked'),completed:t('Rezolvată','Completed')}[row.resolution]}</span>
      <RemoveEntry id={row.id} ledger={ledger} t={t}/>
    </li>)}</ul></details></div></div>
  </ToolPanel>;
}

export function BatteryReadings({ledger,t,vehicle}:{ledger:Ledger;t:Translate;vehicle:string}) {
  const readings = ledger.rows.filter(row=>row.kind==='battery');
  const rest = readings.filter(row=>row.context==='resting');
  const latest = rest[0];
  const obd = ledger.rows.filter(row=>row.kind==='obd').filter(row=>row.voltage!==null);
  const source = {'adapter-live':t('Adaptor conectat','Connected adapter'),'adapter-export':t('Export adaptor','Adapter export'),
    'workshop-report':t('Raport service','Workshop report')};
  return <ToolPanel id="signature28-battery-readings" title="Battery Monitor" icon={<BatteryCharging size={20}/>}>
    <div className="ac-finder"><div className="ac-v34-battery-grid"><section className="ac-diagnostic-hero">
      <small>{t('Ultima măsurătoare manuală în repaus','Latest manual resting reading')}</small>
      <div className="rg-battery-reading">
        <svg className="rg-battery-symbol" viewBox="0 0 42 27" aria-hidden="true">
          <rect x="2" y="4" width="34" height="19" rx="4" fill="none" stroke="currentColor" strokeWidth="2"/>
          <path d="M37 9h3v9h-3M8 13.5h8m-4-4v8m11-4h7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
        </svg>
        <strong>{latest?latest.voltage.toLocaleString(t('ro-RO','en-GB'),{minimumFractionDigits:2})+' V':'—'}</strong>
      </div>
      {latest&&<p>{latest.date}</p>}
    <p>{t('Tensiunea măsurată. Starea de sănătate a bateriei necesită un test separat.','Measured voltage. Battery health requires a separate test.')}</p>
    </section><div className="ac-v34-battery-trend">
    {!!(readings.length||obd.length)&&<div><SignatureReportButton kind="battery" vehicle={vehicle} t={t}/></div>}
    {latest && batteryAnomaly(latest.voltage,rest.slice(1,11).map(row=>row.voltage)) &&
      <p role="status">{t('Ultima citire în repaus diferă cu cel puțin 0,5 V de istoricul tău.','The latest resting reading differs by at least 0.5 V from your history.')}</p>}
    {rest.length===0&&<p role="status">{t('Istoricul de tensiune apare după prima măsurătoare în repaus.','The voltage history appears after your first resting measurement.')}</p>}
    {!!rest.length && <SignaturePlot points={rest.slice(0,30).reverse().map(row=>({key:row.id,label:row.date,value:row.voltage}))}
      title={t('Tensiune în repaus','Resting voltage')} format={value=>value.toFixed(2)+' V'} empty="" selectLabel={t('Alege punctul','Select data point')} compact/>}
    </div></div>
    <EntryForm ledger={ledger} t={t} title={t('Adaugă o măsurătoare','Add a reading')} onSave={form=>({kind:'battery',date:field(form,'date'),
      voltage:numeric(form,'voltage'),context:field(form,'context') as 'resting'|'running'|'unknown'})}>
      <label>{t('Tensiune măsurată (V)','Measured voltage (V)')}<input name="voltage" type="number" min="1" max="35" step=".01" required/></label>
      <label>{t('Condiții de măsurare','Measurement conditions')}<FilterSelect name="context">
        <option value="resting">{t('În repaus','Resting')}</option><option value="running">{t('Motor pornit','Engine running')}</option>
        <option value="unknown">{t('Necunoscute','Unknown')}</option>
      </FilterSelect></label>
    </EntryForm>
    <div className="ac-module-sections"><details><summary>{t('Istoric măsurători','Reading history')} · {readings.length+obd.length}</summary>
    <ul className="ac-driver-list">{readings.slice(0,30).map(row=><li key={row.id}>
      <span>{row.date} · {row.voltage} V · {t('Manual','Manual')} · {{resting:t('În repaus','Resting'),running:t('Motor pornit','Engine running'),unknown:t('Necunoscute','Unknown')}[row.context]}</span>
      <RemoveEntry id={row.id} ledger={ledger} t={t}/>
    </li>)}{obd.map(row=><li key={row.id}>{row.date} · {row.voltage} V · {source[row.source]} · {t('Condiții necunoscute','Conditions unknown')}</li>)}</ul></details></div></div>
  </ToolPanel>;
}

export function ObdConnect({ledger,t,ask,car}:{ledger:Ledger;t:Translate;ask:()=>void;car:SignatureData['vehicles'][number]}) {
  const systems={powertrain:t('Motor și transmisie','Powertrain'),chassis:t('Șasiu','Chassis'),
    body:t('Caroserie','Body'),network:t('Rețea','Network')};
  const source={'adapter-live':t('Adaptor conectat','Connected adapter'),'adapter-export':t('Export adaptor','Adapter export'),
    'workshop-report':t('Raport service','Workshop report')};
  const history=ledger.rows.filter(row=>row.kind==='obd');
  const latest=history[0];
  return <ToolPanel id="signature28-obd" title="AutoCare OBD Connect" icon={<Activity size={20}/>}>
    <div className="ac-finder">
      <NativeObd ledger={ledger} t={t} vehicle={car.brand+' '+car.model}/>
      <div className="ac-module-sections">
        <details><summary><Activity size={16}/> {t('Diagnoza vehiculului','Vehicle diagnostics')}</summary>
          {latest?<><p>{latest.date} · {source[latest.source]}</p>
            {latest.codes.length?<ul className="ac-diagnostic-codes">{latest.codes.map(code=><li key={code}><strong>{code}</strong>
              <small>{systems[obdSystem(code)]}</small><p>{t('Compară codul și simptomele cu datele vehiculului sau cu documentația producătorului.','Check the code and symptoms against vehicle data or manufacturer documentation.')}</p>
            </li>)}</ul>:<p>{t('Ultimul raport nu include coduri DTC.','The latest report contains no DTCs.')}</p>}
          </>:<p>{t('Conectează un adaptor sau importă un raport pentru a vedea istoricul și codurile.','Connect an adapter or import a report to see codes and history.')}</p>}
        </details>
        <details><summary><History size={16}/> {t('Istoric diagnoze','Diagnostic history')} · {history.length}</summary>
          <ul className="ac-driver-list">{history.slice(0,30).map(row=><li key={row.id}>
            <span>{row.date} · {source[row.source]} · {row.codes.join(', ')}
              {row.voltage!==null&&' · '+row.voltage+' V'}{row.rpm!==null&&' · '+row.rpm+' rpm'}
              {row.coolant!==null&&' · '+row.coolant+' °C'}{row.load!==undefined&&' · '+row.load+'%'}
              {row.speed!==undefined&&' · '+row.speed+' km/h'}</span>
            <RemoveEntry id={row.id} ledger={ledger} t={t}/>
          </li>)}</ul>
          {!!history.length&&<SignatureReportButton kind="obd" vehicle={car.id} t={t}/>}
        </details>
        <details><summary>{t('Analiză Mechanic AI','Mechanic AI analysis')}</summary>
          <p>{t('Asistentul folosește observațiile și codurile salvate pentru vehicul. Cauza trebuie confirmată prin verificări.','The assistant uses observations and codes saved for the vehicle. Confirm the cause through testing.')}</p>
          <button type="button" onClick={ask}>{t('Analizează codurile salvate','Analyse saved codes')}</button>
        </details>
      </div>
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
    </div>
  </ToolPanel>;
}

export function TyreMeasurements({ledger,t,history}:{ledger:Ledger;t:Translate;history:ReactNode}) {
  const positions = {'front-left':t('Față stânga','Front left'),'front-right':t('Față dreapta','Front right'),
    'rear-left':t('Spate stânga','Rear left'),'rear-right':t('Spate dreapta','Rear right')};
  const rows = ledger.rows.filter(row=>row.kind==='tyre').sort((a,b)=>b.date.localeCompare(a.date)||b.recordedAt.localeCompare(a.recordedAt));
  const [selected,setSelected]=useState<keyof typeof positions>('front-left');
  const locale=t('ro-RO','en-GB');
  const source=rows.filter(row=>row.position===selected).slice(0,12).reverse();
  const depth=new Intl.NumberFormat(locale,{maximumFractionDigits:1});
  const day=new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeZone:'UTC'});
  const displayDate=(value:string)=>day.format(new Date(value+'T12:00:00Z'));
  return <ToolPanel id="signature28-tyres" title="Tire Manager" icon={<CircleDot size={20}/>}>
    <div className="ac-signature-tyres-layout">
      <section className="ac-signature-panel">
        <h4><ClipboardCheck size={16}/> {t('Profil pe poziții','Tread by position')}</h4>
        <div className="ac-signature-tyre-corners ac-v34-wheel-layout" role="group" aria-label={t('Alege poziția roții','Select wheel position')}>
          <svg className="rg-wheel-plan" viewBox="0 0 84 150" fill="none" aria-hidden="true">
            <path d="M42 8c-15 0-23 7-25 23l-4 23v55c0 20 9 31 29 31s29-11 29-31V54l-4-23C65 15 57 8 42 8Z" fill="currentColor" fillOpacity=".08" stroke="currentColor" strokeWidth="1.7"/>
            <path d="M23 23c6-6 13-9 19-9s13 3 19 9M24 128c5 4 11 6 18 6s13-2 18-6M18 45h48m-48 59h48" stroke="currentColor" strokeOpacity=".47" strokeWidth="1.2" strokeDasharray="3 4"/>
            <path d="M23 57c5-9 11-13 19-13s14 4 19 13l-4 8H27l-4-8Zm1 44h36l-4 10H28l-4-10Zm-3-31 6 3v23l-6-3V70Zm42 0-6 3v23l6-3V70Z" fill="currentColor" fillOpacity=".13" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round"/>
            <path d="M42 25v8m-4-4 4-4 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/>
            {([
              ['front-left',5,33],['front-right',72,33],['rear-left',5,94],['rear-right',72,94],
            ] as const).map(([position,x,y])=><g key={position} className="rg-tread-wheel" data-selected={selected===position}>
              <rect x={x} y={y} width="7" height="25" rx="2.5"/>
              <path d={`M${x+2} ${y+6}h3m-3 6h3m-3 6h3`}/>
            </g>)}
          </svg>
          {(Object.keys(positions) as (keyof typeof positions)[]).map(position=>{
            const reading=rows.find(row=>row.position===position);
            return <div key={position} data-wheel={position} data-measurement={reading?'recorded':'missing'}>
              <button type="button" aria-pressed={selected===position} onClick={()=>setSelected(position)}><CircleDot size={17}/> {positions[position]}</button>
              <b>{reading?depth.format(reading.depth)+' mm':'—'}</b>
              <small>{reading?displayDate(reading.date):t('Fără măsurătoare','No measurement')}</small>
            </div>;
          })}
        </div>
      </section>
      <section className="ac-signature-panel">
        <h4>{positions[selected]}</h4>
        <SignaturePlot key={selected} title={positions[selected]} mode="bar" accent="operations" compact
          points={source.map(row=>({key:row.id,label:displayDate(row.date),value:row.depth,detail:row.mileage.toLocaleString(locale)+' km'}))}
          format={value=>depth.format(value)+' mm'} selectLabel={t('Alege măsurătoarea','Select measurement')}
          empty={t('Nu există măsurători la această roată.','No measurements for this wheel.')}/>
      </section>
    </div>
    <EntryForm ledger={ledger} t={t} title={t('Înregistrează uzura','Record tread wear')} onSave={form=>({kind:'tyre',date:field(form,'date'),depth:numeric(form,'depth'),
      position:field(form,'position') as keyof typeof positions,mileage:numeric(form,'mileage')})}>
      <label>{t('Poziție','Position')}<FilterSelect name="position">{Object.entries(positions).map(([id,label])=><option key={id} value={id}>{label}</option>)}</FilterSelect></label>
      <label>{t('Adâncime profil (mm)','Tread depth (mm)')}<input name="depth" type="number" min="0" max="30" step=".1" required/></label>
      <label>{t('Kilometraj','Odometer')}<input name="mileage" type="number" min="0" max="3000000" required/></label>
    </EntryForm>
    {rows.length>0&&<details className="ac-signature-panel"><summary>{t('Toate măsurătorile','All measurements')} · {rows.length}</summary>
      <ul className="ac-driver-list">{rows.map(row=><li key={row.id}>
        <span>{displayDate(row.date)} · {positions[row.position]} · {depth.format(row.depth)} mm · {row.mileage.toLocaleString(locale)} km</span>
        <RemoveEntry id={row.id} ledger={ledger} t={t}/>
      </li>)}</ul>
    </details>}
    {history}
  </ToolPanel>;
}
