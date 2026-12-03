'use client';
import { useState } from 'react';
import { cumulativeAt, type expenseSelection } from '@/lib/finance-selection';
import { SignaturePlot } from './signature-plot';

type Selection = ReturnType<typeof expenseSelection>;

export function ExpenseStepChart({ selection, en, locale, money, compact = false }: {
  selection: Selection; en: boolean; locale: string; money: (bani: number) => string; compact?: boolean;
}) {
  const { start, end, changes, known } = selection;
  const [picked, setPicked] = useState<number | null>(null);
  const t = (ro: string, english: string) => en ? english : ro;
  const formatter=new Intl.DateTimeFormat(locale,{day:'numeric', month:'short', ...(end-start>365?{year:'numeric'}:{}), timeZone:'UTC'});
  const dates = [...new Set([start, ...changes.map(row => row.day), end])].sort((a,b)=>a-b);
  const points = dates.map(day=>{
    const point=cumulativeAt(changes,day);
    return {key:String(day),label:formatter.format(new Date(day*86400000)),value:point.total,
      position:start===end?.5:(day-start)/(end-start),
      detail:t('Cheltuieli în ziua selectată', 'Expenses on selected day')+' · '+money(point.amount)};
  });
  const title=t('Cheltuieli cumulative','Cumulative expenses');
  const axisTicks = compact && end > start ? [...new Set([start, Math.floor((start+end)/2), end])].map(day => ({
    label: formatter.format(new Date(day*86400000)), position: (day-start)/(end-start),
  })) : undefined;
  return <SignaturePlot accent="cost" compact={compact} axisTicks={axisTicks} mode="step" zeroBaseline title={title} points={known.length?points:[]}
    format={money} empty={t('Nicio sumă înregistrată în perioada selectată.','No recorded amounts in the selected period.')}
    selectLabel={t('Alege ziua din grafic','Choose chart date')} selectedIndex={picked??dates.length-1}
    onSelect={setPicked}/>;
}
