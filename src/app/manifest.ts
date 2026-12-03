import {androidLinkHost, androidPackage} from '@/lib/app-links';
import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: process.env.NEXT_PUBLIC_APP_NAME || 'AutoCare Premium',
    short_name: process.env.NEXT_PUBLIC_APP_NAME || 'AutoCare',
    description: 'Garajul tău digital',
    id: '/cont',
    scope: '/',
    start_url: '/cont',
    orientation: 'any',
    categories: ['utilities', 'productivity'],
    display_override: ['standalone'],
    display: 'standalone',
    related_applications: [
      {platform: 'play', id: androidPackage, url: `https://play.google.com/store/apps/details?id=${androidPackage}`},
      {platform: 'webapp', url: `https://${androidLinkHost}/manifest.webmanifest`},
    ],
    background_color: '#F6F9FB',
    theme_color: '#F6F9FB',
    lang: 'ro-RO',
    shortcuts: [
      { name: 'Garaj', url: '/cont?tab=Garaj' },
      { name: 'SmartDrive GPS', url: '/cont?tab=Plan%20%C3%AEntre%C8%9Binere&drive=points' },
      { name: 'Notificări', url: '/cont?tab=Notific%C4%83ri' },
    ],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  };
}
