export const mobileWorkspaceSections = [
  { id: 'Dashboard', ro: 'Acasă', en: 'Home' },
  { id: 'Garaj', ro: 'Garaj', en: 'Garage' },
  { id: 'AutoCare Finder', ro: 'Finder', en: 'Finder' },
  { id: 'Acțiuni', ro: 'Adaugă', en: 'Add' },
  { id: 'Plan întreținere', ro: 'Condu', en: 'Drive' },
  { id: 'Mai multe', ro: 'Mai multe', en: 'More' },
] as const;
export const finderTabs = {
  fuel:'AutoCare Fuel Finder', service:'AutoCare Service Finder', parking:'Smart Parking',
  inspection:'Finder ITP', tyres:'Finder Vulcanizare', wash:'Finder Spălătorii',
  charging:'Finder Încărcare electrică', parts:'Finder Piese auto',
} as const;
export type FinderMode = keyof typeof finderTabs;
export const finderHome = 'AutoCare Finder';
export function finderMode(tab:string): FinderMode|undefined {
  return (Object.keys(finderTabs) as FinderMode[]).find(mode=>finderTabs[mode]===tab);
}

export const premiumWorkspaceNames = ['AutoCare Scan', 'AutoCare Predict', 'AutoCare Money', 'Digital Passport', 'Smart Alerts', 'Monthly Review', 'Mechanic AI', 'AutoCare Family', 'AutoCare Travel', 'Smart Parking', 'Tire Manager', 'AutoCare Business', 'Accident Assist', 'AutoCare Cloud', 'AutoCare Market Value', 'AutoCare Fuel Finder', 'AutoCare Recall Monitor', 'AutoCare Service Finder', 'AutoCare Battery Monitor', 'AutoCare OBD Connect'] as const;
export const workspaceSections = [
  {id:'Centru de ajutor',ro:'Centrul de ajutor',en:'Help Center',group:'help',icon:'support'},
  {id:'Feedback',ro:'Trimite feedback',en:'Send feedback',group:'help',icon:'support'},
  { id: 'Cont', ro: 'Cont', en: 'Account', group: 'account', icon: 'settings' },
  { id: 'Dashboard', ro: 'Acasă', en: 'Home', group: 'overview', icon: 'home' },
  { id: finderHome, ro: finderHome, en: finderHome, group: 'care', icon: 'route' },
  { id: 'Garaj', ro: 'Garajul meu', en: 'My garage', group: 'garage', icon: 'car' },
  { id: 'AutoCare AI', ro: 'AutoCare AI', en: 'AutoCare AI', group: 'garage', icon: 'premium' },
  { id: 'Documente', ro: 'Documente', en: 'Documents', group: 'garage', icon: 'files' },
  { id: 'RCA & Rovinietă', ro: 'RCA & Rovinietă', en: 'RCA & Road vignette', group: 'garage', icon: 'files' },
  {
    id: 'Istoric auto',
    ro: 'Istoric auto',
    en: 'Vehicle history',
    group: 'garage',
    icon: 'history',
  },
  { id: 'Întreținere', ro: 'Întreținere', en: 'Maintenance', group: 'care', icon: 'wrench' },
  { id: 'Calendar', ro: 'Calendar', en: 'Calendar', group: 'care', icon: 'calendar' },
  {
    id: 'Plan întreținere',
    ro: 'SmartDrive GPS',
    en: 'SmartDrive GPS',
    group: 'care',
    icon: 'route',
  },
  { id: 'Kilometraj', ro: 'Kilometraj', en: 'Mileage', group: 'care', icon: 'gauge' },
  ...([
    ['inspection','ITP','Vehicle inspection'], ['tyres','Vulcanizare','Tyre service'],
    ['wash','Spălătorii','Car washes'], ['charging','Încărcare electrică','EV charging'], ['parts','Piese auto','Car parts'],
  ] as const).map(([mode,ro,en])=>({id:finderTabs[mode],ro,en,group:'premium',icon:'route'} as const)),
  ...premiumWorkspaceNames.map(id=>({id,ro:id,en:id,group:'premium',icon:'premium'} as const)),
  { id: 'Cheltuieli', ro: 'Cheltuieli', en: 'Expenses', group: 'account', icon: 'wallet' },
  { id: 'Notificări', ro: 'Notificări', en: 'Notifications', group: 'account', icon: 'bell' },
  {
    id: 'Abonament',
    ro: 'Abonament',
    en: 'Subscription',
    group: 'account',
    icon: 'credit',
  },
  {
    id: 'Centru de suport',
    ro: 'Centru de suport',
    en: 'Support center',
    group: 'help',
    icon: 'support',
  },
  {id:'Rapoarte',ro:'Rapoarte',en:'Reports',group:'account',icon:'files'},
  {id:'Premium',ro:'Premium',en:'Premium',group:'account',icon:'premium'},
  { id: 'Setări', ro: 'Setări', en: 'Settings', group: 'help', icon: 'settings' },
] as const;
export const workspaceGroups = [
  { id: 'overview', ro: 'SPAȚIUL MEU', en: 'MY WORKSPACE' },
  { id: 'garage', ro: 'GARAJ', en: 'GARAGE' },
  { id: 'care', ro: 'ÎNTREȚINERE ȘI TRASEE', en: 'CARE & TRIPS' },
  { id: 'account', ro: 'CONTROL ȘI COSTURI', en: 'CONTROL & COSTS' },
  { id: 'premium', ro: 'PREMIUM', en: 'PREMIUM' },
  { id: 'help', ro: 'CONT ȘI AJUTOR', en: 'ACCOUNT & HELP' },
] as const;
export function normalizeWorkspaceTab(value: string | null | undefined) {
  const aliases: Record<string, string> = {
    Acasă: 'Dashboard',
    Intervenții: 'Întreținere',
    'SmartDrive GPS': 'Plan întreținere',
    'Garajul meu': 'Garaj',
  };
  const tab = value ? aliases[value] || value : 'Dashboard';
  return workspaceSections.some((s) => s.id === tab) || tab === 'Administrare' || tab === 'Feedback utilizatori' ? tab : 'Dashboard';
}
export const workspaceVehicleTab=(tab:string)=>['Garaj','AutoCare AI','Digital Passport','AutoCare Scan','Mechanic AI'].includes(tab);
export function workspaceHref(path: string, tab: string, vehicle?: string | null) {
  const url = new URL(path, 'https://autocare.invalid');
  const section = normalizeWorkspaceTab(tab);
  if(url.searchParams.get('tab')!==section)url.hash='';
  url.searchParams.set('tab', section);
  if (workspaceVehicleTab(section) && vehicle) url.searchParams.set('vehicle', vehicle);
  else url.searchParams.delete('vehicle');
  return url.pathname + url.search + url.hash;
}
export const normalizeWorkspaceSearch = (value: string) =>
  value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('ro')
    .trim();

export function translationSource(current:string,previous:{source:string;rendered:string}|undefined){
  return previous && previous.rendered===current ? previous.source : current;
}
