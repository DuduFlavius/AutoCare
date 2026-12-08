import type {Coordinate} from './road-navigation';

export type RouteDestination = Coordinate & {name:string;details:string};
type Target = 'travel' | 'smartdrive';
type Transfer = {ownerId:string;destination:RouteDestination;expiresAt:number};
const pending = new Map<Target,Transfer>();
export const routeHandoffEvent = 'autocare-route-handoff';

export function offerRoute(target:Target, ownerId:string, destination:RouteDestination, now=Date.now()) {
  const {latitude,longitude,name,details} = destination;
  if (!ownerId || !name.trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude)>85 || Math.abs(longitude)>180) return false;
  pending.set(target,{ownerId,destination:{latitude,longitude,name,details},expiresAt:now+5*60_000});
  return true;
}

export function takeRoute(target:Target, ownerId:string, now=Date.now()) {
  const transfer = pending.get(target);
  if (!transfer) return null;
  if (transfer.expiresAt<=now) {pending.delete(target); return null;}
  if (transfer.ownerId!==ownerId) return null;
  pending.delete(target);
  return transfer.destination;
}
