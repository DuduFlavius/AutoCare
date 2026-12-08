import { smartAlertsEnabled } from '@/lib/premium-release-flags';
import { queueAutomatedMail } from './mail-automation';
import {activePlaySubscriptions} from './play-billing';
import { financeBudgetKey, financeCategoryBudgetKey, summarize, type FinanceGroup } from './finance-overview';
import { isPlannedService } from './planned-service';
export { summarize } from './finance-overview';
import { primaryVehicleKey } from './garage-overview';
import { autoAssistantConfigured } from './auto-assistant-config';
import {alertStillRelevant} from './smart-alert-state';
import {accountPreferences,reminderPreference} from './account-preferences';
import {groupedNotifications} from './notification-groups';
import {paidExtensions} from './paid-coverage';
import {parseServiceDetails} from './service-details';
import { and, eq, desc, sql } from 'drizzle-orm';
import { db } from './db';
import * as s from './schema';
import { isPremium, documentStatus, localDate } from './config';
import { effectiveRole } from './permissions';
import { pricing, savings } from './pricing';
import { vehicleCreateInput, vehicleInput, recordInput, profileInput } from './validation';
export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export async function profile(uid: string) {
  let row = (await db().select().from(s.profiles).where(eq(s.profiles.userId, uid)))[0];
  if (!row) {
    await db().insert(s.profiles).values({ userId: uid }).onConflictDoNothing();
    row = (await db().select().from(s.profiles).where(eq(s.profiles.userId, uid)))[0];
  }
  return { ...row, role: effectiveRole(uid, row.role) };
}
export async function activeGrants(uid: string, now = new Date()) {
  return db()
    .select()
    .from(s.premiumGrants)
    .where(
      and(
        eq(s.premiumGrants.userId, uid),
        sql`${s.premiumGrants.revokedAt} IS NULL AND (${s.premiumGrants.expiresAt} IS NULL OR ${s.premiumGrants.expiresAt}>${now.toISOString()}::timestamptz)`,
      ),
    );
}
export async function premium(uid: string, now = new Date()) {
  const [sub, grants, extensions, play] = await Promise.all([
    db().select().from(s.subscriptions).where(eq(s.subscriptions.userId, uid)),
    activeGrants(uid, now),
    paidExtensions(uid,now),
    activePlaySubscriptions(uid,now),
  ]);
  return (!!sub[0]?.subscriptionId && isPremium(sub[0], now)) || grants.length > 0 || extensions.length>0 || play.length>0;
}
export async function assertActiveAccount(uid: string) {
  const r = (
    await db().select().from(s.accountRestrictions).where(eq(s.accountRestrictions.userId, uid))
  )[0];
  if (r?.suspendedAt)
    throw new AppError(403, 'Contul este suspendat. Contactează echipa AutoCare.');
}
export async function limits() {
  const r = (await db().select().from(s.settings).where(eq(s.settings.key, 'limits')))[0];
  return (r?.value || { premiumCars: 5, maxFiles: 30 }) as {
    premiumCars: number;
    maxFiles: number;
  };
}
export async function ownedVehicle(uid: string, id: string) {
  const v = (
    await db()
      .select()
      .from(s.vehicles)
      .where(and(eq(s.vehicles.id, id), eq(s.vehicles.userId, uid)))
  )[0];
  if (!v) throw new AppError(404, 'Mașina nu există.');
  return v;
}
export async function ownedRecord(uid: string, id: string) {
  const r = (
    await db()
      .select()
      .from(s.records)
      .where(and(eq(s.records.id, id), eq(s.records.userId, uid)))
  )[0];
  if (!r) throw new AppError(404, 'Înregistrarea nu există.');
  return r;
}
const normalizeVehicleIdentifier = (value: string | null | undefined) => value?.replace(/\s/g, '').toUpperCase() || '';
function assertUniqueVehicle(cars: { plate: string; vin: string | null }[], data: { plate: string; vin?: string | null }) {
  const plate = normalizeVehicleIdentifier(data.plate);
  const vin = normalizeVehicleIdentifier(data.vin);
  if (cars.some(car => normalizeVehicleIdentifier(car.plate) === plate)) throw new AppError(409, 'Există deja o mașină cu acest număr de înmatriculare.');
  if (vin && cars.some(car => normalizeVehicleIdentifier(car.vin) === vin)) throw new AppError(409, 'Acest vehicul există deja în garajul tău. Verifică seria VIN sau accesează vehiculul existent.');
}

export async function createVehicle(uid: string, input: unknown) {
  const {documents,...data} = vehicleCreateInput.parse(input);
  return db().transaction(async (tx) => {
    await tx.select().from(s.user).where(eq(s.user.id, uid)).for('update');
    const sub = (await tx.select().from(s.subscriptions).where(eq(s.subscriptions.userId, uid)))[0];
    const cars = await tx
      .select({plate:s.vehicles.plate,vin:s.vehicles.vin,archived:s.vehicles.archived})
      .from(s.vehicles)
      .where(eq(s.vehicles.userId,uid));
    assertUniqueVehicle(cars, data);
    const grants = await tx
      .select()
      .from(s.premiumGrants)
      .where(
        and(
          eq(s.premiumGrants.userId, uid),
          sql`${s.premiumGrants.revokedAt} IS NULL AND (${s.premiumGrants.expiresAt} IS NULL OR ${s.premiumGrants.expiresAt}>now())`,
        ),
      );
    const play=await tx.select().from(s.playSubscriptions).where(and(eq(s.playSubscriptions.userId,uid),eq(s.playSubscriptions.active,true),sql`${s.playSubscriptions.expiresAt}>now()`));
    const hasPremium = (sub?.subscriptionId && isPremium(sub)) || grants.length > 0 || play.length>0;
    if (!hasPremium && cars.some(car=>!car.archived))
      throw new AppError(403, 'Planul gratuit permite o singură mașină activă. Activează Premium pentru mașini nelimitate.');
    const [vehicle] = await tx.insert(s.vehicles)
      .values({...data,id:crypto.randomUUID(),userId:uid}).returning();
    if(documents.length){
      await tx.insert(s.records).values(documents.map(({category,expiresAt})=>({
        id:crypto.randomUUID(),userId:uid,vehicleId:vehicle.id,kind:'document',
        category,title:category,expiresAt,amountKnown:false,
      })));
    }
    if (!cars.length) await queueAutomatedMail(uid,'vehicle_added','vehicle-added:'+uid,{vehicleId:vehicle.id},tx);
    return vehicle;
  });
}
export async function editVehicle(uid: string, id: string, input: unknown) {
  const data = vehicleInput.parse(input);
  return db().transaction(async tx => {
    await tx.select({ id: s.user.id }).from(s.user).where(eq(s.user.id, uid)).for('update');
    const cars = await tx.select({ id: s.vehicles.id, plate: s.vehicles.plate, vin: s.vehicles.vin }).from(s.vehicles).where(eq(s.vehicles.userId, uid));
    const current = cars.find(car => car.id === id);
    if (!current) throw new AppError(404, 'Mașina nu există.');
    const others = cars.filter(car => car.id !== id);
    if (normalizeVehicleIdentifier(current.plate) !== normalizeVehicleIdentifier(data.plate) ||
      normalizeVehicleIdentifier(current.vin) !== normalizeVehicleIdentifier(data.vin === undefined ? current.vin : data.vin)) {
      assertUniqueVehicle(others, { ...data, vin: data.vin === undefined ? current.vin : data.vin });
    }
    const [vehicle] = await tx.update(s.vehicles).set(data)
      .where(and(eq(s.vehicles.id, id), eq(s.vehicles.userId, uid))).returning();
    return vehicle;
  });
}

export async function saveFinanceBudget(uid: string, vehicleId: string, amountBani: number | null, category?: FinanceGroup) {
  return db().transaction(async tx => {
    await tx.select({ id: s.user.id }).from(s.user).where(eq(s.user.id, uid)).for('update');
    const [vehicle] = await tx.select({ archived: s.vehicles.archived }).from(s.vehicles)
      .where(and(eq(s.vehicles.id, vehicleId), eq(s.vehicles.userId, uid))).for('update');
    if (!vehicle || vehicle.archived) throw new AppError(404, 'Mașina nu este activă.');
    const key = category ? financeCategoryBudgetKey(uid,category) : financeBudgetKey(uid);
    const [previous] = await tx.select({ value: s.settings.value }).from(s.settings).where(eq(s.settings.key, key));
    const budgets = { ...(previous?.value as Record<string, number> | undefined) };
    if (amountBani === null) delete budgets[vehicleId];
    else budgets[vehicleId] = amountBani;
    await tx.insert(s.settings).values({ key, value: budgets }).onConflictDoUpdate({ target: s.settings.key, set: { value: budgets } });
    return { budgets };
  });
}
export async function setPrimaryVehicle(uid: string, id: string) {
  return db().transaction(async tx => {
    const [vehicle] = await tx.select({ archived: s.vehicles.archived }).from(s.vehicles)
      .where(and(eq(s.vehicles.id, id), eq(s.vehicles.userId, uid))).for('update');
    if (!vehicle) throw new AppError(404, 'Mașina nu există.');
    if (vehicle.archived) throw new AppError(400, 'Alege o mașină activă.');
    const value = { vehicleId: id };
    await tx.insert(s.settings).values({ key: primaryVehicleKey(uid), value })
      .onConflictDoUpdate({ target: s.settings.key, set: { value } });
    return value;
  });
}
export async function archiveVehicle(uid: string, id: string) {
  await ownedVehicle(uid, id);
  await db()
    .update(s.vehicles)
    .set({ archived: true })
    .where(and(eq(s.vehicles.id, id), eq(s.vehicles.userId, uid)));
}
export async function saveRecord(uid: string, input: unknown, id?: string, completionOf?: string) {
  const parsed = recordInput.parse(input);
  const data = { ...parsed, amountBani: parsed.amountKnown ? parsed.amountBani : 0 };
  const car = await ownedVehicle(uid, data.vehicleId);
  const technical=parseServiceDetails(data.parts||'');
  if (data.kind === 'service' && technical.planned === '1' && !data.date)
    throw new AppError(400, 'Alege data lucrării planificate.');
  if(technical.budgetEstimat!==undefined && (!Number.isFinite(Number(technical.budgetEstimat)) || Number(technical.budgetEstimat)<0 || Number(technical.budgetEstimat)>1000000)) throw new AppError(400,'Buget estimat invalid.');
  const advanced=['intervalLuni','intervalIntretinere','intervalDistributie','alertDays','alertKm','budgetEstimat'].some(key=>!!technical[key]);
  if(advanced&&!(await premium(uid))) {
    const old=id?await ownedRecord(uid,id):null;
    const previous=parseServiceDetails(old?.parts||'');
    if(!old||['intervalLuni','intervalIntretinere','intervalDistributie','alertDays','alertKm','budgetEstimat'].some(key=>technical[key]!==previous[key]))throw new AppError(403,'Intervalele și alertele avansate necesită Premium.');
  }

  if (car.archived) throw new AppError(400, 'Mașina este arhivată.');
  if (data.nextKm != null && !(await premium(uid)))
    throw new AppError(403, 'Mementourile după kilometraj necesită Premium.');
  if (id) await ownedRecord(uid, id);
  if(completionOf && !(await premium(uid))) throw new AppError(403,'Premium necesar.');
  const completionToday = completionOf ? localDate(new Date(), (await profile(uid)).timezone) : null;
  if(completionOf && (!data.date || data.date>completionToday!)) throw new AppError(400,'Data lucrării efectuate nu poate fi în viitor.');
  return db().transaction(async (tx) => {
    let completedId: string | undefined;
    if (completionOf) {
      const previous=(await tx.select().from(s.records).where(and(eq(s.records.id,completionOf),eq(s.records.userId,uid))).for('update'))[0];
      if(!previous || previous.cancelled || previous.kind!=='service' || data.kind!=='service' || previous.vehicleId!==data.vehicleId || previous.category!==data.category) throw new AppError(400,'Intervenția nu poate fi finalizată.');
      if(parseServiceDetails(previous.parts||'').completedBy) throw new AppError(409,'Această lucrare a fost deja înregistrată ca efectuată.');
      if(!data.date || (previous.date && previous.date<=completionToday! && data.date<previous.date) || (previous.odometer!=null && (data.odometer==null || data.odometer<previous.odometer))) throw new AppError(400,'Verifică data și kilometrajul noului schimb.');
      if(data.date===completionToday && data.odometer!=null){
        const current=(await tx.select().from(s.vehicles).where(and(eq(s.vehicles.id,data.vehicleId),eq(s.vehicles.userId,uid))).for('update'))[0];
        if(data.odometer>current.odometer){await tx.update(s.vehicles).set({odometer:data.odometer}).where(eq(s.vehicles.id,current.id));await tx.insert(s.mileageReadings).values({id:crypto.randomUUID(),userId:uid,vehicleId:current.id,odometer:data.odometer,source:'manual'});}
      }
      completedId=crypto.randomUUID();
      await tx.insert(s.recordHistory).values({id:crypto.randomUUID(),userId:uid,recordId:previous.id,snapshot:previous});
      const parts=(previous.parts||'').split('\n').filter(line=>!line.startsWith('AutoCare · budgetEstimat:')).join('\n')+'\nAutoCare · completedBy: '+completedId;
      await tx.update(s.records).set({nextKm:null,expiresAt:null,parts,revision:previous.revision+1}).where(eq(s.records.id,previous.id));
      await tx.update(s.notifications).set({status:'cancelled'}).where(and(eq(s.notifications.recordId,previous.id),sql`${s.notifications.status} IN ('pending','retry')`));
    }
    if (id) {
      const previous = (
        await tx
          .select()
          .from(s.records)
          .where(and(eq(s.records.id, id), eq(s.records.userId, uid)))
          .for('update')
      )[0];
      if (!previous) throw new AppError(404, 'Înregistrare inexistentă.');
      await tx
        .insert(s.recordHistory)
        .values({ id: crypto.randomUUID(), userId: uid, recordId: id, snapshot: previous });
      await tx
        .update(s.notifications)
        .set({ status: 'cancelled' })
        .where(
          and(
            eq(s.notifications.recordId, id),
            sql`${s.notifications.status} IN ('pending','retry')`,
          ),
        );
      return (
        await tx
          .update(s.records)
          .set({ ...data, revision: previous.revision + 1 })
          .where(and(eq(s.records.id, id), eq(s.records.userId, uid)))
          .returning()
      )[0];
    }
    return (
      await tx
        .insert(s.records)
        .values({ ...data, id: completedId || crypto.randomUUID(), userId: uid })
        .returning()
    )[0];
  });
}
export async function deleteRecord(uid: string, id: string, revision: number) {
  if (!Number.isInteger(revision) || revision < 1) throw new AppError(400, 'Revizie invalidă.');
  return db().transaction(async tx => {
    const row = (await tx.select().from(s.records).where(and(eq(s.records.id,id),eq(s.records.userId,uid))).for('update'))[0];
    if (!row) throw new AppError(404, 'Înregistrarea nu există.');
    if (row.revision !== revision) throw new AppError(409, 'Înregistrarea a fost modificată. Reîncarcă pagina.');
    await tx.delete(s.records).where(and(eq(s.records.id,id),eq(s.records.userId,uid)));
    return {ok:true};
  });
}
export async function archiveRecord(uid: string, id: string) {
  await ownedRecord(uid, id);
  await db().transaction(async (tx) => {
    await tx
      .update(s.records)
      .set({ cancelled: true, revision: sql`${s.records.revision}+1` })
      .where(and(eq(s.records.id, id), eq(s.records.userId, uid)));
    await tx
      .update(s.notifications)
      .set({ status: 'cancelled' })
      .where(
        and(
          eq(s.notifications.recordId, id),
          sql`${s.notifications.status} IN ('pending','retry')`,
        ),
      );
  });
}
export async function restoreRecord(uid: string, id: string) {
  await db().transaction(async tx => {
    const previous = (await tx.select().from(s.records).where(and(eq(s.records.id,id),eq(s.records.userId,uid))).for('update'))[0];
    if (!previous) throw new AppError(404, 'Înregistrare inexistentă.');
    if (!previous.cancelled) return;
    const car = (await tx.select().from(s.vehicles).where(and(eq(s.vehicles.id,previous.vehicleId),eq(s.vehicles.userId,uid))))[0];
    if (!car) throw new AppError(404, 'Mașină inexistentă.');
    if (car.archived) throw new AppError(400, 'Mașina este arhivată.');
    await tx.insert(s.recordHistory).values({id:crypto.randomUUID(),userId:uid,recordId:id,snapshot:previous});
    await tx.update(s.records).set({cancelled:false,revision:previous.revision+1}).where(and(eq(s.records.id,id),eq(s.records.userId,uid)));
  });
}
export async function saveProfile(uid: string, input: unknown) {
  const data = profileInput.parse(input);
  if (
    !(await premium(uid)) &&
    (data.afterExpiry || data.hour !== 9 || data.offsets.some((n) => ![30, 15, 7, 3, 1, 0].includes(n)))
  )
    throw new AppError(403, 'Aceste preferințe necesită Premium.');
  await profile(uid);
  await db().update(s.profiles).set(data).where(eq(s.profiles.userId, uid));
}
export async function dashboard(uid: string) {
  const p = await profile(uid);
  const now = new Date();
  const date = localDate(now, p.timezone);
  const tripMonth = sql<string>`to_char(${s.gpsTrips.startedAt} AT TIME ZONE ${p.timezone}, 'YYYY-MM')`;
  const [cars, rows, sub, alerts, attachments, photos, recentTrips, annualTrips, primaryPreference, budgetPreference] = await Promise.all([
    db()
      .select()
      .from(s.vehicles)
      .where(eq(s.vehicles.userId, uid))
      .orderBy(desc(s.vehicles.createdAt)),
    db()
      .select()
      .from(s.records)
      .where(eq(s.records.userId, uid))
      .orderBy(desc(s.records.createdAt)),
    db().select().from(s.subscriptions).where(eq(s.subscriptions.userId, uid)),
    db()
      .select()
      .from(s.notifications)
      .where(eq(s.notifications.userId, uid))
      .orderBy(desc(s.notifications.createdAt))
      .limit(100),
    db()
      .select({
        id: s.files.id,
        recordId: s.files.recordId,
        mime: s.files.mime,
        name: s.files.name,
        size: s.files.size,
      })
      .from(s.files)
      .where(eq(s.files.userId, uid)),
    db()
      .select({ vehicleId: s.vehiclePhotos.vehicleId })
      .from(s.vehiclePhotos)
      .where(eq(s.vehiclePhotos.userId, uid)),
    db().select({id:s.gpsTrips.id,vehicleId:s.gpsTrips.vehicleId,startedAt:s.gpsTrips.startedAt,durationSeconds:s.gpsTrips.durationSeconds,distanceMeters:s.gpsTrips.distanceMeters,source:s.gpsTrips.source}).from(s.gpsTrips).where(eq(s.gpsTrips.userId,uid)).orderBy(desc(s.gpsTrips.startedAt)).limit(12),
    db().select({
      vehicleId: s.gpsTrips.vehicleId,
      month: tripMonth,
      meters: sql<number>`sum(${s.gpsTrips.distanceMeters})`.mapWith(Number),
      count: sql<number>`count(*)`.mapWith(Number),
    }).from(s.gpsTrips).where(and(
      eq(s.gpsTrips.userId, uid),
      sql`${s.gpsTrips.startedAt} >= (${date.slice(0, 4) + '-01-01'}::date::timestamp AT TIME ZONE ${p.timezone})`,
      sql`${s.gpsTrips.startedAt} <= ${now.toISOString()}::timestamptz`,
    )).groupBy(s.gpsTrips.vehicleId, sql`2`),
    db().select({ value: s.settings.value }).from(s.settings).where(eq(s.settings.key, primaryVehicleKey(uid))),
    db().select({ value: s.settings.value }).from(s.settings).where(eq(s.settings.key, financeBudgetKey(uid))),
  ]);
  const preferredId = (primaryPreference[0]?.value as { vehicleId?: string } | undefined)?.vehicleId;
  const grants = await activeGrants(uid);
  const price = await pricing();
  const extensions=await paidExtensions(uid);
  const play=await activePlaySubscriptions(uid,now);
  const paid = (!!sub[0]?.subscriptionId && isPremium(sub[0])) || grants.length > 0 || extensions.length>0 || play.length>0;
  const summary = summarize(
    rows.filter((r) => !r.cancelled && !isPlannedService(r, date)).map(r => ({ ...r, amountBani: r.amountKnown ? r.amountBani : 0 })),
    Number(date.slice(0, 4)),
    date.slice(0, 7),
  );
  const currentAlerts=alerts.filter(n=>n.status!=='cancelled');
  let visibleAlerts=currentAlerts;
  if(smartAlertsEnabled() && currentAlerts.length) {
    const preferences=await accountPreferences(uid);
    const byId=new Map(rows.map(row=>[row.id,row]));
    const vehiclesById=new Map(cars.map(car=>[car.id,car]));
    visibleAlerts=currentAlerts.filter(alert=>{
      const record=byId.get(alert.recordId);
      const car=record && vehiclesById.get(record.vehicleId);
      return record && car && preferences.alerts[reminderPreference(record.category||record.title,record.kind)]
        && alertStillRelevant(alert,record,car,p,paid,now);
    });
  }
  return {
    profile: p,
    vehicles: cars,
    financeBudgets: (budgetPreference[0]?.value ?? {}) as Record<string, number>,
    primaryVehicleId: cars.find(car => !car.archived && car.id === preferredId)?.id ?? null,
    recentTrips,
    monthlyTrips: annualTrips.filter(trip => trip.month === date.slice(0, 7)).map(({ vehicleId, meters, count }) => ({ vehicleId, meters, count })),
    annualTrips,
    autoAssistantAvailable: paid && autoAssistantConfigured(),
    records: rows.map((r) => ({
      ...r,
      status: r.cancelled
        ? { label: 'Arhivat', state: 'archived', days: null }
        : documentStatus(r.expiresAt, now, p.timezone),
    })),
    premium: paid,
    planLimits:{activeVehicles:paid?null:1,attachments:(await limits()).maxFiles},
    premiumAccess: {
      paid: (!!sub[0]?.subscriptionId && isPremium(sub[0])) || extensions.length>0 || play.length>0,
      paidUntil: new Date(Math.max(isPremium(sub[0])?sub[0].periodEnd!.getTime():0,...extensions.map(e=>e.endsAt?.getTime()||0),...play.map(p=>p.expiresAt.getTime()))),
      manual: grants.map(({ id, grantedAt, expiresAt }) => ({ id, grantedAt, expiresAt })),
    },
    pricing: {
      monthlyBani: price.monthlyBani,
      annualBani: price.annualBani,
      currency: price.currency,
      ...savings(price.monthlyBani, price.annualBani),
    },
    subscription: sub[0] || null,
    notifications: groupedNotifications(visibleAlerts),
    attachments,
    photos,
    summary: paid ? summary : { ...summary, monthly: [], categories: {}, costPerKm: null, km: 0 },
    pushPublicKey: process.env.VAPID_PUBLIC_KEY || null,
    notificationSetup: {
      pushConfigured: !!(
        process.env.VAPID_PUBLIC_KEY &&
        process.env.VAPID_PRIVATE_KEY &&
        process.env.VAPID_SUBJECT
      ),
      emailConfigured: !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM) || (process.env.GOOGLE_MAIL_CLIENT_ID ? await import('./google-mail').then(mail=>mail.gmailReady()).catch(()=>false) : false),
    },
  };
}
export async function getFile(uid: string, id: string) {
  const f = (
    await db()
      .select()
      .from(s.files)
      .where(and(eq(s.files.id, id), eq(s.files.userId, uid)))
  )[0];
  if (!f) throw new AppError(404, 'Fișier inexistent.');
  return f;
}
export function detectMime(bytes: Buffer) {
  if (bytes.subarray(0, 5).toString() === '%PDF-') return 'application/pdf';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return 'image/png';
  throw new AppError(400, 'Doar PDF, JPEG sau PNG valide.');
}
export async function uploadFile(
  uid: string,
  recordId: string,
  file: { name: string; bytes: Buffer; uploadId?: string },
) {
  await ownedRecord(uid, recordId);
  if (file.bytes.length > 2 * 1024 * 1024) throw new AppError(413, 'Maximum 2 MB per fișier.');
  const mime = detectMime(file.bytes);
  const max = (await premium(uid)) ? (await limits()).maxFiles : 2;
  const data = file.bytes.toString('base64');
  const name = file.name.replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 150) || 'document';
  return db().transaction(async (tx) => {
    await tx.select().from(s.user).where(eq(s.user.id, uid)).for('update');
    if (file.uploadId) {
      const [existing] = await tx.select().from(s.files).where(eq(s.files.id, file.uploadId));
      if (existing) {
        if (existing.userId !== uid || existing.recordId !== recordId || existing.name !== name || existing.data !== data) {
          throw new AppError(409, 'Încărcarea nu poate fi reluată cu acest identificator.');
        }
        const { data: _data, ...metadata } = existing;
        return metadata;
      }
    }
    const count = (
      await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(s.files)
        .where(eq(s.files.userId, uid))
    )[0].n;
    if (count >= max) throw new AppError(403, `Limita este ${max} atașamente.`);
    const { data: _data, ...metadata } = (
      await tx
        .insert(s.files)
        .values({
          id: file.uploadId ?? crypto.randomUUID(),
          userId: uid,
          recordId,
          name,
          mime,
          data,
          size: file.bytes.length,
        })
        .returning()
    )[0];
    return metadata;
  });
}
export function csv(rows: Array<Record<string, unknown>>, columns?: string[]) {
  const keys = columns ?? Object.keys(rows[0] ?? {});
  if (!keys.length) return '\ufeff';
  const quote = (v: unknown) => {
    let t = String(v ?? '');
    if (/^[\s]*[=+@-]/.test(t)) t = "'" + t;
    return '"' + t.replaceAll('"', '""') + '"';
  };
  return (
    '\ufeff' +
    [keys.map(quote).join(','), ...rows.map((r) => keys.map((k) => quote(r[k])).join(','))].join(
      '\r\n',
    )
  );
}

export async function uploadVehiclePhoto(uid: string, id: string, bytes: Buffer) {
  await ownedVehicle(uid, id);
  if (bytes.length > 2097152) throw new AppError(413, 'Maximum 2 MB.');
  const mime = detectMime(bytes);
  if (!mime.startsWith('image/'))
    throw new AppError(400, 'Fotografia trebuie să fie JPEG sau PNG.');
  await db()
    .insert(s.vehiclePhotos)
    .values({
      vehicleId: id,
      userId: uid,
      mime,
      data: bytes.toString('base64'),
      size: bytes.length,
    })
    .onConflictDoUpdate({
      target: s.vehiclePhotos.vehicleId,
      set: { mime, data: bytes.toString('base64'), size: bytes.length },
    });
}
