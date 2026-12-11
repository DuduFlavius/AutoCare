import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';
import { z } from 'zod';
import {parseDrivingRoutes,parseRoadDestinations} from './road-provider-data';
import type { GPSFix } from './gps-tracking';
/** Native service owns the distance; JavaScript only reads snapshots. */
export type NativeTrip = {
  id: string;
  ownerId: string;
  vehicleId: string;
  baseline: number;
  startedAt: number;
  updatedAt: number;
  endedAt?: number;
  lastFixAt?: number;
  distance: number;
  active: boolean;
  paused?: boolean;
  pausedAt?: number;
  pausedMillis?: number;
  maxSpeedKmh?: number;
  automatic?: boolean;
  awaitingMotion?: boolean;
  disconnectedAt?: number;
  disconnectDistance?: number;
  stopAt?: number;
  points: GPSFix[];
  lastPosition?: GPSFix;
};
export type NavigationAudioMode = 'off' | 'alerts' | 'full';
type NavigationVoiceEvent = 'arrival' | 'reroute' | 'repeat';
type NativeNavigationStep = { coordinates: [number, number][]; meters: number; instruction: string };
export type NativeDocumentFile = { name: string; mime: string; data: string };
type AndroidUpdateProgress = {phase:"downloading"|"verifying"|"preparing"; bytes?:number; total?:number};
interface TrackingPlugin {
  saveDocument(input: NativeDocumentFile): Promise<{ saved: boolean }>;
  shareDocument(input: NativeDocumentFile): Promise<void>;
  navigationRequest(input:Record<string,unknown>):Promise<{data:unknown}>;
  navigationStart(input: { ownerId: string; destination: string; english: boolean; steps: NativeNavigationStep[]; muted: boolean; mode: NavigationAudioMode }): Promise<void>;
  navigationSnapshot(input: { ownerId: string }): Promise<unknown>;
  navigationAudio(input: { ownerId: string; muted: boolean; mode: NavigationAudioMode; test: boolean; event?: NavigationVoiceEvent }): Promise<void>;
  navigationStop(input: { ownerId: string }): Promise<void>;
  installAndroidUpdate(input: {url: string; version: string; versionCode: number; sha256?:string}): Promise<void>;
  recognizeDestination(input: {english: boolean}): Promise<{text: string}>;
  appVersion(): Promise<{version: string; versionCode: number; directUpdate?: boolean; sdkInt?:number}>;
  addListener(event: "androidUpdateProgress", callback:(progress:AndroidUpdateProgress)=>void):Promise<PluginListenerHandle>;
  start(input: {
    id: string;
    ownerId: string;
    vehicleId: string;
    baseline: number;
  }): Promise<unknown>;
  snapshot(input: { ownerId: string }): Promise<unknown>;
  stop(input: { ownerId: string }): Promise<unknown>;
  pause(input: { ownerId: string }): Promise<unknown>;
  resume(input: { ownerId: string }): Promise<unknown>;
  clear(input: { ownerId: string }): Promise<void>;
  automationStatus(input: { ownerId: string }): Promise<unknown>;
  pairedDevices(input: {
    ownerId: string;
  }): Promise<{ devices: { name: string; address: string }[] }>;
  configureAutomation(input: {
    ownerId: string;
    vehicleId: string;
    vehicleName: string;
    baseline: number;
    address?: string;
  }): Promise<unknown>;
  disableAutomation(input: { ownerId: string; vehicleId?: string }): Promise<void>;
  vehicleConnection(input: { ownerId: string; vehicleId: string }): Promise<VehicleConnection>;
  openBluetoothSettings(): Promise<void>;
  openLocationSettings(): Promise<void>;
  pendingTrips(input: { ownerId: string }): Promise<{ trips: unknown[] }>;
  acknowledgeTrips(input: { ownerId: string; ids: string[] }): Promise<void>;
  updateAutomationVehicle(input: {
    ownerId: string;
    vehicleId: string;
    baseline: number;
  }): Promise<void>;
}
const plugin = registerPlugin<TrackingPlugin>('AutoCareTracking');
export const nativeDocumentBridge = {
  version: () => plugin.appVersion(),
  save: (file: NativeDocumentFile) => plugin.saveDocument(file),
  share: (file: NativeDocumentFile) => plugin.shareDocument(file),
};
const point = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  accuracy: z.number().nonnegative(),
  timestamp: z.number().positive(),
  breakBefore: z.boolean().optional(),
  speed:z.number().min(0).max(55).nullable().optional(),
  heading:z.number().min(0).lt(360).nullable().optional(),
});
const trip = z.object({
  id: z.string().uuid(),
  ownerId: z.string().min(1),
  vehicleId: z.string().min(1),
  baseline: z.number().int().nonnegative(),
  startedAt: z.number().positive(),
  updatedAt: z.number().positive(),
  endedAt: z.number().positive().optional(),
  lastFixAt: z.number().nonnegative().optional(),
  distance: z.number().nonnegative(),
  active: z.boolean(),
  paused:z.boolean().optional(),
  pausedAt:z.number().positive().optional(),
  pausedMillis:z.number().nonnegative().optional(),
  maxSpeedKmh:z.number().min(0).max(198).optional(),
  automatic: z.boolean().optional(),
  awaitingMotion: z.boolean().optional(),
  disconnectedAt: z.number().positive().optional(),
  disconnectDistance: z.number().nonnegative().optional(),
  stopAt: z.number().positive().optional(),
  points: z.array(point).max(1500),
  lastPosition: point.optional(),
});
export function readNativeTrip(value: unknown, ownerId: string): NativeTrip | null {
  const result = trip.safeParse(value);
  return result.success && result.data.ownerId === ownerId ? result.data : null;
}
export function hasNativeTracking() {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable('AutoCareTracking');
}
export const nativeTracking = {
  async appVersion() { return plugin.appVersion(); },
  async installAndroidUpdate(release: {url: string; version: string; versionCode: number; sha256?:string}) { return plugin.installAndroidUpdate(release); },
  onUpdateProgress(callback:(progress:AndroidUpdateProgress)=>void) {return plugin.addListener("androidUpdateProgress",callback);},
  async recognizeDestination(english: boolean) { return (await plugin.recognizeDestination({english})).text; },
  async snapshot(ownerId: string) {
    return readNativeTrip(await plugin.snapshot({ ownerId }), ownerId);
  },
  async start(input: { id: string; ownerId: string; vehicleId: string; baseline: number }) {
    const value = readNativeTrip(await plugin.start(input), input.ownerId);
    if (!value) throw Error('Nu s-a putut porni urmărirea GPS.');
    return value;
  },
  async pause(ownerId:string){const value=readNativeTrip(await plugin.pause({ownerId}),ownerId);if(!value)throw Error('Actualizează aplicația Android pentru pauza GPS.');return value;},
  async resume(ownerId:string){const value=readNativeTrip(await plugin.resume({ownerId}),ownerId);if(!value)throw Error('Nu s-a putut relua sesiunea GPS.');return value;},
  async stop(ownerId: string) {
    return readNativeTrip(await plugin.stop({ ownerId }), ownerId);
  },
  async clear(ownerId: string) {
    await plugin.clear({ ownerId });
  },
};

export const nativeNavigation = {
  available: () => hasNativeTracking() && Capacitor.getPlatform() === 'android',
  async search(query:string,latitude:number,longitude:number){if(!nativeNavigation.available())throw Error('SmartDrive GPS este disponibil exclusiv în aplicația Android.');const response=await plugin.navigationRequest({kind:'search',query,latitude,longitude});return parseRoadDestinations(response.data,latitude,longitude,query);},
  async directions(start:{latitude:number;longitude:number},end:{latitude:number;longitude:number},accuracy:number){if(!nativeNavigation.available())throw Error('SmartDrive GPS este disponibil exclusiv în aplicația Android.');const response=await plugin.navigationRequest({kind:'route',start,end,accuracy});return parseDrivingRoutes(response.data);},
  async start(ownerId: string, destination: string, english: boolean, steps: NativeNavigationStep[], mode: NavigationAudioMode) {
    await plugin.navigationStart({ ownerId, destination: destination.slice(0, 200), english, steps, mode, muted: mode !== 'full' });
  },
  async snapshot(ownerId: string) {
    return z.object({
      active: z.boolean(),
      position: point.extend({ heading: z.number().optional(), speed: z.number().optional() }).optional(),
    }).parse(await plugin.navigationSnapshot({ ownerId }));
  },
  async audio(ownerId: string, mode: NavigationAudioMode, test = false, event?: NavigationVoiceEvent) {
    await plugin.navigationAudio({ ownerId, mode, muted: mode !== 'full', test, event });
  },
  async stop(ownerId: string) {
    await plugin.navigationStop({ ownerId });
  },
};

export type AutoBinding = {
  ownerId: string;
  vehicleId: string;
  vehicleName: string;
  baseline: number;
  enabled: boolean;
  address?: string;
};
export type VehicleConnection = {
  state: 'connected' | 'not-detected' | 'off' | 'permission' | 'unpaired';
  name?: string;
};
export type AutoStatus = {
  apiVersion: number;
  platform: 'android' | 'ios';
  supported: boolean;
  bindings: AutoBinding[];
  pendingCount: number;
  backgroundLocation: boolean;
  error: string;
};
export function nativeMethodMissing(error: unknown) {
  const value = error as { code?: string; message?: string } | null;
  return (
    value?.code === 'UNIMPLEMENTED' ||
    /not implemented|does not exist|not available/i.test(value?.message || '')
  );
}
export const nativeAutomation = {
  async status(ownerId: string) {
    return (await plugin.automationStatus({ ownerId })) as AutoStatus;
  },
  async devices(ownerId: string) {
    return (await plugin.pairedDevices({ ownerId })).devices;
  },
  async configure(input: {
    ownerId: string;
    vehicleId: string;
    vehicleName: string;
    baseline: number;
    address?: string;
  }) {
    return (await plugin.configureAutomation(input)) as AutoStatus;
  },
  async disable(ownerId: string, vehicleId?: string) {
    await plugin.disableAutomation({ ownerId, vehicleId });
  },
  async vehicleConnection(ownerId: string, vehicleId: string) {
    return plugin.vehicleConnection({ ownerId, vehicleId });
  },
  async openBluetoothSettings() {
    await plugin.openBluetoothSettings();
  },
  async openSettings() {
    await plugin.openLocationSettings();
  },
  async pending(ownerId: string) {
    const result = await plugin.pendingTrips({ ownerId });
    if (!Array.isArray(result.trips)) throw Error('Invalid native trip queue');
    const parsed = result.trips.map((t) => readNativeTrip(t, ownerId));
    if (parsed.some((t) => !t || t.active || !t.automatic || !t.endedAt))
      throw Error('Invalid native trip queue');
    return parsed as NativeTrip[];
  },
  async acknowledge(ownerId: string, ids: string[]) {
    await plugin.acknowledgeTrips({ ownerId, ids });
  },
  async updateVehicle(ownerId: string, vehicleId: string, baseline: number) {
    await plugin.updateAutomationVehicle({ ownerId, vehicleId, baseline });
  },
  async signOut(ownerId: string) {
    if (nativeNavigation.available()) await nativeNavigation.stop(ownerId).catch(() => {});
    try {
      await plugin.disableAutomation({ ownerId });
    } catch (e) {
      if (!nativeMethodMissing(e)) throw e;
    }
    await plugin.stop({ ownerId });
  },
};
