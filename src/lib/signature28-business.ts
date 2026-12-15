import {and, desc, eq, gte, inArray, lt, or, sql} from 'drizzle-orm';
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {db} from './db';
import {accountRestrictions, gpsTrips, records, settings, user, vehicles} from './schema';
import {AppError} from './service';
import {isFinancialEntry} from './finance-overview';
import {readFuelFill} from './fuel-log';
import {localDate} from './config';

export const fleetMonth = z.string().regex(/^[2-9]\d{3}-(0[1-9]|1[0-2])$/);
const prefix = 'signature28:fleet:';
export const fleetVehicleLimit = 500;
const uniqueIds = (max:number) => z.array(z.uuid()).min(1).max(max).refine(values => new Set(values).size === values.length);
const ids = uniqueIds(fleetVehicleLimit);
const fleetVehicleKind = z.enum(['car','van','truck','trailer','semitrailer','other']);
const vehicleKinds = z.record(z.uuid(),fleetVehicleKind);
const driverInput = z.object({email:z.email().max(254).trim().toLowerCase(), vehicleIds:uniqueIds(25)}).strict();
export const fleetInput = z.object({
  name:z.string().trim().min(2).max(100), vehicleIds:ids, drivers:z.array(driverInput).max(15),
  vehicleKinds:vehicleKinds.optional(),
}).strict().refine(value => new Set(value.drivers.map(row => row.email)).size === value.drivers.length &&
  value.drivers.every(row => row.vehicleIds.every(id => value.vehicleIds.includes(id))) &&
  Object.keys(value.vehicleKinds ?? {}).every(id => value.vehicleIds.includes(id)));
const fleetStored = z.object({
  name:z.string(), vehicleIds:ids, owner:z.string(), revision:z.number().int().positive(),
  vehicleKinds:vehicleKinds.optional(),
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
  const previous = target ? await fleetAccess(uid,target.id) : null;
  if (previous && previous.role !== 'owner')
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
  const kinds = input.vehicleKinds ?? previous?.fleet.vehicleKinds ?? {};
  const activeKinds = Object.fromEntries(Object.entries(kinds).filter(([id])=>input.vehicleIds.includes(id)));
  const value = {...input,vehicleKinds:activeKinds,owner:uid,drivers:resolved,revision:(target?.revision ?? 0)+1};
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
    .from(vehicles).where(and(eq(vehicles.userId,fleet.owner),eq(vehicles.archived,false),inArray(vehicles.id,visibleIds)))
    .orderBy(vehicles.plate,vehicles.id);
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
    return {...car,kind:fleet.vehicleKinds?.[car.id] ?? null,documents,totalBani:total};
  });
  return {id,role,name:fleet.name,cars:report,configuration:role === 'owner' ? {
    revision:fleet.revision,vehicleIds:fleet.vehicleIds,vehicleKinds:fleet.vehicleKinds??{},drivers:fleet.drivers.map(({email,vehicleIds}) => ({email,vehicleIds})),
  } : null};
}

export async function fleetActivity(uid:string,id:string,month?:string) {
  const {fleet,role} = await fleetAccess(uid,id);
  if (role !== 'owner') throw new AppError(403,'FLEET_OWNER_REQUIRED');

  const today = localDate(new Date(),'Europe/Bucharest');
  const period = fleetMonth.parse(month ?? today.slice(0,7));
  if (period > today.slice(0,7)) throw new AppError(400,'INVALID_FLEET_PERIOD');
  const start = period + '-01';
  const endDate = new Date(start + 'T00:00:00Z');
  endDate.setUTCMonth(endDate.getUTCMonth()+1);
  const end = endDate.toISOString().slice(0,10);

  const cars = await db().select({id:vehicles.id,brand:vehicles.brand,model:vehicles.model,plate:vehicles.plate})
    .from(vehicles).where(and(eq(vehicles.userId,uid),eq(vehicles.archived,false),inArray(vehicles.id,fleet.vehicleIds)));
  const carIds = cars.map(car=>car.id);
  if (!carIds.length) return {period,cars,expenses:[],trips:[],expenseCount:0,tripCount:0,totalBani:0,totalMeters:0,litresPurchased:null,costPerGpsKmBani:null};

  const localMidnight = (date:string) => sql<Date>`(${date}::date::timestamp at time zone 'Europe/Bucharest')`;
  const tripScope = and(eq(gpsTrips.userId,uid),inArray(gpsTrips.vehicleId,carIds),
    gte(gpsTrips.startedAt,localMidnight(start)),lt(gpsTrips.startedAt,localMidnight(end)),
    lt(gpsTrips.startedAt,new Date()));
  const [recordRows, trips, [tripTotals]] = await Promise.all([
    db().select({id:records.id,vehicleId:records.vehicleId,kind:records.kind,title:records.title,date:records.date,
      createdAt:records.createdAt,parts:records.parts,category:records.category,cancelled:records.cancelled,
      amountKnown:records.amountKnown,amountBani:records.amountBani,odometer:records.odometer})
      .from(records).where(and(eq(records.userId,uid),inArray(records.vehicleId,carIds),eq(records.cancelled,false),
        or(eq(records.amountKnown,true),and(eq(records.kind,'expense'),eq(records.category,'Combustibil'))),gte(records.date,start),lt(records.date,end)))
      .orderBy(desc(records.date),desc(records.createdAt),records.id),
    db().select({id:gpsTrips.id,vehicleId:gpsTrips.vehicleId,startedAt:gpsTrips.startedAt,
      distanceMeters:gpsTrips.distanceMeters,durationSeconds:gpsTrips.durationSeconds})
      .from(gpsTrips).where(tripScope).orderBy(desc(gpsTrips.startedAt),gpsTrips.id).limit(50),
    db().select({count:sql<number>`count(*)`.mapWith(Number),meters:sql<number>`coalesce(sum(${gpsTrips.distanceMeters}),0)`.mapWith(Number)})
      .from(gpsTrips).where(tripScope),
  ]);
  const known = recordRows.filter(row=>row.date && row.date<=today && row.amountKnown && isFinancialEntry(row,today));
  const fills = recordRows.flatMap(row=>{
    const fill = row.kind==='expense' && row.category==='Combustibil' && row.date && row.date<=today ? readFuelFill(row.parts ?? '') : null;
    return fill ? [fill.liters] : [];
  });
  const totalBani=known.reduce((sum,row)=>sum+row.amountBani,0);
  return {period,cars,trips,
    expenses:known.slice(0,50).map(({id,vehicleId,title,date,category,amountBani})=>({id,vehicleId,title,date,category,amountBani})),
    expenseCount:known.length,tripCount:tripTotals.count,totalMeters:tripTotals.meters,
    totalBani,litresPurchased:fills.length?fills.reduce((sum,litres)=>sum+litres,0):null,
    costPerGpsKmBani: known.length && tripTotals.meters>0 ? Math.round(totalBani/(tripTotals.meters/1000)) : null};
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
