import {signatureTemplateMetadata, signatureTemplates} from './mail-signature-templates';
import {safeAppDestination} from './app-links';
import {studioExtraTemplates,studioVisuals,type StudioDesign} from './mail-studio-templates';
import {emailAssets} from './email-assets';
import {englishEmailCopy} from './email-copy-en';
import {translateApplicationCopy} from './application-language';
import { origin } from './config';
export const emailTemplates = {
  ...studioExtraTemplates,
  ...signatureTemplates,
  monthly_report: { label:'Raport lunar', title:'Luna ta în AutoCare', subject:'AutoCare — Raport lunar', body:'Vezi situația vehiculelor tale și următoarele termene.', cta:'Deschide raportul', path:'/cont?tab=Rapoarte' },
  onboarding_guide: { label:'Ghid de început', title:'Pregătește primul drum cu AutoCare', subject:'AutoCare — Ghid de început', body:'Adaugă prima mașină și documentele ei. Descoperă SmartDrive GPS pe Android și AutoCare AI din garaj.', cta:'Vezi ghidul', path:'/cum-functioneaza', category:'promotional' },
  auto_tips: { label:'Sfaturi auto', title:'Pregătește următoarea revizie', subject:'AutoCare — Sfaturi pentru mașina ta', body:'Verifică intervalele de întreținere recomandate pentru mașina ta și notează termenele în AutoCare.', cta:'Vezi întreținerea', path:'/cont?tab=Întreținere', category:'promotional' },
  vehicle_added: { label:'Primul vehicul adăugat', title:'Garajul tău a prins contur', subject:'AutoCare — Primul vehicul a fost adăugat', body:'Primul vehicul a fost salvat în garaj. Adaugă documentele și termenele importante pentru a le urmări într-un singur loc.', cta:'Vezi garajul', path:'/cont?tab=Garaj' },
  feedback_received: { label: 'Confirmare feedback', title: 'Mulțumim că ne-ai lăsat feedback!', subject: 'AutoCare — Am primit feedbackul tău', body: 'Feedbackul tău a ajuns la echipa AutoCare. Îți mulțumim că ne ajuți să îmbunătățim aplicația. Dacă revenim cu un răspuns, îl găsești în secțiunea Feedback din cont.', cta: 'Vezi feedbackul', path: '/cont?tab=Feedback', category: 'transactional' },
  invoice_help: { label: 'Factură și istoric plăți', title: 'Consultă documentele de facturare', subject: 'AutoCare — Factură și istoric plăți', body: 'Deschide abonamentul din cont și consultă istoricul plăților. Pentru o clarificare, trimite echipei data plății și referința facturii, fără datele cardului.', cta: 'Vezi abonamentul', path: '/cont?tab=Abonament', category: 'transactional' },
  subscription_cancelled: { label: 'Reînnoire oprită', title: 'Verifică perioada rămasă', subject: 'AutoCare — Reînnoirea automată este oprită', body: 'Consultă în cont data până la care ai acces. Istoricul mașinii rămâne disponibil conform planului tău după expirare.', cta: 'Vezi abonamentul', path: '/cont?tab=Abonament', category: 'transactional' },
  export_help: { label: 'Descărcare rapoarte', title: 'Pregătește un raport al garajului', subject: 'AutoCare — Cum descarci rapoartele', body: 'Alege mașina, tipul înregistrărilor și intervalul în rapoartele Premium. Exportul de date personale este disponibil separat în setările contului.', cta: 'Deschide Premium', path: '/cont?tab=Premium', category: 'transactional' },
  map_help: { label: 'Localizare și navigație', title: 'Configurează poziția pe hartă', subject: 'AutoCare — Localizare și navigație', body: 'În AutoCare Maps, apasă Poziția mea și permite localizarea precisă. Caută o destinație sau marcheaz-o pe hartă, apoi selectează traseul disponibil.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  service_folder: { label: 'Dosar pentru mecanic', title: 'Trimite istoricul esențial către service', subject: 'AutoCare — Dosar temporar pentru mecanic', body: 'Din Premium poți crea un link temporar la dosarul mașinii. Verifică informațiile partajate înainte de trimitere. Poți revoca oricând linkul.', cta: 'Deschide Premium', path: '/cont?tab=Premium', category: 'transactional' },
  first_vehicle: { label: 'Primul vehicul', title: 'Configurează garajul', subject: 'AutoCare — Adaugă prima mașină', body: 'Adaugă vehiculul și copiază kilometrajul din bord. Înregistrează apoi RCA, ITP și ultima revizie pentru ca mementourile să folosească datele corecte.', cta: 'Intră în garaj', path: '/cont', category: 'transactional' },
  incident_open: { label: 'Incident în investigare', title: 'Investigăm problema raportată', subject: 'AutoCare — Incident în investigare', body: 'Am înregistrat problema raportată. Completează aici simptomele confirmate și eventualele măsuri temporare. Vom reveni cu o actualizare în conversația de suport.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  incident_progress: { label: 'Actualizare incident', title: 'Informații noi despre incident', subject: 'AutoCare — Actualizare incident', body: 'Completează aici progresul confirmat al investigației, funcțiile afectate și următorul moment estimat pentru o informare.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  incident_resolved: { label: 'Incident remediat', title: 'Remedierea este disponibilă pentru verificare', subject: 'AutoCare — Incident remediat', body: 'Am publicat o remediere pentru problema raportată. Actualizează aplicația dacă este necesar și verifică din nou funcția afectată. Scrie-ne în suport dacă problema persistă.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  android_update: { label: 'Actualizare Android', title: 'Verifică actualizarea Android', subject: 'AutoCare — Actualizare Android', body: 'Verifică versiunea disponibilă din Setări în aplicația Android. Salvează întâi traseele GPS. Instalează numai kitul oficial oferit de AutoCare.', cta: 'Deschide contul', path: '/cont', category: 'promotional' },
  update_failed: { label: 'Actualizare nereușită', title: 'Ajutor pentru actualizarea aplicației', subject: 'AutoCare — Actualizare nereușită', body: 'Dacă instalarea nu a reușit, păstrează aplicația existentă și datele ei. Trimite echipei versiunea instalată și mesajul exact afișat de Android.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  permissions_help: { label: 'Permisiuni aplicație', title: 'Verifică permisiunile necesare', subject: 'AutoCare — Permisiuni aplicație', body: 'Pentru funcțiile activate de tine, verifică permisiunile de localizare și notificare din setările telefonului. Pentru AutoDrive, selectează numai Bluetooth-ul mașinii tale.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  gps_review: { label: 'Verificare kilometraj GPS', title: 'Verifică traseul înainte de sincronizare', subject: 'AutoCare — Verificare kilometraj GPS', body: 'Am primit o sesizare privind traseul sau kilometrajul. Păstrează citirea reală de pe bord și trimite detaliile în conversația de suport. Nu modifica repetat kilometrajul pentru același traseu.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  bluetooth_help: { label: 'Ajutor asociere Bluetooth', title: 'Asociază dispozitivul exact al mașinii', subject: 'AutoCare — Ajutor asociere Bluetooth', body: 'În AutoDrive, verifică numele și adresa Bluetooth ale mașinii. Căștile, ceasurile și alte dispozitive nu trebuie selectate pentru pornirea automată.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  offline_help: { label: 'Sincronizare după lipsa internetului', title: 'Revino online pentru sincronizare', subject: 'AutoCare — Sincronizare după lipsa internetului', body: 'Deschide AutoCare cu internet activ și verifică traseele salvate local. Nu șterge datele aplicației înainte de confirmarea sincronizării.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  account_security: { label: 'Siguranța contului', title: 'Verifică activitatea contului tău', subject: 'AutoCare — Siguranța contului', body: 'Dacă observi activitate pe care nu o recunoști, schimbă parola din fluxul oficial al aplicației și contactează suportul. Echipa nu îți cere parola prin email.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  planned_outage: { label: 'Lucrări programate', title: 'Informare despre lucrările programate', subject: 'AutoCare — Lucrări programate', body: 'Completează intervalul confirmat al lucrărilor și funcțiile afectate. Salvează modificările în curs înainte de intervalul comunicat.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  data_request: { label: 'Solicitare privind datele', title: 'Am înregistrat solicitarea privind datele', subject: 'AutoCare — Solicitare privind datele', body: 'Solicitarea ta a fost înregistrată. Vom continua verificarea identității și comunicarea detaliilor prin canalul de suport securizat.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  itp: { label: 'Expirare ITP', title: 'Verifică termenul inspecției tehnice', subject: 'AutoCare — Expirare ITP', body: 'Verifică data ITP și programează inspecția înainte de expirare. Actualizează documentul în cont după efectuarea inspecției.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  rca: { label: 'Expirare RCA', title: 'Verifică valabilitatea asigurării RCA', subject: 'AutoCare — Expirare RCA', body: 'Consultă data expirării RCA din cont și verifică polița înainte de următoarea deplasare.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  vignette: { label: 'Expirare rovinietă', title: 'Verifică rovinieta înainte de drum', subject: 'AutoCare — Expirare rovinietă', body: 'Verifică valabilitatea rovinietei și datele vehiculului. După reînnoire, actualizează documentul în AutoCare.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  oil_change: { label: 'Schimb de ulei', title: 'Pregătește următorul schimb de ulei', subject: 'AutoCare — Schimb de ulei', body: 'Consultă intervalul de schimb pentru ulei și filtre. Programează lucrarea și înregistrează kilometrajul după intervenție.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  service_due: { label: 'Revizie programată', title: 'Verifică următoarea revizie', subject: 'AutoCare — Revizie programată', body: 'Consultă planul de întreținere al mașinii și confirmă lucrările necesare împreună cu service-ul ales.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  tires: { label: 'Anvelope de sezon', title: 'Pregătește mașina pentru sezon', subject: 'AutoCare — Anvelope de sezon', body: 'Verifică starea anvelopelor, presiunea și recomandările producătorului. Notează lucrările efectuate în istoricul mașinii.', cta: 'Deschide contul', path: '/cont', category: 'promotional' },
  gps_setup: { label: 'Configurare GPS și Bluetooth', title: 'Configurează AutoDrive pentru mașina ta', subject: 'AutoCare — Configurare GPS și Bluetooth', body: 'Selectează Bluetooth-ul exact al mașinii în AutoDrive și acordă permisiunile cerute. Verifică o sesiune scurtă înainte de utilizarea obișnuită.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  gps_sync: { label: 'Sincronizare trasee', title: 'Verifică sincronizarea traseelor', subject: 'AutoCare — Sincronizare trasee', body: 'Deschide AutoCare cu internet activ și verifică traseele în așteptare. Consultă kilometrajul rezultat înainte de a adăuga o citire manuală.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  app_update: { label: 'Actualizare aplicație', title: 'Verifică actualizările AutoCare', subject: 'AutoCare — Actualizare aplicație', body: 'Consultă versiunea instalată și actualizările disponibile în aplicație. După actualizare, verifică permisiunile pentru GPS și Bluetooth.', cta: 'Deschide contul', path: '/cont', category: 'promotional' },
  maintenance_notice: { label: 'Mentenanță platformă', title: 'Informații despre disponibilitatea AutoCare', subject: 'AutoCare — Mentenanță platformă', body: 'Completează aici intervalul confirmat al mentenanței și funcțiile afectate. Te vom informa despre reluarea funcționării.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  support_reply: { label: 'Răspuns suport', title: 'Ai un răspuns în centrul de suport', subject: 'AutoCare — Răspuns suport', body: 'Echipa AutoCare a actualizat conversația ta. Deschide centrul de suport din cont pentru a vedea răspunsul.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  support_received: { label:'Solicitare înregistrată', title:'Am primit solicitarea ta', subject:'AutoCare — Solicitarea ta a fost înregistrată', body:'Echipa AutoCare a primit mesajul tău. Poți urmări solicitarea și adăuga detalii din Centrul de Suport.', cta:'Vezi conversația', path:'/cont?tab=Centru+de+suport' },
  support_resolved: { label: 'Solicitare rezolvată', title: 'Verifică soluția pentru solicitarea ta', subject: 'AutoCare — Solicitare rezolvată', body: 'Consultă răspunsul echipei și verifică soluția propusă. Dacă problema persistă, răspunde în conversația din cont.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  document_update: { label: 'Actualizare documente', title: 'Verifică documentele mașinii', subject: 'AutoCare — Actualizare documente', body: 'Consultă documentele din garaj și actualizează fișierele și datele care s-au schimbat.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  premium_grant: { label: 'Acces Premium acordat', title: 'Verifică accesul tău Premium', subject: 'AutoCare — Acces Premium acordat', body: 'Verifică în cont perioada și condițiile accesului Premium acordat. Detaliile actuale sunt disponibile în secțiunea Abonament.', cta: 'Deschide contul', path: '/cont', category: 'transactional' },
  feedback: { label: 'Solicitare feedback', title: 'Cum a fost experiența ta cu AutoCare?', subject: 'AutoCare — Solicitare feedback', body: 'Spune-ne ce funcționează bine și ce ai vrea să îmbunătățim. Lasă-ne părerea ta în secțiunea Feedback din cont.', cta: 'Deschide contul', path: '/cont', category: 'promotional' },
  feature_news: { label: 'Funcții noi', title: 'Descoperă noutățile AutoCare', subject: 'AutoCare — Funcții noi', body: 'Consultă noutățile disponibile în contul tău și descoperă funcțiile care te ajută să îți organizezi garajul.', cta: 'Deschide contul', path: '/cont', category: 'promotional' },
  special_offer: { label: 'Ofertă Premium', title: 'Descoperă opțiunile Premium', subject: 'AutoCare — Ofertă Premium', body: 'Verifică ofertele și prețurile afișate în cont. Condițiile și perioada ofertei sunt cele prezentate în secțiunea Abonament.', cta: 'Deschide contul', path: '/cont', category: 'promotional' },
  gmail_test: {
    label: 'Test Gmail',
    title: 'O conexiune pregătită de drum.',
    subject: 'AutoCare — test Gmail premium',
    body: 'Conexiunea Gmail API funcționează. Acest email a fost solicitat manual de Fondator. Poți verifica starea automatizărilor în Mail Center.',
    cta: 'Deschide AutoCare',
    path: '/admin',
  },
  welcome: {
    label: 'Bun venit',
    title: 'Bine ai venit în AutoCare.',
    subject: 'Bun venit în AutoCare',
    body: 'Ne bucurăm că ești alături de noi. Mașinile, documentele și istoricul de întreținere au acum un loc al lor, pe telefon și pe calculator. Începe prin a adăuga prima mașină, apoi completează documentele și termenele importante. Dacă ai nevoie de ajutor, echipa noastră te așteaptă în centrul de suport din aplicație.',
    cta: 'Intră în garaj',
    path: '/cont',
  },
  verification: {
    label: 'Verificare email',
    title: 'Confirmă adresa ta de email.',
    subject: 'Confirmă adresa de email AutoCare',
    body: 'Mai ai un singur pas pentru a confirma adresa asociată contului tău AutoCare. Folosește butonul de mai jos. Dacă nu ai cerut acest email, îl poți ignora.',
    cta: 'Confirmă adresa de email',
    path: '/cont',
  },
  password_reset: {
    label: 'Resetare parolă',
    title: 'Un nou început, în siguranță.',
    subject: 'Resetează parola AutoCare',
    body: 'Am primit o cerere de resetare a parolei pentru contul tău AutoCare. Alege o parolă nouă folosind linkul securizat de mai jos. Dacă nu ai făcut această cerere, ignoră acest email.',
    cta: 'Resetează parola',
    path: '/autentificare',
  },
  premium_expiry: {
    label: 'Expirare Premium',
    title: 'Accesul tău Premium se apropie de final.',
    subject: 'AutoCare — verifică expirarea accesului Premium',
    body: 'Accesul Premium fără reînnoire automată se apropie de final. Verifică data și opțiunile disponibile în contul tău. Datele mașinilor tale rămân în AutoCare.',
    cta: 'Vezi abonamentul',
    path: '/cont?tab=Abonament',
  },
  payment_receipt: {
    label: 'Confirmare plată și factură',
    title: 'Plata ta a fost confirmată',
    subject: 'AutoCare — confirmare plată și factură',
    body: 'Plata abonamentului a fost confirmată. Poți deschide factura și istoricul plăților din contul AutoCare.',
    cta: 'Vezi factura',
    path: '/cont?tab=Abonament',
  },
  release_news: {
    label: 'AutoCare News · Lansare importantă',
    title: 'Noutăți AutoCare',
    subject: 'AutoCare News — lansare importantă',
    body: 'Descrie funcțiile noi și schimbările importante din această versiune.',
    cta: 'Explorează AutoCare',
    path: '/functionalitati',
    category: 'promotional',
  },
  renewal: {
    label: 'Reînnoire Premium',
    title: 'Mai departe, cu AutoCare Premium.',
    subject: 'AutoCare — plata pentru reînnoire a fost confirmată',
    body: 'Plata pentru reînnoirea abonamentului tău a fost confirmată. Poți verifica perioada curentă și deschide factura din istoricul plăților.',
    cta: 'Vezi abonamentul',
    path: '/cont?tab=Abonament',
  },
  payment_failed: {
    label: 'Plată eșuată',
    title: 'Plata are nevoie de atenția ta.',
    subject: 'AutoCare — plata abonamentului nu a reușit',
    body: 'Procesatorul de plăți nu a putut confirma plata abonamentului. Verifică detaliile și metoda de plată în cont. Nu îți vom cere datele cardului prin email.',
    cta: 'Gestionează plata',
    path: '/cont?tab=Abonament',
  },
  administrative: {
    label: 'Anunț administrativ',
    title: 'Noutăți despre contul tău AutoCare.',
    subject: 'AutoCare — informații pentru contul tău',
    body: 'Ai primit o actualizare administrativă din partea echipei AutoCare. Consultă detaliile în contul tău.',
    cta: 'Deschide contul',
    path: '/cont',
  },
  promotional: {
    label: 'Noutăți promoționale',
    title: 'Mai mult pentru fiecare drum.',
    subject: 'Noutăți AutoCare',
    body: 'Descoperă noutățile AutoCare și opțiunile disponibile pentru garajul tău digital.',
    cta: 'Descoperă AutoCare',
    path: '/cont',
  },
  reminder: {
    label: 'Memento auto',
    title: 'Un detaliu mic. Un drum mai liniștit.',
    subject: 'AutoCare — memento pentru mașina ta',
    body: 'Verifică documentele și lucrările programate în garajul tău AutoCare.',
    cta: 'Vezi garajul',
    path: '/cont',
  },
} as const;
export function templateCategory(id: keyof typeof emailTemplates): 'transactional' | 'promotional' {
  const t = emailTemplates[id];
  return id === 'promotional' || ('category' in t && t.category === 'promotional') ? 'promotional' : 'transactional';
}
export type EmailTemplate = keyof typeof emailTemplates;
export type EmailContent = { subject: string; text: string; html: string; unsubscribeUrl?: string };
export type TemplateInput = {
  language?: 'ro'|'en';
  name?: string;
  message?: string;
  subject?: string;
  ctaLabel?: string;
  ctaPath?: string;
  actionUrl?: string;
  promotional?: boolean;
  preheader?: string;
  design?: StudioDesign;
  previewTheme?: 'light'|'dark';
  facts?: Array<{ label:string; value:string }>;
  trend?: Array<{ label:string; value:string; width:number; amountBani?:number }>;
  trendCurrency?: {currency:'EUR'|'RON';rate:{date:string;ronPerEuro:string}|null};
  links?: Array<{ label:string; path:string }>;
  unsubscribeUrl?: string;
};
export const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
export function appLink(path: string, base = origin()) {
  if (!path.startsWith('/') || path.startsWith('//') || /[\\\r\n]/.test(path))
    throw new Error('EMAIL_INVALID_LINK');
  const url = new URL(path, base);
  if (url.origin !== new URL(base).origin) throw new Error('EMAIL_INVALID_LINK');
  return url.toString();
}
export function renderEmail(template: EmailTemplate, input: TemplateInput = {}, baseOrigin = origin()): EmailContent {
  const link = (path:string) => appLink(path,baseOrigin);
  const base = emailTemplates[template];
  const en=input.language==='en';
  const copy=englishEmailCopy[template];
  const t=en&&copy?{...base,...copy,subject:copy.subject??'AutoCare — '+copy.title}:base;
  const local=(ro:string,english:string)=>en?english:ro;
  const subject = ((!input.subject||input.subject===base.subject)?t.subject:input.subject).replace(/[\r\n]/g, ' ').slice(0, 180);
  const message = (!input.message||input.message===base.body)?t.body:translateApplicationCopy(input.message,en?'en':'ro');
  const isSecurityAction=template==='verification'||template==='password_reset'||!!input.actionUrl;
  const cta = isSecurityAction ? ((!input.ctaLabel||input.ctaLabel===base.cta)?t.cta:input.ctaLabel) : (input.design ? (!input.ctaLabel||input.ctaLabel===base.cta?t.cta:input.ctaLabel) : input.ctaLabel&&input.ctaLabel!==base.cta?input.ctaLabel:local('Deschide aplicația','Open the app'));
  const website=link(en?'/en':'/');
  const url = input.actionUrl || link(input.ctaPath || t.path);
  const parsed = new URL(url);
  const primaryUrl=isSecurityAction?url:link('/open-app?next='+encodeURIComponent(safeAppDestination(parsed.pathname+parsed.search+parsed.hash))+(en?'&lang=en':''));
  if (
    !['https:', 'http:'].includes(parsed.protocol) ||
    parsed.origin !== new URL(baseOrigin).origin ||
    /[\r\n]/.test(url)
  )
    throw new Error('EMAIL_INVALID_LINK');
  const name = input.name?.trim() || local('prietene','friend');
  const promotional = input.promotional || templateCategory(template) === 'promotional';
  const preferences = link('/cont?tab=Setări');
  const isReminder = template === 'reminder';
  const footer = promotional
    ? local('Primești acest mesaj deoarece ai acceptat comunicările promoționale AutoCare. Îți poți retrage acordul din preferințele de comunicare.','You received this message because you opted in to AutoCare promotional communications. Withdraw your consent in communication preferences.')
    : isReminder ? local('Memento AutoCare. Frecvența și canalele se gestionează din setările contului.','AutoCare reminder. Manage frequency and delivery channels in account settings.') : local('Mesaj tranzacțional AutoCare. Gestionează preferințele de comunicare din cont. Emailurile de securitate necesare autentificării sunt trimise la cererea ta.','AutoCare transactional message. Manage communication preferences in your account. Authentication security emails are sent at your request.');
  const unsubscribe = input.unsubscribeUrl && new URL(input.unsubscribeUrl).origin === new URL(baseOrigin).origin
    ? input.unsubscribeUrl : undefined;
  const links = (input.links ?? []).map(({label,path})=>({ label, url:link(path) }));
  const facts = input.facts ?? [];
  const trend = input.trend ?? [];
  const title=input.subject&&input.subject!==base.subject?subject:t.title;
  const formatted = input.design?.formatted;
  const plain = formatted ? message.replace(/\*\*([^*\n]+)\*\*/g,'$1').replace(/(^|\s)_([^_\n]+)_/g,'$1$2') : message;
  const text = `AutoCare\n\n${local('Salut','Hello')}, ${name}!\n\n${title}\n\n${plain}${facts.map(({label,value})=>'\n'+label+': '+value).join('')}${trend.map(({label,value})=>'\n'+label+': '+value).join('')}\n\n${cta}: ${primaryUrl}\n${local('Pe site','On the website')}: ${url}\n\n${footer}\n${local('Preferințe','Preferences')}: ${preferences}${links.map(({label,url})=>'\n'+label+': '+url).join('')}${unsubscribe?'\n'+local('Dezabonare','Unsubscribe')+': '+unsubscribe:''}\nAutoCare · ${local('Garajul tău digital','Your digital garage')}\n${link('/contact')}`;
  const e = escapeHtml;
  const style = input.design?.style ?? signatureTemplateMetadata(template)?.style;
  const visuals = studioVisuals[style ?? 'signature'];
  const palette = visuals.palette;
  const tone = input.previewTheme === 'dark' ? 'all' : input.previewTheme === 'light' ? 'not all' : '(prefers-color-scheme:dark)';
  const preheader = (en?input.design?.englishPreheader:input.design?.preheader) || input.preheader || (en?signatureTemplateMetadata(template)?.enPreheader:signatureTemplateMetadata(template)?.roPreheader) || (isSecurityAction ? subject : plain);
  const format = (value:string) => formatted
    ? e(value).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/(^|\s)_([^_\n]+)_/g,'$1<em>$2</em>')
    : e(value);
  const paragraphs=message.split(/\n\s*\n/).map(p=>`<p style="margin:0 0 18px;font-size:16px;line-height:1.75;color:#657584">${format(p).replace(/\n/g,'<br>')}</p>`).join('');
  const cards = facts.length ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="10" class="email-facts" bgcolor="#EDF4F7" style="margin:12px 0;border-radius:10px;color:#163548">${facts.map(({label,value}) => `<tr><td>${e(label)}</td><td align="right"><strong>${e(value)}</strong></td></tr>`).join('')}</table>` : '';
  const bars = trend.length ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="5" class="email-facts" style="color:#163548">${trend.map(({label,value,width})=>`<tr><td>${e(label)}</td><td width="50%"><table role="presentation" cellspacing="0" width="${Math.max(1,Math.min(100,Math.round(width)))}%" bgcolor="#147588"><tr><td height="8" aria-hidden="true"></td></tr></table></td><td align="right">${e(value)}</td></tr>`).join('')}</table>` : '';
  const related = links.map(({label,url})=>`<p style="margin:0 0 10px"><a class="email-link" href="${e(url)}" style="color:#075365;font-weight:bold;text-decoration:underline">${e(label)}</a></p>`).join('');
  const optOut = unsubscribe ? ` · <a class="email-link" href="${e(unsubscribe)}" style="color:#075365;text-decoration:underline">${local('Dezabonare','Unsubscribe')}</a>` : '';
  const banner = visuals.banner === 'hero' ? `<tr><td style="padding:0;background:#F6F9FB"><a href="${e(website)}" style="text-decoration:none"><img src="${e(link(emailAssets.hero.path))}" alt="${local('AUTOCARE · GARAJUL TĂU DIGITAL — AutoCare Premium. Documente, întreținere și cheltuieli.','AutoCare Premium — Your digital garage. Documents, maintenance and expenses.')}" width="600" height="279" style="display:block;width:100%;max-width:600px;height:auto;border:0;outline:none"></a></td></tr>` :
    visuals.banner === 'band' ? `<tr><td bgcolor="${palette}" style="padding:18px 26px;color:#fff;font-size:17px;font-weight:bold">${e(preheader.slice(0,130))}</td></tr>` :
    visuals.banner === 'rule' ? `<tr><td bgcolor="${palette}" height="5" aria-hidden="true"></td></tr>` : '';
  const html = `<!doctype html><html lang="${en?'en':'ro'}"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="supported-color-schemes" content="light dark"><title>${e(subject)}</title><style>@media only screen and (max-width:480px){.email-shell{width:100%!important}.email-pad{padding:28px 22px!important}.email-title{font-size:25px!important}.email-button-cell{display:block!important;width:100%!important;padding:0 0 12px!important}.email-cta{display:block!important;text-align:center!important}.email-outer{padding:16px 8px!important}}@media ${tone}{.email-outer{background:#101d26!important}.email-shell,.email-footer,.email-facts{background:#1a303d!important;color:#f4fafc!important}.email-pad p,.email-title{color:#ebf4f7!important}.email-link,.email-footer a{color:#b5e9f1!important}}</style></head><body style="margin:0;padding:0;background:#F6F9FB;font-family:Arial,Helvetica,sans-serif;color:#142333"><div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">${e(preheader.slice(0,130))}</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" bgcolor="#F6F9FB"><tr><td class="email-outer" align="center" style="padding:24px 12px"><table role="presentation" class="email-shell" width="600" cellspacing="0" cellpadding="0" border="0" bgcolor="#ffffff" style="width:100%;max-width:600px;background:#ffffff;border:1px solid #E3EBF0;border-radius:20px;overflow:hidden;box-shadow:0 12px 30px #20264218"><tr><td bgcolor="#092E3A" style="padding:14px 26px;background:#092E3A;color:#fff;font-size:15px;font-weight:bold"><img src="${e(link('/favicon-96.png'))}" width="28" height="28" alt="" style="vertical-align:middle;border:0;margin-right:9px">AutoCare${visuals.banner !== 'hero' ? `<span style="display:block;margin:7px 0 0;font-size:10px;letter-spacing:1px;color:#d4e5e9">${local('AUTOCARE · GARAJUL TĂU DIGITAL','AUTOCARE · YOUR DIGITAL GARAGE')}</span>` : ''}</td></tr>${banner}<tr><td class="email-pad" style="padding:26px 34px 22px"><p style="margin:0 0 18px;font-size:11px;letter-spacing:1px;font-weight:bold;color:#075365">${promotional?'AUTOCARE NEWS':isReminder?local('MEMENTO AUTOCARE','AUTOCARE REMINDER'):'AUTOCARE'}</p><p style="margin:0 0 14px;font-size:15px;color:#657584">${local('Salut','Hello')}, ${e(name)}!</p><h1 class="email-title" style="margin:0 0 14px;font-size:28px;line-height:1.3;letter-spacing:-.6px;color:#142333">${e(title)}</h1>${paragraphs}${cards}${bars}<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin:22px 0 18px"><tr><td class="email-button-cell" width="54%" valign="top" style="padding-right:18px"><a class="email-cta" href="${e(primaryUrl)}" style="display:block;padding:15px 12px;border:1px solid #075365;border-radius:10px;background:#075365;background:linear-gradient(180deg,#075365,#083B4A);color:#ffffff;font-size:15px;line-height:20px;font-weight:bold;text-decoration:none;text-align:center"><img src="${e(link(emailAssets.phone.path))}" width="23" height="23" alt="" style="display:inline-block;vertical-align:middle;border:0;margin-right:9px">${e(cta)} &nbsp;→</a></td><td class="email-button-cell" width="46%" valign="top" style="padding-top:4px"><a class="email-cta" href="${e(website)}" style="display:block;padding:12px 10px;border:1px solid #E3EBF0;border-radius:10px;background:#ffffff;color:#075365;font-size:15px;line-height:20px;font-weight:bold;text-decoration:none;text-align:center"><img src="${e(link(emailAssets.globe.path))}" width="21" height="21" alt="" style="display:inline-block;vertical-align:middle;border:0;margin-right:8px">${local('Vizitează site-ul','Visit website')}</a></td></tr></table>${related}<p style="margin:18px 0 0;font-size:12px;line-height:1.6;color:#657584;word-break:break-word">${local('Butonul nu funcționează? Deschide acest link:','Button not working? Open this link:')}<br><a class="email-link" href="${e(url)}" style="color:#075365;text-decoration:underline">${e(url)}</a></p></td></tr><tr><td class="email-pad email-footer" style="padding:18px 36px 20px;background:#EDF4F7"><p style="font-size:12px;line-height:1.65;color:#657584;margin:0 0 12px">${e(footer)}</p><p style="font-size:12px;line-height:1.7;margin:0 0 16px"><a href="${e(preferences)}" style="color:#075365;text-decoration:underline">${local('Preferințe de comunicare','Communication preferences')}</a>${optOut} · <a href="${e(link('/confidentialitate'))}" style="color:#075365;text-decoration:underline">${local('Confidențialitate','Privacy')}</a> · <a href="${e(link('/contact'))}" style="color:#075365;text-decoration:underline">Contact</a></p><p style="font-size:11px;line-height:1.7;color:#657584;margin:0;border-top:1px solid #E3EBF0;padding-top:14px">© ${new Date().getUTCFullYear()} AutoCare · ${local('Garajul tău digital','Your digital garage')} · <a href="mailto:contactautocare9@gmail.com" style="color:#075365;text-decoration:underline">contactautocare9@gmail.com</a></p></td></tr></table></td></tr></table></body></html>`;
  return { subject, text, html: palette==='#075365'?html:html.replaceAll('#075365',palette), ...(unsubscribe ? { unsubscribeUrl:unsubscribe } : {}) };
}
