'use client';
import MoneySavings from './money-savings';
import {DocumentPreview} from '../document-preview';
import {documentDownloadError,downloadDocument} from '@/lib/document-download-client';
import {ActionMenu} from '../action-menu';
import {FilterSelect} from '../filter-select';
import {requestConfirmation} from '../premium-dialogs';
import {SignatureActions, SignatureDialog, SignatureGroup} from '../signature-form';
import {DocumentActions} from '../document-actions';

import { SignatureDonut, SignaturePlot } from './signature-plot';
import { ExpenseStepChart } from './expense-step-chart';
import { expenseSelection } from '@/lib/finance-selection';
import { translateApplicationCopy } from '@/lib/application-language';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { SlidersHorizontal, ArrowUpRight, BarChart3, CalendarDays, Download, Gauge, Fuel, Wrench, ShieldCheck, CircleDot, Settings2, Files, Sparkles, Wallet } from 'lucide-react';
import MoneyVehicleComparison from './money-vehicle-comparison';
import { budgetState, financeSignals, financeCostProjection, financeClosedMonths, financeGroup, financeGroups, financeOverview, financialChange, type FinanceGroup } from '@/lib/finance-overview';
import { filterRecords } from '@/lib/record-filters';
import type { dashboard } from '@/lib/service';
import { useApplicationLanguage, useApplicationLocale } from '../application-locale';
import './finance-center.css';

type Data = Awaited<ReturnType<typeof dashboard>>;
type Entry = Data['records'][number];
type Sample = { bani: number; count: number; known: number };
const pageSize = 10;
const financeTabs = [
  ['summary','Rezumat','Summary'], ['trends','Evoluție','Trends'], ['categories','Categorii','Categories'],
  ['transactions','Tranzacții','Transactions'], ['budgets','Bugete','Budgets'],
] as const;
type FinanceTab=typeof financeTabs[number][0];

export function FinanceCenter({ data, today, primaryId, preview, money, currency, onEdit, onArchive, onDelete, onRestore, onAi, onRefresh }: {
  data: Data; today: string; primaryId: string; preview: boolean; money: (bani: number) => string; currency: 'RON' | 'EUR';
  onDelete?: (row: Entry) => void; onEdit: (row: Entry) => void; onArchive: (row: Entry) => void; onRestore: (row: Entry) => void; onAi: (vehicleId: string) => void;
  onRefresh: () => Promise<void>;
}) {
  const en = useApplicationLanguage() === 'en';
  const locale = useApplicationLocale();
  const t = (ro: string, english: string) => en ? english : ro;
  const groups: Record<FinanceGroup, string> = {
    Combustibil: t('Combustibil', 'Fuel'), Service: 'Service', Frâne: t('Frâne', 'Brakes'), RCA: 'RCA', ITP: 'ITP',
    Anvelope: t('Anvelope', 'Tyres'), Distribuție: t('Distribuție', 'Timing system'), 'Alte cheltuieli': t('Alte cheltuieli', 'Other expenses'),
  };
  const [section,setSection]=useState<FinanceTab>('summary');
  const [filtersOpen,setFiltersOpen]=useState(false);
  const [vehicle, setVehicle] = useState('');
  const [budgetCategory,setBudgetCategory] = useState<FinanceGroup | ''>('');
  const [categoryBudget,setCategoryBudget] = useState<{key:string;amountBani:number|null;error?:boolean}>();
  const [view, setView] = useState<'month' | 'year'>('year');
  const [group, setGroup] = useState('');
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [range, setRange] = useState('year');
  const [archived, setArchived] = useState(false);
  const [sort, setSort] = useState('recent');
  const [page, setPage] = useState(0);
  const [reportPreview,setReportPreview]=useState<import('../document-preview').PreviewSource|null>(null);
  const [reportSaving,setReportSaving]=useState(false);
  const [reportError,setReportError]=useState('');
  const [reportStatus,setReportStatus]=useState('');
  const [point, setPoint] = useState<number | null>(null);
  const report = useMemo(() => financeOverview(data.records, today, vehicle), [data.records, today, vehicle]);
  const signals = useMemo(()=>financeSignals(data.records,today,vehicle),[data.records,today,vehicle]);
  const projectionsEnabled = (process.env.NEXT_PUBLIC_AUTOCARE_MONEY_PROJECTIONS === '1' || process.env.NEXT_PUBLIC_AUTOCARE_SIGNATURE_231 === '1') && data.premium;
  const projection = useMemo(() => projectionsEnabled ? financeCostProjection(data.records, today, vehicle) : null,
    [data.records, today, vehicle, projectionsEnabled]);
  const active = data.vehicles.filter(car => !car.archived);
  const budgetCar = vehicle ? active.find(car => car.id === vehicle) : active.find(car => car.id === primaryId) ?? active[0];
  const budgetUsage = budgetCar ? (vehicle ? report.monthBani : financeOverview(data.records, today, budgetCar.id).monthBani) : 0;
  const categoryBudgetKey = budgetCar && budgetCategory ? new URLSearchParams({vehicleId:budgetCar.id,category:budgetCategory}).toString() : '';
  const categoryBudgetUrl = categoryBudgetKey ? '/api/v1/finance/category-budget?' + categoryBudgetKey : '';
  useEffect(()=>{
    if (!categoryBudgetUrl || preview || !data.premium) return;
    const controller = new AbortController();
    void fetch(categoryBudgetUrl,{signal:controller.signal,cache:'no-store'}).then(response=>{
      if(!response.ok)throw Error('Budget unavailable');
      return response.json();
    }).then(value=>{if(!controller.signal.aborted)setCategoryBudget({key:categoryBudgetUrl,amountBani:value.amountBani});})
      .catch(()=>{if(!controller.signal.aborted)setCategoryBudget({key:categoryBudgetUrl,amountBani:null,error:true});});
    return ()=>controller.abort();
  },[categoryBudgetUrl,preview,data.premium]);
  const [budgetPoint,setBudgetPoint]=useState<number|null>(null);
  const extended=process.env.NEXT_PUBLIC_AUTOCARE_SIGNATURE_232==='1';
  const budgetReference=budgetCategory ? categoryBudget?.key===categoryBudgetUrl ? categoryBudget.amountBani:null
    : budgetCar ? data.financeBudgets[budgetCar.id] ?? null : null;
  const budgetHistory=extended&&section==='budgets'&&budgetCar ?
    financeClosedMonths(budgetCategory ? data.records.filter(row=>financeGroup(row)===budgetCategory) : data.records,today,budgetCar.id) : [];
  const shortMonth=new Intl.DateTimeFormat(locale,{month:'short',timeZone:'UTC'});
  const month = today.slice(0, 7);
  const year = today.slice(0, 4);
  const [y, m] = month.split('-').map(Number);
  const prevMonth = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const sample = (day: string): Sample => {
    const rows = report.entries.filter(row => !row.cancelled && row.date === day && day <= today);
    const known = rows.filter(row => row.amountKnown !== false);
    return { count: rows.length, known: known.length, bani: known.reduce((sum, row) => sum + row.amountBani, 0) };
  };
  const chart = view === 'year' ? report.series.map(row => ({
    ...row,
    label: new Intl.DateTimeFormat(locale, { month: 'short', timeZone: 'UTC' }).format(new Date(row.month + '-01T12:00:00Z')),
  })) : Array.from({ length: Math.max(new Date(Date.UTC(y, m, 0)).getUTCDate(), new Date(Date.UTC(y, m - 1, 0)).getUTCDate()) }, (_, index) => {
    const day = String(index + 1).padStart(2, '0');
    return { label: day, current: sample(month + '-' + day), previous: sample(prevMonth + '-' + day) };
  });
  const details = (row: Sample) => row.known ? money(row.bani) : row.count ? t('Cost necunoscut', 'Cost unknown') : t('Fără înregistrări', 'No entries');
  const changeText = (value: number | null) => value == null ? '—' : new Intl.NumberFormat(locale, { maximumFractionDigits: 1, signDisplay: 'exceptZero' }).format(value) + '%';
  const from = range === '6' || range === '12' || range === '24' ? new Date(Date.UTC(y,m-Number(range),1)).toISOString().slice(0,10) : range === 'month' ? month + '-01' : range === 'year' ? year + '-01-01' : undefined;
  const filters = { q: query.trim(), archived: archived ? 'all' : 'active', category, from, to: today } as const;
  const eligible = report.entries.filter(row => !group || financeGroup(row) === group);
  const ordered = eligible.sort((a, b) => sort === 'amount' ? Number(a.amountKnown === false) - Number(b.amountKnown === false) || b.amountBani - a.amountBani :
    sort === 'category' ? groups[financeGroup(a)].localeCompare(groups[financeGroup(b)], locale) : sort === 'old' ? (a.date || '9999').localeCompare(b.date || '9999') : (b.date || '').localeCompare(a.date || ''));
  const rows = filterRecords(ordered, filters);
  const selection = expenseSelection(rows, today, from);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const visiblePage = Math.min(page, pages - 1);
  const vehicleNames = new Map(data.vehicles.map(car => [car.id, car.brand + ' ' + car.model]));
  const byRecord = new Map<string, Data['attachments']>();
  for (const file of data.attachments) {
    const existing = byRecord.get(file.recordId) ?? [];
    existing.push(file);
    byRecord.set(file.recordId, existing);
  }
  const exportUrl = (format: string) => '/api/v1/export?' + new URLSearchParams({
    finance: '1', format, currency, language: en ? 'en' : 'ro', archived: filters.archived, ...(vehicle ? { vehicleId: vehicle } : {}),
    ...(group ? { financeCategory: group } : {}), ...(category ? { category } : {}), ...(filters.q ? { q: filters.q } : {}),
    ...(from ? { from } : {}), to: today,
  });
  async function saveExpenseReport(format: 'pdf' | 'csv'){
    if(reportSaving||preview)return;
    setReportError('');
    setReportStatus('');
    setReportSaving(true);
    try{const result=await downloadDocument(exportUrl(format),'autocare-cheltuieli.'+format,format==='pdf'?'application/pdf':'text/csv');if(result==='saved')setReportStatus(t('Document salvat.','Document saved.'));if(result==='started')setReportStatus(t('Descărcarea a început.','Download started.'));}
    catch(error){setReportError(documentDownloadError(error,en));}
    finally{setReportSaving(false);}
  }
  const { known: historyKnown, total: historyTotal } = selection;
  const categoryIcons = { Combustibil: Fuel, Service: Wrench, Frâne: CircleDot, RCA: ShieldCheck, ITP: Files, Anvelope: CircleDot, Distribuție: Settings2, 'Alte cheltuieli': Wallet };
  const percentage = new Intl.NumberFormat(locale, {style:'percent',maximumFractionDigits:2});
  const categoryName = (name: string) => translateApplicationCopy(name, en ? 'en' : 'ro');
  const palette = ['#3b9aab','#5d75c9','#2d9874','#8662bd','#bc7041','#c25880','#638fa1','#898438'];
  const categoryColor = (name: string) => {
    let hash = 0;
    for (const char of name.normalize('NFC')) hash = (31 * hash + char.charCodeAt(0)) >>> 0;
    return palette[hash % palette.length];
  };
  const segments=selection.categories.map(item=>({key:item.name,amount:item.bani,color:categoryColor(item.name)}));
  const date = (value: string | null) => value ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value + 'T12:00:00Z')) : '—';

  return <div className="ac-finance signature-finance" data-workspace-ui>
    {reportStatus&&<p role="status">{reportStatus}</p>}
    {reportError&&<p role="alert">{reportError}</p>}
    {reportPreview&&<DocumentPreview source={reportPreview} onClose={()=>setReportPreview(null)}/>}
    <header className="signature-finance-header">
      <div><Wallet size={23} aria-hidden="true"/><h2>{t('Centrul financiar auto','Vehicle finance center')}</h2></div>
      <label>{t('Vehicul','Vehicle')}<FilterSelect aria-label={t('Vehicul','Vehicle')} value={vehicle} onChange={event=>{setVehicle(event.target.value);setPage(0);setPoint(null);}}>
        <option value="">{t('Toate vehiculele','All vehicles')}</option>{data.vehicles.map(car=><option key={car.id} value={car.id}>{car.brand} {car.model} · {car.plate}</option>)}
      </FilterSelect></label>
    </header>
    <div className="signature-finance-toolbar">
      <nav className="signature-view-nav" aria-label={t('Secțiuni cheltuieli','Expense sections')}>
        {financeTabs.filter(([id])=>id!=='categories'||data.premium).map(([id,ro,english])=><button type="button" key={id} aria-pressed={section===id} onClick={()=>setSection(id)}>{t(ro,english)}</button>)}
      </nav>
      <button type="button" className="signature-filter-toggle" onClick={()=>setFiltersOpen(value=>!value)} aria-expanded={filtersOpen} aria-controls="ac-finance-ledger-filters"><SlidersHorizontal size={17}/>{t('Filtre','Filters')}</button>
    </div>
    {filtersOpen&&<div className="signature-finance-filters" id="ac-finance-ledger-filters" aria-label={t('Filtre cheltuieli','Expense filters')}>
        <header><strong>{t('Filtre cheltuieli','Expense filters')}</strong><button type="button" onClick={()=>{setQuery('');setGroup('');setCategory('');setRange('year');setView('year');setPoint(null);setSort('recent');setArchived(false);setPage(0);}}>{t('Resetează','Reset')}</button></header>
        <input type="search" maxLength={250} placeholder={t('Caută în cheltuieli…', 'Search expenses…')} aria-label={t('Caută cheltuieli', 'Search expenses')} value={query} onChange={e => { setQuery(e.target.value); setPage(0); }} />
        <FilterSelect aria-label={t('Categorie', 'Category')} value={category ? 'record:' + category : group} onChange={e => { const value = e.target.value; setCategory(value.startsWith('record:') ? value.slice(7) : ''); setGroup(value.startsWith('record:') ? '' : value); setPage(0); }}><option value="">{t('Toate categoriile', 'All categories')}</option>{Object.entries(groups).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          {[...new Set(report.entries.map(row => row.category))].sort((a,b) => a.localeCompare(b,locale)).map(name => <option key={name} value={'record:' + name}>{categoryName(name)}{name in groups ? ' · '+t('Subcategorie','Subcategory') : ''}</option>)}
        </FilterSelect>
        <FilterSelect aria-label={t('Perioadă', 'Period')} value={range} onChange={e => { setRange(e.target.value); if(e.target.value==='month'||e.target.value==='year'){setView(e.target.value);setPoint(null);} setPage(0); }}><option value="6">{t('Ultimele 6 luni','Last 6 months')}</option><option value="12">{t('Ultimele 12 luni','Last 12 months')}</option><option value="24">{t('Ultimele 2 ani','Last 2 years')}</option><option value="all">{t('Tot istoricul', 'All history')}</option><option value="month">{t('Luna curentă', 'Current month')}</option><option value="year">{t('Anul curent', 'Current year')}</option></FilterSelect>
        <FilterSelect aria-label={t('Sortare', 'Sort order')} value={sort} onChange={e => { setSort(e.target.value); setPage(0); }}><option value="recent">{t('Cele mai recente', 'Newest first')}</option><option value="old">{t('Cele mai vechi', 'Oldest first')}</option><option value="category">{t('Categorie A–Z', 'Category A–Z')}</option><option value="amount">{t('Valoare descrescătoare', 'Highest value')}</option></FilterSelect>
        <label className="check"><input type="checkbox" checked={archived} onChange={e => { setArchived(e.target.checked); setPage(0); }} /> {t('Include arhivate', 'Include archived')}</label>
      </div>}
    {section==='trends'&&<section className="ac-finance-card ac-selection-chart" aria-labelledby="ac-selection-chart">
      <header><div><h3 id="ac-selection-chart">{t('Toate cheltuielile', 'All expenses')}</h3>
        <p>{t('Totalul costurilor înregistrate în selecție', 'Recorded costs in the current selection')}</p></div>
        <strong>{money(historyTotal)}</strong>
      </header>
      <ExpenseStepChart key={range + ':' + vehicle + ':' + group + ':' + category} selection={selection} en={en} locale={locale} money={money}/>
      <div className="ac-finance-toggle" role="group" aria-label={t('Perioada cheltuielilor','Expense period')}>
        {(['6','12','24','all','month','year'] as const).map((value,index)=><button key={value} type="button" aria-pressed={range===value} onClick={()=>{setRange(value);setPage(0);}}>
          {(en ? ['6M','1Y','2Y','All','Month','Year'] : ['6L','1A','2A','Tot','Luna','Anul'])[index]}
        </button>)}
      </div>
    </section>}
    {section==='summary'&&<div className="sig-finance-summary"><section className="rg-finance-snapshot">
      <header><span>{t('Total în selecție','Selection total')}</span><strong>{historyKnown.length?money(historyTotal):'—'}</strong>
        <small>{historyKnown.length} {t('costuri înregistrate','recorded costs')}</small></header>
      {!!historyKnown.length&&<div className="rg-finance-snapshot-breakdown">
        <SignatureDonut segments={segments} label={t('Categorii','Categories')} total={money(historyTotal)} format={money}/>
        <ul>{segments.filter(row=>row.amount>0).slice(0,3).map(row=><li key={row.key}><span><i style={{background:row.color}} aria-hidden="true"/>{categoryName(row.key)}</span><strong>{money(row.amount)}</strong></li>)}</ul>
      </div>}
    </section>
    <section className="ac-finance-kpis" aria-label={t('Rezumat financiar', 'Financial overview')}>
      {[
        [Wallet, t('Luna curentă', 'Current month'), report.monthKnown ? money(report.monthBani) : '—', t('Costuri înregistrate', 'Recorded costs')],
        [CalendarDays, t('Anul curent', 'Current year'), report.yearKnown ? money(report.yearBani) : '—', year],
        [BarChart3, t('Față de luna precedentă', 'Versus previous month'), report.monthKnown ? changeText(financialChange(report.monthBani, report.previousMonthBani)) : '—', report.previousMonthKnown ? money(report.previousMonthBani) : t('Fără înregistrări anterioare', 'No previous entries')],
        [Gauge, t('Cost mediu/km', 'Average cost/km'), data.premium && report.costPerKm != null ? money(report.costPerKm * 100) : '—', !data.premium ? 'Premium' : report.costPerKm == null ? t('Citiri insuficiente', 'Insufficient readings') : t('Estimare din citirile disponibile', 'Estimate from available readings')],
      ].map(([Icon, label, value, detail]) => {
        const MetricIcon = Icon as typeof Wallet;
        return <article key={String(label)} className="ac-finance-card"><MetricIcon size={18} aria-hidden="true" /><span>{String(label)}</span><strong>{String(value)}</strong><small>{String(detail)}</small></article>;
      })}
    </section></div>}
    {section==='trends'&&<section className="ac-finance-card ac-finance-chart">
        <header><div><h3>{t('Evoluția cheltuielilor', 'Expense trends')}</h3><p>{view === 'year' ? year + ' / ' + (y - 1) : month + ' / ' + prevMonth}</p></div>
          <div className="ac-finance-toggle">{(['month', 'year'] as const).map(value => <button key={value} type="button" aria-pressed={view === value} onClick={() => { setView(value); setRange(value); setPage(0); setPoint(null); }}>{value === 'month' ? t('Lunar', 'Monthly') : t('Anual', 'Annual')}</button>)}</div>
        </header>
        {data.premium ? <>
          <SignaturePlot accent="cost" mode="bar" zeroBaseline
            points={chart.map(row=>({key:row.label,label:row.label,value:row.current.known?row.current.bani:null,
              reference:row.previous.known?row.previous.bani:null,detail:!row.current.known?details(row.current):undefined}))}
            selectedIndex={point??(view==='year'?m-1:Number(today.slice(-2))-1)} onSelect={setPoint}
            title={t('Comparație cheltuieli','Expense comparison')} selectLabel={t('Alege perioada comparată','Choose comparison period')}
            empty={t('Nicio sumă înregistrată pentru comparație.','No recorded amounts to compare.')}
            referenceLabel={t('Perioada comparată','Comparison period')} format={money}/>
          <small>{t('Comparație cu perioada precedentă completă. Lipsa înregistrărilor nu confirmă lipsa cheltuielilor.','Compared with the previous full period. Missing records do not confirm zero spending.')}</small>
        </> : <p>{t('Graficele comparative sunt disponibile în Premium.', 'Comparison charts are available in Premium.')}</p>}
      </section>}
      {section==='budgets' && <>
        {process.env.NEXT_PUBLIC_AUTOCARE_SIGNATURE_232==='1' && data.premium && budgetCar &&
          <MoneySavings key={data.profile.userId+':'+budgetCar.id} vehicleId={budgetCar.id} money={money} preview={preview}/>}
        {process.env.NEXT_PUBLIC_AUTOCARE_SIGNATURE_231 === '1' && data.premium && budgetCar && <label>
          {t('Categorie pentru buget', 'Budget category')}
          <FilterSelect value={budgetCategory} onChange={event=>setBudgetCategory(event.target.value as FinanceGroup | '')}>
            <option value="">{t('Toate cheltuielile','All expenses')}</option>
            {financeGroups.map(group=><option key={group} value={group}>{groups[group]}</option>)}
          </FilterSelect>
        </label>}
        {!budgetCategory ? <FinanceBudget key={budgetCar?.id ?? 'empty'} vehicle={budgetCar} accountId={data.profile.userId}
          amount={budgetCar ? data.financeBudgets[budgetCar.id] ?? null : null} used={budgetUsage} premium={data.premium}
          preview={preview} money={money} onRefresh={onRefresh} /> :
          categoryBudget?.key === categoryBudgetUrl || preview ? categoryBudget?.error ?
            <p role="alert">{t('Bugetul nu a putut fi încărcat.', 'The budget could not be loaded.')}</p> :
            <FinanceBudget key={categoryBudgetUrl} endpoint={categoryBudgetUrl} category={groups[budgetCategory]} vehicle={budgetCar}
              accountId={data.profile.userId} amount={categoryBudget?.amountBani ?? null}
              used={financeOverview(data.records,today,budgetCar?.id).categories('month').find(row=>row.group===budgetCategory)?.bani ?? 0}
              premium={data.premium} preview={preview} money={money}
              onRefresh={async amountBani=>{setCategoryBudget({key:categoryBudgetUrl,amountBani});}}/> :
            <p role="status">{t('Se încarcă bugetul…','Loading budget…')}</p>}
        {extended && data.premium && budgetHistory.length>0&&<section className="ac-finance-card">
          <h3>{t('Cheltuieli și buget','Spending and budget')}</h3>
          <p>{t('Ultimele șase luni încheiate. Linia de referință arată limita configurată acum.','Last six completed months. The reference line shows the currently configured limit.')}</p>
          <SignaturePlot accent="cost" mode="bar" zeroBaseline
            points={budgetHistory.map(item=>({key:item.period,label:shortMonth.format(new Date(item.period+'-01T12:00:00Z')),
              value:item.bani,reference:budgetReference,
              detail:item.incomplete?t('Lună cu sume necompletate','Month with incomplete amounts'):undefined}))}
            selectedIndex={budgetPoint??budgetHistory.length-1} onSelect={setBudgetPoint}
            title={t('Evoluția bugetului','Budget trend')} selectLabel={t('Alege luna','Choose month')}
            empty={t('Nicio lună cu sume complete.','No months with complete amounts.')}
            referenceLabel={t('Bugetul configurat acum','Current configured budget')} format={money}/>
        </section>}
      </>}

      {section === 'summary' && projection && <section className="ac-finance-card rg-money-projection" aria-label="AutoCare Money">
      <header><span><BarChart3 size={20} aria-hidden="true"/> AutoCare Money</span><h3>{t('Estimarea cheltuielilor', 'Spending projection')}</h3></header>
      {projection.measuredMonths >= 3 ? <>
        <dl>{projection.horizons.map(({ months, bani }) => <div key={months}>
          <dt>{months} {t('luni', 'months')}</dt>
          <dd>{bani === null ? '—' : money(bani)}</dd>
        </div>)}</dl>
        <p>{t('Estimare bazată pe', 'Projection based on')} {projection.measuredMonths} {t(
          'luni încheiate cu costuri înregistrate. Nu include schimbări de preț sau costuri viitoare planificate.',
          'completed months with recorded costs. It excludes price changes and planned future costs.')}</p>
      </> : <p>{t('Sunt necesare cel puțin trei luni încheiate cu costuri înregistrate în ultimele șase luni.',
        'At least three completed months with recorded costs in the last six months are required.')}</p>}
    </section>}
    {section==='summary' && process.env.NEXT_PUBLIC_AUTOCARE_SIGNATURE_231 === '1' && data.premium &&
      <MoneyVehicleComparison cars={active} rows={data.records} today={today} accountId={data.profile.userId} preview={preview} money={money}/>}
    {section==='summary'&&<section className="ac-finance-card ac-finance-ai"><Sparkles size={22} /><h3>AutoCare AI Finance</h3><p>{t('Compară perioade, verifică unde se duc costurile și explorează sugestii pentru vehiculul ales.', 'Compare periods, review spending and explore suggestions for the selected vehicle.')}</p>
          {data.premium&&<div className="ac-finance-signals">{!projection && <p><strong>{t('Estimare lunară','Monthly estimate')}</strong><br/>{signals.forecastBani==null?t('Sunt necesare cel puțin 3 luni încheiate cu costuri înregistrate.','At least 3 completed months with recorded costs are required.'):money(signals.forecastBani)+' · '+t('medie din ','average of ')+signals.measuredMonths+t(' luni înregistrate; estimare, nu cost garantat.',' recorded months; estimate, not a guaranteed cost.')}</p>}{signals.unusual.length>0&&<p role="status">{t('De verificat: ','Review: ')}{signals.unusual.length} {t('cheltuieli de cel puțin 3× mediana anului.','expenses at least 3× the annual median.')}</p>}</div>}
          <button type="button" className="primary" disabled={!budgetCar} onClick={() => budgetCar && onAi(budgetCar.id)}>{t('Deschide analiza', 'Open analysis')} <ArrowUpRight size={15} /></button>
        </section>}
    {section==='categories'&&data.premium&&<section className="ac-finance-categories ac-finance-card" aria-labelledby="ac-category-title">
      <h3 id="ac-category-title" className="ac-category-heading">{t('Cheltuieli pe categorii','Expenses by category')}</h3>
      <SignatureDonut segments={segments} label={t('Total selecție','Selection total')} total={historyKnown.length?money(historyTotal):'—'} format={money}/>
      {selection.categories.length ? <ul className="ac-category-list">
        {selection.categories.map(item => {
          const Icon = categoryIcons[financeGroup({category:item.name,kind:item.kind})];
          const share = historyTotal > 0 ? item.bani / historyTotal : 0;
          return <li key={item.name} style={{'--category-color': categoryColor(item.name)} as React.CSSProperties}>
            <div className="ac-category-label"><Icon size={18} aria-hidden="true"/><span>{categoryName(item.name)}</span></div>
            <strong>{money(item.bani).replaceAll("\u00a0"," ")}</strong>
            <progress max={1} value={share} aria-label={categoryName(item.name)}/>
            <small>{share > 0 && share < .0001 ? '<'+percentage.format(.0001) : percentage.format(share)}</small>
          </li>;
        })}
      </ul> : <p>{t('Nu există cheltuieli cunoscute în selecție.','There are no known expenses in this selection.')}</p>}
    </section>}
    {section==='transactions'&&<section className="ac-finance-card ac-finance-history" aria-labelledby="ac-finance-history">
      <header><div><h3 id="ac-finance-history">{t('Istoric cheltuieli', 'Expense history')}</h3></div>
        <div className="ac-finance-toggle">{data.premium ? <><button type="button" disabled={preview} onClick={()=>setReportPreview({url:exportUrl('pdf')+'&view=1',name:t('Situația cheltuielilor','Expense report'),mime:'application/pdf',nativeShare:true,downloadName:'autocare-situatia-cheltuielilor.pdf'})}>{t('Previzualizează raportul','Preview report')}</button><button type="button" disabled={preview||reportSaving} onClick={()=>void saveExpenseReport('pdf')}><Download size={15}/>{reportSaving?t('Se generează…','Generating…'):t('Descarcă PDF','Download PDF')}</button>{!preview&&<button type="button" disabled={reportSaving} onClick={()=>void saveExpenseReport('csv')}>CSV</button>}</> : <a className="button" href="/cont?tab=Premium">{t('Export Premium', 'Premium export')}</a>}</div>
      </header>
      <div className="ac-ledger-summary">{[
        [t('Total selecție','Selection total'), money(historyTotal)],
        [t('Costuri cunoscute','Known costs'), String(historyKnown.length)],
        [t('Medie / cheltuială','Average / expense'), historyKnown.length ? money(historyTotal/historyKnown.length) : '—'],
        [t('Cea mai mare cheltuială','Largest expense'), historyKnown.length ? money(Math.max(...historyKnown.map(row=>row.amountBani))) : '—'],
      ].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>

      {rows.length ? <table className="ac-finance-table"><thead><tr>{[
        t('Data', 'Date'), t('Vehicul', 'Vehicle'), t('Categorie', 'Category'), t('Descriere', 'Description'),
        t('Valoare', 'Amount'), t('Kilometraj', 'Mileage'), t('Documente', 'Documents'), t('Acțiuni', 'Actions'),
      ].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>
        {rows.slice(visiblePage * pageSize, (visiblePage + 1) * pageSize).map(row => <tr key={row.id}>
          <td data-label={t('Data', 'Date')}>{date(row.date)}</td>
          <td data-label={t('Vehicul', 'Vehicle')} data-user-content>{vehicleNames.get(row.vehicleId) ?? '—'}</td>
          <td data-label={t('Categorie', 'Category')}><span className="ac-category-badge">{groups[financeGroup(row)]}</span></td>
          <td data-label={t('Descriere', 'Description')} data-user-content>{row.title}{row.cancelled && <small> · {t('Arhivată', 'Archived')}</small>}</td>
          <td data-label={t('Valoare', 'Amount')}><strong>{row.amountKnown === false ? '—' : money(row.amountBani)}</strong></td>
          <td data-label={t('Kilometraj', 'Mileage')}>{row.odometer == null ? '—' : row.odometer.toLocaleString(locale) + ' km'}</td>
          <td data-label={t('Documente', 'Documents')}>{byRecord.has(row.id) ? byRecord.get(row.id)!.map(file => <span key={file.id} className="ac-file-actions"><DocumentActions file={file} compact/></span>) : '—'}</td>
          <td data-label={t('Acțiuni', 'Actions')}><ActionMenu label={t('Acțiuni pentru ','Actions for ')+row.title}><button type="button" onClick={() => onEdit(row)}>{t('Editează', 'Edit')}</button><button type="button" onClick={() => row.cancelled ? onRestore(row) : onArchive(row)}>{row.cancelled ? t('Restaurează','Restore') : t('Arhivează', 'Archive')}</button>{onDelete&&<button className="ac-action-danger" onClick={()=>onDelete(row)}>{t('Șterge definitiv','Delete permanently')}</button>}</ActionMenu></td>
        </tr>)}
      </tbody></table> : <p role="status">{t('Nu există cheltuieli care să corespundă selecției.', 'No expenses match the selection.')}</p>}
      {pages > 1 && <nav className="ac-finance-toggle" aria-label={t('Pagini istoric', 'Expense history pages')}><button type="button" disabled={!visiblePage} onClick={() => setPage(visiblePage - 1)}>{t('Anterior', 'Previous')}</button><span>{visiblePage + 1} / {pages}</span><button type="button" disabled={visiblePage + 1 >= pages} onClick={() => setPage(visiblePage + 1)}>{t('Următor', 'Next')}</button></nav>}
    </section>}
  </div>;
}

function FinanceBudget({ vehicle, accountId, amount, used, premium, preview, money, onRefresh, endpoint='/api/v1/finance/budget', category }: {
  endpoint?:string; category?:string;
  vehicle?: Data['vehicles'][number]; accountId: string; amount: number | null; used: number; premium: boolean; preview: boolean;
  money: (bani: number) => string; onRefresh: (amountBani:number|null) => Promise<void>;
}) {
  const en = useApplicationLanguage() === 'en';
  const t = (ro: string, english: string) => en ? english : ro;
  const initial = amount == null ? '' : (amount / 100).toFixed(2);
  const [value, setValue] = useState(initial);
  const [open, setOpen] = useState(false);
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const state = amount ? budgetState(amount, used) : null;
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!vehicle || preview || inFlight.current) return;
    inFlight.current = true;
    setPending(true); setMessage(''); setError(false);
    try {
      const amountBani = value === '' ? null : Math.round(Number(value) * 100);
      const response = await fetch(endpoint, {
        method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-AutoCare-Account':accountId },
        body: JSON.stringify({ vehicleId: vehicle.id, amountBani }),
      });
      if (!response.ok) throw Error((await response.json()).error);
      await onRefresh(amountBani);
      setOpen(false);
      setMessage(t('Bugetul a fost actualizat.', 'Budget updated.'));
    } catch (cause) { setError(true); setMessage((cause as Error).message); }
    finally { inFlight.current = false; setPending(false); }
  }
  async function close() {
    if (inFlight.current) return;
    if (value !== initial && !await requestConfirmation(t('Renunți la modificările bugetului?', 'Discard changes to the budget?'))) return;
    setOpen(false); setMessage(''); setError(false);
  }
  return <section className="ac-finance-card ac-finance-budget">
    <h3>{t('Buget lunar', 'Monthly budget')}{category && ' · '+category}</h3>
    {vehicle && <p data-user-content>{vehicle.brand} {vehicle.model} · {vehicle.plate}</p>}
    {!premium ? <p>{t('Bugetele pe vehicul sunt disponibile în Premium.', 'Vehicle budgets are available in Premium.')}</p> : vehicle && <>
      {state && <><strong>{money(used)} / {money(amount!)}</strong>
        <progress max={100} value={Math.min(100, state.percent)} aria-label={t('Buget consumat', 'Budget used')} />
        <p>{state.remaining < 0 ? t('Depășit cu ', 'Over by ') : t('Rămas ', 'Remaining ')}{money(Math.abs(state.remaining))} · {state.percent.toFixed(0)}%</p>
        {!!state.threshold && <p className="ac-finance-budget-alert" role="status">{t('Prag atins', 'Threshold reached')} · {state.threshold}%</p>}
      </>}
      <button type="button" disabled={preview || pending} onClick={() => {
        setValue(initial); setMessage(''); setError(false); setOpen(true);
      }}>{amount == null ? t('Configurează bugetul', 'Set budget') : t('Editează bugetul', 'Edit budget')}</button>
      {open && <SignatureDialog title={t('Buget lunar', 'Monthly budget')} compact icon={Wallet} busy={pending} onClose={() => void close()}>
        <form className="sf-form" aria-busy={pending} onSubmit={save}>
          <div className="sf-body">
            <SignatureGroup title={t('Limită de cheltuieli', 'Spending limit')} icon={Wallet}>
              <p data-user-content>{vehicle.brand} {vehicle.model} · {vehicle.plate}</p>
              <label>{t('Limită lunară (RON)', 'Monthly limit (RON)')}<input type="number" inputMode="decimal" min=".01" max="1000000" step=".01" value={value} onChange={e => setValue(e.target.value)} placeholder="—" /></label>
              {amount != null && <small>{t('Golește suma și confirmă pentru a elimina limita.', 'Clear the amount and confirm to remove the limit.')}</small>}
              {error && message && <p className="sf-error" role="alert">{message}</p>}
            </SignatureGroup>
          </div>
          <SignatureActions onCancel={() => void close()} busy={pending} disabled={value === '' && amount == null} label={value ? t('Salvează bugetul', 'Save budget') : t('Elimină limita', 'Remove limit')}/>
        </form>
      </SignatureDialog>}
      {!open && message && <p role={error ? 'alert' : 'status'}>{message}</p>}
    </>}
  </section>;
}
