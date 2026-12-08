'use client';

import { BellRing, CalendarClock, ChevronRight, FileScan, FolderLock, WalletCards } from 'lucide-react';

import {
  localScanEnabled, predictEnabled, moneyEnabled, passportEnabled, smartAlertsEnabled, monthlyReviewEnabled,
} from '@/lib/premium-release-flags';

export function PremiumIntelligenceHub({ language, navigate }: {
  language: 'ro' | 'en';
  navigate: (tab: string) => void;
}) {
  const en = language === 'en';
  const sections = [
    { enabled: localScanEnabled(), icon: FileScan, name: 'AutoCare Scan', copy: en ? 'Extract fields from documents and review the originals before saving.' : 'Extrage câmpurile din documente și verifică originalele înainte de salvare.', href: '/cont?tab=AutoCare+AI&scan=1' },
    { enabled: predictEnabled(), icon: CalendarClock, name: 'AutoCare Predict', copy: en ? 'Plan maintenance using recorded mileage and service intervals.' : 'Planifică lucrările folosind kilometrajul și intervalele de service înregistrate.', tab: 'Întreținere' },
    { enabled: moneyEnabled(), icon: WalletCards, name: 'AutoCare Money', copy: en ? 'Track recorded costs, budgets and savings for each vehicle.' : 'Urmărește costurile înregistrate, bugetele și economiile fiecărui vehicul.', tab: 'Cheltuieli' },
    { enabled: passportEnabled(), icon: FolderLock, name: 'Digital Passport', copy: en ? 'Share selected vehicle records using a revocable link.' : 'Distribuie înregistrări selectate printr-un link pe care îl poți revoca.', href: '#premium-mechanic-folder' },
    { enabled: smartAlertsEnabled(), icon: BellRing, name: 'Smart Alerts', copy: en ? 'Review reminders and manage your alert preferences.' : 'Consultă alertele din aplicație și alege ce urmărești.', tab: 'Notificări' },
    { enabled: monthlyReviewEnabled(), icon: CalendarClock, name: 'Monthly Review', copy: en ? 'Review the last completed month and export a PDF.' : 'Consultă ultima lună încheiată și descarcă raportul PDF.', href: '#premium-reports' },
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
