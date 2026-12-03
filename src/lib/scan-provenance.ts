import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import type { ScanFields } from './scan-fields';

export const scannedFieldNames = ['category','number','date','expiresAt','amountRon'] as const;
export type ScannedFieldName = typeof scannedFieldNames[number];
export const scanProvenanceKey = (uid:string,id:string)=>'scan-provenance:'+uid+':'+id;
const hash = (bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const signature = (uid:string,vehicleId:string,file:Buffer,payload:string,secret:string)=>
  createHmac('sha256',secret).update(JSON.stringify(['autocare-ocr-v1',uid,vehicleId,hash(file),payload])).digest();

export function issueScanProof(uid:string,vehicleId:string,file:Buffer,fields:ScanFields,now=Date.now()) {
  const secret=process.env.BETTER_AUTH_SECRET;
  if (!secret) return undefined;
  const payload=Buffer.from(JSON.stringify({expires:now+30*60_000,fields})).toString('base64url');
  return payload+'.'+signature(uid,vehicleId,file,payload,secret).toString('base64url');
}

export function unchangedOcrFields(uid:string,vehicleId:string,file:Buffer,reviewed:ScanFields,proof:unknown,now=Date.now()):ScannedFieldName[] {
  const secret=process.env.BETTER_AUTH_SECRET;
  if (!secret || typeof proof!=='string' || proof.length>1500 || !/^[\w-]+\.[\w-]{43}$/.test(proof)) return [];
  const [payload,mac]=proof.split('.');
  const actual=Buffer.from(mac,'base64url');
  if (actual.length!==32 || !timingSafeEqual(actual,signature(uid,vehicleId,file,payload,secret))) return [];
  const value=JSON.parse(Buffer.from(payload,'base64url').toString('utf8')) as {expires:number;fields:ScanFields};
  if (value.expires<=now) return [];
  return scannedFieldNames.filter(key=>reviewed[key]!==null && reviewed[key]===value.fields[key] &&
    (key!=='category' || reviewed.category!=='Alt document'));
}
