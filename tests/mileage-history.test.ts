import assert from 'node:assert/strict';
import {test} from 'node:test';
import {confirmedMonthlyMileage,mileageSeries,type MileageReading} from '../src/lib/mileage-history';

const reading=(id:string,date:string,odometer:number,source='manual'):MileageReading=>({
  id,recordedAt:date,createdAt:date,odometer,source,
});
const entries=[
  reading('2','2026-11-22T15:00:00Z',90003,'gps'),
  reading('1','2026-11-22T07:00:00Z',90001,'gps'),
  reading('0','2026-11-12T07:00:00Z',80000),
];
test('sorts actual readings chronologically and uses elapsed local calendar days for the average',()=>{
  const series=mileageSeries(entries,'Europe/Bucharest');
  assert.deepEqual(series.rows.map(row=>row.delta),[null,10001,2]);
  assert.equal(series.distance,10003);
  assert.equal(series.average,1000.3);
  const day=mileageSeries(entries,'Europe/Bucharest','2026-11-22','2026-11-22');
  assert.equal(day.distance,2);
  assert.equal(day.average,null);
});
test('single and empty selections never synthesize distance or speed',()=>{
  assert.equal(mileageSeries(entries.slice(0,1),'UTC').distance,null);
  assert.equal(mileageSeries(entries,'UTC','2027-01-01').rows.length,0);
});

test('monthly distance excludes boundary crossings and never reports a corrected month as zero',()=>{
  const rows=mileageSeries([
    reading('1','2026-09-10T07:00:00Z',1000),
    reading('2','2026-09-20T07:00:00Z',1150),
    reading('3','2026-10-10T07:00:00Z',1350),
    reading('4','2026-10-20T07:00:00Z',1250),
    reading('5','2026-12-10T07:00:00Z',1450),
    reading('6','2026-12-20T07:00:00Z',1510),
  ],'UTC').rows;
  assert.deepEqual(confirmedMonthlyMileage(rows,'2026-09-01','2026-12-31'),{
    months:[{month:'2026-09',distance:150},{month:'2026-10',distance:null},{month:'2026-11',distance:null},{month:'2026-12',distance:60}],
    unallocated:400,disjoint:1,
  });
  assert.equal(confirmedMonthlyMileage([],'0001-01-01','2026-12-31').months.length,24);
});
