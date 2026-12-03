'use client';
import { MessageSquare, Star, CreditCard, Bell, Settings, HelpCircle, LogOut, ChevronRight, CarFront as CarFrontIcon, Gauge, Wallet, CalendarDays, History, Shield, Files, Wrench } from 'lucide-react';
import { useApplicationLanguage } from '../application-locale';
import { AppUpdateSettings } from '../auto-update';
import MobileInstall from '../mobile-install';
import { AppStatus } from './ui';
import type { dashboard } from '@/lib/service';
type Data = Awaited<ReturnType<typeof dashboard>>;
export default function AccountHub({ data, name, navigate, onSettings, onLanguage, onSignOut, signingOut, preview }: { data: Data; name: string; navigate: (tab: string) => void; onSettings: (panel: string) => void; onLanguage:(language:'ro'|'en')=>void; onSignOut: () => void; signingOut: boolean; preview: boolean }) {
  const language = useApplicationLanguage(), en = language === 'en';
  const links = [
    {title: en ? 'My garage tools' : 'Instrumentele garajului', rows: [
      ['Documente','Documente','Documents',Files],['RCA & Rovinietă','RCA & Rovinietă','RCA & Road vignette',Shield],['Întreținere','Întreținere','Maintenance',Wrench],['Rapoarte','Rapoarte','Reports',Files],['Kilometraj','Kilometraj și istoric','Mileage & readings',Gauge],['Cheltuieli','Cheltuieli','Expenses',Wallet],['Calendar','Calendar','Calendar',CalendarDays],['Istoric auto','Istoric complet','Vehicle history',History],
    ]},
  ] as const;
  const t = (ro: string, english: string) => en ? english : ro;
  const staff = ['founder', 'superadmin', 'admin', 'assistant'].includes(data.profile.role);
  return <section className="rg-account sig-account" data-workspace-ui>
    <header className="sig-account-profile">
      <span className="app-profile-avatar" aria-hidden="true">{name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('')}</span>
      <div><h1 data-user-content>{name}</h1><AppStatus state={data.premium?'valid':'unscheduled'}>{data.premium?'AutoCare Premium':t('Cont gratuit','Free account')}</AppStatus></div>
      <button type="button" onClick={()=>onSettings('account')}>{t('Editează profilul','Edit profile')}<ChevronRight size={17}/></button>
    </header>
    <div className="sig-account-columns">
      <section className="sig-account-section">
        <h2>{t('Cont și preferințe','Account and preferences')}</h2>
        <div className="sig-account-rows">
          <button type="button" onClick={()=>onSettings('account')}><Shield size={20}/><span>{t('Securitate și date personale','Security and personal data')}</span><ChevronRight size={17}/></button>
          <button type="button" onClick={()=>onSettings('alerts')}><Bell size={20}/><span>{t('Preferințe notificări','Notification preferences')}</span><ChevronRight size={17}/></button>
          <button type="button" onClick={()=>navigate('Setări')}><Settings size={20}/><span>{t('Setări aplicație','App settings')}</span><ChevronRight size={17}/></button>
          <div className="sig-account-language"><span>{t('Limba aplicației','App language')}</span><div role="group" aria-label={t('Limba aplicației','App language')}>
            <button type="button" aria-pressed={!en} onClick={()=>onLanguage('ro')}>RO</button>
            <button type="button" aria-pressed={en} onClick={()=>onLanguage('en')}>EN</button>
          </div></div>
        </div>
      </section>
      <section className="sig-account-section">
        <h2>{t('Abonament și dispozitiv','Membership and device')}</h2>
        <div className="sig-account-rows">
          <button type="button" onClick={()=>navigate('Abonament')}><CreditCard size={20}/><span>{t('Gestionează abonamentul','Manage subscription')}</span><ChevronRight size={17}/></button>
          <button type="button" onClick={()=>navigate('Premium')}><Star size={20}/><span>{t('Beneficii Premium','Premium benefits')}</span><ChevronRight size={17}/></button>
          <AppUpdateSettings/>
          <button type="button" onClick={()=>onSettings('device')}><Files size={20}/><span>{t('Despre aplicație','About the app')}</span><ChevronRight size={17}/></button>
          <MobileInstall/>
        </div>
      </section>
      <section className="sig-account-section">
        <h2>{t('Ajutor','Help')}</h2>
        <div className="sig-account-rows">
          <button type="button" onClick={()=>navigate('Centru de ajutor')}><HelpCircle size={20}/><span>{t('Centrul de ajutor','Help center')}</span><ChevronRight size={17}/></button>
          <button type="button" onClick={()=>navigate('Centru de suport')}><MessageSquare size={20}/><span>{t('Centrul de suport','Support center')}</span><ChevronRight size={17}/></button>
          <button type="button" onClick={()=>navigate('Feedback')}><Star size={20}/><span>{t('Trimite feedback','Send feedback')}</span><ChevronRight size={17}/></button>
        </div>
      </section>
      <details className="sig-account-section sig-account-tools">
        <summary><CarFrontIcon size={20}/>{t('Instrumentele garajului','Garage tools')}<ChevronRight size={17}/></summary>
        <div className="sig-account-rows">{links[0].rows.map(([tab,ro,english,Icon])=><button type="button" key={tab} onClick={()=>navigate(tab)}>
          <Icon size={20}/><span>{t(ro,english)}</span><ChevronRight size={17}/>
        </button>)}</div>
      </details>
      {staff&&<section className="sig-account-section">
        <h2>{t('Echipa AutoCare','AutoCare team')}</h2>
        <div className="sig-account-rows">
          <a href="/admin"><Shield size={20}/><span>{t('Panoul echipei','Team workspace')}</span><ChevronRight size={17}/></a>
          {['admin','superadmin','founder'].includes(data.profile.role)&&<button type="button" onClick={()=>navigate('Feedback utilizatori')}><MessageSquare size={20}/><span>{t('Feedback utilizatori','User feedback')}</span><ChevronRight size={17}/></button>}
          {data.profile.role==='admin'&&<button type="button" onClick={()=>navigate('Administrare')}><Shield size={20}/><span>{t('Administrare','Administration')}</span><ChevronRight size={17}/></button>}
        </div>
      </section>}
    </div>
    <button className="sig-sign-out" type="button" onClick={onSignOut} disabled={signingOut||preview}><LogOut size={19}/>{signingOut?t('Se deconectează…','Signing out…'):t('Deconectare','Sign out')}</button>
  </section>;
}
