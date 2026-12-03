'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { ArrowDownToLine, Check, History, RefreshCw, X } from 'lucide-react';
import { nativeTracking, nativeAutomation, nativeMethodMissing } from '@/lib/native-tracking';
import { listenForNativeRelease } from '@/lib/native-push-client';
import { isAndroidUpdate, openUpdateCenter, releaseProgress, snoozeDuration, type AndroidUpdateRelease, type ReleaseNotes, type UpdatePhase } from '@/lib/update-center';
import { useApplicationLanguage } from './application-locale';
import './update-center.css';

const webBuild = process.env.NEXT_PUBLIC_AUTOCARE_BUILD;
const playUpdate = registerPlugin<{check():Promise<{available:boolean;versionCode:number}>;start():Promise<void>}>('AutoCarePlayUpdate');
const officialOrigin = 'https://www.autocareapp.ro';
const phases: Record<UpdatePhase, [string,string]> = {
  idle:['Verifică dacă există o versiune nouă.','Check whether a new version is available.'],
  checking:['Se verifică actualizările…','Checking for updates…'],
  current:['Interfața AutoCare este la zi.','The AutoCare interface is up to date.'],
  available:['Actualizarea este disponibilă.','The update is available.'],
  offline:['Conectează-te la internet și reîncearcă.','Connect to the internet and try again.'],
  blocked:['Încheie activitatea și salvează modificările înainte să actualizezi.','Finish the current activity and save your changes before updating.'],
  preparing:['Se pregătește actualizarea…','Preparing the update…'],
  downloading:['Se descarcă actualizarea…','Downloading the update…'],
  verifying:['Se verifică pachetul…','Verifying the package…'],
  installer:['Confirmă instalarea în Android.','Confirm installation in Android.'],
  permission:['Permite instalarea din AutoCare în setările Android și reîncearcă.','Allow installs from AutoCare in Android settings and try again.'],
  finished:['Bun venit în noua versiune AutoCare.','Welcome to the new version of AutoCare.'],
  unsupported:['Această instalare se actualizează de pe site-ul oficial AutoCare.','Update this installation from the official AutoCare website.'],
  store:['Actualizările acestei instalări sunt gestionate de Google Play.','Updates for this installation are managed by Google Play.'],
  storage:['Eliberează spațiu pe dispozitiv și reîncearcă.','Free up space on the device and try again.'],
  incompatible:['Pachetul nu este compatibil cu această instalare.','The package is incompatible with this installation.'],
  error:['Actualizarea nu a reușit. Poți continua să folosești versiunea instalată și să reîncerci.','The update failed. You can continue using the installed version and try again.'],
};

function localValue(key:string, value?:string) {
  try {
    if (value !== undefined) localStorage.setItem(key,value);
    return localStorage.getItem(key);
  } catch { return null; }
}

function workspaceBusy(explicit:boolean) {
  const {autocareGpsActive,autocareNavigationActive,autocareUpdateTransfer} = document.documentElement.dataset;
  if (autocareGpsActive === 'true' || autocareNavigationActive === 'true' || autocareUpdateTransfer === 'true') return true;
  if (document.querySelector(':is([role="dialog"],[role="alertdialog"]):not([hidden]):not(.uc-dialog), dialog[open]:not(.uc-dialog)')) return true;
  if (document.activeElement?.matches('input,textarea,select,[contenteditable="true"]')) return true;
  const workspace = document.querySelector<HTMLElement>('[data-workspace-section]');
  if (!workspace || workspace.dataset.updateBusy === 'true' || workspace.dataset.updatePreview === 'true') return true;
  const section = workspace.dataset.workspaceSection;
  return explicit ? ['Plan întreținere','SmartDrive GPS','Centru de suport','AutoCare AI','Premium','Abonament'].includes(section ?? '')
    : section !== 'Dashboard';
}

async function nativeSafe() {
  const {autocareNativeOwner: owner, autocareNativeUpdateSafe: safe} = document.documentElement.dataset;
  if (!owner || safe !== 'true') return false;
  const [trip, queue] = await Promise.all([nativeTracking.snapshot(owner), nativeAutomation.pending(owner)]);
  return !trip?.active && queue.length === 0;
}

type Candidate = {kind:'android'; release:AndroidUpdateRelease}
  | {kind:'play'; release:ReleaseNotes & {versionCode:number;snoozeHours?:number;critical?:boolean}}
  | {kind:'web'; release:ReleaseNotes & {build:string;snoozeHours?:number;critical?:boolean}};
type Published = {id:string; details:import('@/lib/update-center').ReleaseDraft; approvedAt:string};
const candidateKey = (candidate:Candidate) => candidate.kind === 'web' ? 'web:'+candidate.release.build : candidate.kind === 'play' ? 'play:'+candidate.release.versionCode : 'android:'+candidate.release.version;
type Installed = {version:string; versionCode:number; directUpdate?:boolean; sdkInt?:number};

function notesDate(date:string|undefined, en:boolean) {
  if (!date || !Number.isFinite(Date.parse(date))) return '';
  return new Intl.DateTimeFormat(en?'en-GB':'ro-RO',{dateStyle:'long',timeZone:'Europe/Bucharest'}).format(new Date(date));
}

export default function AutoUpdate() {
  const [en,setEn] = useState(false);
  const [open,setOpen] = useState(false);
  const [phase,setPhase] = useState<UpdatePhase>('idle');
  const [candidate,setCandidate] = useState<Candidate|null>(null);
  const [latest,setLatest] = useState<Candidate|null>(null);
  const [installed,setInstalled] = useState<Installed|null>(null);
  const [history,setHistory] = useState<ReleaseNotes[]>([]);
  const [play,setPlay] = useState(false);
  const [progress,setProgress] = useState<number>();
  const dialog = useRef<HTMLDialogElement>(null);
  const interaction = useRef(Date.now());
  const checking = useRef(false);
  const installing = useRef(false);
  const prompted = useRef('');
  const pendingRequest = useRef(false);
  const displayedRelease = candidate?.release ?? latest?.release;
  const releaseKey = candidate ? candidateKey(candidate) : '';
  const isPending = ['preparing','downloading','verifying'].includes(phase);
  const t = (ro:string, english:string) => en ? english : ro;

  const check = useCallback(async (manual = false) => {
    if (checking.current || installing.current || document.hidden) return;
    if (!navigator.onLine) { if (manual) setPhase('offline'); return; }
    checking.current = true;
    if (manual) setPhase('checking');
    try {
      const android = Capacitor.getPlatform() === 'android';
      let local:Installed|null = null;
      let status:UpdatePhase = 'current';
      let apk:Candidate|null = null;
      let found:Candidate|null = null;
      if (android) {
        try {
          local = await nativeTracking.appVersion();
          setInstalled(local);
          setPlay(local.directUpdate === false);
          if (local.directUpdate === false) status = 'store';
          if (local.directUpdate === undefined) status = 'unsupported';
        } catch (error) {
          if (!nativeMethodMissing(error)) throw error;
          status = 'unsupported';
        }
      }
      const paths = await Promise.allSettled([
        fetch('/api/app-version',{cache:'no-store',signal:AbortSignal.timeout(10000)}),
        fetch('/api/android-update',{cache:'no-store',signal:AbortSignal.timeout(10000)}),
        fetch('/api/update-center',{cache:'no-store',signal:AbortSignal.timeout(10000)}),
        local?.directUpdate===false && Capacitor.isPluginAvailable('AutoCarePlayUpdate') ? playUpdate.check() : Promise.resolve(null),
      ]);
      const published:Published[] = paths[2].status==='fulfilled' && paths[2].value.ok ? await paths[2].value.json() : [];
      let notes:ReleaseNotes[] = published.filter(row=>row.details.platform==='web').map(row=>({...row.details,publishedAt:row.approvedAt}));
      if (paths[1].status === 'fulfilled' && paths[1].value.ok) {
        const release = await paths[1].value.json();
        if (release.available && isAndroidUpdate(release)) {
          const approval = published.find(row=>row.id==='direct:'+release.versionCode && row.details.version===release.version);
          const androidRelease = approval ? {...release,title:approval.details.title,changes:approval.details.changes,snoozeHours:approval.details.snoozeHours,critical:approval.details.critical} : release;
          if (local?.directUpdate) notes = [androidRelease,...(release.previous ?? [])];
          apk = {kind:'android',release:androidRelease};
          if (local?.directUpdate && /^\d+\.\d+\.\d+$/.test(local.version) && release.versionCode > local.versionCode) {
            if (release.minSdk && local.sdkInt && release.minSdk > local.sdkInt) status = 'incompatible';
            else found = apk;
          }
        }
      } else if (android && local?.directUpdate) status = 'error';
      const storeVersion=paths[3].status==='fulfilled'?paths[3].value:null;
      if (storeVersion?.available && local && storeVersion.versionCode > local.versionCode) {
        const approval = published.find(row=>row.id==='play:'+storeVersion.versionCode);
        found={kind:'play',release:approval
          ? {...approval.details,versionCode:storeVersion.versionCode,publishedAt:approval.approvedAt}
          : {version:String(storeVersion.versionCode),versionCode:storeVersion.versionCode}};
      }
      setHistory(notes);
      let web:Candidate|null = null;
      if (paths[0].status === 'fulfilled' && paths[0].value.ok) {
        const data = await paths[0].value.json();
        if (typeof data.version === 'string' && data.version !== 'development') {
          const approval = published.find(row=>row.id==='web:'+data.version);
          web = {kind:'web',release:approval
            ? {...approval.details,build:data.version,publishedAt:approval.approvedAt}
            : {version:data.version,build:data.version,publishedAt:data.publishedAt,changes:data.changes}};
          if (!found && webBuild && webBuild !== 'development' && webBuild !== data.version) found = web;
        }
      } else if (!android) status = 'error';

      setLatest(local?.directUpdate ? apk ?? web : web);
      setCandidate(found);
      const waiting = localValue('autocare:update:awaiting');
      if (waiting && (waiting === 'android:'+local?.version || waiting === 'play:'+local?.versionCode || waiting === 'web:'+webBuild)) {
        localValue('autocare:update:awaiting','');
        setPhase('finished');
        pendingRequest.current = true;
      } else setPhase(current => !manual && ['installer','finished','permission','blocked','storage','incompatible','error'].includes(current) ? current : found?'available':status);
    } catch { if (manual) setPhase('error'); }
    finally { checking.current = false; }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const setLanguage = () => setEn(root.lang.startsWith('en'));
    const observer = new MutationObserver(setLanguage);
    observer.observe(root,{attributes:true,attributeFilter:['lang']});
    setLanguage();
    const inAccount = () => location.pathname === '/cont';
    const resume = () => { if (inAccount()) void check(); };
    const manual = () => {
      pendingRequest.current = true;
      if (!workspaceBusy(true)) { pendingRequest.current = false; setOpen(true); }
      void check(true);
    };
    const trigger = () => { interaction.current = Date.now(); };
    const urlRequest = () => {
      const url = new URL(location.href);
      if (inAccount() && url.searchParams.get('update') === '1') {
        pendingRequest.current = true;
        url.searchParams.delete('update');
        window.history.replaceState(window.history.state,'',url);
      }
    };
    const releaseListener = listenForNativeRelease(() => { pendingRequest.current = true; resume(); }, resume);
    const progressListener = Capacitor.getPlatform() === 'android'
      ? nativeTracking.onUpdateProgress(event => {
        if (!installing.current) return;
        setPhase(event.phase);
        setProgress(event.phase === 'downloading' ? releaseProgress(event.bytes ?? 0,event.total ?? 0) : undefined);
      }).catch(() => undefined) : Promise.resolve(undefined);
    urlRequest();
    resume();
    const timer = window.setInterval(resume,120000);
    const worker = () => {
      if ('serviceWorker' in navigator && !Capacitor.isNativePlatform()) {
        void navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(reg => reg.update()).catch(() => {});
      }
    };
    worker();
    document.addEventListener('input',trigger,true);
    document.addEventListener('change',trigger,true);
    document.addEventListener('pointerdown',trigger,true);
    document.addEventListener('keydown',trigger,true);
    document.addEventListener('visibilitychange',resume);
    window.addEventListener('online',resume);
    window.addEventListener('focus',resume);
    window.addEventListener('pageshow',urlRequest);
    window.addEventListener('autocare-open-update',manual);
    return () => {
      observer.disconnect();
      clearInterval(timer);
      document.removeEventListener('input',trigger,true);
      document.removeEventListener('change',trigger,true);
      document.removeEventListener('pointerdown',trigger,true);
      document.removeEventListener('keydown',trigger,true);
      document.removeEventListener('visibilitychange',resume);
      window.removeEventListener('online',resume);
      window.removeEventListener('focus',resume);
      window.removeEventListener('pageshow',urlRequest);
      window.removeEventListener('autocare-open-update',manual);
      void releaseListener.then(handles => Promise.all(handles.map(handle=>handle.remove()))).catch(()=>{});
      void progressListener.then(handle=>handle?.remove()).catch(()=>{});
    };
  },[check]);

  useEffect(() => {
    const root = document.documentElement;
    if (releaseKey) root.dataset.autocareUpdate = 'available';
    else delete root.dataset.autocareUpdate;
    const timer = setInterval(() => {
      if (open || installing.current || document.hidden || !navigator.onLine || location.pathname !== '/cont' || workspaceBusy(false)) return;
      if (pendingRequest.current) {
        pendingRequest.current = false;
        setOpen(true);
      } else if (releaseKey && prompted.current !== releaseKey && Date.now() >= Number(localValue('autocare:update:snooze:'+releaseKey)) && Date.now() - interaction.current > 15000) {
        prompted.current = releaseKey;
        setOpen(true);
      }
    },1500);
    return () => clearInterval(timer);
  },[open, releaseKey]);

  useEffect(() => {
    const element = dialog.current;
    if (open && element && !element.open) element.showModal();
    else if (!open && element?.open) element.close();
  },[open]);

  function later() {
    if (releaseKey) localValue('autocare:update:snooze:'+releaseKey,
      String(Date.now()+snoozeDuration(candidate?.release.critical?Math.min(candidate.release.snoozeHours??4,4):candidate?.release.snoozeHours)));
    setOpen(false);
  }

  async function apply() {
    if (!candidate || installing.current) return;
    if (!navigator.onLine) { setPhase('offline'); return; }
    if (workspaceBusy(true)) { setPhase('blocked'); return; }
    installing.current = true;
    setProgress(undefined);
    setPhase('preparing');
    try {
      if (Capacitor.isNativePlatform() && !(await nativeSafe())) { setPhase('blocked'); return; }
      if (workspaceBusy(true)) { setPhase('blocked'); return; }
      if (candidate.kind === 'android') {
        await nativeTracking.installAndroidUpdate({...candidate.release,url:officialOrigin+candidate.release.url});
        localValue('autocare:update:awaiting',releaseKey);
        setPhase('installer');
      } else if (candidate.kind === 'play') {
        localValue('autocare:update:awaiting',releaseKey);
        await playUpdate.start();
        setPhase('installer');
      } else {
        const registration = !Capacitor.isNativePlatform() && 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
        await registration?.update().catch(()=>{});
        if (workspaceBusy(true)) { setPhase('blocked'); return; }
        localValue('autocare:update:awaiting',releaseKey);
        window.location.reload();
      }
    } catch (error) {
      const code = (error as {code?:string})?.code;
      setPhase(code==='UPDATE_PERMISSION'?'permission':code==='UPDATE_TRIP_ACTIVE'?'blocked':
        code==='UPDATE_STORAGE'?'storage':code==='UPDATE_INCOMPATIBLE'?'incompatible':['PLAY_UNAVAILABLE','UPDATE_STORE'].includes(code??'')?'store':'error');
    } finally { installing.current = false; }
  }

  const release = displayedRelease;
  const label = (version:string|undefined) => version && version !== 'development' ? version.slice(0,12) : '—';
  return <dialog ref={dialog} className="uc-dialog" aria-labelledby="uc-heading" onCancel={event=>{event.preventDefault();later();}}>
    <div className="uc-hero">
      <span className="uc-brand"><img src="/brand/autocare-pearl-mark.svg" width="32" height="32" alt="" />AutoCare</span>
      <button className="uc-close" type="button" aria-label={t('Închide','Close')} onClick={later}><X size={20}/></button>
      <span className="uc-emblem" aria-hidden="true">{phase==='finished'?<Check size={30}/>:<ArrowDownToLine size={30}/>}</span>
      <h2 id="uc-heading">{phase==='finished'?t('Bun venit','Welcome'):t('Centrul de actualizare','Update Center')}</h2>
      <p role="status">{phases[phase][en?1:0]}</p>
    </div>
    <div className="uc-content">
      <dl className="uc-versions" data-candidate={!!candidate || undefined}>
        <div><dt>{t('Versiune instalată','Installed version')}</dt><dd>{label((candidate?.kind ?? latest?.kind)!=='web' || play && !candidate ? installed?.version ?? webBuild : webBuild)}</dd></div>
        <div><dt>{t('Ultima versiune disponibilă','Latest available version')}</dt><dd>{label(release?.version)}</dd></div>
      </dl>
      {release && <section>{release.critical && <strong>{t('Actualizare critică','Critical update')}</strong>}<h3>{release.title?.[en?'en':'ro'] ?? t('Noutățile versiunii','What’s new')}</h3>
        {release.publishedAt && <p className="uc-date">{notesDate(release.publishedAt,en)}</p>}
        {release.changes?.[en?'en':'ro']?.length ? <ul>{release.changes[en?'en':'ro'].map((note,i)=><li key={i}>{note}</li>)}</ul>
          : <p>{t('Această versiune nu are note de publicare disponibile.','Release notes are unavailable for this version.')}</p>}</section>}
      {isPending && <div className="uc-progress"><progress max={100} value={progress} aria-label={t('Progresul descărcării','Download progress')}/>{progress !== undefined && <span>{progress}%</span>}</div>}
      {history.length>0 && <details className="uc-history"><summary><History size={17}/>{t('Istoricul actualizărilor','Release history')}</summary>
        {history.map(note=><details key={note.version}><summary>{note.version} {notesDate(note.publishedAt,en)}</summary><ul>{note.changes?.[en?'en':'ro']?.map((row,i)=><li key={i}>{row}</li>)}</ul></details>)}</details>}
      <button className="uc-check" type="button" disabled={isPending||phase==='checking'} onClick={()=>void check(true)}><RefreshCw size={17}/>{t('Verifică actualizările','Check for updates')}</button>
    </div>
    <footer className="uc-actions">
      <button type="button" onClick={later}>{t('Mai târziu','Later')}</button>
      {candidate && <button className="uc-primary" type="button" disabled={isPending||phase==='checking'} onClick={()=>void apply()}>{['error','storage','permission'].includes(phase)?t('Reîncearcă','Retry'):t('Actualizează acum','Update now')}</button>}
      {play && <a className="uc-primary" href="https://play.google.com/store/apps/details?id=ro.autocare.garage">Google Play</a>}
      {!candidate && phase==='unsupported' && <a className="uc-primary" href={en?'/en/download':'/descarca'}>{t('Descărcări AutoCare','AutoCare downloads')}</a>}
    </footer>
  </dialog>;
}

export function AppUpdateSettings() {
  const en = useApplicationLanguage() === 'en';
  return <button type="button" className="uc-entry" onClick={openUpdateCenter}><ArrowDownToLine size={18}/>{en?'Update Center':'Centrul de actualizare'}</button>;
}
