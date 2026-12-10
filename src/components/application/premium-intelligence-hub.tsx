'use client';

import {finderHome} from '@/lib/workspace';
import { Activity, BatteryCharging, BellRing, CalendarClock, ChevronRight, FileScan, FolderLock, Fuel, Search, ShieldAlert, TrendingUp, WalletCards, Users, Route, MapPin, CircleDot, Building2, Camera, Cloud, Wrench } from 'lucide-react';

import { useState } from 'react';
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
  { id:'road', ro:'Navigație și localizare', en:'Navigation and locations', names:[finderHome,'AutoCare Travel','Plan întreținere','AutoCare Fuel Finder','AutoCare Service Finder','Smart Parking'] },
  { id:'care', ro:'Diagnoză și întreținere', en:'Diagnostics and maintenance', names:['Mechanic AI','AutoCare OBD Connect','AutoCare Battery Monitor','AutoCare Predict','AutoCare Recall Monitor','Tire Manager'] },
  { id:'finance', ro:'Finanțe și analiză', en:'Finances and analytics', names:['AutoCare Money','AutoCare Market Value','Monthly Review'] },
  { id:'documents', ro:'Documente și protecție', en:'Documents and protection', names:['Digital Passport','AutoCare Scan','AutoCare Cloud','Accident Assist'] },
  { id:'management', ro:'Administrare', en:'Management', names:['AutoCare Family','Smart Alerts','AutoCare Business'] },
] as const;

export function PremiumModuleDirectory({language, navigate, preview, current, compact = false, smartDrive = false}:{
  language:'ro'|'en'; navigate:(tab:string)=>void; preview?:boolean; current?:string; compact?:boolean; smartDrive?:boolean;
}) {
  const en=language==='en';
  const [query,setQuery]=useState('');
  const [groupId,setGroupId]=useState<string>('');
  const available=premiumModuleEntries(language,preview).filter(section=>section.enabled);
  if(smartDrive&&!preview) available.push({enabled:true,icon:Route,name:'Plan întreținere',copy:en?'Track journeys and navigate.':'Înregistrează călătorii și navighează.'});
  const label=(name:string)=>name==='Plan întreținere'?'SmartDrive GPS':name;
  const terms=normalizeWorkspaceSearch(query).split(/\s+/).filter(Boolean);
  const items=available.filter(({name,copy})=>{
    const parkingTerms=name==='Smart Parking'?' unde am parcat locul mașinii where did I park':'';
    const text=normalizeWorkspaceSearch(label(name)+' '+copy+parkingTerms);
    return terms.every(term=>text.includes(term));
  });
  const groups=moduleGroups.filter(group=>terms.length||!groupId||group.id===groupId);
  const shown=groups.filter(group=>items.some(item=>group.names.some(name=>name===item.name)));
  if(!available.length)return null;

  return <div className="rg-s35-directory" data-compact={compact || undefined}>
    <label className="rg-s35-directory-search"><Search size={18} aria-hidden="true"/>
      <input type="search" aria-label={en?'Search Premium modules':'Caută în modulele Premium'} placeholder={en?'Find a module…':'Găsește un modul…'} value={query} onChange={event=>setQuery(event.target.value)}/>
    </label>
    {!compact&&!terms.length&&<div className="rg-s35-directory-filters" role="group" aria-label={en?'Module categories':'Categorii de module'}>
      <button type="button" aria-pressed={!groupId} onClick={()=>setGroupId('')}>{en?'All':'Toate'}</button>
      {moduleGroups.filter(group=>available.some(item=>group.names.some(name=>name===item.name))).map(group=>
        <button key={group.id} type="button" aria-pressed={groupId===group.id} onClick={()=>setGroupId(group.id)}>{group[language]}</button>)}
    </div>}
    {shown.map(group=>{
      const entries=group.names.flatMap(name=>items.filter(item=>item.name===name));
      return <section className="rg-s35-directory-group" key={group.id}><h3>{group[language]}</h3>
        <ul>
          {entries.map(({icon:Icon,name,copy})=>
            <li key={name}><a className="rg-s35-directory-item" href={workspaceHref('/cont',name)} aria-current={current===name?'page':undefined} onClick={event=>{
              if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
              event.preventDefault();navigate(name);
            }}><span className="rg-s35-directory-icon"><Icon size={20} aria-hidden="true"/></span><span><strong>{label(name)}</strong>{!compact&&<small>{copy}</small>}</span><ChevronRight size={17} aria-hidden="true"/></a></li>
          )}
        </ul>
      </section>;
    })}
    {!shown.length&&<p role="status">{en?'No modules match your search.':'Niciun modul nu corespunde căutării.'}</p>}
  </div>;
}

export function PremiumIntelligenceHub({language,navigate,preview,smartDrive}:{language:'ro'|'en';navigate:(tab:string)=>void;preview?:boolean;smartDrive?:boolean}) {
  const enabled=premiumModuleEntries(language,preview).filter(item=>item.enabled);
  if(!enabled.length)return null;
  return <section className="rg-s35-hub" data-workspace-ui aria-labelledby="premium-intelligence-title">
    <h2 id="premium-intelligence-title">Premium Intelligence</h2>
    <PremiumModuleDirectory language={language} navigate={navigate} preview={preview} smartDrive={smartDrive}/>
  </section>;
}
