'use client';
import {useState} from 'react';
import {BookOpen, ChevronDown, Headset, LifeBuoy, Search, X} from 'lucide-react';
import {useApplicationLanguage} from '../application-locale';
import {relevantResults} from '@/lib/relevant-search';
import './help-center.css';

const articles = [
  ['Primii pași','Getting started','Cum încep să folosesc AutoCare?','How do I get started?','Adaugă un vehicul în Garaj. Apoi poți salva documente, cheltuieli și intervenții pentru mașina ta.','Add a vehicle in Garage. You can then save documents, expenses and service records for your car.'],
  ['Cont și securitate','Account and security','Cum recuperez accesul la cont?','How do I recover access to my account?','Folosește adresa asociată contului și inițiază resetarea parolei din pagina de autentificare.','Use the email address linked to your account and request a password reset from the sign-in page.'],
  ['Garaj','Garage','Unde îmi editez vehiculul?','Where do I edit my vehicle?','Deschide Garaj și alege Editează pe vehiculul dorit.','Open Garage and choose Edit on the vehicle you want to update.'],
  ['Documente','Documents','Cum adaug un document?','How do I add a document?','Deschide Documente, selectează mașina și alege Adaugă document. Poți păstra PDF-ul sau fotografia originală.','Open Documents, select your vehicle and choose Add document. You can keep the original PDF or photo.'],
  ['Întreținere','Maintenance','Cum planific o revizie?','How do I schedule a service?','Adaugă o intervenție în Întreținere și completează data planificată sau pragul de kilometraj disponibil pentru lucrarea respectivă.','Add a maintenance job and specify a scheduled date or a mileage threshold where supported.'],
  ['Cheltuieli','Expenses','Cum văd totalul pe categorii?','How do I see spending by category?','În Cheltuieli, selectează vehiculul și perioada. Distribuția arată ce pondere are fiecare categorie în total.','Choose a vehicle and period under Expenses. The breakdown shows each category’s share.'],
  ['Alimentări','Fuel','Cum urmăresc consumul?','How do I track fuel consumption?','Înregistrează alimentările și kilometrajul. Consumul confirmat necesită două plinuri cu citiri diferite ale odometrului.','Record fuel and odometer readings. Confirmed consumption requires two full fills at different odometer readings.'],
  ['Kilometraj','Mileage','Unde văd citirile anterioare?','Where are my previous odometer readings?','În Kilometraj poți vedea evoluția și istoricul citirilor pentru vehiculul selectat.','Mileage shows the trend and reading history for the selected vehicle.'],
  ['Rapoarte','Reports','Unde sunt rapoartele?','Where are my reports?','În Rapoarte selectezi perioada și vehiculul. Exporturile PDF și CSV sunt disponibile cu Premium.','In Reports, select a period and vehicle. PDF and CSV exports are available with Premium.'],
  ['AutoCare AI','AutoCare AI','Unde găsesc conversațiile?','Where can I find my previous conversations?','Deschide AutoCare AI și alege o conversație din istoric sau începe una nouă.','Open AutoCare AI to select a conversation from history or start a new one.'],
  ['SmartDrive','SmartDrive','Cum pornesc navigația?','How do I start navigation?','În aplicația Android, alege destinația în SmartDrive și verifică traseul înainte de plecare. Activează permisiunea de localizare unde este necesar.','In the Android app, select a destination in SmartDrive and check the route before driving. Enable location permissions where needed.'],
  ['Notificări','Notifications','Cum aleg ce notificări primesc?','How do I choose my notifications?','Deschide Setări → Notificări și email și activează canalele și mementourile de care ai nevoie.','Open Settings → Notifications & email and select the channels and reminders you need.'],
  ['Abonamente','Subscriptions','Unde văd planul și plățile?','Where do I see my plan and payments?','Deschide Abonament pentru planul curent și documentele de plată disponibile.','Open Subscription for your current plan and available payment documents.'],
  ['Actualizări','Updates','Cum verific dacă există o versiune nouă?','How do I check for the latest version?','Deschide Centrul de actualizare din Notificări sau din Setări și verifică disponibilitatea.','Open the Update Center from Notifications or Settings and check availability.'],
  ['Probleme tehnice','Troubleshooting','Cum raportez o problemă?','How do I report a problem?','Deschide Suport și descrie pasul la care apare problema și dispozitivul folosit. Evită să trimiți parole sau informații de plată.','Contact Support and describe what you were doing and which device you used. Avoid sharing passwords or payment details.'],
] as const;

export default function HelpCenter({onSupport,onFeedback}:{onSupport:()=>void;onFeedback:()=>void}) {
  const en=useApplicationLanguage()==='en';
  const [query,setQuery]=useState('');
  const [category,setCategory]=useState('');
  const [allCategories,setAllCategories]=useState(false);
  const [allQuestions,setAllQuestions]=useState(false);
  const results=relevantResults(articles.filter(article=>!category||article[0]===category),query,article=>[...article]);
  return <section className="ac-help-library" data-workspace-ui>
    <h1 id="workspace-page-title" className="sr-only" tabIndex={-1}>{en?'Help Center':'Centrul de ajutor'}</h1>
    <header className="ac-help-hero">
      <div className="sig-help-title"><BookOpen size={24} aria-hidden="true"/><h2>{en?'How can we help?':'Cu ce te putem ajuta?'}</h2></div>
      <label className="ac-help-search">
        <Search size={20} aria-hidden="true"/>
        <input type="search" value={query} onChange={event=>setQuery(event.target.value)} aria-label={en?'Search the help center':'Caută în centrul de ajutor'} placeholder={en?'Search the help center':'Caută în centrul de ajutor'}/>
        {query&&<button type="button" aria-label={en?'Clear search':'Șterge căutarea'} onClick={()=>setQuery('')}><X size={18}/></button>}
      </label>
    </header>
    <div className="ac-help-layout">
    <aside className="sig-help-index">
    <nav className="ac-help-categories" aria-label={en?'Help categories':'Categorii de ajutor'}>
      <div>
        <button type="button" aria-pressed={!category} onClick={()=>setCategory('')}>{en?'All':'Toate'}</button>
        {articles.filter((article,index)=>allCategories||index<5||article[0]===category).map(article=><button type="button" key={article[0]} aria-pressed={category===article[0]} onClick={()=>setCategory(article[0])}>{article[en?1:0]}</button>)}
        <button type="button" aria-expanded={allCategories} onClick={()=>setAllCategories(value=>!value)}>
          {allCategories?(en?'Show fewer':'Arată mai puține'):(en?'All categories':'Toate categoriile')}<ChevronDown size={16} aria-hidden="true"/>
        </button>
      </div>
    </nav>
    <div className="ac-help-contact">
      <button type="button" onClick={onSupport}><Headset size={18} aria-hidden="true"/>{en?'Open support':'Deschide suportul'}</button>
      <button type="button" onClick={onFeedback}><LifeBuoy size={18} aria-hidden="true"/>{en?'Report a problem or suggest an idea':'Raportează o problemă sau trimite o idee'}</button>
    </div>
    </aside>
      <section className="ac-help-results" aria-labelledby="ac-help-questions">
        <h2 id="ac-help-questions">{en?'Questions and answers':'Întrebări și răspunsuri'}</h2>
        {(allQuestions||query.trim()||category?results:results.slice(0,6)).map(article=><details key={article[0]}>
          <summary><span><small>{article[en?1:0]}</small><strong>{article[en?3:2]}</strong></span><ChevronDown size={18} aria-hidden="true"/></summary>
          <p>{article[en?5:4]}</p>
        </details>)}
        {!query.trim()&&!category&&results.length>6&&<button type="button" className="sig-help-more" onClick={()=>setAllQuestions(value=>!value)} aria-expanded={allQuestions}>
          {allQuestions?(en?'Show fewer questions':'Arată mai puține întrebări'):(en?'Show all questions':'Vezi toate întrebările')}
        </button>}
        {!results.length&&<p role="status">{en?'No questions match your search.':'Nicio întrebare nu corespunde căutării.'}</p>}
      </section>
    </div>
  </section>;
}
