'use client';

import { premiumWebRelease, scanEnabled, scanConfirmationEnabled, localScanEnabled, signature232, signature31Enabled } from '@/lib/premium-release-flags';
import {useChatViewport} from '../use-chat-viewport';
import { relevantResults } from '@/lib/relevant-search';
import {EmptyState} from './empty-state';
import {requestConfirmation} from '@/components/premium-dialogs';

import {FilterSelect} from '../filter-select';
import {DocumentPreview} from '../document-preview';
import {ActionMenu} from '../action-menu';
import {PremiumDateInput} from '@/components/premium-date-input';

import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {  ArrowUpRight, Camera, Upload, FileScan, FileText, MapPin, Sparkles, Trash2, ShieldCheck, Copy, ChevronDown, MessageSquareText, Wrench, CalendarDays, BarChart3, CheckCheck, Square, RotateCcw, ThumbsUp, ThumbsDown, History, CarFront, X, ChevronLeft, Plus, Search, Pencil, Flag, Star, Archive, ArchiveRestore, PanelLeft, Pin, Share2, ArrowUp, ChevronRight } from 'lucide-react';
import { AI_HISTORY_LIMIT, conversationGroups, conversationKey, conversationSections, type AiConversationFlags, type AiTurn } from '@/lib/ai-conversations';
import { streamLines } from '@/lib/ai-stream';
import type { dashboard } from '@/lib/service';
import { useApplicationLanguage, useApplicationLocale } from '../application-locale';
import { TitaniumWave } from '../titanium-wave';
import { AiVehicleInsights } from './ai-vehicle-insights';
import { AiMarkdown } from './ai-markdown';
import './auto-ai-premium.css';
import './signature-concierge.css';
import styles from './premium-experiences.module.css';

type DashboardData = Awaited<ReturnType<typeof dashboard>>;
type Vehicle = Awaited<ReturnType<typeof dashboard>>['vehicles'][number];
type Turn = AiTurn;
type Mode = 'chat' | 'analysis' | 'monthly' | 'annual' | 'finance' | 'maintenance';
import {standardScanCategories,premiumScanCategories,scanFileLimit} from '@/lib/scan-fields';
const scanAvailable = !premiumWebRelease() || scanEnabled();
const localScan = localScanEnabled();
const localChat = signature232() || signature31Enabled('mechanic');
const maxScanMb = scanFileLimit(localScan) / 1024 ** 2;
const categories = localScan ? premiumScanCategories : standardScanCategories;
const scanNames: Record<string,string> = {'Bon combustibil':'Fuel receipt','Factură service':'Service invoice','Evidență kilometraj':'Odometer photo','Rovinietă':'Road vignette','Talon':'Registration certificate',
  'Alt document':'Other document','CIV':'Vehicle identity card (CIV)','Bon fiscal':'Fiscal receipt','Factură':'Invoice'};
type Scan = { file: File; vehicleId: string; category: string; number: string; date: string; expiresAt: string; amountRon: string; liters?:string; odometer?:string; vatRon?:string; proof?:string };
async function request(path: string, init?: RequestInit) {
  const response = await fetch('/api/v1/' + path, { cache: 'no-store', ...init });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Error(data.error || 'Cererea nu a putut fi finalizată.');
  return data;
}
function requestErrorEnglish(message: string) {
  if (/deja în dosarul/.test(message)) return 'This file is already saved in the vehicle folder.';
  if (/limit|429/i.test(message)) return 'The request limit has been reached. Please try again later.';
  if (/Premium/i.test(message)) return 'An active Premium subscription is required.';
  if (/configurat|API|Gemini|furnizor/i.test(message)) return 'The AI service is temporarily unavailable. Please try again later.';
  if (/PDF|document|fișier/i.test(message)) return 'The document could not be processed. Use a clear PDF, JPEG or PNG, up to ' + maxScanMb + ' MB.';
  return 'The request could not be completed. Please try again.';
}
const json = (method: string, body: unknown) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

export function AutoAiWorkspace({ vehicles, vehicleId, onVehicle, premium, pricing, available, preview, onSaved, onExit, records, timezone, onNavigate, onAddVehicle, scanOnly=false, mechanic=false }: {
  mechanic?:boolean; scanOnly?:boolean; onAddVehicle?:()=>void; records?:DashboardData['records']; timezone?:string; onNavigate?:(tab:string)=>void;
  vehicles: Vehicle[]; vehicleId: string; onVehicle: (id: string) => void; premium: boolean;
  pricing?: Awaited<ReturnType<typeof dashboard>>['pricing']; available: boolean; preview: boolean; onSaved: () => Promise<void>; onExit?:()=>void;
}) {
  const en = useApplicationLanguage() === 'en';
  const page = useRef<HTMLDivElement>(null);
  const hasChat = !scanOnly && premium && vehicles.length > 0;
  const vehicle = vehicles.find(item => item.id === vehicleId);
  useChatViewport(page,hasChat,'--ai-page-height','data-compact-chat',420);
  return (
    <div ref={page} className="rg-ai-page ac-signature-intelligence" data-chat={hasChat || undefined} data-mechanic={mechanic||undefined} data-workspace-ui>

      {!hasChat&&!scanOnly&&<header className="ac-ai-hero"><TitaniumWave /><span className="ac-ai-icon"><Sparkles size={25} /></span><div><small>AUTOCARE PREMIUM</small><h2>AutoCare AI</h2><p>{en ? 'Your personal automotive AI. Ask anything, naturally.' : 'Discută natural despre orice problemă auto. AI-ul cunoaște și istoricul mașinii tale.'}</p></div></header>}
      {!premium ? <section className="card ac-ai-membership-gate" aria-labelledby="ai-membership-title"><span className="ac-ai-icon"><Sparkles size={30}/></span><h2 id="ai-membership-title">{en?'AutoCare AI — Your intelligent car assistant':'AutoCare AI — Asistentul tău auto inteligent'}</h2><p>{en?'AutoCare AI is exclusively available to Premium members. Activate Premium to understand your vehicle information and receive helpful recommendations.':'AutoCare AI este o funcție exclusivă pentru membrii Premium. Activează Premium pentru a înțelege mai ușor informațiile despre mașina ta și pentru recomandări utile.'}</p><ul><li>{en?'Understand recorded vehicle costs':'Înțelege costurile înregistrate ale mașinii'}</li><li>{en?'Prepare maintenance using your saved history':'Pregătește întreținerea folosind istoricul salvat'}</li><li>{en?'Extract document details and confirm before saving':'Extrage date din documente și confirmă înainte de salvare'}</li></ul><div className="ac-ai-gate-actions"><a className="button primary" href="/cont?tab=Premium">{en?'Activate Premium':'Activează Premium'} <ArrowUpRight size={15}/></a><a className="button" href="/cont?tab=Dashboard">{en?'Back to Dashboard':'Înapoi la Dashboard'}</a></div>{pricing&&<p className="small">{new Intl.NumberFormat(en?'en-GB':'ro-RO',{style:'currency',currency:pricing.currency}).format(pricing.monthlyBani/100)} {en?'/ month':'/ lună'}</p>}<p className="small muted">{en?'Already had Premium? Reactivate it to continue. Expiry does not automatically delete your chat history.':'Ai avut Premium? Reactivează-l pentru a continua. Expirarea nu șterge automat istoricul conversațiilor.'}</p></section>
        : !vehicles.length ? <EmptyState module="ai" needsVehicle onAction={onAddVehicle??(()=>window.location.assign('/cont?tab=Garaj'))}/>
        : <>
          <AiConversation searchWorkshops={mechanic&&onNavigate?()=>onNavigate('AutoCare Service Finder'):undefined} mechanic={mechanic} scanOnly={scanOnly} insights={records&&timezone&&onNavigate?(question=><AiVehicleInsights question={question} vehicle={vehicle} records={records} timezone={timezone} onNavigate={onNavigate}/>):undefined} vehiclePicker={<div className="ac-ai-vehicle-header"><label className="ac-ai-vehicle"><CarFront size={17} aria-hidden="true"/><span>{en ? 'Vehicle' : 'Vehicul'}</span>
            <FilterSelect aria-label={en?'Vehicle for AutoCare AI':'Mașina pentru AutoCare AI'} value={vehicleId} onChange={event => onVehicle(event.target.value)}>
              {vehicles.map(vehicle => <option value={vehicle.id} key={vehicle.id}>{vehicle.brand} {vehicle.model} · {vehicle.plate}</option>)}
            </FilterSelect>
          </label></div>} key={vehicleId}  vehicleId={vehicleId} available={available} preview={preview} onSaved={onSaved} onExit={onExit} />
        </>}
    </div>
  );
}

function AiConversation({ vehicleId, available, preview, onSaved, onExit, vehiclePicker, insights, searchWorkshops, scanOnly=false, mechanic=false }: { mechanic?:boolean; scanOnly?:boolean; searchWorkshops?:()=>void; insights?:(question:string)=>ReactNode; vehiclePicker?:ReactNode; vehicleId: string; available: boolean; preview: boolean; onSaved: () => Promise<void>; onExit?:()=>void }) {
  const canChat = available || localChat;
  const language = useApplicationLanguage();
  const locale = useApplicationLocale();
  const en = language === 'en';
  const t = (ro: string, english: string) => en ? english : ro;
  const [turns, setTurns] = useState<Turn[]>([]);
  const [question, setQuestion] = useState('');
  const [desktopHistory, setDesktopHistory] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyTrigger = useRef<HTMLButtonElement>(null);
  const historyDrawer = useRef<HTMLDivElement>(null);
  const historyPanel = useRef<HTMLElement>(null);
  const historyClose = useRef<HTMLButtonElement>(null);
  const drawerOpen = historyOpen && !desktopHistory;
  const [toolsOpen, setToolsOpen] = useState(false);
  const [draggingScan,setDraggingScan]=useState(false);
  const [extractingScan,setExtractingScan]=useState(false);
  const uploadScan=useRef<HTMLInputElement>(null);
  const cameraScan=useRef<HTMLInputElement>(null);
  const [scanHistory,setScanHistory]=useState<{id:string;title:string;date:string}[]|null>(null);
  const [scanHistoryError,setScanHistoryError]=useState(false);
  const [scanHistoryRefresh,setScanHistoryRefresh]=useState(0);
  useEffect(()=>{
    if(!scanOnly||!scanConfirmationEnabled()||preview)return;
    const controller=new AbortController();
    request('auto-assistant/scan/history?vehicleId='+encodeURIComponent(vehicleId),{signal:controller.signal})
      .then(data=>{if(!controller.signal.aborted){setScanHistory(data);setScanHistoryError(false);}})
      .catch(()=>{if(!controller.signal.aborted)setScanHistoryError(true);});
    return ()=>controller.abort();
  },[scanOnly,preview,vehicleId,scanHistoryRefresh]);
  useEffect(() => {
    if (!scanOnly && localScan && new URLSearchParams(location.search).get('scan') === '1') setToolsOpen(true);
  }, []);

  const [activeConversation, setActiveConversation] = useState<string | null>(null);
  const [titles,setTitles]=useState<Record<string,string>>({});
  const [rename, setRename] = useState<{ id: string; title: string } | null>(null);
  const groups = conversationGroups(turns,titles);
  const selectedGroup = groups.find(group => group.id === activeConversation);
  const visibleTurns = selectedGroup?.turns ?? [];
  const [pendingQuestion, setPendingQuestion] = useState('');
  const [partialAnswer, setPartialAnswer] = useState('');
  const [atBottom, setAtBottom] = useState(true);
  const [historyQuery, setHistoryQuery] = useState('');
  const [flags, setFlags] = useState<Record<string, AiConversationFlags>>({});
  const [historyView, setHistoryView] = useState<'active' | 'favorites' | 'archived'>('active');
  const historyGroups = groups.filter(group => historyView === 'archived'
    ? flags[group.id]?.archived
    : !flags[group.id]?.archived && (historyView !== 'favorites' || flags[group.id]?.favorite));
  const matchingHistory=relevantResults(historyGroups,historyQuery,group=>[group.title,...group.turns.map(turn=>turn.question)]);
  const pinned=historyView==='archived'?[]:matchingHistory.filter(group=>flags[group.id]?.pinned);
  const historySections=[
    ...(pinned.length?[{key:'pinned' as const,groups:pinned}]:[]),
    ...conversationSections(matchingHistory.filter(group=>!pinned.includes(group))),
  ];

  const sectionNames = {
    today: t('Astăzi', 'Today'), yesterday: t('Ieri', 'Yesterday'),
    week: t('Ultimele 7 zile', 'Last 7 days'), month:t('Ultimele 30 de zile','Last 30 days'), pinned:t('Fixate','Pinned'), older: t('Mai vechi', 'Older'),
  };
  const retry = useRef<{ id: string; question: string; mode: Mode; replace?: Turn } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(!preview);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => { if (!notice) return; noticeTimer.current = setTimeout(() => setNotice(''), 4500); return () => { if (noticeTimer.current) clearTimeout(noticeTimer.current); }; }, [notice]);
  function closeHistory() {
    setHistoryOpen(false);
    setRename(null);
    requestAnimationFrame(() => historyTrigger.current?.focus({ preventScroll: true }));
  }
  useEffect(() => {
    const media = window.matchMedia('(min-width:1100px)');
    const update = () => {
      setDesktopHistory(media.matches);
      setHistoryOpen(media.matches);
    };
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (drawerOpen) historyClose.current?.focus({ preventScroll: true });
  }, [drawerOpen]);
  useEffect(() => {
    if (!historyOpen && !toolsOpen) return;
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (drawerOpen) closeHistory();
      else if (toolsOpen) setToolsOpen(false);
      else if (historyPanel.current?.contains(document.activeElement)) closeHistory();
    };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [drawerOpen, historyOpen, toolsOpen]);
  const [scan, setScan] = useState<Scan | null>(null);
  const [scanPreview,setScanPreview] = useState(false);
  const action = useRef<AbortController | null>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(()=>{const field=input.current;if(!field)return;field.style.setProperty('height','auto','important');field.style.setProperty('height',Math.min(120,field.scrollHeight)+'px','important');field.style.setProperty('overflow-y',field.scrollHeight>120?'auto':'hidden','important');},[question]);
  const messageScroll = useRef<HTMLDivElement>(null);
  const autoScroll = useRef(true);
  useLayoutEffect(() => {
    const element=messageScroll.current;
    if(autoScroll.current && element)element.scrollTop=element.scrollHeight;
  },[visibleTurns.length,pendingQuestion,partialAnswer,activeConversation,historyOpen]);

  const historyRequest = useRef<AbortController | null>(null);
  const historyReady = useRef(false);
  const loadHistory = useEffectEvent(async () => {
    if (action.current || historyRequest.current || document.visibilityState === 'hidden') return;
    const controller = new AbortController();
    historyRequest.current = controller;
    const initial = !historyReady.current;
    try {
      const data: { turns: Turn[]; titles?: Record<string, string>; flags?: Record<string, AiConversationFlags> } = await request(
        'auto-assistant/history?vehicleId=' + encodeURIComponent(vehicleId), { signal: controller.signal },
      );
      if (controller.signal.aborted || action.current) return;
      const refreshed = conversationGroups(data.turns);
      setTurns(data.turns);
      setTitles(data.titles ?? {});
      setFlags(data.flags ?? {});
      if (initial && !activeConversation) setActiveConversation(refreshed.find(group => !data.flags?.[group.id]?.archived)?.id ?? crypto.randomUUID());
      if (selectedGroup && !refreshed.some(group => group.id === selectedGroup.id)) newConversation(false);
      historyReady.current = true;
    } catch (cause) {
      if (initial && !controller.signal.aborted) setError(en ? requestErrorEnglish((cause as Error).message) : (cause as Error).message);
    } finally {
      if (historyRequest.current === controller) historyRequest.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  });

  useEffect(() => {
    if(scanOnly)return ()=>{action.current?.abort();};
    try { const draft = sessionStorage.getItem('autocare-ai-draft:' + vehicleId); if (draft) { setQuestion(draft.slice(0,600)); sessionStorage.removeItem('autocare-ai-draft:' + vehicleId); } } catch { /* Storage is optional. */ }
    if (preview) return;
    const refresh = () => { void loadHistory(); };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    const interval = window.setInterval(refresh, 30_000);
    return () => {
      historyRequest.current?.abort();
      historyRequest.current = null;
      action.current?.abort();
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
      window.clearInterval(interval);
    };
  }, [vehicleId, preview, scanOnly]);

  async function run(task: (signal: AbortSignal) => Promise<void>) {
    if (preview || action.current) return;
    historyRequest.current?.abort();
    const controller = new AbortController();
    action.current = controller;
    setPending(true); setError(''); setNotice('');
    try { await task(controller.signal); }
    catch (e) { if (!controller.signal.aborted) setError(en ? requestErrorEnglish((e as Error).message) : (e as Error).message); }
    finally { if (action.current === controller) { action.current = null; setPending(false); } }
  }

  function newConversation(focusInput = true) {
    if (focusInput) historyRequest.current?.abort();
    retry.current = null;
    setRename(null);
    setPartialAnswer('');
    setPendingQuestion('');
    setAtBottom(true);
    setActiveConversation(crypto.randomUUID());
    if (!desktopHistory && focusInput) setHistoryOpen(false);
    setQuestion('');
    setError('');
    setNotice('');
    autoScroll.current = true;
    if (focusInput) requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
  }

  function ask(value: string, mode: Mode = 'chat', regenerate?: Turn, requestId = crypto.randomUUID()) {
    if (preview || !canChat || loading || action.current || !value.trim()) return;
    const text = value.trim();
    const conversationId = activeConversation && !activeConversation.startsWith('legacy:') ? activeConversation : regenerate ? undefined : crypto.randomUUID();
    if (conversationId) setActiveConversation(conversationId);
    autoScroll.current=true;
    setAtBottom(true);
    setPendingQuestion(text);
    setPartialAnswer('');
    retry.current={id:requestId,question:text,mode,replace:regenerate};
    setQuestion('');
    void run(async signal => {
      const existingTurns = conversationId === activeConversation || regenerate ? visibleTurns : [];
      const payload=json('POST',{vehicleId,question:text,language,mode,conversationId,requestId,localFallback:localChat && !available,contextTurns:Math.min(4,existingTurns.length),contextIds:existingTurns.filter(turn=>turn.id!==regenerate?.id).slice(-4).map(turn=>turn.id),excludeTurnId:regenerate?.id});
      const response=await fetch('/api/v1/auto-assistant/stream',{...payload,headers:{...payload.headers,Accept:'application/x-ndjson'},signal,cache:'no-store'});
      if(!response.ok){
        const error=await response.json().catch(()=>({}));
        throw Error(error.error||'Nu s-a putut porni răspunsul.');
      }
      if(!response.body)throw Error('Răspunsul AI a fost întrerupt. Poți reîncerca.');
      for await(const line of streamLines(response.body)){
        if(!line)continue;
        const event=JSON.parse(line);
        if(event.type==='error')throw Error(event.message);
        if(event.type==='delta'&&typeof event.text==='string')setPartialAnswer(previous=>previous+event.text);
        if(event.type==='done'){
          const saved:Turn=event.turn;
          setTurns(previous=>{
            if(previous.some(turn=>turn.id===saved.id))return previous;
            return regenerate ? previous.map(turn=>turn.id===regenerate.id?saved:turn) : [...previous,saved].slice(-AI_HISTORY_LIMIT);
          });
          setActiveConversation(conversationKey(saved));
          retry.current=null;
          setPendingQuestion('');setPartialAnswer('');
          return;
        }
      }
      throw Error('Conexiunea s-a întrerupt. Poți reîncerca trimiterea.');
    });
  }

  const [reportedTurns, setReportedTurns] = useState<Set<string>>(() => new Set());
  const reportingTurn = useRef<string | null>(null);

  async function report(turn: Turn) {
    if (preview || !vehicleId || reportingTurn.current || reportedTurns.has(turn.id)) return;
    reportingTurn.current = turn.id;
    try {
      const accepted = await requestConfirmation(t(
        'Trimiți acest răspuns echipei AutoCare pentru verificare? Întrebarea și fișierele nu sunt trimise.',
        'Send this answer to the AutoCare team for review? The question and attached files are excluded.',
      ));
      if (!accepted) return;
      await request('auto-assistant/report', json('POST', { vehicleId, turnId: turn.id }));
      setReportedTurns(previous => new Set(previous).add(turn.id));
      setNotice(t('Răspuns raportat echipei AutoCare.', 'Answer reported to the AutoCare team.'));
    } catch {
      setError(t('Raportarea nu a putut fi trimisă. Reîncearcă mai târziu.', 'The report could not be sent. Please try again later.'));
    } finally {
      reportingTurn.current = null;
    }
  }

  async function feedback(turn: Turn, value: 1 | -1) {
    if (preview || pending) return;
    const next = turn.feedback === value ? null : value;
    try {
      await request('auto-assistant/feedback', json('POST', { vehicleId, turnId: turn.id, feedback: next }));
      setTurns(previous => previous.map(item => item.id === turn.id ? { ...item, feedback: next } : item));
      setNotice(t('Feedback salvat. Mulțumim!', 'Feedback saved. Thank you!'));
    } catch { setError(t('Feedbackul nu a putut fi salvat. Reîncearcă.', 'Could not save feedback. Please try again.')); }
  }

  function saveTitle(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const title = rename?.title.trim();
    if (!rename || !title) return;
    const { id } = rename;
    void run(async signal=>{
      await request('auto-assistant/history',{...json('PATCH',{vehicleId,conversationId:id,title}),signal});
      setTitles(previous=>({...previous,[id]:title}));
      setRename(null);
      setNotice(t('Conversația a fost redenumită.', 'Conversation renamed.'));
    });
  }

  function changeConversationFlags(id: string, patch: AiConversationFlags) {
    void run(async signal => {
      const result: { flags: AiConversationFlags } = await request(
        'auto-assistant/history/preferences', { ...json('PATCH', { vehicleId, conversationId:id, ...patch }), signal },
      );
      setFlags(previous => ({ ...previous, [id]: result.flags }));
      if (patch.archived && activeConversation === id) newConversation(false);
      setNotice(patch.archived === true ? t('Conversație arhivată.', 'Conversation archived.')
        : patch.archived === false ? t('Conversație restaurată.', 'Conversation restored.')
        : patch.pinned !== undefined ? (patch.pinned?t('Conversație fixată.','Conversation pinned.'):t('Conversație desprinsă.','Conversation unpinned.'))
        : result.flags.favorite ? t('Adăugată la favorite.', 'Added to favorites.')
        : t('Eliminată din favorite.', 'Removed from favorites.'));
    });
  }

  async function removeConversation(id: string) {
    if (action.current || !await requestConfirmation(t('Ștergi această conversație? Mesajele ei vor fi șterse definitiv.', 'Delete this conversation? Its messages will be permanently deleted.'))) return;
    void run(async signal => {
      await request('auto-assistant/history', { ...json('DELETE', { vehicleId, conversationId: id }), signal });
      setTurns(previous => previous.filter(turn => conversationKey(turn) !== id));
      setTitles(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => key !== id)));
      setFlags(previous => Object.fromEntries(Object.entries(previous).filter(([key]) => key !== id)));
      if (activeConversation === id) newConversation(false);
      if (rename?.id === id) setRename(null);
      setNotice(t('Conversația a fost ștearsă.', 'Conversation deleted.'));
    });
  }

  function extract(file: File) {
    if (!scanAvailable || (!available && !localScan) || preview || action.current) return;
    if (!['application/pdf', 'image/png', 'image/jpeg'].includes(file.type)) { setError(t('Alege un PDF, JPEG sau PNG.', 'Choose a PDF, JPEG or PNG.')); return; }
    if (file.size > scanFileLimit(localScan)) { setError(t(`Maximum ${maxScanMb} MB per fișier.`, `Maximum ${maxScanMb} MB per file.`)); return; }
    const draft:Scan={file,vehicleId,category:'Alt document',number:'',date:'',expiresAt:'',amountRon:''};
    if (localScan) {setScan(draft);setToolsOpen(true);}
    void run(async signal => {
      const form = new FormData();
      form.set('file', file);
      form.set('vehicleId', vehicleId);
      setExtractingScan(true);
      try {
        const data = await request('auto-assistant/scan', { method: 'POST', body: form, signal });
        setToolsOpen(true);
        setScan({ file, vehicleId, category: data.category, number: data.number ?? '', date: data.date ?? '', expiresAt: data.expiresAt ?? '', amountRon: data.amountRon == null ? '' : String(data.amountRon), liters:data.liters == null ? '' : String(data.liters), odometer:data.odometer == null ? '' : String(data.odometer), vatRon:data.vatRon == null ? '' : String(data.vatRon), proof:data.proof });
      } finally {setExtractingScan(false);}
    });
  }

  function saveScan(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!scan || scan.vehicleId !== vehicleId) return;
    void run(async signal => {
      const record = {
        kind: 'document', vehicleId, category: scan.category, title: scan.category, number: scan.number || null,
        date: scan.date || null, expiresAt: scan.expiresAt || null, amountKnown: scan.amountRon !== '',
        amountBani: scan.amountRon === '' ? 0 : Math.round(Number(scan.amountRon) * 100),
      };
      if (scanConfirmationEnabled()) {
        const form = new FormData();
        form.set('record', JSON.stringify(record));
        form.set('file', scan.file);
        if (localScan && scan.category === 'Bon combustibil') {
          form.set('kind','fuel');
          form.set('liters',scan.liters ?? '');
          form.set('odometer',scan.odometer ?? '');
        }
        if (localScan && scan.category === 'Factură service') {
          form.set('kind','service');
          form.set('odometer',scan.odometer ?? '');
        }
        if (localScan && scan.category === 'Evidență kilometraj') {
          form.set('kind','odometer');
          form.set('odometer',scan.odometer ?? '');
        }
        if (localScan && scan.vatRon?.trim()) form.set('vatRon',scan.vatRon);
        if(scan.proof) form.set('proof',scan.proof);
        await request('auto-assistant/scan/confirm', {method:'POST',body:form,signal});
      } else {
        await request('records', {...json('POST', record),signal});
      }
      setScan(null);
      setScanHistoryRefresh(value=>value+1);
      setNotice(scan.category==='Bon combustibil'
        ? t('Alimentarea și bonul au fost salvate.', 'The fuel entry and receipt were saved.')
        : scan.category==='Factură service'
          ? t('Intervenția și factura au fost salvate.', 'The service entry and invoice were saved.')
          : scan.category==='Evidență kilometraj'
          ? t('Kilometrajul și fotografia au fost salvate.', 'The odometer reading and photo were saved.')
          : t('Documentul a fost salvat în dosarul mașinii.', 'The document was saved to your vehicle folder.'));
      await onSaved();
    });
  }

  const scanBlocked=preview||(!available&&!localScan)||pending;
  const scanTools = <>
        {scanAvailable && <section className={styles.scan}>
          <div className={styles.dropzone} data-scan-viewfinder={scanOnly || undefined} data-dragging={draggingScan} onDragOver={event=>{
            if(event.dataTransfer.types.includes('Files')){event.preventDefault();if(!scanBlocked)setDraggingScan(true);}
          }} onDragLeave={event=>{if(!event.currentTarget.contains(event.relatedTarget as Node|null))setDraggingScan(false);}}
          onDrop={event=>{
            event.preventDefault();setDraggingScan(false);
            if(!scanBlocked&&event.dataTransfer.files.length===1){setScanPreview(false);extract(event.dataTransfer.files[0]);}
          }}>
            {scanOnly?<div className="rg-s35-scan-optics" aria-hidden="true"><div className="rg-s35-scan-reticle"><i/><i/><i/><i/><span className="rg-s35-scan-paper"><FileScan size={34}/></span></div></div>:<FileScan size={30} aria-hidden="true"/>}
            <h3>{t('Scanează un document','Scan a document')}</h3>
            <p>{t(`Trage aici un PDF, JPEG sau PNG de până la ${maxScanMb} MB.`, `Drop a PDF, JPEG or PNG of up to ${maxScanMb} MB here.`)}</p>
            {!localScan&&<p>{t('Fișierul ales este trimis furnizorului AI pentru extragere.', 'The selected file is sent to the AI provider for extraction.')}</p>}
            <div className={styles.actions}>
              <button type="button" className="button primary" disabled={scanBlocked} onClick={()=>uploadScan.current?.click()}><Upload size={16}/>{t('Alege un fișier','Choose a file')}</button>
              {scanConfirmationEnabled()&&<button type="button" className="button" disabled={scanBlocked} onClick={()=>cameraScan.current?.click()}><Camera size={16}/>{t('Folosește camera','Use camera')}</button>}
            </div>
            <input ref={uploadScan} hidden type="file" aria-label={t('Alege documentul pentru scanare','Select a document to scan')} accept="application/pdf,image/png,image/jpeg" disabled={scanBlocked} onChange={event=>{
              const file=event.target.files?.[0];event.target.value='';if(file){setScanPreview(false);extract(file);}
            }}/>
            {scanConfirmationEnabled()&&<input ref={cameraScan} hidden type="file" aria-label={t('Fotografiază actul','Photograph the document')} accept="image/jpeg,image/png" capture="environment" disabled={scanBlocked} onChange={event=>{
              const file=event.target.files?.[0];event.target.value='';if(file){setScanPreview(false);extract(file);}
            }}/>}
          </div>
          {extractingScan&&<div role="status" className={styles.progress}><progress aria-label={t('Extragere OCR','OCR extraction')}/>{t('Se extrage textul din document…','Extracting text from the document…')}</div>}
          {scan && scan.vehicleId === vehicleId && <form className="ac-ai-scan" onSubmit={saveScan}>
            <p>{t('Verifică și corectează rezultatele înainte de salvare.', 'Review and correct the extracted fields before saving.')}</p>
            {scanConfirmationEnabled() && <div>
              <small data-user-content>{scan.file.name}</small>
              <button type="button" onClick={()=>setScanPreview(true)}>{t('Vezi originalul','Preview the original')}</button>
            </div>}
            <fieldset disabled={localScan && pending} style={{display:'contents'}}>
            <label>{t('Tip document', 'Document type')}<FilterSelect value={scan.category} onChange={e => setScan({ ...scan, category: e.target.value })}>{categories.map(category => <option key={category} value={category}>{en ? scanNames[category] ?? category : category}</option>)}</FilterSelect></label>
            <label>{t('Număr document', 'Document number')}<input maxLength={120} value={scan.number} onChange={e => setScan({ ...scan, number: e.target.value })} /></label>
            <label>{t('Data','Date')}<PremiumDateInput required={['Bon combustibil','Factură service'].includes(scan.category)} type="date" value={scan.date} onChange={e => setScan({ ...scan, date: e.target.value })} /></label>
            <label>{t('Expirare', 'Expiry date')}<PremiumDateInput type="date" min={scan.date || undefined} required={scan.category === 'RCA'} value={scan.expiresAt} onChange={e => setScan({ ...scan, expiresAt: e.target.value })} /></label>
            <label>{t('Cost în RON', 'Cost in RON')}<input required={['Bon combustibil','Factură service'].includes(scan.category)} type="number" min="0" max="1000000" step=".01" value={scan.amountRon} onChange={e => setScan({ ...scan, amountRon: e.target.value })} /></label>
            {localScan && scan.category!=='Evidență kilometraj' && <label>{t('TVA în RON, dacă apare pe document','VAT in RON, if shown on the document')}<input type="number" min="0" max={scan.amountRon || '1000000'} step=".01" value={scan.vatRon??''} onChange={e=>setScan({...scan,vatRon:e.target.value})}/></label>}
            {scan.category==='Bon combustibil' && <label>{t('Litri','Litres')}<input type="number" required min="0.001" max="2500" step=".001" value={scan.liters??''} onChange={e=>setScan({...scan,liters:e.target.value})}/></label>}
            {(scan.category === 'Bon combustibil' || scan.category === 'Evidență kilometraj' || (localScan && scan.category === 'Factură service')) && <label>{t('Kilometraj','Odometer')}<input type="number" required={scan.category==='Evidență kilometraj'} min="0" max="9999999" step="1" value={scan.odometer??''} onChange={e=>setScan({...scan,odometer:e.target.value})}/></label>}
            </fieldset>
            <button className="primary" disabled={pending}>{t('Confirmă și salvează', 'Confirm and save')}</button>
            <button type="button" disabled={pending} onClick={() => setScan(null)}>{t('Renunță', 'Cancel')}</button>
          </form>}
        </section>}
        {scanPreview && scan && scan.vehicleId===vehicleId && <DocumentPreview
          source={{file:scan.file,name:scan.file.name,mime:scan.file.type,kind:'original'}}
          onClose={()=>setScanPreview(false)}/>}
        <div aria-live="polite" className="ac-ai-feedback">{pending && !extractingScan && <p>{t('Se procesează…', 'Processing…')}</p>}{notice && <p>{notice}</p>}{error && <p role="alert">{error}</p>}</div>
  </>;
  if(scanOnly)return <div className="rg-s35-scan"><div className="rg-s35-scan-context">{vehiclePicker}</div><div className="rg-s35-scan-workbench">{scanTools}
    {scanConfirmationEnabled()&&!preview&&<section className="rg-s35-scan-history">
      <h3>{t('Scanări recente','Recent scans')}</h3>
      {scanHistoryError?<p role="alert">{t('Istoricul scanărilor nu este disponibil.','Scan history is unavailable.')}{' '}
        <button type="button" onClick={()=>{setScanHistoryError(false);setScanHistoryRefresh(value=>value+1);}}>{t('Reîncearcă','Retry')}</button></p>
        :scanHistory===null?<p role="status">{t('Se încarcă istoricul…','Loading scan history…')}</p>
        :scanHistory.length===0?<p>{t('Nu există încă scanări în istoricul acestui vehicul.','There are no scans in this vehicle’s history yet.')}</p>
        :<ul className="ac-driver-list">{scanHistory.map(item=><li key={item.id}><FileText size={17} aria-hidden="true"/><strong data-user-content>{item.title}</strong>
          <time dateTime={item.date}>{new Date(item.date).toLocaleDateString(locale)}</time></li>)}</ul>}
    </section>}
  </div></div>;

  const symptoms=[
    {label:t('Pornire dificilă','Hard starting'),question:t('Motorul pornește greu. Ce simptome și verificări ar ajuta?','The engine is hard to start. Which observations and checks would help?')},
    {label:t('Lipsă de putere','Loss of power'),question:t('Am observat o pierdere de putere. Ce detalii și date din istoricul vehiculului trebuie verificate?','I noticed a loss of power. What details and vehicle history should I check?')},
    {label:t('Fum excesiv','Excessive smoke'),question:t('Am observat fum excesiv. Ce detalii sunt relevante pentru o verificare în service?','I noticed excessive smoke. Which details would help a workshop inspection?')},
    {label:t('Martor în bord','Warning light'),question:t('S-a aprins un martor de bord. Verifică dacă sunt coduri DTC salvate și spune ce date lipsesc.','A dashboard warning appeared. Check saved DTCs and tell me what information is missing.')},
    {label:t('Consum mărit','Higher consumption'),question:t('A crescut consumul. Ce se poate verifica din alimentări și întreținere?','Fuel consumption increased. What can be checked against refuelling and maintenance records?')},
    {label:t('Zgomote neobișnuite','Unusual noises'),question:t('Aud un zgomot neobișnuit. Ce observații ar ajuta un mecanic?','I hear an unusual noise. What observations would help a mechanic?')},
  ];
  const suggestions = [
    { icon: BarChart3, label: t('Analizează cheltuielile', 'Analyze my expenses'), question: t('Analizează cheltuielile mașinii mele și explică unde pot reduce costurile.', 'Analyze my vehicle expenses and explain where I could save.'), mode: 'finance' as Mode },
    { icon: CalendarDays, label: t('Următoarea revizie', 'Next maintenance'), question: t('Când trebuie să fac următoarea revizie, pe baza datelor salvate?', 'When is my next maintenance due, based on my saved records?'), mode: 'maintenance' as Mode },
    { icon: FileScan, label: t('Analizează documentele', 'Analyze my documents'), question: t('Verifică documentele salvate pentru mașina mea. Ce expiră în curând?', 'Check my saved vehicle documents. What expires soon?'), mode: 'chat' as Mode },
    { icon: Wrench, label: t('O problemă tehnică', 'A technical problem'), question: t('Ajută-mă să înțeleg o problemă tehnică la mașină. Ce detalii îți trebuie?', 'Help me understand a technical issue with my car. What details do you need?'), mode: 'chat' as Mode },
    { icon: BarChart3, label:t('Cum pot reduce consumul?','How can I lower fuel consumption?'),question:t('Cum pot reduce consumul? Folosește alimentările confirmate dacă există.','How can I lower fuel consumption? Use confirmed refueling data if available.'),mode:'analysis' as Mode },
    { icon: History, label: t('Istoricul service', 'Service history'), question: t('Analizează istoricul service salvat pentru mașina mea.', 'Analyze my saved vehicle service history.'), mode: 'analysis' as Mode },
  ];
  const submitQuestion = () => ask(question, suggestions.find(item => item.question === question)?.mode);
  return (
    <div className={mechanic?"ac-ai-layout rg-s35-dialogue":"ac-ai-layout"} data-history={historyOpen}>
      <div className="ac-ai-main" inert={drawerOpen}>
      <section className="ac-ai-chat" aria-label={mechanic?t('Conversație Mechanic AI','Mechanic AI conversation'):t('Conversație AutoCare AI','AutoCare AI conversation')}>
        <div className="ac-ai-heading">{mechanic?vehiclePicker:<><button type="button" className="ac-ai-back" aria-label={t('Înapoi la Acasă','Back to Home')} onClick={()=>onExit?onExit():window.location.assign('/cont?tab=Dashboard')}><ChevronLeft size={22}/></button>
          <div className="ac-ai-brand"><span className="ac-ai-brand-icon"><Sparkles size={21}/></span><div><h3>{mechanic?'Mechanic AI':'AutoCare AI'}</h3><span className="ac-ai-online" data-available={canChat}><i/>{available ? t('Asistentul tău auto', 'Your car assistant') : localChat ? t('Analiză locală', 'Local analysis') : t('Indisponibil', 'Unavailable')}</span></div></div></>}
          <div className="ac-ai-header-actions">
            <button type="button" ref={historyTrigger} className="ac-ai-history-trigger" title={t('Istoric conversații', 'Conversation history')} aria-label={t('Istoric conversații', 'Conversation history')} aria-expanded={historyOpen} aria-controls={historyOpen ? 'ac-ai-history' : undefined} onClick={() => historyOpen ? closeHistory() : setHistoryOpen(true)}><PanelLeft size={20}/></button>
            <button className="ac-ai-new-chat" type="button" aria-label={t('Conversație nouă', 'New chat')} disabled={pending || loading} onClick={() => newConversation()}><Pencil size={18}/><span>{t('Chat nou', 'New chat')}</span></button>

            <ActionMenu label={t('Opțiuni conversație', 'Conversation options')}>
              <button type="button" disabled={pending || loading} onClick={() => newConversation()}><MessageSquareText size={17}/>{t('Conversație nouă','New chat')}</button>
              {searchWorkshops&&<button type="button" onClick={searchWorkshops}><MapPin size={17}/>{t('Găsește un service','Find a workshop')}</button>}
              <button type="button" onClick={() => setToolsOpen(open => !open)}><FileScan size={17}/>{t('Documente și rapoarte', 'Documents and reports')}</button>
              <button type="button" disabled={pending || loading || !activeConversation || !visibleTurns.length} onClick={() => activeConversation && void removeConversation(activeConversation)}><Trash2 size={17}/>{t('Șterge conversația', 'Delete conversation')}</button>
            </ActionMenu>
          </div>
        </div>
        <div className="sig-ai-context">{!mechanic&&vehiclePicker}
          {visibleTurns.length>0&&selectedGroup?.title&&<strong data-user-content title={selectedGroup.title}>{selectedGroup.title}</strong>}
        </div>

        {!available && <p className="ac-ai-state" role="status">{localChat
          ? t('În modul local poți întreba despre datele salvate și instrumentele Premium.', 'In local mode you can ask about saved records and Premium tools.')
          : t('AI-ul nu este disponibil momentan. Încearcă mai târziu sau contactează suportul.', 'AI is currently unavailable. Try later or contact support.')}</p>}
        <div ref={messageScroll} className="ac-ai-message-scroll" role="log" aria-label={t('Mesaje', 'Messages')} aria-busy={pending || loading} onScroll={event => { const el = event.currentTarget; autoScroll.current = el.scrollHeight - el.scrollTop - el.clientHeight < 100; setAtBottom(autoScroll.current); }}>
          {loading ? <div className="ac-ai-loading" role="status"><Sparkles size={24}/>{t('Se încarcă conversațiile…', 'Loading conversations…')}</div> : visibleTurns.length || pendingQuestion ? <ol className="ac-ai-turns" aria-live="polite">
            {visibleTurns.map((turn, index) => pendingQuestion && retry.current?.replace?.id===turn.id ? null : <li key={turn.id}>
              <div className="ac-ai-user-row"><div><p className="ac-ai-question" data-user-content>{turn.question}</p><small><time dateTime={turn.createdAt}>{new Date(turn.createdAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</time><CheckCheck size={13}/></small></div></div>
              <div className="ac-ai-bot-row"><span className="ac-ai-avatar"><Sparkles size={17}/></span><div className="ac-ai-answer"><strong className="ac-ai-assistant-name">{mechanic?'Mechanic AI':'AutoCare AI'}</strong><AiMarkdown text={turn.answer}/>{index===visibleTurns.length-1&&insights?.(turn.question)}<div className="ac-ai-response-actions">
                <button type="button" title={t('Copiază răspunsul', 'Copy answer')} aria-label={t('Copiază răspunsul', 'Copy answer')} onClick={() => void navigator.clipboard.writeText(turn.answer).then(() => setNotice(t('Răspuns copiat.', 'Answer copied.'))).catch(() => setError(t('Nu s-a putut copia răspunsul.', 'Could not copy answer.')))}><Copy size={15}/></button>
                <button type="button" title={t('Distribuie răspunsul','Share answer')} aria-label={t('Distribuie răspunsul','Share answer')} onClick={()=>{
                  if(navigator.share) void navigator.share({text:turn.answer}).catch(cause=>{if(cause.name!=='AbortError')setError(t('Distribuirea a eșuat.','Could not share the answer.'));});
                  else void navigator.clipboard.writeText(turn.answer).then(()=>setNotice(t('Răspuns copiat pentru distribuire.','Answer copied for sharing.'))).catch(()=>setError(t('Răspunsul nu a putut fi copiat.','Could not copy the answer.')));
                }}><Share2 size={15}/></button>
                {index === visibleTurns.length - 1 && <button type="button" disabled={pending || !canChat} title={t('Regenerează răspunsul', 'Regenerate answer')} aria-label={t('Regenerează răspunsul', 'Regenerate answer')} onClick={() => ask(turn.question, 'chat', turn)}><RotateCcw size={15}/></button>}
                <button type="button" disabled={pending} aria-pressed={turn.feedback === 1} title={t('Răspuns util', 'Helpful answer')} aria-label={t('Răspuns util', 'Helpful answer')} onClick={() => void feedback(turn, 1)}><ThumbsUp size={15}/></button>
                <button type="button" disabled={pending} aria-pressed={turn.feedback === -1} title={t('Răspuns neutil', 'Unhelpful answer')} aria-label={t('Răspuns neutil', 'Unhelpful answer')} onClick={() => void feedback(turn, -1)}><ThumbsDown size={15}/></button>
                <button type="button" disabled={preview || reportedTurns.has(turn.id)} onClick={() => void report(turn)}
                  title={t('Raportează răspunsul', 'Report answer')}
                  aria-label={reportedTurns.has(turn.id) ? t('Răspuns raportat', 'Answer reported') : t('Raportează răspunsul', 'Report answer')}><Flag size={15}/></button>
                <time dateTime={turn.createdAt}>{new Date(turn.createdAt).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' })}</time>
              </div></div></div>
            </li>)}
            {pendingQuestion && <li className="ac-ai-pending-turn"><div className="ac-ai-user-row"><div><p className="ac-ai-question">{pendingQuestion}</p></div></div>
              {partialAnswer&&<div className="ac-ai-bot-row"><span className="ac-ai-avatar"><Sparkles size={17}/></span><div className="ac-ai-answer" aria-live="off"><AiMarkdown text={partialAnswer}/></div></div>}
              {pending?<div className="ac-ai-typing" role="status"><span className="ac-ai-typing-dots"><i/><i/><i/></span>{partialAnswer?t('Se generează…','Generating…'):t('AutoCare AI pregătește răspunsul…','AutoCare AI is preparing a reply…')}</div>:
                retry.current&&<button type="button" className="ac-ai-stream-retry" onClick={()=>{const saved=retry.current;if(saved)ask(saved.question,saved.mode,saved.replace,saved.id);}}><RotateCcw size={15}/>{t('Reîncearcă','Retry')}</button>}
            </li>}

          </ol> : <div className="ac-ai-welcome">
            <div className={mechanic?'rg-s35-mechanic-opening':'ac-ai-greeting'}>
              <span className={mechanic?"rg-s35-mechanic-emblem":"ac-ai-welcome-orbit"} aria-hidden="true">{mechanic?<Wrench size={29}/>:<Sparkles size={31}/>}</span>
              <h4>{mechanic?t('Ce ai observat la mașină?','What did you notice about your car?'):t('Cu ce te pot ajuta?', 'How can I help?')}</h4>
              <p>{mechanic?t('Descrie simptomele sau adaugă un cod DTC. Cauza trebuie confirmată în service.','Describe symptoms or add a DTC. Confirm the cause at a workshop.'):t('Inteligență dedicată mașinii tale.','Intelligence for your car.')}</p>
            </div>
             {mechanic?<div className="ac-mechanic-symptoms" role="group" aria-label={t('Simptome frecvente','Common symptoms')}>
              {symptoms.map(item=><button type="button" key={item.label} disabled={preview||pending||!canChat} onClick={()=>{setQuestion(item.question);input.current?.focus();}}><Wrench size={15}/>{item.label}</button>)}
            </div>:<><div className="ac-ai-suggestions" role="group"  aria-label={t('Subiecte sugerate', 'Suggested topics')}>
              {suggestions.slice(0,3).map(({ icon: Icon, ...item }) => <button key={item.label} type="button" disabled={preview || pending || !canChat} onClick={() => {setQuestion(item.question);input.current?.focus();}}>
                <Icon size={16} aria-hidden="true"/>
                <span>{item.label}</span>
                <ChevronRight size={16} aria-hidden="true"/>
              </button>)}
            </div>
            <details className="sc-ai-more-prompts"><summary>{t('Mai multe sugestii','More suggestions')}</summary>
              {suggestions.slice(3).map(item=><button type="button" key={item.label} disabled={preview||pending||!canChat}
                onClick={()=>{setQuestion(item.question);input.current?.focus();}}>{item.label}</button>)}
            </details></>}
          </div>}
        </div>
        <footer className="ac-ai-footer">
          {visibleTurns.length > 0 && !mechanic && <div className="ac-ai-quick-prompts"><button type="button" onClick={() => ask(suggestions[0].question, 'finance')} disabled={pending || loading || preview || !canChat}><BarChart3 size={14}/>{t('Costuri', 'Costs')}</button><button type="button" onClick={() => ask(suggestions[1].question, 'maintenance')} disabled={pending || loading || preview || !canChat}><CalendarDays size={14}/>{t('Revizii', 'Maintenance')}</button><button type="button" onClick={() => ask(suggestions[2].question)} disabled={pending || loading || preview || !canChat}><FileScan size={14}/>{t('Documente', 'Documents')}</button></div>}
          {!atBottom&&<button type="button" className="ac-ai-jump-bottom" onClick={()=>{autoScroll.current=true;setAtBottom(true);const el=messageScroll.current;if(el)el.scrollTo({top:el.scrollHeight,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});}}><ChevronDown size={16}/>{t('Ultimul mesaj','Latest message')}</button>}
          {notice && <p className="ac-ai-notice" role="status">{notice}</p>}
          {error && <p className="ac-ai-inline-error" role="alert">{error}</p>}
          <form className="ac-ai-composer" onSubmit={event => { event.preventDefault(); submitQuestion(); }}>
            <div className="ac-ai-composer-actions">
            <input ref={fileInput} type="file" className="ac-ai-file-input" accept="application/pdf,image/png,image/jpeg" aria-label={t('Scanează un document', 'Scan a document')} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (file) {setScanPreview(false);extract(file);} }}/>
            {scanAvailable && <button className="ac-ai-attach" type="button" title={t(`Scanează PDF sau imagine · maximum ${maxScanMb} MB`, `Scan PDF or image · maximum ${maxScanMb} MB`)} aria-label={t('Scanează un document sau o imagine', 'Scan a document or image')} disabled={preview || pending || (!available && !localScan)} onClick={() => fileInput.current?.click()}><Plus size={20}/></button>}
            </div>
            <textarea ref={input} aria-label={t('Întrebarea ta', 'Your question')} placeholder={mechanic?t('Descrie ce ai observat…','Describe what you noticed…'):t('Întreabă AutoCare…', 'Ask AutoCare…')} rows={1} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); submitQuestion(); } }} minLength={1} maxLength={600} value={question} onChange={event => setQuestion(event.target.value)} required disabled={preview || pending || !canChat}/>
            {pending&&pendingQuestion?<button className="ac-ai-send" type="button" aria-label={t('Oprește generarea','Stop generating')} onClick={()=>{action.current?.abort();setNotice(t('Generarea a fost oprită. Poți reîncerca.','Generation stopped. You can retry.'));}}><Square size={19}/></button>:<button className="ac-ai-send" type="submit"  aria-label={t('Trimite mesajul', 'Send message')} disabled={preview || pending || loading || !canChat || !question.trim()}><ArrowUp size={21}/></button>}
          </form>

          <details className="ac-ai-disclosure"><summary><ShieldCheck size={13}/>{t('Date și recomandări AI', 'AI data and advice')}<ChevronDown size={13}/></summary><p>{t('Întrebarea, istoricul recent și datele relevante ale mașinii sunt trimise furnizorului AI. Fișierele sunt folosite pentru extragerea datelor, nu ca atașamente în conversație. Recomandările nu înlocuiesc un diagnostic în service.', 'Your question, recent history and relevant vehicle data are sent to the AI provider. Files are used for data extraction, not as conversation attachments. Advice does not replace a professional inspection.')}</p></details>
        </footer>
      </section>
      </div>
      {historyOpen && <div className="ac-ai-history-overlay">
        <div className="ac-ai-history-backdrop" aria-hidden="true" onClick={closeHistory}/>
        <div ref={historyDrawer} className="ac-ai-history-drawer" role={drawerOpen ? 'dialog' : undefined} aria-modal={drawerOpen || undefined} aria-labelledby={drawerOpen ? 'ac-ai-history-title' : undefined} onKeyDown={event => {
          if (!drawerOpen || event.defaultPrevented || event.key !== 'Tab') return;
          const controls = historyPanel.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)');
          const first = controls?.[0];
          const last = controls?.[controls.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
          if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
        }}>
        <nav id="ac-ai-history" ref={historyPanel} className="ac-ai-history-panel" aria-labelledby="ac-ai-history-title">
          <div className="ac-ai-history-title">
            <h3 id="ac-ai-history-title">{t('Istoricul conversațiilor', 'Conversation history')}</h3>
            <button ref={historyClose} className="ac-ai-icon-button" type="button" onClick={closeHistory} aria-label={t('Închide istoricul', 'Close history')}><X size={18}/></button>
          </div>
          <button type="button" className="ac-ai-history-new" disabled={pending || loading} onClick={() => newConversation()}><Plus size={18}/>{t('Conversație nouă', 'New chat')}</button>
          <label className="ac-ai-history-search">
            <Search size={16}/>
            <input type="search" value={historyQuery} onChange={event => setHistoryQuery(event.target.value)} aria-label={t('Caută în istoric', 'Search history')} placeholder={t('Caută în istoric', 'Search history')}/>
          </label>
          <div className="ac-ai-history-views" role="group" aria-label={t('Filtru conversații', 'Filter conversations')}>
            {([
              ['active', t('Recente', 'Recent')], ['favorites', t('Favorite', 'Favorites')], ['archived', t('Arhivate', 'Archived')],
            ] as const).map(([view, label]) => <button type="button" key={view} aria-pressed={historyView === view} onClick={() => setHistoryView(view)}>{label}</button>)}
          </div>
          {rename && <form className="ac-ai-rename" onSubmit={saveTitle}>
            <label htmlFor="ac-ai-history-rename">{t('Titlul conversației', 'Conversation title')}</label>
            <input id="ac-ai-history-rename" autoFocus value={rename.title} maxLength={72} onFocus={event => event.currentTarget.select()} onChange={event => setRename({ ...rename, title: event.target.value })} required/>
            <button type="submit" disabled={pending || !rename.title.trim()}>{t('Salvează', 'Save')}</button>
            <button type="button" disabled={pending} onClick={() => setRename(null)}>{t('Anulează', 'Cancel')}</button>
          </form>}
          {drawerOpen && notice && <p className="ac-ai-notice" role="status">{notice}</p>}
          {drawerOpen && error && <p className="ac-ai-inline-error" role="alert">{error}</p>}
          <div className="ac-ai-history-list" aria-busy={loading}>
            {historySections.map(section => <section key={section.key}>
              <h4>{sectionNames[section.key]}</h4>
              <ul>{section.groups.map(group => <li className="ac-ai-history-item" key={group.id}>
                <button type="button" className="ac-ai-history-entry" aria-current={activeConversation === group.id ? 'true' : undefined} disabled={pending} onClick={() => {
                  historyRequest.current?.abort();
                  setActiveConversation(group.id);
                  setRename(null);
                  setPendingQuestion('');
                  setPartialAnswer('');
                  retry.current = null;
                  autoScroll.current = true;
                  setAtBottom(true);
                  if (drawerOpen) closeHistory();
                  setError('');
                }}>
                  {flags[group.id]?.favorite ? <Star size={15} fill="currentColor" aria-hidden="true"/> : <MessageSquareText size={15} aria-hidden="true"/>}
                  <strong>{group.title}</strong>
                </button>
                <ActionMenu portalContainer={historyDrawer} disabled={pending} label={t(`Opțiuni pentru „${group.title}”`, `Options for “${group.title}”`)}>
                  <button type="button" onClick={() => setRename({ id: group.id, title: group.title })}><Pencil size={17}/>{t('Redenumește conversația', 'Rename conversation')}</button>
                  <button type="button" onClick={() => changeConversationFlags(group.id, { pinned:!flags[group.id]?.pinned })}><Pin size={17}/>{flags[group.id]?.pinned?t('Desprinde conversația','Unpin conversation'):t('Fixează conversația','Pin conversation')}</button>
                  <button type="button" onClick={() => changeConversationFlags(group.id, { favorite:!flags[group.id]?.favorite })}><Star size={17}/>{flags[group.id]?.favorite ? t('Scoate din favorite','Remove from favorites') : t('Adaugă la favorite','Add to favorites')}</button>
                  <button type="button" onClick={() => changeConversationFlags(group.id, { archived:!flags[group.id]?.archived })}>{flags[group.id]?.archived ? <ArchiveRestore size={17}/> : <Archive size={17}/>} {flags[group.id]?.archived ? t('Restaurează conversația','Restore conversation') : t('Arhivează conversația','Archive conversation')}</button>
                  <button type="button" className="ac-action-danger" onClick={() => void removeConversation(group.id)}><Trash2 size={17}/>{t('Șterge conversația', 'Delete conversation')}</button>
                </ActionMenu>
              </li>)}</ul>
            </section>)}
            {loading && <p role="status">{t('Se încarcă…', 'Loading…')}</p>}
            {!loading && !historySections.length && <p>{groups.length ? t('Nicio conversație găsită.', 'No conversations found.') : t('Conversațiile vor apărea aici după primul răspuns.', 'Your conversations will appear here after the first reply.')}</p>}
          </div>
        </nav>
        </div>
      </div>}
      <button inert={drawerOpen} type="button" className="ac-ai-tools-toggle" aria-expanded={toolsOpen} onClick={() => setToolsOpen(open => !open)}><FileScan size={16}/>{t("Instrumente avansate și documente", "Advanced tools and documents")} <ChevronDown size={16}/></button>
      {toolsOpen && <aside className="ac-ai-tools" inert={drawerOpen}><div className="ac-ai-tools-heading"><strong>{t('Documente și rapoarte', 'Documents and reports')}</strong><button type="button" aria-label={t('Închide instrumentele', 'Close tools')} onClick={() => setToolsOpen(false)}><X size={20}/></button></div>
        <section className="card"><h3><Sparkles size={18} /> {t('Analiză și rapoarte', 'Analysis and reports')}</h3>
          {([
            ['analysis', t('Analizează mașina', 'Analyze vehicle')],
            ['finance', t('Compară cheltuielile lunare', 'Compare monthly expenses')],
            ['monthly', t('Generează raportul lunii curente', 'Generate current month report')],
            ['annual', t('Generează raportul anului curent', 'Generate current year report')],
          ] as const).map(([mode, label]) => <button key={mode} type="button" disabled={preview || pending || loading} onClick={() => ask(label, mode)}>{label} <ArrowUpRight size={14} /></button>)}
          <a href="/cont?tab=Plan+%C3%AEntre%C8%9Binere&drive=points" className="button"><MapPin size={17} /> {t("Hartă și navigație","Map and navigation")}</a>
        </section>
        {scanTools}
      </aside>}
    </div>
  );
}
