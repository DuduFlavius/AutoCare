'use client';

import {createContext, useContext, useEffect, useState, type ReactNode} from 'react';
import {Capacitor} from '@capacitor/core';
import Link from 'next/link';
import {androidAppIntent, androidPackage} from '@/lib/app-links';

type Installation = 'native' | 'android' | 'web' | null;
const InstallationContext = createContext<Installation>(null);

export function PublicInstallState({children}: {children: ReactNode}) {
  const [installed, setInstalled] = useState<Installation>(null);

  useEffect(() => {
    const display = window.matchMedia('(display-mode: standalone)');
    const device = navigator as Navigator & {
      standalone?: boolean;
      getInstalledRelatedApps?: () => Promise<{platform: string; id?: string; url?: string}[]>;
    };
    let active = true;
    let installedHere = false;
    let request = 0;
    const detect = async () => {
      const current = ++request;
      if (Capacitor.isNativePlatform()) {setInstalled('native'); return;}
      if (display.matches || device.standalone || installedHere) {setInstalled('web'); return;}
      try {
        const apps = await device.getInstalledRelatedApps?.();
        if (!active || current !== request) return;
        setInstalled(apps?.some(app => app.platform === 'play' && app.id === androidPackage) ? 'android'
          : apps?.some(app => app.platform === 'webapp' && app.url === new URL('/manifest.webmanifest', location.origin).href) ? 'web' : null);
      } catch {
        if (active && current === request) setInstalled(null);
      }
    };
    const onInstalled = () => {installedHere = true; void detect();};
    const onVisible = () => {if (!document.hidden) void detect();};
    void detect();
    display.addEventListener('change', detect);
    window.addEventListener('appinstalled', onInstalled);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false;
      display.removeEventListener('change', detect);
      window.removeEventListener('appinstalled', onInstalled);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return <InstallationContext.Provider value={installed}>{children}</InstallationContext.Provider>;
}

export function useAppInstallation() {
  return useContext(InstallationContext);
}

export function WhenAppNotInstalled({children}: {children: ReactNode}) {
  return useAppInstallation() ? null : children;
}

export function AndroidDownloadActions({children, english}: {children: ReactNode; english: boolean}) {
  const installed = useAppInstallation();
  const [androidBrowser, setAndroidBrowser] = useState(false);
  useEffect(() => setAndroidBrowser(/Android/i.test(navigator.userAgent)), []);
  const openLabel = english ? 'Open AutoCare' : 'Deschide AutoCare';
  const open = installed === 'android' || (!installed && androidBrowser)
    ? <a className="button" href={androidAppIntent(english ? '/cont?lang=en' : '/cont')}>{openLabel}</a>
    : <Link className="button" href={english ? '/cont?lang=en' : '/cont'}>{openLabel}</Link>;
  return installed ? <>
    <p role="status">{english ? 'AutoCare is already installed.' : 'AutoCare este deja instalată.'}</p>
    {open}
  </> : <>{children}{androidBrowser && <p>{open}</p>}</>;
}
