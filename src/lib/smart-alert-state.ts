import {daysRemaining,localDate} from './config';
import {reminderOffsets} from './maintenance-alerts';
import {calendarRecordDate,isPlannedService} from './planned-service';
import {parseServiceDetails} from './service-details';

type RecordState={revision:number;cancelled:boolean;kind:string;date:string|null;expiresAt:string|null;nextKm:number|null;parts:string|null};
type VehicleState={archived:boolean;odometer:number};
type Preferences={timezone:string;offsets:number[];afterExpiry:boolean};
export function alertStillRelevant(alert:{revision:number;offset:string},record:RecordState,car:VehicleState,
  preferences:Preferences,paid:boolean,now:Date,forDelivery=false) {
  if(record.cancelled||car.archived||alert.revision!==record.revision||parseServiceDetails(record.parts??'').completedBy) return false;
  const today=localDate(now,preferences.timezone);
  const deadline=calendarRecordDate(record,today);
  const days=deadline ? daysRemaining(deadline,now,preferences.timezone):null;
  if (alert.offset.startsWith('plan-')) {
    return isPlannedService(record,today) && days!==null && (forDelivery ? alert.offset==='plan-'+days : days>=0);
  }
  const eligible=reminderOffsets({parts:record.parts,paid,defaults:preferences.offsets,days,
    nextKm:record.kind==='service'?record.nextKm:null,odometer:car.odometer,afterExpiry:preferences.afterExpiry});
  return !forDelivery && !alert.offset.startsWith('km') ? deadline!==null : eligible.includes(alert.offset);
}
