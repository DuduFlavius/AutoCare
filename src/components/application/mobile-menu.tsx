'use client';

import {useEffect, useRef, useState} from 'react';
import {ChevronRight, Clock3, Gauge, LogOut, Search, Star, X} from 'lucide-react';
import {findNavigationModules, navigationGroups, navigationModules, type NavigationModule} from './navigation-catalog';
import {useNavigationPreferences} from './navigation-preferences';
import {useApplicationLanguage} from '../application-locale';
import {finderHome,finderTabs} from '@/lib/workspace';

const featured=[finderHome,finderTabs.parking,'Plan întreținere','Mechanic AI','Documente','Întreținere','Premium'];

export default function MobileMenu({active, onClose, name, premium, navigate, onSignOut, preview, signingOut, accountId,onOpenTracker}: {
  active:string; onClose:()=>void; name:string; premium:boolean; navigate:(tab:string)=>Promise<boolean>; onSignOut:()=>void; preview:boolean; signingOut:boolean; accountId:string;onOpenTracker?:()=>Promise<boolean>;
}) {
  const language = useApplicationLanguage();
  const en = language==='en';
  const panel = useRef<HTMLDialogElement>(null);
  const [query,setQuery]=useState('');
  const [selectedGroup,setSelectedGroup]=useState('');
  const prefs=useNavigationPreferences(preview?'':accountId);
  const items=navigationModules(language,premium,preview);
  const menuItems=items.filter(item=>!item.searchOnly);
  const byId=new Map(menuItems.map(item=>[item.id,item]));
  const resolve=(ids:string[])=>ids.flatMap(id=>{const item=byId.get(id);return item?[item]:[];});
  const searchResults=query.trim()?findNavigationModules(items,query):null;
  const showTracker=!!onOpenTracker&&(!query.trim()?(!selectedGroup):/trip|track|gps|kilomet|deplas/i.test(query));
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

  function renderGroup(title:string,entries:NavigationModule[],GroupIcon?:typeof Star) {
    if(!entries.length)return null;
    return <section className="rg-luxury-menu-section" aria-label={title}><h3>{GroupIcon&&<GroupIcon size={15}/>} {title}</h3>
      {entries.map(({id,icon:Icon,label,description,premium:paid})=>{
        const starred=prefs.favorites.includes(id);
        return <div key={id} className="rg-luxury-menu-entry">
          <button type="button" aria-current={active===id?'page':undefined} onClick={()=>void select(id)}>
            <Icon size={19} aria-hidden="true"/><span><strong>{label}</strong>{paid&&<small className="rg-menu-premium">Premium</small>}
              {description&&<span>{description}</span>}</span><ChevronRight size={15} aria-hidden="true"/>
          </button>
          {!preview&&accountId&&<button type="button" className="rg-menu-star" aria-pressed={starred}
            aria-label={(en?'Favourite: ':'Favorit: ')+label} onClick={()=>prefs.toggleFavorite(id)}><Star size={18}/></button>}
        </div>;
      })}
    </section>;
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
      <div className="rg-luxury-menu-controls">
        <label><Search size={19} aria-hidden="true"/>
          <input type="search" value={query} onChange={event=>setQuery(event.target.value)}
            aria-label={en?'Search modules and features':'Caută module și funcții'}
            placeholder={en?'Search modules and features…':'Caută module și funcții…'}/>
          {query&&<button type="button" className="rg-luxury-search-clear" onClick={()=>setQuery('')}
            aria-label={en?'Clear search':'Golește căutarea'}><X size={16} aria-hidden="true"/></button>}
        </label>
        {!searchResults&&<div className="rg-luxury-menu-groups" role="group" aria-label={en?'Navigation categories':'Categorii de navigare'}>
          <button type="button" aria-pressed={!selectedGroup} onClick={()=>setSelectedGroup('')}>{en?'Quick access':'Acces rapid'}</button>
          {navigationGroups.map(group=><button type="button" key={group.id} aria-pressed={selectedGroup===group.id}
            onClick={()=>setSelectedGroup(group.id)}>{group[language]}</button>)}
        </div>}
      </div>
      <nav className="ac-native-menu-scroll" aria-label={en?'AutoCare sections':'Secțiuni AutoCare'}>
        {showTracker&&<section className="rg-luxury-menu-section" aria-label="Trip Tracker"><div className="rg-luxury-menu-entry">
          <button type="button" onClick={async()=>{if(!closing&&await onOpenTracker?.())setClosing(true);}}>
            <Gauge size={19} aria-hidden="true"/><span><strong>Trip Tracker</strong><span>{en?'Record a trip':'Înregistrează o deplasare'}</span></span><ChevronRight size={15} aria-hidden="true"/>
          </button>
        </div></section>}
        {searchResults?<>{renderGroup(en?'Search results':'Rezultate',searchResults)}{!searchResults.length&&!showTracker&&<p role="status">{en?'No matching modules.':'Niciun modul găsit.'}</p>}</>
          :selectedGroup?renderGroup(navigationGroups.find(group=>group.id===selectedGroup)?.[language]??'',menuItems.filter(item=>item.group===selectedGroup))
          :<>
            {renderGroup(en?'Favourites':'Favorite',resolve(prefs.favorites),Star)}
            {renderGroup(en?'Recent':'Recente',resolve(prefs.recents).slice(0,4),Clock3)}
            {renderGroup(en?'Suggested':'Recomandate',resolve(featured.filter(id=>!prefs.favorites.includes(id)&&!prefs.recents.slice(0,4).includes(id))))}
          </>}
      </nav>
      <footer><button type="button" onClick={onSignOut} disabled={preview||signingOut}><LogOut size={18} aria-hidden="true"/>{en?'Sign out':'Deconectare'}</button></footer>
    </div>
  </dialog>;
}
