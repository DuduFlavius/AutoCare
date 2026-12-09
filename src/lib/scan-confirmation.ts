import { localScanEnabled } from '@/lib/premium-release-flags';
import {writeFuelFill} from './fuel-log';
import {localDate} from './config';
import { and, desc, eq, sql } from 'drizzle-orm';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { db } from './db';
import * as schema from './schema';
import { AppError, detectMime, limits, ownedVehicle, premium, profile } from './service';
import { recordInput } from './validation';
import {premiumScanCategories, scanFileLimit} from './scan-fields';
import {scanProvenanceKey,unchangedOcrFields} from './scan-provenance';

export async function validateScanFile(bytes: Buffer) {
  const maxBytes = scanFileLimit(localScanEnabled());
  if (!bytes.length || bytes.length > maxBytes)
    throw new AppError(400, `Încarcă un document de maximum ${maxBytes / 1024 ** 2} MB.`);
  const mime = detectMime(bytes);
  if (mime === 'application/pdf') {
    const pdf = await PDFDocument.load(bytes).catch(() => null);
    if (!pdf || pdf.getPageCount() < 1 || pdf.getPageCount() > 6)
      throw new AppError(400, 'Încarcă un PDF valid, neprotejat, cu maximum 6 pagini.');
  } else {
    const metadata = await sharp(bytes, {limitInputPixels: 24_000_000}).metadata().catch(() => null);
    if (!metadata?.width || !metadata.height || metadata.width * metadata.height > 24_000_000 ||
        (mime === 'image/png' ? metadata.format !== 'png' : metadata.format !== 'jpeg'))
      throw new AppError(400, 'Încarcă o imagine JPEG sau PNG validă.');
  }
  return mime;
}

/** Persist the reviewed fields and original bytes together. A failed attachment cannot leave an orphan record. */
export async function confirmAutoDocument(uid: string, input: unknown, original: {name: string; bytes: Buffer}, proof?:unknown, confirmed?:{kind?: 'document'|'fuel'|'service'|'odometer'; liters?:number; odometer?:number; vatRon?:number}) {
  if (!await premium(uid)) throw new AppError(403, 'Premium necesar.');
  const record = recordInput.parse(input);
  const kind = confirmed?.kind ?? 'document';
  const odometer = confirmed?.odometer;
  const liters = confirmed?.liters;
  const vat = confirmed?.vatRon;
  const vatBani = vat === undefined ? undefined : Math.round(vat*100);
  if (vatBani !== undefined && (!Number.isSafeInteger(vatBani) || vatBani<0 || !record.amountKnown || vatBani>record.amountBani))
    throw new AppError(400, 'Confirmă TVA-ul în RON, fără să depășească totalul.');
  const appendVat=(parts:string|null|undefined)=>{
    const original=(parts??'').split('\n').filter(line=>!line.startsWith('AutoCareScannedVat:')).join('\n').trim();
    return vatBani===undefined ? original || null : [original,'AutoCareScannedVat:'+vatBani].filter(Boolean).join('\n');
  };
  if (kind === 'fuel' && (record.category !== 'Bon combustibil' || !record.date || !record.amountKnown ||
      liters === undefined || !Number.isFinite(liters) || liters <= 0 || liters > 2500))
    throw new AppError(400, 'Confirmă data, costul și litrii alimentării.');
  if (kind === 'service' && (record.category !== 'Factură service' || !record.date || !record.amountKnown))
    throw new AppError(400, 'Confirmă data și costul intervenției.');
  if (kind === 'odometer' && (record.category !== 'Evidență kilometraj' || odometer === undefined ||
      !Number.isSafeInteger(odometer) || odometer < 0 || odometer > 9_999_999))
    throw new AppError(400, 'Confirmă kilometrajul fotografiat.');
  if (odometer !== undefined && (!Number.isSafeInteger(odometer) || odometer < 0 || odometer > 9_999_999))
    throw new AppError(400, 'Kilometraj invalid.');
  const timezone = kind === 'document' ? 'UTC' : (await profile(uid)).timezone;
  const today = localDate(new Date(), timezone);
  if (kind !== 'document' && record.date && record.date > today) throw new AppError(400, 'Data nu poate fi în viitor.');
  if (record.kind !== 'document') throw new AppError(400, 'Alege tipul documentului.');
  const mime = await validateScanFile(original.bytes);
  const max = (await limits()).maxFiles;
  const data = original.bytes.toString('base64');
  const name = original.name.replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 150) || 'document';
  const category = premiumScanCategories.find(value=>value===record.category);
  const fields = localScanEnabled() && category
    ? unchangedOcrFields(uid,record.vehicleId,original.bytes,{category,number:record.number??null,date:record.date??null,
      expiresAt:record.expiresAt??null,amountRon:record.amountKnown ? record.amountBani/100 : null},proof) : [];
  return db().transaction(async tx => {
    await tx.select({id:schema.user.id}).from(schema.user).where(eq(schema.user.id, uid)).for('update');
    const [vehicle] = await tx.select({id:schema.vehicles.id,odometer:schema.vehicles.odometer}).from(schema.vehicles).where(and(
      eq(schema.vehicles.id,record.vehicleId),eq(schema.vehicles.userId,uid),eq(schema.vehicles.archived,false),
    )).for('update');
    if (!vehicle) throw new AppError(404, 'Mașina nu este activă.');
    const [duplicate] = await tx.select({id:schema.files.id}).from(schema.files)
      .innerJoin(schema.records, and(eq(schema.records.id,schema.files.recordId),eq(schema.records.userId,uid),eq(schema.records.vehicleId,vehicle.id)))
      .where(and(eq(schema.files.userId,uid),eq(schema.files.size,original.bytes.length),eq(schema.files.data,data)))
      .limit(1);
    if (duplicate) throw new AppError(409, 'Acest fișier este deja în dosarul mașinii.');
    const [{count}] = await tx.select({count:sql<number>`count(*)::int`}).from(schema.files).where(eq(schema.files.userId,uid));
    if (count >= max) throw new AppError(403, `Limita este ${max} atașamente.`);
    const id = crypto.randomUUID();
    if (kind === 'odometer') {
      const currentKm = odometer!;
      const date = record.date || today;
      const [previous] = await tx.select().from(schema.mileageReadings).where(and(
        eq(schema.mileageReadings.vehicleId,vehicle.id), eq(schema.mileageReadings.userId,uid),
      )).orderBy(desc(schema.mileageReadings.recordedAt)).limit(1);
      const previousDay = previous && localDate(previous.recordedAt,timezone);
      if (currentKm < vehicle.odometer || previousDay && date < previousDay)
        throw new AppError(400, 'Citirea confirmată nu poate preceda ultima citire validată.');
      if (currentKm !== previous?.odometer || date !== previousDay) {
        const previousTime = previous && previousDay === date ? previous.recordedAt.getTime() : 0;
        const recordedAt = new Date(Math.max(date === today ? Date.now() : Date.parse(date+'T12:00:00Z'), previousTime+1));
        await tx.insert(schema.mileageReadings).values({id:crypto.randomUUID(),userId:uid,vehicleId:vehicle.id,
          odometer:currentKm,recordedAt,source:'manual'});
      }
      await tx.update(schema.vehicles).set({odometer:currentKm}).where(and(eq(schema.vehicles.id,vehicle.id),eq(schema.vehicles.userId,uid)));
    }
    await tx.insert(schema.records).values({...record,id,userId:uid,parts:appendVat(record.parts),amountBani:record.amountKnown ? record.amountBani : 0,
      ...(kind === 'fuel' ? {kind:'expense',category:'Combustibil',odometer:odometer??null,
        parts:appendVat(writeFuelFill('',{liters:liters!,full:false}))} : kind === 'service' ? {kind:'service',category:'Service',odometer:odometer??null} : kind === 'odometer' ? {odometer:odometer!,date:record.date||today} : {}),
    });
    await tx.insert(schema.files).values({id:crypto.randomUUID(),userId:uid,recordId:id,name,mime,data,size:original.bytes.length});
    await tx.insert(schema.settings).values({key:scanHistoryKey(uid,id),value:true});
    if (fields.length) await tx.insert(schema.settings).values({key:scanProvenanceKey(uid,id),value:fields});
    return {id};
  });
}


const scanHistoryKey=(uid:string,id:string)=>'scan-history:'+uid+':'+id;

export async function recentAutoScans(uid:string,vehicleId:string){
  if(!await premium(uid))throw new AppError(403,'Premium necesar.');
  const vehicle=await ownedVehicle(uid,vehicleId);
  if(vehicle.archived)throw new AppError(404,'Mașina nu este activă.');
  return db().select({id:schema.records.id,title:schema.records.title,date:schema.records.createdAt}).from(schema.records)
    .where(and(eq(schema.records.userId,uid),eq(schema.records.vehicleId,vehicleId),eq(schema.records.cancelled,false),
      sql`exists (select 1 from ${schema.settings} where ${schema.settings.key} in
        (${scanHistoryKey(uid,'')} || ${schema.records.id}, ${scanProvenanceKey(uid,'')} || ${schema.records.id}))`))
    .orderBy(desc(schema.records.createdAt),desc(schema.records.id)).limit(12);
}
