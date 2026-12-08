import {and, eq, inArray, sql} from 'drizzle-orm';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {db} from './db';
import {settings, vehicles} from './schema';
import {AppError, ownedVehicle} from './service';
import {localDate} from './config';
import {officialRecallReference, signatureEntry, type SignatureEntry, type StoredSignatureEntry} from './signature28';

const ledger = 'signature28:entry:';
const ledgerPrefix = (uid: string) => ledger + uid + ':';
const rowKey = (uid: string, id: string) => ledgerPrefix(uid) + id;
const recorded = z.object({id:z.uuid(),vehicleId:z.uuid(),recordedAt:z.iso.datetime()});

export async function readSignatureLedger(uid: string, vehicleId?: string,
  storage: Pick<ReturnType<typeof db>,'select'> = db()): Promise<StoredSignatureEntry[]> {
  const rows = await storage.select({value:settings.value}).from(settings).where(and(
    sql`starts_with(${settings.key}, ${ledgerPrefix(uid)})`,
    vehicleId ? sql`${settings.value}->>'vehicleId' = ${vehicleId}` : undefined,
  ));
  return rows.flatMap(({value}) => {
    const meta = recorded.safeParse(value);
    if (!meta.success) return [];
    const {id, vehicleId, recordedAt, ...entry} = value as StoredSignatureEntry;
    const parsed = signatureEntry.safeParse(entry);
    return parsed.success ? [{...parsed.data,id,vehicleId,recordedAt}] : [];
  }).sort((a,b) => b.date.localeCompare(a.date) || b.recordedAt.localeCompare(a.recordedAt));
}

export async function vehicleLedger(uid: string, vehicleId: string): Promise<StoredSignatureEntry[]> {
  await ownedVehicle(uid, vehicleId);
  return readSignatureLedger(uid,vehicleId);
}

export async function addVehicleEntry(uid: string, vehicleId: string, entry: SignatureEntry, id: string = randomUUID()) {
  if (entry.date > localDate(new Date(), 'Europe/Bucharest')) throw new AppError(422,'FUTURE_DATE');
  if (entry.kind === 'recall' && !officialRecallReference(entry.url)) throw new AppError(422,'OFFICIAL_SOURCE_REQUIRED');
  await db().transaction(async tx => {
    const [vehicle] = await tx.select({id:vehicles.id}).from(vehicles)
      .where(and(eq(vehicles.id, vehicleId), eq(vehicles.userId, uid), eq(vehicles.archived,false))).for('update');
    if (!vehicle) throw new AppError(404,'VEHICLE_UNAVAILABLE');
    const [existing] = await tx.select({value:settings.value}).from(settings).where(eq(settings.key,rowKey(uid,id)));
    if (existing) {
      const row = existing.value as StoredSignatureEntry;
      const parsed = {...row};
      const {id: _id, vehicleId: _vehicleId, recordedAt: _recordedAt, ...saved} = parsed;
      const previous = signatureEntry.safeParse(saved);
      if (row.vehicleId !== vehicleId || !previous.success || JSON.stringify(previous.data) !== JSON.stringify(entry))
        throw new AppError(409,'ENTRY_CONFLICT');
      return;
    }
    const [count] = await tx.select({total:sql<number>`count(*)`.mapWith(Number)}).from(settings).where(and(
      sql`starts_with(${settings.key}, ${ledgerPrefix(uid)})`,
      sql`${settings.value}->>'vehicleId' = ${vehicleId}`,
    ));
    if (count.total >= 500) throw new AppError(409,'ENTRY_LIMIT');
    // PostgreSQL resolves simultaneous submissions of the same ID atomically.
    const inserted = await tx.insert(settings).values({key:rowKey(uid,id),
      value:{...entry,id,vehicleId,recordedAt:new Date().toISOString()}}).onConflictDoNothing().returning({key:settings.key});
    if (!inserted.length) throw new AppError(409,'ENTRY_CONFLICT');
  });
  return {id};
}

export async function deleteVehicleEntry(uid:string, id:string, kinds?:readonly SignatureEntry['kind'][]) {
  const rows = await db().delete(settings).where(and(eq(settings.key,rowKey(uid,id)),
    kinds ? inArray(sql<string>`${settings.value}->>'kind'`,kinds) : undefined)).returning({key:settings.key});
  if (!rows.length) throw new AppError(404,'ENTRY_UNAVAILABLE');
}

export async function cleanupSignature28(uid:string) {
  await db().delete(settings).where(sql`starts_with(${settings.key}, ${ledgerPrefix(uid)})`);
}

const recallResult = z.object({results:z.array(z.object({
  NHTSACampaignNumber:z.string().regex(/^[A-Z0-9]{5,25}$/i),
  Component:z.string().max(240), Summary:z.string().max(6000),
})).max(400)});

export async function vehicleUsRecalls(uid:string, vehicleId:string, signal:AbortSignal) {
  const vehicle = await ownedVehicle(uid,vehicleId);
  const url = new URL('https://api.nhtsa.gov/recalls/recallsByVehicle');
  url.search = new URLSearchParams({make:vehicle.brand,model:vehicle.model,modelYear:String(vehicle.year)}).toString();
  try {
    const response = await fetch(url,{signal:AbortSignal.any([signal,AbortSignal.timeout(8000)]),redirect:'error',
      next:{revalidate:3600}});
    if (!response.ok) throw new Error('NHTSA unavailable');
    return recallResult.parse(await response.json()).results.map(row => ({
      id:row.NHTSACampaignNumber,component:row.Component,summary:row.Summary,
      url:'https://www.nhtsa.gov/recalls?nhtsaId=' + row.NHTSACampaignNumber,
    }));
  } catch {
    throw new AppError(503,'RECALL_SOURCE_UNAVAILABLE');
  }
}
