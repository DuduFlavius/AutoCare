import { z } from 'zod';
import {parseDrivingRoutes, parseRoadDestinations} from './road-provider-data';
import type { Coordinate, DrivingRoute } from './road-navigation';
import { AppError } from './service';

export const roadCoordinate = z.object({ latitude: z.number().min(-85).max(85), longitude: z.number().min(-180).max(180) });

export async function loadDrivingRoutes(origin: Coordinate, destination: Coordinate, startAccuracy = 0, signal?:AbortSignal, stop?:Coordinate): Promise<DrivingRoute[]> {
  const endpoint = (process.env.AUTOCARE_ROUTING_URL || 'https://routing.openstreetmap.de/routed-car').replace(/\/$/, '');
  const pair = (stop ? [origin, stop, destination] : [origin, destination]).map(point => [point.longitude.toFixed(5), point.latitude.toFixed(5)].join(',')).join(';');
  const url = new URL(endpoint + '/route/v1/driving/' + pair);
  url.search = new URLSearchParams({ steps: 'true', alternatives: 'true', overview: 'full', geometries: 'geojson', radiuses: `${Math.max(250, Math.ceil(startAccuracy))};${stop ? "250;" : ""}250` }).toString();
  try {
    const response = await fetch(url, { cache: 'no-store', headers: { Accept: 'application/json', 'User-Agent': 'AutoCare/9.0 (+https://www.autocareapp.ro)' }, redirect: 'error', signal: signal ? AbortSignal.any([signal,AbortSignal.timeout(12000)]) : AbortSignal.timeout(12000) });
    const payload = await response.json();
    if (payload?.code === 'NoRoute' || payload?.code === 'NoSegment')
      throw new AppError(422, 'Nu există un traseu auto între punctele selectate.');
    if (!response.ok) throw new Error('Routing request failed');
    const routes = parseDrivingRoutes(payload).filter(route => route.legs.length === (stop ? 2 : 1));
    if (!routes.length) throw new Error("Unexpected route leg count");
    return routes;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(503, 'Planificarea traseelor este indisponibilă momentan.');
  }
}

const destinationRedirects = new Set([301, 302, 307, 308]);

async function geocoderPayload(url:URL,params:URLSearchParams,signal?:AbortSignal) {
  url.search = params.toString();
  const timeout = AbortSignal.timeout(12_000);
  const options: RequestInit = {
    cache: 'no-store', redirect: 'manual',
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    headers: { Accept: 'application/json', 'User-Agent': 'AutoCare/5.1 (+https://www.autocareapp.ro)' },
  };
  let response = await fetch(url, options);
  if (destinationRedirects.has(response.status)) {
    const location = response.headers.get('location');
    if (!location) throw new Error('Geocoder redirect has no destination');
    const canonical = new URL(location, url);
    const stripTrailingSlash = (path: string) => path.replace(/\/$/, '');
    // Photon installations can canonicalise the trailing slash. Keep search terms on the configured endpoint.
    if (canonical.origin !== url.origin || canonical.username || canonical.password ||
        canonical.pathname === url.pathname || stripTrailingSlash(canonical.pathname) !== stripTrailingSlash(url.pathname))
      throw new Error('Unexpected geocoder redirect');
    canonical.search = params.toString();
    canonical.hash = '';
    response = await fetch(canonical, options);
  }
  if (!response.ok) throw new Error('Search provider unavailable');
  return response.json() as Promise<unknown>;
}

export async function loadRoadDestinations(query: string, latitude: number | undefined, longitude: number | undefined, signal?: AbortSignal) {
  try {
    const url=new URL(process.env.AUTOCARE_GEOCODING_URL||'https://photon.komoot.io/api/');
    const params=new URLSearchParams({q:query.trim(),limit:'12'});
    if(latitude!==undefined&&longitude!==undefined) {
      params.set('lat',latitude.toFixed(2));
      params.set('lon',longitude.toFixed(2));
    }
    return parseRoadDestinations(await geocoderPayload(url,params,signal),latitude,longitude,query);
  } catch {
    throw new AppError(503, 'Căutarea destinațiilor este indisponibilă momentan.');
  }
}


export async function reverseRoadDestination(point:Coordinate,signal?:AbortSignal) {
  try {
    const url=new URL(process.env.AUTOCARE_GEOCODING_URL||'https://photon.komoot.io/api/');
    if(!/\/api\/?$/.test(url.pathname))return null;
    url.pathname=url.pathname.replace(/\/api\/?$/,'/reverse');
    const params=new URLSearchParams({lat:point.latitude.toFixed(4),lon:point.longitude.toFixed(4),limit:'1'});
    const [result]=parseRoadDestinations(await geocoderPayload(url,params,signal),undefined,undefined);
    return result?{name:result.name,details:result.details}:null;
  }catch{return null;}
}
