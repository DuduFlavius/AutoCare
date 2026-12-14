'use client';

import {useState} from 'react';
import {ArrowUpRight, ChartNoAxesCombined, ChevronDown} from 'lucide-react';
import {expenseSelection} from '@/lib/finance-selection';
import type {FinanceEntry} from '@/lib/finance-overview';
import {translateApplicationCopy} from '@/lib/application-language';
import {useApplicationLanguage, useApplicationLocale} from '../application-locale';
import {ExpenseStepChart} from './expense-step-chart';
import {SignatureDonut} from './signature-plot';

const colors = ['var(--brand-petrol)', '#438cb1', '#986aa2', '#a37930', '#778f46', '#6375af'];
type Period = '6' | '12' | 'all';

function rangeStart(today: string, months: number) {
  const [year, month] = today.split('-').map(Number);
  return new Date(Date.UTC(year, month - months, 1)).toISOString().slice(0, 10);
}

export function HomeExpenses({entries, today, money, onOpen, exchangeNote}: {
  entries: FinanceEntry[];
  today: string;
  money: (bani: number) => string;
  onOpen: () => void;
  exchangeNote: string;
}) {
  const locale = useApplicationLocale();
  const en = useApplicationLanguage() === 'en';
  const t = (ro: string, english: string) => en ? english : ro;
  const recentFrom = rangeStart(today, 6);
  const recent = expenseSelection(entries, today, recentFrom);
  const [picked, setPicked] = useState<Period>();
  const period = picked ?? (recent.known.length ? '6' : 'all');
  const current = period === '6' ? recent : expenseSelection(entries, today, period === '12' ? rangeStart(today, 12) : undefined);
  const positive = current.categories.filter(row => row.bani > 0);
  const listed = positive.slice(0, 5);
  const remaining = positive.slice(5).reduce((sum, row) => sum + row.bani, 0);
  const segments = [
    ...listed.map((row, i) => ({key: 'category:' + row.name, label: translateApplicationCopy(row.name, en ? 'en' : 'ro'), amount: row.bani, color: colors[i]})),
    ...(remaining ? [{key: 'remaining', label: t('Restul categoriilor', 'Other categories'), amount: remaining, color: colors[5]}] : []),
  ];
  const distributionTotal = segments.reduce((sum, row) => sum + row.amount, 0);
  const periods = [
    ['6', t('6 luni', '6 months')], ['12', t('12 luni', '12 months')], ['all', t('Tot', 'All time')],
  ] as const;

  return <>
    <section className="rg-home-insights rg-home-expenses" aria-labelledby="home-expenses-title">
      <header className="rg-home-expenses-header">
        <div className="rg-home-expenses-title">
          <span><ChartNoAxesCombined size={19} aria-hidden="true"/></span>
          <h2 id="home-expenses-title">{t('Cheltuielile', 'Expenses')}</h2>
        </div>
        <button type="button" onClick={onOpen}>{t('Vezi cheltuielile', 'View expenses')}<ArrowUpRight size={16}/></button>
      </header>
      <div className="rg-home-expense-summary">
        <div>
          <span>{t('Total în perioada aleasă', 'Total for selected period')}</span>
          <strong aria-live="polite" aria-atomic="true">{current.known.length ? money(current.total) : '—'}</strong>
        </div>
        <div className="rg-home-expense-periods" role="group" aria-label={t('Perioada cheltuielilor', 'Expense period')}>
          {periods.map(([id, label]) => <button key={id} type="button" aria-pressed={period === id} onClick={() => setPicked(id)}>{label}</button>)}
        </div>
      </div>
      <ExpenseStepChart key={period + ':' + current.start + ':' + current.end} selection={current} en={en} locale={locale} money={money} compact/>
      {exchangeNote && <small>{exchangeNote}</small>}
    </section>
    <details className="rg-home-distribution">
      <summary>{t('Distribuția cheltuielilor', 'Expense breakdown')}<ChevronDown size={18} aria-hidden="true"/></summary>
      {segments.length > 0 ? <div className="rg-home-donut">
        <SignatureDonut segments={segments} label={t('Pe categorii', 'By category')} total={money(distributionTotal).replace(/[\u00a0\u202f]/g, ' ')}/>
        <ul>{segments.map(item => <li key={item.key}><i aria-hidden="true" style={{background:item.color}}/><span>{item.label}</span><strong>{Math.round(item.amount / distributionTotal * 100)}%</strong></li>)}</ul>
      </div> : <p>{t('Distribuția va apărea după ce înregistrezi cheltuieli în perioada aleasă.', 'The breakdown will appear after you record expenses in the selected period.')}</p>}
    </details>
  </>;
}
