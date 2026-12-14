'use client';

import './application/signature39-menus.css';
import './application/signature37.css';
import {SignaturePlot} from './application/signature-plot';
import {requestConfirmation} from '@/components/premium-dialogs';

import {FilterSelect} from '@/components/filter-select';

import FeedbackWorkspace from './feedback-workspace';
import './feedback.css';
import './filter-select.css';
import {PremiumDateInput} from './premium-date-input';
import { relevantResults } from '@/lib/relevant-search';
import {translateApplicationCopy} from '@/lib/application-language';
import {useApplicationLocale} from './application-locale';
import { useEffect, useState, useRef, type FormEvent } from 'react';
import {
  LayoutDashboard,
  Mail,
  Users,
  Shield,
  Star,
  Tag,
  MessageSquare,
  ScrollText,
  Settings,
  ArrowLeft,
  Search,
  ChevronLeft,
  ChevronRight,
  LockKeyhole,
  Radio,
  ArrowUpRight,
} from 'lucide-react';
import SupportChat from './support-chat';
import SupportAvailabilitySettings from './support-availability-settings';
import './application/signature-support.css';
import './signature-form.css';
import './founder-signature.css';
import './founder-responsive-layout.css';
import BillingCatalogAudit from './billing-catalog-audit';
import SearchConsoleSettings from './search-console-settings';
import GoogleMailSettings from './google-mail-settings';
import MailCenter from './mail-center';
import FounderReleaseCenter from './founder-release-center';
import { savings } from '@/lib/pricing-display';
import type { founderOverview, founderUsers, founderUserDetail, founderAudit } from '@/lib/founder';
type Overview = Awaited<ReturnType<typeof founderOverview>>;
type UsersData = Awaited<ReturnType<typeof founderUsers>>;
type User = UsersData['rows'][number];
type Detail = Awaited<ReturnType<typeof founderUserDetail>>;
type Audit = Awaited<ReturnType<typeof founderAudit>>;
const nav = [
  ['Overview', LayoutDashboard, 'Prezentare generală', 'Overview'],
  ['Utilizatori', Users, 'Utilizatori', 'Users'],
  ['Roluri și permisiuni', Shield, 'Roluri și permisiuni', 'Roles and permissions'],
  ['Abonamente', Star, 'Abonamente', 'Subscriptions'],
  ['Prețuri', Tag, 'Prețuri', 'Pricing'],
  ['Chat și suport', MessageSquare, 'Chat și suport', 'Chat and support'],
  ['Feedback utilizatori', MessageSquare, 'Feedback utilizatori', 'User feedback'],
  ['Jurnal de audit', ScrollText, 'Jurnal de audit', 'Audit log'],
  ['Mail Center', Mail, 'Mail Studio', 'Mail Studio'],
  ['Versiuni', Radio, 'Centrul de versiuni', 'Release Center'],
  ['Setări administrative', Settings, 'Setări administrative', 'Admin settings'],
] as const;
const formatMoney = (b: number,locale:string) =>
  new Intl.NumberFormat(locale, { style: 'currency', currency: 'RON' }).format(b / 100);
const labels: Record<string, string> = {
  founder: 'Fondator',
  superadmin: 'Super Admin',
  admin: 'Administrator',
  assistant: 'Asistent',
  user: 'Client',
};
async function api(path: string, method = 'GET', body?: unknown) {
  const r = await fetch('/api/v1/founder/' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const out = await r.json();
  if (!r.ok) throw new Error(out.error || 'Operațiunea nu a reușit.');
  return out;
}
function Pagination({
  page,
  total,
  size,
  change,
}: {
  page: number;
  total: number;
  size: number;
  change: (p: number) => void;
}) {
  return (
    <div className="founder-pagination">
      <span>
        {total} rezultate · Pagina {page} din {Math.max(1, Math.ceil(total / size))}
      </span>
      <div>
        <button
          aria-label="Pagina anterioară"
          disabled={page <= 1}
          onClick={() => change(page - 1)}
        >
          <ChevronLeft size={17} />
        </button>
        <button
          aria-label="Pagina următoare"
          disabled={page * size >= total}
          onClick={() => change(page + 1)}
        >
          <ChevronRight size={17} />
        </button>
      </div>
    </div>
  );
}
export default function FounderPanel({ initial, name, accountId }: { initial: Overview; name: string; accountId: string }) {

  const [sectionQuery, setSectionQuery] = useState('');
  const [appearance, setAppearance] = useState<'auto'|'light'|'dark'>('auto');
  useEffect(() => {
    try {
      const value = localStorage.getItem('autocare:founder-theme');
      if (value === 'light' || value === 'dark') setAppearance(value);
    } catch { /* Optional browser preferences. */ }
  }, []);
  const locale=useApplicationLocale();
  const t = (ro: string, en: string) => locale.startsWith('en') ? en : ro;
  const money=(b:number)=>formatMoney(b,locale);
  const [tab, setTab] = useState('Overview'),
    [overview, setOverview] = useState(initial),
    [users, setUsers] = useState<UsersData | null>(null),
    [audit, setAudit] = useState<Audit | null>(null),
    [page, setPage] = useState(1),
    [q, setQ] = useState(''),
    [query, setQuery] = useState(''),
    [role, setRole] = useState(''),
    [premiumFilter, setPremiumFilter] = useState(''),
    [selected, setSelected] = useState<User | null>(null),
    [detail, setDetail] = useState<Detail | null>(null),
    [detailsLoading,setDetailsLoading] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [duration, setDuration] = useState('1');
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has('gmail') || params.has('mail')) setTab('Mail Center');
    if (params.get('support')==='inbox') setTab('Chat și suport');
  }, []);
  const detailsRef = useRef<HTMLElement>(null);
  const selectionRequest=useRef(0);
  const userPane = ['Utilizatori', 'Roluri și permisiuni', 'Abonamente'].includes(tab);
  async function loadUsers() {
    const result: UsersData = await api(
      'users?' +
        new URLSearchParams({ page: String(page), q: query, role, premium: premiumFilter }),
    );
    setUsers(result);
    setSelected((old) => (old ? result.rows.find((u) => u.id === old.id) || old : null));
  }
  async function refresh() {
    setOverview(await api('overview'));
    if (userPane) await loadUsers();
    if (selected) {
      const request=selectionRequest.current;
      const next=await api('users/' + selected.id);
      if(request===selectionRequest.current)setDetail(next);
    }
  }
  useEffect(() => {
    setError('');
    if (userPane) void loadUsers().catch((e) => setError(e.message));
    if (tab === 'Jurnal de audit')
      void api('audit?' + new URLSearchParams({ page: String(page), q: query }))
        .then(setAudit)
        .catch((e) => setError(e.message));
  }, [tab, page, query, role, premiumFilter]);
  async function act(work: () => Promise<unknown>, message: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await work();
      await refresh();
      setNotice(message);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const feedbackDirty=useRef(false),feedbackSaving=useRef(false);
  async function navigate(t: string) {
    if(feedbackSaving.current||feedbackDirty.current&&!await requestConfirmation(locale==='en-GB'?'Discard unsaved feedback changes?':'Renunți la modificările nesalvate din feedback?'))return;
    ++selectionRequest.current;
    setTab(t);
    setPage(1);
    setQ('');
    setQuery('');
    setRole('');
    setPremiumFilter('');
    setSelected(null);
    setDetail(null);
    setDetailsLoading(false);
    setError('');
    setNotice('');
  }
  async function choose(user: User) {
    const request=++selectionRequest.current;
    setDuration('1');
    setSelected(user);
    setDetailsLoading(true);
    setDetail(null);
    setError('');
    try {
      const detail=await api('users/' + user.id);
      if(request!==selectionRequest.current)return;
      setDetail(detail);
      detailsRef.current?.scrollIntoView({
        block: 'start',
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      });
    } catch (e) {
      if(request===selectionRequest.current)setError((e as Error).message);
    } finally {
      if(request===selectionRequest.current)setDetailsLoading(false);
    }
  }
  const price = overview.pricing;
  const saving = savings(price.monthlyBani, price.annualBani);
  function search(e: FormEvent) {
    e.preventDefault();
    setQuery(q);
    setPage(1);
  }
  const searchInput = <label className="founder-tool-search"><Search size={17} aria-hidden="true" />
    <span className="sr-only">{locale === 'en-GB' ? 'Find a section' : 'Caută o secțiune'}</span>
    <input type="search" value={sectionQuery} onChange={event=>setSectionQuery(event.target.value)}
      placeholder={locale === 'en-GB' ? 'Find a section…' : 'Caută o secțiune…'} />
  </label>;
  return (
    <div className="founder-shell founder-signature" data-workspace={tab==='Mail Center'?'mail':tab==='Chat și suport'?'support':undefined} data-appearance={appearance} data-language={locale.startsWith('en')?'en':'ro'} data-overview={tab==='Overview'}>
      <aside className="founder-sidebar">
        <a href="/cont" className="founder-brand">
          <span>
            <Shield size={24} />
          </span>
          AutoCare <small>CONTROL</small>
        </a>
        <div className="founder-owner">
          <span className="founder-owner-dot" /> SPAȚIUL FONDATORULUI
        </div>
        {searchInput}
        <nav className="rg-founder-menu" aria-label={t('Panou Fondator','Founder console')}>
          {relevantResults(nav, sectionQuery, ([key,,ro,en]) => [t(ro,en),key,ro,en]).map(([label, Icon, ro, en]) => (
            <button
              aria-current={tab === label ? 'page' : undefined}
              className={tab === label ? 'active' : ''}
              key={label}
              onClick={() => navigate(label)}
            >
              <Icon size={17} />
              {t(ro,en)}{label === 'Mail Center' && overview.mailPending > 0 && <span className="mail-pending-badge" aria-label="Cereri în așteptare">{overview.mailPending}</span>}
            </button>
          ))}
        </nav>
        <a href="/cont" className="founder-back">
          <ArrowLeft size={16} /> Înapoi în garaj
        </a>
        <div className="founder-profile">
          <span>{name[0]?.toUpperCase()}</span>
          <div>
            <strong>{name}</strong>
            <small>Fondator · verificat pe server</small>
          </div>
          <LockKeyhole size={15} />
        </div>
      </aside>
      <main className="founder-main">
        <header className="founder-page-header">
          <div className={tab==='Mail Center'?'sr-only':undefined}>
            <p className="eyebrow">AUTOCARE / ADMINISTRARE</p>
            <h1>{nav.map(([key,,ro,en]) => key === tab ? t(ro,en) : null).find(Boolean) ?? tab}</h1>
            <p className="small muted">
              Control real asupra platformei. Acțiunile importante sunt înregistrate în audit.
            </p>
          </div>
          <span className="founder-role-badge">
            <Shield size={14} /> Fondator
          </span>
          <label className="founder-appearance">
            <span className="sr-only">{locale === 'en-GB' ? 'Founder appearance' : 'Aspect Panou Fondator'}</span>
            <select value={appearance} onChange={event=>{
              const value=event.target.value as typeof appearance;
              setAppearance(value);
              try { localStorage.setItem('autocare:founder-theme',value); } catch { /* Optional browser preferences. */ }
            }}><option value="auto">Auto</option><option value="light">Platinum Light</option><option value="dark">Graphite Dark</option></select>
          </label>
        </header>
        {error && (
          <div role="alert" className="error">
            {error}
          </div>
        )}
        {notice && (
          <div role="status" className="notice">
            {notice}
          </div>
        )}
        {tab === 'Overview' && (
          <div className="rg-founder-overview founder-command-overview">
            <section className="founder-command-summary" aria-label={t('Activitate platformă', 'Platform activity')}>
              <div className="founder-command-metrics">
                {([
                  [Users, t('Utilizatori','Users'), overview.users.total, t(`${overview.users.recent} noi în ultimele 30 de zile`, `${overview.users.recent} new in the past 30 days`), 'Utilizatori'],
                  [Star, t('Premium activ','Active Premium'), overview.totalPremium, t(`${overview.paidPremium} plătite · ${overview.manualPremium} acordate manual`, `${overview.paidPremium} paid · ${overview.manualPremium} granted manually`), 'Abonamente'],
                  [MessageSquare, t('Solicitări deschise','Open tickets'), overview.conversations.open || 0, t(`${overview.conversations.completed || 0} rezolvate`, `${overview.conversations.completed || 0} resolved`), 'Chat și suport'],
                  [Mail, t('Aprobări e-mail','Email approvals'), overview.mailPending, t('În așteptare în Mail Studio','Awaiting approval in Mail Studio'), 'Mail Center'],
                ] as const).map(([MetricIcon, label, value, detail, destination]) => {
                  return <button type="button" className="founder-command-metric" key={label} onClick={() => navigate(destination)}>
                    <span className="founder-command-icon"><MetricIcon size={19}/></span>
                    <span className="founder-command-label">{label}</span>
                    <strong>{new Intl.NumberFormat(locale).format(value)}</strong>
                    <small>{detail}</small>
                    <ArrowUpRight size={15} aria-hidden="true"/>
                  </button>;
                })}
              </div>
            </section>
            <div className="founder-command-detail sig-founder-board">
              <section className="founder-command-panel">
                <header><span className="founder-command-icon"><Star size={18}/></span><h2>{t('Încasări confirmate','Confirmed payments')}</h2></header>
                {overview.revenues.length ? overview.revenues.map(r => (
                  <div className="founder-command-money" key={r.currency}>
                    <span>{r.currency.toUpperCase()}</span>
                    <strong>{new Intl.NumberFormat(locale, { style:'currency', currency:r.currency.toUpperCase() }).format(r.total / 100)}</strong>
                  </div>
                )) : <p>{t('Nu există facturi live cu plată confirmată.','No paid live invoices are recorded.')}</p>}
                <button type="button" className="sig-founder-drilldown" onClick={()=>navigate('Abonamente')}>
                  {t('Vezi abonamentele','View subscriptions')}<ArrowUpRight size={16}/>
                </button>
              </section>
              <section className="founder-command-panel">
                <header><span className="founder-command-icon"><MessageSquare size={18}/></span><h2>{t('Solicitări de suport','Support tickets')}</h2></header>
                <SignaturePlot compact accent="operations" mode="bar"
                  title={t('Solicitări pe stare','Tickets by status')}
                  selectLabel={t('Alege starea','Select ticket status')}
                  empty={t('Nu există solicitări.','No tickets recorded.')}
                  format={value=>new Intl.NumberFormat(locale,{maximumFractionDigits:0}).format(value)}
                  points={[
                    {key:'open',label:t('Deschise','Open'),value:overview.conversations.open||0},
                    {key:'completed',label:t('Rezolvate','Resolved'),value:overview.conversations.completed||0},
                    {key:'trashed',label:t('În coș','Trash'),value:overview.conversations.trashed||0},
                  ]}/>
                <p>{overview.responseTime.averageSeconds === null ? t('Nu există timpi de răspuns înregistrați.', 'No response times are recorded.') : t(
                  `Primul răspuns al echipei: ${Math.ceil(overview.responseTime.averageSeconds / 60)} min în medie, din ${overview.responseTime.answered} solicitări.`,
                  `Average first response: ${Math.ceil(overview.responseTime.averageSeconds / 60)} min, from ${overview.responseTime.answered} tickets.`,
                )}</p>
                <button type="button" className="sig-founder-drilldown" onClick={()=>navigate('Chat și suport')}>
                  {t('Deschide inboxul','Open inbox')}<ArrowUpRight size={16}/>
                </button>
              </section>
            </div>
            <button type="button" className="founder-command-audit" onClick={() => navigate('Jurnal de audit')}>
              <LockKeyhole size={18}/><span>{t('Jurnal de audit','Audit log')}</span><ArrowUpRight size={16}/>
            </button>
          </div>
        )}
        {userPane && (
          <>
            {tab === 'Roluri și permisiuni' && (
              <section className="card founder-team-entry">
                <p className="eyebrow">ECHIPA AUTOCARE</p>
                <h2>Adaugă în echipă</h2>
                <p className="small muted">
                  Introdu e-mailul unui cont AutoCare existent și alege accesul. Pentru a retrage
                  accesul, selectează persoana și apasă „Revocă accesul”.
                </p>
                <form
                  className="founder-team-form"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const values = new FormData(form);
                    const email = String(values.get('email'));
                    const nextRole = String(values.get('teamRole'));
                    if (!await requestConfirmation(translateApplicationCopy(`Acorzi rolul ${labels[nextRole]} contului ${email}?`,locale==='ro-RO'?'ro':'en')))
                      return;
                    void act(async () => {
                      await api('team', 'POST', { email, role: nextRole, confirm: true });
                      form.reset();
                      setRole('');
                      setQ(email);
                      setQuery(email);
                      setPage(1);
                    }, 'Accesul a fost acordat. Persoana poate folosi acum centrul de suport din contul său.');
                  }}
                >
                  <label>
                    E-mailul persoanei
                    <input
                      name="email"
                      type="email"
                      required
                      autoComplete="off"
                      placeholder="nume@exemplu.ro"
                    />
                  </label>
                  <label>
                    Acces
                    <FilterSelect name="teamRole">
                      <option value="assistant">Asistent</option>
                          <option value="superadmin">Super Admin</option>
                      <option value="admin">Administrator</option>
                    </FilterSelect>
                  </label>
                  <button className="primary" disabled={busy}>
                    {busy ? 'Se salvează…' : 'Acordă acces'}
                  </button>
                </form>
              </section>
            )}

            <form className="founder-search" onSubmit={search}>
              <label>
                <Search size={17} />
                <input
                  aria-label="Caută utilizatori"
                  placeholder="Nume sau e-mail"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </label>
              <FilterSelect
                aria-label="Filtru rol"
                value={role}
                onChange={(e) => {
                  setRole(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Toate rolurile</option>
                {Object.entries(labels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </FilterSelect>
              <FilterSelect
                aria-label="Filtru Premium"
                value={premiumFilter}
                onChange={(e) => {
                  setPremiumFilter(e.target.value);
                  setPage(1);
                }}
              >
                <option value="">Toate abonamentele</option>
                <option value="active">Premium activ</option>
                <option value="free">Fără Premium</option>
                <option value="manual">Premium manual</option>
                <option value="paid">Premium plătit</option>
              </FilterSelect>
              <button className="primary">Caută</button>
            </form>
            <div className={'founder-user-grid ' + (selected ? 'has-selection' : '')}>
              <section className="card founder-user-list">
                {users ? (
                  <>
                    <div className="founder-table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Utilizator</th>
                            <th>Rol</th>
                            <th>Premium</th>
                            <th>Stare</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {users.rows.map((user) => (
                            <tr
                              key={user.id}
                              className={user.id === selected?.id ? 'selected-user' : ''}
                            >
                              <td>
                                <strong>{user.name}</strong>
                                <span className="small muted">{user.email}</span>
                              </td>
                              <td>
                                <span className={'role-badge role-' + user.role}>
                                  {labels[user.role]}
                                </span>
                              </td>
                              <td className="founder-premium-cell">
                                <span
                                  className={
                                    'pill ' +
                                    (user.premiumPaid || user.premiumManual
                                      ? 'valid'
                                      : 'premium-free')
                                  }
                                >
                                  <Star size={12} />{' '}
                                  {user.premiumPaid || user.premiumManual
                                    ? 'Premium activ'
                                    : 'Fără Premium'}
                                </span>
                                {(user.premiumPaid || user.premiumManual) && (
                                  <>
                                    <span className="small muted">
                                      {user.premiumPaid && user.premiumManual
                                        ? 'Plătit + manual'
                                        : user.premiumPaid
                                          ? 'Plătit'
                                          : 'Oferit de Fondator'}
                                    </span>
                                    <span className="micro">
                                      {user.premiumLifetime
                                        ? 'Fără expirare'
                                        : user.premiumExpiresAt
                                          ? 'Până la ' +
                                            new Date(user.premiumExpiresAt).toLocaleDateString(
                                              locale,
                                            )
                                          : ''}
                                    </span>
                                  </>
                                )}
                              </td>
                              <td>
                                <span
                                  className={'pill ' + (user.suspendedAt ? 'expired' : 'valid')}
                                >
                                  {user.suspendedAt
                                    ? 'Suspendat'
                                    : user.emailVerified
                                      ? 'Activ'
                                      : 'E-mail neconfirmat'}
                                </span>
                              </td>
                              <td>
                                <button
                                  className="small"
                                  onClick={() => void choose(user)}
                                  disabled={busy}
                                >
                                  {tab === 'Abonamente' ? 'Gestionează Premium' : 'Gestionează'}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {users.rows.length === 0 && (
                      <p className="small muted">Niciun utilizator pentru filtrele selectate.</p>
                    )}
                    <Pagination
                      page={users.page}
                      total={users.total}
                      size={users.pageSize}
                      change={setPage}
                    />
                  </>
                ) : (
                  <p className="muted small">Se încarcă utilizatorii…</p>
                )}
              </section>
              {selected && (
                <section ref={detailsRef} className="card founder-user-details" aria-busy={detailsLoading}>
                  <div className="between">
                    <h2>{selected.name}</h2>
                    <button
                      aria-label={t('Închide detaliile utilizatorului','Close user details')}
                      className="close"
                      onClick={() => {
                        ++selectionRequest.current;
                        setSelected(null);
                        setDetail(null);
                        setDetailsLoading(false);
                      }}
                    >
                      ×
                    </button>
                  </div>
                  <p className="small muted">{selected.email}</p>
                  <span className={'role-badge role-' + selected.role}>
                    {labels[selected.role]}
                  </span>
                  {detailsLoading&&<p className="muted small" role="status">{t('Se încarcă detaliile…','Loading account details…')}</p>}
                  {detail && (
                    <div className="founder-access-summary">
                      <span className={'pill ' + (detail.access.active ? 'valid' : 'premium-free')}>
                        <Star size={14} /> {detail.access.active ? 'Premium activ' : 'Fără Premium'}
                      </span>
                      <p>
                        {detail.access.active
                          ? detail.access.paid && detail.access.manual
                            ? 'Abonament plătit și acces oferit manual'
                            : detail.access.paid
                              ? 'Abonament plătit'
                              : 'Oferit de Fondator'
                          : 'Plan gratuit'}
                      </p>
                      {detail.access.active && (
                        <strong>
                          {detail.access.lifetime
                            ? 'Fără dată de expirare'
                            : detail.access.expiresAt
                              ? 'Expiră la ' +
                                new Date(detail.access.expiresAt).toLocaleDateString(locale)
                              : ''}
                        </strong>
                      )}
                      {detail.access.paid && (
                        <p className="micro">
                          Revocarea de mai jos retrage accesul oferit manual. Abonamentul plătit
                          rămâne separat.
                        </p>
                      )}
                    </div>
                  )}
                  {selected.role !== 'founder' && tab !== 'Abonamente' && (
                    <form
                      className="stack founder-action-form"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const f = new FormData(e.currentTarget);
                        const next = String(f.get('role'));
                        if (
                          await requestConfirmation(translateApplicationCopy(`Schimbi rolul lui ${selected.name} în ${labels[next]}?`,locale==='ro-RO'?'ro':'en'))
                        )
                          void act(
                            () =>
                              api('users/' + selected.id + '/role', 'POST', {
                                role: next,
                                confirm: true,
                              }),
                            'Rolul a fost actualizat.',
                          );
                      }}
                    >
                      <label>
                        Rol verificat pe server
                        <FilterSelect
                          name="role"
                          defaultValue={selected.role}
                          key={selected.id + selected.role}
                        >
                          <option value="user">Client</option>
                          <option value="assistant">Asistent</option>
                          <option value="superadmin">Super Admin</option>
                          <option value="admin">Administrator</option>
                        </FilterSelect>
                      </label>
                      <button className="primary" disabled={busy}>
                        Salvează rolul
                      </button>
                      {['superadmin', 'admin', 'assistant'].includes(selected.role) && (
                        <button
                          type="button"
                          className="danger"
                          disabled={busy}
                          onClick={async () => {
                            if (
                              await requestConfirmation(
                                translateApplicationCopy(`Revoci accesul de ${labels[selected.role]} pentru ${selected.name}? Contul va rămâne Client.`,locale==='ro-RO'?'ro':'en'),
                              )
                            )
                              void act(
                                () =>
                                  api('users/' + selected.id + '/role', 'POST', {
                                    role: 'user',
                                    confirm: true,
                                  }),
                                'Accesul administrativ a fost revocat. Contul are acum rolul Client.',
                              );
                          }}
                        >
                          Revocă accesul
                        </button>
                      )}
                    </form>
                  )}
                  <form
                    className="stack founder-action-form"
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      const grant =
                        duration === 'forever'
                          ? { lifetime: true }
                          : duration === 'custom'
                            ? { expiresAt: new Date(String(f.get('expiresAt'))).toISOString() }
                            : { months: Number(duration) };
                      if (
                        duration === 'forever' &&
                        !await requestConfirmation(translateApplicationCopy('Acorzi explicit Premium fără dată de expirare?',locale==='ro-RO'?'ro':'en'))
                      )
                        return;
                      void act(
                        () =>
                          api('users/' + selected.id + '/premium', 'POST', {
                            ...grant,
                            note: String(f.get('note')),
                          }),
                        duration === 'forever'
                          ? 'Premium permanent acordat, fără dată de expirare.'
                          : 'Accesul manual a fost actualizat. Nu s-a efectuat nicio plată.',
                      );
                    }}
                  >
                    <h3>
                      <Star size={17} /> Acordă Premium
                    </h3>
                    <p className="small muted">Oferi acces gratuit, fără să declanșezi o plată.</p>
                    <label>
                      Durată
                      <FilterSelect value={duration} onChange={(e) => setDuration(e.target.value)}>
                        <option value="1">1 lună</option>
                        <option value="3">3 luni</option>
                        <option value="6">6 luni</option>
                        <option value="12">1 an</option>
                        <option value="custom">Dată personalizată</option>
                        <option value="forever">Fără dată de expirare</option>
                      </FilterSelect>
                    </label>
                    {duration === 'custom' && (
                      <label>
                        Data și ora expirării · ora dispozitivului
                        <PremiumDateInput name="expiresAt" type="datetime-local" required />
                      </label>
                    )}
                    <label>
                      Notă internă
                      <textarea
                        name="note"
                        maxLength={4000}
                        placeholder="Motivul acordării sau prelungirii"
                      />
                    </label>
                    <p className="micro">
                      Duratele se adaugă după expirarea accesului manual curent, dacă există.
                      Accesul manual și cel plătit rămân separate.
                    </p>
                    <button className="primary" disabled={busy || !detail}>
                      {detail?.access.manual ? 'Prelungește Premium' : 'Acordă Premium'}
                    </button>
                  </form>
                  <button
                    className="danger"
                    disabled={
                      busy ||
                      !detail ||
                      !detail.grants.some(
                        (g) => !g.revokedAt && (!g.expiresAt || new Date(g.expiresAt) > new Date()),
                      )
                    }
                    onClick={async () => {
                      if (
                        await requestConfirmation(
                          translateApplicationCopy('Revoci tot accesul Premium acordat manual? Abonamentul plătit, dacă există, rămâne neschimbat.',locale==='ro-RO'?'ro':'en'),
                        )
                      )
                        void act(
                          () =>
                            api('users/' + selected.id + '/premium', 'DELETE', { confirm: true }),
                          'Accesul manual a fost revocat. Plățile și abonamentele Stripe nu au fost modificate.',
                        );
                    }}
                  >
                    Revocă Premium manual
                  </button>
                  {detail ? (
                    <>
                      <h3>Istoricul accesului manual</h3>
                      {detail.grants.length ? (
                        detail.grants.map((g) => (
                          <div className="grant-history" key={g.id}>
                            <strong>
                              {g.revokedAt
                                ? 'Revocat'
                                : g.expiresAt && new Date(g.expiresAt) < new Date()
                                  ? 'Expirat'
                                  : 'Acordat'}
                            </strong>
                            <span>
                              {new Date(g.grantedAt).toLocaleDateString(locale)} →{' '}
                              {g.expiresAt
                                ? new Date(g.expiresAt).toLocaleDateString(locale)
                                : 'Fără expirare'}
                            </span>
                            {g.note && <p>{g.note}</p>}
                          </div>
                        ))
                      ) : (
                        <p className="micro">Niciun acces manual acordat.</p>
                      )}
                      <h3>Abonament plătit</h3>
                      <p className="small muted">
                        {detail.paid
                          ? `${detail.paid.status} · ${detail.paid.periodEnd ? new Date(detail.paid.periodEnd).toLocaleDateString(locale) : 'fără termen'}`
                          : 'Niciun abonament plătit.'}
                      </p>
                      <h3>Facturi confirmate / test</h3>
                      {detail.invoices.map((i) => (
                        <p className="micro" key={i.id}>
                          {i.status} · {i.amountBani / 100} {i.currency.toUpperCase()} ·{' '}
                          {i.livemode ? 'Live' : 'Test — exclus din venituri reale'}
                        </p>
                      ))}
                    </>
                  ) : (
                    <p className="micro">Se încarcă detaliile…</p>
                  )}
                  {selected.role !== 'founder' && (
                    <button
                      className={selected.suspendedAt ? 'button' : 'danger'}
                      disabled={busy}
                      onClick={async () => {
                        if (
                          await requestConfirmation(
                            translateApplicationCopy(selected.suspendedAt
                              ? 'Reactivezi contul?'
                              : 'Suspendarea deconectează utilizatorul și îi oprește accesul. Continui?',locale==='ro-RO'?'ro':'en'),
                          )
                        )
                          void act(
                            () =>
                              api('users/' + selected.id + '/access', 'POST', {
                                suspended: !selected.suspendedAt,
                                confirm: true,
                                reason: 'Acțiune a Fondatorului',
                              }),
                            'Accesul contului a fost actualizat.',
                          );
                      }}
                    >
                      {selected.suspendedAt ? 'Reactivează contul' : 'Suspendă contul'}
                    </button>
                  )}
                </section>
              )}
            </div>
          </>
        )}
        {tab === 'Prețuri' && (
          <section className="card founder-pricing">
            <BillingCatalogAudit/>
            <p className="eyebrow">TARIFE ÎN RON</p>
            <h2>Prețuri clare. Sume verificate.</h2>
            <form
              key={price.version}
              className="stack"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                if (
                  !await requestConfirmation(
                    translateApplicationCopy('Actualizezi prețurile pentru abonamentele noi? Abonamentele existente nu vor fi modificate automat.',locale==='ro-RO'?'ro':'en'),
                  )
                )
                  return;
                void act(
                  () =>
                    api('pricing', 'POST', {
                      monthlyBani: Math.round(Number(f.get('monthly')) * 100),
                      annualBani: Math.round(Number(f.get('annual')) * 100),
                      version: price.version,
                      syncProcessor: f.has('sync'),
                      confirm: true,
                    }),
                  'Prețurile au fost salvate. Verificarea procesatorului rămâne obligatorie la checkout.',
                );
              }}
            >
              <div className="form-grid">
                <label>
                  Premium lunar · lei
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    name="monthly"
                    defaultValue={price.monthlyBani / 100}
                    required
                  />
                </label>
                <label>
                  Premium anual · lei
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    name="annual"
                    defaultValue={price.annualBani / 100}
                    required
                  />
                </label>
              </div>
              <label className="check">
                <input type="checkbox" name="sync" />
                Sincronizează și catalogul Stripe configurat
              </label>
              <p className="micro">
                Catalogul folosește prețuri noi pentru achizițiile viitoare. Nu mutăm și nu taxăm
                automat abonamentele existente. Fără sincronizare validă, checkout-ul care nu
                corespunde tarifului afișat este blocat.
              </p>
              <button className="primary" disabled={busy}>
                Salvează prețurile
              </button>
            </form>
            <div className="founder-pricing-summary">
              <p>
                12 plăți lunare: <strong>{money(saving.annualMonthlyBani)}</strong>
              </p>
              <p>
                Plată anuală: <strong>{money(price.annualBani)}</strong>
              </p>
              <p>
                Economie:{' '}
                <strong>
                  {money(saving.savingBani)} ·{' '}
                  {saving.savingPercent.toLocaleString(locale, { maximumFractionDigits: 1 })}%
                </strong>
              </p>
              <p className="micro">
                Catalog curent:{' '}
                {price.monthlyPriceId && price.annualPriceId
                  ? 'ID-uri sincronizate în baza de date'
                  : 'verifică ID-urile și configurația Stripe înainte de plată'}
                .
              </p>
            </div>
          </section>
        )}
        {tab === 'Versiuni' && <FounderReleaseCenter />}
        {tab === 'Chat și suport' && <section className="founder-support-studio">
          <SupportAvailabilitySettings accountId={accountId} />
          <SupportChat accountId={accountId} role="founder" onFeedback={()=>setTab('Feedback utilizatori')} />
        </section>}
        {tab==='Feedback utilizatori'&&<FeedbackWorkspace admin onExit={()=>setTab('Utilizatori')} onDirty={value=>{feedbackDirty.current=value;}} onSaving={value=>{feedbackSaving.current=value;}}/>}
        {tab === 'Jurnal de audit' && (
          <section className="card">
            <form className="founder-search" onSubmit={search}>
              <label>
                <Search size={16} />
                <input
                  aria-label="Caută în audit"
                  placeholder="Caută după acțiune"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                />
              </label>
              <button>Caută</button>
            </form>
            {audit ? (
              <>
                <div className="founder-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Moment</th>
                        <th>Acțiune</th>
                        <th>Autor</th>
                        <th>Țintă</th>
                      </tr>
                    </thead>
                    <tbody>
                      {audit.rows.map((row) => (
                        <tr key={row.id}>
                          <td>{new Date(row.createdAt).toLocaleString(locale)}</td>
                          <td>{row.action}</td>
                          <td>{row.actorId || 'Sistem'}</td>
                          <td>{row.target}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination
                  page={audit.page}
                  total={audit.total}
                  size={audit.pageSize}
                  change={setPage}
                />
              </>
            ) : (
              <p className="small muted">Se încarcă jurnalul…</p>
            )}
          </section>
        )}
        {tab === 'Mail Center' && <MailCenter />}
        {tab === 'Setări administrative' && (
          <>
            <GoogleMailSettings />
            <SearchConsoleSettings />
            <section className="card founder-config">
              <LockKeyhole size={29} />
              <h2>Securitate și configurație</h2>
              <dl>
                <div>
                  <dt>Fondator unic</dt>
                  <dd>
                    {overview.founderConfigured
                      ? 'Configurat prin ID-ul contului pe server'
                      : 'Necesită configurare'}
                  </dd>
                </div>
                <div>
                  <dt>Roluri administrative</dt>
                  <dd>Pot fi atribuite doar din operațiuni autorizate de Fondator.</dd>
                </div>
                <div>
                  <dt>Premium manual</dt>
                  <dd>Entitlement separat, fără facturi sau plăți fictive.</dd>
                </div>
                <div>
                  <dt>Procesator de plăți</dt>
                  <dd>
                    Necesită Stripe, catalog RON și webhook-uri semnate. Prețul este verificat
                    înainte de checkout.
                  </dd>
                </div>
                <div>
                  <dt>Actualizarea configurației sensibile</dt>
                  <dd>Doar pe server. Cheile și ID-ul Fondatorului nu sunt expuse în frontend.</dd>
                </div>
              </dl>
            </section>
          </>
        )}
      </main>
    </div>
  );
}
