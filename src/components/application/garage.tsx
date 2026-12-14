'use client';
import {useState} from 'react';
import {FilterSelect} from '../filter-select';
import { translateApplicationCopy } from '@/lib/application-language';

import {
  Archive, ArrowUpRight, ChevronDown, ChevronRight, SlidersHorizontal, CarFront, Check, FileText, Gauge, Layers3,
  Pencil, Plus, Search, Sparkles, Wallet, Wrench,
} from 'lucide-react';
import type { dashboard } from '@/lib/service';
import {formatVehicleName} from '@/lib/vehicle-display';
import { garageOverview, garageVehicleSummary } from '@/lib/garage-overview';
import InlineMileageEditor from '../inline-mileage-editor';
import { useApplicationLanguage, useApplicationLocale } from '../application-locale';
import './garage.css';

type Data = Awaited<ReturnType<typeof dashboard>>;
type Vehicle = Data['vehicles'][number];

type Props = {
  data: Data;
  vehicles: Vehicle[];
  primaryId: string;
  today: string;
  query: string;
  showArchived: boolean;
  busy: boolean;
  preview: boolean;
  money: (bani: number) => string;
  onQuery: (query: string) => void;
  onShowArchived: (show: boolean) => void;
  onAdd: () => void;
  onDetails: (id: string) => void;
  onAi: (id: string) => void;
  onEdit: (vehicle: Vehicle) => void;
  onDocuments: (id: string) => void;
  onArchive: (vehicle: Vehicle) => void;
  onSelect: (id: string) => void;
  onRefresh: () => Promise<void>;
};

export function ApplicationGarage({
  data, vehicles, primaryId, today, query, showArchived, busy, preview, money,
  onQuery, onShowArchived, onAdd, onDetails, onAi, onEdit, onDocuments, onArchive, onSelect, onRefresh,
}: Props) {
  const english = useApplicationLanguage() === 'en';
  const locale = useApplicationLocale();
  const t = (ro: string, en: string) => english ? en : ro;
  const number = new Intl.NumberFormat(locale);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
  const { records, totals } = garageOverview(data, today);
  const [make,setMake]=useState('');
  const [model,setModel]=useState('');
  const [status,setStatus]=useState('');
  const [document,setDocument]=useState('');
  const [sort,setSort]=useState('');
  const [year,setYear]=useState('');
  const [engine,setEngine]=useState('');
  const makes=[...new Set(data.vehicles.map(vehicle=>vehicle.brand))].sort((a,b)=>a.localeCompare(b,locale));
  const models=[...new Set(data.vehicles.filter(vehicle=>!make||vehicle.brand===make).map(vehicle=>vehicle.model))].sort((a,b)=>a.localeCompare(b,locale));
  const variants=data.vehicles.filter(vehicle=>(!make||vehicle.brand===make)&&(!model||vehicle.model===model));
  const years=[...new Set(variants.map(vehicle=>vehicle.year))].sort((a,b)=>b-a);
  const engines=[...new Set(variants.filter(vehicle=>!year||String(vehicle.year)===year).map(vehicle=>vehicle.engine).filter((value):value is string=>!!value))].sort((a,b)=>a.localeCompare(b,locale));
  const visible=vehicles.filter(vehicle=>
    (!make||vehicle.brand===make)&&(!model||vehicle.model===model)&&(!year||String(vehicle.year)===year)&&(!engine||vehicle.engine===engine)&&
    (!status||vehicle.archived===(status==='archived'))&&
    (!document||(records.get(vehicle.id)??[]).some(row=>row.kind==='document'&&row.category===document))
  );
  if(sort==='name')visible.sort((a,b)=>(a.brand+' '+a.model).localeCompare(b.brand+' '+b.model,locale));
  if(sort==='year')visible.sort((a,b)=>b.year-a.year);
  if(sort==='mileage')visible.sort((a,b)=>b.odometer-a.odometer);
  const activeFilters=[make,model,year,engine,status,document,sort].filter(Boolean).length;
  const reset=()=>{setMake('');setModel('');setStatus('');setDocument('');setSort('');setYear('');setEngine('');onQuery('');onShowArchived(false);};
  const maintenanceLabels: Record<string, string> = {
    valid: t('În termen', 'Within interval'),
    soon: t('Se apropie', 'Due soon'),
    due: t('La termen', 'Due'),
    overdue: t('Depășită', 'Overdue'),
    unscheduled: t('Neplanificată', 'Not scheduled'),
  };
  return (
    <div className="rg-garage-page" data-workspace-ui>
      <section aria-labelledby="rg-garage-vehicles-title" className="rg-garage-inventory">
        <header className="rg-garage-bar">
          <div className="ac-garage-title">
            <h2 id="rg-garage-vehicles-title">{t('Vehiculele tale', 'Your vehicles')}</h2>
            <span className="ac-garage-count" aria-label={number.format(totals.active)+' '+(totals.active===1?t('vehicul activ','active vehicle'):t('vehicule active','active vehicles'))}>{number.format(totals.active)}</span>
          </div>
          <button type="button" className="ac-garage-add-action" disabled={busy} onClick={onAdd}><Plus size={19} aria-hidden="true"/>{t('Adaugă vehicul','Add vehicle')}</button>
          <div className="rg-garage-filters">
            {data.vehicles.length > 1 && (
              <label className="rg-garage-search">
                <Search size={17} aria-hidden="true" />
                <input type="search" aria-label={t('Caută un vehicul', 'Find a vehicle')} placeholder={t('Marcă, model sau număr…', 'Make, model or plate…')} value={query} onChange={event => onQuery(event.target.value)} />
              </label>
            )}
            {data.vehicles.some(vehicle => vehicle.archived) && (
              <label className="check"><input type="checkbox" checked={showArchived} onChange={event => {onShowArchived(event.target.checked);if(!event.target.checked&&status==='archived')setStatus('');}} />{t('Arată și vehiculele arhivate', 'Include archived vehicles')}</label>
            )}
          </div>
        </header>
        {data.vehicles.length>0&&<details className="rg-board-garage-filters">
          <summary><SlidersHorizontal size={17} aria-hidden="true"/>{t('Filtrează vehiculele','Filter vehicles')}{activeFilters>0&&<b>{activeFilters}</b>}<ChevronDown size={16} aria-hidden="true"/></summary>
          <div className="rg-garage-refinements">
          <label>{t('Marcă','Make')}<FilterSelect value={make} onChange={e=>{setMake(e.target.value);setModel('');setYear('');setEngine('');}}><option value="">{t('Toate mărcile','All makes')}</option>{makes.map(value=><option key={value} value={value}>{value}</option>)}</FilterSelect></label>
          <label>{t('Model','Model')}<FilterSelect value={model} onChange={e=>{setModel(e.target.value);setYear('');setEngine('');}}><option value="">{t('Toate modelele','All models')}</option>{models.map(value=><option key={value} value={value}>{value}</option>)}</FilterSelect></label>
          <label>{t('An','Year')}<FilterSelect value={year} onChange={event=>{setYear(event.target.value);setEngine('');}}><option value="">{t('Toți anii','All years')}</option>{years.map(value=><option key={value} value={value}>{value}</option>)}</FilterSelect></label>
          <label>{t('Motorizare','Engine')}<FilterSelect value={engine} onChange={event=>setEngine(event.target.value)}><option value="">{t('Orice motorizare','Any engine')}</option>{engines.map(value=><option key={value} value={value}>{value}</option>)}</FilterSelect></label>
          <label>{t('Stare','Status')}<FilterSelect value={status} onChange={e=>{setStatus(e.target.value);if(e.target.value==='archived')onShowArchived(true);}}><option value="">{t('Toate stările afișate','All shown statuses')}</option><option value="active">{t('Active','Active')}</option><option value="archived" disabled={!data.vehicles.some(vehicle=>vehicle.archived)}>{t('Arhivate','Archived')}</option></FilterSelect></label>
          <label>{t('Document înregistrat','Recorded document')}<FilterSelect value={document} onChange={e=>setDocument(e.target.value)}><option value="">{t('Orice document','Any document')}</option>{['ITP','RCA','CASCO','Rovinietă'].map(value=><option key={value} value={value}>{value}</option>)}</FilterSelect></label>
          <label>{t('Sortare','Sort by')}<FilterSelect value={sort} onChange={e=>setSort(e.target.value)}><option value="">{t('Ordine implicită','Default order')}</option><option value="name">{t('Marcă și model','Make and model')}</option><option value="year">{t('An descrescător','Newest year')}</option><option value="mileage">{t('Kilometraj descrescător','Highest mileage')}</option></FilterSelect></label>
          <button type="button" onClick={reset}>{t('Resetează filtrele','Reset filters')}</button>
          </div>
        </details>}
        {(query.trim()||activeFilters>0)&&visible.length>0&&<div className="rg-garage-result-status" role="status">
          <span>{t('Vehicule găsite','Matched vehicles')} <strong>{number.format(visible.length)}</strong></span>
        </div>}
        <div className="rg-garage-vehicles">
          {visible.map(vehicle => {
            const primary = !vehicle.archived && primaryId === vehicle.id;
            const { activeDocuments, maintenance, deadline } = garageVehicleSummary(records.get(vehicle.id) ?? [], vehicle.odometer, data.profile.timezone);
            const deadlineText = deadline ? date.format(new Date(deadline.date + 'T12:00:00Z'))
              : maintenance?.service.nextKm != null ? number.format(maintenance.service.nextKm) + ' km' : '—';
            const deadlineStatus = deadline ? (deadline.overdue ? t('Depășit','Overdue') : t('În termen','Within interval'))
              : maintenanceLabels[maintenance?.status.state??'unscheduled'];
            return (
              <article key={vehicle.id} className="rg-garage-vehicle" data-primary={primary || undefined} aria-labelledby={'rg-garage-vehicle-' + vehicle.id}>
                <div className="rg-garage-identity">
                  <span className="rg-garage-icon"><CarFront size={20} aria-hidden="true" /></span>
                  <div className="rg-garage-identity-main">
                    <h3 id={'rg-garage-vehicle-' + vehicle.id} data-user-content>{formatVehicleName(vehicle.brand,vehicle.model)}</h3>
                    <span className="rg-garage-plate" data-user-content>{vehicle.plate}</span>
                    <p>{vehicle.year} · <span data-user-content>{translateApplicationCopy(vehicle.fuel,english?'en':'ro')}{vehicle.engine ? ' · ' + vehicle.engine : ''}</span></p>
                  </div>
                  {vehicle.archived||primary
                    ? <span className="rg-garage-badge" data-status={vehicle.archived?'archived':'primary'}>
                        {primary&&<Check size={13} aria-hidden="true"/>}
                        {vehicle.archived?t('Arhivat','Archived'):t('Selectat','Selected')}
                      </span>
                    : <button type="button" className="rg-garage-select" disabled={busy} onClick={()=>onSelect(vehicle.id)}>{t('Selectează','Select')}</button>}
                </div>
                <dl className="rg-garage-metrics">
                  <div><dt><Gauge size={15}/>{t('Kilometraj','Mileage')}</dt><dd>{number.format(vehicle.odometer)} km</dd></div>
                  <div><dt><FileText size={15}/>{t('Documente active','Active documents')}</dt><dd>{number.format(activeDocuments)}</dd></div>
                </dl>
                <div className="rg-garage-passport">
                  <div className="rg-garage-passport-row">
                    <span className="rg-garage-icon"><Wrench size={17} aria-hidden="true"/></span>
                    <span><strong data-user-content>{deadline?.title??maintenance?.service.title??t('Mentenanță','Maintenance')}</strong><small>{deadline?t('Următorul termen','Next deadline'):t('Următoarea întreținere','Next maintenance')}</small></span>
                    <span className="rg-garage-passport-status"><strong>{deadlineText}</strong><small>{deadlineStatus}</small></span>
                  </div>
                  <button type="button" className="rg-garage-passport-row" onClick={()=>onDetails(vehicle.id)}>
                    <span className="rg-garage-icon"><ArrowUpRight size={17} aria-hidden="true"/></span>
                    <span><strong>{t('Vezi vehiculul','View vehicle')}</strong><small>{t('Date, documente și istoric','Details, documents and history')}</small></span>
                    <ChevronRight size={17} aria-hidden="true"/>
                  </button>
                </div>
                <details className="ac-vehicle-tools">
                  <summary>{t('Mai multe acțiuni','More actions')}<ChevronDown size={16} aria-hidden="true"/></summary>
                  {vehicle.capacity!=null&&vehicle.capacity>0&&<p className="ac-vehicle-displacement">{t('Cilindree declarată','Recorded displacement')} <strong>{number.format(vehicle.capacity)} cm³</strong></p>}
                  <div className="rg-garage-actions">
                    <button type="button" disabled={busy||vehicle.archived} onClick={()=>onEdit(vehicle)}><Pencil size={15}/>{t('Editează','Edit')}</button>
                    <button type="button" onClick={()=>onDocuments(vehicle.id)}><FileText size={15}/>{t('Documente','Documents')}</button>
                  </div>
                <div className="rg-garage-document-strip">{['ITP','RCA','Rovinietă'].map(kind=>{const doc=(records.get(vehicle.id)??[]).find(r=>r.kind==='document'&&r.category===kind);return <button type="button" key={kind} onClick={()=>onDocuments(vehicle.id)}><FileText size={13}/><span>{kind==='Rovinietă'?t('Rovinietă','Vignette'):kind}</span><small>{!doc?t('Lipsește','Missing'):doc.status.days==null?'—':doc.status.days<0?t('Expirat','Expired'):doc.status.days+' '+t('zile','days')}</small></button>})}</div>
                {!vehicle.archived && (
                  <div className="rg-garage-secondary">
                    <button type="button" onClick={() => onAi(vehicle.id)}><Sparkles size={15} />{t('Analizează cu AI', 'Analyze with AI')}</button>
                    <InlineMileageEditor vehicleId={vehicle.id} currentKm={vehicle.odometer} preview={preview} onSaved={onRefresh} />
                    <button type="button" aria-pressed={primary} disabled={busy} onClick={() => onSelect(vehicle.id)}>
                      {primary ? t('Selectat pentru Acasă', 'Selected for Home') : t('Setează ca principal', 'Set as primary')}
                    </button>
                  </div>
                )}
                  {!vehicle.archived && <button type="button" className="rg-garage-archive" disabled={busy} onClick={() => onArchive(vehicle)}><Archive size={15} />{t('Arhivează', 'Archive')}</button>}
                </details>
              </article>
            );
          })}
          {!visible.length&&data.vehicles.length>0&&<div className="rg-garage-no-results">
            {query.trim()||activeFilters>0?<>
              <p role="status">{t('Niciun vehicul nu corespunde filtrelor active.','No vehicles match the current filters.')}</p>
              <button type="button" onClick={reset}>{t('Resetează filtrele','Reset filters')}</button>
            </>:<>
              <p role="status">{t('Toate vehiculele tale sunt arhivate.','All your vehicles are archived.')}</p>
              <button type="button" onClick={()=>onShowArchived(true)}>{t('Arată vehiculele arhivate','Show archived vehicles')}</button>
            </>}
          </div>}
        </div>
      </section>
      <details className="rg-garage-numbers ac-garage-history">
        <summary>{t('Garajul tău în cifre', 'Your garage in numbers')}<ChevronDown size={16} aria-hidden="true"/></summary><p>{t('Totalurile istorice includ vehiculele arhivate. Documentele active sunt cele valabile sau fără expirare, de pe vehiculele active.', 'Historical totals include archived vehicles. Active documents are valid or non-expiring documents for active vehicles.')}</p>
        <dl>
          {[
            { Icon: Layers3, label: t('Total vehicule', 'Total vehicles'), value: number.format(totals.vehicles) },
            { Icon: Gauge, label: t('Kilometri înregistrați', 'Recorded kilometers'), value: number.format(totals.kilometers) + ' km' },
            { Icon: Wallet, label: t('Cheltuieli totale', 'Total expenses'), value: money(totals.costs) },
            { Icon: Wrench, label: t('Intervenții efectuate', 'Completed services'), value: number.format(totals.services) },
            { Icon: FileText, label: t('Documente active', 'Active documents'), value: number.format(totals.documents) },
          ].map(({ Icon, label, value }) => <div key={label}><dt><span className="rg-garage-icon"><Icon size={17} aria-hidden="true" /></span>{label}</dt><dd>{value}</dd></div>)}
        </dl>
      </details>
    </div>
  );
}
