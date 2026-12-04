import { isPlannedService } from './planned-service';

export function summarize(
  rows: Array<{
    amountBani: number;
    category: string;
    date: string | null;
    odometer: number | null;
    vehicleId: string;
  }>,
  year: number,
  month: string,
) {
  const selected = rows.filter((r) => r.date?.startsWith(String(year)));
  const monthly = Array.from({ length: 12 }, (_, i) => ({
    month: `${year}-${String(i + 1).padStart(2, '0')}`,
    bani: 0,
  }));
  const categories = new Map<string, number>();
  for (const r of selected) {
    const m = Number(r.date!.slice(5, 7)) - 1;
    monthly[m].bani += r.amountBani;
    categories.set(r.category, (categories.get(r.category) ?? 0) + r.amountBani);
  }
  const mileage = new Map<string, number[]>();
  const ordered = [...selected].sort((a, b) => a.date!.localeCompare(b.date!) || (a.odometer ?? -1) - (b.odometer ?? -1));
  for (const row of ordered) {
    if (row.odometer == null) continue;
    const readings = mileage.get(row.vehicleId) ?? [];
    readings.push(row.odometer);
    mileage.set(row.vehicleId, readings);
  }
  const withCost = new Set(selected.filter(row => row.amountBani > 0).map(row => row.vehicleId));
  let km = 0;
  let mileageComplete = true;
  for (const vehicleId of new Set([...mileage.keys(), ...withCost])) {
    const readings = mileage.get(vehicleId) ?? [];
    const distance = readings.length >= 2 ? readings[readings.length - 1] - readings[0] : 0;
    const consistent = !readings.some((value, index) => index > 0 && value < readings[index - 1]);
    if (!consistent || (withCost.has(vehicleId) && distance <= 0)) mileageComplete = false;
    if (consistent && distance > 0) km += distance;
  }
  const annualBani = selected.reduce((a, r) => a + r.amountBani, 0);
  return {
    annualBani,
    monthBani: selected
      .filter((r) => r.date?.startsWith(month))
      .reduce((a, r) => a + r.amountBani, 0),
    monthly,
    categories: Object.fromEntries(categories),
    costPerKm: mileageComplete && km > 0 ? annualBani / 100 / km : null,
    km,
  };
}
export const financeGroups = ['Combustibil', 'Service', 'Frâne', 'RCA', 'ITP', 'Anvelope', 'Distribuție', 'Alte cheltuieli'] as const;
export type FinanceGroup = typeof financeGroups[number];
export type FinanceEntry = {
  id: string; vehicleId: string; kind: string; date: string | null; title: string; category: string;
  cancelled: boolean; amountBani: number; amountKnown?: boolean; odometer: number | null;
  provider?: string | null; parts?: string | null; createdAt?: string | Date; revision?: number;
};

export function financeGroup(row: Pick<FinanceEntry, 'category' | 'kind'>): FinanceGroup {
  const label = row.category.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/combustibil|alimentare|carburant/.test(label)) return 'Combustibil';
  if (/fran/.test(label)) return 'Frâne';
  if (/^rca\b/.test(label)) return 'RCA';
  if (/^itp\b/.test(label)) return 'ITP';
  if (/anvelop|vulcaniz/.test(label)) return 'Anvelope';
  if (/distribut/.test(label)) return 'Distribuție';
  return row.kind === 'service' || /service|revizi|repara/.test(label) ? 'Service' : 'Alte cheltuieli';
}

export function isFinancialEntry(row: FinanceEntry, today: string) {
  return !isPlannedService(row, today) && (row.kind === 'expense' || (row.amountKnown !== false && row.amountBani > 0));
}

export function financialChange(current: number, previous: number) {
  return previous > 0 ? (current - previous) / previous * 100 : null;
}

export function financeOverview<T extends FinanceEntry>(rows: T[], today: string, vehicleId = '') {
  const month = today.slice(0, 7);
  const year = Number(today.slice(0, 4));
  const [y, m] = month.split('-').map(Number);
  const previousMonth = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
  const uniqueRows = [...new Map(rows.map(row => [row.id, row])).values()];
  const entries = uniqueRows.filter(row => (!vehicleId || row.vehicleId === vehicleId) && isFinancialEntry(row, today));
  const dated = entries.filter(row => !row.cancelled && row.date && row.date <= today);
  const known = dated.filter(row => row.amountKnown !== false);
  const sum = (values: FinanceEntry[]) => values.reduce((total, row) => total + row.amountBani, 0);
  const monthly = known.filter(row => row.date!.startsWith(month));
  const previous = known.filter(row => row.date!.startsWith(previousMonth));
  const annual = known.filter(row => row.date!.startsWith(String(year)));
  const previousYear = known.filter(row => row.date!.startsWith(String(year - 1)));
  // Preserve the existing cost/km formula and include genuine mileage evidence from zero-cost service records.
  const mileageInputs = uniqueRows.filter(row => !row.cancelled && row.date && row.date <= today &&
    !isPlannedService(row, today) && (!vehicleId || row.vehicleId === vehicleId));
  const mileage = summarize(mileageInputs.map(row => ({ ...row, amountBani: isFinancialEntry(row, today) && row.amountKnown !== false ? row.amountBani : 0 })), year, month);
  const series = Array.from({ length: 12 }, (_, index) => {
    const suffix = '-' + String(index + 1).padStart(2, '0');
    const current = dated.filter(row => row.date!.startsWith(year + suffix));
    const last = dated.filter(row => row.date!.startsWith((year - 1) + suffix));
    const measured = (items: FinanceEntry[]) => {
      const values = items.filter(row => row.amountKnown !== false);
      return { count: items.length, known: values.length, bani: sum(values) };
    };
    return { month: year + suffix, current: measured(current), previous: measured(last) };
  });
  const categories = (period: 'month' | 'year') => {
    const [current, prior] = period === 'month' ? [monthly, previous] : [annual, previousYear];
    const total = sum(current);
    return financeGroups.map(group => {
      const bani = sum(current.filter(row => financeGroup(row) === group));
      const previousBani = sum(prior.filter(row => financeGroup(row) === group));
      return { group, bani, previousBani, share: total ? bani / total * 100 : 0, change: financialChange(bani, previousBani) };
    });
  };
  return {
    entries, series, categories, monthKnown: monthly.length, yearKnown: annual.length, previousMonthKnown: previous.length, previousYearKnown: previousYear.length, monthBani: sum(monthly), previousMonthBani: sum(previous),
    yearBani: sum(annual), previousYearBani: sum(previousYear), costPerKm: mileage.costPerKm,
    km: mileage.km, monthCount: dated.filter(row => row.date!.startsWith(month)).length,
    previousMonthCount: dated.filter(row => row.date!.startsWith(previousMonth)).length,
    yearCount: dated.filter(row => row.date!.startsWith(String(year))).length,
    previousYearCount: dated.filter(row => row.date!.startsWith(String(year - 1))).length,
  };
}

export function budgetState(limitBani: number, usedBani: number) {
  const percent = limitBani > 0 ? usedBani / limitBani * 100 : 0;
  return { remaining: limitBani - usedBani, percent, threshold: percent >= 100 ? 100 : percent >= 90 ? 90 : percent >= 70 ? 70 : 0 };
}

export const financeBudgetKey = (userId: string) => 'finance-budgets:' + userId;
export const financeCategoryBudgetKey = (userId: string, category: FinanceGroup) => financeBudgetKey(userId) + ':' + category;

/** Conservative signals from completed months with recorded costs; missing months are not assumed free. */
export function financeSignals(rows: FinanceEntry[], today: string, vehicleId = '') {
  const entries = financeOverview(rows,today,vehicleId).entries.filter(row=>!row.cancelled&&row.amountKnown!==false&&row.date&&row.date<=today);
  const months = new Map<string,number>();
  for(const row of entries) if(row.date!.slice(0,7)<today.slice(0,7)) {
    const key=row.date!.slice(0,7); months.set(key,(months.get(key)||0)+row.amountBani);
  }
  const recent=[...months.entries()].sort((a,b)=>b[0].localeCompare(a[0])).slice(0,6);
  const forecastBani=recent.length>=3 ? Math.round(recent.reduce((sum,[,bani])=>sum+bani,0)/recent.length) : null;
  const amounts=entries.filter(row=>row.date!.startsWith(today.slice(0,4))&&row.amountBani>0).map(row=>row.amountBani).sort((a,b)=>a-b);
  const median=amounts.length ? (amounts[Math.floor((amounts.length-1)/2)]+amounts[Math.floor(amounts.length/2)])/2 : 0;
  const unusual=amounts.length>=5&&median>0 ? entries.filter(row=>row.date!.startsWith(today.slice(0,4))&&row.amountBani>=3*median) : [];
  return {forecastBani, measuredMonths:recent.length, unusual};
}

const projectionHorizons = [3, 6, 12] as const;

/** Project recorded spend from at most six completed months. Missing and incomplete months are omitted. */
export function financeClosedMonths(rows: FinanceEntry[], today: string, vehicleId = '') {
  const end = today.slice(0, 7);
  const [year, month] = end.split('-').map(Number);
  const start = new Date(Date.UTC(year, month - 7, 1)).toISOString().slice(0, 7);
  const monthly = new Map<string, { bani: number; incomplete: boolean }>();
  const entries = new Map<string, FinanceEntry>();
  for (const row of rows) {
    const current = entries.get(row.id);
    if (!current || (row.revision ?? 0) >= (current.revision ?? 0)) entries.set(row.id, row);
  }
  for (const row of entries.values()) {
    if (!row.date || row.cancelled || (vehicleId && row.vehicleId !== vehicleId) || !isFinancialEntry(row, today)) continue;
    const period = row.date.slice(0, 7);
    if (period < start || period >= end) continue;
    const value = monthly.get(period) ?? { bani: 0, incomplete: false };
    if (row.amountKnown === false) value.incomplete = true;
    else value.bani += row.amountBani;
    monthly.set(period, value);
  }
  const periods = Array.from({length:6},(_,index)=>new Date(Date.UTC(year,month-7+index,1)).toISOString().slice(0,7));
  return periods.map(period=>{
    const value=monthly.get(period);
    return {period,bani:value&&!value.incomplete ? value.bani : null,incomplete:value?.incomplete??false};
  });
}
export function measuredFinanceCosts(rows: FinanceEntry[], today: string, vehicleId = '') {
  return financeClosedMonths(rows,today,vehicleId).flatMap(period=>period.bani===null ? [] : [{bani:period.bani}]);
}

export function financeComparisonPeriod(today: string, count: 1 | 3 | 6) {
  const [year, month] = today.slice(0, 7).split('-').map(Number);
  const from = new Date(Date.UTC(year, month - 1 - count, 1)).toISOString().slice(0, 10);
  const to = new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 10);
  return { from, to };
}

export function financeVehicleComparison(rows: FinanceEntry[], today: string, vehicleId: string, count: 1 | 3 | 6, distance?: number) {
  const periods = financeClosedMonths(rows, today, vehicleId).slice(-count);
  const known = periods.filter(period => period.bani !== null);
  const cost = known.length ? known.reduce((sum, period) => sum + (period.bani ?? 0), 0) : null;
  const perKm = cost !== null && known.length === count && distance !== undefined && Number.isFinite(distance) && distance > 0
    ? Math.round(cost / distance) : null;
  return { cost, perKm, measuredMonths: known.length };
}

export function financeCostProjection(rows:FinanceEntry[],today:string,vehicleId='') {
  const measured = measuredFinanceCosts(rows,today,vehicleId);
  const total = measured.reduce((sum, period) => sum + period.bani, 0);
  return {
    measuredMonths: measured.length,
    horizons: projectionHorizons.map(months => ({
      months,
      bani: measured.length < 3 ? null : Math.round(total * months / measured.length),
    })),
  };
}

/** A sparse timeline preserves missing months as gaps, rather than inventing recorded zero costs. */
export function financeTimeline(rows: FinanceEntry[], today: string, months: number | null) {
  const unique=[...new Map(rows.map(row=>[row.id,row])).values()];
  const known=unique.filter(row=>!row.cancelled&&row.amountKnown!==false&&row.date&&row.date<=today&&isFinancialEntry(row,today));
  const current=today.slice(0,7);
  const [year,month]=current.split('-').map(Number);
  const first=months?new Date(Date.UTC(year,month-months,1)).toISOString().slice(0,7):known.map(row=>row.date!.slice(0,7)).sort()[0]??current;
  const selected=known.filter(row=>row.date!.slice(0,7)>=first);
  const annual=year-Number(first.slice(0,4))>3;
  const values=new Map<string,{key:string;bani:number;count:number}>();
  if(annual){for(let y=Number(first.slice(0,4));y<=year;y++)values.set(String(y),{key:String(y),bani:0,count:0});}
  else {const start=new Date(first+'-01T12:00:00Z');for(let i=0;i<60;i++){const key=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+i,1)).toISOString().slice(0,7);if(key>current)break;values.set(key,{key,bani:0,count:0});}}
  for(const row of selected){const bucket=values.get(row.date!.slice(0,annual?4:7));if(bucket){bucket.bani+=row.amountBani;bucket.count++;}}
  return {totalBani:selected.reduce((sum,row)=>sum+row.amountBani,0),count:selected.length,buckets:[...values.values()],from:first+'-01'};
}
