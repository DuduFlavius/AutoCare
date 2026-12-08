'use client';

import {useState} from 'react';
import {CircleDot} from 'lucide-react';
import type {dashboard} from '@/lib/service';
import {tireMaintenanceHistory} from '@/lib/driver-assistant-qa';

type Data = Awaited<ReturnType<typeof dashboard>>;

export function TireManagerQa({data,language,onRecord,vehicleId}:{vehicleId?:string;data:Data;onRecord:(record:Data['records'][number])=>void;language:'ro'|'en'}) {
  const [selected,setSelected]=useState('');
  const cars=data.vehicles.filter(car=>!car.archived);
  const vehicle=cars.find(car=>car.id===(vehicleId ?? selected))??cars[0];
  const t=(ro:string,en:string)=>language==='en'?en:ro;
  const today=new Intl.DateTimeFormat('sv-SE',{timeZone:data.profile?.timezone??'Europe/Bucharest'}).format(new Date());
  const history=vehicle?tireMaintenanceHistory(data.records,vehicle.id,today):[];
  return <section className="card stack" aria-labelledby="tire-manager-qa" data-workspace-ui>
    <h3 id="tire-manager-qa"><CircleDot size={18} aria-hidden="true"/> {t('Istoricul anvelopelor','Tyre history')}</h3>
    {vehicle ? <>
      {!vehicleId && <label>{t('Vehicul','Vehicle')}<select value={vehicle.id} onChange={event=>setSelected(event.target.value)}>
        {cars.map(car=><option key={car.id} value={car.id}>{car.brand} {car.model}</option>)}
      </select></label>}
      {history.length ? <ul>{history.slice(0,8).map(row=><li key={row.id}>
        <button type="button" className="button" onClick={()=>onRecord(row)}>{row.title}</button> · <time dateTime={row.date??undefined}>{row.date}</time>
        {row.odometer!=null && <> · {row.odometer.toLocaleString(language)} km</>}
      </li>)}</ul> : <p>{t('Nu există lucrări la anvelope pentru acest vehicul.','No tyre services have been recorded for this vehicle.')}</p>}
    </> : <p>{t('Adaugă un vehicul pentru a consulta istoricul.','Add a vehicle to review its history.')}</p>}
  </section>;
}
