'use client';

import {finderHome} from '@/lib/workspace';
import { Activity, BatteryCharging, BellRing, CalendarClock, ChevronRight, FileScan, FolderLock, Fuel, Search, ShieldAlert, TrendingUp, WalletCards, Users, Route, MapPin, CircleDot, Building2, Camera, Cloud, Wrench, Star, History } from 'lucide-react';

import { useEffect, useState } from 'react';
import {FilterSelect} from '../filter-select';
import {useNavigationPreferences} from './navigation-preferences';
import { normalizeWorkspaceSearch, workspaceHref } from '@/lib/workspace';
import {
  finderAvailable, localScanEnabled, predictEnabled, moneyEnabled, passportEnabled, smartAlertsEnabled, monthlyReviewEnabled, signature30Enabled, signature31Enabled,
} from '@/lib/premium-release-flags';

export function premiumModuleEntries(language:'ro'|'en', preview=false) {
  const en=language==='en';
  return [
    { enabled: !preview && finderAvailable(), icon: MapPin, name: finderHome, copy: en ? 'Fuel, repairs, parking and automotive locations on one map.' : 'Alimentare, service, parcare și locații auto pe aceeași hartă.' },
    { enabled: localScanEnabled(), icon: FileScan, name: 'AutoCare Scan', copy: en ? 'Extract fields from documents and review the originals before saving.' : 'Extrage câmpurile din documente și verifică originalele înainte de salvare.' },
    { enabled: predictEnabled(), icon: CalendarClock, name: 'AutoCare Predict', copy: en ? 'Plan maintenance using recorded mileage and service intervals.' : 'Planifică lucrările folosind kilometrajul și intervalele de service înregistrate.' },
    { enabled: moneyEnabled(), icon: WalletCards, name: 'AutoCare Money', copy: en ? 'Track recorded costs, budgets and savings for each vehicle.' : 'Urmărește costurile înregistrate, bugetele și economiile fiecărui vehicul.' },
    { enabled: passportEnabled(), icon: FolderLock, name: 'Digital Passport', copy: en ? 'Share selected vehicle records using a revocable link.' : 'Distribuie înregistrări selectate printr-un link pe care îl poți revoca.' },
    { enabled: smartAlertsEnabled(), icon: BellRing, name: 'Smart Alerts', copy: en ? 'Review reminders and manage your alert preferences.' : 'Consultă alertele din aplicație și alege ce urmărești.' },
    { enabled: monthlyReviewEnabled(), icon: CalendarClock, name: 'Monthly Review', copy: en ? 'Review the last completed month and export a PDF.' : 'Consultă ultima lună încheiată și descarcă raportul PDF.' },
    { enabled: !preview && signature30Enabled('family'), icon: Users, name: 'AutoCare Family', copy: en ? 'Share selected vehicles and manage access.' : 'Partajează vehicule selectate și gestionează accesul.' },
    { enabled: !preview && signature30Enabled('travel'), icon: Route, name: 'AutoCare Travel', copy: en ? 'Plan a route and estimate fuel costs.' : 'Planifică ruta și estimează costul combustibilului.' },
    { enabled: !preview && signature30Enabled('parking'), icon: MapPin, name: 'Smart Parking', copy: en ? 'Save your parking spot on this device.' : 'Salvează locul de parcare pe dispozitiv.' },
    { enabled: !preview && signature30Enabled('tyre'), icon: CircleDot, name: 'Tire Manager', copy: en ? 'Record tread depth and view tyre history.' : 'Înregistrează adâncimea profilului și consultă istoricul.' },
    { enabled: !preview && signature30Enabled('business'), icon: Building2, name: 'AutoCare Business', copy: en ? 'Manage fleet drivers and export reports.' : 'Gestionează șoferii flotei și exportă rapoarte.' },
    { enabled: !preview && signature30Enabled('accident'), icon: Camera, name: 'Accident Assist', copy: en ? 'Prepare an incident file with notes and photos.' : 'Pregătește dosarul incidentului cu note și fotografii.' },
    { enabled: !preview && signature30Enabled('cloud'), icon: Cloud, name: 'AutoCare Cloud', copy: en ? 'Back up and restore your encrypted incident file.' : 'Salvează și restaurează copia criptată a dosarului.' },
    { enabled: !preview && signature31Enabled('mechanic'), icon: Wrench, name: 'Mechanic AI', copy: en ? 'Review symptoms and recorded maintenance.' : 'Consultă simptomele și lucrările înregistrate.' },
    { enabled: !preview && signature31Enabled('market'), icon: TrendingUp, name: 'AutoCare Market Value', copy: en ? 'Compare relevant asking prices.' : 'Compară prețuri de listare relevante.' },
    { enabled: !preview && signature31Enabled('fuel'), icon: Fuel, name: 'AutoCare Fuel Finder', copy: en ? 'Find stations and verify available prices.' : 'Găsește stații și verifică prețurile disponibile.' },
    { enabled: !preview && signature31Enabled('recall'), icon: ShieldAlert, name: 'AutoCare Recall Monitor', copy: en ? 'Review and track recall notices.' : 'Consultă și urmărește campaniile de rechemare.' },
    { enabled: !preview && signature31Enabled('service'), icon: MapPin, name: 'AutoCare Service Finder', copy: en ? 'Find nearby workshops by specialisation.' : 'Găsește ateliere după specializare.' },
    { enabled: !preview && signature31Enabled('battery'), icon: BatteryCharging, name: 'AutoCare Battery Monitor', copy: en ? 'Record and compare battery voltage.' : 'Înregistrează și compară tensiunea bateriei.' },
    { enabled: !preview && signature31Enabled('obd'), icon: Activity, name: 'AutoCare OBD Connect', copy: en ? 'Review read-only diagnostic data.' : 'Consultă datele de diagnostic în citire.' },
  ];
}

const moduleGroups = [
  { id:'road', ro:'Mobilitate și navigație', en:'Mobility and navigation', names:['Plan întreținere',finderHome,'Smart Parking','AutoCare Travel'] },
  { id:'finance', ro:'Finanțe și valoare', en:'Finances and value', names:['AutoCare Money','AutoCare Market Value','Monthly Review','AutoCare Business'] },
  { id:'care', ro:'Întreținere și inteligență', en:'Maintenance and intelligence', names:['AutoCare Predict','Mechanic AI','Smart Alerts','Tire Manager','AutoCare Battery Monitor','AutoCare Recall Monitor','AutoCare OBD Connect'] },
  { id:'documents', ro:'Documente și protecție', en:'Documents and protection', names:['AutoCare Scan','Digital Passport','AutoCare Cloud','Accident Assist'] },
  { id:'management', ro:'Familie și administrare', en:'Family and administration', names:['AutoCare Family'] },
] as const;

export function PremiumModuleDirectory({language, navigate, preview, current, compact = false, smartDrive = false, accountId='',onOpenTracker}:{
  language:'ro'|'en'; navigate:(tab:string)=>void; preview?:boolean; current?:string; compact?:boolean; smartDrive?:boolean; accountId?:string;
  onOpenTracker?:()=>void;
}) {
  const en=language==='en';
  const [query,setQuery]=useState('');
  const [groupId,setGroupId]=useState('');
  const key=accountId && !preview && !compact ? 'autocare-directory:'+accountId : '';
  const prefs=useNavigationPreferences(preview?'':accountId);
  useEffect(()=>{
    if(!key)return;
    try {
      const raw=sessionStorage.getItem(key);
      if(!raw)return;
      const view=JSON.parse(raw);
      setQuery(typeof view.query==='string'?view.query:'');
      setGroupId(moduleGroups.some(group=>group.id===view.groupId)?view.groupId:'');
    }catch{ /* The directory works when session storage is disabled. */ }
  },[key]);
  function updateView(nextQuery:string,nextGroup:string) {
    setQuery(nextQuery);
    setGroupId(nextGroup);
    if(key)try{sessionStorage.setItem(key,JSON.stringify({query:nextQuery,groupId:nextGroup}));}catch{ /* Optional storage. */ }
  }
  const available=premiumModuleEntries(language,preview).filter(section=>section.enabled);
  if(smartDrive&&!preview) available.push({enabled:true,icon:Route,name:'Plan întreținere',copy:en?'Track journeys and navigate.':'Înregistrează călătorii și navighează.'});
  const label=(name:string)=>name==='Plan întreținere'?'SmartDrive GPS':name;
  const terms=normalizeWorkspaceSearch(query).split(/\s+/).filter(Boolean);
  const items=available.filter(({name,copy})=>{
    const finderTerms=name===finderHome?' fuel finder service finder benzinărie service stație ITP EV parcare parking':'';
    const text=normalizeWorkspaceSearch(label(name)+' '+copy+finderTerms);
    return terms.every(term=>text.includes(term));
  });
  const groups=moduleGroups.filter(group=>terms.length||!groupId||group.id===groupId);
  const categories=moduleGroups.filter(group=>available.some(item=>group.names.some(name=>name===item.name)));
  const shown=groups.filter(group=>items.some(item=>group.names.some(name=>name===item.name)));
  const listed=available.filter(item=>moduleGroups.some(group=>group.names.some(name=>name===item.name)));
  const shortcuts=(ids:string[])=>ids.flatMap(id=>listed.filter(item=>item.name===id)).slice(0,4);
  const favourites=shortcuts(prefs.favorites);
  const recents=shortcuts(prefs.recents.filter(id=>!prefs.favorites.includes(id)));
  const scan=listed.find(item=>item.name==='AutoCare Scan');
  const trackerVisible=!!onOpenTracker && smartDrive && !preview && !compact && (terms.length ? terms.every(term=>'trip tracker istoric deplasari kilometraj'.includes(term)) : !groupId||groupId==='road');
  if(!available.length)return null;

  function renderGroup(title:string,entries:typeof available,groupKey=title) {
    if(!entries.length)return null;
    return <section className="rg-s35-directory-group" key={groupKey}><h3>{title}</h3>
      <ul>{entries.map(({icon:Icon,name,copy})=>
        <li key={name} className="ac-directory-row">
          <a className="rg-s35-directory-item" href={workspaceHref('/cont',name)} aria-current={current===name?'page':undefined} onClick={event=>{
            if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
            event.preventDefault();navigate(name);
          }}><span className="rg-s35-directory-icon"><Icon size={20} aria-hidden="true"/></span><span><strong>{label(name)}</strong>{!compact&&<small>{copy}</small>}</span><ChevronRight size={17} aria-hidden="true"/></a>
          {accountId&&!preview&&!compact&&<button type="button" className="ac-directory-star" aria-pressed={prefs.favorites.includes(name)}
            aria-label={(en?'Favourite: ':'Favorit: ')+label(name)} onClick={()=>prefs.toggleFavorite(name)}><Star size={18}/></button>}
        </li>)}
      </ul>
    </section>;
  }
  return <div className="rg-s35-directory" data-compact={compact || undefined}>
    <label className="rg-s35-directory-search"><Search size={18} aria-hidden="true"/>
      <input type="search" aria-label={en?'Search Premium modules':'Caută în modulele Premium'} placeholder={en?'Find a module…':'Găsește un modul…'} value={query} onChange={event=>updateView(event.target.value,groupId)}/>
    </label>
    {!compact&&!terms.length&&<>
      <label className="ac-directory-category-select">{en?'Category':'Categorie'}
        <FilterSelect value={groupId} onChange={event=>updateView(query,event.target.value)}>
          <option value="">{en?'All modules':'Toate modulele'}</option>
          {categories.map(group=><option key={group.id} value={group.id}>{group[language]}</option>)}
        </FilterSelect>
      </label>
      <div className="rg-s35-directory-filters" role="group" aria-label={en?'Module categories':'Categorii de module'}>
        <button type="button" aria-pressed={!groupId} onClick={()=>updateView(query,'')}>{en?'All':'Toate'}</button>
        {categories.map(group=><button key={group.id} type="button" aria-pressed={groupId===group.id} onClick={()=>updateView(query,group.id)}>{group[language]}</button>)}
      </div>
    </>}
    {!compact&&!terms.length&&!groupId&&<>
      {renderGroup(en?'Favourites':'Favorite',favourites)}
      {renderGroup(en?'Recently opened':'Accesate recent',recents)}
      {scan&&!prefs.favorites.includes(scan.name)&&!recents.some(item=>item.name===scan.name)&&renderGroup(en?'Quick access':'Acces rapid',[scan])}
    </>}
    {trackerVisible&&<button type="button" className="ac-directory-tracker" onClick={onOpenTracker}><History size={19}/> Trip Tracker <ChevronRight size={16}/></button>}
    {shown.map(group=>renderGroup(group[language],group.names.flatMap(name=>items.filter(item=>item.name===name)),group.id))}
    {!shown.length&&!trackerVisible&&<p role="status">{en?'No modules match your search.':'Niciun modul nu corespunde căutării.'}</p>}
  </div>;
}

export function PremiumIntelligenceHub({language,navigate,preview,smartDrive,accountId,onOpenTracker}:{accountId?:string;onOpenTracker?:()=>void;language:'ro'|'en';navigate:(tab:string)=>void;preview?:boolean;smartDrive?:boolean}) {
  const enabled=premiumModuleEntries(language,preview).filter(item=>item.enabled);
  if(!enabled.length)return null;
  return <section className="rg-s35-hub" data-workspace-ui aria-labelledby="premium-intelligence-title">
    <h2 id="premium-intelligence-title">{language==='en'?'Premium directory':'Director Premium'}</h2>
    <PremiumModuleDirectory language={language} navigate={navigate} preview={preview} smartDrive={smartDrive} accountId={accountId} onOpenTracker={onOpenTracker}/>
  </section>;
}
