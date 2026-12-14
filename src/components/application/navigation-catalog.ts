import {
  Activity, BatteryCharging, BellRing, CalendarDays, CarFront, CircleDot, CircleHelp, Cloud,
  CreditCard, Database, FileBarChart, FileScan, Files, Fuel, Gauge, Headset, History,
  House, MapPin, MessageSquare, Navigation, Route, Settings2, ShieldAlert, ShieldCheck,
  Sparkles, Star, TrendingUp, UserRound, Users, Wallet, Wrench, Building2, Camera,ParkingCircle} from 'lucide-react';
import {finderAvailable, finderModeEnabled} from '@/lib/premium-release-flags';
import {finderHome, finderMode, finderTabs, normalizeWorkspaceSearch, workspaceSections} from '@/lib/workspace';
import {premiumModuleEntries} from './premium-intelligence-hub';

type Language = 'ro' | 'en';
type Group = { id: string; ro: string; en: string };
export const navigationGroups: Group[] = [
  {id:'vehicle',ro:'Vehiculul meu',en:'My vehicle'},
  {id:'driving',ro:'Conducere și localizare',en:'Driving and locations'},
  {id:'finance',ro:'Finanțe',en:'Finances'},
  {id:'intelligence',ro:'Inteligență și diagnoză',en:'Intelligence and diagnostics'},
  {id:'protection',ro:'Protecție și administrare',en:'Protection and management'},
  {id:'account',ro:'Cont și asistență',en:'Account and support'},
];
type Definition = {id:string;group:string;icon:typeof House;ro?:string;en?:string;copy?:[string,string];keywords?:string};
const definitions: Definition[] = [
  {id:'Garaj',group:'vehicle',icon:CarFront,copy:['Vehicule, fișe și istoric','Vehicles, details and history']},
  {id:'Documente',group:'vehicle',icon:Files,copy:['Acte, atașamente și valabilitate','Documents, attachments and expiry']},
  {id:'RCA & Rovinietă',group:'vehicle',icon:ShieldCheck,copy:['Verifică termenele poliței și rovinietei','Check insurance and vignette deadlines']},
  {id:'Întreținere',group:'vehicle',icon:Wrench,copy:['Revizii, reparații și termene','Service, repairs and deadlines']},
  {id:'Kilometraj',group:'vehicle',icon:Gauge,copy:['Citiri și distanțe înregistrate','Odometer readings and recorded distances']},
  {id:'Istoric auto',group:'vehicle',icon:History},
  {id:'Tire Manager',group:'vehicle',icon:CircleDot,keywords:'anvelope cauciucuri tyres tires'},
  {id:'Digital Passport',group:'vehicle',icon:ShieldCheck,keywords:'pașaport dosar'},
  {id:'AutoCare Recall Monitor',group:'vehicle',icon:ShieldAlert,ro:'Recall Monitor',en:'Recall Monitor',keywords:'rechemări'},
  {id:'Plan întreținere',group:'driving',icon:Navigation,ro:'SmartDrive GPS',en:'SmartDrive GPS',copy:['Trasee și istoric GPS','GPS routes and trip history'],keywords:'hartă map traseu'},
  {id:finderHome,group:'driving',icon:MapPin,keywords:'parcare service benzinărie încărcare spălătorie vulcanizare ITP piese parking fuel'},
  {id:'AutoCare Travel',group:'driving',icon:Route,ro:'Travel',en:'Travel'},
  ...([
    ['service',Wrench],['parking',ParkingCircle],['inspection',ShieldCheck],['tyres',CircleDot],
    ['wash',Sparkles],['charging',BatteryCharging],['parts',Wrench],
  ] as const).map(([mode,icon]):Definition=>({id:finderTabs[mode],group:'driving',icon,keywords:mode==='parking'?'parcare mașina mea loc salvat unde am parcat':undefined,copy:mode==='parking'?['Parcări publice și locul salvat al mașinii','Public parking and your saved parking spot']:['Categorie în AutoCare Finder','Category in AutoCare Finder']})),
  {id:'Cheltuieli',group:'finance',icon:Wallet,copy:['Sume, categorii și comparații','Spending, categories and comparisons']},
  {id:finderTabs.fuel,group:'finance',icon:Fuel,ro:'Alimentare în Finder',en:'Fuel in Finder',keywords:'combustibil benzinărie motorină petrol'},
  {id:'AutoCare Money',group:'finance',icon:Wallet},
  {id:'AutoCare Market Value',group:'finance',icon:TrendingUp,ro:'Market Value',en:'Market Value',keywords:'evaluare preț'},
  {id:'Monthly Review',group:'finance',icon:CalendarDays,keywords:'sumar lunar'},
  {id:'Rapoarte',group:'finance',icon:FileBarChart,copy:['Istoric, combustibil și exporturi','History, fuel and exports'],keywords:'cost consum statistici PDF'},
  {id:'AutoCare AI',group:'intelligence',icon:Sparkles},
  {id:'Mechanic AI',group:'intelligence',icon:MessageSquare,keywords:'mecanic diagnoză'},
  {id:'AutoCare Predict',group:'intelligence',icon:CalendarDays,ro:'Predict',en:'Predict'},
  {id:'AutoCare OBD Connect',group:'intelligence',icon:Activity,ro:'OBD Connect',en:'OBD Connect'},
  {id:'AutoCare Battery Monitor',group:'intelligence',icon:BatteryCharging,ro:'Battery Monitor',en:'Battery Monitor',keywords:'baterie tensiune'},
  {id:'Smart Alerts',group:'intelligence',icon:BellRing},
  {id:'AutoCare Scan',group:'protection',icon:FileScan},
  {id:'Accident Assist',group:'protection',icon:Camera},
  {id:'AutoCare Cloud',group:'protection',icon:Cloud},
  {id:'AutoCare Family',group:'protection',icon:Users},
  {id:'AutoCare Business',group:'protection',icon:Building2},
  {id:'Premium',group:'protection',icon:Star,ro:'Director Premium',en:'Premium directory'},
  {id:'Cont',group:'account',icon:UserRound,ro:'Profil',en:'Profile'},
  {id:'Setări',group:'account',icon:Settings2,copy:['Preferințe, dispozitiv și actualizări','Preferences, device and updates'],keywords:'versiune release APK update'},
  {id:'Abonament',group:'account',icon:CreditCard},
  {id:'Notificări',group:'account',icon:BellRing},
  {id:'Calendar',group:'account',icon:CalendarDays},
  {id:'Centru de ajutor',group:'account',icon:CircleHelp},
  {id:'Centru de suport',group:'account',icon:Headset},
  {id:'Feedback',group:'account',icon:MessageSquare},
];
export interface NavigationModule {
  id:string; group:string; icon:typeof Database; label:string; description:string; premium:boolean; keywords:string; searchOnly?:boolean;
}

export function navigationModules(language:Language, premium:boolean, preview:boolean):NavigationModule[] {
  const premiumByName=new Map(premiumModuleEntries(language,preview).map(entry=>[entry.name,entry]));
  return definitions.flatMap(({id,group,icon,ro,en,copy,keywords})=>{
    const route=workspaceSections.find(section=>section.id===id);
    const entry=premiumByName.get(id);
    const mode=finderMode(id);
    if (!route || (mode && (!premium||preview||!finderModeEnabled(mode))) ||
      (id===finderHome&&(!premium||preview||!finderAvailable())) ||
      (!mode&&route.group==='premium'&&(!premium||!entry?.enabled))) return [];
    return [{id,group,icon,label:(language==='ro'?ro:en)??route[language],
      description:copy?.[language==='ro'?0:1]??entry?.copy??'',
      searchOnly:mode==='fuel'||mode==='service',premium:!!(entry||mode||id===finderHome)&&id!=='Premium',keywords:[route.ro,route.en,id,keywords].filter(Boolean).join(' ')}];
  });
}
export function findNavigationModules(modules:NavigationModule[],query:string) {
  const tokens=normalizeWorkspaceSearch(query).split(/\s+/).filter(Boolean);
  return modules.filter(module=>{
    const corpus=normalizeWorkspaceSearch([module.label,module.description,module.keywords].join(' '));
    return tokens.every(token=>corpus.includes(token));
  });
}
