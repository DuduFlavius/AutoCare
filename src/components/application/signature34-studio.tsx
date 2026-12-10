'use client';

import {useId,useState,type ReactNode} from 'react';
import {ArrowLeft, ChevronDown, LayoutGrid, MapPin} from 'lucide-react';
import {SignatureDialog} from '../signature-form';
import {PremiumModuleDirectory,premiumModuleEntries} from './premium-intelligence-hub';
import './signature34.css';
import './signature35.css';
import './signature36.css';
import {signatureProfile} from './signature37';

const signature35Modules: Record<string, string> = {
  "AutoCare Finder":"finder", "AutoCare Service Finder":"finder", "Mechanic AI":"mechanic", "AutoCare Money":"money",
  "AutoCare OBD Connect":"obd", "AutoCare Scan":"scan",
};

export function SignatureStudio({tab,language,preview,premium,navigate,children}:{
  tab:string;language:'ro'|'en';preview:boolean;premium:boolean;navigate:(tab:string)=>unknown;children:ReactNode;
}) {
  const [directory,setDirectory]=useState(false);
  const en=language==='en';
  const entries=premium?premiumModuleEntries(language,preview).filter(entry=>entry.enabled):[];
  const item=entries.find(entry=>entry.name===tab);
  const Icon=tab==='AutoCare Finder'?MapPin:item?.icon??LayoutGrid;
  const edition=signature35Modules[tab]??"workspace";
  return <section data-signature35={edition} data-signature-profile={signatureProfile(tab)} className="ac-standalone-premium ac-v34-studio" aria-labelledby="workspace-page-title" data-workspace-ui>
    <header className="rg-s35-masthead">
      <div className="rg-s35-mark" aria-hidden="true"><Icon size={22}/></div>
      <h1 id="workspace-page-title" tabIndex={-1}>{tab}</h1>
      <div className="ac-v34-studio-actions">
        <button type="button" className="ac-v34-back" onClick={()=>navigate('Premium')}>
          <ArrowLeft size={17} aria-hidden="true"/><span>{en?'Premium directory':'Directorul Premium'}</span>
        </button>
        {(item||tab==='AutoCare Finder')&&<button type="button" className="ac-v34-directory" onClick={()=>setDirectory(true)} aria-label={en?'Switch Premium module':'Schimbă modulul Premium'}>
          <LayoutGrid size={18} aria-hidden="true"/>
        </button>}
      </div>
    </header>
    {children}
    {directory&&<SignatureDialog title={en?'Premium modules':'Module Premium'} icon={LayoutGrid} compact busy={false} onClose={()=>setDirectory(false)}>
      <div className="sf-body">
        <PremiumModuleDirectory language={language} preview={preview} current={tab} compact navigate={name=>{
          setDirectory(false);if(name!==tab)navigate(name);
        }}/>
      </div>
    </SignatureDialog>}
  </section>;
}

export function SignatureMapWorkspace({tools,map,sheet,label,sheetLabel,tone='map'}:{
  tools?:ReactNode;map:ReactNode;sheet:ReactNode;label:string;sheetLabel:string;tone?:'map'|'parking'|'journey';
}) {
  const id=useId();
  const [expanded,setExpanded]=useState(true);
  return <div className="ac-v34-map-workspace" data-map-tone={tone}>
    <div className="ac-v34-map-stage" role="region" aria-label={label}>{map}{tools&&<div className="ac-v34-map-tools">{tools}</div>}</div>
    <aside className="ac-v34-map-sheet" data-expanded={expanded}>
      <button className="rg-atlas-sheet-toggle" type="button" aria-controls={id} aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>
        {sheetLabel}<ChevronDown size={18} aria-hidden="true"/>
      </button>
      <div id={id} className="rg-atlas-sheet-body">{sheet}</div>
    </aside>
  </div>;
}
