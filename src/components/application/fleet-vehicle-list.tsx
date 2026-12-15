'use client';

import {useState,type ReactNode} from 'react';
import {Search} from 'lucide-react';
import type {Translate} from './signature27-tools';

type VehicleLabel = {id:string;brand:string;model:string;plate:string};
const pageSize=20;

export function FleetVehicleList<T extends VehicleLabel>({vehicles, render, t, label, empty}:{
  vehicles:T[];
  render:(vehicle:T)=>ReactNode;
  t:Translate;
  label:string;
  empty:string;
}) {
  const [query,setQuery]=useState('');
  const [page,setPage]=useState(0);
  const terms=query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  const matches=vehicles.filter(vehicle=>{
    const text=[vehicle.brand,vehicle.model,vehicle.plate].join(' ').toLocaleLowerCase();
    return terms.every(term=>text.includes(term));
  });
  const start=Math.min(page,Math.max(0,Math.ceil(matches.length/pageSize)-1))*pageSize;
  const showing=matches.slice(start,start+pageSize);
  return <section className="ac-fleet-vehicle-list" aria-label={label}>
    {vehicles.length>0&&<label className="ac-fleet-search">
      <span><Search size={16} aria-hidden="true"/> {t('Caută după marcă, model sau număr','Search by make, model or registration')}</span>
      <input type="search" value={query} onChange={event=>{setQuery(event.target.value);setPage(0);}}/>
    </label>}
    {showing.length>0?<ul className="ac-driver-list">{showing.map(vehicle=><li key={vehicle.id}>{render(vehicle)}</li>)}</ul>:
      <p>{vehicles.length?t('Niciun vehicul nu corespunde căutării.','No vehicles match your search.'):empty}</p>}
    {matches.length>0&&<div className="ac-fleet-pagination">
      <span role="status">{t('Vehicule','Vehicles')} {start+1}–{start+showing.length} / {matches.length}</span>
      {matches.length>pageSize&&<div className="ac-signature-actions">
        <button type="button" disabled={start===0} onClick={()=>setPage(start/pageSize-1)}>{t('Înapoi','Previous')}</button>
        <button type="button" disabled={start+pageSize>=matches.length} onClick={()=>setPage(start/pageSize+1)}>{t('Următoarele','Next')}</button>
      </div>}
    </div>}
  </section>;
}
