'use client';
import { ArrowLeft, Bell, Search, Star, Ellipsis, CarFront, CircleHelp, LogOut, Settings } from 'lucide-react';
import {finderHome} from '@/lib/workspace';
import {ActionMenu} from '../action-menu';
import LanguageMenu from '../language-menu';
import { useApplicationLanguage } from '../application-locale';
export default function ApplicationHeader({
  title,
  studio=false,
  android,
  name,
  unread,
  premium,
  onSearch,
  onNotifications,
  onAccount,
  onPremium,
  onSignOut,
  signingOut,
  preview,
  onLanguage,
  onMenu,
  menuOpen,
  onHome,
  onHelp,
}: {
  onMenu: () => void;
  menuOpen: boolean;
  onHome?: () => void;
  onHelp: () => void;
  title: string;
  studio?: boolean;
  reference?:boolean;
  android?:boolean;
  name: string;
  unread: number;
  premium: boolean;
  onSearch: () => void;
  onNotifications: () => void;
  onAccount: () => void;
  onPremium: () => void;
  onSignOut: () => void;
  signingOut: boolean;
  preview: boolean;
  onLanguage: (language: 'ro' | 'en') => void;
}) {
  const en = useApplicationLanguage() === 'en';
  const isHome = title === (en ? 'Home' : 'Acasă');
  const initials=name.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join('').toLocaleUpperCase();
  return (
    <header className="rg-app-header app-header app-topbar" data-workspace-ui>
      <div className="rg-m-header">
        {isHome && !android && <button type="button" className="ac-native-menu-trigger" onClick={onMenu} aria-haspopup="dialog" aria-expanded={menuOpen} aria-label={en?'Open menu':'Deschide meniul'}><Ellipsis size={22} aria-hidden="true"/></button>}
        {!isHome && onHome && <button className="rg-mobile-back" type="button" onClick={onHome} aria-label={en ? 'Back to Home' : 'Înapoi la Acasă'}><ArrowLeft size={20}/></button>}
        <div className="rg-mobile-title">
          {isHome||studio&&title!==finderHome?<span className="rg-m-brand">{android?<img src="/brand/autocare-pearl-mark.svg" width={32} height={32} alt=""/>:<CarFront size={25} aria-hidden="true"/>}<span>AutoCare{android&&premium&&<small>Premium</small>}</span></span>:title===finderHome?<span className="rg-mobile-finder-title">{title}</span>:<h1 title={title}>{title}</h1>}
        </div>
        <div className="rg-mobile-controls">
          <button type="button" className="uc-notification-entry" onClick={onNotifications} aria-label={en?'Notifications':'Notificări'}><Bell size={20}/>{unread>0&&<small>{unread>99?'99+':unread}</small>}</button>
          {android&&isHome?<button type="button" className="a21-header-avatar" onClick={onAccount} aria-label={en?'My account':'Contul meu'}>{initials||'A'}</button>:<button type="button" onClick={onHelp} aria-label={en?'Help Center':'Centrul de ajutor'}><CircleHelp size={20}/></button>}
        </div>
      </div>
      <div className="rg-desktop-header"><button className="rg-header-search" onClick={onSearch}><Search size={20}/><span>{en?'Search the application… (Ctrl + K)':'Caută în aplicație… (Ctrl + K)'}</span></button><span className="rg-header-breadcrumb">{title}</span><div className="rg-header-controls"><button type="button" className="rg-header-navigation" aria-haspopup="dialog" aria-expanded={menuOpen}
      onClick={onMenu}><Ellipsis size={18}/>{en?'More':'Mai multe'}</button><button className="rg-header-notification uc-notification-entry" onClick={onNotifications} aria-label={en?`Notifications, ${unread} unread`:`Notificări, ${unread} necitite`}><Bell size={21}/>{unread>0&&<small>{unread>99?'99+':unread}</small>}</button><button className="rg-header-premium" onClick={onPremium}><Star size={15}/>{premium?(en?'Premium active':'Premium activ'):'Premium'}</button><LanguageMenu plain language={en?'en':'ro'} onChange={onLanguage} compact/><div className="rg-profile-menu"><ActionMenu label={en?'My account':'Contul meu'} triggerContent={<span>{initials||'A'}</span>}>
        <button type="button" onClick={onAccount}><Settings size={17}/>{en?'Profile and settings':'Profil și setări'}</button>
        <button type="button" onClick={onPremium}><Star size={17}/>{en?'Premium directory':'Directorul Premium'}</button>
        <button type="button" onClick={onHelp}><CircleHelp size={17}/>{en?'Help center':'Centrul de ajutor'}</button>
        <button type="button" disabled={preview||signingOut} onClick={onSignOut}><LogOut size={17}/>{en?'Sign out':'Deconectare'}</button>
      </ActionMenu></div></div></div>
    </header>
  );
}
