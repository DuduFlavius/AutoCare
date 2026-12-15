'use client';

import {finderModeEnabled} from '@/lib/premium-release-flags';
import {recordModuleVisit} from './application/navigation-preferences';

import './application/signature37.css';
import './application/signature38.css';
import './application/signature39-menus.css';
import './application/luxury-navigation.css';
import {FamilyGarage} from './application/signature27-tools';
import { premiumWebRelease, smartAlertsEnabled, signature27Qa, signature30Enabled, signature31Enabled, predictEnabled, moneyEnabled, passportEnabled } from '@/lib/premium-release-flags';
import MileageDashboard from './mileage-dashboard';
import {EmptyState} from './application/empty-state';
import {isFinancialEntry} from '@/lib/finance-overview';
import {vehicleDocumentCategories} from '@/lib/validation';
import {VehicleForm} from './application/vehicle-create-form';
import {Capacitor} from '@capacitor/core';
import {requestConfirmation} from '@/components/premium-dialogs';

import FeedbackWorkspace from './feedback-workspace';
import SmartDriveMaintenance from './smartdrive-maintenance';
import {FeedbackNotice,FeedbackInvitation} from './feedback-entry';
import './feedback.css';
import './action-menu.css';
import './mobile-polish.css';
import './filter-select.css';
import {FilterSelect} from './filter-select';
import {DocumentActions} from './document-actions';
import './signature-form.css';
import { RenewalCenter } from './application/renewal-center';
import AccountSettings from './account-settings';
import {hasPlayBilling,purchasePlayPlan,restorePlayPurchases} from '@/lib/play-billing-client';
import PlayBillingPanel from './play-billing-panel';
import {activateNativePush,disconnectNativePush,hasNativePush} from '@/lib/native-push-client';
import {saveBrowserLanguage} from '@/lib/language-preference';
import dynamic from 'next/dynamic';
import ReferenceArtwork from './reference-artwork';
import {accountDisplayCurrency} from '@/lib/display-currency';
import {currencyPreference, currencyRateLabel, formatDisplayMoney, validExchangeRate, type CurrencyPreference, type ExchangeRate} from '@/lib/exchange-rate';
import {translateApplicationCopy} from '@/lib/application-language';
import {ApplicationLanguageProvider,useApplicationLanguage,useApplicationLocale} from './application-locale';
import './app-workspace.css';
import './studio-workspace.css';
import { DocumentVault } from './application/document-vault';
import './application/mobile-reference.css';
import './application/workspace-frame.css';
import './application/maintenance-timeline.css';
import type {FinderView} from './application/signature28-finders';
import { UnifiedFinder } from './application/unified-finder';
import { premiumModuleEntries } from './application/premium-intelligence-hub';
import {SignatureStudio} from './application/signature34-studio';
import './application/signature331.css';
import { PremiumModule } from './application/premium-module';
import { DigitalPassport } from './application/digital-passport';
import { MoneyWorkspace } from './application/money-workspace';
import { FinanceCenter } from './application/finance-center';
import { TitaniumWave } from './titanium-wave';
import { calendarRecordDate, isPlannedService } from '@/lib/planned-service';
import WorkspaceViewport from './workspace-viewport';
import { ManualSuggestions } from './search-suggestions';
import { WorkspaceNavigation, WorkspaceLauncher, WorkspaceContext, WorkspacePreferences, WorkspaceModuleHeader } from './app-workspace';
import { relevantResults } from '@/lib/relevant-search';
import { canonicalVehicleMake, vehicleMakeAliases } from '@/lib/vehicle-catalog-local';
import { finderHome, finderMode, finderTabs, normalizeWorkspaceTab, premiumWorkspaceNames, workspaceHref, workspaceRouteTab, workspaceSections, workspaceVehicleTab } from '@/lib/workspace';
import SiteLanguage from './site-language';
import ApplicationHome from './application/home';
import {RacingMaintenance,RacingCalendar} from './application/racing-screens';
import MobileMenu from './application/mobile-menu';
import {RacingSupport} from './application/racing-support';
import HelpCenter from './application/help-center';
import { AutoAiWorkspace } from './application/auto-ai-workspace';
import ApplicationHeader from './application/header';
import MobileNavigation from './application/mobile-navigation';
import AccountHub from './application/account';
import { ApplicationGarage } from './application/garage';
import { selectActiveVehicle } from '@/lib/application-home';
import CommunicationPreferences from './communication-preferences';
import Membership from './membership';
import PremiumDownloads from './premium-downloads';
import SubscriptionPage from './subscription-page';
import MobileInstall from './mobile-install';
import {AppUpdateSettings} from './auto-update';
import PushSettings from './push-settings';
import {hasNativeTracking,nativeAutomation} from '@/lib/native-tracking';
import NativeTripSync from './native-trip-sync';
import MaintenanceForecast from './maintenance-forecast';
import {maintenanceTargets} from '@/lib/maintenance-schedule';
import {PremiumSmartAlerts} from './application/premium-smart-alerts';
import ServiceForecastCards from './service-forecast-cards';
import { SignatureDialog } from './signature-form';
import RecordEditor from './record-editor';
import './targeted-green-ui-fixes.css';
import './application/reference-board.css';
import './application/signature-shell.css';
import './application/home-chat-polish.css';
import './application/signature-native.css';
import './application/signature-workspaces.css';
import './application/android-signature.css';
import './application/signature392.css';
import ServiceMileage from './service-mileage';
import {parseServiceDetails} from '@/lib/service-details';
import {completedServiceSeed} from '@/lib/completed-service';
import { filterRecords, documentCounts, serviceStats } from '@/lib/record-filters';
import SupportChat from './support-chat';
import { useState, useEffect, useRef, useCallback, type FormEvent } from 'react';
import {
  CarFront,
  Files,
  Wrench,
  Wallet,
  BellRing,
  Shield,
  Gauge,
  Plus,
  ArrowUpRight,
  LogOut,
  X,
  ChevronRight,
  CalendarDays,
  Download,
  FolderOpen,
  MessageSquare,
  SlidersHorizontal,
  Search,
  Route,
  History,
  Bluetooth,
} from 'lucide-react';
import { Brand } from './public-shell';
import { VehicleJournal, VehicleSheet, ReminderInbox } from './garage-home';
import { authClient } from '@/lib/auth-client';
import type { dashboard } from '@/lib/service';
const SmartDriveTrip = dynamic(() => import('./smartdrive-trip'), { loading: DriveModuleLoading });

const SmartDriveHistory = dynamic(() => import('./smartdrive-history'), { loading: DriveModuleLoading });
function DriveModuleLoading() {
  return <div className="ws-loading" role="status"><span className="sr-only">SmartDrive GPS</span><div className="ws-loading-grid" aria-hidden="true"><span/><span/></div></div>;
}
type Data = Awaited<ReturnType<typeof dashboard>>;
type Vehicle = Data['vehicles'][number];
type RecordItem = Data['records'][number];
type Modal = {
  kind: 'vehicle' | 'document' | 'service' | 'expense';
  vehicle?: Vehicle;
  record?: RecordItem;
  completionOf?: string;
  planned?: boolean;
  initialDate?: string;
} | null;
const workspaceSessionChangedKey = 'autocare-workspace-session-changed';

async function workspaceApi(path: string, method = 'GET', data?: unknown, accountId?: string, signal?: AbortSignal) {
  if(method!=='GET' && typeof navigator!=='undefined' && !navigator.onLine) throw new Error('Ești offline. Reconectează-te înainte de a salva.');
  const r = await fetch('/api/v1/' + path, {
    method,
    signal,
    headers: { ...(data ? { 'Content-Type': 'application/json' } : {}), ...(accountId ? { 'X-AutoCare-Account':accountId } : {}) },
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await r.json().catch(()=>({error:'Serviciul nu a răspuns corect. Încearcă din nou.'}));
  if (r.status === 409 && result.error === 'SESSION_CHANGED') {
    hideWorkspaceAndReload();
  }
  if (r.status === 401 && accountId && path === 'dashboard') hideWorkspaceAndReload();
  if (r.status === 401)
    throw new Error(
      'Sesiunea a expirat. Reconectează-te pentru a continua; datele nesalvate rămân în formular.',
    );
  if (!r.ok) throw new Error(result.error || 'Operațiunea nu a reușit.');
  return result;
}
function hideWorkspaceAndReload() {
  document.documentElement.style.visibility = 'hidden';
  window.location.reload();
}

function Empty({
  text,
  action,
  actionLabel = 'Adaugă prima înregistrare',
}: {
  text: string;
  action?: () => void;
  actionLabel?: string;
}) {
  return (
    <div className="empty">
      <FolderOpen size={30} />
      <p>{text}</p>
      {action && (
        <button onClick={action} className="primary">
          {actionLabel}
        </button>
      )}
    </div>
  );
}
function Status({ record }: { record: RecordItem }) {
  const statusLanguage = useApplicationLanguage();
  if(record.kind==='service' && parseServiceDetails(record.parts||'').completedBy) return <span className="pill valid" data-workspace-ui>{statusLanguage==='en'?'Completed · next cycle saved':'Efectuată · ciclu nou salvat'}</span>;
  return (
    <span className={'pill ' + record.status.state}>
      {record.status.label}
      {record.status.days != null && record.status.days >= 0 && <span data-workspace-ui>{` · ${record.status.days} ${statusLanguage === 'en' ? (record.status.days === 1 ? 'day' : 'days') : (record.status.days === 1 ? 'zi' : 'zile')}`}</span>}
    </span>
  );
}
function Dialog({
  title,
  children,
  onClose,
  className = '',
}: {
  className?: string;
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const backdrop = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    (ref.current?.querySelector<HTMLElement>('input[type=search]') || ref.current?.querySelector<HTMLElement>('button:not(:disabled):not([hidden]),input:not(:disabled):not([hidden]),select:not(:disabled):not([hidden])'))?.focus();
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented) return;
      if (e.key === 'Escape') closeRef.current();
      if (e.key === 'Tab') {
        const nodes = ref.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled):not([hidden]),input:not(:disabled):not([hidden]),select:not(:disabled):not([hidden]),textarea:not(:disabled),a[href]',
        );
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener('keydown', key);
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const viewport = window.visualViewport;
    function fitVisibleDialog() {
      backdrop.current?.style.setProperty('--ac-dialog-height', (viewport?.height ?? window.innerHeight) + 'px');
      backdrop.current?.style.setProperty('--ac-dialog-top', (viewport?.offsetTop ?? 0) + 'px');
    }
    fitVisibleDialog();
    window.addEventListener('resize', fitVisibleDialog);
    viewport?.addEventListener('resize', fitVisibleDialog);
    viewport?.addEventListener('scroll', fitVisibleDialog);
    return () => {
      window.removeEventListener('resize', fitVisibleDialog);
      viewport?.removeEventListener('resize', fitVisibleDialog);
      viewport?.removeEventListener('scroll', fitVisibleDialog);
      document.removeEventListener('keydown', key);
      document.body.style.overflow = old;
      previous?.focus();
    };
  }, []);
  return (
    <div className="dialog-backdrop" ref={backdrop} data-visible-dialog>
      <div
        className={className.startsWith('rg-')?className+' dialog':'dialog '+className}
        role="dialog"
        data-workspace-back
        aria-modal="true"
        aria-labelledby="dialog-title"
        ref={ref}
      >
        <div className="between">
          <h2 id="dialog-title">{title}</h2>
          <button aria-label="Închide" className="close" data-workspace-back-close onClick={onClose}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

type DriveView = 'live' | 'history' | 'points' | 'bluetooth';
function MileagePlanner({ data, preview, onUpdated, onError, mileageOnly = false, initialDrive, driveVisible = false, onExit, trackerRequest=0 }: {
  data: Data; preview: boolean; onUpdated: () => Promise<unknown>; onError: (message: string) => void; mileageOnly?: boolean; initialDrive?: string; driveVisible?: boolean;onExit?:()=>void;trackerRequest?:number;
}) {

  const locale=useApplicationLocale();
  const [driveView, setDriveView] = useState<DriveView>(initialDrive === 'bluetooth' || initialDrive === 'history' ? initialDrive : 'live');
  const [historyTrackerRequest,setHistoryTrackerRequest]=useState(0);
  useEffect(()=>{if(trackerRequest>0)setDriveView('live');},[trackerRequest]);
  const [editing, setEditing] = useState<string | null>(null);
  useEffect(() => { if (window.location.hash === '#actualizeaza-km' && data.vehicles.length) { setEditing(data.vehicles[0].id); setKm(String(data.vehicles[0].odometer)); setTimeout(() => document.getElementById('ac-mileage-editor')?.scrollIntoView({behavior:'smooth',block:'center'}), 150); } }, []);
  const [km, setKm] = useState('');
  const [saving, setSaving] = useState(false);
  const [lastReadings, setLastReadings] = useState<Record<string,{odometer:number;recordedAt:string}>>({});
  const [confirmedJump, setConfirmedJump] = useState<string | null>(null);
  useEffect(() => { if (preview) return; let cancelled=false; Promise.all(data.vehicles.filter(v=>!v.archived).map(async v=>{try{const rows=await workspaceApi('smartdrive/vehicles/'+v.id+'/readings') as {odometer:number;recordedAt:string}[];return [v.id,rows[0]] as const}catch{return [v.id,undefined] as const}})).then(entries=>{if(!cancelled)setLastReadings(Object.fromEntries(entries.filter((e): e is readonly [string,{odometer:number;recordedAt:string}] => e[1] !== undefined))) });return()=>{cancelled=true}; },[preview,data.vehicles.map(v=>v.id+':'+v.odometer).join('|')]);
  const cars = data.vehicles.filter(v => !v.archived);
  const services = data.records.filter(r => r.kind === 'service' && !r.cancelled && (r.nextKm != null && Number(r.nextKm) > 0 || !!r.expiresAt));
  const fmt = (n: number) => n.toLocaleString(locale) + ' km';
  async function saveKm(v: Vehicle) {
    const value = Number(km);
    if (!Number.isSafeInteger(value) || value < 0 || value < v.odometer) {
      onError('Introdu un kilometraj valid, cel puțin egal cu cel înregistrat anterior.');
      return;
    }
    const previous = lastReadings[v.id];
    const days = previous ? Math.max(1,(Date.now()-Date.parse(previous.recordedAt))/86400000) : null;
    const delta = value-v.odometer;
    const daily = days ? delta/days : 0;
    const suspicious = delta > 0 && (delta >= 1500 || daily > 450);
    if (suspicious && confirmedJump !== v.id+':'+value) { setConfirmedJump(v.id+':'+value); return; }
    if (preview) { onError('În previzualizare nu se salvează date.'); return; }
    setSaving(true);
    try {
      await workspaceApi('smartdrive/vehicles/' + v.id + '/readings', 'POST', { odometer: value });
      await onUpdated();
      setEditing(null); setConfirmedJump(null);
    } catch (e) { onError(e instanceof Error ? e.message : 'Nu s-a putut actualiza kilometrajul.'); }
    finally { setSaving(false); }
  }
  return (
    <section className="mileage-planner" data-signature-drive={!mileageOnly} data-live-map={!mileageOnly&&driveView==='live'}>
      {mileageOnly&&<div className="mileage-planner-heading">
        <div><span className="eyebrow">AUTOCARE · PLANIFICARE</span><h2>{mileageOnly ? 'Kilometrajul mașinilor' : 'SmartDrive GPS'}</h2>
          <p>{mileageOnly ? 'Calcule bazate pe kilometrajul introdus și termenele salvate în istoricul mașinii.' : 'Înregistrează traseul și sincronizează distanța cu întreținerea la salvare.'}</p></div>
        <span className="mileage-planner-icon"><Gauge size={27}/></span>
      </div>}
      {!cars.length && <div className="card"><p>Adaugă prima mașină în Garaj pentru a urmări întreținerea.</p></div>}
      {!mileageOnly && (
        <>
          <nav className="ac-signature-drive-nav rg-s35-segmented rg-s36-drive-nav" aria-label="SmartDrive">
            <button type="button" aria-pressed={driveView === 'live'} onClick={() => setDriveView('live')}>
              <Route size={17}/> {locale.startsWith('en') ? 'Drive map' : 'Hartă'}
            </button>
            <button type="button" aria-pressed={driveView === 'history'} onClick={() => setDriveView('history')}>
              <History size={17}/> {locale.startsWith('en') ? 'Trip history' : 'Istoric'}
            </button>
            <button type="button" aria-pressed={driveView === 'bluetooth'} onClick={() => setDriveView('bluetooth')}>
              <Bluetooth size={17}/> Bluetooth
            </button>
          </nav><div hidden={driveView !== 'live' && driveView !== 'bluetooth'}>
            <SmartDriveTrip trackerRequest={trackerRequest+historyTrackerRequest+(initialDrive==='tracker'?1:0)} onExit={onExit} onView={setDriveView} key={data.profile.userId} ownerId={data.profile.userId} preview={preview} onSaved={onUpdated} vehicles={cars} bluetoothOnly={driveView === 'bluetooth'} bluetoothVisible={driveView === 'bluetooth' && driveVisible} liveVisible={driveView === 'live' && driveVisible}/>
          </div>

        </>
      )}
      {(mileageOnly || driveView === 'history') && (
            <SmartDriveHistory onStart={mileageOnly?undefined:()=>{setDriveView('live');setHistoryTrackerRequest(value=>value+1);}} hasSavedTrips={data.recentTrips.length>0} ownerId={data.profile.userId} timezone={data.profile.timezone} vehicles={cars} preview={preview} onUpdateMileage={id => {
              const car = cars.find(vehicle => vehicle.id === id);
              if (!car) return;
              setEditing(id);
              setKm(String(car.odometer));
              setConfirmedJump(null);
              requestAnimationFrame(() => {
                const input = document.getElementById('ac-mileage-' + id);
                input?.focus({ preventScroll: true });
                input?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
              });
            }}/>
      )}
      <div className="mileage-planner-grid" id="ac-mileage-editor" hidden={!mileageOnly&&driveView!=='history'&&!editing}>
        {cars.map(v => {
          const planned = services.filter(r=>r.vehicleId===v.id);
          const due = planned.filter(r=>r.nextKm!=null).sort((a,b) => Number(a.nextKm)-Number(b.nextKm));
          return <article key={v.id} className="mileage-planner-card">
            <div className="between"><div><span data-user-content className="eyebrow">{v.plate}</span><h3 data-user-content>{v.brand} {v.model}</h3></div><CarFront size={28}/></div>
            <div className="mileage-planner-odometer"><span>Kilometraj înregistrat</span><strong>{fmt(v.odometer)}</strong></div>
            {editing === v.id ? <div className="mileage-planner-edit">
              <label>Kilometraj actual (km)<input id={'ac-mileage-'+v.id} type="number" min={v.odometer} step="1" value={km} onChange={e => {setKm(e.target.value);setConfirmedJump(null)}} /></label>
              {confirmedJump === v.id+':'+Number(km) && <div role="alert" style={{padding:16,border:'1px solid var(--color-warning)',background:'var(--color-warning-soft)',color:'var(--color-warning-ink)',borderRadius:14,margin:'12px 0'}}><strong style={{display:'block',fontSize:16}}>Ești sigur că ai parcurs atât?</strong><p style={{margin:'7px 0'}}>Ai introdus o creștere de <b>{(Number(km)-v.odometer).toLocaleString(locale)} km</b> față de ultima valoare confirmată. Verifică cifra de pe bord înainte de salvare.</p><p style={{fontSize:12,margin:0}}>Poți corecta valoarea în câmpul de mai sus sau confirma înregistrarea. Nu modificăm automat kilometrajul.</p></div>}
              <button className="primary" disabled={saving} onClick={() => void saveKm(v)}>{saving ? 'Se salvează…' : 'Actualizează km'}</button>
              <button disabled={saving} onClick={() => setEditing(null)}>Anulează</button>
            </div> : <button onClick={() => {setEditing(v.id);setKm(String(v.odometer));setConfirmedJump(null);}}>Actualizează kilometrajul</button>}
            {!due.length ? <p className="mileage-planner-empty">Nu există încă o intervenție cu kilometrajul următorului schimb. Adaugă termenul în secțiunea Întreținere.</p> :
              <div className="mileage-planner-items">{due.map(r => {
                const left = Number(r.nextKm) - v.odometer;
                return <div className="mileage-planner-item" key={r.id}>
                  <div><strong data-user-content>{r.title || r.category || 'Intervenție'}</strong><small>Termen: {fmt(Number(r.nextKm))}</small></div>
                  <span className={left <= 0 ? 'mileage-overdue' : left <= 1000 ? 'mileage-soon' : 'mileage-ok'}>
                    {left <= 0 ? 'Depășit cu ' + fmt(Math.abs(left)) : 'Mai sunt ' + fmt(left)}
                  </span>
                </div>;
              })}</div>}
            <ServiceForecastCards vehicleId={v.id} currentKm={v.odometer} preview={preview} timezone={data.profile.timezone} services={data.records.filter(r=>r.vehicleId===v.id&&r.kind==='service'&&!r.cancelled).flatMap(maintenanceTargets)} />
            <p className="micro">Recomandare AutoCare: actualizează kilometrajul periodic. Intervalele se stabilesc după manualul producătorului și condițiile de utilizare.</p>
          </article>;
        })}
      </div>
    </section>
  );
}

function workspaceLayer() {
  return Array.from(document.querySelectorAll<HTMLElement>('[data-workspace-back]:not([inert]), dialog[open]'))
    .filter(node=>node.getClientRects().length && !node.closest('[hidden],[inert]')).at(-1);
}

function closeWorkspaceLayer() {
  const layer=workspaceLayer();
  if (!layer) return false;
  if (layer instanceof HTMLDialogElement) {
    if (layer.dispatchEvent(new Event('cancel',{cancelable:true}))) layer.close();
  } else layer.querySelector<HTMLButtonElement>('[data-workspace-back-close]')?.click();
  return true;
}

export default function Dashboard({ name: initialName, accountId, previewData, initialTab='Dashboard', initialVehicle, initialDrive, initialRecord, initialThread, smartDriveEnabled=true, localDriveVisualQa=false }: { smartDriveEnabled?:boolean; localDriveVisualQa?:boolean; name: string; accountId?: string; previewData?: Data; initialTab?:string; initialDrive?: string; initialVehicle?: string; initialRecord?:string; initialThread?:string }) {
  const api = useCallback(
    (path: string, method = 'GET', payload?: unknown) => workspaceApi(path, method, payload, accountId),
    [accountId],
  );
  const [name,setName]=useState(initialName);
  const [data, setData] = useState<Data | null>(previewData || null),
    [tab, setTab] = useState(normalizeWorkspaceTab(initialTab)),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [supportUnread, setSupportUnread] = useState(0),
    [activeVehicleId, setActiveVehicleId] = useState(''),
    [launcherOpen,setLauncherOpen] = useState(false),
    [offline,setOffline] = useState(false),
    [settingsPanel,setSettingsPanel] = useState('account'),
    [language, setLanguage] = useState<'ro' | 'en'>('ro'),
    [preferredCurrency, setPreferredCurrency] = useState<CurrencyPreference>('auto'),
    [signingOut,setSigningOut]=useState(false),
    [busy, setBusy] = useState(false),
    [modal, setModal] = useState<Modal>(null),
    [renewalCategory,setRenewalCategory]=useState<string | undefined>(),
    [filter, setFilter] = useState(''),
    [query, setQuery] = useState(''),
    [vehicleDetail, setVehicleDetail] = useState<string | null>(initialVehicle || null),
    [recordState, setRecordState] = useState(''),
    [unreadOnly, setUnreadOnly] = useState(false),
    [categoryFilter, setCategoryFilter] = useState(''),
    [period, setPeriod] = useState('all'),
    [recordDirty, setRecordDirty] = useState(false),
    [recordSaving, setRecordSaving] = useState(false),
    [recordUploading, setRecordUploading] = useState(false),
    [recordView, setRecordView] = useState('timeline'),
    [, setCalendarView] = useState('list'),
    [racingMenu,setRacingMenu]=useState(false),
    [showArchived, setShowArchived] = useState(false),
    [deleteRecordTarget, setDeleteRecordTarget] = useState<Data['records'][number] | null>(null),
    [archiveVehicleTarget, setArchiveVehicleTarget] = useState<Data['vehicles'][number] | null>(null),
    [deleteOpen, setDeleteOpen] = useState(false),
    [history, setHistory] = useState<Array<{
      id: string;
      createdAt: string;
      snapshot: Record<string, unknown>;
    }> | null>(null),
    [admin, setAdmin] = useState<any>(null),
    [invoices, setInvoices] = useState<any[]>([]),
    [_calendarMonth, _setCalendarMonth] = useState(new Date().toISOString().slice(0, 7));
  const openedRecord = useRef('');
  useEffect(()=>{
    if(!data||!initialRecord||openedRecord.current===initialRecord)return;
    openedRecord.current=initialRecord;
    const expected=tab==='Documente'?'document':tab==='Întreținere'?'service':tab==='Cheltuieli'?'expense':null;
    if(!expected)return;
    const record=data.records.find(row=>row.id===initialRecord&&row.kind===expected);
    if(record)setModal({kind:expected,record});
    else setNotice(language==='en'?'This record is unavailable in your account.':'Această înregistrare nu este disponibilă în contul tău.');
  },[data,initialRecord,tab,language]);
  const [androidApk,setAndroidApk]=useState(false);
  useEffect(()=>{
    const native=Capacitor.isNativePlatform()&&Capacitor.getPlatform()==='android';
    setAndroidApk(native);
    if(native)setSettingsPanel('overview');
  },[]);
  const webSmartDriveQa=(signature27Qa()||localDriveVisualQa)&&!previewData;
  const [smartDriveOpened,setSmartDriveOpened]=useState(normalizeWorkspaceTab(initialTab)==='Plan întreținere');
  const [trackerRequest,setTrackerRequest]=useState(0);
  useEffect(()=>{if(tab==='Plan întreținere')setSmartDriveOpened(true)},[tab]);
  const dashboardRequest = useRef(0);
  const sessionEnded = useRef(false);
  const webPushSync = useRef<Promise<void>>(Promise.resolve());
  const signOutPending = useRef(false);
  useEffect(() => {
    if (previewData || !accountId) return;
    const invalidate = () => {
      sessionEnded.current = true;
      ++dashboardRequest.current;
      hideWorkspaceAndReload();
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === workspaceSessionChangedKey && event.newValue) invalidate();
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) invalidate();
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [accountId, previewData]);
  const locale=language==='en'?'en-GB':'ro-RO';
  const currency = accountDisplayCurrency(language, preferredCurrency);
  const currencyRequest = useRef(0);
  const currencyQueue = useRef(Promise.resolve());
  const currencyOwner = data?.profile.userId;
  useEffect(() => {
    if (!currencyOwner || previewData) return;
    const request = ++currencyRequest.current;
    try { setPreferredCurrency(currencyPreference(localStorage.getItem('autocare-display-currency:' + currencyOwner))); } catch { /* Optional storage. */ }
    void api('preferences/currency').then(value => {
      if (request !== currencyRequest.current) return;
      const preferred = currencyPreference(value.currency);
      setPreferredCurrency(preferred);
      try { localStorage.setItem('autocare-display-currency:' + currencyOwner, preferred); } catch { /* Optional storage. */ }
    }).catch(()=>{});
    return () => { ++currencyRequest.current; };
  }, [currencyOwner, previewData]);
  const [exchangeRate, setExchangeRate] = useState<ExchangeRate | null>(null);
  const needsExchangeRate = currency === 'EUR' || modal?.kind === 'expense';
  useEffect(() => {
    if (!needsExchangeRate) return;
    const controller = new AbortController();
    const update = async () => {
      setExchangeRate(previous => validExchangeRate(previous) ? previous : null);
      try {
        const cached: unknown = JSON.parse(localStorage.getItem('autocare-ecb-rate') ?? 'null');
        if (validExchangeRate(cached)) setExchangeRate(previous => !previous || cached.date >= previous.date ? cached : previous);
      } catch { /* Optional offline cache. */ }
      try {
        const response = await fetch('/api/exchange-rate', { signal: controller.signal });
        if (!response.ok) return;
        const rate: unknown = await response.json();
        if (!controller.signal.aborted && validExchangeRate(rate)) {
          setExchangeRate(previous => !previous || rate.date >= previous.date ? rate : previous);
          try { localStorage.setItem('autocare-ecb-rate', JSON.stringify(rate)); } catch { /* Optional offline cache. */ }
        }
      } catch { /* The last valid publication remains available offline. */ }
    };
    void update();
    const timer = window.setInterval(update, 3600000);
    window.addEventListener('online', update);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener('online', update);
    };
  }, [needsExchangeRate]);
  useEffect(()=>{if(previewData||tab!=='Abonament')return;const timer=setInterval(()=>{if(document.visibilityState==='visible'){void api('billing/sync','POST').then(()=>refresh(true)).catch(()=>{});void refresh(true);void api('billing/invoices').then(setInvoices).catch(e=>setError(e.message));}},15000);return()=>clearInterval(timer);},[tab,previewData]);
  useEffect(()=>{
    if(previewData||!data?.profile.userId)return;
    let stopped=false;
    try {
      const saved=localStorage.getItem('autocare-language');
      if(saved==='ro'||saved==='en') {void api('preferences/language','PUT',{language:saved}).catch(()=>{});return;}
    } catch { /* Account preference still works without browser storage. */ }
    void api('preferences/language').then(value=>{if(!stopped){setLanguage(value.language);try{saveBrowserLanguage(value.language);}catch{/* Optional storage. */}}}).catch(()=>{});
    return()=>{stopped=true};
  },[data?.profile.userId,previewData]);
  const displayDate=(value:string)=>new Date(value+'T12:00:00').toLocaleDateString(locale);
  useEffect(() => {
    try { const language=window.localStorage.getItem('autocare-language')==='en'?'en':'ro';setLanguage(language);
      if (previewData) setPreferredCurrency(currencyPreference(localStorage.getItem('autocare-display-currency:preview'))); } catch { /* Storage may be unavailable. */ }
    const params = new URLSearchParams(window.location.search);
    if (params.has('tab')) setTab(workspaceRouteTab(params.get('tab'), params.get('category')));
    refresh();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  useEffect(() => {
    if (previewData) return;
    if (tab === 'Abonament' || tab === 'Premium') void refresh(true);
    if (tab === 'Abonament') void api('billing/sync','POST').then(()=>refresh(true)).catch(()=>{});
    if (tab === 'Abonament')
      api('billing/invoices')
        .then(setInvoices)
        .catch((e) => setError(e.message));
    if (tab === 'Administrare')
      api('admin')
        .then(setAdmin)
        .catch((e) => setError(e.message));
  }, [tab]);
  useEffect(() => {
    if(previewData || !data?.profile.userId || !hasNativePush() || !data.profile.pushEnabled)return;
    const reconnect = () => {
      if (!document.hidden && navigator.onLine) void activateNativePush(false, accountId).catch(()=>{});
    };
    reconnect();
    window.addEventListener('online', reconnect);
    document.addEventListener('visibilitychange', reconnect);
    return () => {
      window.removeEventListener('online', reconnect);
      document.removeEventListener('visibilitychange', reconnect);
    };
  },[previewData,data?.profile.userId,data?.profile.pushEnabled]);
  useEffect(()=>{
    if(previewData || !data?.profile.userId || !hasPlayBilling())return;
    void restorePlayPurchases().then(()=>refresh(true)).catch(()=>{});
  },[previewData,data?.profile.userId]);
  // Reconnect an already-authorized desktop/mobile device to Web Push after login.
  useEffect(() => {
    if (previewData || signingOut || !data?.profile.pushEnabled || !data.pushPublicKey || !data.notificationSetup.pushConfigured) return;
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;
    let cancelled = false;
    const sync = async () => {
      try {
        const reg = await navigator.serviceWorker.register('/sw.js');
        const key = data.pushPublicKey!;
        const padding = '='.repeat((4 - (key.length % 4)) % 4);
        const bytes = Uint8Array.from(atob((key + padding).replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
        let sub = await reg.pushManager.getSubscription();
        const existing = sub?.options.applicationServerKey;
        if (sub && (!existing || Array.from(new Uint8Array(existing)).join(',') !== Array.from(bytes).join(','))) {
          await sub.unsubscribe();
          sub = null;
        }
        sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
        if (!cancelled && !sessionEnded.current && !signOutPending.current) {
          await workspaceApi('push', 'POST', sub.toJSON(), accountId, AbortSignal.timeout(4000));
        }
      } catch (error) {
        console.warn('AutoCare: sincronizarea notificărilor nu a reușit.', error);
      }
    };
    webPushSync.current = webPushSync.current.then(() => {
      if (!cancelled && !signOutPending.current) return sync();
    });
    return () => { cancelled = true; };
  }, [accountId, previewData, signingOut, data?.profile.pushEnabled, data?.pushPublicKey, data?.notificationSetup.pushConfigured]);

  useEffect(() => {
    if (previewData) return;
    let lastUnread: number | null = null;
    let unreadBusy = false;
    const check = () => {
      if (sessionEnded.current || document.hidden || !navigator.onLine || unreadBusy) return;
      unreadBusy = true;
      void api('support/unread')
        .then(async (x) => {
          if (sessionEnded.current) return;
          const count = Number(x.unread || 0);
          if (!Capacitor.isNativePlatform() && lastUnread !== null && count > lastUnread && typeof Notification !== 'undefined' && Notification.permission === 'granted' && !document.hidden) {
            const reg = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration('/sw.js').catch(() => undefined) : undefined;
            if (sessionEnded.current) return;
            if (reg) {
              await reg.showNotification('AutoCare · Mesaje noi', {
                body: 'Ai mesaje noi în Centrul de suport.',
                icon: '/icon-192.png',
                tag: 'autocare-support-local',
                data: { url: '/cont?tab=Centru%20de%20suport' },
              });
            } else {
              new Notification('AutoCare · Mesaje noi', { body: 'Ai mesaje noi în Centrul de suport.', icon: '/icon-192.png' });
            }
          }
          lastUnread = count;
          setSupportUnread(count);
        })
        .catch(() => {}).finally(() => { unreadBusy = false; });
    };
    const notifications = () => {
      if (!document.hidden) void refresh(true);
      void check();
    };
    const notificationTimer = setInterval(notifications, 45000);
    window.addEventListener('focus', notifications);
    window.addEventListener('online', notifications);
    document.addEventListener('visibilitychange', notifications);
    check();
    return () => {
      clearInterval(notificationTimer);
      window.removeEventListener('focus', notifications);
      window.removeEventListener('online', notifications);
      document.removeEventListener('visibilitychange', notifications);
    };
  }, [previewData]);
  useEffect(() => {
    if (!recordDirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [recordDirty]);
  async function refresh(silent = false) {
    if (previewData || sessionEnded.current) return;
    const request = ++dashboardRequest.current;
    try {
      const updated = await api('dashboard');
      if (request !== dashboardRequest.current || sessionEnded.current) return;
      if (accountId && updated.profile?.userId !== accountId) {
        setData(null);
        hideWorkspaceAndReload();
        return;
      }
      setData(updated);
    } catch (e) {
      if (!silent && request === dashboardRequest.current) setError((e as Error).message);
    }
  }
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);

  function startCheckout(interval: string, extend = false, billingCurrency:'ron'|'eur'='ron') {
    void act(async () => {
      if(hasPlayBilling()){if(extend)throw new Error('Prelungirea se gestionează prin abonamentul Google Play.');await purchasePlayPlan(interval);await refresh(true);return;}
      const out = await api(extend ? 'billing/extend' : 'billing/checkout', 'POST', { interval,currency:billingCurrency.toUpperCase(),language });
      if (typeof out?.url !== 'string' || !out.url.startsWith('https://checkout.stripe.com/')) {
        throw new Error(language === 'en' ? 'Invalid Stripe checkout link.' : 'Linkul de plată Stripe este invalid.');
      }
      const standalone = window.matchMedia('(display-mode: standalone)').matches ||
        (navigator as Navigator & { standalone?: boolean }).standalone === true;
      if (standalone) setCheckoutUrl(out.url);
      else window.location.assign(out.url);
    }, '');
  }

  const partialSave = useRef<{ modal: Modal; id: string; payload: string; file: File | null; attachmentId: string } | null>(null);
  const actionInFlight=useRef(false);
  async function act(fn: () => Promise<unknown>, message = 'Modificările au fost salvate.', propagateError=false) {
    if (previewData) {
      setNotice('Previzualizare de design: date fictive, modificările nu se salvează.');
      return false;
    }
    if(actionInFlight.current)return false;
    actionInFlight.current=true;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      await refresh();
      if (message) setNotice(message);
      return true;
    } catch (e) {
      setError((e as Error).message);
      if(propagateError)throw e;
      return false;
    } finally {
      actionInFlight.current=false;
      setBusy(false);
    }
  }
  const [drill,setDrill]=useState<{ids:string[];label:string}|null>(null);
  const finderView=useRef<FinderView|undefined>(undefined);
  const saveFinderView=useCallback((view:FinderView)=>{finderView.current=view;},[]);
  const viewKey = JSON.stringify([tab, vehicleDetail, tab==='Setări' ? settingsPanel : null]);
  const workspaceDepth = useRef(0);
  const workspaceViews = useRef(new Map<string,{filter:string;query:string;recordState:string;categoryFilter:string;period:string;showArchived:boolean;drill:typeof drill;scroll:number}>());
  async function navigate(t: string, historyMode: 'push' | 'none' = 'push', vehicle: string | null = null, discardConfirmed=false, settings?: string | null) {
    t=normalizeWorkspaceTab(t);

    if (recordSaving || busy) return false;
    if (recordDirty && !discardConfirmed && !await requestConfirmation(translateApplicationCopy('Ai modificări nesalvate. Vrei să le abandonezi?',locale==='ro-RO'?'ro':'en')))
      return false;
    const currentPanel = androidApk ? 'overview' : 'account';
    const panel = settings && ['account','device','alerts','help','overview'].includes(settings) ? settings : currentPanel;
    const targetVehicle = workspaceVehicleTab(t) ? vehicle : null;
    const targetKey = JSON.stringify([t,targetVehicle,t==='Setări' ? panel : null]);
    if (targetKey===viewKey) {
      setLauncherOpen(false);
      return true;
    }
    workspaceViews.current.set(viewKey,{filter,query,recordState,categoryFilter,period,showArchived,drill,scroll:window.scrollY});
    const view=workspaceViews.current.get(targetKey);
    setLauncherOpen(false);
    setModal(null);
    setRecordDirty(false);
    setDrill(view?.drill??null);
    setTab(t);
    if (!previewData && accountId && t!==tab) recordModuleVisit(accountId,t);
    if(t==='Setări')setSettingsPanel(panel);
    setVehicleDetail(targetVehicle);
    setFilter(view?.filter||'');
    setQuery(view?.query||'');
    setRecordState(view?.recordState||'');
    setCategoryFilter(view?.categoryFilter||'');
    setPeriod(view?.period||'all');
    setShowArchived(view?.showArchived||false);
    setError('');
    setNotice('');
    if (historyMode === 'push') {
      workspaceDepth.current++;
      const href=workspaceHref(window.location.href,t,targetVehicle,t==='Setări' ? panel : null);
      const state={...window.history.state, autocareDepth:workspaceDepth.current, autocareLayer:false};
      if (window.history.state?.autocareLayer) window.history.replaceState(state,'',href);
      else window.history.pushState(state,'',href);
    }
    return true;
  }
  async function openTripTracker() {
    if(!await navigate('Plan întreținere'))return false;
    setTrackerRequest(value=>value+1);
    return true;
  }
  async function openVehicleAssistant(id:string,question:string,target: 'AutoCare AI'|'Mechanic AI'='AutoCare AI') {
    if(!data?.vehicles.some(car=>!car.archived&&car.id===id))return;
    const key='autocare-ai-draft:'+id;
    try {sessionStorage.setItem(key,question);}catch{/* The selected vehicle still opens. */}
    if(!await navigate(target,'push',id))try {sessionStorage.removeItem(key);}catch{/* Device storage is optional. */}

  }
  useEffect(()=>{if(!data?.profile.userId)return;try{setActiveVehicleId(sessionStorage.getItem('autocare-active-vehicle:'+data.profile.userId)||'');}catch { /* Selection stays active for this session when storage is blocked. */ }},[data?.profile.userId]);
  const displayedViewRef = useRef({ tab, vehicleDetail, settingsPanel });
  displayedViewRef.current = { tab, vehicleDetail, settingsPanel };
  const navigationRef = useRef(navigate);
  navigationRef.current = navigate;
  function goBack(fallback='Dashboard') {
    if (window.history.state?.autocareLayer || workspaceDepth.current>0) {
      window.history.back();
      return;
    }
    if (closeWorkspaceLayer()) return;
    void navigate(fallback);
  }
  const openSettingsPanel=(panel:string)=>navigate('Setări','push',null,false,panel);
  useEffect(() => {
    workspaceDepth.current=Number(window.history.state?.autocareDepth)||0;
    const initial=new URLSearchParams(window.location.search);
    const initialPanel=initial.get('settings');
    if(workspaceRouteTab(initial.get('tab'),initial.get('category'))==='Setări' && initialPanel &&
      ['account','device','alerts','help','overview'].includes(initialPanel)) setSettingsPanel(initialPanel);
    const previousRestoration=window.history.scrollRestoration;
    window.history.scrollRestoration='manual';
    const observer = new MutationObserver(() => {
      const current=window.history.state;
      const overlay=workspaceLayer();
      if (overlay && !current?.autocareLayer) {
        window.history.pushState({...current,autocareDepth:workspaceDepth.current,autocareLayer:true},'');
      } else if (!overlay && current?.autocareLayer) {
        window.history.back();
      }
    });
    observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['data-workspace-back','open','hidden']});
    const back = async (event:PopStateEvent) => {
      const {tab:current,vehicleDetail:vehicle,settingsPanel:panel}=displayedViewRef.current;
      const params = new URLSearchParams(window.location.search);
      const next = workspaceRouteTab(params.get('tab'),params.get('category'));
      const nextVehicle=params.get('vehicle');
      const nextPanel=params.get('settings');
      const nextDepth=Number(event.state?.autocareDepth)||0;
      if (next===current && nextVehicle===vehicle && (next!=='Setări'||nextPanel===panel||(!nextPanel&&['overview','account'].includes(panel)))) {
        workspaceDepth.current=nextDepth;
        if(!event.state?.autocareLayer && workspaceLayer()) {
          closeWorkspaceLayer();
          if(workspaceLayer()?.querySelector('[data-workspace-back-close]:disabled')) {
            window.history.pushState({...event.state,autocareDepth:nextDepth,autocareLayer:true},'');
          }
        }
        if(event.state?.autocareLayer&&!workspaceLayer()) window.history.replaceState({...event.state,autocareLayer:false},'');
        return;
      }
      const oldDepth=workspaceDepth.current;
      if (await navigationRef.current(next,'none',nextVehicle,false,nextPanel) === false) {
        window.history.pushState({...event.state,autocareDepth:oldDepth,autocareLayer:false},'',
          workspaceHref(window.location.href,current,vehicle,current==='Setări'?panel:null));
      } else workspaceDepth.current=nextDepth;
    };
    window.addEventListener('popstate', back);
    return () => {
      observer.disconnect();
      window.history.scrollRestoration=previousRestoration;
      window.removeEventListener('popstate', back);
    };
  }, []);
  useEffect(()=>{
    setOffline(!navigator.onLine);
    const online=()=>{setOffline(false);void refresh();};
    const offline=()=>setOffline(true);
    window.addEventListener('online',online);window.addEventListener('offline',offline);
    return()=>{window.removeEventListener('online',online);window.removeEventListener('offline',offline);};
  },[]);
  useEffect(()=>{
    const label=workspaceSections.find(s=>s.id===tab)?.[language]||tab;
    document.title=label+' | AutoCare';
    const frame=requestAnimationFrame(()=>{
      document.getElementById('workspace-page-title')?.focus({preventScroll:true});
      window.scrollTo({top:workspaceViews.current.get(viewKey)?.scroll||0,behavior:'instant'});
    });
    return()=>cancelAnimationFrame(frame);
  },[tab,language,viewKey]);
  useEffect(()=>{
    const shortcut=(event:KeyboardEvent)=>{
      if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k'&&!modal&&!recordDirty&&!recordSaving){event.preventDefault();setLauncherOpen(v=>!v);}
    };
    window.addEventListener('keydown',shortcut);return()=>window.removeEventListener('keydown',shortcut);
  },[modal,recordDirty,recordSaving]);
  function changeLanguage(next:'ro'|'en'){
    setLanguage(next);
    if(!previewData) void api('preferences/language','PUT',{language:next}).catch(()=>setError(next==='en'?'Language changed on this device. Account preference could not be saved; try again when connected.':'Limba s-a schimbat pe acest dispozitiv. Preferința contului nu s-a putut salva; reîncearcă după conectare.'));
    try{saveBrowserLanguage(next);window.dispatchEvent(new Event('autocare-language-change'));}catch{ /* Storage may be unavailable. */ }
  }
  function changeCurrency(next: CurrencyPreference){
    ++currencyRequest.current;
    setPreferredCurrency(next);
    if (currencyOwner || previewData) {
      const key = 'autocare-display-currency:' + (previewData ? 'preview' : currencyOwner);
      try { localStorage.setItem(key, next); } catch { /* Optional offline storage. */ }
    }
    if (currencyOwner && !previewData) {
      currencyQueue.current = currencyQueue.current.then(async () => {
        try { await api('preferences/currency','PUT',{currency:next}); }
        catch { setError(language==='en'?'Currency changed on this device. Account sync failed. Try again online.':'Moneda s-a schimbat pe acest dispozitiv. Sincronizarea contului a eșuat. Încearcă din nou online.'); }
      });
    }
  }
  const activeCars = data?.vehicles.filter((v) => !v.archived) || [];
  const primaryVehicleId = selectActiveVehicle(activeCars, data?.primaryVehicleId ?? activeVehicleId)?.id ?? '';
  const garageCars = tab === 'Garaj' && !vehicleDetail
    ? relevantResults(data?.vehicles.filter(v => (!filter || v.id === filter) && (showArchived || !v.archived)) ?? [], query,
      v => [v.brand, v.model, v.plate, ...vehicleMakeAliases(canonicalVehicleMake(v.brand)), v.brand + ' ' + v.model])
    : [];
  const visible =
    data?.records.filter(
      (r) =>
        (!drill || drill.ids.includes(r.id)) && (showArchived || recordState === 'archived' || !r.cancelled) &&
        (!filter || r.vehicleId === filter),
    ) || [];
  const nowDate = new Date().toLocaleDateString('en-CA', {
    timeZone: data?.profile.timezone || 'Europe/Bucharest',
  });
  const emptyModule = (() => {
    if (!data) return false;
    switch (tab) {
      case 'Garaj': return data.vehicles.length === 0;
      case 'Documente': return !data.records.some(record => record.kind === 'document');
      case 'Întreținere': return !data.records.some(record => record.kind === 'service');
      case 'Cheltuieli': return !(moneyEnabled() && data.premium && activeCars.length) && !data.records.some(record => isFinancialEntry(record, nowDate))
        && !Object.keys(data.financeBudgets ?? {}).length;
      case 'Calendar': return !data.records.some(record => !record.cancelled
        && activeCars.some(car => car.id === record.vehicleId) && calendarRecordDate(record, nowDate));
      default: return false;
    }
  })();
  const needsVehicle = !activeCars.length;
  const currentFinderMode=finderMode(tab);
  const finderPage=tab===finderHome||!!currentFinderMode;
  const finderModes=finderPage&&data?.premium&&!previewData
    ?(Object.keys(finderTabs) as (keyof typeof finderTabs)[]).filter(finderModeEnabled):[];
  const activeFinderMode=currentFinderMode??finderModes[0];
  const standalonePremium = finderPage||premiumWorkspaceNames.some(name=>name===tab);
  const showPremiumModules = premiumWebRelease() && !!data?.premium;
  const openVehicleForm = () => setModal({kind:'vehicle'});
  const fromDate =
    period === 'month'
      ? nowDate.slice(0, 7) + '-01'
      : period === 'year'
        ? new Date(new Date(nowDate + 'T12:00:00Z').setUTCFullYear(Number(nowDate.slice(0, 4)) - 1))
            .toISOString()
            .slice(0, 10)
        : undefined;
  const kindFilter =
    tab === 'Documente' ? 'document' : tab === 'Întreținere' ? 'service' : 'expense';
  const exportFilters = {
    kind: kindFilter,
    journal: tab === 'Întreținere' ? '1' : undefined,
    vehicleId: filter,
    category: categoryFilter,
    status: recordState,
    archived: showArchived ? 'all' : 'active',
    q: query,
    from: fromDate,
    to: period === 'all' ? undefined : nowDate,
  };
  const rows = filterRecords(
    (data?.records || []).filter(row => (!drill || drill.ids.includes(row.id)) && (tab !== 'Întreținere' || !isPlannedService(row, nowDate))),
    exportFilters,
    new Date(),
    data?.profile.timezone || 'Europe/Bucharest',
  ).sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id));
  const docStats = documentCounts(
    (data?.records || []).filter(
      (r) =>
        (!filter || r.vehicleId === filter) && (!categoryFilter || r.category === categoryFilter),
    ),
    new Date(),
    data?.profile.timezone || 'Europe/Bucharest',
  );
  const maintenanceStats = serviceStats(
    rows,
    new Date(),
    data?.profile.timezone || 'Europe/Bucharest',
  );
  const currentRate = validExchangeRate(exchangeRate) ? exchangeRate : null;
  const moneyDisplay = formatDisplayMoney(locale, currency, currentRate);
  const exchangeNote = currency === 'EUR' ? currencyRateLabel(language, currentRate) : '';
  const exportUrl = (format: string) =>
    '/api/v1/export?' +
    new URLSearchParams(
      Object.entries({ ...exportFilters, format, currency, language }).filter(
        ([, v]) => v !== undefined && v !== '',
      ) as [string, string][],
    ).toString();
  async function closeRecord() {
    if (recordSaving || busy) return;
    if (
      recordDirty &&
      !await requestConfirmation(translateApplicationCopy('Ai modificări nesalvate. Închizi formularul și renunți la ele?',locale==='ro-RO'?'ro':'en'))
    )
      return;
    if (partialSave.current?.modal === modal && partialSave.current) {
      partialSave.current = null;
      void refresh();
    }
    setError('');
    setRecordDirty(false);
    setModal(null);
  }
  const profileValues = () =>
    data
      ? {
          timezone: data.profile.timezone,
          emailEnabled: data.profile.emailEnabled,
          pushEnabled: data.profile.pushEnabled,
          afterExpiry: data.profile.afterExpiry,
          offsets: data.profile.offsets,
          hour: data.profile.hour,
        }
      : {};
  function vehicleName(id: string) {
    const v = data?.vehicles.find((v) => v.id === id);
    return v ? `${v.brand} ${v.model} · ${v.plate}` : 'Mașină';
  }
  async function saveForm(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (modal?.kind !== 'vehicle') return;
    const f = new FormData(e.currentTarget);
    const str = (key: string) => String(f.get(key) || '');
    const number = (key: string) => (str(key) === '' ? null : Number(str(key)));
    const payload = {
      brand: str('brand'),
      model: str('model'),
      year: number('year'),
      plate: str('plate'),
      vin: str('vin').trim().toUpperCase() || null,
      engine: str('engine'),
      fuel: str('fuel'),
      capacity: number('capacity'),
      odometer: number('odometer') || 0,
      purchasedAt: str('purchasedAt') || null,
      notes: str('notes'),
      ...(!modal.vehicle && { documents: vehicleDocumentCategories.flatMap(category => {
        const expiresAt = str('document-' + category);
        return expiresAt ? [{ category, expiresAt }] : [];
      }) }),
    };
    const path = 'vehicles' + (modal.vehicle ? '/' + modal.vehicle.id : '');
    const method = modal.vehicle ? 'PATCH' : 'POST';
    if (await act(() => api(path, method, payload))) {
      setRecordDirty(false);
      setModal(null);
    }
  }
  async function registerPush() {
      if(Capacitor.isNativePlatform()) {await activateNativePush(true, accountId); await refresh(true); return;}
      if (!window.isSecureContext)
        throw new Error('Deschide AutoCare prin HTTPS pentru notificări.');
      if (
        !('PushManager' in window) ||
        !('Notification' in window) ||
        !('serviceWorker' in navigator)
      )
        throw new Error('Browserul nu suportă Web Push.');
      if (!data?.pushPublicKey) throw new Error('Cheile push nu sunt configurate.');
      if ((await Notification.requestPermission()) !== 'granted')
        throw new Error('Permisiunea pentru notificări nu a fost acordată.');
      const timeout = <T,>(promise: Promise<T>): Promise<T> =>
        new Promise((resolve, reject) => {
          const timer = window.setTimeout(
            () =>
              reject(
                new Error('Activarea durează prea mult. Reîncarcă pagina și încearcă din nou.'),
              ),
            20000,
          );
          promise.then(
            (value) => {
              clearTimeout(timer);
              resolve(value);
            },
            (error) => {
              clearTimeout(timer);
              reject(error);
            },
          );
        });
      await timeout(navigator.serviceWorker.register('/sw.js'));
      const reg = await timeout(navigator.serviceWorker.ready);
      const key = data.pushPublicKey;
      const padding = '='.repeat((4 - (key.length % 4)) % 4);
      const bytes = Uint8Array.from(
        atob((key + padding).replace(/-/g, '+').replace(/_/g, '/')),
        (c) => c.charCodeAt(0),
      );
      let sub = await timeout(reg.pushManager.getSubscription());
      if (sub) {
        const existing = sub.options.applicationServerKey;
        if (
          !existing ||
          Array.from(new Uint8Array(existing)).join(',') !== Array.from(bytes).join(',')
        ) {
          await timeout(sub.unsubscribe());
          sub = null;
        }
      }
      sub ??= await timeout(
        reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes }),
      );
      if (sessionEnded.current || signOutPending.current) return;
      const activation = webPushSync.current.then(async () => {
        if (sessionEnded.current || signOutPending.current) return;
        await workspaceApi('push', 'POST', sub.toJSON(), accountId, AbortSignal.timeout(4000));
        await workspaceApi('profile', 'PUT', { ...profileValues(), pushEnabled: true }, accountId, AbortSignal.timeout(4000));
      });
      webPushSync.current = activation.catch(() => {});
      await activation;
  }
  async function push() {await act(registerPush, 'Notificările au fost activate pe acest dispozitiv.');}
  async function selectVehicle(id: string) {
    if (!data || id === data.primaryVehicleId || busy) return;
    if (!previewData && !await act(() => api('vehicles/primary', 'PUT', { vehicleId: id }))) return;
    setActiveVehicleId(id);
    if (!previewData) setData(current => current?.vehicles.some(vehicle => vehicle.id === id && !vehicle.archived) ? { ...current, primaryVehicleId: id } : current);
    try { sessionStorage.setItem('autocare-active-vehicle:' + data.profile.userId, id); }
    catch { /* The server preference remains available if storage is blocked. */ }
  }
  async function signOut() {
    if (previewData || signOutPending.current) return;
    if (recordDirty && !await requestConfirmation(translateApplicationCopy('Ai modificări nesalvate. Vrei să te deconectezi?',language))) return;
    if (signOutPending.current) return;
    signOutPending.current = true;
    setSigningOut(true); setError('');
    try {
      if ('serviceWorker' in navigator && 'PushManager' in window) {
        try {
          await webPushSync.current;
          const registration = await navigator.serviceWorker.getRegistration('/sw.js');
          const subscription = await registration?.pushManager.getSubscription();
          const cleanup = await Promise.allSettled([
            subscription?.unsubscribe(),
            subscription && accountId
              ? workspaceApi('push/device', 'DELETE', { endpoint: subscription.endpoint }, accountId, AbortSignal.timeout(4000))
              : undefined,
            registration?.getNotifications().then(notifications => {
              notifications.forEach(notification => notification.close());
            }),
          ]);
          if (cleanup.some(result => result.status === 'rejected')) {
            console.warn('AutoCare: notificările acestui browser nu au putut fi curățate complet.');
          }
        } catch {
          console.warn('AutoCare: notificările acestui browser nu au putut fi curățate complet.');
        }
      }
      await disconnectNativePush(accountId);
      if (hasNativeTracking() && data?.profile.userId) await nativeAutomation.signOut(data.profile.userId);
      const result=await authClient.signOut();
      if (result.error) throw Error(result.error.message || 'Deconectarea nu a reușit. Încearcă din nou.');
      sessionEnded.current = true;
      ++dashboardRequest.current;
      document.documentElement.style.visibility = 'hidden';
      try { localStorage.setItem(workspaceSessionChangedKey, crypto.randomUUID()); } catch { /* Private mode may deny storage access. */ }
      window.location.assign('/autentificare');
    }
    catch(cause) { signOutPending.current = false; setError(cause instanceof Error?cause.message:'Deconectarea nu a reușit. Încearcă din nou.'); setSigningOut(false); }
  }
  return (
    <ApplicationLanguageProvider language={language}><div className="app-shell ac-workspace ac-studio ac-reference-theme" data-language={language} data-settings-panel={settingsPanel} data-workspace-section={tab} data-signature-studio={standalonePremium||tab==='Plan întreținere'||undefined} data-signature-android={androidApk||undefined} data-update-busy={!!(modal || busy || recordDirty || recordSaving)} data-update-preview={!!previewData}>
      <WorkspaceViewport service={tab==='Întreținere'}/>
      <a className="ws-skip" data-workspace-ui href="#workspace-main">{language==='en'?'Skip to workspace':'Sari la conținut'}</a>
      {launcherOpen && <Dialog title={language==='en'?'Search & quick actions':'Căutare și acțiuni rapide'} onClose={()=>setLauncherOpen(false)}><WorkspaceLauncher data={data} language={language} navigate={navigate} onCreate={kind=>{setLauncherOpen(false);setError('');setModal({kind: kind === 'vehicle' || activeCars.length ? kind : 'vehicle'});}} onRecord={record=>{setLauncherOpen(false);setModal({kind:record.kind as 'document'|'service'|'expense',record});}} onVehicle={id=>navigate('Garaj', 'push', id)} /></Dialog>}
      {racingMenu&&<MobileMenu onOpenTracker={(androidApk||webSmartDriveQa)&&smartDriveEnabled?openTripTracker:undefined} accountId={accountId??''} active={tab} onClose={()=>setRacingMenu(false)} name={name} premium={!!data?.premium} navigate={navigate} onSignOut={()=>void signOut()} preview={!!previewData} signingOut={signingOut}/>}
      <aside className="rg-sidebar sidebar">
        <Brand racing href={previewData?'/previzualizare':'/cont'} onClick={e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;e.preventDefault();navigate('Dashboard');}}/>
        <div className="rg-sidebar-scroll"><WorkspaceNavigation tab={tab} language={language} navigate={navigate} notifications={data?.notifications.filter(n=>!n.readAt).length} support={supportUnread} premium={!!data?.premium} path={previewData?'/previzualizare':'/cont'}/>
        {['founder','superadmin','admin','assistant'].includes(data?.profile.role||'')&&<a className="rg-admin-link" href="/admin"><Shield size={17}/>{data?.profile.role==='founder'?(language==='en'?'Founder panel':'Panou Fondator'):'Mail Center'}<ArrowUpRight size={14}/></a>}
        {data?.profile.role==='admin'&&<button onClick={()=>navigate('Administrare')}><Shield size={17}/>{language==='en'?'Administration':'Administrare'}</button>}</div>
        <footer className="rg-sidebar-footer"><button className="rg-membership" onClick={()=>navigate(showPremiumModules?'Premium':'Abonament')}><ReferenceArtwork name="crown" width={22} height={22}/><span><strong>{data?.premium?(language==='en'?'Premium active':'Premium activ'):'AutoCare Premium'}</strong><small>{showPremiumModules ? (language==='en'?'Explore modules':'Explorează modulele') : (language==='en'?'Manage plan':'Gestionează planul')}</small></span><ChevronRight size={16}/></button>
        <button className="rg-sidebar-profile" onClick={()=>navigate('Cont')}><span className="rg-icon">{name.slice(0,1).toUpperCase()}</span><span><strong data-user-content>{name}</strong><small>{language==='en'?'Account & settings':'Cont și setări'}</small></span><ChevronRight size={16}/></button>
        <button className="rg-signout" disabled={signingOut||!!previewData} onClick={()=>void signOut()}><LogOut size={16}/>{language==='en'?'Sign out':'Deconectare'}</button></footer>
      </aside>
      {data&&!previewData&&<NativeTripSync ownerId={data.profile.userId} vehicles={data.vehicles.filter(v=>!v.archived)} onUpdated={refresh} onReview={()=>navigate('Plan întreținere')} english={language==='en'}/>}
      <SiteLanguage language={language} />
      <ApplicationHeader studio={standalonePremium} android={androidApk} menuOpen={racingMenu} onMenu={()=>setRacingMenu(true)} onHelp={()=>void navigate('Centru de ajutor')} onBack={()=>goBack(standalonePremium?'Premium':tab==='Garaj'&&vehicleDetail?'Garaj':'Dashboard')} reference onLanguage={changeLanguage} title={finderPage?finderHome:tab === 'Dashboard' ? (language==='en'?'Home':'Acasă') : (tab==='Feedback utilizatori'?(language==='en'?'User feedback':'Feedback utilizatori'):(workspaceSections.find(s=>s.id===tab)?.[language] ?? tab))} name={name} unread={data?.notifications.filter(n=>!n.readAt).length ?? 0} premium={!!data?.premium} onSearch={()=>setLauncherOpen(true)} onNotifications={()=>navigate('Notificări')} onAccount={()=>navigate('Cont')} onPremium={()=>navigate('Premium')} onSignOut={()=>void signOut()} signingOut={signingOut} preview={!!previewData}/>
      <MobileNavigation menuOpen={racingMenu} onMenu={()=>setRacingMenu(true)} tab={tab} navigate={navigate} path={previewData?'/previzualizare':'/cont'} onAdd={()=>setLauncherOpen(true)}/>
      <main id="workspace-main" tabIndex={-1} aria-busy={busy||!data}
        className={
          (finderPage ? 'rg-finder-workspace ' : '') + 'main workspace-' +
          (tab === 'Dashboard'
            ? 'dashboard'
            : tab === 'Documente'
            ? 'documents'
            : tab === 'Întreținere'
              ? 'service'
              : tab === 'Garaj'
                ? 'garage'
                : tab === 'Plan întreținere'
                  ? 'service'
                : tab === 'Abonament'
                  ? 'membership'
                  : tab === 'Setări'
                    ? 'settings'
                    : tab === 'Cheltuieli'
                      ? 'expenses'
                      : 'general')
        }
      >
        {offline && <div className="ws-offline" role="status" data-workspace-ui>{language==='en'?'You are offline. Displayed data may be out of date. Reconnect before saving.':'Ești offline. Datele afișate pot fi neactualizate. Reconectează-te înainte de a salva.'}</div>}
        {previewData && (
          <div className="preview-note" role="status">
            PREVIZUALIZARE DESIGN · Date fictive, separate de conturile reale. Navigarea este
            disponibilă; modificările nu se salvează.
          </div>
        )}
        {error && (
          <div role="alert" className="error">
            {error}
            {error.startsWith('Sesiunea a expirat') && <a href="/autentificare">Reconectare</a>}
          </div>
        )}
        {notice && (
          <div className="notice ac-workspace-toast">
            <span role="status">{notice}</span>
            <button type="button" onClick={() => setNotice('')} aria-label={language === 'en' ? 'Dismiss notification' : 'Închide notificarea'}><X size={16}/></button>
          </div>
        )}
        {!data ? (
          <div className="ws-loading" role="status">
            <p>{language==='en'?'Loading your workspace…':'Se încarcă spațiul tău de lucru…'}</p>
            {error ? <button type="button" onClick={() => { setError(''); void refresh(); }}>{language==='en'?'Try again':'Reîncearcă'}</button> : <div className="ws-loading-grid" aria-hidden="true"><span/><span/><span/><span/></div>}
          </div>
        ) : (
          <>
            {!standalonePremium&&!['Feedback','Feedback utilizatori','Dashboard','Cont','AutoCare AI','Centru de ajutor','Centru de suport'].includes(tab) && <WorkspaceModuleHeader tab={tab} language={language}>
              {tab==='Cheltuieli'&&!needsVehicle ? (
                <button className="primary" type="button" onClick={()=>setModal({kind:'expense'})}>
                  <Plus size={17}/>{language==='en'?'Add expense':'Adaugă cheltuială'}
                </button>
              ) : tab === 'Calendar' ? (
                <button
                  className="primary"
                  disabled={!activeCars.length}
                  onClick={() => setModal({ kind: 'service', planned: true })}
                >
                  <Plus size={16} /> {translateApplicationCopy('Planifică o lucrare',language)}
                </button>
              ) : null}
            </WorkspaceModuleHeader>}
            {!['Feedback','Feedback utilizatori'].includes(tab)&&<div className="rg-feedback-slot"><FeedbackNotice admin={['admin','superadmin','founder'].includes(data.profile.role)} preview={!!previewData} onOpen={()=>navigate(['admin','superadmin','founder'].includes(data.profile.role)?'Feedback utilizatori':'Feedback')}/></div>}
            {exchangeNote && ['Cheltuieli','Întreținere','Rapoarte','Documente','Garaj','Premium','Istoric auto','Setări','AutoCare Money','Digital Passport'].includes(tab) && <p className="small muted">{exchangeNote}</p>}
            {tab==='Centru de ajutor'&&<HelpCenter onSupport={()=>void navigate('Centru de suport')} onFeedback={()=>void navigate('Feedback')}/>}
            {tab==='Feedback'&&<FeedbackWorkspace onExit={()=>navigate('Cont','push',null,true)} onSupport={()=>navigate('Centru de suport','push',null,true)} preview={!!previewData} onDirty={setRecordDirty} onSaving={setRecordSaving}/>}
            {tab==='Feedback utilizatori'&&(['admin','superadmin','founder'].includes(data.profile.role)?<FeedbackWorkspace admin onExit={()=>navigate('Cont','push',null,true)} preview={!!previewData} onDirty={setRecordDirty} onSaving={setRecordSaving}/>:<p role="alert">{language==='en'?'Administrator access required.':'Acces rezervat administratorilor.'}</p>)}
            <FeedbackInvitation enabled={tab==='Dashboard'&&!busy&&!modal&&!recordDirty&&!recordSaving} userId={data.profile.userId} preview={!!previewData} onOpen={()=>navigate('Feedback')}/>
            {!standalonePremium&&!['Dashboard','Garaj','Documente','Întreținere','Rapoarte','Calendar','RCA & Rovinietă','Cont','Centru de suport','AutoCare AI','Cheltuieli'].includes(tab)&&<WorkspaceContext tab={tab} language={language} navigate={navigate}/>}
            {drill && !emptyModule && <div className="card between"><strong>{drill.label}</strong><button type="button" onClick={()=>setDrill(null)}>{language==='en'?'Show all':'Vezi toate'}</button></div>}
            {tab === 'Întreținere' && (!emptyModule || (predictEnabled() && data.premium && !needsVehicle)) && <details open className="app-maintenance-plan" data-workspace-ui><summary><CalendarDays size={18}/>{predictEnabled() && data.premium ? 'AutoCare Predict' : language==='en'?'Maintenance plan · days & mileage':'Planul de întreținere · zile și kilometri'}<ChevronRight size={16}/></summary><MaintenanceForecast data={data} records={predictEnabled() ? visible : visible.filter(row => !isPlannedService(row, nowDate))} vehicleId={filter || primaryVehicleId} preview={!!previewData} onUpdateMileage={()=>navigate('Kilometraj')} onUpgrade={()=>navigate('Abonament')}/></details>}
            {tab==='Întreținere'&&(emptyModule?<EmptyState module="maintenance" needsVehicle={needsVehicle} onAction={()=>needsVehicle?openVehicleForm():setModal({kind:'service'})}/>:<RacingMaintenance money={moneyDisplay} data={data} vehicleId={filter||primaryVehicleId||''} onVehicle={setFilter} today={nowDate} onOpen={record=>setModal({kind:'service',record})} onCreate={()=>setModal({kind:'service'})}/>)}
            {tab === 'Dashboard' && <ApplicationHome onOpenTracker={(androidApk||webSmartDriveQa)&&smartDriveEnabled?()=>void openTripTracker():undefined} android={androidApk} androidSmartDrive={androidApk&&smartDriveEnabled} onDrill={async (next,vehicleId,ids,label)=>{if(!await navigate(next))return;setFilter(vehicleId);setQuery('');setRecordState('');setCategoryFilter('');setPeriod('all');setShowArchived(false);setDrill({ids,label});setCalendarView('list');}} data={data} name={name} selectedVehicle={primaryVehicleId} onSelectVehicle={selectVehicle} navigate={navigate} onVehicle={id=>navigate('Garaj', 'push', id)} onCreate={(kind,vehicleId)=>{if(vehicleId)setFilter(vehicleId);setModal({kind});}} onRecord={record=>setModal({kind:record.kind as 'document'|'service'|'expense',record})} onRefresh={refresh} money={moneyDisplay} exchangeNote={exchangeNote} preview={!!previewData}/>}
            {tab === 'RCA & Rovinietă' && <RenewalCenter key={data.profile.offsets.join(',')+String(data.profile.emailEnabled)+String(data.profile.pushEnabled)} data={data} vehicleId={filter||primaryVehicleId||''} onVehicle={setFilter} onDocument={(category,record)=>{setRenewalCategory(category);setModal({kind:'document',record});}} onNavigate={async next=>{if(await navigate(next)&&next==='Setări')setSettingsPanel('alerts');}} onPreferences={async profile=>{await act(()=>api('profile','PUT',{timezone:profile.timezone,emailEnabled:profile.emailEnabled,pushEnabled:profile.pushEnabled,afterExpiry:profile.afterExpiry,offsets:profile.offsets,hour:profile.hour}));}} busy={busy} preview={!!previewData}/>}
            {tab === 'AutoCare AI' && <AutoAiWorkspace onAddVehicle={openVehicleForm} records={data.records} timezone={data.profile.timezone} onNavigate={tab=>void navigate(tab)} onExit={()=>goBack()}
              vehicles={activeCars}
              vehicleId={selectActiveVehicle(activeCars, vehicleDetail ?? primaryVehicleId)?.id ?? ''}
              onVehicle={id => navigate('AutoCare AI', 'push', id)}
              pricing={data.pricing} premium={data.premium} available={data.autoAssistantAvailable} preview={!!previewData} onSaved={refresh}
            />}
            {tab === 'Cont' && <AccountHub data={data} name={name} navigate={navigate} onLanguage={changeLanguage} onSettings={openSettingsPanel} onSignOut={()=>void signOut()} signingOut={signingOut} preview={!!previewData}/>}
            {tab === 'Istoric auto' && <VehicleJournal money={moneyDisplay} data={data} open={record=>setModal({kind:record.kind as 'document'|'service'|'expense',record})}/>}
        {tab === 'Garaj' && vehicleDetail && (
          <section className="ac-vehicle-profile" aria-label={language === 'en' ? 'Vehicle profile' : 'Profilul vehiculului'}>
            <button className="studio-text-button" type="button" onClick={() => goBack('Garaj')}>{language === 'en' ? '← Back to garage' : '← Înapoi în garaj'}</button>
            {data.vehicles.some(car=>car.id===vehicleDetail)&&<button type="button" className="ac-garage-passport" onClick={async()=>{
              if(await navigate('Documente'))setFilter(vehicleDetail);
            }}><Files size={17}/> {language==='en'?'Vehicle documents':'Documentele vehiculului'} <ChevronRight size={16}/></button>}
            {data.premium&&passportEnabled()&&activeCars.some(car=>car.id===vehicleDetail)&&<button type="button" className="ac-garage-passport" onClick={()=>navigate('Digital Passport','push',vehicleDetail)}><Files size={17}/> Digital Passport <ChevronRight size={16}/></button>}
            {data.vehicles.some(car => car.id === vehicleDetail) ? (
            <VehicleSheet
              money={moneyDisplay}
              key={vehicleDetail}
              onAi={() => navigate('AutoCare AI', 'push', vehicleDetail)}
              preview={!!previewData}
              onCreate={(kind) => {
                setFilter(vehicleDetail);
                setModal({ kind, planned: kind === 'service' });
              }}
              data={data}
              id={vehicleDetail}
              busy={busy}
              removeService={async (record) => {
                const question = locale === 'ro-RO'
                  ? 'Arhivezi intervenția și oprești alertele ei?'
                  : 'Archive this service entry and stop its reminders?';
                await requestConfirmation(question,async()=>{await act(() => api('records/' + record.id, 'DELETE'),undefined,true);});
              }}
              edit={() => {
                const v = data.vehicles.find((v) => v.id === vehicleDetail);
                if (v) setModal({ kind: 'vehicle', vehicle: v });
              }}
              open={(record) => {
                setModal({ kind: record.kind as 'document' | 'service' | 'expense', record });
              }}
            />) : <p role="status">{language === 'en' ? 'This vehicle is unavailable in your garage.' : 'Mașina nu este disponibilă în garajul tău.'}</p>}
          </section>
        )}
            {tab==='Garaj' && !vehicleDetail && data.premium && passportEnabled() && activeCars.length>0&&
              <button type="button" className="ac-garage-passport" onClick={()=>navigate('Digital Passport','push',primaryVehicleId)}><Files size={17}/> Digital Passport <ChevronRight size={16}/></button>}
            {tab === 'Garaj' && !vehicleDetail && !previewData && (signature27Qa() || signature30Enabled('family')) && accountId &&
              <FamilyGarage key={accountId} accountId={accountId} t={(ro,en)=>language==='en'?en:ro}/>}
            {tab === 'Garaj' && !vehicleDetail && (
              emptyModule ? <EmptyState module="garage" onAction={openVehicleForm}/> : <ApplicationGarage
                data={data} vehicles={garageCars} primaryId={primaryVehicleId} today={nowDate}
                query={query} showArchived={showArchived} busy={busy} preview={!!previewData}
                money={moneyDisplay} onQuery={setQuery} onShowArchived={setShowArchived}
                onAdd={() => setModal({ kind: 'vehicle' })}
                onDetails={id => navigate('Garaj', 'push', id)}
              onAi={id => navigate('AutoCare AI', 'push', id)}
                onEdit={vehicle => setModal({ kind: 'vehicle', vehicle })}
                onDocuments={async id => {
                  if (!await navigate('Documente')) return;
                  setFilter(id);
                  setQuery('');
                  setCategoryFilter('');
                  setRecordState('');
                  setPeriod('all');
                  setShowArchived(false);
                }}
                onArchive={vehicle => { setError(''); setArchiveVehicleTarget(vehicle); }} onSelect={selectVehicle} onRefresh={refresh}
              />
            )}
            {finderPage && (accountId&&activeFinderMode&&finderModes.includes(activeFinderMode)
                ?<UnifiedFinder key={accountId} mode={activeFinderMode} modes={finderModes} data={data} language={language}
                  accountId={accountId} money={moneyDisplay} navigate={navigate} onBack={()=>goBack()} view={finderView.current} onView={saveFinderView} onMode={mode=>void navigate(finderTabs[mode])}
                  smartDriveAvailable={(androidApk||webSmartDriveQa)&&smartDriveEnabled}/>
                :<section className="ac-empty-premium"><h2>{language==='en'?'Finder unavailable':'Finder indisponibil'}</h2>
                  <button type="button" onClick={()=>navigate('Premium')}>AutoCare Premium</button></section>)}
            {standalonePremium && !finderPage && <SignatureStudio tab={tab} language={language} preview={!!previewData} premium={data.premium} navigate={navigate} onBack={()=>goBack('Premium')}>
              {data.premium && premiumModuleEntries(language,!!previewData).some(entry=>entry.enabled&&entry.name===tab) ? <>
                {tab==='Digital Passport'&&<DigitalPassport key={data.profile.userId+':'+(vehicleDetail||'primary')} data={data} today={nowDate}
                  currency={currency} preview={!!previewData} money={moneyDisplay} initialVehicleId={vehicleDetail}
                  onVehicle={id=>navigate('Digital Passport','push',id)} onGarage={()=>navigate('Garaj')}
                  onRecord={record=>setModal({kind:record.kind as 'document'|'service'|'expense',record})}/>}
                {tab==='AutoCare Money'&&<MoneyWorkspace data={data} today={nowDate} primaryId={primaryVehicleId}
                  preview={!!previewData} money={moneyDisplay} currency={currency} rate={currentRate}
                  onAi={id=>navigate('AutoCare AI','push',id)} onRefresh={refresh}/>}
                {tab==='AutoCare Scan'&&<AutoAiWorkspace scanOnly vehicles={activeCars} premium={data.premium} available={data.autoAssistantAvailable}
                  vehicleId={selectActiveVehicle(activeCars,vehicleDetail??primaryVehicleId)?.id??''} onVehicle={id=>navigate('AutoCare Scan','push',id)}
                  onAddVehicle={openVehicleForm} preview={!!previewData} onSaved={refresh}/>}
                {tab==='AutoCare Predict'&&<div className="ac-premium-workspace">
                  <label>{language==='en'?'Vehicle':'Vehicul'}<FilterSelect value={filter||primaryVehicleId} onChange={event=>setFilter(event.target.value)}>
                    {activeCars.map(car=><option key={car.id} value={car.id}>{car.brand} {car.model}</option>)}
                  </FilterSelect></label>
                  <MaintenanceForecast dashboard data={data} records={data.records} vehicleId={filter||primaryVehicleId} preview={!!previewData}
                    onUpdateMileage={()=>navigate('Kilometraj')} onUpgrade={()=>navigate('Abonament')}/>
                </div>}
                {tab==='Smart Alerts'&&!previewData&&accountId&&<PremiumSmartAlerts overview key={accountId} accountId={accountId} en={language==='en'} money={moneyDisplay}/>}
                {tab==='Monthly Review'&&<PremiumDownloads monthlyOnly data={data} language={language} currency={currency} rate={currentRate}
                  preview={!!previewData} navigate={navigate}/>}
                {tab==='Mechanic AI'&&<>
                  <AutoAiWorkspace mechanic vehicles={activeCars} premium={data.premium} available={data.autoAssistantAvailable}
                    vehicleId={selectActiveVehicle(activeCars,vehicleDetail??primaryVehicleId)?.id??''} onVehicle={id=>navigate('Mechanic AI','push',id)}
                    onAddVehicle={openVehicleForm} preview={!!previewData} onSaved={refresh} onExit={()=>goBack('Premium')}
                    records={data.records} timezone={data.profile.timezone} onNavigate={next=>void navigate(next)}/>
                </>}
                {tab!=='Mechanic AI'&&!previewData&&accountId&&<PremiumModule tab={tab} data={data} accountId={accountId} language={language} money={moneyDisplay}
                  navigate={navigate} smartDriveAvailable={(androidApk||webSmartDriveQa)&&smartDriveEnabled}
                  onRecord={record=>setModal({kind:record.kind as 'document'|'service'|'expense',record})}
                  onAskVehicle={(id,question)=>openVehicleAssistant(id,question,tab==='AutoCare OBD Connect'&&signature31Enabled('mechanic')?'Mechanic AI':'AutoCare AI')}/>}
              </> : <section className="ac-empty-premium"><h2>{language==='en'?'Workspace unavailable':'Spațiu indisponibil'}</h2><p>{language==='en'?'Explore the Premium modules available to your account.':'Explorează modulele Premium disponibile pentru contul tău.'}</p><button type="button" onClick={()=>navigate('Premium')}>AutoCare Premium</button></section>}
            </SignatureStudio>}
            {tab === 'Cheltuieli' && (needsVehicle ? <EmptyState module="expenses" needsVehicle={needsVehicle} onAction={()=>needsVehicle?openVehicleForm():setModal({kind:'expense'})}/> : <FinanceCenter
              onDelete={setDeleteRecordTarget} data={data} today={nowDate} preview={!!previewData} money={moneyDisplay} currency={currency}
              onEdit={record => setModal({ kind: record.kind as 'document' | 'service' | 'expense', record })}
              onArchive={async record => {
                await requestConfirmation(language === 'en' ? 'Archive this record and stop its reminders?' : 'Arhivezi înregistrarea și oprești alertele asociate?',async()=>{await act(() => api('records/' + record.id, 'DELETE'),undefined,true);});
              }}
              onRestore={record => { void act(() => api('records/' + record.id + '/restore', 'POST')); }}
              onMoney={()=>navigate('AutoCare Money')}
            />)}
            {tab === 'Documente' && (emptyModule ? <EmptyState module="documents" needsVehicle={needsVehicle} onAction={()=>needsVehicle?openVehicleForm():setModal({kind:'document'})}/> : <DocumentVault onDelete={setDeleteRecordTarget} onRenewals={()=>navigate('RCA & Rovinietă')} data={drill?{...data,records:data.records.filter(r=>drill.ids.includes(r.id))}:data} vehicleId={filter} onVehicle={setFilter} preview={!!previewData} busy={busy}
              onEdit={record=>setModal({kind:'document',record})} onCreate={()=>setModal(activeCars.length?{kind:'document'}:{kind:'vehicle'})}
              onArchive={async record=>{await requestConfirmation(language==='en'?'Archive this document?':'Arhivezi acest document?',async()=>{await act(()=>api('records/'+record.id,'DELETE'),undefined,true);});}}
              onRestore={record=>{void act(()=>api('records/'+record.id+'/restore','POST'));}}
              onHistory={record=>{void act(async()=>{setHistory(await api('records/'+record.id+'/history'));},'');}}
              onDeleteFile={async file=>{await requestConfirmation(language==='en'?'Permanently delete this attachment?':'Ștergi definitiv acest atașament?',async()=>{await act(()=>api('files/'+file.id,'DELETE'),undefined,true);});}}
              onUpload={async(record,file,uploadId)=>{if(file.size>2097152)throw Error(language==='en'?'Choose a file up to 2 MB.':'Alege un fișier de maximum 2 MB.');const form=new FormData();form.set('file',file);form.set('recordId',record.id);form.set('uploadId',uploadId);const res=await fetch('/api/v1/files',{method:'POST',body:form});const out=await res.json().catch(()=>({}));if(!res.ok)throw new Error(out.error||(language==='en'?'Upload failed.':'Încărcarea a eșuat.'));await refresh();setNotice(language==='en'?'Document attached.':'Documentul a fost atașat.');}}
            />)}
            {['Întreținere'].includes(tab) && !emptyModule && (
              <details className="maintenance-advanced"><summary>{language==='en'?'All records, filters & exports':'Toate înregistrările, filtre și exporturi'}</summary>
                {tab === 'Documente' && (
                  <>
                    <section className="ac-vault-folder" data-workspace-ui><div><FolderOpen size={24}/><div><h3>{language==='en'?'Your digital document vault':'Dosarul tău digital'}</h3><p>{language==='en'?'Choose a vehicle to open its documents.':'Alege o mașină pentru a deschide documentele ei.'}</p></div></div><label>{language==='en'?'Vehicle folder':'Dosar vehicul'}<FilterSelect value={filter} onChange={e=>setFilter(e.target.value)}><option value="">{language==='en'?'All vehicles':'Toate mașinile'}</option>{data.vehicles.map(car=><option key={car.id} value={car.id}>{car.brand} {car.model} · {car.plate}</option>)}</FilterSelect></label></section>
                    <div className="stats document-statistics">
                      {([
                        ['', language === 'en' ? 'All documents' : 'Total documente', docStats.total],
                        ['valid', language === 'en' ? 'Valid' : 'În termen', docStats.valid],
                        ['soon', language === 'en' ? 'Expiring soon' : 'Expiră în 30 de zile', docStats.soon],
                        ['expired', language === 'en' ? 'Expired' : 'Expirate', docStats.expired],
                      ] as const).map(([state, label, value]) => (
                        <button key={state} type="button" className="card stat ac-document-stat" aria-pressed={recordState === state}
                          onClick={() => setRecordState(recordState === state ? '' : state)}>
                          <Files size={17} aria-hidden="true"/>
                          <span className="small muted">{label}</span>
                          <strong className="value">{value}</strong>
                        </button>
                      ))}
                    </div>
                    {docStats.incomplete > 0 && (
                      <p className="data-quality-note">
                        {docStats.incomplete} {language==='en'?'documents have no expiry date and cannot be classified as valid or expired.':'documente nu au o dată de expirare; acestea nu sunt clasificate ca valabile sau expirate.'}
                      </p>
                    )}
                  </>
                )}
                {tab === 'Întreținere' && activeCars.length > 0 && (
                  <section className="ac-service-garage" data-workspace-ui aria-label={language === 'en' ? 'Service vehicles' : 'Mașini pentru întreținere'}>
                    <div className="ac-service-vehicles">
                      <button type="button" aria-pressed={!filter} onClick={() => setFilter('')}>
                        <CarFront size={17}/> {language === 'en' ? 'All vehicles' : 'Toate mașinile'}
                      </button>
                      {activeCars.map(vehicle => (
                        <button type="button" key={vehicle.id} aria-pressed={filter === vehicle.id} onClick={() => setFilter(vehicle.id)}>
                          <CarFront size={17}/> <span data-user-content>{vehicle.brand} {vehicle.model}</span>
                        </button>
                      ))}
                    </div>
                    {activeCars.filter(vehicle => vehicle.id === (filter || primaryVehicleId || activeCars[0].id)).map(vehicle => (
                      <div className="ac-service-vehicle" key={vehicle.id}>
                        <div>
                          <span className="eyebrow">{language === 'en' ? 'Vehicle in focus' : 'Mașină selectată'}</span>
                          <h2 data-user-content>{vehicle.brand} {vehicle.model}</h2>
                          <p data-user-content>{[vehicle.year, vehicle.engine, vehicle.fuel].filter(Boolean).join(' · ')}</p>
                          <strong>{vehicle.odometer.toLocaleString(locale)} km</strong>
                          <div className="ac-service-actions" data-workspace-ui>
                            <button type="button" onClick={() => navigate('AutoCare AI', 'push', vehicle.id)}>AI Maintenance <ArrowUpRight size={15}/></button>
                            <button type="button" onClick={async () => { if (await navigate('Calendar')) setFilter(vehicle.id); }}>{language === 'en' ? 'View calendar' : 'Vezi calendarul'}</button>
                          </div>
                        </div>
                        <TitaniumWave />
                      </div>
                    ))}
                  </section>
                )}
                {tab === 'Întreținere' && (
                  <div className="ac-maintenance-views" role="group" aria-label={language === 'en' ? 'Service categories' : 'Categorii de service'}>
                    {([
                      ['', language === 'en' ? 'All service' : 'Tot istoricul', Wrench],
                      ['Schimb ulei', language === 'en' ? 'Oil & filters' : 'Ulei și filtre', Gauge],
                      ['Distribuție', language === 'en' ? 'Timing system' : 'Distribuție', CarFront],
                      ['Revizie generală', language === 'en' ? 'General service' : 'Revizii', CalendarDays],
                    ] as const).map(([category, label, Icon]) => (
                      <button type="button" key={category} aria-pressed={categoryFilter === category} onClick={() => setCategoryFilter(category)}>
                        <Icon size={17}/> {label}
                      </button>
                    ))}
                  </div>
                )}
                {tab === 'Întreținere' && (
                  <div className="stats maintenance-statistics ac-premium-service-stats">
                    {[
                      ['Cost înregistrat', moneyDisplay(maintenanceStats.totalBani)],
                      ['Operațiuni', maintenanceStats.count],
                      [
                        'Următoarea intervenție',
                        (maintenanceStats.next?displayDate(maintenanceStats.next):'') || 'Neplanificată',
                      ],
                      [
                        'Ultimul kilometraj',
                        maintenanceStats.lastOdometer === null
                          ? 'Necompletat'
                          : maintenanceStats.lastOdometer.toLocaleString(locale) + ' km',
                      ],
                    ].map(([label, value]) => (
                      <section key={label} className="card stat ac-premium-service-stat">
                        <span className="ac-premium-service-stat-icon" aria-hidden="true">{label === 'Cost înregistrat' ? <Wallet size={19}/> : label === 'Operațiuni' ? <Wrench size={19}/> : label === 'Următoarea intervenție' ? <CalendarDays size={19}/> : <Gauge size={19}/>}</span>
                        <span className="small muted">{label}</span>
                        <div className="value">{value}</div>
                      </section>
                    ))}
                  </div>
                )}
                <div className="record-tools ac-premium-record-tools">
                  <div className="record-search">
                    <Search size={18} aria-hidden="true" />
                    <input
                      aria-label="Caută o înregistrare"
                      placeholder="Caută titlu, categorie sau service…"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </div>
                  <details key={tab} className="record-filter-panel">
                    <summary>
                      <SlidersHorizontal size={16} /> Filtre și exporturi{' '}
                      <span className="filter-count">
                        {[
                          !!filter,
                          !!categoryFilter,
                          !!recordState,
                          showArchived,
                          period !== 'all',
                        ].filter(Boolean).length || '＋'}
                      </span>
                    </summary>
                    <div className="record-filter-fields">
                      <FilterSelect
                        aria-label="Filtrează după mașină"
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                      >
                        <option value="">Toate mașinile</option>
                        {data.vehicles.map((v) => (
                          <option data-user-content value={v.id} key={v.id}>
                            {v.brand} {v.model} · {v.plate}
                          </option>
                        ))}
                      </FilterSelect>
                      <FilterSelect
                        aria-label="Filtrează după categorie"
                        value={categoryFilter}
                        onChange={(e) => setCategoryFilter(e.target.value)}
                      >
                        <option value="">Toate categoriile</option>
                        {Array.from(
                          new Set(
                            (data.records || [])
                              .filter((r) => r.kind === kindFilter)
                              .map((r) => r.category),
                          ),
                        )
                          .sort()
                          .map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                      </FilterSelect>
                      {(tab === 'Întreținere' || tab === 'Cheltuieli') && (
                        <FilterSelect
                          aria-label={language === 'en' ? 'Date range' : 'Perioada înregistrărilor'}
                          value={period}
                          onChange={(e) => setPeriod(e.target.value)}
                        >
                          <option value="all">Tot istoricul</option>
                          <option value="month">Luna curentă</option>
                          <option value="year">Ultimele 12 luni</option>
                        </FilterSelect>
                      )}
                      {tab === 'Documente' && (
                        <FilterSelect
                          aria-label="Starea documentului"
                          value={recordState}
                          onChange={(e) => setRecordState(e.target.value)}
                        >
                          <option value="">Toate stările</option>
                          <option value="valid">În termen</option>
                          <option value="soon">Expiră în curând</option>
                          <option value="expired">Expirat</option>
                          <option value="incomplete">Fără dată de expirare</option>
                          <option value="archived">Arhivat</option>
                        </FilterSelect>
                      )}
                      <label className="check">
                        <input
                          type="checkbox"
                          checked={showArchived}
                          onChange={(e) => setShowArchived(e.target.checked)}
                        />
                        Include arhivate
                      </label>
                      <a href={exportUrl('csv')} className="button small">
                        <Download size={15} />
                        CSV Premium
                      </a>
                      <a href={exportUrl('pdf')} className="button small">
                        <Download size={15} />
                        PDF Premium
                      </a>
                    </div>
                  </details>
                </div>
                {tab === 'Întreținere' && (
                  <div className="between record-view-switch ac-premium-record-switch">
                    <p className="micro">
                      {maintenanceStats.unknownCosts > 0
                        ? maintenanceStats.unknownCosts +
                          ' operațiuni au cost necunoscut și nu intră în total.'
                        : 'Costurile sunt cele înregistrate de tine.'}
                    </p>
                    <div>
                      <button
                        aria-pressed={recordView === 'timeline'}
                        onClick={() => setRecordView('timeline')}
                      >
                        Cronologie
                      </button>
                      <button
                        aria-pressed={recordView === 'table'}
                        onClick={() => setRecordView('table')}
                      >
                        Tabel
                      </button>
                    </div>
                  </div>
                )}
                {!rows.length &&
                  (query ||
                    filter ||
                    categoryFilter ||
                    recordState ||
                    showArchived ||
                    period !== 'all') && (
                    <button
                      className="reset-filters"
                      onClick={() => {
                        setQuery('');
                        setFilter('');
                        setCategoryFilter('');
                        setRecordState('');
                        setShowArchived(false);
                        setPeriod('all');
                      }}
                    >
                      Resetează filtrele
                    </button>
                  )}
                {!rows.length ? (
                  <Empty
                    actionLabel={
                      tab === 'Documente'
                        ? 'Adaugă primul document'
                        : tab === 'Întreținere'
                          ? 'Adaugă prima operațiune'
                          : 'Adaugă o cheltuială'
                    }
                    text={
                      query ||
                      filter ||
                      categoryFilter ||
                      recordState ||
                      showArchived ||
                      period !== 'all'
                        ? 'Niciun rezultat pentru filtrele selectate.'
                        : tab === 'Documente'
                          ? 'Nu ai documente încă. Adaugă primul act al mașinii.'
                          : tab === 'Întreținere'
                            ? 'Jurnalul începe cu prima intervenție.'
                            : 'Nu ai cheltuieli înregistrate.'
                    }
                    action={
                      activeCars.length
                        ? () =>
                            setModal({
                              kind:
                                tab === 'Documente'
                                  ? 'document'
                                  : tab === 'Întreținere'
                                    ? 'service'
                                    : 'expense',
                            })
                        : undefined
                    }
                  />
                ) : (
                  <div
                    className={
                      tab === 'Documente'
                        ? 'record-full document-gallery ac-document-vault'
                        : 'record-full ' +
                          (tab === 'Întreținere' && recordView === 'timeline'
                            ? 'maintenance-timeline'
                            : '')
                    }
                  >
                    <div className="card table-scroll ac-premium-record-table">
                      <table>
                        <thead>
                          <tr>
                            <th>Înregistrare / mașină</th>
                            <th>Dată / scadență</th>
                            <th>{tab === 'Documente' ? 'Status' : 'Cost / kilometraj'}</th>
                            <th>Acțiuni</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((r) => (
                            <tr className="ac-maintenance-record" key={r.id}>
                              <td data-label="Înregistrare">
                                {tab === 'Documente' && (
                                  <span className="record-kind-mark" aria-hidden="true">
                                    {r.category==='RCA'||r.category==='CASCO'?<Shield size={24} strokeWidth={1.6}/>:r.category==='ITP'?<CarFront size={24} strokeWidth={1.6}/>:<Files size={24} strokeWidth={1.6}/>}
                                  </span>
                                )}
                                <strong data-user-content>{r.title}</strong>
                                <div className="muted small">{vehicleName(r.vehicleId)}</div>
                                <div className="micro">
                                  {r.category} {r.provider ? '· ' + r.provider : ''}
                                </div>
                                {r.notes && <p data-user-content className="small">{r.notes}</p>}
                                {data.attachments
                                  .filter((f) => f.recordId === r.id)
                                  .map((f) => (
                                    <div key={f.id} className="inline small">
                                      <span data-user-content>{f.name}</span><DocumentActions file={f}/>
                                      <button
                                        className="close danger"
                                        aria-label={'Șterge ' + f.name}
                                        onClick={async () => {
                                          if (await requestConfirmation(translateApplicationCopy('Ștergi definitiv atașamentul?',locale==='ro-RO'?'ro':'en')))
                                            act(() => api('files/' + f.id, 'DELETE'));
                                        }}
                                      >
                                        ×
                                      </button>
                                    </div>
                                  ))}
                              </td>
                              <td data-label="Dată și termen">
                                {tab==='Documente'&&<span className="micro">{language==='en'?'Issued · ':'Emis · '}</span>}
                                {r.date
                                  ? displayDate(r.date)
                                  : 'Dată necompletată'}
                                <div className="muted small">
                                  {r.expiresAt
                                    ? 'Expiră la ' + displayDate(r.expiresAt)
                                    : r.nextKm!=null?'Termen după kilometraj':'Fără scadență'}
                                </div>
                                {r.nextKm != null && (
                                  <div className="small ac-record-km-deadline">Următorul prag: {r.nextKm.toLocaleString(locale)} km</div>
                                )}
                              </td>
                              <td data-label="Cost și statut">
                                {tab === 'Documente' ? (
                                  <Status record={r} />
                                ) : (
                                  <>
                                    <strong>
                                      {r.amountKnown === false
                                        ? 'Cost necunoscut'
                                        : moneyDisplay(r.amountBani)}
                                    </strong>
                                    {r.kind==='service'&&data.vehicles.find(v=>v.id===r.vehicleId)&&<ServiceMileage currentKm={data.vehicles.find(v=>v.id===r.vehicleId)!.odometer} lastKm={r.odometer} nextKm={r.nextKm}/>}
                                    <div className="small muted">
                                      {r.odometer != null
                                        ? r.odometer.toLocaleString(locale) + ' km'
                                        : 'Kilometraj necompletat'}
                                    </div>
                                  </>
                                )}
                              </td>
                              <td data-label="Acțiuni">
                                <div className="row-actions ac-premium-record-actions">
                                  <button
                                    onClick={() =>
                                      setModal({
                                        kind: r.kind as 'document' | 'service' | 'expense',
                                        record: r,
                                      })
                                    }
                                  >
                                    Editează
                                  </button>
                                  {r.kind==='service' && data.premium && !parseServiceDetails(r.parts||'').completedBy && <button data-workspace-ui type="button" onClick={()=>setModal({kind:'service',completionOf:r.id,record:completedServiceSeed(r,data.vehicles.find(v=>v.id===r.vehicleId)?.odometer??r.odometer??0,new Date().toLocaleDateString('en-CA',{timeZone:data.profile.timezone}))})}>{language==='en'?'Mark as completed':'Marchează ca efectuată'}</button>}
                                  <label
                                    className="button small"
                                    style={{ cursor: 'pointer' }}
                                  >
                                    Atașează document
                                    <input
                                      className="sr-only"
                                      type="file"
                                      accept="application/pdf,image/jpeg,image/png"
                                      onChange={async (e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;
                                        e.target.value = '';
                                        if (file.size > 2097152) {
                                          setError('Fișierul este prea mare. Alege o poză sau un PDF de maximum 2 MB.');
                                          return;
                                        }
                                        if (!['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) {
                                          setError('Format neacceptat. Alege un PDF, JPG sau PNG.');
                                          return;
                                        }
                                        const form = new FormData();
                                        form.set('file', file);
                                        form.set('recordId', r.id);
                                        await act(async () => {
                                          const res = await fetch('/api/v1/files', {
                                            method: 'POST',
                                            body: form,
                                          });
                                          const out = await res.json().catch(() => ({}));
                                          if (!res.ok) throw new Error(out.error || 'Încărcarea nu a reușit. Încearcă din nou.');
                                          await refresh();
                                          setNotice('Documentul a fost atașat cu succes.');
                                        });
                                      }}
                                    />
                                  </label>
                                  <details className="record-context">
                                    <summary aria-label={(language==='en'?'More actions for ':'Mai multe acțiuni pentru ') + r.title}>
                                      •••
                                    </summary>
                                    <div>
                                      <button
                                        onClick={() =>
                                          act(async () => {
                                            const h = await api('records/' + r.id + '/history');
                                            setHistory(h);
                                          }, '')
                                        }
                                      >
                                        Istoric
                                      </button>
                                      <button
                                        className="danger"
                                        onClick={async () => {
                                          if (
                                            await requestConfirmation(
                                              translateApplicationCopy('Arhivezi această înregistrare și oprești alertele?',locale==='ro-RO'?'ro':'en'),
                                            )
                                          )
                                            act(() => api('records/' + r.id, 'DELETE'));
                                        }}
                                      >
                                        Arhivează
                                      </button>
                                    </div>
                                  </details>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </details>
            )}
            {tab==='Calendar'&&(emptyModule?<EmptyState module="calendar" needsVehicle={needsVehicle} onAction={()=>needsVehicle?openVehicleForm():setModal({kind:'service',planned:true,initialDate:nowDate})}/>:<RacingCalendar data={data} today={nowDate} onOpen={record=>setModal({kind:record.kind as 'document'|'service'|'expense',record})} onCreate={day=>setModal({kind:'service',planned:true,initialDate:day})}/>)}
            {tab === 'Kilometraj' && <>{(androidApk||webSmartDriveQa)&&smartDriveEnabled&&<button type="button" className="primary" onClick={()=>void openTripTracker()}><Route size={19}/> Trip Tracker · {language==='en'?'Record trip':'Înregistrează deplasarea'}</button>}<MileageDashboard onAddVehicle={openVehicleForm} cars={data.vehicles} primaryId={primaryVehicleId} timezone={data.profile.timezone} preview={!!previewData} onUpdated={refresh}/>{!needsVehicle&&<details className="ac-mileage-archive"><summary>{language==='en'?'Trips and service forecast':'Călătorii și planificare întreținere'}</summary><MileagePlanner mileageOnly data={data} preview={!!previewData} onUpdated={refresh} onError={setError} /></details>}</>}
            {tab==='Plan întreținere'&&!androidApk&&!webSmartDriveQa&&(!data.recentTrips.length?<EmptyState module="smartdrive"
              note={['Navigația și înregistrarea traseelor sunt disponibile în aplicația AutoCare pentru Android.','Navigation and trip recording are available in the AutoCare Android app.']}
              action={['Descoperă aplicația Android','Explore the Android app']} onAction={()=>window.location.assign(language==='en'?'/en/download':'/descarca')}/>:<section className="ac-home-smartdrive"><h2>SmartDrive GPS</h2><p>{language==='en'?'Navigation and trip recording are available in the AutoCare Android app.':'Navigația și înregistrarea traseelor sunt disponibile în aplicația AutoCare pentru Android.'}</p><a className="primary" href="/aplicatie-auto">{language==='en'?'Install AutoCare for Android':'Instalează AutoCare pentru Android'}</a><button type="button" onClick={()=>navigate('Kilometraj')}>{language==='en'?'Mileage and trip history':'Kilometraj și istoric trasee'}</button></section>)}
            {(androidApk||webSmartDriveQa)&&(smartDriveEnabled?(smartDriveOpened||tab==='Plan întreținere')&&<div hidden={tab!=='Plan întreținere'}><MileagePlanner onExit={()=>goBack()} data={data} preview={!!previewData} onUpdated={refresh} onError={setError} driveVisible={tab==='Plan întreținere'} initialDrive={initialDrive} trackerRequest={trackerRequest}/></div>:tab==='Plan întreținere'&&<SmartDriveMaintenance english={language==='en'} onBack={()=>goBack()}/>)}
            {tab === 'Notificări' && (
              <div className="sig-alert-layout">
                <aside className="sig-alert-index"><section className="ac-notification-toolbar" data-workspace-ui><span><BellRing size={24} strokeWidth={1.6}/><b>{data.notifications.filter(row=>!row.readAt).length}</b></span><h2>{data.notifications.some(row=>!row.readAt)?(language==='en'?'Your new notifications':'Notificările tale noi'):(language==='en'?'You are up to date':'Ești la zi')}</h2><p>{language==='en'?'Your vehicle deadlines and important alerts, in one place.':'Termenele mașinii și alertele importante, într-un singur loc.'}</p><button className="ac-m-primary" type="button" disabled={busy||!!previewData} onClick={()=>void act(registerPush,language==='en'?'Notifications activated on this device.':'Notificările au fost activate pe acest dispozitiv.') }><BellRing size={18}/>{language==='en'?'Activate notifications':'Activează notificările'}</button></section>
                <details className="ac-notification-setup"><summary>{language==='en'?'Notification delivery settings':'Setări de livrare a notificărilor'}</summary><PushSettings
                  configured={data.notificationSetup.pushConfigured}
                  emailConfigured={data.notificationSetup.emailConfigured}
                  preview={!!previewData}
                  onActivate={registerPush}
                  onTest={() =>
                    act(
                      () => api('push/test', 'POST'),
                      'Notificarea a fost acceptată de serviciul push. Verifică bannerele dispozitivului.',
                    ).then(() => {})
                  }
                />
                </details><AppUpdateSettings/></aside><div className="sig-alert-feed"><ReminderInbox
                  data={data}
                  open={(record) =>
                    setModal({ kind: record.kind as 'document' | 'service' | 'expense', record })
                  }
                />
                {data.premium && !previewData && smartAlertsEnabled() && accountId && <PremiumSmartAlerts key={accountId} accountId={accountId} en={language==='en'} money={moneyDisplay}/> }
                <section className="card autocare-notifications">
                  <div className="autocare-notifications-header">
                    <div><h3>{language === 'en' ? 'Your alerts' : 'Alertele tale'}</h3><p>{language === 'en' ? 'Review, mark as read or dismiss.' : 'Consultă, marchează ca citite sau elimină alertele.'}</p></div>
                    <button type="button" className="autocare-notifications-settings" onClick={()=>openSettingsPanel('alerts')}>
                      {language === 'en' ? 'Preferences' : 'Preferințe'}
                    </button>
                  </div>
                  <div className="ac-notification-controls">
                    <button type="button" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(value => !value)}>{language === 'en' ? 'Unread only' : 'Doar necitite'}</button>
                    <button type="button" disabled={busy || !data.notifications.some(item => !item.readAt)} onClick={() => void act(() => api('notifications/read', 'POST'))}>
                      {language === 'en' ? 'Mark all as read' : 'Marchează toate ca citite'}
                    </button>
                  </div>
                  {data.notifications.some(item => !unreadOnly || !item.readAt) ? (
                    <div className="autocare-notifications-list">
                      {data.notifications.filter(item => !unreadOnly || !item.readAt).map(item => (
                        <article key={item.id} className="ac-alert-row" data-unread={!item.readAt || undefined}>
                          <BellRing size={18} aria-hidden="true"/>
                          <div className="autocare-notification-content">
                            <strong data-user-content>{item.message}</strong><small>{item.localDate} · {item.channel}</small>
                          </div>
                          <div className="ac-notification-controls">
                            {!item.readAt && <button type="button" disabled={busy} onClick={() => void act(() => api('notifications/' + item.id + '/read', 'PATCH', { read: true }))}>
                              {language === 'en' ? 'Mark as read' : 'Marchează citită'}
                            </button>}
                            <button type="button" disabled={busy} onClick={() => void act(() => api('notifications/' + item.id, 'DELETE'))}>
                              {language === 'en' ? 'Dismiss' : 'Elimină'} <X size={16}/>
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : <Empty text={language === 'en' ? 'No alerts to show.' : 'Nu există alerte de afișat.'}/>}
                </section></div>
              </div>
            )}
            {tab === 'Centru de suport' && (
              <RacingSupport initialThread={initialThread} accountId={accountId} role={data.profile.role} preview={!!previewData} onHelp={()=>void navigate('Centru de ajutor')} onFeedback={()=>navigate('Feedback')} onBack={()=>goBack()} />
            )}
            {tab==='Abonament'&&<><PlayBillingPanel onUpdated={()=>refresh(true)}/><SubscriptionPage data={data} language={language} busy={busy} invoices={invoices} portal={()=>void act(async()=>{if(hasPlayBilling())throw new Error('Gestionează abonamentul din Google Play.');if(previewData)throw new Error('Disponibil în contul autentificat.');const out=await api('billing/portal','POST');window.location.assign(out.url);},'')} checkout={startCheckout}/></>}
            {tab==='Rapoarte'&&(data.premium?<PremiumDownloads android={androidApk} data={data} language={language} currency={currency} rate={currentRate} preview={!!previewData} navigate={navigate}/>:<section className="card studio-report-intro"><Download size={32}/><h2>{language==='en'?'Reports, ready when you need them.':'Rapoartele tale, gata când ai nevoie.'}</h2><p>{language==='en'?'PDF and CSV reports are included with Premium. Your personal data export remains free in account settings.':'Rapoartele PDF și CSV sunt incluse cu Premium. Exportul datelor personale rămâne gratuit în setările contului.'}</p><button className="primary" onClick={()=>navigate('Premium')}>{language==='en'?'Compare plans':'Compară planurile'}</button></section>)}
            {tab === 'Premium' && (
              <Membership
                onOpenTracker={()=>void openTripTracker()}
                smartDriveAvailable={(androidApk || webSmartDriveQa) && smartDriveEnabled}
                language={language}
                currency={currency}
                money={moneyDisplay}
                data={data}
                preview={!!previewData}
                invoices={invoices}
                navigate={navigate}
                onAskVehicle={openVehicleAssistant}
                onRecord={record=>setModal({kind:record.kind as 'document'|'service'|'expense',record})}
                busy={busy}
                checkout={startCheckout}
                portal={() =>
                  void act(async () => {
                    const out = await api('billing/portal', 'POST');
                    window.location.assign(out.url);
                  })
                }
              />
            )}
            {tab === 'Setări' && (
              <div className="ws-settings-layout ac-settings-premium">
              {androidApk&&<header className="rg-signature-settings-cover a21-settings-cover">
                <h2>{language==='en'?'Settings':'Setări'}</h2>
                <p>{language==='en'?'Manage your account and app preferences.':'Gestionează contul, preferințele și aplicația.'}</p>
                <button type="button" className="a21-settings-profile" onClick={()=>setSettingsPanel('account')}>
                  <span>{name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toLocaleUpperCase()}</span>
                  <span><strong data-user-content>{name}</strong><small>{data.premium?(language==='en'?'Premium active':'Premium activ'):(language==='en'?'Account profile':'Profilul contului')}</small></span><ChevronRight size={19}/>
                </button>
              </header>}
              {androidApk?<nav className="rg-signature-settings-index a21-settings-index" aria-label={language==='en'?'Settings categories':'Categorii setări'}>
                {([
                  ['Cont și aplicație','Account and app',[
                    ['account','Cont','Account','Date personale, email și parolă','Personal details, email and password',Shield],
                    ['alerts','Notificări','Notifications','Alerte, termene și abonament','Alerts, deadlines and subscription',BellRing],
                    ['device','Preferințe','Preferences','Limbă, monedă și afișare','Language, currency and display',SlidersHorizontal],
                  ]],
                  ['Ajutor și informații','Help and information',[
                    ['help','Ajutor și suport','Help and support','Întrebări frecvente și contact','Frequently asked questions and contact',MessageSquare],
                  ]],
                ] as const).map(([group,enGroup,items])=><section key={group}>
                  <h3>{language==='en'?enGroup:group}</h3>
                  <div>{items.map(([id,ro,en,description,enDescription,Icon])=><button type="button" key={id}
                    aria-expanded={settingsPanel===id} aria-controls="a21-settings-panel" onClick={()=>void openSettingsPanel(settingsPanel===id?'overview':id)}>
                    <span className="a21-tile-icon"><Icon size={20} aria-hidden="true"/></span>
                    <span><strong>{language==='en'?en:ro}</strong><small>{language==='en'?enDescription:description}</small></span><ChevronRight size={17} aria-hidden="true"/>
                  </button>)}</div>
                </section>)}
              </nav>:<nav className="ws-settings-nav sig-settings-nav" aria-label={language==='en'?'Settings categories':'Categorii setări'} data-workspace-ui>
                {([
                  ['account','Setări cont','Account Settings',Shield],['alerts','Notificări și email','Notifications & email',BellRing],
                  ['device','Aplicație și afișare','App & display',SlidersHorizontal],['help','Ajutor','Help',MessageSquare],
                ] as const).map(([id,ro,en,Icon])=><button type="button" key={id} aria-current={settingsPanel===id?'page':undefined} onClick={()=>void openSettingsPanel(id)}>
                  <Icon size={18} aria-hidden="true"/><span>{language==='en'?en:ro}</span><ChevronRight size={15} aria-hidden="true"/>
                </button>)}
              </nav>}
              <div className="grid2 settings-workspace" id={androidApk?'a21-settings-panel':undefined} hidden={androidApk&&settingsPanel==='overview'}>
                <section hidden={settingsPanel!=='device'} className="card ac-install-settings sig-device-settings">
                  <div><h3>{language==='en'?'Display preferences':'Preferințe de afișare'}</h3>
                    <WorkspacePreferences language={language} currency={preferredCurrency} onLanguage={changeLanguage} onCurrency={changeCurrency}/>
                  </div>
                  <div><h3>{language==='en'?'On this device':'Pe acest dispozitiv'}</h3><AppUpdateSettings/><MobileInstall/></div>
                </section>
                <section hidden={settingsPanel!=='alerts'} className="card">
                  <div className="settings-section-title">
                    <span className="list-icon">
                      <BellRing size={22} />
                    </span>
                    <div>
                      <p className="eyebrow">ALERTE ȘI TERMENE</p>
                      <h3>Când vrei să primești notificări?</h3>
                    </div>
                  </div>
                  <p className="small muted">
                    Alege doar ce ai nevoie. Opțiunile avansate sunt ascunse mai jos.
                  </p>
                  <CommunicationPreferences />
                  <form
                    className="stack sf-inline"
                    aria-busy={busy}
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      await act(() =>
                        api('profile', 'PUT', {
                          timezone: String(f.get('timezone')),
                          emailEnabled: f.has('emailEnabled'),
                          pushEnabled: f.has('pushEnabled'),
                          afterExpiry: f.has('afterExpiry'),
                          offsets: f.getAll('offset').map(Number),
                          hour: Number(f.get('hour')),
                        }),
                      );
                    }}
                  >
                    <details className="autocare-advanced-settings"><summary>Setări avansate pentru notificări</summary>
                    <label>
                      Fus orar
                      <ManualSuggestions key={data.profile.timezone} name="timezone" initial={data.profile.timezone} required
                        items={['Europe/Bucharest','Europe/Berlin','Europe/London','America/New_York']}/>
                    </label>
                    <label>
                      Ora locală preferată (Premium)
                      <input
                        type="number"
                        name="hour"
                        min={0}
                        max={23}
                        defaultValue={data.profile.hour}
                        readOnly={!data.premium}
                      />
                    </label>
                    <label className="check">
                      <input
                        type="checkbox"
                        name="emailEnabled"
                        defaultChecked={data.profile.emailEnabled}
                      />
                      Email
                    </label>
                    <label className="check">
                      <input
                        type="checkbox"
                        name="pushEnabled"
                        defaultChecked={data.profile.pushEnabled}
                      />
                      Web Push, dacă este configurat
                    </label>
                    <div className="offsets">
                      {[30, 15, 14, 7, 6, 5, 4, 3, 2, 1, 0].map((n) => (
                        <label className="check" key={n}>
                          <input
                            type="checkbox"
                            name="offset"
                            value={n}
                            defaultChecked={data.profile.offsets.includes(n)}
                            disabled={!data.premium && ![30, 15, 7, 3, 1, 0].includes(n)}
                          />
                          {n === 0 ? 'În ziua expirării' : n === 1 ? '1 zi' : n + ' zile'}
                        </label>
                      ))}
                    </div>
                    <label className="check">
                      <input
                        type="checkbox"
                        name="afterExpiry"
                        defaultChecked={data.profile.afterExpiry}
                        disabled={!data.premium}
                      />
                      Un memento după expirare (Premium)
                    </label>
                    </details>
                    <button className="primary" disabled={busy}>
                      Salvează preferințele
                    </button>
                  </form>
                  <details className="autocare-advanced-settings"><summary>Activare și administrare notificări push</summary>
                  <div className="actions">
                    <button onClick={push}>Activează push în browser</button>
                    <button
                      onClick={() =>
                        act(async () => {
                          await api('push', 'DELETE');
                          await api('profile', 'PUT', { ...profileValues(), pushEnabled: false });
                          const reg = await navigator.serviceWorker?.getRegistration();
                          const sub = await reg?.pushManager.getSubscription();
                          await sub?.unsubscribe();
                        })
                      }
                    >
                      Dezactivează push
                    </button>
                  </div>
                  <p className="micro">
                    Necesită HTTPS și browser compatibil. Nu se promite aceeași funcționare pe toate
                    dispozitivele.
                  </p></details>
                </section>
                <section hidden={settingsPanel!=='account'}><AccountSettings preview={!!previewData} onUpdated={async updated=>{if(updated)setName(updated);await refresh(true);}} onDelete={()=>setDeleteOpen(true)}/></section>
                <section hidden={settingsPanel!=='help'} className="card support-area">
                  <div className="settings-section-title">
                    <span className="list-icon">
                      <MessageSquare size={22} />
                    </span>
                    <div>
                      <p className="eyebrow">ASISTENȚĂ AUTOCARE</p>
                      <h3>Suntem aici să te ajutăm.</h3>
                    </div>
                  </div>
                  <p className="small muted">
                    Toate mesajele și răspunsurile echipei, în aceeași conversație privată.
                  </p>
                  <button type="button" onClick={() => navigate('Centru de ajutor')}>{language==='en'?'Help Center':'Centrul de ajutor'}</button>
                  <button className="primary" onClick={() => navigate('Centru de suport')}>
                    Deschide centrul de suport <ArrowUpRight size={15} />
                  </button>
                </section>
              </div></div>
            )}
            {tab === 'Administrare' &&
              (admin ? (
                <Admin
                  admin={admin}
                  busy={busy}
                  save={async (path: string, method: string, payload?: unknown) => {
                    await act(() => api(path, method, payload));
                    setAdmin(await api('admin'));
                  }}
                />
              ) : (
                <p className="muted">Se verifică accesul…</p>
              ))}
          </>
        )}
        {deleteRecordTarget && <Dialog title={language==='en'?'Delete permanently':'Șterge definitiv'} onClose={()=>{if(!busy)setDeleteRecordTarget(null);}}>
          <p data-user-content><strong>{deleteRecordTarget.title||deleteRecordTarget.category}</strong></p>
          <p>{language==='en'?'This permanently removes the entry, its attachments, change history and reminders. This cannot be undone.':'Înregistrarea, atașamentele, istoricul modificărilor și alertele vor fi șterse definitiv. Acțiunea nu poate fi anulată.'}</p>
          {error&&<p role="alert">{error}</p>}
          <div className="ac-garage-confirm-actions"><button type="button" disabled={busy} onClick={()=>setDeleteRecordTarget(null)}>{language==='en'?'Cancel':'Anulează'}</button><button type="button" className="danger" disabled={busy||!!previewData} onClick={async()=>{const deleted=await act(()=>api('records/'+deleteRecordTarget.id+'/permanent','DELETE',{confirmation:'DELETE',revision:deleteRecordTarget.revision}));if(deleted)setDeleteRecordTarget(null);}}>{busy?(language==='en'?'Deleting…':'Se șterge…'):(language==='en'?'Delete permanently':'Șterge definitiv')}</button></div>
        </Dialog>}
        {archiveVehicleTarget && (
          <Dialog title={language === 'en' ? 'Archive vehicle' : 'Arhivează vehiculul'} onClose={() => { if (!busy) setArchiveVehicleTarget(null); }}>
            <p data-user-content><strong>{archiveVehicleTarget.brand} {archiveVehicleTarget.model}</strong> · {archiveVehicleTarget.plate}</p>
            <p>{language === 'en' ? 'Its records stay in your account and its reminders stop.' : 'Datele și istoricul rămân în cont, iar alertele asociate se opresc.'}</p>
            {error && <p role="alert">{error}</p>}
            <div className="ac-garage-confirm-actions">
              <button type="button" disabled={busy} onClick={() => setArchiveVehicleTarget(null)}>{language === 'en' ? 'Cancel' : 'Renunță'}</button>
              <button type="button" disabled={busy} className="danger" onClick={async () => {
                const archived = await act(() => api('vehicles/' + archiveVehicleTarget.id, 'DELETE'));
                if (archived || previewData) setArchiveVehicleTarget(null);
              }}>{busy?(language==='en'?'Archiving…':'Se arhivează…'):(language === 'en' ? 'Confirm archive' : 'Confirmă arhivarea')}</button>
            </div>
          </Dialog>
        )}
        {checkoutUrl && (
          <Dialog title={language === 'en' ? 'Secure payment' : 'Plată securizată'} onClose={() => setCheckoutUrl(null)}>
            <a
              className="button primary stripe-checkout-cta"
              href={checkoutUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className="stripe-checkout-mark" aria-hidden="true">stripe</span>
              {language === 'en' ? 'Continue to Stripe' : 'Continuă către Stripe'}
            </a>
          </Dialog>
        )}
        {deleteOpen && (
          <Dialog className="ac-delete-account-dialog" title={language==='en'?'Delete your account':'Ștergerea contului'} onClose={() => setDeleteOpen(false)}>
            <p>
              {language==='en'?'Account and associated data deletion is permanent. Confirm deletion by email. An active Stripe subscription will be canceled first. Google Play subscriptions must be managed separately in Google Play and are not automatically canceled. In-app data is removed; payment providers retain legally required records under their own policies.':'Ștergerea contului și a datelor asociate este definitivă. Confirmarea finală se face prin email. Un abonament Stripe activ va fi anulat înainte de ștergere. Abonamentele Google Play se gestionează separat în Google Play și nu sunt anulate automat prin ștergerea contului. Datele din aplicație sunt eliminate; documentele păstrate legal de furnizorii de plăți urmează politicile acestora.'}
            </p>
            <form
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                await act(async () => {
                  await disconnectNativePush(accountId);
                  if(hasNativeTracking()&&data?.profile.userId)await nativeAutomation.signOut(data.profile.userId);
                  await api('account', 'DELETE', {
                    password: String(f.get('password')),
                    confirm: language === 'en' && String(f.get('confirm')) === 'DELETE' ? 'ȘTERGE' : String(f.get('confirm')),
                  });
                  setDeleteOpen(false);
                },language==='en'?'Check your email for the final deletion confirmation.':'Verifică emailul pentru confirmarea finală a ștergerii.');
              }}
            >
              <label>
                {language === 'en' ? 'Type DELETE' : 'Scrie ȘTERGE'}
                <input name="confirm" required pattern={language === 'en' ? 'DELETE' : 'ȘTERGE'} autoComplete="off" />
              </label>
              <label>
                {language==='en'?'Password (for password accounts)':'Parola (pentru conturile cu parolă)'}
                <input name="password" type="password" autoComplete="current-password" />
              </label>
              <button className="danger" disabled={busy}>
                Șterge definitiv
              </button>
            </form>
          </Dialog>
        )}
        {history && (
          <Dialog title="Istoricul modificărilor" onClose={() => setHistory(null)}>
            {history.length ? (
              history.map((h) => (
                <section className="card" key={h.id}>
                  <p className="eyebrow">{new Date(h.createdAt).toLocaleString(locale)}</p>
                  <dl>
                    {Object.entries(h.snapshot)
                      .filter(([k]) => !['id', 'userId', 'vehicleId'].includes(k))
                      .map(([k, v]) => (
                        <div key={k}>
                          <dt className="muted small">{k}</dt>
                          <dd>{String(v ?? '—')}</dd>
                        </div>
                      ))}
                  </dl>
                </section>
              ))
            ) : (
              <p className="muted">Nu există versiuni anterioare.</p>
            )}
          </Dialog>
        )}
        {modal && data && (
          <SignatureDialog
            title={modal.kind === 'vehicle'
              ? modal.vehicle ? (language === 'en' ? 'Edit vehicle' : 'Editează vehiculul') : (language === 'en' ? 'Add vehicle' : 'Adaugă vehicul')
              : modal.completionOf ? (language === 'en' ? 'Record completed service' : 'Înregistrează lucrarea efectuată')
              : modal.kind === 'service' ? modal.record
                ? (language === 'en' ? 'Edit service' : 'Editează intervenția')
                : modal.planned ? (language === 'en' ? 'Schedule service' : 'Planifică o intervenție') : (language === 'en' ? 'Add service' : 'Adaugă intervenție')
              : modal.kind === 'document' ? modal.record
                ? (language === 'en' ? 'Edit document' : 'Editează documentul') : (language === 'en' ? 'Add document' : 'Adaugă document')
              : modal.record ? (language === 'en' ? 'Edit expense' : 'Editează cheltuiala') : (language === 'en' ? 'Add expense' : 'Adaugă cheltuială')}
            icon={modal.kind === 'vehicle' ? CarFront : modal.kind === 'service' ? Wrench : modal.kind === 'document' ? Files : Wallet}
            compact={modal.kind === 'expense'}
            wide={modal.kind !== 'expense'}
            busy={busy || recordSaving}
            onClose={closeRecord}
          >
            {modal.kind === 'vehicle' ? (
              <VehicleForm key={modal.vehicle?.id ?? 'new-vehicle'} vehicle={modal.vehicle} vehicles={data.vehicles}
                error={error} busy={busy} onDirty={() => setRecordDirty(true)} onCancel={closeRecord} onSave={saveForm} />
            ) : (
              <RecordEditor
                key={modal.completionOf ? 'completion:' + modal.completionOf : modal.record?.id || modal.kind}
                kind={modal.kind}
                initialCategory={tab === 'RCA & Rovinietă' ? renewalCategory : undefined}
                record={modal.record}
                initialDate={modal.initialDate}
                planned={modal.planned || (!modal.completionOf && !!modal.record && isPlannedService(modal.record, nowDate))}
                data={data}
                vehicleId={filter || undefined}
                onDirty={setRecordDirty}
                onCancel={closeRecord}
                uploading={recordUploading}
                exchangeRate={currentRate} displayCurrency={currency.toUpperCase()==='EUR'?'EUR':'RON'}
                completeAction={modal.kind === 'service' && modal.record && !modal.completionOf &&
                  !modal.record.cancelled && data.premium && isPlannedService(modal.record, nowDate) &&
                  calendarRecordDate(modal.record, nowDate) && (
                    <button type="button" disabled={recordSaving} onClick={async () => {
                      const record = modal.record!;
                      if (recordDirty && !await requestConfirmation(translateApplicationCopy('Ai modificări nesalvate. Vrei să le abandonezi?', language))) return;
                      setRecordDirty(false);
                      setModal({ kind: 'service', completionOf: record.id, record: completedServiceSeed(record,
                        data.vehicles.find(vehicle => vehicle.id === record.vehicleId)?.odometer ?? record.odometer ?? 0, nowDate) });
                    }} data-workspace-ui>{language === 'en' ? 'Mark as completed' : 'Marchează ca efectuată'}</button>
                  )}
                onSave={async (payload, file) => {
                  if (recordSaving) return false;
                  setRecordSaving(true);
                  setError('');
                  setNotice('');
                  try {
                    const en = language === 'en';
                    if (previewData) throw new Error(en ? 'Sign in to save a record.' : 'Autentifică-te pentru a salva înregistrarea.');
                    const serialized = JSON.stringify(payload);
                    let pending = partialSave.current?.modal === modal ? partialSave.current : null;
                    if (!pending || serialized !== pending.payload) {
                      const existingId = pending?.id ?? (modal.completionOf ? undefined : modal.record?.id);
                      const path = existingId ? 'records/' + existingId
                        : modal.completionOf ? 'records/' + modal.completionOf + '/complete' : 'records';
                      const saved = await api(path, existingId ? 'PATCH' : 'POST', payload);
                      pending = { modal, id: saved.id, payload: serialized, file: pending?.file ?? null,
                        attachmentId: pending?.attachmentId ?? crypto.randomUUID() };
                      partialSave.current = pending;
                    }
                    if (file) {
                      if (pending.file !== file) {
                        pending.file = file;
                        pending.attachmentId = crypto.randomUUID();
                      }
                      setRecordUploading(true);
                      const form = new FormData();
                      form.set('file', file);
                      form.set('recordId', pending.id);
                      form.set('uploadId', pending.attachmentId);
                      try {
                        const response = await fetch('/api/v1/files', { method: 'POST', body: form, headers: accountId ? { 'X-AutoCare-Account':accountId } : undefined });
                        if (!response.ok) {
                          const result = await response.json().catch(() => ({}));
                          throw new Error(typeof result.error === 'string' ? result.error : '');
                        }
                      } catch (cause) {
                        await refresh(true);
                        const message = en
                          ? 'The record was saved. Retry the attachment, replace it or remove it before closing.'
                          : 'Înregistrarea a fost salvată. Reîncearcă încărcarea, înlocuiește fișierul sau elimină-l înainte de a închide.';
                        const detail = cause instanceof Error ? cause.message : '';
                        throw new Error(detail ? message + ' ' + detail : message, {cause});
                      } finally {
                        setRecordUploading(false);
                      }
                    }
                    partialSave.current = null;
                    await refresh();
                    setRecordDirty(false);
                    setNotice(en ? 'Record saved.' : 'Înregistrarea a fost salvată.');
                    setModal(null);
                    return true;
                  } finally {
                    setRecordSaving(false);
                  }
                }}
              />
            )}
          </SignatureDialog>
        )}
      </main>
    </div></ApplicationLanguageProvider>
  );
}
export function Calendar({
  month,
  today,
  rows,
  open,
}: {
  month: string;
  today: string;
  rows: RecordItem[];
  open: (record: RecordItem) => void;
}) {
  const language=useApplicationLanguage();
  if (!/^\d{4}-\d{2}$/.test(month)) return null;
  const [y, m] = month.split('-').map(Number),
    start = (new Date(y, m - 1, 1).getDay() + 6) % 7,
    days = new Date(y, m, 0).getDate();
  return (
    <div className="calendar">
      {(language==='en'?['Mon','Tue','Wed','Thu','Fri','Sat','Sun']:['Lu', 'Ma', 'Mi', 'Jo', 'Vi', 'Sâ', 'Du']).map((d) => (
        <div className="muted small" key={d}>
          {d}
        </div>
      ))}
      {Array.from({ length: start }, (_, i) => (
        <div key={'empty' + i} />
      ))}
      {Array.from({ length: days }, (_, i) => {
        const date = month + '-' + String(i + 1).padStart(2, '0');
        return (
          <div
            className={
              'calendar-day ' + (date === today ? 'today' : '')
            }
            key={date}
          >
            <strong>{i + 1}</strong>
            {rows
              .filter((r) => calendarRecordDate(r, today) === date)
              .map((r) => (
                <button className="calendar-event" key={r.id} onClick={() => open(r)}>
                  {r.title}
                </button>
              ))}
          </div>
        );
      })}
    </div>
  );
}
function Admin({
  admin,
  busy: _busy,
  save: _save,
}: {
  admin: any;
  busy: boolean;
  save: (path: string, method: string, payload?: unknown) => Promise<void>;
}) {
  return (
    <div className="stack">
      <div className="stats">
        {[
          ['Utilizatori', admin.totals.users],
          ['Utilizatori activi', admin.active.active],
          ['Alerte eșuate', admin.failed.length],
          ['Joburi recente', admin.jobs.length],
        ].map(([label, value]) => (
          <div className="card stat" key={label}>
            <span className="muted small">{label}</span>
            <div className="value">{value}</div>
          </div>
        ))}
      </div>
      <section className="card">
        <h3>Venituri din facturi de test</h3>
        {admin.revenues.length ? (
          admin.revenues.map((r: { currency: string; total: number }) => (
            <p key={r.currency}>
              {(r.total / 100).toFixed(2)} {r.currency.toUpperCase()}
            </p>
          ))
        ) : (
          <p className="muted">Nu există încasări înregistrate.</p>
        )}
        <p className="micro">
          Utilizator activ: sesiune neexpirată actualizată în ultimele 30 zile. Listele de mai jos
          sunt limitate la 200 înregistrări.
        </p>
      </section>

      {[
        ['Utilizatori', admin.users],
        ['Abonamente', admin.subscriptions],
        ['Joburi', admin.jobs],
        ['Alerte eșuate', admin.failed],
        ['Audit administrativ', admin.audit],
      ].map(([label, items]) => (
        <section className="card table-scroll" key={label}>
          <h3>{label}</h3>
          {items.length ? (
            <table>
              <thead>
                <tr>
                  {Object.keys(items[0]).map((k) => (
                    <th key={k}>{k}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {items.map((r: any, i: number) => (
                  <tr key={i}>
                    {Object.values(r).map((v: any, j: number) => (
                      <td key={j}>{String(v ?? '—')}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted">Nu există înregistrări.</p>
          )}
        </section>
      ))}
      <SupportChat role="admin" />
    </div>
  );
}
