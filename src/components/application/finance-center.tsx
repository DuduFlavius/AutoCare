'use client';

import { moneyEnabled } from '@/lib/premium-release-flags';
import {DocumentPreview} from '../document-preview';
import {documentDownloadError,downloadDocument} from '@/lib/document-download-client';
import {ActionMenu} from '../action-menu';
import {FilterSelect} from '../filter-select';
import {DocumentActions} from '../document-actions';

import { SignatureDonut, SignaturePlot } from './signature-plot';
import { expenseSelection } from '@/lib/finance-selection';
import { translateApplicationCopy } from '@/lib/application-language';
import { useMemo, useState } from 'react';
import { ArrowUpRight, Download, Fuel, Wrench, ShieldCheck, CircleDot, Settings2, Files, Wallet } from 'lucide-react';
import { financeGroup, financeOverview, financialChange, type FinanceGroup } from '@/lib/finance-overview';
import { filterRecords } from '@/lib/record-filters';
import type { dashboard } from '@/lib/service';
import { useApplicationLanguage, useApplicationLocale } from '../application-locale';
import './finance-center.css';
import './premium-workspaces.css';

type Data = Awaited<ReturnType<typeof dashboard>>;
type Entry = Data['records'][number];
const pageSize = 8;
export function FinanceCenter({ data, today, preview, money, currency, onEdit, onArchive, onDelete, onRestore, onMoney }: {
  data: Data; today: string; preview: boolean; money: (bani: number) => string; currency: 'RON' | 'EUR';
  onDelete?: (row: Entry) => void; onEdit: (row: Entry) => void; onArchive: (row: Entry) => void; onRestore: (row: Entry) => void; onMoney: () => void;
}) {
  const en = useApplicationLanguage() === 'en';
  const locale = useApplicationLocale();
  const t = (ro: string, english: string) => en ? english : ro;
  const groups: Record<FinanceGroup, string> = {
    Combustibil: t('Combustibil', 'Fuel'), Service: 'Service', Frâne: t('Frâne', 'Brakes'), RCA: 'RCA', ITP: 'ITP',
    Anvelope: t('Anvelope', 'Tyres'), Distribuție: t('Distribuție', 'Timing system'), 'Alte cheltuieli': t('Alte cheltuieli', 'Other expenses'),
  };
  const [vehicle, setVehicle] = useState('');
  const [group, setGroup] = useState('');
  const [category, setCategory] = useState('');
  const [query, setQuery] = useState('');
  const [range, setRange] = useState('6');
  const [archived, setArchived] = useState(false);
  const [sort, setSort] = useState('recent');
  const [page, setPage] = useState(0);
  const [reportPreview,setReportPreview]=useState<import('../document-preview').PreviewSource|null>(null);
  const [reportSaving,setReportSaving]=useState(false);
  const [reportError,setReportError]=useState('');
  const [reportStatus,setReportStatus]=useState('');
  const [section,setSection]=useState<'overview'|'transactions'>('overview');
  const report = useMemo(() => financeOverview(data.records, today, vehicle), [data.records, today, vehicle]);
  const month = today.slice(0,7);
  const [y, m, d] = today.split('-').map(Number);
  const year = today.slice(0,4);
  const previousMonth = new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,7);
  const lastCurrentDay = new Date(Date.UTC(y,m,0)).getUTCDate();
  const lastPreviousDay = new Date(Date.UTC(y,m-1,0)).getUTCDate();
  const previousCutoff = previousMonth+'-'+String(d===lastCurrentDay?lastPreviousDay:Math.min(d,lastPreviousDay)).padStart(2,'0');
  const comparable = expenseSelection(filterRecords(report.entries.filter(row=>!group||financeGroup(row)===group),
    {q:query.trim(),category,archived:'active'}),today);
  const currentCosts=comparable.known.filter(row=>row.date!.startsWith(month));
  const previousCosts=comparable.known.filter(row=>row.date!.startsWith(previousMonth)&&row.date!<=previousCutoff);
  const monthBani=currentCosts.reduce((sum,row)=>sum+row.amountBani,0);
  const previousBani=previousCosts.reduce((sum,row)=>sum+row.amountBani,0);
  const change = currentCosts.length && previousCosts.length ? financialChange(monthBani,previousBani) : null;
  const changeText = change === null ? '—' : new Intl.NumberFormat(locale,{maximumFractionDigits:1,signDisplay:'exceptZero'}).format(change)+'%';
  const from = range === '6' || range === '12' || range === '24' ? new Date(Date.UTC(y,m-Number(range),1)).toISOString().slice(0,10) : range === 'month' ? month + '-01' : range === 'year' ? year + '-01-01' : undefined;
  const filters = { q: query.trim(), archived: archived ? 'all' : 'active', category, from, to: today } as const;
  const eligible = report.entries.filter(row => !group || financeGroup(row) === group);
  const ordered = eligible.sort((a, b) => sort === 'amount' ? Number(a.amountKnown === false) - Number(b.amountKnown === false) || b.amountBani - a.amountBani :
    sort === 'category' ? groups[financeGroup(a)].localeCompare(groups[financeGroup(b)], locale) : sort === 'old' ? (a.date || '9999').localeCompare(b.date || '9999') : (b.date || '').localeCompare(a.date || ''));
  const rows = filterRecords(ordered, filters);
  const selection = expenseSelection(rows, today, from);
  const monthlyTotals = new Map<string, number>();
  for (const row of selection.known) {
    const key=row.date!.slice(0,7);
    monthlyTotals.set(key,(monthlyTotals.get(key)??0)+row.amountBani);
  }
  const firstMonth = from?.slice(0,7) ?? [...monthlyTotals.keys()].sort()[0] ?? month;
  const [firstYear,firstNumber]=firstMonth.split('-').map(Number);
  const monthCount=Math.max(1,(y-firstYear)*12+m-firstNumber+1);
  // Keep the chart readable for long histories. The selected total and ledger retain every month.
  const chartCount=Math.min(24,monthCount);
  const monthFormat=new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'});
  const monthTick=new Intl.DateTimeFormat(locale,{month:'short',timeZone:'UTC'});
  const chart=Array.from({length:chartCount},(_,index)=>{
    const date=new Date(Date.UTC(y,m-chartCount+index,1));
    const key=date.toISOString().slice(0,7);
    return {key,label:monthFormat.format(date),tick:monthTick.format(date),value:monthlyTotals.get(key)??null};
  });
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
  const palette = ['#14677d','#528fa8','#8ca8ba','#5a6c96','#a79678','#b78370','#788c9a','#5a8d91'];
  const categoryColor = (name: string) => {
    let hash = 0;
    for (const char of name.normalize('NFC')) hash = (31 * hash + char.charCodeAt(0)) >>> 0;
    return palette[hash % palette.length];
  };
  const segments=selection.categories.map(item=>({key:item.name,label:categoryName(item.name),amount:item.bani,color:categoryColor(item.name)}));
  const date = (value: string | null) => value ? new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value + 'T12:00:00Z')) : '—';

  const visibleRows=rows.slice(visiblePage*pageSize,(visiblePage+1)*pageSize);
  const documentsFor=(row:Entry)=>byRecord.get(row.id)?.map(file=><span key={file.id} className="ac-file-actions"><DocumentActions file={file} compact/></span>)??'—';
  const actionsFor=(row:Entry)=><ActionMenu label={t('Acțiuni pentru ','Actions for ')+row.title}>
    <button type="button" onClick={()=>onEdit(row)}>{t('Editează','Edit')}</button>
    <button type="button" onClick={()=>row.cancelled?onRestore(row):onArchive(row)}>{row.cancelled?t('Restaurează','Restore'):t('Arhivează','Archive')}</button>
    {onDelete&&<button className="ac-action-danger" onClick={()=>onDelete(row)}>{t('Șterge definitiv','Delete permanently')}</button>}
  </ActionMenu>;

  return <div className="ac-finance signature-finance" data-workspace-ui>
    {reportStatus&&<p role="status">{reportStatus}</p>}
    {reportError&&<p role="alert">{reportError}</p>}
    {reportPreview&&<DocumentPreview source={reportPreview} onClose={()=>setReportPreview(null)}/>}
    <div className="ac-expense-controls">
      <nav className="signature-view-nav" aria-label={t('Secțiuni cheltuieli','Expense sections')}>
        <button type="button" aria-pressed={section==='overview'} onClick={()=>setSection('overview')}>{t('Prezentare','Overview')}</button>
        <button type="button" aria-pressed={section==='transactions'} onClick={()=>setSection('transactions')}>{t('Istoric și export','History and export')}</button>
      </nav>
      {moneyEnabled()&&data.premium&&<button type="button" className="ac-money-link" onClick={onMoney}>AutoCare Money <ArrowUpRight size={15}/></button>}
    </div>
    <div className="signature-finance-filters ac-expense-filters" aria-label={t('Filtre cheltuieli','Expense filters')}>
      <FilterSelect aria-label={t('Vehicul','Vehicle')} value={vehicle} onChange={event=>{setVehicle(event.target.value);setPage(0);}}>
        <option value="">{t('Toate vehiculele','All vehicles')}</option>{data.vehicles.map(car=><option key={car.id} value={car.id}>{car.brand} {car.model} · {car.plate}</option>)}
      </FilterSelect>
        <input type="search" maxLength={250} placeholder={t('Caută în cheltuieli…', 'Search expenses…')} aria-label={t('Caută cheltuieli', 'Search expenses')} value={query} onChange={e => { setQuery(e.target.value); setPage(0); }} />
        <FilterSelect aria-label={t('Categorie', 'Category')} value={category ? 'record:' + category : group} onChange={e => { const value = e.target.value; setCategory(value.startsWith('record:') ? value.slice(7) : ''); setGroup(value.startsWith('record:') ? '' : value); setPage(0); }}><option value="">{t('Toate categoriile', 'All categories')}</option>{Object.entries(groups).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          {[...new Set(report.entries.map(row => row.category))].sort((a,b) => a.localeCompare(b,locale)).map(name => <option key={name} value={'record:' + name}>{categoryName(name)}{name in groups ? ' · '+t('Subcategorie','Subcategory') : ''}</option>)}
        </FilterSelect>
        <FilterSelect aria-label={t('Perioadă', 'Period')} value={range} onChange={e => { setRange(e.target.value); setPage(0); }}><option value="6">{t('Ultimele 6 luni','Last 6 months')}</option><option value="12">{t('Ultimele 12 luni','Last 12 months')}</option><option value="24">{t('Ultimele 2 ani','Last 2 years')}</option><option value="all">{t('Tot istoricul', 'All history')}</option><option value="month">{t('Luna curentă', 'Current month')}</option><option value="year">{t('Anul curent', 'Current year')}</option></FilterSelect>
        {section==='transactions'&&<><FilterSelect aria-label={t('Sortare', 'Sort order')} value={sort} onChange={e => { setSort(e.target.value); setPage(0); }}><option value="recent">{t('Cele mai recente', 'Newest first')}</option><option value="old">{t('Cele mai vechi', 'Oldest first')}</option><option value="category">{t('Categorie A–Z', 'Category A–Z')}</option><option value="amount">{t('Valoare descrescătoare', 'Highest value')}</option></FilterSelect>
        <label className="check"><input type="checkbox" checked={archived} onChange={e => { setArchived(e.target.checked); setPage(0); }} /> {t('Include arhivate', 'Include archived')}</label></>}
      </div>
    {section==='overview'&&<>
      <div className="ac-premium-metrics">
        <article className="rg-premium-metric ac-metric-primary"><span>{t('Total în selecție','Selection total')}</span><strong>{historyKnown.length?money(historyTotal):'—'}</strong><small>{historyKnown.length} {t('costuri înregistrate','recorded costs')}</small></article>
        <article><span>{t('Luna curentă','Current month')}</span><strong>{currentCosts.length?money(monthBani):'—'}</strong></article>
        <article><span>{t('Față de luna precedentă','Versus previous month')}</span><strong>{changeText}</strong><small>{previousCosts.length?money(previousBani):t('Fără costuri cunoscute','No known costs')} · {t('până la','through')} {date(previousCutoff)}</small></article>
      </div>
    </>}
    {section==='overview'&&<div className="ac-expense-analytics">
      <section className="ac-finance-card ac-expense-chart">
        <h3>{t('Evoluția lunară','Monthly spending')}</h3>
        <p>{monthCount>24?t('Ultimele 24 de luni ale selecției','Last 24 months in the selection'):t('Cheltuieli înregistrate în perioada selectată','Recorded expenses for the selected period')}</p>
        {selection.known.length>0&&<small className="ac-expense-legend"><i/>{t('Cheltuieli efective','Actual expenses')}{chart.some(item=>item.value===null)&&<span>· {t('Lunile fără sume apar fără bară','Months with no amounts have no bar')}</span>}</small>}
        <div className="ac-expense-plot-scroll" tabIndex={chartCount>6?0:undefined} aria-label={t('Grafic lunar','Monthly chart')}>
          <div style={{minWidth:chartCount>6?chartCount*37+40:undefined}}>
            <SignaturePlot key={[vehicle,range,category,group,query].join(':')} points={chart} mode="bar" zeroBaseline roundedAxis accent="cost"
              axisTicks={chart.map((point,index)=>({label:point.tick,position:(index+.5)/chart.length}))}
              title={t('Cheltuieli lunare','Monthly expenses')} selectLabel={t('Alege luna','Choose month')}
              empty={t('Nu există sume în perioada aleasă.','There are no amounts in the selected period.')} format={money}/>
          </div>
        </div>
      </section>
    <section className="ac-finance-categories ac-finance-card" aria-labelledby="ac-category-title">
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
    </section></div>}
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

      {rows.length ? <>
      <ul className="ac-mobile-ledger" aria-label={t('Tranzacții','Transactions')}>
        {visibleRows.map(row=>{
          const group=financeGroup(row);
          const Icon=categoryIcons[group];
          const files=byRecord.get(row.id);
          return <li key={row.id}>
            <span className="ac-premium-icon"><Icon size={17} aria-hidden="true"/></span>
            <div className="ac-ledger-line">
              <strong data-user-content>{row.title}</strong>
              <small>{date(row.date)} · {groups[group]}{row.cancelled&&' · '+t('Arhivată','Archived')}</small>
            </div>
            <strong className="ac-ledger-value">{row.amountKnown===false?'—':money(row.amountBani)}</strong>
            <div className="ac-ledger-actions">{actionsFor(row)}</div>
            <details className="ac-ledger-details">
              <summary>{t('Detalii','Details')}</summary>
              <p data-user-content>{vehicleNames.get(row.vehicleId)??'—'}{row.odometer!=null?' · '+row.odometer.toLocaleString(locale)+' km':''}</p>
              {!!files?.length&&<div>{documentsFor(row)}</div>}
            </details>
          </li>;
        })}
      </ul>
      <table className="ac-finance-table"><thead><tr>{[
        t('Data', 'Date'), t('Vehicul', 'Vehicle'), t('Categorie', 'Category'), t('Descriere', 'Description'),
        t('Valoare', 'Amount'), t('Kilometraj', 'Mileage'), t('Documente', 'Documents'), t('Acțiuni', 'Actions'),
      ].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead><tbody>
        {visibleRows.map(row => <tr key={row.id}>
          <td data-label={t('Data', 'Date')}>{date(row.date)}</td>
          <td data-label={t('Vehicul', 'Vehicle')} data-user-content>{vehicleNames.get(row.vehicleId) ?? '—'}</td>
          <td data-label={t('Categorie', 'Category')}><span className="ac-category-badge">{groups[financeGroup(row)]}</span></td>
          <td data-label={t('Descriere', 'Description')} data-user-content>{row.title}{row.cancelled && <small> · {t('Arhivată', 'Archived')}</small>}</td>
          <td data-label={t('Valoare', 'Amount')}><strong>{row.amountKnown === false ? '—' : money(row.amountBani)}</strong></td>
          <td data-label={t('Kilometraj', 'Mileage')}>{row.odometer == null ? '—' : row.odometer.toLocaleString(locale) + ' km'}</td>
          <td data-label={t('Documente', 'Documents')}>{documentsFor(row)}</td>
          <td data-label={t('Acțiuni', 'Actions')}>{actionsFor(row)}</td>
        </tr>)}
      </tbody></table></> : <p role="status">{t('Nu există cheltuieli care să corespundă selecției.', 'No expenses match the selection.')}</p>}
      {pages > 1 && <nav className="ac-finance-toggle" aria-label={t('Pagini istoric', 'Expense history pages')}><button type="button" disabled={!visiblePage} onClick={() => setPage(visiblePage - 1)}>{t('Anterior', 'Previous')}</button><span>{visiblePage + 1} / {pages}</span><button type="button" disabled={visiblePage + 1 >= pages} onClick={() => setPage(visiblePage + 1)}>{t('Următor', 'Next')}</button></nav>}
    </section>}
  </div>;
}
