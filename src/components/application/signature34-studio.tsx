'use client';

import {useState,type ReactNode} from 'react';
import {ArrowLeft, ChevronRight, LayoutGrid} from 'lucide-react';
import {SignatureDialog} from '../signature-form';
import {premiumModuleEntries} from './premium-intelligence-hub';
import './signature34.css';
import './signature35.css';

const signature35Modules: Record<string, string> = {
  "AutoCare Service Finder":"finder", "Mechanic AI":"mechanic", "AutoCare Money":"money",
  "AutoCare OBD Connect":"obd", "AutoCare Scan":"scan",
};

export function SignatureStudio({tab,language,preview,premium,navigate,children}:{
  tab:string;language:'ro'|'en';preview:boolean;premium:boolean;navigate:(tab:string)=>unknown;children:ReactNode;
}) {
  const [directory,setDirectory]=useState(false);
  const en=language==='en';
  const entries=premium?premiumModuleEntries(language,preview).filter(entry=>entry.enabled):[];
  const item=entries.find(entry=>entry.name===tab);
  const Icon=item?.icon??LayoutGrid;
  const edition=signature35Modules[tab];
  return <section data-signature35={edition} className="ac-standalone-premium ac-v34-studio" aria-labelledby="workspace-page-title" data-workspace-ui>
    <header className={edition?"rg-s35-masthead":"rg-v34-identity ac-v34-identity"}>
      <div className={edition?"rg-s35-mark":"ac-v34-brand-token"} aria-hidden="true"><Icon size={22}/></div>
      <h1 id="workspace-page-title" tabIndex={-1}>{tab}</h1>
      <div className="ac-v34-studio-actions">
        <button type="button" className="ac-v34-back" onClick={()=>navigate('Premium')}>
          <ArrowLeft size={17} aria-hidden="true"/><span>{en?'Premium directory':'Directorul Premium'}</span>
        </button>
        {item&&<button type="button" className="ac-v34-directory" onClick={()=>setDirectory(true)} aria-label={en?'Switch Premium module':'Schimbă modulul Premium'}>
          <LayoutGrid size={18} aria-hidden="true"/>
        </button>}
      </div>
    </header>
    {children}
    {directory&&<SignatureDialog title={en?'Premium modules':'Module Premium'} icon={LayoutGrid} compact busy={false} onClose={()=>setDirectory(false)}>
      <div className="sf-body ac-v34-directory-list" role="navigation" aria-label={en?'Premium modules':'Module Premium'}>
        {entries.map(({name,icon:EntryIcon})=><button type="button" key={name} aria-current={name===tab?'page':undefined} onClick={()=>{
          setDirectory(false);if(name!==tab)navigate(name);
        }}><EntryIcon size={19}/><span>{name}</span><ChevronRight size={17}/></button>)}
      </div>
    </SignatureDialog>}
  </section>;
}

export function SignatureMapWorkspace({tools,map,sheet,label,tone='map'}:{
  tools?:ReactNode;map:ReactNode;sheet:ReactNode;label:string;tone?:'map'|'parking'|'journey';
}) {
  return <div className="ac-v34-map-workspace" data-map-tone={tone}>
    <div className="ac-v34-map-stage" role="region" aria-label={label}>{map}{tools&&<div className="ac-v34-map-tools">{tools}</div>}</div>
    <aside className="ac-v34-map-sheet">{sheet}</aside>
  </div>;
}
