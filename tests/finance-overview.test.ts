import assert from 'node:assert/strict';
import { test } from 'node:test';
import { budgetState, financeSignals, financeOverview, financeCostProjection, type FinanceEntry } from '../src/lib/finance-overview';
import { calendarRecordDate, isPlannedService } from '../src/lib/planned-service';

const row = (id: string, patch: Partial<FinanceEntry>): FinanceEntry => ({
  id, kind: 'expense', vehicleId: 'car', title: id, category: 'Alimentare',
  date: '2026-02-01', amountBani: 0, amountKnown: true, odometer: null, cancelled: false, ...patch,
});

test('finance counts each source once and separates zero, missing and unknown costs', () => {
  const report = financeOverview([
    row('actual-zero', { odometer: 1000 }),
    row('oil', { kind: 'service', date: '2026-03-01', category: 'Schimb ulei', amountBani: 5000, odometer: 1100 }),
    row('rca', { kind: 'document', date: '2026-03-02', category: 'RCA', amountBani: 6000 }),
    row('unpriced', { date: '2026-04-01', amountKnown: false }),
    row('plan', { kind: 'service', parts: 'AutoCare · planned: 1', amountBani: 8000 }),
    row('archived', { cancelled: true, amountBani: 4000 }),
    row('other-car', { vehicleId: 'other', amountBani: 6000 }),
  ], '2026-04-10', 'car');
  assert.equal(report.yearBani, 11000);
  assert.equal(report.costPerKm, 1.1);
  assert.deepEqual(report.series.slice(0, 4).map(value => value.current), [
    { count: 0, known: 0, bani: 0 }, { count: 1, known: 1, bani: 0 },
    { count: 2, known: 2, bani: 11000 }, { count: 1, known: 0, bani: 0 },
  ]);
  assert.equal(report.categories('year').find(category => category.group === 'RCA')?.bani, 6000);
  assert.deepEqual([6999, 7000, 9000, 10000, 10100].map(value => budgetState(10000, value).threshold), [0, 70, 90, 100, 100]);
});

test('planned service remains a calendar item until it is completed', () => {
  const planned = { ...row('scheduled-oil', { kind: 'service', date: '2026-05-08', parts: 'AutoCare · planned: 1' }), expiresAt: '2027-05-08' };
  assert.equal(isPlannedService(planned, '2026-05-15'), true);
  assert.equal(calendarRecordDate(planned, '2026-05-15'), '2026-05-08');
  assert.equal(calendarRecordDate({ ...planned, parts: planned.parts + '\nAutoCare · completedBy: 123' }, '2026-05-15'), null);
  assert.equal(isPlannedService({ ...planned, parts: null, createdAt: '2026-05-01T12:00:00Z' }, '2026-05-15'), true);
});

test('financial totals reconcile by period, category and chart, with repeated IDs counted once',()=>{
 const input=[row('a',{amountBani:10001}),row('b',{date:'2026-03-01',category:'RCA',kind:'document',amountBani:23000}),row('a',{amountBani:10001}),row('old',{date:'2025-01-01',amountBani:500}),row('future',{date:'2026-12-01',amountBani:999}),row('archived',{cancelled:true,amountBani:300}),row('unknown',{amountKnown:false,amountBani:9000})];
 const report=financeOverview(input,'2026-04-10');
 assert.equal(report.yearBani,33001);
 assert.equal(report.categories('year').reduce((n,r)=>n+r.bani,0),report.yearBani);
 assert.equal(report.series.reduce((n,r)=>n+r.current.bani,0),report.yearBani);
 assert.equal(report.series.reduce((n,r)=>n+r.previous.bani,0),report.previousYearBani);
});
test('finance estimates need three completed recorded months and identify only supported outliers',()=>{
 const input=[row('a',{date:'2026-01-01',amountBani:10000}),row('b',{date:'2026-02-01',amountBani:10000}),row('c',{date:'2026-03-01',amountBani:10000}),row('d',{date:'2026-04-01',amountBani:10000}),row('e',{date:'2026-04-02',amountBani:60000})];
 assert.equal(financeSignals(input,'2026-03-15').forecastBani,null);
 const signals=financeSignals(input,'2026-04-10');
 assert.equal(signals.forecastBani,10000);assert.equal(signals.measuredMonths,3);assert.deepEqual(signals.unusual.map(row=>row.id),['e']);
 assert.equal(financeSignals(input,'2026-04-10','other').forecastBani,null);
});

test('mobile timeline periods reconcile and never fill missing months with invented records',async()=>{
 const {financeTimeline}=await import('../src/lib/finance-overview');
 const rows=[row('jan',{date:'2026-01-05',amountBani:100}),row('jan',{date:'2026-01-05',amountBani:100}),row('march',{date:'2026-03-02',amountBani:400}),row('unknown',{date:'2026-02-02',amountKnown:false,amountBani:5000}),row('future',{date:'2026-11-01',amountBani:7000}),row('archive',{date:'2026-03-01',cancelled:true,amountBani:8000})];
 const timeline=financeTimeline(rows,'2026-03-10',3);
 assert.equal(timeline.from,'2026-01-01');assert.equal(timeline.totalBani,500);assert.equal(timeline.count,2);
 assert.deepEqual(timeline.buckets.map(row=>row.count),[1,0,1]);
 assert.equal(timeline.buckets.reduce((sum,row)=>sum+row.bani,0),timeline.totalBani);
 assert.equal(financeTimeline(rows,'2026-03-10',1).totalBani,400);
 assert.equal(financeTimeline(rows,'2026-03-10',null).totalBani,500);
});

test('fleet cost per kilometer suppresses an invalid odometer even on a vehicle with no costs', () => {
  const input = [
    row('a', { date: '2026-02-01', odometer: 1100, amountBani: 10000 }),
    row('b', { date: '2026-02-01', odometer: 1000 }),
    row('c', { vehicleId: 'other', date: '2026-01-01', odometer: 200000 }),
    row('d', { vehicleId: 'other', date: '2026-02-01', odometer: 100 }),
  ];
  const fleet = financeOverview(input, '2026-04-10');
  assert.equal(fleet.yearBani, 10000);
  assert.equal(fleet.km, 100);
  assert.equal(fleet.costPerKm, null);
  const individual = financeOverview(input, '2026-04-10', 'car');
  assert.equal(individual.costPerKm, 1);
});

test('Money projections use completed months, count confirmed zero, and round once per horizon', () => {
  const input = [
    row('jul', {date:'2026-07-31',amountBani:0}),
    row('aug', {date:'2026-08-20',amountBani:10001}),
    row('oct', {date:'2026-10-01',amountBani:30002}),
    row('dec', {date:'2026-12-01',amountBani:40000}),
    row('nov-incomplete', {date:'2026-11-02',amountKnown:false}),
    row('nov-known', {date:'2026-11-03',amountBani:80000}),
    row('duplicate', {date:'2026-10-10',amountBani:0}),
    row('duplicate', {date:'2026-10-10',amountBani:1}),
    row('archived', {date:'2026-09-10',cancelled:true,amountBani:1000}),
    row('planned', {date:'2026-09-10',kind:'service',parts:'AutoCare · planned: 1',amountBani:1000}),
    row('current', {date:'2027-01-01',amountBani:99999}),
    row('stale',{date:'2026-06-30',amountBani:99999}),
    row('other',{date:'2026-10-01',vehicleId:'another',amountBani:80000}),
  ];
  assert.deepEqual(financeCostProjection(input,'2027-01-04','car'),{
    measuredMonths:4,
    horizons:[{months:3,bani:60003},{months:6,bani:120006},{months:12,bani:240012}],
  });
  assert.equal(financeCostProjection(input,'2027-01-04','another').horizons[0]?.bani,null);
});

test('Money never presents a projection when recent data is stale or incomplete', () => {
  const input = [
    row('old-a',{date:'2025-01-01',amountBani:20000}),
    row('old-b',{date:'2025-02-01',amountBani:30000}),
    row('old-c',{date:'2025-03-01',amountBani:40000}),
    row('latest',{date:'2026-02-01',amountBani:10000}),
    row('unknown',{date:'2026-02-02',amountKnown:false}),
    row('future',{date:'2026-05-01',amountBani:50000}),
  ];
  assert.deepEqual(financeCostProjection(input,'2026-03-15'),{
    measuredMonths:0, horizons:[{months:3,bani:null},{months:6,bani:null},{months:12,bani:null}],
  });
});


test('retroactive corrections are applied to the original month even with an out-of-order duplicate revision',()=>{
  const jan=row('a',{date:'2026-01-31',amountBani:10001,revision:1});
  const rows=[{...jan,amountBani:20001,revision:2},jan,
    row('b',{date:'2026-02-01',amountBani:20002}),row('c',{date:'2026-03-31',amountBani:20003}),
    row('open',{date:'2026-04-01',amountBani:40000})];
  assert.equal(financeCostProjection(rows,'2026-03-31').measuredMonths,2);
  assert.deepEqual(financeCostProjection(rows,'2026-04-01').horizons.map(item=>item.bani),[60006,120012,240024]);
});
