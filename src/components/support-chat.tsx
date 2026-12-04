'use client';
import {useChatViewport} from './use-chat-viewport';
import {Capacitor} from '@capacitor/core';
import {activateNativePush} from '@/lib/native-push-client';
import {requestConfirmation} from '@/components/premium-dialogs';

import {ConciergeCategory,ConciergeRating} from './application/concierge-controls';
import {ActionMenu} from './action-menu';
import {DocumentPreview} from './document-preview';
import { supportCategories } from '@/lib/support-categories';
import {FilterSelect} from '@/components/filter-select';

import { SupportCustomerPanel, SupportStatistics } from './support-operations';
import './support-center.css';
import {translateApplicationCopy} from '@/lib/application-language';
import {useApplicationLocale} from './application-locale';
import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, Fragment } from 'react';
import {
  Star,
  CarFront,
  Headset,
  Bell,
  BarChart3,
  MoreHorizontal,
  SlidersHorizontal,
  Inbox,
  Paperclip,
  PanelRight,
  Search,
  Send,
  CheckCheck,
  Trash2,
  RotateCcw,
  MessageSquare,
  ShieldCheck,
  ChevronLeft,
  LogOut,
  LogIn,
  LoaderCircle,
  RefreshCw,
  Copy,
  Reply,
  Camera,
  UserRound,
  X,
} from 'lucide-react';
export type Availability = { state: 'available'|'busy'|'offline'|'break'|'after_hours'|'maintenance'; message: { ro: string; en: string } };
type Thread = {
  id: string;
  userId: string;
  title: string;
  status: string;
  name: string;
  email: string;
  updatedAt: string;
  createdAt: string;
  workingAt?: string | null;
  category?: string;
  language?: string | null;
  platform?: string | null;
  assignedTo?: string | null;
  unreadCount?: number;
  priority?: string | null;
  workflow?: string | null;
  lastMessage?: {id:string;body:string;authorId:string|null;createdAt:string}|null;
};
type Message = {
  id: string;
  body: string;
  authorName: string;
  authorRole: string;
  authorId: string | null;
  createdAt: string;
};
type Detail = {
  thread: { id: string; status: string; assignedTo?: string | null };
  messages: Message[];
  hasMore: boolean;
  typing?: boolean;
  operatorOnline?: boolean;
  rating?: number | null;
  ratingComment?: string | null;
  attachments?: { id: string; messageId: string; name: string }[];
  receipts?: { userId: string; lastReadAt: string }[];
};
const roles: Record<string, string> = {
  user: 'Client',
  assistant: 'Asistent',
  admin: 'Administrator',
  founder: 'Fondator',
  superadmin: 'Super Administrator',
  system: 'Sistem',
};
async function supportRequest(accountId: string | undefined, path: string, method = 'GET', data?: unknown) {
  const r = await fetch('/api/v1/support/chat' + path, {
    method,
    headers: { ...(data ? { 'Content-Type': 'application/json' } : {}), ...(accountId ? { 'X-AutoCare-Account': accountId } : {}) },
    body: data ? JSON.stringify(data) : undefined,
    cache: 'no-store',
  });
  const out = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(out.error || 'Conexiunea cu suportul nu a reușit.');
  return out;
}
const initials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((x) => x[0])
    .join('')
    .toUpperCase();
export default function SupportChat({
  role,
  preview = false,
  onFeedback,
  historyView = false,
  onOpenConversation,
  initialThread,
  accountId,
  onAvailability,
  newRequest = 0,
  availability,
  onList,
}: {
  role: string;
  preview?: boolean;
  onFeedback?:()=>void;
  historyView?:boolean;
  onOpenConversation?:()=>void;
  initialThread?:string;
  accountId?: string;
  onAvailability?: (value: Availability) => void;
  newRequest?: number;
  availability?:Availability;
  onList?:()=>void;
}) {

  const locale=useApplicationLocale();
  async function request(path: string, method = 'GET', data?: unknown) {
    try {
      return await supportRequest(accountId, path, method, data);
    } catch (cause) {
      if (cause instanceof Error && cause.message === 'SESSION_CHANGED') {
        document.documentElement.style.visibility = 'hidden';
        window.location.reload();
      }
      throw cause;
    }
  }
  const en=locale==='en-GB',t=(ro:string,english:string)=>en?english:ro;
  const [view,setView]=useState<'inbox'|'statistics'>('inbox');
  const workspace=useRef<HTMLElement>(null);
  const conversationMenu=useRef<HTMLDetailsElement>(null);
  const [customerHistory,setCustomerHistory]=useState('');
  useEffect(()=>{
    function outside(event:PointerEvent){
      const menu=conversationMenu.current;
      if(menu?.open && event.target instanceof Node && !menu.contains(event.target)) menu.open=false;
    }
    function escape(event:KeyboardEvent){
      const menu=conversationMenu.current;
      if(event.key==='Escape'&&menu?.open){menu.open=false;menu.querySelector('summary')?.focus();}
    }
    document.addEventListener('pointerdown',outside);
    document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);};
  },[]);
  const sendLock = useRef(false);
  const composingNew = useRef(false);
  const newRequestSeen = useRef(0);
  const draftIds = useRef(new Map<string, string>());
  const drafts = useRef(new Map<string, string>());
  const cameraInput=useRef<HTMLInputElement>(null);
  const composerInput=useRef<HTMLTextAreaElement>(null);
  const attachmentInput=useRef<HTMLInputElement>(null);
const staff = ['assistant', 'admin', 'superadmin', 'founder'].includes(role);
  const [status, setStatus] = useState('open'),
    [threads, setThreads] = useState<Thread[]>([]),
    [counts, setCounts] = useState<Record<string, number>>({}),
    [selected, setSelected] = useState<string | null>(null),
    [detail, setDetail] = useState<Detail | null>(null),
    [query, setQuery] = useState(''),
    [priorityFilter, setPriorityFilter] = useState(''),
    [assigneeFilter, setAssigneeFilter] = useState(''),
    [categoryFilter, setCategoryFilter] = useState(''),
    [languageFilter, setLanguageFilter] = useState(''),
    [platformFilter, setPlatformFilter] = useState(''),
    [category, setCategory] = useState<keyof typeof supportCategories>('other'),
    [unreadOnly, setUnreadOnly] = useState(false),
    [profileOpen, setProfileOpen] = useState(false),
    [text, setText] = useState(''),
    [error, setError] = useState(''),
    [connectionError, setConnectionError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(!preview),
    [mobileThread, setMobileThread] = useState(false),
    [entered, setEntered] = useState(false),
    [olderBusy, setOlderBusy] = useState(false);
  useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(''),5000);return()=>clearTimeout(timer);},[notice]);
  const [team, setTeam] = useState<{ id: string; name: string; role: string }[]>([]);
  const [selfId, setSelfId] = useState('');
  const [previewDraft,setPreviewDraft]=useState(false);
  const [pendingFile,setPendingFile]=useState<{file:File;clientId:string;key:string}|null>(null);
  const draftFile=pendingFile?.key===(selected??'new') ? pendingFile : null;
  const [reply, setReply] = useState<Message | null>(null);
  const [serverQuery, setServerQuery] = useState('');
  const queryRef = useRef('');
  const jumpTo = useRef<string | null>(initialThread??null);
  const initialThreadPending = useRef(Boolean(initialThread));
  const typingAt = useRef(0);
  useEffect(() => {
    const timer = setTimeout(() => setServerQuery(query.trim().slice(0, 120)), 330);
    return () => clearTimeout(timer);
  }, [query]);
  const selectedRef = useRef<string | null>(null),
    statusRef = useRef(status),
    epoch = useRef(0),
    joined = useRef(new Set<string>()),
    cache = useRef<Record<string, Message[]>>({}),
    more = useRef<Record<string, boolean>>({}),
    scroll = useRef<HTMLDivElement>(null),
    follow = useRef(true),
    positions=useRef(new Map<string,number>()),
    restoreScroll=useRef<number|null>(null),
    polling = useRef(false),
    notificationBaseline = useRef(false),
    notifiedMessages = useRef(new Map<string, string>()),
    notificationEnabled = useRef(false);
  useEffect(() => {
    if (staff || newRequest === newRequestSeen.current) return;
    newRequestSeen.current = newRequest;
    if (sendLock.current) return;
    setStatus('open');
    setCustomerHistory('');
    setQuery('');
    composingNew.current = true;
    ++epoch.current;
    selectedRef.current = null;
    setSelected(null);
    setDetail(null);
    setReply(null);
    setText(drafts.current.get('new') ?? '');
    setError('');
    requestAnimationFrame(() => composerInput.current?.focus({preventScroll:true}));
  }, [newRequest, staff]);
  useChatViewport(workspace,true,'--support-height','data-compact',440,view+':'+staff+':'+historyView);
  useLayoutEffect(()=>{const input=composerInput.current;if(!input)return;input.style.height='auto';input.style.height=Math.min(110,input.scrollHeight)+'px';},[text,selected]);
  statusRef.current = status;
  queryRef.current = serverQuery;
  function merge(id: string, messages: Message[]) {
    const rows = Array.from(
      new Map([...(cache.current[id] || []), ...messages].map((m) => [m.id, m])).values(),
    ).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
    cache.current[id] = rows;
    return rows;
  }
  async function openThread(thread: Thread, announce = true) {
    composingNew.current = false;
    const turn = ++epoch.current;
    if (selectedRef.current !== thread.id) {
      const previousKey = selectedRef.current ?? 'new';
      if (composerInput.current?.value) drafts.current.set(previousKey, composerInput.current.value);
      setText(drafts.current.get(thread.id) ?? '');
      setReply(null);
    }
    setDetail(null);
    setProfileOpen(false);
    selectedRef.current = thread.id;
    setSelected(thread.id);
    setMobileThread(true);
    setError('');
    restoreScroll.current=positions.current.get(thread.id)??null;
    follow.current = restoreScroll.current===null;
    try {
      if (announce && staff && thread.status === 'open' && entered && (!thread.assignedTo || thread.assignedTo === selfId) && !joined.current.has(thread.id)) {
        await request('/' + thread.id + '/join', 'POST');
        joined.current.add(thread.id);
      }
      const result: Detail = await request('/' + thread.id);
      if (turn !== epoch.current) return;
      if (more.current[thread.id] === undefined) more.current[thread.id] = result.hasMore;
      setDetail({
        ...result,
        messages: merge(thread.id, result.messages),
        hasMore: more.current[thread.id],
      });
    } catch (e) {
      if (turn === epoch.current) setError((e as Error).message);
    }
  }
  async function refresh() {
    if (preview || polling.current) return;
    polling.current = true;
    const currentStatus = statusRef.current;
    const currentQuery = queryRef.current;
    try {
      const out = await request('?' + new URLSearchParams({ status: currentStatus, ...(currentQuery ? { q: currentQuery } : {}) }));
      if (currentStatus !== statusRef.current || currentQuery !== queryRef.current) return;
      if (accountId && (out.selfId !== accountId || out.role !== role && !(out.role === 'user' && !staff))) {
        document.documentElement.style.visibility = 'hidden';
        window.location.reload();
        return;
      }
      setConnectionError('');
      onAvailability?.(out.availability);
      setThreads(out.threads);
      if (out.selfId) setSelfId(out.selfId);
      setCounts(out.counts);
      if (currentStatus === 'open' && !currentQuery) {
        const next = new Map<string, string>();
        for (const thread of out.threads as Thread[]) {
          if (thread.status !== 'open' || (staff && thread.assignedTo && thread.assignedTo !== selfId)) continue;
          if (!thread.lastMessage) continue;
          next.set(thread.id, thread.lastMessage.id);
          const previous = notifiedMessages.current.get(thread.id);
          if (notificationBaseline.current && previous !== thread.lastMessage.id && thread.lastMessage.authorId !== selfId && Number(thread.unreadCount || 0) > 0) {

            if (!Capacitor.isNativePlatform() && notificationEnabled.current && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
              try {
                const title=t('Mesaj nou · AutoCare Suport', 'New message · AutoCare Support');
                const options={body:t('Deschide centrul de suport pentru a citi mesajul.', 'Open the support center to read the message.'),tag:'autocare-support-'+thread.id,icon:'/icon-192.png',data:{url:'/cont?tab=Centru%20de%20suport'}};
                const registration='serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
                if(registration) await registration.showNotification(title,options);
                else { const alert=new Notification(title,options); alert.onclick=()=>{window.focus();void openThread(thread,false);alert.close();}; }

              } catch { /* In-app alerts remain available when desktop notifications fail. */ }
            }
          }
        }
        notifiedMessages.current=next;notificationBaseline.current=true;
      }
      if (!selectedRef.current && !jumpTo.current && (composingNew.current || sendLock.current || drafts.current.get('new')?.trim())) return;
      if(initialThreadPending.current){
        initialThreadPending.current=false;
        const target=out.threads.find((thread:Thread)=>thread.id===initialThread);
        if(!target){
          jumpTo.current=null;
          composingNew.current=true;
          setError(t('Conversația nu este disponibilă în contul tău.','This conversation is unavailable in your account.'));
          return;
        }
      }
      const current =
        out.threads.find((t: Thread) => t.id === (jumpTo.current || selectedRef.current)) || out.threads[0];
      const jumped = current?.id && jumpTo.current === current.id;
      jumpTo.current = null;
      if (!current) {
        ++epoch.current;
        selectedRef.current = null;
        setSelected(null);
        setDetail(null);
        return;
      }
      if (current.id !== selectedRef.current) {
        setEntered(false);
        await openThread(current, false);
        if (!jumped) setMobileThread(false);
      } else {
        const turn = epoch.current;
        const result: Detail = await request('/' + current.id);
        if (turn === epoch.current) {
          if (more.current[current.id] === undefined) more.current[current.id] = result.hasMore;
          setDetail({
            ...result,
            messages: merge(current.id, result.messages),
            hasMore: more.current[current.id],
          });
        }
      }
    } catch (e) {
      setConnectionError((e as Error).message);
    } finally {
      setLoading(false);
      polling.current = false;
      if (currentStatus !== statusRef.current || currentQuery !== queryRef.current) void refresh();
    }
  }
  useEffect(() => {
    setError('');
    void refresh();
    if (preview) return;
    const timer = setInterval(() => {
      if (!document.hidden && navigator.onLine && (!historyView || staff)) void refresh();
    }, 6500);
    const onFocus = () => { if (!document.hidden && navigator.onLine) void refresh(); };
    const offline = () => setConnectionError(t('Conexiune indisponibilă. Mesajul rămâne în editor.', 'Connection unavailable. Your draft stays in the editor.'));
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onFocus);
    window.addEventListener('offline', offline);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onFocus);
      window.removeEventListener('offline', offline);
      document.removeEventListener('visibilitychange', onFocus);
      clearInterval(timer);
      ++epoch.current;
    };
  }, [status, preview, serverQuery, historyView, accountId]);
  useEffect(() => {
    if (typeof Notification !== 'undefined') notificationEnabled.current = Notification.permission === 'granted';
  }, [staff]);
  useEffect(() => {
    if (!staff || preview) return;
    void fetch('/api/v1/support/team', { cache: 'no-store', headers: accountId ? { 'X-AutoCare-Account': accountId } : undefined })
      .then(async (r) => {
        if (r.ok) { const result = await r.json(); setTeam(result.team); setSelfId(result.selfId); }
      })
      .catch(() => {});
  }, [staff, preview]);
  const lastId = detail?.messages.at(-1)?.id;
  useEffect(() => {
    if (
      preview ||
      !selected ||
      !lastId ||
      historyView ||
      detail?.thread.id !== selected ||
      view === 'statistics' ||
      document.hidden ||
      (staff && (!entered || (window.innerWidth <= 760 && !mobileThread)))
    )
      return;
    void request('/' + selected + '/read', 'POST', { messageId: lastId }).catch(() => {});
  }, [selected, lastId, preview, staff, mobileThread, view, entered, historyView, detail?.thread.id]);
  async function assign(assigneeId: string) {
    if (!selected || preview) return;
    setBusy(true);
    setError('');
    try {
      await request('/' + selected + '/assign', 'POST', { assigneeId: assigneeId || null });
      setEntered(false);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function stageFile(file:File) {
    if(preview||busy)return;
    if(!['application/pdf','image/png','image/jpeg'].includes(file.type)||file.size<1||file.size>2097152) {
      setError(t('Alege un PDF, JPEG sau PNG de cel mult 2 MB.','Choose a PDF, JPEG or PNG up to 2 MB.'));
      return;
    }
    setError('');
    setPendingFile({file,clientId:crypto.randomUUID(),key:selected??'new'});
  }
  async function upload(id:string,item:NonNullable<typeof pendingFile>) {
    const form=new FormData();
    form.set('file',item.file);form.set('clientId',item.clientId);
    const response=await fetch('/api/v1/support/chat/'+id+'/files',{
      method:'POST',body:form,headers:accountId?{'X-AutoCare-Account':accountId}:undefined,
    });
    if(!response.ok)throw Error((await response.json().catch(()=>({}))).error ||
      t('Atașamentul a rămas în mesaj. Încearcă din nou.','Your attachment is still queued. Try again.'));
    setPendingFile(previous=>previous?.clientId===item.clientId?null:previous);
  }

  useLayoutEffect(() => {
    const element=scroll.current;
    if(!element||!lastId||historyView)return;
    if(restoreScroll.current!==null){element.scrollTop=restoreScroll.current;restoreScroll.current=null;}
    else if(follow.current)element.scrollTop=element.scrollHeight;
  }, [lastId, selected,historyView]);
  async function send(e: FormEvent) {
    e.preventDefault();
    if ((!text.trim() && (!draftFile || !selected || detail?.thread.status!=='open')) || busy || sendLock.current || (staff && !canWrite) || (!staff && status === 'trashed')) return;
    if (preview) {
      setNotice('Previzualizare de design: mesajele nu sunt trimise.');
      return;
    }
    sendLock.current = true;
    setBusy(true);
    setError('');
    try {
      const conversationId = selected && detail?.thread.status === 'open' ? selected : undefined;
      if(!text.trim() && conversationId && draftFile){
        await upload(conversationId,draftFile);
        await refresh();
        return;
      }
      const draftKey = selected ?? 'new';
      const content = reply ? '↪ ' + reply.authorName + ': ' + reply.body.slice(0, 210).replace(/\s+/g, ' ') + '\n\n' + text.trim() : text.trim();
      if (content.length > 4000) throw new Error(t('Scurtează mesajul pentru a include citatul.', 'Shorten the message to include the quote.'));
      const payloadKey = JSON.stringify([conversationId, content, !conversationId && category]);
      const clientId = draftIds.current.get(payloadKey) ?? crypto.randomUUID();
      draftIds.current.set(payloadKey, clientId);
      const out = await request('', 'POST', {
        message: content, conversationId, clientId, language: en ? 'en' : 'ro',
        newConversation: !conversationId && composingNew.current,
        ...(!staff && !conversationId ? { category, platform: Capacitor.getPlatform() } : {}),
      });
      draftIds.current.delete(payloadKey);
      drafts.current.delete(draftKey);
      composingNew.current = false;
      setReply(null);
      setText('');
      if (selected) void request('/' + selected + '/typing', 'POST', { typing: false }).catch(() => {});
      typingAt.current = 0;
      selectedRef.current = out.threadId;
      setSelected(out.threadId);
      follow.current = true;
      if (out.message) {
        const messages = merge(out.threadId, [out.message]);
        setDetail(previous => previous && previous.thread.id === out.threadId ? { ...previous, messages }
          : { thread: { id: out.threadId, status: 'open' }, messages, hasMore: false });
      }
      if(draftFile) {
        setPendingFile(previous=>previous?.clientId===draftFile.clientId?{...previous,key:out.threadId}:previous);
        try { await upload(out.threadId,draftFile); }
        catch (failure) { await refresh(); throw failure; }
      }
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      sendLock.current = false;
      setBusy(false);
    }
  }
  async function change(thread: Thread, action: string) {
    if (preview) {
      setNotice('Previzualizare: conversațiile nu sunt modificate.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await request('/' + thread.id, 'PATCH', { action });
      if (action === 'trash' || action === 'restore') setEntered(false);
      setNotice(
        action === 'trash'
          ? 'Conversația a fost mutată în coș. O poți restaura.'
          : action === 'complete'
            ? 'Conversația a fost finalizată.'
            : action === 'restore'
              ? 'Conversația a fost restaurată.'
              : 'Conversația a fost redeschisă.',
      );
      delete more.current[thread.id];
      drafts.current.delete(thread.id);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function loadOlder() {
    if (!selected || !detail?.messages.length) return;
    setOlderBusy(true);
    try {
      const result: Detail = await request(
        '/' + selected + '?cursor=' + encodeURIComponent(detail.messages[0].id),
      );
      more.current[selected] = result.hasMore;
      follow.current = false;
      setDetail({ ...result, messages: merge(selected, result.messages) });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setOlderBusy(false);
    }
  }
  const current = threads.find((t) => t.id === selected);
  const visible = threads.filter(thread =>
    (!unreadOnly || !!thread.unreadCount) &&
    (!priorityFilter || (thread.priority ?? 'normal') === priorityFilter) &&
    (!categoryFilter || thread.category === categoryFilter) &&
    (!languageFilter || thread.language === languageFilter) &&
    (!platformFilter || thread.platform === platformFilter) &&
    (!assigneeFilter || (assigneeFilter === 'mine' ? !!selfId && thread.assignedTo === selfId : !thread.assignedTo)),
  );
  const customerThreads=visible.filter(thread=>!customerHistory||thread.status===customerHistory);
  const filterCount=[unreadOnly,priorityFilter,categoryFilter,languageFilter,platformFilter,assigneeFilter].filter(Boolean).length;
  function clearFilters(){setUnreadOnly(false);setPriorityFilter('');setCategoryFilter('');setLanguageFilter('');setPlatformFilter('');setAssigneeFilter('');}
  const canWrite = staff
    ? !!current && current.status === 'open' && detail?.thread.id === selected && !!selfId && current.assignedTo === selfId && entered
    : true;
  async function joinCurrent() {
    if(!current||busy||preview||!selfId)return;
    setBusy(true);setError('');
    try {
      await request('/'+current.id+'/join','POST');
      joined.current.add(current.id);setEntered(true);
      await refresh();
    }catch(e){setError((e as Error).message);}
    finally{setBusy(false);}
  }
  useEffect(() => {
    if (!staff || !canWrite || !selected || preview) return;
    const ping = () => {
      if (!document.hidden && navigator.onLine) void request('/' + selected + '/typing', 'POST', {}).catch(() => {});
    };
    ping();
    const timer = setInterval(ping, 26000);
    return () => clearInterval(timer);
  }, [staff, canWrite, selected, preview]);
  useEffect(() => {
    if (!staff || preview) return;
    const ping = () => {
      if (document.hidden || !navigator.onLine) return;
      void fetch('/api/v1/support/presence', {
        method: 'POST', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', ...(accountId ? { 'X-AutoCare-Account': accountId } : {}) },
        body: JSON.stringify({ busy: Boolean(canWrite) }),
      }).then(response => {
        if (!response.ok && response.status !== 429) setNotice(t('Disponibilitatea echipei nu s-a putut actualiza.', 'Could not update team availability.'));
      }).catch(() => setNotice(t('Disponibilitatea echipei nu s-a putut actualiza.', 'Could not update team availability.')));
    };
    ping();
    const timer = window.setInterval(ping, 22000);
    return () => window.clearInterval(timer);
  }, [staff, preview, canWrite, accountId]);
  function updateText(value: string) {
    setText(value);
    drafts.current.set(selected ?? 'new', value);
    if (!selected || preview || detail?.thread.status !== 'open' || !canWrite) return;
    const now = Date.now();
    if (value.trim() && now - typingAt.current < 3500) return;
    if (!value.trim() && !typingAt.current) return;
    typingAt.current = value.trim() ? now : 0;
    void request('/' + selected + '/typing', 'POST', { typing: !!value.trim() }).catch(() => {});
  }
  async function rateConversation(rating: number,comment:string) {
    if (!selected || busy || preview) return false;
    setBusy(true); setError('');
    try {
      const result = await request('/' + selected + '/rating', 'POST', { rating,comment });
      setDetail(previous => previous?.thread.id === selected ? { ...previous, rating: result.rating,ratingComment:result.comment } : previous);
      return true;
    } catch (error) { setError((error as Error).message); return false; }
    finally { setBusy(false); }
  }
  if (view==='statistics' && staff) return <section id="autocare-support" ref={workspace} className="support-workspace ac-support-center support-statistics-mode"><SupportStatistics preview={preview} onClose={()=>setView('inbox')}/></section>;
  return (
    <>

    <section id="autocare-support" ref={workspace}
      className={
        'support-workspace ac-support-center ' +
        (staff ? 'support-team' : 'support-client') +
        (mobileThread ? ' support-mobile-thread' : '') +
        (profileOpen && staff && current ? ' ac-support-with-profile' : '')
      }
    >
      {staff && (
        <aside className="support-sidebar">
          <h2 className="sc-inbox-heading"><Headset size={18} aria-hidden="true" />{t('Centru de suport', 'Support center')}</h2>
          <div className="support-filters">
            {[
              ['open', t('Active', 'Active')],
              ['completed', t('Finalizate', 'Completed')],
              ['trashed', t('Coș', 'Trash')],
            ].map(([key, label]) => (
              <button
                key={key}
                aria-pressed={status === key}
                onClick={() => {
                  selectedRef.current = null;
                  setSelected(null);
                  setDetail(null);
                  setStatus(key);
                }}
              >
                {label} <span>{counts[key] || 0}</span>
              </button>
            ))}
          </div>
          <label className="support-search">
            <Search size={16} />
            <input
              type="search"
              aria-label={t('Caută conversații', 'Search conversations')}
              placeholder={t('Nume, e-mail sau mesaj…', 'Name, email or message…')}
              value={query}
              maxLength={120}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="sc-inbox-toolbar">
            <button type="button" aria-pressed={unreadOnly} onClick={()=>setUnreadOnly(value=>!value)}><Inbox size={15}/>{t('Necitite','Unread')}</button>
            <button type="button" className="support-stats-trigger" onClick={()=>setView('statistics')}><BarChart3 size={15}/>{t('Statistici','Statistics')}</button>
          </div>
          <details className="sc-inbox-filters sc-control-fold">
            <summary><SlidersHorizontal size={16}/>{t('Filtre inbox','Inbox filters')}{filterCount>0&&<span>{filterCount}</span>}</summary>
            <div className="sc-filter-fields">
              <label>{t('Prioritate','Priority')}<FilterSelect value={priorityFilter} onChange={event => setPriorityFilter(event.target.value)}>
                <option value="">{t('Toate', 'All')}</option><option value="normal">{t('Normală', 'Normal')}</option><option value="high">{t('Ridicată', 'High')}</option><option value="urgent">{t('Urgentă', 'Urgent')}</option>
              </FilterSelect></label>
              <label>{t('Responsabil','Assignee')}<FilterSelect value={assigneeFilter} onChange={event => setAssigneeFilter(event.target.value)}>
                <option value="">{t('Toți', 'All')}</option><option value="mine">{t('Atribuite mie', 'Assigned to me')}</option><option value="unassigned">{t('Neatribuite', 'Unassigned')}</option>
              </FilterSelect></label>
            <label>{t('Categorie','Category')}<FilterSelect value={categoryFilter} onChange={event=>setCategoryFilter(event.target.value)}>
              <option value="">{t('Toate','All')}</option>
              {Object.entries(supportCategories).map(([key,value])=><option key={key} value={key}>{value[en ? 1 : 0]}</option>)}
            </FilterSelect></label>
            <label>{t('Limba','Language')}<FilterSelect value={languageFilter} onChange={event=>setLanguageFilter(event.target.value)}>
              <option value="">{t('Toate','All')}</option><option value="ro">Română</option><option value="en">English</option>
            </FilterSelect></label>
            <label>{t('Platformă','Platform')}<FilterSelect value={platformFilter} onChange={event=>setPlatformFilter(event.target.value)}>
              <option value="">{t('Toate','All')}</option><option value="web">Web</option><option value="android">Android</option><option value="ios">iOS</option>
            </FilterSelect></label>
              <button type="button" onClick={clearFilters}>{t('Resetează filtrele','Clear filters')}</button>
            </div>
          </details>
          <div className="support-thread-list">
            {loading ? (
              <p className="support-placeholder" role="status">{t('Se încarcă conversațiile…', 'Loading conversations…')}</p>
            ) : !visible.length ? (
              <p className="support-placeholder">{t('Nicio conversație găsită.', 'No conversations found.')}</p>
            ) : (
              visible.map((thread) => (
                <article
                  className={'support-thread ' + (selected === thread.id ? 'selected' : '')}
                  key={thread.id}
                >
                  <button className="support-thread-select" aria-pressed={selected===thread.id} onClick={() => { setEntered(false); void openThread(thread, false); }}>
                    <span data-user-content className="support-avatar">{initials(thread.name)}</span>
                    <span>
                      <strong data-user-content>
                        {thread.name}{' '}
                        {!!thread.unreadCount && (
                          <span className="pill soon">{thread.unreadCount} noi</span>
                        )}
                      </strong>
                      <small>{thread.email}</small>
                      <span data-user-content className="support-preview-text">{thread.lastMessage?.body || thread.title}</span>
                    </span>
                  </button>
                  <div className="support-thread-foot">
                    <time dateTime={thread.lastMessage?.createdAt || thread.updatedAt}>
                      {new Date(thread.lastMessage?.createdAt || thread.updatedAt).toLocaleString(locale, {
                        day: 'numeric',
                        month: 'short', hour:'2-digit', minute:'2-digit',
                      })}
                    </time>
                    <span className="support-thread-status">{thread.priority === 'urgent' ? 'Urgentă · ' : thread.priority === 'high' ? 'Prioritară · ' : ''}{thread.status !== 'open' ? (thread.status === 'completed' ? 'Finalizată' : 'În coș') : thread.workflow === 'waiting' ? 'În așteptare' : thread.assignedTo ? 'În lucru' : 'Nouă'}</span>
                  </div>
                </article>
              ))
            )}
          </div>
          <div className="support-sidebar-foot">
            <ShieldCheck size={15} />
            <span>Coșul păstrează conversațiile recuperabile.</span>
          </div>
        </aside>
      )}
      <div className="support-chat-panel" data-history={!staff&&historyView || undefined}>
        {!staff && historyView && <section className="support-request-list" aria-label={t('Cererile mele', 'My requests')}>
          <label className="sc-history-search"><Search size={16}/><input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder={t('Caută conversațiile tale','Search your conversations')} aria-label={t('Caută conversații','Search conversations')} /></label>
          <div className="sc-customer-filters">
            <label>{t('Stare','Status')}<FilterSelect value={status==='trashed'?'trashed':customerHistory} onChange={event=>{
              const next=event.target.value;
              setStatus(next==='trashed'?'trashed':'open');setCustomerHistory(next==='trashed'?'':next);
            }}><option value="">{t('Toate conversațiile','All conversations')}</option><option value="open">{t('Deschise','Open')}</option><option value="completed">{t('Finalizate','Completed')}</option><option value="trashed">{t('Coș de gunoi','Trash')}</option></FilterSelect></label>
            <label>{t('Categorie','Category')}<FilterSelect value={categoryFilter} onChange={event=>setCategoryFilter(event.target.value)}>
              <option value="">{t('Toate categoriile','All categories')}</option>{Object.entries(supportCategories).map(([key,value])=><option key={key} value={key}>{value[en?1:0]}</option>)}
            </FilterSelect></label>
            <button type="button" aria-pressed={unreadOnly} onClick={()=>setUnreadOnly(value=>!value)}><Inbox size={16}/>{t('Necitite','Unread')}</button>
          </div>
          {loading ? <p role="status">{t('Se încarcă…', 'Loading…')}</p> : customerThreads.length ? customerThreads.map(thread => (
            <button type="button" key={thread.id} onClick={() => { void openThread(thread, false); onOpenConversation?.(); }}>
              <span className="support-request-icon"><CarFront size={22} aria-hidden="true"/></span>
              <span className="support-request-content">
                <strong data-user-content>{thread.title}</strong><small>{supportCategories[thread.category as keyof typeof supportCategories]?.[en ? 1 : 0]}</small>
                {thread.lastMessage && <span className="support-request-excerpt" data-user-content>{thread.lastMessage.body}</span>}
              </span>
              <span className="support-request-meta">
                <time dateTime={thread.updatedAt}>{new Date(thread.updatedAt).toLocaleString(locale, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</time>
                <span className="support-request-indicators">
                  <span className="support-request-state" data-status={thread.status}>{thread.status === 'completed' ? t('Finalizată', 'Completed') : thread.status === 'trashed' ? t('În coș', 'In trash') : t('Deschisă', 'Open')}</span>
                  {!!thread.unreadCount && <span className="support-request-unread" aria-label={t(thread.unreadCount + ' mesaje necitite', thread.unreadCount + ' unread messages')}>{thread.unreadCount}</span>}
                </span>
              </span>
            </button>
          )) : <p role="status">{query||unreadOnly||categoryFilter||customerHistory
            ? t('Nicio conversație pentru aceste filtre.', 'No conversations match these filters.')
            : t('Nu există conversații aici. Poți trimite o solicitare din Centrul de suport.', 'There are no conversations here. You can send a request from the Support Center.')}</p>}
        </section>}

        {(!staff || current) && <header className="support-chat-header">
          {!staff && onList && <button className="sc-client-back" type="button" aria-label={t('Înapoi la conversații','Back to conversations')} onClick={onList}><ChevronLeft size={22}/></button>}
          {staff && (
            <button
              className="support-back"
              aria-label="Înapoi la conversații"
              onClick={() => setMobileThread(false)}
            >
              <ChevronLeft size={20} />
            </button>
          )}
          <span className="support-avatar strong">
            {staff ? <UserRound size={22} /> : <Headset size={21} />}
          </span>
          <div className="support-header-title">
            <h3>{staff ? current?.name || 'Conversație client' : t('Asistență AutoCare','AutoCare Support')}</h3>
            <p>
              {staff
                ? current?.email || 'Mesaje private · echipa AutoCare'
                : availability ? <span className="sc-presence" data-state={availability.state}>{({
                  available:t('Disponibilă','Available'),busy:t('Ocupată','Busy'),offline:t('Indisponibilă','Offline'),
                  break:t('În pauză','On a break'),after_hours:t('În afara programului','Outside support hours'),
                  maintenance:t('Mentenanță','Maintenance'),
                })[availability.state]}</span> : t('Mesaje private cu echipa noastră','Private messages with our team')}
            </p>
          </div>
          {staff && current ? (
            <div className="support-header-actions">
              <span className={'pill ' + (current.status === 'open' ? 'valid' : 'archived')}>
                {current.status === 'open'
                  ? current.workflow === 'waiting' ? 'În așteptare' : current.workingAt
                    ? 'În lucru'
                    : 'Nouă'
                  : current.status === 'completed'
                    ? 'Finalizată'
                    : 'În coș'}
              </span>
              <button type="button" aria-expanded={profileOpen} aria-controls="support-customer-panel" disabled={preview} onClick={() => setProfileOpen(open => !open)}><PanelRight size={17} /> {t('Profil','Profile')}</button>
            </div>
          ) : (
            <div className="support-header-actions">
              <ShieldCheck size={18} className="support-shield" />
              <span className="support-header-role">Conversație privată</span>
            </div>
          )}
          <details ref={conversationMenu} className="support-conversation-menu"><summary aria-label={t('Opțiuni conversație','Conversation options')}><MoreHorizontal size={21}/></summary><div className="support-conversation-menu-content" onClick={event=>{if(event.target instanceof Element && event.target.closest('button'))event.currentTarget.closest('details')?.removeAttribute('open');}}>{onFeedback && <button type="button" onClick={event => {
            event.currentTarget.closest('details')?.removeAttribute('open');
            onFeedback();
          }}><Star size={16}/>{t('Trimite feedback', 'Send feedback')}</button>}        {!staff && (
          <nav className="support-client-folders" aria-label="Arhiva conversațiilor">
            <button type="button" aria-pressed={status !== 'trashed'} onClick={() => { setStatus('open'); setSelected(null); selectedRef.current = null; setDetail(null); }}>
              <MessageSquare size={16}/> Conversație
            </button>
            <button type="button" aria-pressed={status === 'trashed'} onClick={() => { setStatus('trashed'); setSelected(null); selectedRef.current = null; setDetail(null); }}>
              <Trash2 size={16}/> Coș de gunoi
            </button>
          </nav>
        )}
        {staff && current && (
          <div className="support-session-bar">
            <div className="support-session-status">
              <strong>{current.status === 'open' ? current.assignedTo ? 'Conversație preluată' : 'Solicitare nouă' : current.status === 'completed' ? 'Conversație finalizată' : 'Conversație în coș'}</strong>
              <span>{current.assignedTo ? 'Responsabil: ' + (team.find((person) => person.id === current.assignedTo)?.name || 'membru al echipei') : 'Niciun membru nu a preluat încă solicitarea.'}</span>
            </div>
            <div className="support-session-actions">
              {current.status === 'open' && (!current.assignedTo || current.assignedTo === selfId) && (!entered ?
                <button type="button" className="support-session-enter" disabled={busy || preview || !selfId} onClick={()=>void joinCurrent()}><LogIn size={17}/> {current.assignedTo ? 'Intră în conversație' : 'Preia conversația'}</button>
                : <button type="button" className="support-session-exit" onClick={() => { setEntered(false); setNotice('Ai ieșit din conversație. Responsabilul rămâne atribuit.'); }}><LogOut size={17}/> Ieși din conversație</button>
              )}
              {current.status === 'open' && (role !== 'assistant' || !current.assignedTo || current.assignedTo === selfId) && (
                <button type="button" className="support-session-finish" disabled={busy} onClick={() => void change(current, 'complete')}><CheckCheck size={17}/> Finalizează</button>
              )}
              {current.status === 'open' && (role !== 'assistant' || !current.assignedTo || current.assignedTo === selfId) && <button type="button" className="support-session-delete" disabled={busy || preview} onClick={async () => { if (await requestConfirmation(t('Ștergi conversația? Aceasta se închide și se mută în coș, de unde poate fi restaurată.', 'Delete this conversation? It will be closed and moved to trash, where it can be restored.'))) void change(current, 'trash'); }}><Trash2 size={17}/>{t('Șterge','Delete')}</button>}
              {current.status === 'completed' && (
                <>
                  <button type="button" className="support-session-enter" disabled={busy} onClick={() => void change(current, 'reopen')}><RotateCcw size={17}/> Redeschide</button>
                  <button type="button" className="support-session-delete" disabled={busy} onClick={async () => { if (await requestConfirmation(translateApplicationCopy('Muți conversația în coș? Va putea fi restaurată.',locale==='ro-RO'?'ro':'en'))) void change(current, 'trash'); }}><Trash2 size={17}/> Șterge</button>
                </>
              )}
              {current.status === 'trashed' && (
                <button type="button" className="support-session-enter" disabled={busy} onClick={() => void change(current, 'restore')}><RotateCcw size={17}/> Restaurează</button>
              )}
            </div>
          </div>
        )}
        {!staff && current && (
          <div className="support-session-bar support-client-session">
            <div className="support-session-status">
              <strong>{current.status === 'open' ? t('Conversație activă', 'Active conversation') : current.status === 'completed' ? t('Conversație încheiată', 'Conversation ended') : t('Conversație în coș', 'Conversation in trash')}</strong>
              <span>{current.status === 'open' ? t('Tu decizi când închei conversația.', 'You choose when to end the conversation.') : t('Istoricul rămâne disponibil aici.', 'Your history remains available here.')}</span>
            </div>
            <div className="support-session-actions">
              {current.status === 'open' && <button type="button" className="support-session-finish" disabled={busy || preview} onClick={async () => { if (await requestConfirmation(t('Închei conversația? Mesajele rămân în istoric.', 'End this conversation? Messages stay in your history.'))) void change(current, 'complete'); }}><CheckCheck size={17}/>{t('Încheie', 'End chat')}</button>}
              {current.status !== 'trashed' && <button type="button" className="support-session-delete" disabled={busy || preview} onClick={async () => { if (await requestConfirmation(t('Ștergi conversația? Aceasta se închide și se mută în coș, de unde poate fi restaurată.', 'Delete this conversation? It will be closed and moved to trash, where it can be restored.'))) void change(current, 'trash'); }}><Trash2 size={17}/>{t('Șterge', 'Delete')}</button>}
              {current.status === 'trashed' && <button type="button" className="support-session-enter" disabled={busy || preview} onClick={() => void change(current, 'restore')}><RotateCcw size={17}/>{t('Restaurează', 'Restore')}</button>}
            </div>
          </div>
        )}
        {
          <div className="support-notification-optin">
            <button type="button" onClick={async () => {
              if (Capacitor.isNativePlatform()) {
                try {
                  await activateNativePush(true, accountId);
                  setNotice(t('Notificările AutoCare sunt activate pe telefon.', 'AutoCare notifications are enabled on this phone.'));
                } catch (error) {
                  setNotice(error instanceof Error ? error.message : t('Notificările AutoCare nu au putut fi activate.', 'AutoCare notifications could not be enabled.'));
                }
                return;
              }
              if (typeof Notification === 'undefined') { setNotice('Browserul nu permite notificări desktop.'); return; }
              let permission: NotificationPermission;
              try { permission = await Notification.requestPermission(); } catch { setNotice(t('Verifică permisiunile pentru notificări ale dispozitivului.', 'Check your device notification permissions.')); return; }
              notificationEnabled.current = permission === 'granted';
              setNotice(permission === 'granted' ? 'Notificările pentru mesaje noi sunt activate în acest browser.' : 'Permite notificările din setările browserului pentru a primi alerte.');
            }}><Bell size={14}/>{t('Notificări pentru mesaje noi','New message notifications')}</button>
          </div>
        }
</div></details>
        </header>}
        {staff && current?.assignedTo && current.assignedTo !== selfId && (
          <div className="support-notice" role="status">Conversația este preluată de {team.find((person) => person.id === current.assignedTo)?.name || 'alt membru al echipei'}. O poți consulta, dar nu poți răspunde.</div>
        )}
        {(error || connectionError) && (
          <div role="alert" className="support-error">
            {error || connectionError}
            <button onClick={() => void refresh()} aria-label={t('Reîncearcă încărcarea','Retry loading')}>
              <RefreshCw size={15} />
            </button>
          </div>
        )}
        {notice && (
          <div role="status" className="support-notice">
            {notice}
            <button aria-label="Închide mesajul" onClick={() => setNotice('')}>
              <X size={14} />
            </button>
          </div>
        )}
        <div
          className="support-messages"
          ref={scroll}
          onScroll={() => {
            const el = scroll.current;
            if (el&&!historyView) {
              follow.current=el.scrollHeight-el.scrollTop-el.clientHeight<80;
              if(selected) {if(follow.current)positions.current.delete(selected);else positions.current.set(selected,el.scrollTop);}
            }
          }}
          role="log"
          aria-label="Mesajele conversației"
          aria-live="polite"
        >
          {detail?.hasMore && (
            <button className="support-older" disabled={olderBusy} onClick={() => void loadOlder()}>
              {olderBusy ? 'Se încarcă…' : 'Încarcă mesaje anterioare'}
            </button>
          )}
          {detail?.messages.length ? (
            detail.messages.map((message,index) => {
              const previous=detail.messages[index-1];
              const group=!!previous&&message.authorRole!=='system'&&previous.authorRole!=='system'&&
                previous.authorId===message.authorId&&previous.authorRole===message.authorRole&&
                new Date(previous.createdAt).toDateString()===new Date(message.createdAt).toDateString()&&
                Date.parse(message.createdAt)-Date.parse(previous.createdAt)<300000;
              return <Fragment key={message.id}>{(index===0||new Date(detail.messages[index-1].createdAt).toLocaleDateString(locale)!==new Date(message.createdAt).toLocaleDateString(locale))&&<div className="support-day-divider"><time dateTime={message.createdAt}>{new Date(message.createdAt).toLocaleDateString(locale)===new Date().toLocaleDateString(locale)?t('Azi','Today'):new Date(message.createdAt).toLocaleDateString(locale,{day:'numeric',month:'long',year:'numeric'})}</time></div>}{message.authorRole === 'system' ? (
                <div className="support-system-message" key={message.id}>
                  <ShieldCheck size={14} />
                  <span className="support-auto-label">{t('Mesaj automat','Automated message')}</span><span data-user-content>{message.body}</span>
                  <time>
                    {new Date(message.createdAt).toLocaleTimeString(locale, {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </time>
                </div>
              ) : (
                <article
                  className={
                    'support-message ' + (group?'sc-message-continuation ':'') +
                    (message.authorId && message.authorId === selfId ? 'is-own' : 'is-received')
                  }
                  key={message.id}
                  data-message-party={message.authorRole === 'user' ? 'customer' : 'team'}
                >
                  {!group && (!message.authorId || message.authorId !== selfId) && <span className="support-message-avatar" aria-hidden="true"><Headset size={15}/></span>}
                  {!group && (!message.authorId || message.authorId!==selfId || staff) && <div className="support-message-meta">
                    <strong>{message.authorName}</strong>
                    <span className={'support-rank rank-' + message.authorRole}>
                      {en ? ({user:'Customer',assistant:'Agent',admin:'Administrator',founder:'Founder',superadmin:'Super Administrator'}[message.authorRole] ?? 'Customer') : roles[message.authorRole] || 'Client'}
                    </span>
                  </div>}
                  <p data-user-content>{message.body}</p>
                  <div className="sc-message-actions"><ActionMenu label={t('Acțiuni mesaj','Message actions')}>
                    <button type="button" aria-label={t('Copiază mesajul','Copy message')} onClick={()=>{
                      void navigator.clipboard.writeText(message.body).then(()=>setNotice(t('Mesaj copiat.','Message copied.')))
                        .catch(()=>setError(t('Mesajul nu a putut fi copiat.','Could not copy the message.')));
                    }}><Copy size={13}/></button>
                    {canWrite && detail.thread.status === 'open' && <button type="button" aria-label={t('Citează mesajul','Quote message')} onClick={()=>{
                      setReply(message);requestAnimationFrame(()=>composerInput.current?.focus());
                    }}><Reply size={14}/></button>}
                  </ActionMenu></div>
                  {detail.attachments
                    ?.filter((f) => f.messageId === message.id)
                    .map((f) => (
                      <div key={f.id} className="support-file">
                        <a href={'/api/v1/support/files/' + f.id + '?view=1'} target="_blank" rel="noopener noreferrer">{f.name} · Previzualizează</a>
                        <a href={'/api/v1/support/files/' + f.id}>Descarcă</a>
                      </div>
                    ))}
                  {message.authorId &&
                    detail.receipts?.some(
                      (r) =>
                        r.userId !== message.authorId &&
                        (message.authorRole === 'user' ? r.userId === current?.assignedTo : r.userId === current?.userId) &&
                        new Date(r.lastReadAt) >= new Date(message.createdAt),
                    ) && <small className="support-read-receipt"><CheckCheck size={12}/>{t('Citit','Read')}</small>}
                  <time dateTime={message.createdAt}>
                    {new Date(message.createdAt).toLocaleString(locale, {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </time>
                </article>
              )}</Fragment>;
            })
          ) : (
            <div className={"support-empty" + (!staff ? " support-welcome-bubble" : "")}>
              <div>
                <MessageSquare size={25} strokeWidth={1.6} aria-hidden="true" />
              </div>
              <h3>{staff ? current ? t('Încă nu sunt mesaje', 'No messages yet') : t('Inbox de suport', 'Support inbox') : t('Cu ce te putem ajuta?', 'How can we help?')}</h3>
              <p>
                {staff
                  ? current ? t('Mesajele acestei conversații vor apărea aici.', 'Messages in this conversation will appear here.')
                    : visible.length ? t('Alege o conversație din listă pentru a vedea mesajele.', 'Select a conversation to view its messages.')
                    : t('Solicitările care corespund filtrelor selectate vor apărea aici.', 'Requests matching your filters will appear here.')
                  : t('Scrie echipei AutoCare și vei vedea răspunsurile în această conversație.', 'Message the AutoCare team to get help in this conversation.')}
              </p>
            </div>
          )}
        </div>
        {detail?.typing && <p className="support-typing-label" role="status">{staff ? t('Clientul scrie…','Customer is typing…') : t('Operatorul scrie…','Agent is typing…')}</p>}
        {!staff && current?.status === 'completed' && (
          <ConciergeRating key={current.id} rating={detail?.rating} comment={detail?.ratingComment}
            en={en} disabled={busy||preview} onSave={rateConversation}/>
        )}
        {!staff && !historyView && status!=='trashed' && detail?.thread.status!=='open' &&
          <section className="sc-topic-strip"><ConciergeCategory value={category} onChange={setCategory} en={en} disabled={busy||preview}/></section>}
        {staff && !current ? null : (staff && !canWrite) || (!staff && status === 'trashed') ? (
          <footer className="support-readonly">
            <ShieldCheck size={16} />
            <span>
              {!current
                ? 'Selectează o conversație activă pentru a răspunde.'
                : current.status === 'trashed'
                  ? 'Conversația este în coș. Restaureaz-o pentru a o administra.'
                  : current.status === 'completed' ? t('Conversație finalizată. O poți redeschide din acțiuni.', 'Completed conversation. Reopen it from the actions menu.')
                  : current.assignedTo === selfId ? t('Intră în conversație ca să răspunzi.', 'Join the conversation to reply.')
                  : t('Preia conversația înainte să răspunzi.', 'Take ownership of the conversation to reply.')}
            </span>
            {staff&&current?.status==='open'&&(!current.assignedTo||current.assignedTo===selfId)&&!entered&&
              <button className="sc-join-action" type="button" disabled={busy||preview||!selfId} onClick={()=>void joinCurrent()}><LogIn size={16}/>{current.assignedTo?t('Intră în conversație','Join conversation'):t('Preia conversația','Take conversation')}</button>}
          </footer>
        ) : (
          <form className="support-composer" onSubmit={send} aria-busy={busy}>

            {draftFile&&<div className="sc-attachment-draft">
              <Paperclip size={17}/><span data-user-content>{draftFile.file.name}</span>
              <small>{Math.ceil(draftFile.file.size/1024)} KB</small>
              <button type="button" onClick={()=>setPreviewDraft(true)}>{t('Vezi','Preview')}</button>
              <button type="button" disabled={busy} onClick={()=>setPendingFile(null)} aria-label={t('Elimină atașamentul','Remove attachment')}><X size={17}/></button>
            </div>}
            {!staff && detail?.thread.status === 'completed' && (
              <p className="support-composer-hint">
                Solicitarea anterioară a fost finalizată. Un mesaj nou deschide o conversație nouă.
              </p>
            )}
            {reply && <section className="sc-quoted" aria-label={t('Mesaj citat','Quoted message')}>
              <span data-user-content>{reply.authorName} · {reply.body.slice(0,120)}</span>
              <button type="button" aria-label={t('Elimină citatul','Remove quote')} onClick={()=>setReply(null)}><X size={15}/></button>
            </section>}
            {staff && <details className="support-quick-reply-menu"><summary>{t('Răspuns rapid','Quick reply')}</summary><label className="support-quick-reply"><span className="sr-only">Răspuns rapid</span>
              <FilterSelect value="" onChange={event => { if (event.target.value) setText(previous => previous ? previous + '\n' + event.target.value : event.target.value); }}>
                <option value="">{t('Alege un răspuns', 'Choose a reply')}</option>
                <option value={t('Bună ziua! Îți mulțumim pentru mesaj. Cum te putem ajuta?', 'Hello! Thank you for reaching out. How can we help?')}>{t('Salut și preluare','Greeting')}</option>
                <option value={t('Ne poți spune în ce secțiune apare problema și ce mesaj vezi pe ecran?', 'Which section are you in, and what message do you see?')}>{t('Cere detalii','Request information')}</option>
                <option value={t('Am înregistrat problema. Verificăm pașii și îți scriem când avem o actualizare.', 'We’ve logged the issue and will follow up here with an update.')}>{t('Confirmare problemă','Acknowledge issue')}</option>
                <option value={t('Poți încerca din nou și să ne spui dacă problema se mai reproduce?', 'Could you try again and let us know if the problem still occurs?')}>{t('Verificare remediere','Verify resolution')}</option>
                <option value={t('Dacă mai ai nevoie de ajutor, scrie-ne aici. Îți mulțumim!', 'If you need anything else, write to us here. Thank you!')}>{t('Încheiere','Closing')}</option>
              </FilterSelect>
            </label></details>}
            <div>
              <div className="support-input-shell"><textarea ref={composerInput}
                disabled={busy || preview}
                aria-label={t('Mesaj către suport','Support message')}
                placeholder={staff ? t('Scrie un răspuns clientului…','Write a reply…') : t('Scrie un mesaj…','Write a message…')}
                value={text}
                onChange={e => updateText(e.target.value)}
                onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit(); } }}
                maxLength={4000}
                rows={1}
              />            {<label className="support-upload" title={!selected?t('Adaugă și un mesaj pentru a deschide solicitarea.','Add a message to open the request.'):undefined}>
                <span className="support-upload-trigger" title={t('Atașează PDF sau imagine · max. 2 MB','Attach PDF or image · max. 2 MB')}><Paperclip size={18} /><span>{t('Atașează','Attach')}</span></span>
                <input
                  ref={attachmentInput} type="file" aria-label={t('Atașează document','Attach document')}
                  accept="application/pdf,image/png,image/jpeg"
                  disabled={busy || preview}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) stageFile(file);
                    e.target.value = '';
                  }}
                />
              </label>}
              <input ref={cameraInput} type="file" accept="image/*" capture="environment" hidden onChange={event=>{
                const file=event.target.files?.[0];if(file) stageFile(file);event.target.value='';
              }}/>
              <button type="button" className="sc-camera" aria-label={t('Fotografiază','Take photo')} disabled={busy || preview}
                onClick={()=>cameraInput.current?.click()}><Camera size={18}/></button>
</div>
              <button
                className="primary"
                aria-label={t('Trimite mesajul','Send message')}
                type="submit"
                disabled={busy || preview || (!text.trim() && (!draftFile || detail?.thread.status!=='open'))}
              >
                {busy ? <LoaderCircle className="support-spin" size={19} /> : <Send size={19} />}
                <span>{t('Trimite','Send')}</span>
              </button>
            </div>
            <p>
              <ShieldCheck size={12} />
              <span>Conversație privată cu echipa AutoCare</span>
              <small>{text.length}/4000 · {t('Enter trimite', 'Enter to send')}</small>
            </p>
          </form>
        )}
      </div>
      {previewDraft&&draftFile&&<DocumentPreview source={{file:draftFile.file,name:draftFile.file.name,mime:draftFile.file.type,kind:'original'}}
        onClose={()=>setPreviewDraft(false)}/>}
      {staff && profileOpen && current && !preview && <button type="button" className="support-profile-backdrop" aria-label={t('Închide profilul','Close profile')} onClick={()=>setProfileOpen(false)}/> }
      {staff && profileOpen && current && !preview && <SupportCustomerPanel
        key={current.id} id={current.id} locale={locale}
        request={{category:supportCategories[current.category as keyof typeof supportCategories]?.[en?1:0]??supportCategories.other[en?1:0],
          status:current.status,date:current.createdAt,files:detail?.attachments??[]}}
        editable={!!selfId && current.assignedTo === selfId && current.status === 'open'}
        assignedName={team.find(person => person.id === current.assignedTo)?.name ?? (current.assignedTo ? 'Membru al echipei' : 'Neatribuit')}
        transfer={role !== 'assistant' && selfId && current.status === 'open' && (!current.assignedTo || current.assignedTo === selfId) ? { value: current.assignedTo ?? '', team, onAssign: assign } : undefined}
        onChange={refresh} onClose={() => setProfileOpen(false)} openHistory={(id, nextStatus) => {
          jumpTo.current = id;
          setQuery(''); setUnreadOnly(false); setAssigneeFilter(''); setPriorityFilter('');
          if (nextStatus !== status) setStatus(nextStatus);
          else void refresh();
        }}
      />}
    </section></>
  );
}
