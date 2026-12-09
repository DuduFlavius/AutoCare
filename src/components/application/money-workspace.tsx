'use client';
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, BarChart3, Gauge, Sparkles, Wallet } from 'lucide-react';
import { moneyEnabled, moneyExtended } from '@/lib/premium-release-flags';
import { budgetState, financeClosedMonths, financeCostProjection, financeGroup, financeGroups, financeOverview, financeSignals, type FinanceGroup } from '@/lib/finance-overview';
import { FilterSelect } from '../filter-select';
import { requestConfirmation } from '../premium-dialogs';
import { SignatureActions, SignatureDialog, SignatureGroup } from '../signature-form';
import { useApplicationLanguage, useApplicationLocale } from '../application-locale';
import { SignatureDonut, SignaturePlot } from './signature-plot';
import MoneySavings from './money-savings';
import MoneyVehicleComparison from './money-vehicle-comparison';
import { ronBaniFromEuroCents, type DisplayCurrency, type ExchangeRate } from '@/lib/exchange-rate';
import type { dashboard } from '@/lib/service';
import './finance-center.css';
import './premium-workspaces.css';

type Data = Awaited<ReturnType<typeof dashboard>>;

export function MoneyWorkspace({ data, today, primaryId, preview, money, currency, rate, onAi, onRefresh }: {
  data: Data; today: string; primaryId: string; preview: boolean; money: (bani: number) => string;
  currency:DisplayCurrency; rate:ExchangeRate|null;
  onAi: (vehicleId: string) => void; onRefresh: () => Promise<void>;
}) {
  const en = useApplicationLanguage() === 'en';
  const locale = useApplicationLocale();
  const t = (ro: string, english: string) => en ? english : ro;
  const groups: Record<FinanceGroup, string> = {
    Combustibil: t('Combustibil', 'Fuel'), Service: 'Service', Frâne: t('Frâne', 'Brakes'), RCA: 'RCA', ITP: 'ITP',
    Anvelope: t('Anvelope', 'Tyres'), Distribuție: t('Distribuție', 'Timing system'), 'Alte cheltuieli': t('Alte cheltuieli', 'Other expenses'),
  };

  const [section,setSection]=useState<'summary'|'budgets'|'savings'>('summary');
  const [vehicle,setVehicle]=useState('');
  const [budgetCategory,setBudgetCategory]=useState<FinanceGroup | ''>('');
  const [categoryBudget,setCategoryBudget]=useState<{key:string;amountBani:number|null;error?:boolean}>();
  const report = useMemo(() => financeOverview(data.records, today, vehicle), [data.records, today, vehicle]);
  const signals = useMemo(()=>financeSignals(data.records,today,vehicle),[data.records,today,vehicle]);
  const projectionsEnabled = data.premium && moneyEnabled();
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
  const [period,setPeriod]=useState<'month'|'year'>('year');
  const [budgetPoint,setBudgetPoint]=useState<number|null>(null);
  const extended=moneyExtended();
  const budgetReference=budgetCategory ? categoryBudget?.key===categoryBudgetUrl ? categoryBudget.amountBani:null
    : budgetCar ? data.financeBudgets[budgetCar.id] ?? null : null;
  const budgetHistory=extended&&section==='budgets'&&budgetCar ?
    financeClosedMonths(budgetCategory ? data.records.filter(row=>financeGroup(row)===budgetCategory) : data.records,today,budgetCar.id) : [];
  const shortMonth=new Intl.DateTimeFormat(locale,{month:'short',timeZone:'UTC'});

  const categories=report.categories(period).filter(row=>row.bani>0);
  const colors=['#146780','#41a3b6','#567cb0','#8079a4','#7795a0','#237485'];
  const trend=useMemo(()=>financeClosedMonths(data.records,today,vehicle),[data.records,today,vehicle]);
  const categoryTotal=categories.reduce((total,row)=>total+row.bani,0);
  const segments=categories.map((row,index)=>({key:row.group,label:groups[row.group],amount:row.bani,color:colors[index % colors.length]}));

  return <div className="ac-money-page signature-finance ac-premium-workspace" data-workspace-ui>
    <div className="rg-s35-money-control">
      <label><Wallet size={15}/>{t('Vehicul','Vehicle')}<FilterSelect value={vehicle} onChange={event=>{setVehicle(event.target.value);setBudgetPoint(null);}}>
        {section==='summary'&&<option value="">{t('Toate vehiculele','All vehicles')}</option>}
        {active.map(car=><option key={car.id} value={car.id}>{car.brand} {car.model} · {car.plate}</option>)}
      </FilterSelect></label>
    <nav className="rg-s35-segmented" aria-label="AutoCare Money">
      {([['summary',t('Situație financiară','Financial overview')],['budgets',t('Bugete','Budgets')],['savings',t('Economii și obiective','Savings and goals')]] as const).map(([id,label])=><button type="button" key={id} aria-pressed={section===id} onClick={()=>{
        setSection(id);
        if(id!=='summary'&&!vehicle) setVehicle(budgetCar?.id??'');
      }}>{label}</button>)}
    </nav></div>
    {section==='summary'&&<div className="rg-s35-money-grid">
      <section className="rg-s35-money-headline">
        <Wallet size={23} aria-hidden="true"/>
        <div><span>{t('Cheltuieli luna aceasta','Spending this month')}</span><strong>{report.monthKnown?money(report.monthBani):'—'}</strong></div>
        <dl><div><dt>{t('Anul curent','Current year')}</dt><dd>{report.yearKnown?money(report.yearBani):'—'}</dd></div>
          <div><dt><Gauge size={16}/> {t('Cost mediu/km','Average cost/km')}</dt><dd>{report.costPerKm==null?'—':money(report.costPerKm*100)}</dd></div></dl>
      </section>
      <section className="rg-s35-money-trend">
        <h3>{t('Evoluția cheltuielilor','Spending trend')}</h3>
        <p>{t('Ultimele șase luni încheiate','Last six completed months')}</p>
        <SignaturePlot accent="cost" mode="bar" zeroBaseline roundedAxis compact
          points={trend.map(item=>({key:item.period,label:shortMonth.format(new Date(item.period+'-01T12:00:00Z')),value:item.bani}))}
          title={t('Evoluția cheltuielilor','Spending trend')} selectLabel={t('Alege luna','Choose month')}
          empty={t('Nu există încă luni cu cheltuieli complete.','There are no completed months with recorded spending.')} format={money}/>
      </section>
      <section className="rg-s35-money-split">
        <header><h3>{t('Distribuția cheltuielilor','Spending breakdown')}</h3>
          <div className="rg-s35-segmented" role="group" aria-label={t('Perioadă','Period')}>{(['month','year'] as const).map(item=><button type="button" key={item} aria-pressed={period===item} onClick={()=>setPeriod(item)}>{item==='month'?t('Lună','Month'):t('An','Year')}</button>)}</div>
        </header>
        {segments.length>0?<div className="rg-s35-money-breakdown">
          <SignatureDonut key={period+':'+vehicle} segments={segments} label={t('Total','Total')} total={money(period==='month'?report.monthBani:report.yearBani)} format={money}/>
          <ul>{segments.map(segment=><li key={segment.key}><i aria-hidden="true" style={{background:segment.color}}/><span>{segment.label}</span><b>{money(segment.amount)}</b><progress max={categoryTotal} value={segment.amount} aria-label={segment.label}/></li>)}</ul>
        </div>:<p role="status">{t('Nu există cheltuieli înregistrate în perioada selectată.','There is no recorded spending for this period.')}</p>}
      </section>
    </div>}
    {section==='savings' && budgetCar && <MoneySavings key={data.profile.userId+':'+budgetCar.id} vehicleId={budgetCar.id} accountId={data.profile.userId} money={money} currency={currency} rate={rate} preview={preview}/>}
    {section!=='summary'&&!budgetCar&&<p role="status">{t('Adaugă un vehicul activ pentru a începe.','Add an active vehicle to get started.')}</p>}
      {section==='budgets' && budgetCar && <>
        {moneyEnabled() && data.premium && budgetCar && <label>
          {t('Categorie pentru buget', 'Budget category')}
          <FilterSelect value={budgetCategory} onChange={event=>setBudgetCategory(event.target.value as FinanceGroup | '')}>
            <option value="">{t('Toate cheltuielile','All expenses')}</option>
            {financeGroups.map(group=><option key={group} value={group}>{groups[group]}</option>)}
          </FilterSelect>
        </label>}
        {!budgetCategory ? <FinanceBudget key={budgetCar?.id ?? 'empty'} vehicle={budgetCar} accountId={data.profile.userId}
          amount={budgetCar ? data.financeBudgets[budgetCar.id] ?? null : null} used={budgetUsage} premium={data.premium}
          preview={preview} money={money} currency={currency} rate={rate} onRefresh={onRefresh} /> :
          categoryBudget?.key === categoryBudgetUrl || preview ? categoryBudget?.error ?
            <p role="alert">{t('Bugetul nu a putut fi încărcat.', 'The budget could not be loaded.')}</p> :
            <FinanceBudget key={categoryBudgetUrl} endpoint={categoryBudgetUrl} category={groups[budgetCategory]} vehicle={budgetCar}
              accountId={data.profile.userId} amount={categoryBudget?.amountBani ?? null}
              used={financeOverview(data.records,today,budgetCar?.id).categories('month').find(row=>row.group===budgetCategory)?.bani ?? 0}
              premium={data.premium} preview={preview} money={money} currency={currency} rate={rate}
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
      <header><h3><BarChart3 size={18} aria-hidden="true"/> {t('Estimarea cheltuielilor', 'Spending projection')}</h3></header>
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
    {section==='summary' && moneyEnabled() && data.premium &&
      <MoneyVehicleComparison cars={active} rows={data.records} today={today} accountId={data.profile.userId} preview={preview} money={money}/>}
    {section==='summary'&&<section className="ac-finance-card ac-finance-ai"><Sparkles size={22} /><h3>{t('Recomandări financiare','Financial recommendations')}</h3><p>{t('Compară perioade, verifică unde se duc costurile și explorează sugestii pentru vehiculul ales.', 'Compare periods, review spending and explore suggestions for the selected vehicle.')}</p>
          {data.premium&&<div className="ac-finance-signals">{!projection && <p><strong>{t('Estimare lunară','Monthly estimate')}</strong><br/>{signals.forecastBani==null?t('Sunt necesare cel puțin 3 luni încheiate cu costuri înregistrate.','At least 3 completed months with recorded costs are required.'):money(signals.forecastBani)+' · '+t('medie din ','average of ')+signals.measuredMonths+t(' luni înregistrate; estimare, nu cost garantat.',' recorded months; estimate, not a guaranteed cost.')}</p>}{signals.unusual.length>0&&<p role="status">{t('De verificat: ','Review: ')}{signals.unusual.length} {t('cheltuieli de cel puțin 3× mediana anului.','expenses at least 3× the annual median.')}</p>}</div>}
          <button type="button" className="primary" disabled={!budgetCar} onClick={() => budgetCar && onAi(budgetCar.id)}>{t('Deschide analiza', 'Open analysis')} <ArrowUpRight size={15} /></button>
        </section>}
  </div>;
}

function FinanceBudget({ vehicle, accountId, amount, used, premium, preview, money, currency, rate, onRefresh, endpoint='/api/v1/finance/budget', category }: {
  endpoint?:string; category?:string;
  vehicle?: Data['vehicles'][number]; accountId: string; amount: number | null; used: number; premium: boolean; preview: boolean;
  money: (bani: number) => string; currency:DisplayCurrency; rate:ExchangeRate|null; onRefresh: (amountBani:number|null) => Promise<void>;
}) {
  const en = useApplicationLanguage() === 'en';
  const t = (ro: string, english: string) => en ? english : ro;
  const exchange=currency==='EUR'?rate:null;
  const inputCurrency=exchange?'EUR':'RON';
  const initial = amount == null ? '' : (amount / 100 / (exchange?Number(exchange.ronPerEuro):1)).toFixed(2);
  const inputMax=exchange?Math.floor(100_000_000/Number(exchange.ronPerEuro))/100:1_000_000;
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
      const cents=Math.round(Number(value)*100);
      const amountBani=value===''?null:amount!==null&&Number(value)===Number(initial)?amount:
        exchange?ronBaniFromEuroCents(cents,exchange):cents;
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
              <label>{t('Limită lunară', 'Monthly limit')} ({inputCurrency})<input type="number" inputMode="decimal" min=".01" max={inputMax} step=".01" value={value} onChange={e => setValue(e.target.value)} placeholder="—" /></label>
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
