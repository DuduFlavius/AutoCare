export const premiumWebRelease = () => process.env.NEXT_PUBLIC_AUTOCARE_PREMIUM_WEB_RELEASE === '1';

export const signature231 = () =>
  !premiumWebRelease() && process.env.NEXT_PUBLIC_AUTOCARE_SIGNATURE_231 === '1';
export const signature232 = () =>
  !premiumWebRelease() && process.env.NEXT_PUBLIC_AUTOCARE_SIGNATURE_232 === '1';

export const predictEnabled = () => premiumWebRelease()
  ? process.env.NEXT_PUBLIC_AUTOCARE_PREDICT === '1'
  : signature232();
export const moneyEnabled = () => premiumWebRelease()
  ? process.env.NEXT_PUBLIC_AUTOCARE_MONEY === '1'
  : signature231();
export const moneyExtended = () => premiumWebRelease() ? moneyEnabled() : signature232();
export const passportEnabled = () => premiumWebRelease()
  ? process.env.NEXT_PUBLIC_AUTOCARE_PASSPORT === '1'
  : signature231();
export const passportExtended = () => premiumWebRelease() ? passportEnabled() : signature232();
export const scanEnabled = () => premiumWebRelease()
  ? process.env.NEXT_PUBLIC_AUTOCARE_SCAN === '1'
  : signature231() || signature232();
export const localScanEnabled = () => premiumWebRelease() ? scanEnabled() : signature232();
export const scanConfirmationEnabled = () => premiumWebRelease() ? scanEnabled() : signature231();
export const smartAlertsEnabled = () => premiumWebRelease()
  ? process.env.NEXT_PUBLIC_AUTOCARE_SMART_ALERTS === '1'
  : signature232();
export const monthlyReviewEnabled = () => premiumWebRelease()
  ? process.env.NEXT_PUBLIC_AUTOCARE_MONTHLY_REVIEW === '1'
  : signature231();
export const monthlyReviewExtended = () => premiumWebRelease() ? monthlyReviewEnabled() : signature232();

export const monthlyReviewMailAllowed = () =>
  !premiumWebRelease() && (!signature232() || process.env.AUTOCARE_MONTHLY_REVIEW_MAIL_ENABLED === '1');

export const signature27Qa = () =>
  signature232() && process.env.NEXT_PUBLIC_AUTOCARE_SIGNATURE_27_QA === '1';

export type Signature30Module = 'family' | 'travel' | 'parking' | 'tyre' | 'business' | 'accident' | 'cloud';

export function signature30Enabled(module: Signature30Module) {
  if (!premiumWebRelease()) return false;
  const flags = {
    family: process.env.NEXT_PUBLIC_AUTOCARE_FAMILY,
    travel: process.env.NEXT_PUBLIC_AUTOCARE_TRAVEL,
    parking: process.env.NEXT_PUBLIC_AUTOCARE_SMART_PARKING,
    tyre: process.env.NEXT_PUBLIC_AUTOCARE_TIRE_MANAGER,
    business: process.env.NEXT_PUBLIC_AUTOCARE_BUSINESS,
    accident: process.env.NEXT_PUBLIC_AUTOCARE_ACCIDENT_ASSIST,
    cloud: process.env.NEXT_PUBLIC_AUTOCARE_CLOUD,
  };
  return flags[module] === '1' && (module !== 'cloud' || flags.accident === '1');
}

export function signature30ServerEnabled(module: Signature30Module) {
  return signature30Enabled(module) || (process.env.VERCEL_ENV === 'preview' && signature27Qa());
}

export type Signature31Module = 'mechanic' | 'market' | 'fuel' | 'recall' | 'service' | 'battery' | 'obd';

export function signature31Enabled(module: Signature31Module) {
  if (!premiumWebRelease()) return false;
  const flags = {
    mechanic: process.env.NEXT_PUBLIC_AUTOCARE_MECHANIC_AI,
    market: process.env.NEXT_PUBLIC_AUTOCARE_MARKET_VALUE,
    fuel: process.env.NEXT_PUBLIC_AUTOCARE_FUEL_FINDER,
    recall: process.env.NEXT_PUBLIC_AUTOCARE_RECALL_MONITOR,
    service: process.env.NEXT_PUBLIC_AUTOCARE_SERVICE_FINDER,
    battery: process.env.NEXT_PUBLIC_AUTOCARE_BATTERY_MONITOR,
    obd: process.env.NEXT_PUBLIC_AUTOCARE_OBD_CONNECT,
  };
  return flags[module] === '1';
}

export function signature31ServerEnabled(module: Signature31Module) {
  return signature31Enabled(module) || (process.env.VERCEL_ENV === 'preview' && signature27Qa());
}

/** Finder has the same availability in the workspace and API. */
export function finderModeEnabled(mode: import('./workspace').FinderMode) {
  if (mode === 'parking') return signature30Enabled('parking');
  return signature31Enabled(mode === 'fuel' ? 'fuel' : 'service');
}

export function finderAvailable() {
  return finderModeEnabled('fuel') || finderModeEnabled('service') || finderModeEnabled('parking');
}
