'use client';
import {useState} from 'react';
import {ArrowUpRight, Settings2} from 'lucide-react';
import {SignatureDialog} from '../signature-form';
import {useApplicationLanguage, useApplicationLocale} from '../application-locale';
import {navigationModules} from './navigation-catalog';
import {useNavigationPreferences} from './navigation-preferences';

const defaults=['AutoCare Finder','Plan întreținere','Mechanic AI','Documente','Întreținere','Premium'];

export function HomeShortcuts({account,premium,preview,navigate}:{account:string;premium:boolean;preview:boolean;navigate:(tab:string)=>void}) {
  const language=useApplicationLanguage(),en=language==='en';
  const t=(ro:string,english:string)=>en?english:ro;
  const [draft,setDraft]=useState<string[]|null>(null);
  const items=navigationModules(language,premium,preview);
  const prefs=useNavigationPreferences(preview?'':account);
  const byId=new Map(items.map(item=>[item.id,item]));
  const current=(prefs.home??defaults).filter(id=>byId.has(id));
  return <section className="rg-luxury-shortcuts" aria-labelledby="luxury-home-shortcuts">
    <header><h2 id="luxury-home-shortcuts">{t('Scurtături','Shortcuts')}</h2>
      {!preview&&account&&<button type="button" className="rg-luxury-shortcuts-edit" onClick={()=>setDraft(current)}><Settings2 size={17}/>{t('Personalizează','Customise')}</button>}</header>
    <div className="rg-luxury-shortcut-grid">
      {current.map(id=>{
        const item=byId.get(id)!;
        const Icon=item.icon;
        return <button key={id} type="button" onClick={()=>navigate(id)}><Icon size={20} aria-hidden="true"/><strong>{item.label}</strong><ArrowUpRight size={14} aria-hidden="true"/></button>;
      })}
    </div>
    {!current.length&&<p>{t('Alege scurtăturile pe care vrei să le vezi aici.','Choose the shortcuts you want to see here.')}</p>}
    {draft&&<SignatureDialog title={t('Scurtături pe Acasă','Home shortcuts')} icon={Settings2} busy={false} onClose={()=>setDraft(null)} compact>
      <div className="sf-body rg-luxury-home-options">
        <p role="status">{t('Alege până la șase scurtături.','Choose up to six shortcuts.')} · {draft.length}/6</p>
        <div>{items.map(({id,label})=><label key={id}>
          <input type="checkbox" checked={draft.includes(id)} disabled={!draft.includes(id)&&draft.length>=6}
            onChange={()=>setDraft(draft.includes(id)?draft.filter(value=>value!==id):[...draft,id])}/>{label}
        </label>)}</div>
        <footer><button type="button" onClick={()=>setDraft(defaults.filter(id=>byId.has(id)))}>{t('Revino la sugestii','Restore suggestions')}</button>
          <button type="button" className="button primary" onClick={()=>{prefs.saveHome(draft);setDraft(null);}}>{t('Salvează','Save')}</button></footer>
      </div>
    </SignatureDialog>}
  </section>;
}

export function LuxuryOdometer({value,month,onClick}:{value:number;month?:number|null;onClick:()=>void}) {
  const en=useApplicationLanguage()==='en',locale=useApplicationLocale();
  const number=(km:number)=>km.toLocaleString(locale,{maximumFractionDigits:0});
  return <button className="rg-luxury-odometer" type="button" onClick={onClick}>
    <svg viewBox="0 0 96 53" aria-hidden="true">
      <path d="M8 46a40 40 0 0 1 80 0M16 46a32 32 0 0 1 64 0" fill="none" stroke="currentColor" strokeOpacity=".36" strokeWidth="1.5"/>
      <path d="M9 46h6m-2-15 6 2m4-16 5 4m20-14v6m25 4-5 4m15 10-6 2m4 13h6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"/>
      <path d="M23 51h50" fill="none" stroke="currentColor" strokeOpacity=".6" strokeWidth="1.5"/>
    </svg>
    <span><small>{en?'Recorded mileage':'Kilometraj înregistrat'}</small><strong>{number(value)} <span>km</span></strong>
      {month!=null&&<small>+{number(month)} km {en?'this month':'luna aceasta'}</small>}</span>
  </button>;
}
