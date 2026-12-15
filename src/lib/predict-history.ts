import {isOilMaintenance} from './maintenance-kind';
import {maintenanceTargets,type MaintenanceSource} from './maintenance-schedule';
import {isPlannedService} from './planned-service';
import {parseServiceDetails} from './service-details';

type Reading = MaintenanceSource & {kind:string;cancelled:boolean;vehicleId:string};

export function completedMaintenance<T extends Reading>(records:readonly T[],vehicleId:string,today:string) {
  return records.filter(row=>row.vehicleId===vehicleId && row.kind==='service' && !row.cancelled &&
    row.date && row.date<=today && !isPlannedService(row,today) && !parseServiceDetails(row.parts??'').completedBy);
}

export function savedMaintenanceBudget(parts:string|null) {
  const value=parseServiceDetails(parts??'').budgetEstimat?.trim();
  if (!value || !/^\d+(?:[.,]\d{1,2})?$/.test(value)) return null;
  const bani=Math.round(Number(value.replace(',','.'))*100);
  return Number.isSafeInteger(bani)?bani:null;
}

export function historicalOilForecast(records:Reading[],vehicleId:string,today:string) {
  const oil=completedMaintenance(records,vehicleId,today).filter(isOilMaintenance);
  oil.sort((a,b)=>a.date!.localeCompare(b.date!)||((a.odometer??-1)-(b.odometer??-1)));
  const last=oil.at(-1);
  if (!last || !Number.isSafeInteger(last.odometer) || maintenanceTargets(last).some(target=>target.nextKm!==null||target.expiresAt)) return null;
  const byDay=new Map<string,Reading>();
  for (const row of oil) {
    const earlier=byDay.get(row.date!);
    if (earlier && earlier.odometer!==row.odometer) return null;
    byDay.set(row.date!,row);
  }
  const comparable=[...byDay.values()].slice(-4);
  if (comparable.length<3 || comparable.some(row=>!Number.isSafeInteger(row.odometer))) return null;
  const intervals = comparable.slice(1).map((row,index)=>row.odometer!-comparable[index].odometer!);
  const low=Math.min(...intervals),high=Math.max(...intervals);
  if(low<500 || high>60_000 || high/low>1.5) return null;
  const sorted=intervals.toSorted((a,b)=>a-b);
  const center=(sorted.at(Math.floor((sorted.length-1)/2))!+sorted.at(Math.floor(sorted.length/2))!)/2;
  const nextKm=last.odometer!+Math.round(center);
  if(nextKm>9_999_999) return null;
  return {id:last.id+':history',title:last.title,lastKm:last.odometer,lastDate:last.date,nextKm,
    expiresAt:null,historyIntervals:intervals.length};
}
