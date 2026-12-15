import {z} from 'zod';

const base64 = /^[A-Za-z0-9+/]+={0,2}$/;
const photoSchema = z.object({
  mime: z.enum(['image/jpeg', 'image/png']),
  bytes: z.string().max(960000).regex(base64),
}).strict();
export const incidentSchema = z.object({
  vehicleId: z.string().uuid().or(z.literal('')),
  occurredAt: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/),
  location: z.string().trim().max(250).optional(),
  parties: z.string().trim().max(700).optional(),
  insurance: z.string().trim().max(500).optional(),
  notes: z.string().trim().min(1).max(4000),
  photos: z.array(photoSchema).max(2),
}).strict();
export const encryptedVaultSchema = z.object({
  version: z.literal(1),
  salt: z.string().regex(base64).length(24),
  iv: z.string().regex(base64).length(16),
  ciphertext: z.string().max(2650000).regex(base64),
}).strict();
export const vaultKey = (uid: string) => 'signature27-vault:' + uid;
export type Incident = z.infer<typeof incidentSchema>;
export type EncryptedVault = z.infer<typeof encryptedVaultSchema>;

export function encodeBytes(buffer: ArrayBuffer) {
  const bytes = new Uint8Array(buffer);
  let text = '';
  for (let offset = 0; offset < bytes.length; offset += 16384) {
    text += String.fromCharCode(...bytes.subarray(offset, offset + 16384));
  }
  return btoa(text);
}

export function decodeBytes(value: string) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}

async function deriveKey(password: string, salt: Uint8Array<ArrayBuffer>) {
  const secret = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256'}, secret, {
    name: 'AES-GCM', length: 256,
  }, false, ['encrypt', 'decrypt']);
}

export async function encryptIncident(incident: Incident, password: string, accountId: string): Promise<EncryptedVault> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt);
  const bytes = new TextEncoder().encode(JSON.stringify(incidentSchema.parse(incident)));
  const ciphertext = await crypto.subtle.encrypt({
    name: 'AES-GCM', iv, additionalData: new TextEncoder().encode(accountId),
  }, key, bytes);
  return {version: 1, salt: encodeBytes(salt.buffer), iv: encodeBytes(iv.buffer), ciphertext: encodeBytes(ciphertext)};
}

export async function decryptIncident(value: unknown, password: string, accountId: string) {
  const envelope = encryptedVaultSchema.parse(value);
  const key = await deriveKey(password, decodeBytes(envelope.salt));
  const plain = await crypto.subtle.decrypt({
    name: 'AES-GCM', iv: decodeBytes(envelope.iv), additionalData: new TextEncoder().encode(accountId),
  }, key, decodeBytes(envelope.ciphertext));
  return incidentSchema.parse(JSON.parse(new TextDecoder().decode(plain)));
}
