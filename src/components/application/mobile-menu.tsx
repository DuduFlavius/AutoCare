'use client';

import {useEffect, useRef, useState} from 'react';
import {Bell, CalendarDays, CarFront, ChevronRight, CircleHelp, CreditCard, FileBarChart, Files, Gauge, Headset, History, House, LogOut, MapPin, Navigation, Settings, ShieldCheck, Sparkles, Wallet, Wrench, X} from 'lucide-react';
import { finderAvailable, moneyEnabled, passportEnabled } from '@/lib/premium-release-flags';
import {finderHome,finderMode,workspaceSections} from '@/lib/workspace';
import {useApplicationLanguage} from '../application-locale';

const groups = [
  {ro:'Navigație și localizare',en:'Navigation and locations',entries:[[finderHome,MapPin],['Plan întreținere',Navigation],['Kilometraj',Gauge]]},
  {ro:'Garaj', en:'Garage', entries:[['Dashboard',House],['Garaj',CarFront],['Documente',Files],['Întreținere',Wrench],['Calendar',CalendarDays],['Istoric auto',History]]},
  {ro:'Costuri și asistență', en:'Costs and assistance', entries:[['Cheltuieli',Wallet],['Rapoarte',FileBarChart],['RCA & Rovinietă',ShieldCheck],['AutoCare AI',Sparkles]]},
  {ro:'Premium', en:'Premium', entries:[['Premium',Sparkles],['AutoCare Money',Wallet],['Digital Passport',Files]]},
  {ro:'Cont și suport', en:'Account and support', entries:[['Notificări',Bell],['Setări',Settings],['Abonament',CreditCard],['Centru de suport',Headset],['Centru de ajutor',CircleHelp]]},
] as const;
const destinations = new Map<string, (typeof workspaceSections)[number]>(workspaceSections.map(section=>[section.id,section]));

export default function MobileMenu({active, onClose, name, premium, navigate, onSignOut, preview, signingOut, smartDrive}: {
  active:string; onClose:()=>void; name:string; premium:boolean; navigate:(tab:string)=>Promise<boolean>; onSignOut:()=>void; preview:boolean; signingOut:boolean; smartDrive:boolean;
}) {
  const language = useApplicationLanguage();
  const en = language==='en';
  const panel = useRef<HTMLDialogElement>(null);
  const [closing,setClosing] = useState(false);
  const navigationInFlight = useRef(false);

  useEffect(()=>{
    const dialog = panel.current;
    const trigger = document.activeElement;
    if (!dialog) return;
    dialog.showModal();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return ()=>{
      dialog.close();
      document.body.style.overflow = previousOverflow;
      if(trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({preventScroll:true});
    };
  },[]);

  useEffect(()=>{
    if(!closing)return;
    const fallback=window.setTimeout(onClose,240);
    return ()=>window.clearTimeout(fallback);
  },[closing,onClose]);

  async function select(tab:string) {
    if(closing || navigationInFlight.current)return;
    navigationInFlight.current=true;
    try {
      if(await navigate(tab))setClosing(true);
    } finally {navigationInFlight.current=false;}
  }

  return <dialog ref={panel} className="ac-native-menu" data-visible-dialog data-closing={closing} data-workspace-ui
    aria-labelledby="ac-native-menu-title" onCancel={event=>{event.preventDefault();setClosing(true);}}
    onClick={event=>{if(event.target===event.currentTarget)setClosing(true);}}
    onAnimationEnd={event=>{if(closing&&event.target===event.currentTarget)onClose();}}>
    <div className="ac-native-menu-body">
      <header className="ac-native-menu-head">
        <h2 id="ac-native-menu-title">{en?'Menu':'Meniu'}</h2>
        <button type="button" autoFocus aria-label={en?'Close menu':'Închide meniul'} onClick={()=>setClosing(true)}><X size={21}/></button>
      </header>
      <button type="button" className="ac-native-menu-profile" aria-current={active==='Cont'?'page':undefined} onClick={()=>void select('Cont')}>
        <span className="ac-native-menu-avatar" aria-hidden="true">{name.trim().split(/\s+/).slice(0,2).map(part=>part.charAt(0)).join('')}</span>
        <span><strong data-user-content>{name}</strong><small>{premium?(en?'Premium active':'Premium activ'):(en?'Free account':'Cont gratuit')}</small></span>
        <ChevronRight size={17} aria-hidden="true"/>
      </button>
      <nav className="ac-native-menu-scroll" aria-label={en?'AutoCare sections':'Secțiuni AutoCare'}>
        {groups.map(group=>({...group,entries:group.entries.filter(([id])=>
          (id!==finderHome||premium&&!preview&&finderAvailable())&&(id!=='Plan întreținere'||smartDrive)&&
          (id!=='AutoCare Money'||premium&&moneyEnabled())&&(id!=='Digital Passport'||premium&&passportEnabled()))}))
          .filter(group=>group.entries.length>0).map(group=><section key={group.en} aria-label={group[language]}>
          <h3>{group[language]}</h3>
          {group.entries.map(([id,Icon])=>{
            const item=destinations.get(id);
            if(!item)return null;
            return <button type="button" key={id} aria-current={active===id||id===finderHome&&!!finderMode(active)?'page':undefined} onClick={()=>void select(id)}>
              <Icon size={19} aria-hidden="true"/><span>{item[language]}</span><ChevronRight size={15} aria-hidden="true"/>
            </button>;
          })}
        </section>)}
      </nav>
      <footer><button type="button" onClick={onSignOut} disabled={preview||signingOut}><LogOut size={18} aria-hidden="true"/>{en?'Sign out':'Deconectare'}</button></footer>
    </div>
  </dialog>;
}
