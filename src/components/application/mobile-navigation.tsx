'use client';
import { House, MapPin, Ellipsis, CarFront, Plus, Navigation, Gauge, ChartNoAxesCombined } from 'lucide-react';
import { useApplicationLanguage } from '../application-locale';
import { finderHome, finderMode, mobileWorkspaceSections, workspaceHref } from '@/lib/workspace';
const icons = [House, CarFront, MapPin, Plus, Navigation, Ellipsis];
export default function MobileNavigation({ tab, navigate, path, onAdd, onMenu, menuOpen, smartDrive, android, finder }: { android?:boolean; finder?:boolean; tab: string; navigate: (tab: string) => Promise<boolean>; path: string; onAdd: () => void; onMenu:()=>void; menuOpen:boolean; smartDrive:boolean }) {
  const language = useApplicationLanguage();
  return <nav className="rg-mobile-dock" data-finder={!!finder} aria-label={language === 'en' ? 'Main navigation' : 'Navigare principală'} data-workspace-ui>{mobileWorkspaceSections.map((section,index) => {
    const isDrive=section.id==='Plan întreținere';
    const Icon=isDrive&&android?ChartNoAxesCombined:isDrive&&!smartDrive?Gauge:icons[index], isAdd=section.id==='Acțiuni';
    const destination=isDrive&&android?'Rapoarte':isDrive&&!smartDrive?'Kilometraj':section.id;
    const label=isDrive&&android?(language==='en'?'Reports':'Rapoarte'):isDrive&&!smartDrive?(language==='en'?'Mileage':'Kilometraj'):section[language];
    if(section.id===finderHome&&!finder)return null;
    const active=destination===tab||destination===finderHome&&!!finderMode(tab);
    if(section.id==='Mai multe')return <button key={section.id} type="button" className="rg-dock-more" aria-haspopup="dialog" aria-expanded={menuOpen} onClick={onMenu}><Icon size={21}/><span>{label}</span></button>;
    return isAdd ? <button key={section.id} type="button" aria-label={label} title={label} className="rg-dock-add" onClick={onAdd}><Icon size={21}/><span>{label}</span></button> : <a key={section.id} href={workspaceHref(path,destination)} aria-label={label} title={label} aria-current={active ? 'page' : undefined} className={active ? 'active' : ''} onClick={e => { if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return; e.preventDefault();navigate(destination); }}><Icon size={21}/><span>{label}</span></a>;
  })}</nav>;
}
