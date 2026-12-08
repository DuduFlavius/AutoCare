import {financeGroup,type FinanceEntry} from './finance-overview';
import {isPlannedService} from './planned-service';

export const driverAssistantModules = [
  {id:'mechanic',name:'Mechanic AI',scope:'selected-vehicle',dependency:'Explicit consent before sending symptoms or attachments to the QA AI provider'},
  {id:'family',name:'AutoCare Family',scope:'shared-vehicle',dependency:'Invitation, revocation and per-vehicle permission checks'},
  {id:'travel',name:'AutoCare Travel',scope:'local-trip',dependency:'Verified routing source and jurisdiction-specific travel data'},
  {id:'parking',name:'Smart Parking',scope:'local-device',dependency:'OS location permission and local-storage retention controls'},
  {id:'accident',name:'Accident Assist',scope:'private-incident',dependency:'Private draft and attachments, with explicit share action'},
  {id:'tyres',name:'Tire Manager',scope:'selected-vehicle',dependency:'Existing vehicle service ledger'},
  {id:'cloud',name:'AutoCare Cloud',scope:'account',dependency:'Encrypted storage with recovery and data-retention controls'},
] as const;

export function tireMaintenanceHistory<T extends FinanceEntry>(records:T[], vehicleId:string, today:string) {
  return records.filter(row=>row.vehicleId===vehicleId && !row.cancelled && row.kind==='service'
    && row.date && row.date<=today && financeGroup(row)==='Anvelope' && !isPlannedService(row,today))
    .sort((a,b)=>b.date!.localeCompare(a.date!));
}
