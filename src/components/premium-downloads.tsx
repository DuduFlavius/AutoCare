'use client';

import { monthlyReviewEnabled, monthlyReviewExtended } from '@/lib/premium-release-flags';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, CarFront, ChartNoAxesCombined, ChevronDown, Download, Eye, FileText, Fuel, Gauge, History, Library, Search, ShieldCheck, Table2, Wrench, Wallet } from 'lucide-react';
import { relevantResults } from '@/lib/relevant-search';
import { isFinancialEntry } from '@/lib/finance-overview';
import { expenseSelection } from '@/lib/finance-selection';
import { PremiumDateInput } from './premium-date-input';
import { FilterSelect } from './filter-select';
import { DocumentPreview, type PreviewSource } from './document-preview';
import { documentDownloadError, downloadDocument } from '@/lib/document-download-client';
import { currencyRateLabel, formatDisplayMoney, validExchangeRate, type DisplayCurrency, type ExchangeRate } from '@/lib/exchange-rate';
import MonthlyReviewSummary from './application/monthly-review-summary';
import { ReportOverview } from './application/report-overview';
import { AndroidHomeBreakdown, AndroidHomeChart } from './application/android-home-chart';
import { fuelIntervals } from '@/lib/fuel-log';
import { FuelAnalysis } from './application/fuel-analysis';
import { upcomingMaintenance } from '@/lib/application-home';
import { localDate } from '@/lib/config';
import { reportPeriod, vehicleName, type ReportKind } from '@/lib/report-analysis';
import { translateApplicationCopy } from '@/lib/application-language';
import type { dashboard } from '@/lib/service';
import './premium-reports-green.css';
import './editorial-reports.css';

type Data = Awaited<ReturnType<typeof dashboard>>;
type LibraryKind = ReportKind | 'mileage' | 'fuel' | 'archive';
type ReportView = 'overview' | 'library' | LibraryKind;
const reportViews = [
  ['overview','Prezentare generală','Overview'], ['finance','Finanțe','Finance'], ['service','Întreținere','Maintenance'],
  ['annual','Vehicule','Vehicles'], ['mileage','Kilometraj','Mileage'], ['fuel','Alimentări','Fuel'],
  ['documents','Documente','Documents'], ['archive','Arhivă','Archive'],
] as const;
const presets = [
  ['1','Luna curentă','Current month'], ['previous','Luna trecută','Last month'], ['3','3 luni','3 months'],
  ['6','6 luni','6 months'], ['12','12 luni','12 months'], ['year','Anul curent','Current year'],
  ['all','Toată perioada','All time'], ['custom','Personalizat','Custom'],
] as const;
const catalog = [
  {id:'annual', Icon:CarFront, ro:'Dosarul garajului', en:'Garage dossier', roDesc:'Vehicule, costuri, acte și evenimente într-un dosar anual.',enDesc:'Vehicles, costs, documents and events in an annual dossier.'},
  {id:'finance', Icon:ChartNoAxesCombined, ro:'Situația cheltuielilor', en:'Expense report', roDesc:'Evoluție cumulativă, costuri pe categorii și registru.',enDesc:'Cumulative spending, category breakdown and ledger.'},
  {id:'service', Icon:Wrench, ro:'Fișa de service', en:'Service report', roDesc:'Revizii efectuate, piese, manoperă și lucrări programate.',enDesc:'Completed maintenance, parts, labour and scheduled work.'},
  {id:'documents', Icon:ShieldCheck, ro:'Situația documentelor', en:'Vehicle documents', roDesc:'RCA, ITP, rovinietă și termenele documentelor.',enDesc:'Insurance, inspection, road vignette and deadlines.'},
  {id:'journal', Icon:History, ro:'Istoric auto', en:'Vehicle history', roDesc:'Registrul cronologic al activității din garaj.',enDesc:'A chronological register of garage activity.'},
  {id:'mileage', Icon:Gauge, ro:'Raport kilometraj', en:'Mileage report', roDesc:'Citirile și diferențele de bord pentru vehiculul ales.',enDesc:'Recorded odometer readings and differences for the selected vehicle.'},
  {id:'fuel', Icon:Fuel, ro:'Costuri cu alimentările', en:'Fuel expenses', roDesc:'Costurile înregistrate pentru combustibil.', enDesc:'Recorded fuel expenses.'},
  {id:'archive', Icon:Archive, ro:'Registrul arhivat', en:'Archived records', roDesc:'Înregistrările arhivate pentru perioada aleasă.', enDesc:'Archived records for the selected period.'},
] as const;

type RecentReport = { id: LibraryKind; at: number; query: string; vehicle: string; period: string };
function readRecent(key: string): RecentReport[] {
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(key) ?? '[]');
    return Array.isArray(saved) ? saved.filter(row => catalog.some(item=>item.id===row?.id) &&
      typeof row.at==='number' && typeof row.query==='string' && typeof row.vehicle==='string' && typeof row.period==='string').slice(0,5) : [];
  } catch { return []; }
}

export default function PremiumDownloads({data,language,currency,rate,preview,navigate,android=false,monthlyOnly=false}:{
  data:Data; language:'ro'|'en'; currency:DisplayCurrency; rate?:ExchangeRate|null; preview:boolean; android?:boolean; monthlyOnly?:boolean; navigate?:(tab:string)=>void;
}){
  const en=language==='en';
  const t=(ro:string,english:string)=>en?english:ro;
  const today=localDate(new Date(),data.profile.timezone);
  const [view,setView]=useState<ReportView>('overview');
  const [query,setQuery]=useState('');
  const [focusedReport,setFocusedReport]=useState<LibraryKind>();
  const historyKey='autocare-report-recent:'+data.profile.userId;
  const [recentState,setRecent]=useState<{key:string;items:RecentReport[]}>({key:'',items:[]});
  useEffect(()=>{setRecent({key:historyKey,items:readRecent(historyKey)});},[historyKey]);
  const recent = recentState.key===historyKey ? recentState.items : [];
  const [preset,setPreset]=useState('12');
  const initial=reportPeriod(preset,today);
  const [custom,setCustom]=useState(initial);
  const [vehicle,setVehicle]=useState('');
  const [category,setCategory]=useState('');
  const [kind,setKind]=useState('');
  const [exportLanguage,setExportLanguage]=useState<'ro'|'en'|''>('');
  const [exportCurrency,setExportCurrency]=useState<DisplayCurrency|''>('');
  const [additionalRate,setAdditionalRate]=useState<ExchangeRate|null>(null);
  const [pending,setPending]=useState('');
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [previewSource,setPreviewSource]=useState<PreviewSource|null>(null);
  const running=useRef(false);
  const docLanguage=exportLanguage||language, selectedCurrency=exportCurrency||currency;
  const selectedRate=rate??additionalRate;
  useEffect(()=>{
    if(selectedCurrency!=='EUR'||rate)return;
    const controller=new AbortController();
    void fetch('/api/exchange-rate',{signal:controller.signal}).then(response=>response.ok?response.json():null).then((quote:unknown)=>{
      if(!controller.signal.aborted&&validExchangeRate(quote))setAdditionalRate(quote);
    }).catch(()=>{});
    return ()=>controller.abort();
  },[selectedCurrency,rate]);
  const money=useMemo(()=>formatDisplayMoney(en?'en-GB':'ro-RO',selectedCurrency,selectedRate),[en,selectedCurrency,selectedRate]);
  const period=preset==='custom'?custom:initial;
  const invalid=!!(period.from&&period.to&&period.from>period.to);
  const cars=useMemo(()=>data.vehicles.filter(car=>!car.archived),[data.vehicles]);
  const selectedCars=useMemo(()=>cars.filter(car=>!vehicle||car.id===vehicle),[cars,vehicle]);
  const selectedIds=useMemo(()=>new Set(selectedCars.map(car=>car.id)),[selectedCars]);
  const records=useMemo(()=>data.records.filter(row=>selectedIds.has(row.vehicleId)&&!row.cancelled),[data.records,selectedIds]);
  const categories=useMemo(()=>[...new Set(records.map(row=>row.category))].sort((a,b)=>a.localeCompare(b)),[records]);
  const rows=useMemo(()=>records.filter(row=>(!category||category===row.category)&&(!kind||kind===row.kind)),[records,category,kind]);
  const nextDistances=useMemo(()=>selectedCars.flatMap(car=>upcomingMaintenance(rows.filter(row=>row.vehicleId===car.id),car.odometer,null,data.profile.timezone)
    .flatMap(item=>item.status.remainingKm==null?[]:[Math.max(0,item.status.remainingKm)])),[selectedCars,rows,data.profile.timezone]);
  const nextKm=nextDistances.length?Math.min(...nextDistances):null;
  const currentVehicle=selectedCars.length===1 ? vehicleName(selectedCars[0]) : t('Toate vehiculele','All vehicles');
  const inPeriod=useMemo(()=>rows.filter(row=>row.date&&(!period.from||row.date>=period.from)&&row.date<=(period.to||today)),[rows,period.from,period.to,today]);
  const total=useMemo(()=>expenseSelection(inPeriod.filter(row=>isFinancialEntry(row,today)),period.to||today,period.from||undefined),[inPeriod,period.from,period.to,today]);
  const [measured,setMeasured]=useState<{key:string;distance:Record<string,number>}>();
  const mileageQuery=new URLSearchParams({...(vehicle?{vehicleId:vehicle}:{}),...(period.from?{from:period.from}:{}),...(period.to?{to:period.to}:{})}).toString();
  useEffect(()=>{
    if((view!=='finance'&&(!android||view!=='overview'))||preview||invalid||!cars.length)return;
    const controller=new AbortController();
    void fetch('/api/v1/reports/distances?'+mileageQuery,{signal:controller.signal}).then(response=>response.ok?response.json():null).then(value=>{
      if(value&&!controller.signal.aborted)setMeasured({key:mileageQuery,distance:value});
    }).catch(()=>{});
    return ()=>controller.abort();
  },[android,cars.length,invalid,mileageQuery,preview,view]);
  function reportURL(report:LibraryKind,format:'pdf'|'csv'='pdf'){
    const params=new URLSearchParams({format,language:docLanguage,...(period.from?{from:period.from}:{}),...(period.to?{to:period.to}:{})});
    if(report==='mileage')return '/api/v1/smartdrive/vehicles/'+encodeURIComponent(vehicle||cars[0]?.id||'')+'/readings?'+params;
    if(report!=='archive')params.set('vehicleScope','active');
    params.set('archived',report==='archive'?'only':'active');
    params.set('currency',selectedCurrency);
    params.set('report',report==='fuel'?'finance':report==='archive'?'journal':report);
    if(report==='fuel')params.set('financeCategory','Combustibil');
    if(vehicle)params.set('vehicleId',vehicle);
    if(category&&report!=='fuel')params.set('category',category);
    if(kind&&report!=='fuel')params.set('kind',kind);
    return '/api/v1/export?'+params;
  }
  function remember(id:LibraryKind,url:string){
    if(preview)return;
    const at=Date.now();
    const entry={id,at,query:url,vehicle:currentVehicle,period:periodLabel};
    const next=[entry,...recent.filter(item=>item.query!==url)].slice(0,5);
    setRecent({key:historyKey,items:next});
    try { sessionStorage.setItem(historyKey,JSON.stringify(next)); } catch { /* Optional visit history. */ }
  }
  async function save(id:string,url:string,format:'pdf'|'csv'){
    if(running.current||preview||invalid)return;
    running.current=true;setPending(id);setError('');setMessage('');
    try{
      const result=await downloadDocument(url,'AutoCare.'+format,format==='pdf'?'application/pdf':'text/csv');
      if(result==='saved')setMessage(t('Document salvat.','Document saved.'));
      if(result==='started')setMessage(t('Descărcarea a început.','Download started.'));
      const spec=catalog.find(item=>item.id===id);
      if(spec)remember(spec.id,url);
    }catch(cause){setError(documentDownloadError(cause,en));}
    finally{running.current=false;setPending('');}
  }
  function open(url:string,title:string){
    setPreviewSource({url:url+'&view=1',name:title,mime:'application/pdf',nativeShare:true});
  }
  if(!data.premium)return null;
  const disabled=invalid||preview;
  const monthlyTitle=t('Raportul lunii trecute','Last month’s review');
  const monthlyUrl='/api/v1/reports/monthly-review?'+new URLSearchParams({language:docLanguage,currency:selectedCurrency});
  const periodLabel=(period.from?period.from+' – ':'')+(period.to||today);
  const items = view==='overview' ? catalog.filter(item=>['finance','service','documents'].includes(item.id))
    : view==='library' ? relevantResults(catalog,query,item=>[item[language],item.ro,item.en,item.roDesc,item.enDesc])
    : catalog.filter(item=>item.id===view||(view==='annual'&&item.id==='journal'));
  const detail=items.find(item=>item.id===focusedReport)??items[0];
  const mileageNeedsVehicle=detail?.id==='mileage'&&!vehicle&&cars.length>1;
  const incompatible=detail?.id==='service'&&kind&&kind!=='service'||detail?.id==='documents'&&kind&&kind!=='document'||detail?.id==='mileage'&&(!!category||!!kind);
  const blocked=disabled||mileageNeedsVehicle||!!incompatible;

  const monthlyCard = monthlyReviewEnabled() && view==='overview' && cars.length>0 &&
      <section className="ed-report-card rg-monthly-cover" aria-label={monthlyTitle}>
        <header><span><FileText size={21} aria-hidden="true"/></span><div><h3>{monthlyTitle}</h3>
          <p>{t('Costurile, distanțele GPS și termenele din toate vehiculele active.', 'Recorded expenses, GPS distances and deadlines across all active vehicles.')}</p>
        </div></header>
        {monthlyReviewExtended()&&<MonthlyReviewSummary key={data.profile.userId+monthlyUrl}
          url={monthlyUrl} en={docLanguage==='en'} preview={preview} eager={monthlyOnly}/>}
        <div className="ed-report-actions">
          <button type="button" disabled={preview||!!pending} onClick={()=>open(monthlyUrl,monthlyTitle)}><Eye size={16}/>{t('Previzualizează','Preview')}</button>
          <button type="button" disabled={disabled||!!pending} onClick={()=>void save('monthly-review',monthlyUrl,'pdf')}><Download size={16}/>{t('Descarcă raportul lunar','Download monthly review')}</button>
        </div>
      </section>;
  if(monthlyOnly)return <section className="rg-premium-downloads signature-reports">
    {cars.length?monthlyCard:<div className="ac-empty-premium"><CarFront size={22}/><h3>{t('Adaugă un vehicul','Add a vehicle')}</h3>
      {navigate&&<button type="button" onClick={()=>navigate('Garaj')}>{t('Deschide Garajul','Open garage')}</button>}
    </div>}
    {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
    {previewSource&&<DocumentPreview source={previewSource} onClose={()=>setPreviewSource(null)}/>}
  </section>;

  return <section className="rg-premium-downloads ed-reports signature-reports" data-workspace-ui>
    <header className="signature-report-header">
      <span className="signature-section-icon"><FileText size={23} aria-hidden="true"/></span>
      <h2>{t('Rapoartele garajului','Garage reports')}</h2>
      {cars.length>0&&<button className="ed-report-secondary" type="button" aria-pressed={view==='library'} onClick={()=>setView(view==='library'?'overview':'library')}><Library size={17}/>{t('Bibliotecă','Library')}</button>}
    </header>
    {monthlyCard}
    {cars.length===0 ? <aside className="ed-report-card ed-report-empty">
      <CarFront size={26}/><h3>{t('Dosarul începe cu primul vehicul','Your dossier starts with a vehicle')}</h3>
      <p>{t('Adaugă un vehicul pentru a genera rapoarte.','Add a vehicle to generate reports.')}</p>
      {navigate&&<button className="ed-report-primary" type="button" onClick={()=>navigate('Garaj')}>{t('Deschide garajul','Open garage')}</button>}
    </aside>:<>
      {!android&&<nav className="signature-view-nav" aria-label={t('Categorii de rapoarte','Report categories')}>
        {reportViews.map(([id,ro,english])=><button key={id} type="button" aria-pressed={view===id} onClick={()=>setView(id)}>{t(ro,english)}</button>)}
      </nav>}
      <section className="signature-report-filters" aria-label={t('Filtrele rapoartelor','Report filters')}>
        <div className="ed-filter-fields signature-report-main-filters">
          <label>{t('Vehicul','Vehicle')}<FilterSelect value={vehicle} onChange={event=>{setVehicle(event.target.value);setCategory('');}}>
            <option value="">{t('Toate vehiculele','All vehicles')}</option>{cars.map(car=><option value={car.id} key={car.id}>{vehicleName(car)}</option>)}</FilterSelect></label>
          <label>{t('Perioadă','Period')}<FilterSelect value={preset} onChange={event=>setPreset(event.target.value)}>
            {presets.map(([id,ro,english])=><option key={id} value={id}>{t(ro,english)}</option>)}</FilterSelect></label>
        </div>
        {preset==='custom'&&<div className="ed-filter-fields">
          <label>{t('De la','From')}<PremiumDateInput type="date" value={custom.from} onChange={event=>setCustom({...custom,from:event.target.value})}/></label>
          <label>{t('Până la','To')}<PremiumDateInput type="date" value={custom.to} onChange={event=>setCustom({...custom,to:event.target.value})}/></label>
        </div>}
        <details><summary>{t('Filtre avansate și export CSV','Advanced filters and CSV export')}<ChevronDown size={15}/></summary>
          <div className="ed-filter-fields">
            <label>{t('Categorie','Category')}<FilterSelect value={category} onChange={event=>setCategory(event.target.value)}>
              <option value="">{t('Toate categoriile','All categories')}</option>{categories.map(item=><option key={item} value={item}>{translateApplicationCopy(item,language)}</option>)}</FilterSelect></label>
            <label>{t('Tipul înregistrării','Record type')}<FilterSelect value={kind} onChange={event=>setKind(event.target.value)}>
              <option value="">{t('Toate tipurile','All types')}</option><option value="document">{t('Documente','Documents')}</option>
              <option value="service">{t('Întreținere','Maintenance')}</option><option value="expense">{t('Cheltuieli','Expenses')}</option></FilterSelect></label>
            <label>{t('Limba PDF','PDF language')}<FilterSelect value={exportLanguage} onChange={event=>setExportLanguage(event.target.value as 'ro'|'en'|'')}>
              <option value="">{t('Limba contului','Account language')}</option><option value="ro">Română</option><option value="en">English</option></FilterSelect></label>
            <label>{t('Monedă','Currency')}<FilterSelect value={exportCurrency} onChange={event=>setExportCurrency(event.target.value as DisplayCurrency|'')}>
              <option value="">{t('Moneda contului','Account currency')} ({currency})</option><option value="RON">RON</option><option value="EUR">EUR</option></FilterSelect></label>
            <button className="ed-report-secondary" type="button" disabled={disabled||!!pending} onClick={()=>void save('csv',reportURL(view==='archive'?'archive':'journal','csv'),'csv')}><Table2 size={16}/>{t('Exportă CSV','Export CSV')}</button>
          </div>
        </details>
        {selectedCurrency==='EUR'&&<p>{currencyRateLabel(language,selectedRate)}</p>}
        {invalid&&<p role="alert">{t('Data finală trebuie să fie egală cu sau după data de început.','The end date must be on or after the start date.')}</p>}
      </section>
      {android&&view==='overview'&&!invalid&&<AndroidReportsSummary
        key={mileageQuery+':'+category+':'+kind}
        en={en} money={money} today={period.to||today} from={period.from} rows={rows}
        selection={total} distance={measured?.key===mileageQuery?measured.distance:undefined}
        onFinance={()=>setView('finance')} onFuel={()=>setView('fuel')} onMileage={()=>setView('mileage')} onService={()=>setView('service')}/>}
      {android&&<nav className="signature-view-nav a21-report-nav" aria-label={t('Categorii de rapoarte','Report categories')}>
        {reportViews.map(([id,ro,english])=><button key={id} type="button" aria-pressed={view===id} onClick={()=>setView(id)}>{t(ro,english)}</button>)}
      </nav>}
      {!android&&view==='overview'&&!invalid&&<dl className="signature-report-metrics">
        <div><dt>{t('Costuri înregistrate','Recorded expenses')}</dt><dd>{total.known.length?money(total.total):'—'}</dd></div>
        <div><dt>{t('Înregistrări în perioadă','Records in period')}</dt><dd>{inPeriod.length}</dd></div>
        <div><dt>{t('Vehicule incluse','Vehicles included')}</dt><dd>{selectedCars.length}</dd></div>
      </dl>}
      <section className="rg-report-library" aria-label={t('Biblioteca rapoartelor','Report library')}>
        <header><h3>{view==='overview'?t('Rapoarte recomandate','Recommended reports'):view==='library'?t('Biblioteca rapoartelor','Report library'):t('Rapoarte disponibile','Available reports')}</h3>
          {view==='library'&&<label className="rg-report-search"><Search size={17} aria-hidden="true"/><input type="search" aria-label={t('Caută rapoarte','Search reports')} placeholder={t('Caută rapoarte…','Search reports…')} value={query} onChange={event=>setQuery(event.target.value)}/></label>}</header>
        {items.length>0?<div className="rg-report-workbench">
          <div className="rg-report-index" role="group" aria-label={t('Alege raportul','Choose report')}>
            {items.map(spec=><button type="button" className="rg-report-index-item" key={spec.id} aria-pressed={detail?.id===spec.id} onClick={()=>setFocusedReport(spec.id)}>
              <span className="rg-report-badge"><spec.Icon size={19} aria-hidden="true"/></span>
              <span>{spec[language]}</span><ChevronDown size={16} aria-hidden="true"/>
            </button>)}
          </div>
          {detail&&<article className="rg-report-inspector">
            <div className="rg-report-cover" aria-hidden="true"><detail.Icon size={31}/><span>PDF · A4</span></div>
            <div className="rg-report-about">
              <h4>{detail[language]}</h4><p>{en?detail.enDesc:detail.roDesc}</p>
              <dl><div><dt>{t('Vehicul','Vehicle')}</dt><dd>{currentVehicle}</dd></div><div><dt>{t('Perioadă','Period')}</dt><dd>{periodLabel}</dd></div></dl>
              {(mileageNeedsVehicle||incompatible)&&<p role="status">{mileageNeedsVehicle?t('Alege un vehicul','Select one vehicle'):t('Schimbă tipul sau categoria','Change record type or category')}</p>}
              <div className="rg-report-actions">
                <button type="button" disabled={blocked} onClick={()=>open(reportURL(detail.id),detail[language])} aria-label={t('Previzualizează: ','Preview: ')+detail[language]}><Eye size={16}/>{t('Previzualizează','Preview')}</button>
                <button type="button" disabled={blocked||!!pending} aria-busy={pending===detail.id} onClick={()=>void save(detail.id,reportURL(detail.id),'pdf')}><Download size={16}/>{t('Descarcă PDF','Download PDF')}</button>
              </div>
            </div>
          </article>}
        </div>:<p role="status">{t('Niciun raport nu corespunde căutării.','No reports match your search.')}</p>}
        {message&&<p role="status">{message}</p>}
        {error&&<p role="alert">{error}</p>}
      </section>
      {view==='fuel'&&!invalid&&<FuelAnalysis rows={rows} en={en} locale={en?'en-GB':'ro-RO'} money={money} from={period.from} to={period.to||today}/>}
      {view==='overview'&&recent.length>0&&<section className="signature-report-list" aria-label={t('Rapoarte recente','Recent reports')}>
        <header><h3>{t('Rapoarte recente','Recent reports')}</h3></header>
        {recent.slice(0,3).map(item=>{
          const spec=catalog.find(option=>option.id===item.id);
          if(!spec||!/^\/api\/v1\/(export\?|smartdrive\/vehicles\/)/.test(item.query))return null;
          return <article className="signature-report-row" key={item.query}><span className="signature-section-icon"><History size={18}/></span>
            <div className="signature-report-copy"><h4>{spec[language]}</h4><small>{item.vehicle} · {item.period}</small></div>
            <button className="ed-report-secondary" disabled={preview} type="button" onClick={()=>open(item.query,spec[language])} aria-label={t('Previzualizează: ','Preview: ')+spec[language]}><Eye size={17}/></button>
          </article>;
        })}
      </section>}
      {view==='finance'&&!invalid&&<ReportOverview rows={rows} today={today} from={period.from} to={period.to} vehicles={selectedCars}
        vehicleCount={selectedCars.length} distance={measured?.key===mileageQuery?measured.distance:undefined} en={en} nextKm={nextKm} money={money}/>}
    </>}
    {previewSource&&<DocumentPreview source={previewSource} onClose={()=>setPreviewSource(null)}/>}
  </section>;
}


function AndroidReportsSummary({en,money,today,from,rows,selection,distance,onFinance,onFuel,onMileage,onService}:{
  en:boolean;money:(bani:number)=>string;today:string;from?:string;rows:Data['records'];
  selection:ReturnType<typeof expenseSelection>;distance?:Record<string,number>;
  onFinance:()=>void;onFuel:()=>void;onMileage:()=>void;onService:()=>void;
}) {
  const t=(ro:string,english:string)=>en?english:ro;
  const locale=en?'en-GB':'ro-RO';
  const carRows=new Map<string,Data['records']>();
  for (const row of rows) {
    if (!row.date||row.date>today) continue;
    const items=carRows.get(row.vehicleId);
    if(items) items.push(row);
    else carRows.set(row.vehicleId,[row]);
  }
  const intervals=[...carRows.values()].flatMap(items=>fuelIntervals(items)).filter(row=>!from||row.date>=from);
  const fuelKm=intervals.reduce((sum,row)=>sum+row.distance,0);
  const fuelLiters=intervals.reduce((sum,row)=>sum+row.liters,0);
  const liters=(value:number)=>value.toLocaleString(locale,{maximumFractionDigits:2})+' L/100 km';
  const km=(value:number)=>value.toLocaleString(locale)+' km';
  const upkeep=selection.known.filter(row=>row.kind==='service');
  const confirmed=Object.values(distance??{});
  const label=(day:string)=>new Date(day+'T12:00:00Z').toLocaleDateString(locale,{day:'numeric',month:'short',timeZone:'UTC'});
  const changes=selection.changes.map(row=>({key:String(row.day),label:label(new Date(row.day*86400000).toISOString().slice(0,10)),value:row.total,
    position:selection.end===selection.start?.5:(row.day-selection.start)/(selection.end-selection.start)}));
  return <section className="a21-report-summary" aria-label={t('Sinteza perioadei','Period overview')}>
    <div className="a21-report-metrics">
      {[
        [Wallet,t('Cheltuieli','Expenses'),selection.known.length?money(selection.total):'—',onFinance],
        [Gauge,t('Distanță confirmată','Confirmed distance'),confirmed.length?km(confirmed.reduce((value,v)=>value+v,0)):'—',onMileage],
        [Fuel,t('Consum mediu','Average fuel use'),fuelKm?liters(100*fuelLiters/fuelKm):'—',onFuel],
        [Wrench,t('Întreținere','Maintenance'),upkeep.length?money(upkeep.reduce((sum,row)=>sum+row.amountBani,0)):'—',onService],
      ].map(([Icon,title,value,action])=>{
        const Symbol=Icon as typeof Wallet;
        return <button type="button" key={String(title)} onClick={action as ()=>void}><Symbol size={20}/><span>{String(title)}</span><strong>{String(value)}</strong></button>;
      })}
    </div>
    <div className="a21-analytics">
      <h3>{t('Evoluția cheltuielilor','Expense trend')}</h3>
      <AndroidHomeChart title={t('Cheltuieli cumulative','Cumulative expenses')} points={changes} mode="step" format={money} en={en}/>
    </div>
    <div className="a21-report-detail">
      <div className="a21-analytics"><h3>{t('Cheltuieli pe categorii','Expenses by category')}</h3>
        <AndroidHomeBreakdown points={selection.categories.map(row=>({key:row.name,label:translateApplicationCopy(row.name,en?'en':'ro'),value:row.bani}))} en={en} format={money}/>
      </div>
      <div className="a21-analytics"><h3>{t('Consum mediu','Average fuel use')}</h3>
        <AndroidHomeChart points={intervals.toSorted((a,b)=>a.date.localeCompare(b.date)).map((row,i)=>({key:String(i),label:label(row.date),value:100*row.liters/row.distance}))}
          title={t('Consum confirmat','Confirmed fuel use')} mode="line" format={liters} en={en}/>
      </div>
    </div>
  </section>;
}
