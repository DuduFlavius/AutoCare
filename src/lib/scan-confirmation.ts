import { and, eq, inArray, sql } from 'drizzle-orm';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { db } from './db';
import * as schema from './schema';
import { AppError, detectMime, limits, premium } from './service';
import { recordInput } from './validation';
import {premiumScanCategories} from './scan-fields';
import {scanProvenanceKey,unchangedOcrFields} from './scan-provenance';

export async function validateScanFile(bytes: Buffer) {
  if (!bytes.length || bytes.length > 2 * 1024 * 1024) throw new AppError(400, 'Încarcă un document de maximum 2 MB.');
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
export async function confirmAutoDocument(uid: string, input: unknown, original: {name: string; bytes: Buffer}, proof?:unknown) {
  if (!await premium(uid)) throw new AppError(403, 'Premium necesar.');
  const record = recordInput.parse(input);
  if (record.kind !== 'document') throw new AppError(400, 'Alege tipul documentului.');
  const mime = await validateScanFile(original.bytes);
  const max = (await limits()).maxFiles;
  const data = original.bytes.toString('base64');
  const name = original.name.replace(/[^\p{L}\p{N}._ -]/gu, '_').slice(0, 150) || 'document';
  const category = premiumScanCategories.find(value=>value===record.category);
  const fields = process.env.NEXT_PUBLIC_AUTOCARE_SIGNATURE_232 === '1' && category
    ? unchangedOcrFields(uid,record.vehicleId,original.bytes,{category,number:record.number??null,date:record.date??null,
      expiresAt:record.expiresAt??null,amountRon:record.amountKnown ? record.amountBani/100 : null},proof) : [];
  return db().transaction(async tx => {
    await tx.select({id:schema.user.id}).from(schema.user).where(eq(schema.user.id, uid)).for('update');
    const [vehicle] = await tx.select({id:schema.vehicles.id}).from(schema.vehicles).where(and(
      eq(schema.vehicles.id,record.vehicleId),eq(schema.vehicles.userId,uid),eq(schema.vehicles.archived,false),
    )).for('update');
    if (!vehicle) throw new AppError(404, 'Mașina nu este activă.');
    const [duplicate] = await tx.select({id:schema.files.id}).from(schema.files)
      .innerJoin(schema.records, and(eq(schema.records.id,schema.files.recordId),eq(schema.records.userId,uid),eq(schema.records.vehicleId,vehicle.id)))
      .where(and(eq(schema.files.userId,uid),eq(schema.files.size,original.bytes.length),eq(schema.files.data,data)))
      .limit(1);
    if (duplicate) throw new AppError(409, 'Acest fișier este deja în dosarul mașinii.');
    // Numbered documents with confirmed validity can also match across different photos.
    // Receipt and invoice numbers can repeat across vendors, so retain byte matching for those.
    if (category && ['RCA', 'CASCO', 'ITP', 'Rovinietă'].includes(category) &&
        record.number && record.date && record.expiresAt &&
        (['category', 'number', 'date', 'expiresAt'] as const).every(field => fields.includes(field))) {
      const candidates = await tx.select({id:schema.records.id}).from(schema.records).where(and(
        eq(schema.records.userId,uid),eq(schema.records.vehicleId,vehicle.id),eq(schema.records.kind,'document'),
        eq(schema.records.revision,1),eq(schema.records.cancelled,false),eq(schema.records.category,category),
        eq(schema.records.number,record.number),eq(schema.records.date,record.date),eq(schema.records.expiresAt,record.expiresAt),
      ));
      if (candidates.length) {
        const provenance = await tx.select({value:schema.settings.value}).from(schema.settings)
          .where(inArray(schema.settings.key,candidates.map(candidate => scanProvenanceKey(uid,candidate.id))));
        if (provenance.some(({value}) => Array.isArray(value) &&
            ['category', 'number', 'date', 'expiresAt'].every(field => value.includes(field)))) {
          throw new AppError(409, 'Acest document scanat este deja în dosarul mașinii.');
        }
      }
    }
    const [{count}] = await tx.select({count:sql<number>`count(*)::int`}).from(schema.files).where(eq(schema.files.userId,uid));
    if (count >= max) throw new AppError(403, `Limita este ${max} atașamente.`);
    const id = crypto.randomUUID();
    await tx.insert(schema.records).values({...record,id,userId:uid,amountBani:record.amountKnown ? record.amountBani : 0});
    await tx.insert(schema.files).values({id:crypto.randomUUID(),userId:uid,recordId:id,name,mime,data,size:original.bytes.length});
    if (fields.length) await tx.insert(schema.settings).values({key:scanProvenanceKey(uid,id),value:fields});
    return {id};
  });
}
