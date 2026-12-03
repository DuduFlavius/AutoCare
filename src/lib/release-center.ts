import { and, desc, eq, gt, isNotNull, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from './db';
import { appReleaseDeliveries, appReleases, nativePushTokens, profiles } from './schema';
import { AppError } from './service';
import { nativePushConfigured, sendReleasePush } from './native-push';
import { canNotifyDevice, isAndroidUpdate, type AndroidUpdateRelease, type ReleaseDraft } from './update-center';

const official = 'https://www.autocareapp.ro';
const title = z.string().trim().min(2).max(85);
const changes = z.array(z.string().trim().min(2).max(320)).min(1).max(12);

export const releaseDeviceSchema = z.object({
  version:z.string().max(40),versionCode:z.number().int().positive(),
  channel:z.enum(['direct','play']), language:z.enum(['ro','en']),sdkInt:z.number().int().positive().optional(),
});

const draftSchema = z.object({
  platform:z.enum(['web','direct','play']),version:z.string().regex(/^\d+\.\d+\.\d+$/),
  versionCode:z.number().int().positive().max(2147483647).optional(),
  build:z.string().regex(/^[a-f0-9]{40}$/).optional(),
  title:z.object({ro:title,en:title}),changes:z.object({ro:changes,en:changes}),
  snoozeHours:z.number().int().min(1).max(168),critical:z.boolean(),
}).refine(value=>value.platform==='web'?!!value.build:!!value.versionCode,'Missing release identifier');

function releaseId(draft:ReleaseDraft) {
  return draft.platform + ':' + (draft.platform==='web'?draft.build:draft.versionCode);
}

export async function saveRelease(payload:unknown) {
  const details=draftSchema.parse(payload);
  const id=releaseId(details);
  const [row]=await db().insert(appReleases).values({id,details}).onConflictDoUpdate({
    target:appReleases.id,set:{details},setWhere:isNull(appReleases.approvedAt),
  }).returning();
  if (!row) throw new AppError(409,'Versiunea este deja publicată.');
  return row;
}

export async function releaseNotes(id:string) {
  const [row]=await db().select().from(appReleases).where(and(eq(appReleases.id,id),isNotNull(appReleases.approvedAt)));
  return row?.details;
}

function productionOrThrow() {
  if (process.env.VERCEL_ENV!=='production') throw new AppError(409,'Publicarea versiunilor este disponibilă în producție.');
}

async function publishedAndroid() {
  const control = await fetch(official+'/api/android-update',{cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  if (!control.ok) return null;
  const release = await control.json() as AndroidUpdateRelease & {available:boolean};
  if (!release.available || !isAndroidUpdate(release) || !/^[a-f0-9]{64}$/.test(release.sha256??'') || !release.bytes || release.bytes>64*1024*1024) return null;
  const asset = await fetch(official+release.url,{method:'HEAD',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
  return asset.ok && Number(asset.headers.get('content-length'))===release.bytes ? release : null;
}

export async function approveRelease(id:string) {
  productionOrThrow();
  const [row]=await db().select().from(appReleases).where(eq(appReleases.id,id));
  if (!row) throw new AppError(404,'Versiunea nu există.');
  if (row.approvedAt) return row;
  const info=row.details;
  if (info.platform==='play') throw new AppError(409,'Publicarea canalului Google Play necesită confirmarea din Play Console.');
  if (info.platform==='web') {
    const response=await fetch(official+'/api/app-version',{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});
    if (!response.ok || (await response.json()).version!==info.build) throw new AppError(409,'Buildul web nu este activ pe domeniul oficial.');
  } else {
    const release=await publishedAndroid();
    if (release?.versionCode!==info.versionCode || release?.version!==info.version)
      throw new AppError(409,'APK-ul verificat nu este publicat pe domeniul oficial.');
  }
  const [result]=await db().update(appReleases).set({approvedAt:new Date()}).where(and(eq(appReleases.id,id),eq(appReleases.details,info),isNull(appReleases.approvedAt))).returning();
  if (!result) throw new AppError(409,'Versiunea a fost editată. Verifică și publică din nou.');
  return result;
}

export async function releaseOverview() {
  const releases=await db().select().from(appReleases).orderBy(desc(appReleases.createdAt)).limit(50);
  const versions=await db().select({device:nativePushTokens.releaseDevice}).from(nativePushTokens)
    .innerJoin(profiles,and(eq(nativePushTokens.userId,profiles.userId),eq(profiles.pushEnabled,true)));
  const distribution=new Map<string,number>();
  for (const {device} of versions) {
    if (!device) continue;
    const label=device.channel+' · '+device.version;
    distribution.set(label,(distribution.get(label)??0)+1);
  }
  return {releases,distribution:[...distribution.entries()],configured:nativePushConfigured()};
}

export async function testRelease(uid:string, payload:unknown) {
  productionOrThrow();
  const draft=draftSchema.parse(payload);
  const tokens=await db().select({token:nativePushTokens.token,device:nativePushTokens.releaseDevice}).from(nativePushTokens)
    .innerJoin(profiles,and(eq(nativePushTokens.userId,profiles.userId),eq(profiles.pushEnabled,true)))
    .where(eq(nativePushTokens.userId,uid)).limit(10);
  if (!tokens.length) throw new AppError(409,'Activează notificările Android pe contul Fondatorului.');
  const id='release-test-'+crypto.randomUUID();
  await Promise.all(tokens.map(({token,device})=>sendReleasePush(token,id,draft,device?.language??'ro',true)));
  return {accepted:tokens.length};
}

export async function dispatchReleasePush(
  load:()=>Promise<AndroidUpdateRelease|null> = publishedAndroid,
  send=sendReleasePush,
) {
  if (process.env.VERCEL_ENV!=='production' || !nativePushConfigured()) return {accepted:0, failed:0};
  const release=await load();
  if (!release) return {accepted:0,failed:0};
  const details=await releaseNotes('direct:'+release.versionCode);
  if (!details || details.version!==release.version) return {accepted:0,failed:0};
  const id=releaseId(details);
  const devices=await db().select({token:nativePushTokens.token,device:nativePushTokens.releaseDevice,uid:nativePushTokens.userId}).from(nativePushTokens)
    .innerJoin(profiles,and(eq(nativePushTokens.userId,profiles.userId),eq(profiles.pushEnabled,true)))
    .leftJoin(appReleaseDeliveries,and(eq(appReleaseDeliveries.releaseId,id),eq(appReleaseDeliveries.token,nativePushTokens.token)))
    .where(and(gt(nativePushTokens.updatedAt,new Date(Date.now()-60*86400000)),
      isNull(appReleaseDeliveries.releaseId),
      sql`${nativePushTokens.releaseDevice}->>'channel' = 'direct'`,
      sql`(${nativePushTokens.releaseDevice}->>'versionCode')::integer < ${release.versionCode}`,
      sql`coalesce((${nativePushTokens.releaseDevice}->>'sdkInt')::integer, ${release.minSdk ?? 0}) >= ${release.minSdk ?? 0}`
    )).orderBy(nativePushTokens.token).limit(100);
  let accepted=0, failed=0;
  for (const {token,device,uid} of devices) {
    if (!canNotifyDevice(device,release.versionCode,release.minSdk)) continue;
    const [claimed]=await db().insert(appReleaseDeliveries).values({releaseId:id,token}).onConflictDoNothing().returning();
    if (!claimed) continue;
    // A login or push opt-out may have changed ownership during this run.
    const [current]=await db().select({device:nativePushTokens.releaseDevice}).from(nativePushTokens)
      .innerJoin(profiles,and(eq(nativePushTokens.userId,profiles.userId),eq(profiles.pushEnabled,true)))
      .where(and(eq(nativePushTokens.token,token),eq(nativePushTokens.userId,uid)));
    if (!canNotifyDevice(current?.device,release.versionCode,release.minSdk)) {
      await db().update(appReleaseDeliveries).set({state:'skipped'}).where(and(eq(appReleaseDeliveries.releaseId,id),eq(appReleaseDeliveries.token,token)));
      continue;
    }
    let state='accepted';
    try {await send(token,'autocare-release-'+release.versionCode,details,current?.device?.language??'ro');accepted++;}
    catch {state='failed';failed++;}
    // Do not automatically replay ambiguous provider outcomes.
    await db().update(appReleaseDeliveries).set({state}).where(and(eq(appReleaseDeliveries.releaseId,id),eq(appReleaseDeliveries.token,token)));
  }
  return {accepted,failed};
}
