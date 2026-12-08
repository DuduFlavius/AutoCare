/** Accepted fixes form distance anchors, so small real movements accumulate. */
export type GPSFix = { latitude: number; longitude: number; accuracy: number; timestamp: number; speed?: number | null; heading?: number | null; breakBefore?: boolean };
const radians = (n: number) => n * Math.PI / 180;
export function segmentMeters(a: Pick<GPSFix,'latitude'|'longitude'>, b: Pick<GPSFix,'latitude'|'longitude'>): number {
  const h = Math.sin(radians(b.latitude-a.latitude)/2)**2 + Math.cos(radians(a.latitude))*Math.cos(radians(b.latitude))*Math.sin(radians(b.longitude-a.longitude)/2)**2;
  return 6371000*2*Math.asin(Math.min(1,Math.sqrt(h)));
}
export function acceptGPSFix(anchor: GPSFix | null, next: GPSFix) {
  if (![next.latitude,next.longitude,next.accuracy,next.timestamp].every(Number.isFinite) || Math.abs(next.latitude)>90 || Math.abs(next.longitude)>180 || next.accuracy<0 || next.accuracy>50) return null;
  if (!anchor) return { point: {...next,breakBefore:true}, meters:0 };
  const seconds=(next.timestamp-anchor.timestamp)/1000;
  if(seconds<=0) return null;
  if(seconds>45) return {point:{...next,breakBefore:true},meters:0};
  if(next.speed!=null && (!Number.isFinite(next.speed)||next.speed<0.7||next.speed>55))return null;
  const meters=segmentMeters(anchor,next);
  if(meters/seconds>55 || meters<Math.max(8,Math.min(35,anchor.accuracy+next.accuracy))) return null;
  return {point:next,meters};
}

/** Map display may use an approximate fix. Trip distance has its own stricter filter. */
export function browserGPSFix({ coords, timestamp }: GeolocationPosition): GPSFix | null {
  const { latitude, longitude, accuracy, heading, speed } = coords;
  if (![latitude, longitude, accuracy, timestamp].every(Number.isFinite)
    || Math.abs(latitude) > 90 || Math.abs(longitude) > 180 || accuracy < 0 || timestamp <= 0) return null;
  return { latitude, longitude, accuracy, timestamp, heading, speed };
}

export function latestGPSFix(first: GPSFix | null, second: GPSFix | null) {
  if (!first || !second) return first ?? second;
  if (first.timestamp === second.timestamp) return first.accuracy <= second.accuracy ? first : second;
  return first.timestamp > second.timestamp ? first : second;
}
