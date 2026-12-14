import {workspaceEntryId} from '@/lib/app-links';
import { workspaceRouteTab, workspaceVehicleTab } from '@/lib/workspace';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { auth } from '@/lib/auth';
import Dashboard from '@/components/dashboard';
import { PublicShell } from '@/components/public-shell';
export const dynamic = 'force-dynamic';
export const metadata = { title: 'Garajul meu', robots: { index: false, follow: false } };
export default async function Account({searchParams}:{searchParams:Promise<{tab?:string;category?:string;drive?:string;vehicle?:string;plan?:string;currency?:string;record?:string;thread?:string}>}) {
  const params=await searchParams;
  const tab=workspaceRouteTab(params.tab, params.category);
  const record=['Documente','Întreținere','Cheltuieli'].includes(tab)?workspaceEntryId(params.record):undefined;
  const thread=tab==='Centru de suport'?workspaceEntryId(params.thread):undefined;
  let sess;
  try {
    sess = await auth().api.getSession({ headers: await headers() });
  } catch {
    return (
      <PublicShell>
        <main className="content-page">
          <h1>Configurarea este necesară.</h1>
          <p>
            Conectează baza de date, autentificarea și serviciul de email conform instrucțiunilor
            proiectului. Conturile nu sunt simulate.
          </p>
        </main>
      </PublicShell>
    );
  }
  if (
    !sess?.user ||
    !sess.user.emailVerified
  )
    redirect(params.tab ? '/autentificare?' + new URLSearchParams({ next: '/cont?' + new URLSearchParams({ tab, ...(record?{record}:{}), ...(thread?{thread}:{}), ...(params.drive ? { drive: params.drive } : {}), ...(params.plan && ['monthly', 'quarterly', 'annual'].includes(params.plan) ? { plan: params.plan } : {}), ...(params.currency && ['RON','EUR'].includes(params.currency.toUpperCase()) ? {currency:params.currency.toUpperCase()} : {}), ...(params.vehicle && workspaceVehicleTab(tab) ? { vehicle: params.vehicle } : {}) }) }).toString() : '/autentificare');
  const localDriveVisualQa=process.env.AUTOCARE_LOCAL_SMARTDRIVE_QA==='1'&&!!process.env.LOCAL_DATABASE_PATH&&
    !process.env.VERCEL&&!process.env.DATABASE_URL;
  const hostedDriveQa=process.env.VERCEL_ENV==='preview'&&
    process.env.VERCEL_GIT_COMMIT_REF==='feature/signature-26-qa-followup'&&
    process.env.AUTOCARE_SMARTDRIVE_WEB_QA==='1';
  return <Dashboard key={sess.user.id} accountId={sess.user.id} smartDriveEnabled localDriveVisualQa={localDriveVisualQa||hostedDriveQa} name={sess.user.name} initialTab={tab} initialRecord={record} initialThread={thread} initialDrive={params.drive} initialVehicle={workspaceVehicleTab(tab) ? params.vehicle : undefined} />;
}
