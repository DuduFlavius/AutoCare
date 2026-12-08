'use client';

import { BellRing, CalendarClock, ChevronRight, FileScan, FolderLock, WalletCards, Users, Route, MapPin, CircleDot, Building2, Camera, Cloud } from 'lucide-react';

import { useState } from 'react';
import { workspaceHref } from '@/lib/workspace';
import {
  localScanEnabled, predictEnabled, moneyEnabled, passportEnabled, smartAlertsEnabled, monthlyReviewEnabled, signature30Enabled, signature31Enabled,
} from '@/lib/premium-release-flags';

export function premiumModuleEntries(language:'ro'|'en', preview=false) {
  const en=language==='en';
  return [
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
    { enabled: !preview && signature31Enabled('mechanic'), icon: FileScan, name: 'Mechanic AI', copy: en ? 'Review symptoms and recorded maintenance.' : 'Consultă simptomele și lucrările înregistrate.' },
    { enabled: !preview && signature31Enabled('market'), icon: WalletCards, name: 'AutoCare Market Value', copy: en ? 'Compare relevant asking prices.' : 'Compară prețuri de listare relevante.' },
    { enabled: !preview && signature31Enabled('fuel'), icon: MapPin, name: 'AutoCare Fuel Finder', copy: en ? 'Find stations and verify available prices.' : 'Găsește stații și verifică prețurile disponibile.' },
    { enabled: !preview && signature31Enabled('recall'), icon: BellRing, name: 'AutoCare Recall Monitor', copy: en ? 'Review and track recall notices.' : 'Consultă și urmărește campaniile de rechemare.' },
    { enabled: !preview && signature31Enabled('service'), icon: MapPin, name: 'AutoCare Service Finder', copy: en ? 'Find nearby workshops by specialisation.' : 'Găsește ateliere după specializare.' },
    { enabled: !preview && signature31Enabled('battery'), icon: CircleDot, name: 'AutoCare Battery Monitor', copy: en ? 'Record and compare battery voltage.' : 'Înregistrează și compară tensiunea bateriei.' },
    { enabled: !preview && signature31Enabled('obd'), icon: FileScan, name: 'AutoCare OBD Connect', copy: en ? 'Review read-only diagnostic data.' : 'Consultă datele de diagnostic în citire.' },
  ];
}

export function PremiumIntelligenceHub({ language, navigate, preview }: {
  language: 'ro' | 'en';
  navigate: (tab: string) => void;
  preview?: boolean;
}) {
  const en=language==='en';
  const [query,setQuery]=useState('');
  const normalize=(text:string)=>text.normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase();
  const available=premiumModuleEntries(language,preview).filter(section=>section.enabled);
  const items=available.filter(({name,copy})=>normalize(name+' '+copy).includes(normalize(query.trim())));
  if(!available.length)return null;
  const groups=[
    {label:en?'Garage and finances':'Garaj și finanțe',names:['Digital Passport','AutoCare Scan','AutoCare Money','Monthly Review','AutoCare Family','AutoCare Business','AutoCare Cloud','AutoCare Market Value']},
    {label:en?'Maintenance and safety':'Întreținere și siguranță',names:['AutoCare Predict','Smart Alerts','Mechanic AI','Tire Manager','AutoCare Recall Monitor','AutoCare Battery Monitor','AutoCare OBD Connect']},
    {label:en?'On the road':'Pe drum',names:['AutoCare Travel','Smart Parking','Accident Assist','AutoCare Fuel Finder','AutoCare Service Finder']},
  ];
  return <section className="card ac-premium-directory" data-workspace-ui aria-labelledby="premium-intelligence-title">
    <div className="ac-directory-heading"><h2 id="premium-intelligence-title">Premium Intelligence</h2>
      <input type="search" aria-label={en?'Search Premium modules':'Caută în modulele Premium'} placeholder={en?'Find a module…':'Găsește un modul…'} value={query} onChange={event=>setQuery(event.target.value)}/>
    </div>
    {groups.map(group=>{
      const entries=items.filter(({name})=>group.names.includes(name));
      return entries.length>0&&<section key={group.label}><h3>{group.label}</h3>
        <div className="premium-intelligence-links">
          {entries.map(({icon:Icon,name,copy})=>
            <a className="button" key={name} href={workspaceHref('/cont',name)} onClick={event=>{
              if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
              event.preventDefault();navigate(name);
            }}><Icon size={20} aria-hidden="true"/><span><strong>{name}</strong><small>{copy}</small></span><ChevronRight size={17} aria-hidden="true"/></a>
          )}
        </div>
      </section>;
    })}
    {!items.length&&<p role="status">{en?'No modules match your search.':'Niciun modul nu corespunde căutării.'}</p>}
  </section>;
}
