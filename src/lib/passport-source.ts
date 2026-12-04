import type { ShareSnapshot } from './mechanic-shares';
export function passportSource(row:ShareSnapshot['records'][number],en:boolean) {
  if(!row.ocrFields)return null;
  const t=(ro:string,english:string)=>en?english:ro;
  const labels={category:t('tip','type'),date:t('dată','date'),amountRon:t('cost','cost'),number:t('număr','number'),expiresAt:t('expirare','expiry')};
  const source=row.ocrFields.length ? t('OCR confirmat de proprietar: ','OCR reviewed by owner: ')+row.ocrFields.map(field=>labels[field]).join(', ')
    : t('Date declarate de proprietar','Owner-provided data');
  return source+(row.hasAttachment ? t(' · document atașat',' · supporting file attached'):'');
}
