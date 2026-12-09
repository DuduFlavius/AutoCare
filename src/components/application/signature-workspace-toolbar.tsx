'use client';

import {ArrowLeft, BatteryCharging, CalendarDays, CarFront, ChartNoAxesCombined, CircleGauge, Fuel, ShieldAlert, Sparkles, Wrench} from 'lucide-react';
import {FilterSelect} from '../filter-select';
import {premiumModuleEntries} from './premium-intelligence-hub';
import './signature331.css';

const identities = {
  'Mechanic AI': {icon:Sparkles, tone:'diagnosis'},
  'AutoCare Market Value': {icon:ChartNoAxesCombined,tone:'finance'},
  'AutoCare Fuel Finder': {icon:Fuel,tone:'map'},
  'AutoCare Service Finder': {icon:Wrench,tone:'map'},
  'AutoCare Travel': {tone:'map'},
  'Smart Parking': {tone:'map'},
  'AutoCare OBD Connect': {icon:CircleGauge,tone:'diagnosis'},
  'AutoCare Battery Monitor': {icon:BatteryCharging,tone:'diagnosis'},
  'AutoCare Recall Monitor': {icon:ShieldAlert,tone:'safety'},
  'AutoCare Predict': {tone:'care'},
  'Smart Alerts': {tone:'safety'},
  'Accident Assist': {tone:'safety'},
  'Digital Passport': {icon:CarFront,tone:'garage'},
  'Tire Manager': {tone:'care'},
  'AutoCare Money': {tone:'finance'},
  'Monthly Review': {icon:CalendarDays,tone:'finance'},
} as const;

export function SignatureWorkspaceToolbar({tab,language,preview,premium,navigate}:{
  tab:string;language:'ro'|'en';preview:boolean;premium:boolean;navigate:(tab:string)=>unknown;
}){
  const en=language==='en';
  const entries=premium?premiumModuleEntries(language,preview).filter(entry=>entry.enabled):[];
  const current=entries.find(entry=>entry.name===tab);
  const identity=identities[tab as keyof typeof identities];
  const Icon=identity&&'icon' in identity?identity.icon:current?.icon;
  return <nav className="ac-signature-workspace-bar" data-tone={identity?.tone??'garage'} aria-label={en?'Premium navigation':'Navigare Premium'}>
    <button type="button" className="ac-signature-directory-button" onClick={()=>navigate('Premium')}>
      <ArrowLeft size={17} aria-hidden="true"/>{en?'Premium directory':'Directorul Premium'}
    </button>
    {current&&Icon&&<div className="ac-signature-current">
      <span className="ac-signature-module-icon"><Icon size={20} aria-hidden="true"/></span>
      <FilterSelect aria-label={en?'Switch Premium module':'Schimbă modulul Premium'} value={tab} onChange={event=>navigate(event.target.value)}>
        {entries.map(entry=><option key={entry.name} value={entry.name}>{entry.name}</option>)}
      </FilterSelect>
    </div>}
  </nav>;
}
