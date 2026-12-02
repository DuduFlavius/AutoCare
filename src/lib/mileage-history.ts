import {localDate} from './config';

export type MileageReading = {id:string;odometer:number;recordedAt:string|Date;createdAt:string|Date;source:string};
const dayMs=86400000;
export function mileageOrder(a:MileageReading,b:MileageReading){
  return +new Date(a.recordedAt)-+new Date(b.recordedAt)||+new Date(a.createdAt)-+new Date(b.createdAt)||a.id.localeCompare(b.id);
}
export function mileageSeries(readings:MileageReading[],timezone:string,from='',to=''){
  const sorted=[...readings].sort(mileageOrder);
  const rows=sorted.map((row,index)=>{
    const date=localDate(new Date(row.recordedAt),timezone);
    return {...row,date,delta:index?row.odometer-sorted[index-1].odometer:null};
  }).filter(row=>(!from||row.date>=from)&&(!to||row.date<=to));
  const first=rows[0],last=rows.at(-1);
  const span=first&&last?(Date.parse(last.date)-Date.parse(first.date))/dayMs:0;
  const distance=rows.length>1&&last&&rows.slice(1).every(row=>(row.delta??0)>=0)?last.odometer-first.odometer:null;
  return {rows,first,last,span,distance,average:span>0&&distance!=null?distance/span:null};
}

/** Counts only adjacent confirmed readings that can be attributed to one month. */
export function confirmedMonthlyMileage(rows: ReturnType<typeof mileageSeries>['rows'], from: string, to: string) {
  const buckets = new Map<string,{month:string;distance:number|null}>();
  const lastMonth=(to || rows.at(-1)?.date || '').slice(0,7);
  const firstMonth=(from || rows[0]?.date || '').slice(0,7);
  const cursor=new Date(lastMonth+'-01T00:00:00Z');
  for(let i=0;i<24&&Number.isFinite(+cursor);i++){
    const month=cursor.toISOString().slice(0,7);
    if(month<firstMonth)break;
    buckets.set(month,{month,distance:null});
    cursor.setUTCMonth(cursor.getUTCMonth()-1);
  }
  const invalidMonths=new Set<string>();
  let unallocated=0, disjoint=0;
  for(let i=1;i<rows.length;i++){
    const previous=rows[i-1], current=rows[i], month=current.date.slice(0,7);
    const delta=current.odometer-previous.odometer;
    if (delta<0) { invalidMonths.add(month); disjoint++; continue; }
    if(previous.date.slice(0,7)!==month){unallocated+=delta;continue;}
    const bucket=buckets.get(month);
    if(bucket)bucket.distance=(bucket.distance??0)+delta;
  }
  for(const month of invalidMonths){
    const bucket=buckets.get(month);
    if(bucket)bucket.distance=null;
  }
  return {months:[...buckets.values()].sort((a,b)=>a.month.localeCompare(b.month)),unallocated,disjoint};
}
