export type ReleaseNotes = {
  version: string;
  publishedAt?: string;
  title?: {ro:string; en:string};
  changes?: {ro:string[]; en:string[]};
};

export type AndroidUpdateRelease = ReleaseNotes & {
  versionCode: number;
  url: string;
  minSdk?: number;
  bytes?: number;
  sha256?: string;
  snoozeHours?: number;
  critical?: boolean;
  previous?: ReleaseNotes[];
};

export type UpdatePhase = 'idle'|'checking'|'current'|'available'|'offline'|'blocked'|'preparing'|'downloading'|'verifying'|'installer'|'permission'|'finished'|'unsupported'|'store'|'storage'|'incompatible'|'error';

export const updatePath = '/cont?update=1';
export const openUpdateCenter = () => window.dispatchEvent(new Event('autocare-open-update'));

export function isAndroidUpdate(release: AndroidUpdateRelease): boolean {
  return typeof release.version === 'string' && /^\d+\.\d+\.\d+$/.test(release.version) &&
    Number.isSafeInteger(release.versionCode) && release.versionCode > 0 &&
    release.url === '/downloads/AutoCare-' + release.version + '.apk';
}

export function snoozeDuration(hours?: number) {
  return Math.min(168, Math.max(1, typeof hours==='number' && Number.isFinite(hours) ? hours : 24)) * 3_600_000;
}

export function releaseProgress(bytes: number, total: number) {
  return total > 0 && bytes >= 0 && bytes <= total ? Math.floor(bytes / total * 100) : undefined;
}

export type ReleaseDevice = {version:string; versionCode:number; channel:'direct'|'play'; language:'ro'|'en'; sdkInt?:number};
export type ReleaseDraft = Required<Pick<ReleaseNotes,'version'|'title'|'changes'>> & {
  platform:'web'|'direct'|'play'; versionCode?:number; build?:string; snoozeHours:number; critical:boolean;
};

export function canNotifyDevice(device:ReleaseDevice|undefined|null, code:number, minSdk?:number) {
  return device?.channel === 'direct' && device.versionCode < code &&
    (!minSdk || device.sdkInt === undefined || device.sdkInt >= minSdk);
}
