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
export const monthlyReviewMailAllowed = () => !premiumWebRelease();
