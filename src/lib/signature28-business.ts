import {and, eq, inArray, or, sql} from 'drizzle-orm';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {db} from './db';
import {accountRestrictions, records, settings, user, vehicles} from './schema';
import {AppError} from './service';
import {isFinancialEntry} from './finance-overview';
import {localDate} from './config';

const prefix = 'signature28:fleet:';
const ids = z.array(z.uuid()).min(1).max(25).refine(values => new Set(values).size === values.length);
const driverInput = z.object({email:z.email().max(254).trim().toLowerCase(), vehicleIds:ids}).strict();
export const fleetInput = z.object({
  name:z.string().trim().min(2).max(100), vehicleIds:ids, drivers:z.array(driverInput).max(15),
}).strict().refine(value => new Set(value.drivers.map(row => row.email)).size === value.drivers.length &&
  value.drivers.every(row => row.vehicleIds.every(id => value.vehicleIds.includes(id))));
const fleetStored = z.object({
  name:z.string(), vehicleIds:ids, owner:z.string(), revision:z.number().int().positive(),
  drivers:z.array(driverInput.extend({id:z.string()})),
});
export type FleetInput = z.infer<typeof fleetInput>;
const thisFleet = (id:string) => eq(settings.key,prefix + id);
const ownerField = sql<string>`${settings.value}->>'owner'`;
const activeOwner = sql`EXISTS (SELECT 1 FROM ${user} WHERE ${user.id} = ${ownerField})
  AND NOT EXISTS (SELECT 1 FROM ${accountRestrictions}
    WHERE ${accountRestrictions.userId} = ${ownerField} AND ${accountRestrictions.suspendedAt} IS NOT NULL)`;

function fleetScope(uid:string) {
  return and(sql`starts_with(${settings.key}, ${prefix})`, activeOwner, or(eq(ownerField,uid), and(
    sql`${settings.value}->'drivers' @> ${JSON.stringify([{id:uid}])}::jsonb`,
    sql`EXISTS (SELECT 1 FROM ${user} WHERE ${user.id} = ${uid} AND ${user.emailVerified})`,
    sql`NOT EXISTS (SELECT 1 FROM ${accountRestrictions}
      WHERE ${accountRestrictions.userId} = ${uid} AND ${accountRestrictions.suspendedAt} IS NOT NULL)`,
  )));
}

export async function fleetAccess(uid:string,id:string) {
  const [row] = await db().select({value:settings.value}).from(settings).where(and(thisFleet(id),fleetScope(uid)));
  const parsed = fleetStored.safeParse(row?.value);
  if (!parsed.success) throw new AppError(404,'FLEET_UNAVAILABLE');
  const fleet = parsed.data;
  if (fleet.owner === uid) return {fleet, role:'owner' as const, visibleIds:fleet.vehicleIds};
  const driver = fleet.drivers.find(member => member.id === uid);
  if (!driver) throw new AppError(404,'FLEET_UNAVAILABLE');
  return {fleet, role:'driver' as const, visibleIds:driver.vehicleIds};
}

export async function listFleets(uid:string) {
  const rows = await db().select({id:settings.key, value:settings.value}).from(settings).where(fleetScope(uid));
  return rows.flatMap(row => {
    const item = fleetStored.safeParse(row.value);
    return item.success ? [{id:row.id.slice(prefix.length),name:item.data.name,
      role:item.data.owner === uid ? 'owner' as const : 'driver' as const}] : [];
  });
}

export async function saveFleet(uid:string, input:FleetInput, target?:{id:string; revision:number}) {
  if (target && (await fleetAccess(uid,target.id)).role !== 'owner')
    throw new AppError(403,'FLEET_OWNER_REQUIRED');
  const carRows = await db().select({id:vehicles.id}).from(vehicles).where(and(
    eq(vehicles.userId,uid),eq(vehicles.archived,false),inArray(vehicles.id,input.vehicleIds)));
  if (carRows.length !== input.vehicleIds.length) throw new AppError(404,'VEHICLE_UNAVAILABLE');
  const resolved = await Promise.all(input.drivers.map(async driver => {
    const [account] = await db().select({id:user.id}).from(user).where(and(
      eq(sql`lower(btrim(${user.email}))`,driver.email),eq(user.emailVerified,true)));
    if (!account || account.id === uid) throw new AppError(422,'DRIVER_UNAVAILABLE');
    return {...driver,id:account.id};
  }));
  const id = target?.id ?? randomUUID();
  const value = {...input,owner:uid,drivers:resolved,revision:(target?.revision ?? 0)+1};
  if (target) {
    const updated = await db().update(settings).set({value}).where(and(thisFleet(id),eq(ownerField,uid),
      sql`${settings.value}->>'revision' = ${String(target.revision)}`)).returning({key:settings.key});
    if (!updated.length) throw new AppError(409,'FLEET_CHANGED');
  } else {
    await db().transaction(async tx => {
      await tx.select({id:user.id}).from(user).where(eq(user.id,uid)).for('update');
      const [count] = await tx.select({total:sql<number>`count(*)`.mapWith(Number)}).from(settings).where(and(
        sql`starts_with(${settings.key}, ${prefix})`,eq(ownerField,uid)));
      if (count.total >= 10) throw new AppError(409,'FLEET_LIMIT');
      await tx.insert(settings).values({key:prefix+id,value});
    });
  }
  return {id,revision:value.revision};
}

export async function fleetReport(uid:string,id:string) {
  const {fleet,role,visibleIds} = await fleetAccess(uid,id);
  const cars = await db().select({id:vehicles.id,brand:vehicles.brand,model:vehicles.model,plate:vehicles.plate})
    .from(vehicles).where(and(eq(vehicles.userId,fleet.owner),eq(vehicles.archived,false),inArray(vehicles.id,visibleIds)));
  const carIds = cars.map(car => car.id);
  const today = localDate(new Date(),'Europe/Bucharest');
  const rows = carIds.length ? await db().select({
    id:records.id,vehicleId:records.vehicleId,kind:records.kind,title:records.title,date:records.date,
    expiresAt:records.expiresAt,createdAt:records.createdAt,parts:records.parts,category:records.category,
    cancelled:records.cancelled,amountKnown:records.amountKnown,amountBani:records.amountBani,odometer:records.odometer,
  }).from(records).where(and(
    eq(records.userId,fleet.owner),eq(records.cancelled,false),inArray(records.vehicleId,carIds),
    role === 'driver' ? eq(records.kind,'document') : undefined,
  )) : [];
  const byVehicle = new Map<string,typeof rows>();
  for (const row of rows) {
    const group = byVehicle.get(row.vehicleId);
    if (group) group.push(row);
    else byVehicle.set(row.vehicleId,[row]);
  }
  const report = cars.map(car => {
    const carRows = byVehicle.get(car.id) ?? [];
    const documents = carRows.filter(row => row.kind === 'document' && row.expiresAt)
      .map(row => ({title:row.title, expiresAt:row.expiresAt!})).sort((a,b) => a.expiresAt.localeCompare(b.expiresAt));
    const total = role === 'owner' ? carRows.filter(row => row.amountKnown && row.date && row.date <= today &&
      isFinancialEntry(row,today)).reduce((sum,row) => sum + row.amountBani,0) : null;
    return {...car,documents,totalBani:total};
  });
  return {id,role,name:fleet.name,cars:report,configuration:role === 'owner' ? {
    revision:fleet.revision,vehicleIds:fleet.vehicleIds,drivers:fleet.drivers.map(({email,vehicleIds}) => ({email,vehicleIds})),
  } : null};
}

export async function ownedFleetAiSummary(uid:string,vehicleId:string) {
  const candidates = await db().select({key:settings.key}).from(settings).where(and(
    fleetScope(uid),eq(ownerField,uid),
    sql`${settings.value}->'vehicleIds' @> ${JSON.stringify([vehicleId])}::jsonb`,
  )).orderBy(settings.key).limit(10);
  const reports = await Promise.all(candidates.map(async ({key}) => {
    try {return await fleetReport(uid,key.slice(prefix.length));}
    catch (error) {
      if (error instanceof AppError && error.status === 404) return null;
      throw error;
    }
  }));
  return reports.flatMap(report => report?.role === 'owner' && report.cars.some(car=>car.id===vehicleId)
    ? [{vehicleCount:report.cars.length,totalBani:report.cars.reduce((sum,car)=>sum+(car.totalBani ?? 0),0),
      documentCount:report.cars.reduce((sum,car)=>sum+car.documents.length,0)}] : []);
}

export async function cleanupFleets(uid:string) {
  await db().transaction(async tx => {
    const scope = sql`starts_with(${settings.key}, ${prefix})`;
    await tx.delete(settings).where(and(scope,eq(ownerField,uid)));
    await tx.update(settings).set({value:sql`jsonb_set(jsonb_set(${settings.value},'{drivers}',coalesce(
      (select jsonb_agg(member) from jsonb_array_elements(${settings.value}->'drivers') member where member->>'id' <> ${uid}),
      '[]'::jsonb)),'{revision}',to_jsonb((${settings.value}->>'revision')::int + 1))`}).where(and(
        scope,sql`${settings.value}->'drivers' @> ${JSON.stringify([{id:uid}])}::jsonb`,
      ));
  });
}
