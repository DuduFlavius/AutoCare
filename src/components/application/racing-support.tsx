'use client';
import { useState } from 'react';
import { ArrowLeft, MoreHorizontal, ArrowUpRight, BookOpen, Headphones, LifeBuoy, MessageCircle, MessageSquarePlus } from 'lucide-react';
import { useApplicationLanguage } from '../application-locale';
import SupportChat, { type Availability } from '../support-chat';
import './reference-support.css';
import './signature-support.css';
import './signature-concierge.css';

export function RacingSupport({ role, accountId, preview, onFeedback, onHelp, onBack, initialThread }: { role: string; accountId?: string; initialThread?:string; preview: boolean; onFeedback: () => void; onHelp:()=>void; onBack: () => void }) {
  const language = useApplicationLanguage();
  const en = language === 'en';
  const t = (ro: string, english: string) => en ? english : ro;
  const [tab, setTab] = useState<'chat' | 'requests'>('chat');
  const [menuOpen, setMenuOpen] = useState(false);
  const [newRequest, setNewRequest] = useState(0);
  const [availability, setAvailability] = useState<Availability>();
  const staff = ['assistant', 'admin', 'founder', 'superadmin'].includes(role);
  const states = {
    available: t('Disponibilă', 'Available'), busy: t('Ocupată', 'Busy'), offline: t('Indisponibilă', 'Offline'),
    break: t('În pauză', 'On a break'), after_hours: t('În afara programului', 'Outside support hours'),
    maintenance: t('Mentenanță', 'Maintenance'),
  };

  return <section className="ac-support-page ac-reference-support sc-signature" data-customer={!staff || undefined} data-menu-open={menuOpen || undefined} data-support-view={tab}>
    <header className="sc-board-mobile">
      <button type="button" onClick={onBack} aria-label={t('Înapoi la Acasă','Back to Home')}><ArrowLeft size={20} stroke="currentColor"/></button>
      <div className="sc-board-mobile-title">
        <strong>{t('Suport','Support')}</strong>
        {!staff && availability && <small>{states[availability.state]}</small>}
      </div>
      <button type="button" aria-label={t('Secțiuni suport','Support sections')} aria-expanded={menuOpen} aria-controls="sc-board-navigation" onClick={()=>setMenuOpen(open=>!open)}><MoreHorizontal size={22}/></button>
    </header>
    <details className="sc-board-overview" open>
      <summary><Headphones size={17} aria-hidden="true"/>
        <strong>{t('Echipa AutoCare','AutoCare team')}</strong>
        {!staff && availability && <span data-state={availability.state}>{states[availability.state]}</span>}
      </summary>
    <header className="sc-hero" data-staff={staff}>
      <div>
        <div className="sc-brand"><Headphones size={18} aria-hidden="true" /> AutoCare Support</div>
        <h2>{staff?t('Inbox de suport','Support inbox'):t('Suntem aici pentru tine.', 'We’re here for you.')}</h2>
        <p>{staff?t('Preia solicitările și răspunde din conversație.','Pick up requests and reply from the conversation.'):t('Scrie echipei AutoCare pentru întrebări despre cont, vehicule sau aplicație.','Contact the AutoCare team for help with your account, vehicles or app.')}</p>
      </div>
      {!staff && <div className="sc-availability" role="status">
        <strong><span data-state={availability?.state} />{availability ? states[availability.state] : t('Disponibilitate în curs de verificare', 'Checking team availability')}</strong>
        {availability && <p>{availability.message[language]}</p>}
      </div>}
      {staff && role === 'founder' && <a href="/admin?support=inbox" className="sc-studio-link">{t('Deschide Panoul Fondator', 'Open Founder Studio')} <ArrowUpRight size={16} /></a>}
    </header>
    </details>
    <nav className="sc-navigation" id="sc-board-navigation" onClick={()=>setMenuOpen(false)} aria-label={t('Secțiuni suport', 'Support sections')}>
      <button type="button" aria-pressed={tab === 'chat'} onClick={() => {setTab('chat');if(!staff)setNewRequest(value=>value+1);}}><MessageSquarePlus size={17} />{staff ? t('Inbox echipă', 'Team inbox') : t('Trimite o solicitare', 'Send a request')}</button>
      {!staff && <button type="button" aria-pressed={tab === 'requests'} onClick={() => setTab('requests')}><MessageCircle size={17} />{t('Conversațiile mele', 'My conversations')}</button>}
      <button type="button" onClick={onHelp}><BookOpen size={17} />{t('Centrul de ajutor', 'Help center')}</button>
      <button type="button" onClick={onFeedback}><LifeBuoy size={17} />{t('Raportează o problemă sau trimite o idee', 'Report an issue or share an idea')}</button>
    </nav>
    <div className="ac-support-conversation">
      <SupportChat key={accountId} accountId={accountId} role={role} preview={preview} onFeedback={onFeedback}
        initialThread={initialThread} newRequest={newRequest} historyView={tab === 'requests'} onAvailability={setAvailability} availability={availability} onList={()=>setTab('requests')} onOpenConversation={() => setTab('chat')} />
    </div>
  </section>;
}
