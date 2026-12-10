const profiles:Record<string,string> = {
  'Mechanic AI':'conversation',
  'AutoCare Money':'finance',
  'AutoCare Market Value':'valuation',
  'AutoCare OBD Connect':'instrument',
  'AutoCare Battery Monitor':'battery',
  'AutoCare Recall Monitor':'safety',
  'Digital Passport':'identity',
  'AutoCare Scan':'capture',
  'Smart Alerts':'inbox',
  'Monthly Review':'report',
  'AutoCare Predict':'timeline',
  'AutoCare Family':'sharing',
  'AutoCare Cloud':'vault',
  'Accident Assist':'guide',
  'Tire Manager':'wheel',
  'AutoCare Business':'fleet',
  'AutoCare Travel':'journey',
};

export function signatureProfile(tab:string) {
  return profiles[tab];
}
