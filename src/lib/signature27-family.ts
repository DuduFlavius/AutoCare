import {and, eq, or, sql} from 'drizzle-orm';
import {createHash} from 'node:crypto';
import {db} from './db';
import {accountRestrictions, settings, user, vehicles} from './schema';
import {AppError, ownedVehicle, premium} from './service';

const prefix = 'signature27-family:';
const grants = sql`${settings.key} LIKE 'signature27-family:%'`;
const field = (name: 'owner' | 'guest' | 'vehicle' | 'state') => sql<string>`${settings.value}->>${name}`;
const parties = (uid: string) => or(eq(field('owner'), uid), eq(field('guest'), uid));

export async function listFamilyGrants(uid: string) {
  const rows = await db().select({
    id: settings.key,
    owner: field('owner'),
    role: sql<string>`CASE WHEN ${field('owner')} = ${uid} THEN 'owner' ELSE 'guest' END`,
    guestEmail: user.email,
    brand: vehicles.brand,
    model: vehicles.model,
    state: field('state'),
  }).from(settings)
    .innerJoin(vehicles, and(eq(vehicles.id, field('vehicle')), eq(vehicles.userId, field('owner')), eq(vehicles.archived, false)))
    .innerJoin(user, and(eq(user.id, field('guest')), eq(user.emailVerified, true)))
    .leftJoin(accountRestrictions, eq(accountRestrictions.userId, field('owner')))
    .where(and(grants, parties(uid), sql`${accountRestrictions.suspendedAt} IS NULL`));
  const owners = [...new Set(rows.filter(row => row.role === 'guest').map(row => row.owner))];
  const entitled = new Set((await Promise.all(owners.map(async owner => await premium(owner) ? owner : null)))
    .filter(owner => owner !== null));
  return rows.filter(row => row.role === 'owner' || entitled.has(row.owner)).map(({id, owner: _owner, guestEmail, brand, model, ...row}) => {
    const canSeeVehicle = row.role === 'owner' || row.state === 'active';
    return {...row, id: id.slice(prefix.length), guestEmail: row.role === 'owner' ? guestEmail : null,
      brand: canSeeVehicle ? brand : null, model: canSeeVehicle ? model : null};
  });
}

export async function inviteFamilyMember(owner: string, vehicle: string, email: string) {
  const car = await ownedVehicle(owner, vehicle);
  if (car.archived) throw new AppError(404, 'VEHICLE_UNAVAILABLE');
  const [recipient] = await db().select({id: user.id}).from(user)
    .where(and(eq(sql`lower(btrim(${user.email}))`, email), eq(user.emailVerified, true)));
  if (!recipient || recipient.id === owner) throw new AppError(422, 'FAMILY_INVITATION_UNAVAILABLE');
  const id = createHash('sha256').update(JSON.stringify([owner, vehicle, recipient.id])).digest('hex');
  await db().insert(settings).values({key: prefix + id, value: {owner, guest: recipient.id, vehicle, state: 'pending'}})
    .onConflictDoNothing();
}

export async function acceptFamilyInvitation(guest: string, id: string) {
  const [invitation] = await db().select({owner:field('owner')}).from(settings)
    .where(and(eq(settings.key, prefix + id), eq(field('guest'), guest)));
  if (!invitation || !await premium(invitation.owner))
    throw new AppError(404, 'FAMILY_INVITATION_UNAVAILABLE');
  const result = await db().update(settings)
    .set({value: sql`jsonb_set(${settings.value}, '{state}', '"active"'::jsonb)`})
    .where(and(eq(settings.key, prefix + id), eq(field('guest'), guest),
      sql`${field('state')} IN ('pending', 'active')`,
      sql`EXISTS (SELECT 1 FROM ${vehicles} WHERE ${vehicles.id} = ${field('vehicle')}
        AND ${vehicles.userId} = ${field('owner')} AND NOT ${vehicles.archived})`,
      sql`NOT EXISTS (SELECT 1 FROM ${accountRestrictions} WHERE ${accountRestrictions.userId} = ${field('owner')}
        AND ${accountRestrictions.suspendedAt} IS NOT NULL)`,
      sql`EXISTS (SELECT 1 FROM ${user} WHERE ${user.id} = ${guest} AND ${user.emailVerified})`))
    .returning({key: settings.key});
  if (!result.length) throw new AppError(404, 'FAMILY_INVITATION_UNAVAILABLE');
}

export async function removeFamilyGrant(uid: string, id: string) {
  const result = await db().delete(settings).where(and(eq(settings.key, prefix + id), parties(uid)))
    .returning({key: settings.key});
  if (!result.length) throw new AppError(404, 'FAMILY_INVITATION_UNAVAILABLE');
}

export async function clearFamilyGrants(uid: string) {
  await db().delete(settings).where(and(grants, parties(uid)));
}
