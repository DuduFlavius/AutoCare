import {segmentMeters} from './gps-tracking';
import type {Coordinate, DrivingRoute} from './road-navigation';

export type RouteDestination = Coordinate & {name:string;details:string};
export type RoutePlan = {route:DrivingRoute;stop?:RouteDestination};
export type RouteTransfer = RouteDestination & {plan?:RoutePlan};

export function canReuseRoute(position: Coordinate, route: DrivingRoute) {
  const entry = route.geometry.coordinates[0];
  return !!entry && segmentMeters(position, {longitude:entry[0],latitude:entry[1]}) <= 50;
}

type Target = 'travel' | 'smartdrive';
type Transfer = {ownerId:string;destination:RouteTransfer;expiresAt:number};
const pending = new Map<Target,Transfer>();
export const routeHandoffEvent = 'autocare-route-handoff';

export function offerRoute(target:Target, ownerId:string, destination:RouteTransfer, now=Date.now()) {
  const {latitude,longitude,name,details,plan} = destination;
  if (!ownerId || !name.trim() || !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude)>85 || Math.abs(longitude)>180) return false;
  pending.set(target,{ownerId,destination:{latitude,longitude,name,details,...(plan&&{plan})},expiresAt:now+5*60_000});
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
