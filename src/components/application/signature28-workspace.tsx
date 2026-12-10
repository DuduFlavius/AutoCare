'use client';

import {useEffect,useState} from 'react';
import {Search} from 'lucide-react';
import {signature31Enabled} from '@/lib/premium-release-flags';
import {AutomotiveFinder} from './signature28-finders';
import {BusinessWorkspace} from './signature28-business';
import {BatteryReadings,MarketValue,ObdConnect,RecallMonitor,TyreMeasurements,useSignatureLedger} from './signature28-ledger';
import {BatteryMonitorQa} from './battery-monitor-qa';
import {TireManagerQa} from './tire-manager-qa';
import {CarSelect,type SignatureData,type Translate} from './signature27-tools';

const modules = [
  {id:'market', name:'AutoCare Market Value', group:'ownership', ro:'Valoare piață depreciere', en:'Market value depreciation'},
  {id:'fuel', name:'AutoCare Fuel Finder', group:'travel', ro:'Benzinării carburant prețuri', en:'Fuel stations petrol prices'},
  {id:'recall', name:'AutoCare Recall Monitor', group:'care', ro:'Campanii rechemare', en:'Recall campaigns'},
  {id:'service', name:'AutoCare Service Finder', group:'care', ro:'Ateliere service auto', en:'Service repair shops'},
  {id:'battery', name:'AutoCare Battery Monitor', group:'care', ro:'Baterie tensiune', en:'Battery voltage'},
  {id:'obd', name:'AutoCare OBD Connect', group:'care', ro:'Diagnoză coduri erori', en:'On-board diagnostics trouble codes'},
  {id:'business', name:'AutoCare Business', group:'ownership', ro:'Flote șoferi rapoarte', en:'Fleet drivers reports'},
  {id:'tyre', name:'Tire Manager', group:'care', ro:'Anvelope uzură', en:'Tyre tire tread wear'},
] as const;
const existingModules = [
  {name:'AutoCare Scan',group:'ownership',ro:'scanare facturi OCR',en:'scan document OCR',href:'/cont?tab=AutoCare+AI&scan=1'},
  {name:'AutoCare Predict',group:'care',ro:'estimări revizii',en:'predictive maintenance',tab:'Întreținere'},
  {name:'AutoCare Money',group:'ownership',ro:'bani cheltuieli economii',en:'money spending savings',tab:'AutoCare Money'},
  {name:'Digital Passport',group:'ownership',ro:'pașaport dosar documente',en:'passport documents',href:'/cont?tab=Digital+Passport'},
  {name:'Smart Alerts',group:'care',ro:'alerte notificări',en:'alerts notifications',tab:'Notificări'},
  {name:'Monthly Review',group:'ownership',ro:'raport lunar PDF',en:'monthly report PDF',href:'#premium-reports'},
  {name:'Mechanic AI',group:'care',ro:'istoric simptome mecanic',en:'mechanic symptoms history',href:'#signature27-mechanic'},
  {name:'AutoCare Family',group:'ownership',ro:'familie invitații',en:'family invitations',href:'#signature27-family'},
  {name:'AutoCare Travel',group:'travel',ro:'călătorii rută',en:'travel routes',href:'#signature27-travel'},
  {name:'Smart Parking',group:'travel',ro:'parcare poziție',en:'parking position',href:'#smart-parking-qa'},
  {name:'Accident Assist',group:'travel',ro:'accident dosar',en:'incident photos',href:'#signature27-accident'},
  {name:'AutoCare Cloud',group:'ownership',ro:'copii backup restaurare',en:'backup restore',href:'#signature27-cloud'},
];
type ModuleId = typeof modules[number]['id'];
type WorkspaceProps = {
  data:SignatureData;accountId:string;language:'ro'|'en';t:Translate;money:(bani:number)=>string;
  onRecord:(record:SignatureData['records'][number])=>void;navigate:(tab:string)=>void|boolean|Promise<void|boolean>;smartDriveAvailable?:boolean;
  onAskVehicle:(vehicleId:string,question:string)=>void;
  legacyQa?:boolean;
  module?:Exclude<ModuleId,'business'|'tyre'>;
};

function ModulePanel({current,car,...props}:WorkspaceProps & {current:ModuleId;car:SignatureData['vehicles'][number]|undefined}) {
  const {data,accountId,t,money,onRecord,language,onAskVehicle} = props;
  const ledger = useSignatureLedger(accountId,current==='business'||current==='service'?'':car?.id ?? '');
  if (current==='business') return <BusinessWorkspace data={data} accountId={accountId} t={t} money={money}/>;
  if (current==='service' || (current==='fuel' && car)) return <AutomotiveFinder mode={current}
    accountId={accountId} t={t} money={money} ledger={ledger} navigate={props.navigate} smartDriveAvailable={props.smartDriveAvailable}/>;
  if (!car) return <p>{t('Alege un vehicul activ pentru a deschide acest modul.','Select an active vehicle to open this module.')}</p>;
  if (current==='market') return <MarketValue car={car} t={t} ledger={ledger}/>;
  if (current==='recall') return <RecallMonitor car={car} accountId={accountId} ledger={ledger} t={t}/>;
  if (current==='obd') return <ObdConnect car={car} ledger={ledger} t={t} ask={()=>onAskVehicle(car.id,t('Explică numai codurile OBD înregistrate pentru vehicul și diferențiază codurile de un diagnostic confirmat.','Explain only this vehicle’s recorded OBD codes and distinguish the codes from a confirmed diagnosis.'))}/>;
  if (current==='battery') return <><BatteryReadings vehicle={car.id} ledger={ledger} t={t}/>
    <div className="ac-module-sections"><details><summary>{t('Note și service baterie','Battery notes and service')}</summary>
      <BatteryMonitorQa data={data} onRecord={onRecord} t={t} vehicleId={car.id}/>
    </details></div></>;
  return <TyreMeasurements ledger={ledger} t={t} history={<TireManagerQa data={data} onRecord={onRecord} language={language} vehicleId={car.id}/>}/>;
}

export function Signature28Workspace(props:WorkspaceProps) {
  const {data,t,language,legacyQa = false} = props;
  const standalone=props.module;
  const [query,setQuery] = useState('');
  const available = modules.filter(({id}) => legacyQa ? data.premium || id === 'business'
    : data.premium && id !== 'business' && id !== 'tyre' && signature31Enabled(id) && (!standalone || standalone===id));
  const [requested,setSelected] = useState<ModuleId>(legacyQa ? 'business' : available[0]?.id ?? 'market');
  const selected = available.some(module => module.id === requested) ? requested : available[0]?.id;
  const [vehicleId,setVehicleId] = useState(data.primaryVehicleId ?? '');
  const car = data.vehicles.find(row=>row.id === vehicleId && !row.archived) ?? data.vehicles.find(row=>!row.archived);
  const normalized = (value:string) => value.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  const results = available.filter(module=>normalized(module.name+' '+module[language]).includes(normalized(query.trim())));
  const shortcuts = legacyQa ? existingModules.filter(row=>normalized(row.name+' '+row[language]).includes(normalized(query.trim()))) : [];
  useEffect(() => {
    if (legacyQa || standalone) return;
    function openModule() {
      const match = modules.find(module => location.hash === '#signature31-' + module.id);
      if (match) setSelected(match.id);
    }
    openModule();
    window.addEventListener('hashchange', openModule);
    return () => window.removeEventListener('hashchange', openModule);
  }, [legacyQa,standalone]);
  if (!selected) return null;
  const groups = [{id:'ownership',label:t('Valoare și administrare','Value and administration')},
    {id:'travel',label:t('Pe drum','On the road')},{id:'care',label:t('Întreținere și diagnoză','Maintenance and diagnostics')}];
  return <section className={standalone ? "ac-premium-workspace ac-advanced-standalone" : "card stack ac-advanced"} id="signature28-workspace" data-workspace-ui>
    {!standalone&&<>
    {!legacyQa && available.map(({id}) => <span key={id} id={'signature31-'+id} className="ac-advanced-anchor"/>)}
    <h2>{t('Instrumente AutoCare Premium','AutoCare Premium tools')}</h2>
    {data.premium && <>
      <label className="ac-advanced-search"><Search size={17}/><span>{t('Caută în instrumentele auto','Search automotive tools')}</span>
        <input type="search" value={query} onChange={event=>setQuery(event.target.value)}/>
      </label>
      <nav className="ac-advanced-nav" aria-label={t('Module auto','Automotive modules')}>
        {groups.map(group=>{
          const entries = results.filter(row=>row.group===group.id);
          const links = shortcuts.filter(row=>row.group===group.id);
          return entries.length || links.length ? <section key={group.id}><h3>{group.label}</h3><div className="row">
            {entries.map(row=><button type="button" key={row.id} aria-pressed={selected===row.id}
              onClick={()=>setSelected(row.id)}>{row.name}</button>)}
            {links.map(row=>row.href?<a key={row.name} className="button" href={row.href}>{row.name}</a>:
              <button type="button" key={row.name} onClick={()=>props.navigate(row.tab!)}>{row.name}</button>)}
          </div></section> : null;
        })}
      </nav>
      {!results.length && !shortcuts.length && <p role="status">{t('Niciun modul găsit.','No module matches your search.')}</p>}
    </>}
    </>}
    {data.premium && <>
      {selected!=='business' && selected!=='service' && standalone!=='fuel' &&
        <div className={standalone ? "ac-module-vehicle" : undefined}><CarSelect cars={data.vehicles} value={car?.id ?? ''} change={setVehicleId} t={t}/></div>}
    </>}
    <ModulePanel {...props} key={props.accountId+':'+selected+':'+(car?.id ?? '')} current={selected} car={car}/>
      {standalone==='fuel' && <details className="ac-module-vehicle rg-atlas-vehicle">
        <summary>{t('Vehicul pentru observațiile de preț','Vehicle for price observations')}</summary>
        <CarSelect cars={data.vehicles} value={car?.id ?? ''} change={setVehicleId} t={t}/>
      </details>}
  </section>;
}

function ReleaseTyrePanel({data,accountId,language,t,onRecord,vehicleId}:
  Pick<WorkspaceProps,'data'|'accountId'|'language'|'t'|'onRecord'> & {vehicleId:string}) {
  const ledger = useSignatureLedger(accountId,vehicleId);
  return <TyreMeasurements ledger={ledger} t={t}
    history={<TireManagerQa data={data} onRecord={onRecord} language={language} vehicleId={vehicleId}/>}/>;
}

export function ReleaseTyreWorkspace({data,accountId,language,t,onRecord}: Pick<WorkspaceProps,'data'|'accountId'|'language'|'t'|'onRecord'>) {
  const [vehicleId,setVehicleId] = useState(data.primaryVehicleId ?? '');
  const active = data.vehicles.filter(car => !car.archived);
  const car = active.find(vehicle => vehicle.id === vehicleId) ?? active[0];
  return <section className="card stack ac-advanced" id="signature30-tyre" data-workspace-ui>
    <h2>Tire Manager</h2>
    <CarSelect cars={active} value={car?.id ?? ''} change={setVehicleId} t={t}/>
    {car ? <ReleaseTyrePanel key={car.id} data={data} accountId={accountId} language={language} t={t} onRecord={onRecord} vehicleId={car.id}/>
      : <p>{t('Adaugă un vehicul activ pentru a înregistra măsurători.','Add an active vehicle to record measurements.')}</p>}
  </section>;
}
