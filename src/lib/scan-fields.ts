export const scanFileLimit = (local: boolean) => (local ? 4 : 2) * 1024 * 1024;

export const standardScanCategories = ['RCA', 'ITP', 'Rovinietă', 'CASCO', 'Talon', 'Alt document'] as const;
export const premiumScanCategories = [...standardScanCategories, 'CIV', 'Bon fiscal', 'Factură', 'Bon combustibil', 'Factură service', 'Evidență kilometraj'] as const;

export type ScanFields = {
  category: typeof premiumScanCategories[number];
  number: string | null;
  date: string | null;
  expiresAt: string | null;
  amountRon: number | null;
  liters?: number;
  odometer?: number;
  vatRon?: number;
};

const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
const unambiguous = <T>(values: T[]) => new Set(values).size === 1 ? values[0] : null;
function readDate(label: RegExp, lines: string[]) {
  const values = lines.filter(line => label.test(line)).map(line => {
    const match = line.match(/\b(?:(\d{4})[./-](\d{2})[./-](\d{2})|(\d{2})[./-](\d{2})[./-](\d{4}))\b/);
    if (!match) return null;
    const iso = match[1] ? [match[1], match[2], match[3]].join('-') : [match[6], match[5], match[4]].join('-');
    const date = new Date(iso + 'T12:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
  });
  return unambiguous(values);
}

function readRon(lines:string[], label:RegExp) {
  return unambiguous(lines.flatMap(line=>{
    if (!label.test(line)) return [];
    const amount=line.replace(label,'').match(/^\s*[:=]?\s*((?:\d{1,3}(?:[. ,]\d{3})+|\d+)[.,]\d{2})\s*(?:RON|LEI)$/)?.[1];
    if (!amount) return [];
    const value=Number(amount.slice(0,-3).replace(/[. ,]/g,'')+'.'+amount.slice(-2));
    return value<=1_000_000 ? [value] : [];
  }));
}

export function scanFieldsFromText(text: string): ScanFields {
  const lines = normalize(text).split(/\r?\n/).map(line => line.replace(/\s+/gu, ' ').trim()).filter(Boolean);
  const heading = lines.slice(0, 7).join(' ');
  const types = [
    ['Factură', /\b(?:FACTURA|INVOICE)\b/], ['Bon fiscal', /\b(?:BON FISCAL|FISCAL RECEIPT)\b/],
    ['ITP', /\b(?:ITP|INSPECTIE TEHNICA PERIODICA)\b/], ['RCA', /\bRCA\b/], ['CASCO', /\bCASCO\b/],
    ['Rovinietă', /\b(?:ROVINIETA|VIGNETTE)\b/], ['Talon', /\b(?:TALON|CERTIFICAT DE INMATRICULARE)\b/],
    ['CIV', /\b(?:CIV|CARTEA DE IDENTITATE A VEHICULULUI)\b/],
  ] as const;
  const documentCategory = types.find(([, pattern]) => pattern.test(heading))?.[0] ?? 'Alt document';
  const literValues = lines.flatMap(line => {
    const quantity = line.match(/^(?:CANTITATE|VOLUM|QUANTITY|TOTAL LITRI)\s*[:=]?\s*(\d{1,4}(?:[.,]\d{1,3})?)\s*(?:L|LITRI|LITERS)$/)?.[1];
    return quantity ? [Number(quantity.replace(',', '.'))] : [];
  });
  const mileageValues = lines.flatMap(line => {
    const value = line.match(/^(?:ODO|ODOMETER|KILOMETRAJ)\s*[:=]?\s*(\d{1,3}(?:[. ,]\d{3})+|\d{1,7})\s*KM$/)?.[1];
    return value ? [Number(value.replace(/[. ,]/g, ''))] : [];
  });
  const fuel = ['Bon fiscal','Factură'].includes(documentCategory) &&
    /\b(?:BENZINA|MOTORINA|DIESEL|GASOLINE|GPL|UNLEADED)\b/.test(lines.join(' '));
  const service = documentCategory === 'Factură' && /\b(?:SERVICE AUTO|REPARATII AUTO|ATELIER AUTO|AUTO REPAIR)\b/.test(heading);
  const category = fuel ? 'Bon combustibil' : service ? 'Factură service' : documentCategory === 'Alt document' && mileageValues.length
    ? 'Evidență kilometraj' : documentCategory;
  const date = readDate(/^(?:(?:DATA )?(?:EMITERII|EMITERE|FACTURII|BONULUI)|ISSUE DATE|INVOICE DATE|DATE OF ISSUE|DATA(?=\s*:))\b/, lines);
  const expiresAt = readDate(/^(?:DATA EXPIRARII|EXPIRARE|VALABIL PANA LA|EXPIRY DATE|VALID UNTIL)\b/, lines);
  const numbers = lines.flatMap(line => line.match(/^(?:(?:NR\.?|NUMAR)(?: (?:DOCUMENT|FACTURA|BON|POLITA))?|(?:INVOICE|RECEIPT|POLICY) (?:NO\.?|NUMBER))\s*[:#-]?\s*(?=[A-Z0-9/-]*\d)([A-Z0-9][A-Z0-9/-]{1,39})$/)?.[1] ?? []);
  const amountRon=readRon(lines,/^(?:TOTAL(?: DE PLATA)?|SUMA DE PLATA|AMOUNT DUE|GRAND TOTAL|COST DOCUMENT)\b/);
  const vatRon=readRon(lines,/^(?:TOTAL TVA|VALOARE TVA|TVA|VAT AMOUNT|TOTAL VAT)\b(?:\s+\d{1,2}(?:[.,]\d+)?\s*%)?/);
  const liters = unambiguous(literValues);
  const odometer = unambiguous(mileageValues);
  return {category, number:unambiguous(numbers), date, expiresAt:date && expiresAt && expiresAt < date ? null : expiresAt,
    amountRon,
    ...(vatRon !== null && amountRon !== null && vatRon<=amountRon ? {vatRon}: {}),
    ...(fuel && liters !== null && liters > 0 && liters <= 2500 ? {liters} : {}),
    ...((fuel || service || category === 'Evidență kilometraj') && odometer !== null && odometer <= 9_999_999 ? {odometer} : {})};
}
