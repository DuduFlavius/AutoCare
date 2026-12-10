'use client';

import {useCallback,useState} from 'react';
import type {FinderMode} from '@/lib/workspace';
import {AutomotiveFinder} from './signature28-finders';
import {useSignatureLedger} from './signature28-ledger';
import {CarSelect,type SignatureData} from './signature27-tools';

export function UnifiedFinder({mode,modes,data,accountId,language,money,navigate,onMode,smartDriveAvailable}:{
  mode:FinderMode;modes:FinderMode[];data:SignatureData;accountId:string;language:'ro'|'en';
  money:(bani:number)=>string;navigate:(tab:string)=>void|boolean|Promise<void|boolean>;
  onMode:(mode:FinderMode)=>void;smartDriveAvailable:boolean;
}){
  const [vehicleId,setVehicleId]=useState(data.primaryVehicleId??'');
  const car=data.vehicles.find(item=>!item.archived&&item.id===vehicleId)??data.vehicles.find(item=>!item.archived);
  const t=useCallback((ro:string,en:string)=>language==='en'?en:ro,[language]);
  const ledger=useSignatureLedger(accountId,modes.includes('fuel')?car?.id??'':'');
  return <AutomotiveFinder mode={mode} accountId={accountId} ledger={ledger} t={t} money={money}
    navigate={navigate} smartDriveAvailable={smartDriveAvailable} unified={{
      modes,language,onMode,canSavePrice:!!car,
      vehicleOptions:car?<CarSelect cars={data.vehicles} value={car.id} change={setVehicleId} t={t}/>:null,
    }}/>;
}
