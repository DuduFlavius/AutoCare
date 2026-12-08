'use client';

import { BellRing, CalendarClock, ChevronRight, FileScan, FolderLock, WalletCards, Users, Route, MapPin, CircleDot, Building2, Camera, Cloud } from 'lucide-react';

import {
  localScanEnabled, predictEnabled, moneyEnabled, passportEnabled, smartAlertsEnabled, monthlyReviewEnabled, signature30Enabled, signature31Enabled,
} from '@/lib/premium-release-flags';

export function PremiumIntelligenceHub({ language, navigate, preview }: {
  language: 'ro' | 'en';
  navigate: (tab: string) => void;
  preview?: boolean;
}) {
  const en = language === 'en';
  const sections = [
    { enabled: localScanEnabled(), icon: FileScan, name: 'AutoCare Scan', copy: en ? 'Extract fields from documents and review the originals before saving.' : 'Extrage câmpurile din documente și verifică originalele înainte de salvare.', href: '/cont?tab=AutoCare+AI&scan=1' },
    { enabled: predictEnabled(), icon: CalendarClock, name: 'AutoCare Predict', copy: en ? 'Plan maintenance using recorded mileage and service intervals.' : 'Planifică lucrările folosind kilometrajul și intervalele de service înregistrate.', tab: 'Întreținere' },
    { enabled: moneyEnabled(), icon: WalletCards, name: 'AutoCare Money', copy: en ? 'Track recorded costs, budgets and savings for each vehicle.' : 'Urmărește costurile înregistrate, bugetele și economiile fiecărui vehicul.', tab: 'Cheltuieli' },
    { enabled: passportEnabled(), icon: FolderLock, name: 'Digital Passport', copy: en ? 'Share selected vehicle records using a revocable link.' : 'Distribuie înregistrări selectate printr-un link pe care îl poți revoca.', href: '#premium-mechanic-folder' },
    { enabled: smartAlertsEnabled(), icon: BellRing, name: 'Smart Alerts', copy: en ? 'Review reminders and manage your alert preferences.' : 'Consultă alertele din aplicație și alege ce urmărești.', tab: 'Notificări' },
    { enabled: monthlyReviewEnabled(), icon: CalendarClock, name: 'Monthly Review', copy: en ? 'Review the last completed month and export a PDF.' : 'Consultă ultima lună încheiată și descarcă raportul PDF.', href: '#premium-reports' },
    { enabled: !preview && signature30Enabled('family'), icon: Users, name: 'AutoCare Family', copy: en ? 'Share selected vehicles and manage access.' : 'Partajează vehicule selectate și gestionează accesul.', href: '#signature27-family' },
    { enabled: !preview && signature30Enabled('travel'), icon: Route, name: 'AutoCare Travel', copy: en ? 'Plan a route and estimate fuel costs.' : 'Planifică ruta și estimează costul combustibilului.', href: '#signature27-travel' },
    { enabled: !preview && signature30Enabled('parking'), icon: MapPin, name: 'Smart Parking', copy: en ? 'Save your parking spot on this device.' : 'Salvează locul de parcare pe dispozitiv.', href: '#smart-parking-qa' },
    { enabled: !preview && signature30Enabled('tyre'), icon: CircleDot, name: 'Tire Manager', copy: en ? 'Record tread depth and view tyre history.' : 'Înregistrează adâncimea profilului și consultă istoricul.', href: '#signature30-tyre' },
    { enabled: !preview && signature30Enabled('business'), icon: Building2, name: 'AutoCare Business', copy: en ? 'Manage fleet drivers and export reports.' : 'Gestionează șoferii flotei și exportă rapoarte.', href: '#signature28-business' },
    { enabled: !preview && signature30Enabled('accident'), icon: Camera, name: 'Accident Assist', copy: en ? 'Prepare an incident file with notes and photos.' : 'Pregătește dosarul incidentului cu note și fotografii.', href: '#signature27-accident' },
    { enabled: !preview && signature30Enabled('cloud'), icon: Cloud, name: 'AutoCare Cloud', copy: en ? 'Back up and restore your encrypted incident file.' : 'Salvează și restaurează copia criptată a dosarului.', href: '#signature27-cloud' },
    { enabled: !preview && signature31Enabled('mechanic'), icon: FileScan, name: 'Mechanic AI', copy: en ? 'Review symptoms and recorded maintenance.' : 'Consultă simptomele și lucrările înregistrate.', href: '#signature27-mechanic' },
    { enabled: !preview && signature31Enabled('market'), icon: WalletCards, name: 'AutoCare Market Value', copy: en ? 'Compare relevant asking prices.' : 'Compară prețuri de listare relevante.', href: '#signature31-market' },
    { enabled: !preview && signature31Enabled('fuel'), icon: MapPin, name: 'AutoCare Fuel Finder', copy: en ? 'Find stations and verify available prices.' : 'Găsește stații și verifică prețurile disponibile.', href: '#signature31-fuel' },
    { enabled: !preview && signature31Enabled('recall'), icon: BellRing, name: 'AutoCare Recall Monitor', copy: en ? 'Review and track recall notices.' : 'Consultă și urmărește campaniile de rechemare.', href: '#signature31-recall' },
    { enabled: !preview && signature31Enabled('service'), icon: MapPin, name: 'AutoCare Service Finder', copy: en ? 'Find nearby workshops by specialisation.' : 'Găsește ateliere după specializare.', href: '#signature31-service' },
    { enabled: !preview && signature31Enabled('battery'), icon: CircleDot, name: 'AutoCare Battery Monitor', copy: en ? 'Record and compare battery voltage.' : 'Înregistrează și compară tensiunea bateriei.', href: '#signature31-battery' },
    { enabled: !preview && signature31Enabled('obd'), icon: FileScan, name: 'AutoCare OBD Connect', copy: en ? 'Review read-only diagnostic data.' : 'Consultă datele de diagnostic în citire.', href: '#signature31-obd' },
  ].filter(section => section.enabled);
  if (!sections.length) return null;
  return <section className="card" data-workspace-ui aria-labelledby="premium-intelligence-title">
    <h2 id="premium-intelligence-title">Premium Intelligence</h2>
    <div className="premium-intelligence-links">
      {sections.map(({ icon: Icon, name, copy, tab, href }) => {
        const label = <><Icon size={20} aria-hidden="true"/><span><strong>{name}</strong><small>{copy}</small></span><ChevronRight size={17} aria-hidden="true"/></>;
        return tab
          ? <button className="button" type="button" key={name} onClick={() => navigate(tab)}>{label}</button>
          : <a className="button" key={name} href={href}>{label}</a>;
      })}
    </div>
  </section>;
}
