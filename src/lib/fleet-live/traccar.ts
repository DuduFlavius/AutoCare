import {z} from 'zod';

const traccarPosition = z.object({
  deviceId:z.number().int().positive(),
  fixTime:z.iso.datetime({offset:true}),
  valid:z.literal(true),
  latitude:z.number().min(-90).max(90),
  longitude:z.number().min(-180).max(180),
});

type DeviceAssignment = {externalDeviceId:number; vehicleId:string};
export type FleetPosition = {
  source:'traccar'; vehicleId:string; recordedAt:string; latitude:number; longitude:number;
};

/**
 * Input assignments must come from the server-authorized fleet, scoped to one
 * connection. External device IDs are only unique within a Traccar instance.
 */
export function latestTraccarPositions(payload:unknown,assignments:readonly DeviceAssignment[],now:Date,maxAgeMs:number) {
  const cutoff=now.getTime()-maxAgeMs;
  if (!Array.isArray(payload) || !Number.isFinite(cutoff) || maxAgeMs<=0) return [];
  const devices=new Map<number,string>();
  const ambiguous=new Set<number>();
  for (const {externalDeviceId,vehicleId} of assignments) {
    if (devices.has(externalDeviceId)&&devices.get(externalDeviceId)!==vehicleId) ambiguous.add(externalDeviceId);
    devices.set(externalDeviceId,vehicleId);
  }
  const last=new Map<string,{time:number;position:FleetPosition}>();
  for (const raw of payload) {
    const parsed=traccarPosition.safeParse(raw);
    if (!parsed.success) continue;
    const {deviceId,fixTime,latitude,longitude}=parsed.data;
    const vehicleId=devices.get(deviceId);
    const time=Date.parse(fixTime);
    if (!vehicleId||ambiguous.has(deviceId)||!Number.isFinite(time)||time<cutoff||time>now.getTime()) continue;
    if ((last.get(vehicleId)?.time??-Infinity)>=time) continue;
    last.set(vehicleId,{time,position:{source:'traccar',vehicleId,recordedAt:new Date(time).toISOString(),latitude,longitude}});
  }
  return [...last.values()].map(({position})=>position);
}
