export const standardScanCategories = ['RCA', 'ITP', 'Rovinietă', 'CASCO', 'Talon', 'Alt document'] as const;
export const premiumScanCategories = [...standardScanCategories, 'CIV', 'Bon fiscal', 'Factură'] as const;

export type ScanFields = {
  category: typeof premiumScanCategories[number];
  number: string | null;
  date: string | null;
  expiresAt: string | null;
  amountRon: number | null;
};

const normalize = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').toUpperCase();
function readDate(label: RegExp, lines: string[]) {
  const match = lines.find(line => label.test(line))?.match(/\b(?:(\d{4})[./-](\d{2})[./-](\d{2})|(\d{2})[./-](\d{2})[./-](\d{4}))\b/);
  if (!match) return null;
  const iso = match[1] ? [match[1], match[2], match[3]].join('-') : [match[6], match[5], match[4]].join('-');
  const date = new Date(iso + 'T12:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === iso ? iso : null;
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
  const category = types.find(([, pattern]) => pattern.test(heading))?.[0] ?? 'Alt document';
  const date = readDate(/^(?:(?:DATA )?(?:EMITERII|EMITERE|FACTURII|BONULUI)|ISSUE DATE|INVOICE DATE|DATE OF ISSUE|DATA(?=\s*:))\b/, lines);
  const expiresAt = readDate(/^(?:DATA EXPIRARII|EXPIRARE|VALABIL PANA LA|EXPIRY DATE|VALID UNTIL)\b/, lines);
  const numbers = lines.flatMap(line => line.match(/^(?:(?:NR\.?|NUMAR)(?: (?:DOCUMENT|FACTURA|BON|POLITA))?|(?:INVOICE|RECEIPT|POLICY) (?:NO\.?|NUMBER))\s*[:#-]?\s*(?=[A-Z0-9/-]*\d)([A-Z0-9][A-Z0-9/-]{1,39})$/)?.[1] ?? []);
  const amounts = lines.flatMap(line => {
    const value = line.match(/^(?:TOTAL(?: DE PLATA)?|SUMA DE PLATA|AMOUNT DUE|GRAND TOTAL|COST DOCUMENT)\s*[:=]?\s*((?:\d{1,3}(?:[. ,]\d{3})+|\d+)[.,]\d{2})\s*(?:RON|LEI)$/)?.[1];
    return value ? [Number(value.slice(0, -3).replace(/[. ,]/g, '') + '.' + value.slice(-2))] : [];
  });
  const unambiguous = <T>(values: T[]) => new Set(values).size === 1 ? values[0] : null;
  const amountRon = unambiguous(amounts);
  return {category, number:unambiguous(numbers), date, expiresAt:date && expiresAt && expiresAt < date ? null : expiresAt,
    amountRon:amountRon !== null && amountRon <= 1_000_000 ? amountRon : null};
}
