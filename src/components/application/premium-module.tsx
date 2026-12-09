'use client';

import { passportEnabled, signature30Enabled } from '@/lib/premium-release-flags';
import { BusinessWorkspace } from './signature28-business';
import { IncidentTools } from './signature27-incident';
import { FamilyTool, MechanicTool, TravelTool, type SignatureData } from './signature27-tools';
import { ReleaseTyreWorkspace, Signature28Workspace } from './signature28-workspace';
import { SmartParkingQa } from './smart-parking-qa';

const advanced = {
  'AutoCare Market Value':'market','AutoCare Fuel Finder':'fuel','AutoCare Recall Monitor':'recall',
  'AutoCare Service Finder':'service','AutoCare Battery Monitor':'battery','AutoCare OBD Connect':'obd',
} as const;

export function PremiumModule({tab,data,accountId,language,money,navigate,onRecord,onAskVehicle,smartDriveAvailable}: {
  tab:string;data:SignatureData;accountId:string;language:'ro'|'en';money:(bani:number)=>string;
  navigate:(tab:string,historyMode?:'push'|'none',vehicle?:string|null)=>void|Promise<boolean>;
  onRecord:(record:SignatureData['records'][number])=>void;onAskVehicle:(vehicleId:string,question:string)=>void;
  smartDriveAvailable:boolean;
}) {
  const t=(ro:string,en:string)=>language==='en'?en:ro;
  const shared={data,accountId,t};
  const module=advanced[tab as keyof typeof advanced];
  const cloud=signature30Enabled('cloud');
  switch(tab) {
    case 'AutoCare Family': return <FamilyTool {...shared}/>;
    case 'Mechanic AI': return <MechanicTool data={data} t={t} navigate={navigate} onAskVehicle={onAskVehicle}/>;
    case 'AutoCare Travel': return <TravelTool {...shared} money={money} navigate={navigate} smartDriveAvailable={smartDriveAvailable}/>;
    case 'Smart Parking': return <SmartParkingQa accountId={accountId} language={language}/>;
    case 'Tire Manager': return <ReleaseTyreWorkspace {...shared} language={language} onRecord={onRecord}/>;
    case 'AutoCare Business': return <BusinessWorkspace {...shared} money={money}/>;
    case 'Accident Assist':
    case 'AutoCare Cloud':
      return <IncidentTools key={tab} {...shared} show={tab==='AutoCare Cloud'?'cloud':'accident'} cloudEnabled={cloud}
        onRelated={cloud?()=>navigate(tab==='AutoCare Cloud'?'Accident Assist':'AutoCare Cloud'):undefined}
        onPassport={passportEnabled()?vehicle=>navigate('Digital Passport','push',vehicle):undefined}/>;
    default: return module?<Signature28Workspace {...shared} module={module} smartDriveAvailable={smartDriveAvailable} language={language} money={money} navigate={navigate}
      onRecord={onRecord} onAskVehicle={onAskVehicle}/>:null;
  }
}
