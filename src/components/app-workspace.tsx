'use client';
import { premiumModuleEntries } from './application/premium-intelligence-hub';
import {finderAvailable,finderModeEnabled,signature27Qa} from '@/lib/premium-release-flags';
import {nativeNavigation} from '@/lib/native-tracking';
import {FilterSelect} from '@/components/filter-select';

import { useState, useEffect, useDeferredValue, type ReactNode } from 'react';
import ReferenceArtwork,{type ReferenceArtworkName} from './reference-artwork';
import {
  House,
  MapPin,
  ChevronDown,
  CarFront,
  Files,
  History,
  Wrench,
  CalendarDays,
  Route,
  Gauge,
  Wallet,
  BellRing,
  Star,
  CreditCard,
  Headset,
  Settings,
  ArrowUpRight,
  Search,
  Plus,
  ArrowRight,
} from 'lucide-react';
import { finderHome, finderMode,
  workspaceSections,
  workspaceHref,
} from '@/lib/workspace';
import { normalizeSearch, relevantResults } from '@/lib/relevant-search';
import { canonicalVehicleMake, vehicleMakeAliases } from '@/lib/vehicle-catalog-local';
import type { dashboard } from '@/lib/service';
type Data = Awaited<ReturnType<typeof dashboard>>;
type Language = 'ro' | 'en';
const referenceIcons:Record<string,ReferenceArtworkName>={Dashboard:'nav-home',Garaj:'nav-car','Întreținere':'nav-service',Calendar:'nav-calendar',Cheltuieli:'nav-expenses',Rapoarte:'nav-reports','Istoric auto':'nav-history',Documente:'nav-documents','Plan întreținere':'nav-gps','Notificări':'nav-bell','Setări':'nav-settings','Centru de suport':'nav-support',Cont:'nav-account'};
const icons = {
  home: House,
  car: CarFront,
  files: Files,
  history: History,
  wrench: Wrench,
  calendar: CalendarDays,
  route: Route,
  gauge: Gauge,
  wallet: Wallet,
  bell: BellRing,
  premium: Star,
  credit: CreditCard,
  support: Headset,
  settings: Settings,
};
export function WorkspaceNavigation({
  tab,
  language,
  navigate,
  notifications = 0,
  support = 0,
  premium = false,
  path = '/cont',
}: {
  tab: string;
  language: Language;
  navigate: (tab: string) => Promise<boolean>;
  notifications?: number;
  support?: number;
  premium?: boolean;
  path?: string;
}) {
  const [androidNavigation,setAndroidNavigation]=useState(false);
  useEffect(()=>setAndroidNavigation(nativeNavigation.available()),[]);
  return (
    <nav
      className="ws-navigation"
      aria-label={language === 'en' ? 'Application sections' : 'Secțiunile aplicației'}
      data-workspace-ui
    >
      {[
        {ro:'Condus',en:'Driving',ids:['Dashboard','Garaj',...(premium&&finderAvailable()?['AutoCare Finder']:[]),'Plan întreținere','Kilometraj']},
        {ro:'Evidență',en:'Records',ids:['Cheltuieli','Întreținere','Documente','Rapoarte','Calendar']},
        {ro:'Asistență',en:'Assistance',ids:['AutoCare AI','Centru de suport','Centru de ajutor']},
        {ro:'Premium',en:'Premium',ids:premium?premiumModuleEntries(language).filter(entry=>entry.enabled&&['AutoCare Money','Digital Passport'].includes(entry.name)).map(entry=>entry.name):[]},
        {ro:'Aplicație',en:'Application',ids:['Notificări','Setări']},
        {ro:'Mai multe',en:'More',ids:['RCA & Rovinietă','Istoric auto','Premium','Abonament','Cont'],collapsed:true},
      ].filter(group=>group.ids.length).map(group => {const Group=group.collapsed?'details':'div';return <Group className="ws-nav-group" key={group.en}>{group.collapsed?<summary>{group[language]}<ChevronDown size={15} aria-hidden="true"/></summary>:<p>{group[language]}</p>}{group.ids.filter(id=>androidNavigation||signature27Qa()||id!=='Plan întreținere').map(id => {
        const section=workspaceSections.find(section=>section.id===id)!;
        const Icon=id===finderHome?MapPin:icons[section.icon];
        const count=id==='Notificări'?notifications:id==='Centru de suport'?support:0;
        const label = id==='Dashboard' ? (language==='en'?'Home':'Acasă') : id==='Garaj'?(language==='en'?'Garage':'Garaj'):id==='Cont'?(language==='en'?'Settings':'Setări'):id==='Rapoarte'?(language==='en'?'Reports':'Rapoarte'):id==='Setări'?(language==='en'?'Settings':'Setări'):section[language];
        return <a href={workspaceHref(path,id)} key={id} aria-current={tab===id||id===finderHome&&!!finderMode(tab)?'page':undefined} className={tab===id||id===finderHome&&!!finderMode(tab)?'active':''} onClick={event=>{if(event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;event.preventDefault();navigate(id);}}>{referenceIcons[id]?<ReferenceArtwork name={referenceIcons[id]} width={32} height={32}/>:<Icon size={18}/>}<span>{label}</span>{count>0&&<span className="ws-nav-count">{count}</span>}{id==='Premium'&&premium&&<small className="ws-premium-state">{language==='en'?'Active':'Activ'}</small>}</a>;
      })}</Group>;})}
    </nav>
  );
}
export function WorkspaceLauncher({
  data,
  language,
  navigate,
  onRecord,
  onVehicle,
  onCreate,
}: {
  data: Data | null;
  language: Language;
  navigate: (tab: string) => void;
  onRecord: (record: Data['records'][number]) => void;
  onVehicle: (id: string) => void;
  onCreate: (kind: 'vehicle' | 'document' | 'service' | 'expense') => void;
}) {
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query);
  const searching = Boolean(normalizeSearch(deferred));
  const [androidNavigation,setAndroidNavigation]=useState(false);
  useEffect(()=>setAndroidNavigation(nativeNavigation.available()),[]);
  const entitled = new Set(data?.premium?premiumModuleEntries(language).filter(entry=>entry.enabled).map(entry=>entry.name):[]);
  const sections = relevantResults(workspaceSections.filter(s=>(androidNavigation||signature27Qa()||s.id!=='Plan întreținere') && (s.id===finderHome?!!data?.premium&&finderAvailable():s.group!=='premium'||entitled.has(s.id)||!!data?.premium&&!!finderMode(s.id)&&finderModeEnabled(finderMode(s.id)!))),deferred,s=>[s[language],s.ro,s.en,s.id]);
  const cars = data?.vehicles.filter((v) => !v.archived) || [];
  const carById = new Map(cars.map(car => [car.id, car]));
  const records = searching
    ? relevantResults(data?.records.filter(r=>!r.cancelled&&carById.has(r.vehicleId))??[],deferred,
      r=>[r.title,r.category,r.provider,carById.get(r.vehicleId)?.plate])
    : [];
  const carResults = searching
    ? relevantResults(cars,deferred,v=>[v.brand,v.model,v.plate,v.brand+' '+v.model,...vehicleMakeAliases(canonicalVehicleMake(v.brand))])
    : [];
  const t = (ro: string, en: string) => (language === 'en' ? en : ro);
  return (
    <div className="ws-launcher" data-workspace-ui data-searching={!!query}>
      <label className="ws-search-field">
        <Search size={20} />
        <span className="sr-only">{t('Caută în aplicație', 'Search the application')}</span>
        <input
          autoFocus
          type="search"
          onKeyDown={event => {
            if (event.key !== 'ArrowDown') return;
            const first = event.currentTarget.closest('.ws-launcher')?.querySelector<HTMLButtonElement>('.ws-launch-results button');
            if (first) { event.preventDefault(); first.focus(); }
          }}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t(
            'Secțiuni, mașini, documente, intervenții…',
            'Sections, vehicles, documents, maintenance…',
          )}
        />
        <kbd>ESC</kbd>
      </label>
      {!query && (
        <div className="ws-launch-actions">
          {(
            [
              ['vehicle', 'Mașină', 'Vehicle'],
              ['document', 'Document', 'Document'],
              ['service', 'Intervenție', 'Maintenance'],
              ['expense', 'Cheltuială', 'Expense'],
            ] as const
          ).map(([kind, ro, en]) => (
            <button
              type="button"
              key={kind}
              disabled={!data || (kind !== 'vehicle' && !cars.length)}
              onClick={() => onCreate(kind)}
            >
              <Plus size={16} />
              {t(ro, en)}
            </button>
          ))}
        </div>
      )}
      <div className="ws-launch-results" aria-live="polite" onKeyDown={event => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        const buttons = Array.from(event.currentTarget.querySelectorAll('button'));
        const index = buttons.findIndex(button => button === event.target);
        if (index < 0) return;
        const next = index + (event.key === 'ArrowDown' ? 1 : -1);
        if (next === buttons.length) return;
        event.preventDefault();
        if (next < 0) event.currentTarget.closest('.ws-launcher')?.querySelector('input')?.focus();
        else buttons[next]?.focus();
      }}>
        {!!sections.length && (
          <>
            <h3>{t('Navigare rapidă', 'Quick navigation')}</h3>
            {sections.map((s) => {
              const Icon = icons[s.icon];
              return (
                <button type="button" key={s.id} onClick={() => navigate(s.id)}>
                  <Icon size={19} />
                  <strong>{s[language]}</strong>
                  <ArrowRight size={16} />
                </button>
              );
            })}
          </>
        )}
        {!!carResults.length && (
          <>
            <h3>{t('Mașini', 'Vehicles')}</h3>
            {carResults.slice(0, 8).map((v) => (
              <button type="button" key={v.id} onClick={() => onVehicle(v.id)}>
                <CarFront size={19} />
                <span>
                  <strong data-user-content>
                    {v.brand} {v.model}
                  </strong>
                  <small>{v.plate}</small>
                </span>
                <ArrowUpRight size={16} />
              </button>
            ))}
          </>
        )}
        {!!records.length && (
          <>
            <h3>
              {t('Înregistrări din garaj', 'Garage records')} · {records.length}
            </h3>
            {records.slice(0, 20).map((r) => (
              <button type="button" key={r.id} onClick={() => onRecord(r)}>
                <Files size={19} />
                <span>
                  <strong data-user-content>{r.title}</strong>
                  <small>
                    {r.category} · {carById.get(r.vehicleId)?.plate}
                  </small>
                </span>
                <ArrowUpRight size={16} />
              </button>
            ))}
          </>
        )}
        {!sections.length && !carResults.length && !records.length && (
          <p className="ws-search-empty">
            {t(
              'Niciun rezultat. Încearcă numărul mașinii sau numele unei secțiuni.',
              'No results. Try a vehicle plate or a section name.',
            )}
          </p>
        )}
        {records.length > 20 && (
          <p>
            {t(
              'Rafinează căutarea pentru mai multe rezultate.',
              'Refine your search to see more results.',
            )}
          </p>
        )}
      </div>
    </div>
  );
}
const moduleCopy: Record<string, { title: [string, string]; description: [string, string] }> = {
  'AutoCare AI': { title: ['AutoCare AI', 'AutoCare AI'], description: ['Analiză, conversații și scanare documente pentru vehiculul tău.', 'Analysis, conversations and document scanning for your vehicle.'] },
  Garaj: { title: ['Garajul meu', 'My garage'], description: ['Alege o mașină pentru a deschide fișa, actele și istoricul ei.', 'Choose a vehicle to see its details, documents and history.'] },
  'Întreținere': { title: ['Întreținere și service', 'Maintenance & service'], description: ['Ulei, distribuție și revizii, calculate după termenele și kilometrajul mașinii.', 'Oil, timing and service based on the vehicle’s mileage and due dates.'] },
  Documente: { title: ['Documente auto', 'Vehicle documents'], description: ['Vezi actele valabile, cele care expiră și fișierele atașate.', 'See valid documents, upcoming expirations and attachments.'] },
  Cheltuieli: { title: ['Cheltuieli auto', 'Vehicle expenses'], description: ['Compară costurile pe luni, categorii și mașini.', 'Compare costs by month, category and vehicle.'] },
  Notificări: { title: ['Centrul de notificări', 'Notifications'], description: ['Consultă alertele de service și expirare și verifică opțiunile de livrare.', 'Review service and expiration alerts and check delivery options.'] },
  Calendar: { title: ['Calendar auto', 'Vehicle calendar'], description: ['Consultă termenele și lucrările programate pentru luna aleasă.', 'Review deadlines and planned work for the selected month.'] },
  Abonament: { title: ['Abonamentul meu', 'My subscription'], description: ['Vezi planul activ, beneficiile și facturile.', 'See your active plan, benefits and invoices.'] },
  Rapoarte: { title: ['Rapoarte și exporturi', 'Reports & exports'], description: ['Consultă și exportă evidența din garajul tău.', 'Review and export the records in your garage.'] },
  Premium: { title: ['Spațiul Premium', 'Premium workspace'], description: ['Acces la rapoarte și instrumentele avansate de întreținere.', 'Access reports and advanced maintenance tools.'] },
  'Plan întreținere': { title: ['SmartDrive GPS', 'SmartDrive GPS'], description: ['Înregistrează o călătorie, consultă istoricul sau explorează AutoCare Maps.', 'Record a drive, review trip history or explore AutoCare Maps.'] },
  Kilometraj: { title: ['Kilometrajul mașinilor', 'Vehicle mileage'], description: ['Actualizează citirile și urmărește distanța rămasă până la service.', 'Update readings and review the distance left until service.'] },
  'Istoric auto': { title: ['Istoric auto', 'Vehicle history'], description: ['Consultă intervențiile, documentele și costurile în ordine cronologică.', 'Review service, documents and expenses in chronological order.'] },
  'Setări': { title: ['Profil și setări', 'Profile & settings'], description: ['Gestionează datele contului, notificările și preferințele aplicației.', 'Manage account details, notifications and app preferences.'] },
  'Centru de suport': { title: ['Centrul de suport', 'Support center'], description: ['Deschide o solicitare și consultă conversațiile cu echipa AutoCare.', 'Open a request and review conversations with the AutoCare team.'] },
};

export function WorkspaceModuleHeader({ tab, language, children }: { tab: string; language: Language; children?: ReactNode }) {
  const section = workspaceSections.find(item => item.id === tab);
  const [androidNavigation,setAndroidNavigation]=useState(false);
  useEffect(()=>setAndroidNavigation(nativeNavigation.available()),[]);
  const copy = tab==='Plan întreținere'&&!androidNavigation&&!signature27Qa()?{title:['SmartDrive GPS','SmartDrive GPS'],description:['Navigație pentru Android.','Navigation for Android.']}:moduleCopy[tab];
  const lang = language === 'en' ? 1 : 0;
  const Icon=section?icons[section.icon]:undefined;
  return (
    <header className="rg-page-heading" data-workspace-ui>
      <div className="rg-page-heading-identity">
        {Icon&&<span className="rg-page-heading-mark" aria-hidden="true"><Icon size={20}/></span>}
        <div>
          <h1 id="workspace-page-title" tabIndex={-1}>{copy?.title[lang] ?? section?.[language] ?? tab}</h1>
          {copy && <p className="muted small">{copy.description[lang]}</p>}
        </div>
      </div>
      {children}
    </header>
  );
}

export function WorkspaceContext({
  tab,
  language,
  navigate,
}: {
  tab: string;
  language: Language;
  navigate: (tab: string) => Promise<boolean>;
}) {
  const section = workspaceSections.find((s) => s.id === tab);
  if (!section || ['Dashboard', 'Cont'].includes(tab)) return null;
  return (
    <nav
      className="ws-context-nav"
      aria-label={language === 'en' ? 'Related sections' : 'Secțiuni asociate'}
      data-workspace-ui
    >
      {workspaceSections
        .filter((s) => s.group === section.group)
        .map((s) => (
          <button
            type="button"
            key={s.id}
            aria-current={s.id === tab ? 'page' : undefined}
            onClick={() => navigate(s.id)}
          >
            {s[language]}
          </button>
        ))}
    </nav>
  );
}
export function WorkspaceOverview({
  data,
  language,
  money,
  navigate,
}: {
  data: Data;
  language: Language;
  money: (bani: number) => string;
  navigate: (tab: string) => Promise<boolean>;
}) {
  const active = data.vehicles.filter((v) => !v.archived);
  const docs = data.records.filter(
    (r) => r.kind === 'document' && !r.cancelled && active.some((v) => v.id === r.vehicleId),
  );
  const attention = docs.filter((r) => r.status.days !== null && r.status.days <= 30).length;
  const cost = money(data.summary.monthBani);
  const stats = [
    {
      tab: 'Garaj',
      ro: 'Mașini active',
      en: 'Active vehicles',
      value: active.length,
      info: language === 'en' ? 'Your personal fleet' : 'Garajul tău personal',
      Icon: CarFront,
    },
    {
      tab: 'Documente',
      ro: 'Acte în atenție',
      en: 'Documents to review',
      value: attention,
      info:
        language === 'en'
          ? 'Overdue or due within 30 days'
          : 'Expirate sau în următoarele 30 de zile',
      Icon: Files,
    },
    {
      tab: 'Cheltuieli',
      ro: 'Costuri luna aceasta',
      en: 'Costs this month',
      value: cost,
      info: language === 'en' ? 'Recorded in your account' : 'Înregistrate în contul tău',
      Icon: Wallet,
    },
  ];
  return (
    <div className="ws-overview" data-workspace-ui>
      {stats.map((s) => (
        <button key={s.tab} type="button" onClick={() => navigate(s.tab)}>
          <span className="ws-stat-label">
            <s.Icon size={18} />
            {s[language]}
            <ArrowUpRight size={14} />
          </span>
          <strong>{s.value}</strong>
          <small>{s.info}</small>
        </button>
      ))}
    </div>
  );
}
export function WorkspacePreferences({
  language,
  currency,
  onLanguage,
  onCurrency,
}: {
  language: Language;
  currency: 'RON' | 'EUR' | 'auto';
  onLanguage: (v: Language) => void;
  onCurrency: (v: 'RON' | 'EUR' | 'auto') => void;
}) {
  return (
    <div className="ws-device-preferences" data-workspace-ui>
      <h3>{language === 'en' ? 'Language & display' : 'Limbă și afișare'}</h3>
      <label>
        {language === 'en' ? 'Application language' : 'Limba aplicației'}
        <FilterSelect
          value={language}
          onChange={(e) => onLanguage(e.target.value === 'en' ? 'en' : 'ro')}
        >
          <option value="ro">Română</option>
          <option value="en">English</option>
        </FilterSelect>
      </label>
      <label>
        {language === 'en' ? 'Display currency' : 'Moneda de afișare'}
        <FilterSelect
          value={currency}
          onChange={(e) => onCurrency(e.target.value === 'EUR' ? 'EUR' : e.target.value === 'RON' ? 'RON' : 'auto')}
        >
          <option value="auto">{language === 'en' ? 'Follow language' : 'După limba aplicației'}</option>
          <option>RON</option>
          <option>EUR</option>
        </FilterSelect>
      </label>
      <p>
        {language === 'en'
          ? 'EUR is displayed using the latest available ECB rate. Recorded expenses remain in their original RON amounts.'
          : 'Valorile în EUR folosesc ultimul curs BCE disponibil. Cheltuielile rămân înregistrate cu sumele originale în RON.'}
      </p>
    </div>
  );
}
