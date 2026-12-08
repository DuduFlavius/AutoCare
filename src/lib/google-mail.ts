import { googleMailQaRecipient } from './google-mail-origin';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  hkdfSync,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import { and, eq, sql } from 'drizzle-orm';
import { db } from './db';
import * as s from './schema';
import { requireFounder } from './founder';
import { AppError } from './service';
import { origin } from './config';
import { safeSystemMailLog } from './mail-log';
import { automationState } from './mail-automation';
import { renderEmail, type EmailContent } from './email-templates';

export const GOOGLE_MAIL_SCOPE = 'https://www.googleapis.com/auth/gmail.send';
export function googleMailCallback() { return new URL('/api/v1/mail/google/callback', origin()).href; }
const CONNECTION = 'private:google-mail:connection';
const STATE_PREFIX = 'private:google-mail:state:';
const COOKIE = '__Host-autocare-mail-oauth';
const AAD = Buffer.from('autocare/google-mail/v1');
type Pending = {
  state: string;
  verifier: string;
  browser: string;
  session: string;
  expires: number;
};
type Connection = {
  refresh: string;
  from: string;
  client: string;
  connectedAt: string;
  testedAt: string | null;
};

function config() {
  const client = process.env.GOOGLE_MAIL_CLIENT_ID;
  const secret = process.env.GOOGLE_MAIL_CLIENT_SECRET;
  const from = process.env.GOOGLE_MAIL_FROM?.trim().toLowerCase();
  const redirect = process.env.GOOGLE_MAIL_REDIRECT_URI;
  if (
    !client ||
    !secret ||
    redirect !== googleMailCallback() ||
    !from ||
    !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@gmail\.com$/.test(from)
  )
    throw new AppError(503, 'Configurarea Gmail este incompletă.');
  encryptionKey();
  return { client, secret, from, redirect };
}
function encryptionKey() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32)
    throw new AppError(503, 'Criptarea Gmail nu este configurată.');
  return Buffer.from(hkdfSync('sha256', secret, 'autocare-google-mail', 'authorization-v1', 32));
}
function seal(value: unknown) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryptionKey(), iv);
  cipher.setAAD(AAD);
  const data = Buffer.concat([cipher.update(JSON.stringify(value), 'utf8'), cipher.final()]);
  return {
    v: 1,
    iv: iv.toString('base64url'),
    tag: cipher.getAuthTag().toString('base64url'),
    data: data.toString('base64url'),
  };
}
function unseal<T>(value: unknown): T {
  try {
    const v = value as ReturnType<typeof seal>;
    if (v.v !== 1) throw new Error();
    const decipher = createDecipheriv(
      'aes-256-gcm',
      encryptionKey(),
      Buffer.from(v.iv, 'base64url'),
    );
    decipher.setAAD(AAD);
    decipher.setAuthTag(Buffer.from(v.tag, 'base64url'));
    return JSON.parse(
      Buffer.concat([
        decipher.update(Buffer.from(v.data, 'base64url')),
        decipher.final(),
      ]).toString(),
    );
  } catch {
    throw new AppError(503, 'Autorizarea Gmail trebuie reconectată.');
  }
}
const hash = (value: string) => createHash('sha256').update(value).digest('base64url');
function equal(a: string, b: string) {
  const x = Buffer.from(a),
    y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
async function read(key: string) {
  return (await db().select().from(s.settings).where(eq(s.settings.key, key)))[0];
}
async function store(key: string, value: unknown) {
  const encrypted = seal(value);
  await db()
    .insert(s.settings)
    .values({ key, value: encrypted })
    .onConflictDoUpdate({ target: s.settings.key, set: { value: encrypted } });
}
async function connection() {
  const c = config();
  const row = await read(CONNECTION);
  if (!row) throw new AppError(409, 'Conectează mai întâi contul Gmail.');
  const value = unseal<Connection>(row.value);
  if (value.client !== c.client || value.from !== c.from)
    throw new AppError(409, 'Configurația Gmail s-a schimbat. Reconectează contul.');
  return { value, row, c };
}
async function authorizationFailedSince(connectedAt: string) {
  const failed = (await db().select({ at: s.mailDeliveries.attemptedAt }).from(s.mailDeliveries)
    .where(and(eq(s.mailDeliveries.error, 'GMAIL_AUTHORIZATION_FAILED'), sql`${s.mailDeliveries.attemptedAt} >= ${new Date(connectedAt)}`)).limit(1))[0];
  return !!failed;
}
/** Refresh authorization before claiming recipients; this never sends an email. */
export async function verifyGoogleMailAuthorization() {
  const { value } = await connection();
  try { await tokenRequest({ grant_type: 'refresh_token', refresh_token: value.refresh }); }
  catch { throw new AppError(409, 'Gmail nu a autorizat trimiterea. Reconectează Gmail din Mail Center și trimite testul; emailurile destinatarilor nu au fost expediate.'); }
}
export async function googleMailStatus(uid: string) {
  await requireFounder(uid);
  let c;
  try {
    c = config();
  } catch {
    return { configured: false, connected: false, automaticEnabled: false, missing:['GOOGLE_MAIL_CLIENT_ID','GOOGLE_MAIL_CLIENT_SECRET','GOOGLE_MAIL_FROM','GOOGLE_MAIL_REDIRECT_URI'].filter(key=>!process.env[key] || key==='GOOGLE_MAIL_REDIRECT_URI'&&process.env[key]!==googleMailCallback() || key==='GOOGLE_MAIL_FROM'&&!/@gmail\.com$/i.test(process.env[key]??'')), callback:googleMailCallback() };
  }
  const row = await read(CONNECTION);
  if (!row) return { configured: true, connected: false, from: c.from, automaticEnabled: false };
  try {
    const { value } = await connection();
    if (await authorizationFailedSince(value.connectedAt)) return { configured: true, connected: false, from: c.from, testedAt: null, reconnectRequired: true, automaticEnabled: false, reason: 'GMAIL_AUTHORIZATION_FAILED' };
    return {
      configured: true,
      connected: true,
      from: c.from,
      connectedAt: value.connectedAt,
      testedAt: value.testedAt,
      automaticEnabled: !!value.testedAt && (await automationState()).enabled,
    };
  } catch {
    return {
      configured: true,
      connected: false,
      from: c.from,
      reconnectRequired: true,
      automaticEnabled: false,
    };
  }
}
export async function beginGoogleMail(uid: string, sessionId: string) {
  await requireFounder(uid);
  const c = config();
  const state = randomBytes(32).toString('base64url');
  const browser = randomBytes(32).toString('base64url');
  const verifier = randomBytes(32).toString('base64url');
  await store(STATE_PREFIX + uid, {
    state,
    verifier,
    browser: hash(browser),
    session: hash(sessionId),
    expires: Date.now() + 600000,
  } satisfies Pending);
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search = new URLSearchParams({
    client_id: c.client,
    redirect_uri: c.redirect,
    response_type: 'code',
    scope: GOOGLE_MAIL_SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'false',
    login_hint: c.from,
    state,
    code_challenge: hash(verifier),
    code_challenge_method: 'S256',
  }).toString();
  return {
    url: url.toString(),
    cookie: `${COOKIE}=${browser}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=600`,
  };
}
export const clearGoogleMailCookie = `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
async function tokenRequest(fields: Record<string, string>) {
  const c = config();
  try {
    const response = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...fields, client_id: c.client, client_secret: c.secret }),
      signal: AbortSignal.timeout(12000),
      redirect: 'error',
      cache: 'no-store',
    });
    if (!response.ok) throw new Error();
    const value = await response.json();
    if (typeof value.access_token !== 'string' || value.token_type?.toLowerCase() !== 'bearer')
      throw new Error();
    if (typeof value.scope === 'string' && value.scope.trim() !== GOOGLE_MAIL_SCOPE)
      throw new Error();
    return value as { access_token: string; refresh_token?: string; scope?: string };
  } catch {
    throw new AppError(
      502,
      'Google nu a putut autoriza trimiterea. Reconectează contul și reîncearcă.',
    );
  }
}
export async function completeGoogleMail(uid: string, sessionId: string, req: Request) {
  await requireFounder(uid);
  const c = config();
  const row = await read(STATE_PREFIX + uid);
  if (!row) throw new AppError(400, 'Conectarea Gmail a expirat.');
  const pending = unseal<Pending>(row.value);
  const params = new URL(req.url).searchParams;
  const cookie =
    (req.headers.get('cookie') || '')
      .split(';')
      .map((x) => x.trim())
      .find((x) => x.startsWith(COOKIE + '='))
      ?.slice(COOKIE.length + 1) || '';
  if (
    pending.expires < Date.now() ||
    !equal(pending.state, params.get('state') || '') ||
    !equal(pending.session, hash(sessionId)) ||
    !equal(pending.browser, hash(cookie))
  )
    throw new AppError(400, 'Conectare Gmail invalidă sau expirată.');
  // Compare-and-delete makes the callback single-use, including concurrent requests.
  const consumed = await db()
    .delete(s.settings)
    .where(and(eq(s.settings.key, row.key), eq(s.settings.value, row.value)))
    .returning();
  if (!consumed.length || params.has('error'))
    throw new AppError(400, 'Conectarea Gmail nu a fost finalizată.');
  const code = params.get('code');
  if (!code || code.length > 4096) throw new AppError(400, 'Răspuns Google invalid.');
  const tokens = await tokenRequest({
    code,
    code_verifier: pending.verifier,
    redirect_uri: c.redirect,
    grant_type: 'authorization_code',
  });
  if (!tokens.refresh_token || tokens.scope !== GOOGLE_MAIL_SCOPE)
    throw new AppError(
      400,
      'Acordă permisiunea de trimitere și accesul offline, apoi reconectează Gmail.',
    );
  await store(CONNECTION, {
    refresh: tokens.refresh_token,
    from: c.from,
    client: c.client,
    connectedAt: new Date().toISOString(),
    testedAt: null,
  } satisfies Connection);
  // Access tokens are intentionally never persisted.
}
export async function testGoogleMail(uid: string) {
  await requireFounder(uid);
  const { value, row, c } = await connection();
  const to = process.env.VERCEL_ENV === 'preview' ? googleMailQaRecipient() : c.from;
  if (!to) throw new AppError(403, 'Destinatarul Gmail QA nu este autorizat.');
  const key = `google-mail-test:${uid}:${Math.floor(Date.now() / 60000)}`;
  const limit = (
    await db()
      .insert(s.requestLimits)
      .values({ key, window: new Date() })
      .onConflictDoUpdate({
        target: s.requestLimits.key,
        set: { count: sql`${s.requestLimits.count}+1` },
      })
      .returning()
  )[0];
  if (limit.count > 1) throw new AppError(429, 'Poți trimite un singur email de test pe minut.');
  try {
    const providerId = await deliverGoogleMail(to, renderEmail('gmail_test'), 'test-' + key);
    await safeSystemMailLog(uid, 'gmail_test', key, to, 'accepted', providerId);
  } catch (e) {
    await safeSystemMailLog(
      uid,
      'gmail_test',
      key,
      to,
      e instanceof GoogleDeliveryError ? e.deliveryStatus : 'unknown',
      undefined,
      e instanceof GoogleDeliveryError ? e.code : 'GMAIL_DELIVERY_UNCONFIRMED',
    );
    throw new AppError(
      502,
      e instanceof GoogleDeliveryError
        ? `Testul Gmail a eșuat: ${e.code}. Verifică autorizarea contului Gmail și încearcă din nou.`
        : 'Emailul de test nu a putut fi confirmat. Verifică autorizarea și Inbox înainte de reîncercare.',
    );
  }
  const testedAt = new Date().toISOString();
  const updated = await db()
    .update(s.settings)
    .set({ value: seal({ ...value, testedAt }) })
    .where(and(eq(s.settings.key, row.key), eq(s.settings.value, row.value)))
    .returning({key:s.settings.key});
  if (!updated.length) throw new AppError(409, 'Gmail a acceptat testul, dar conexiunea s-a schimbat între timp. Reîncarcă starea și testează conexiunea curentă.');
  return { ok: true, to, testedAt, automaticEnabled: (await automationState()).enabled };
}
export async function disconnectGoogleMail(uid: string) {
  await requireFounder(uid);
  await db().delete(s.settings).where(eq(s.settings.key, CONNECTION));
  await db()
    .delete(s.settings)
    .where(eq(s.settings.key, STATE_PREFIX + uid));
  return { ok: true };
}

export class GoogleDeliveryError extends Error {
  constructor(
    public deliveryStatus: 'failed' | 'unknown',
    public code: string,
  ) {
    super(code);
  }
}
export async function gmailReady() {
  const { value } = await connection();
  return !!value.testedAt && !(await authorizationFailedSince(value.connectedAt));
}
export async function sendGoogleMail(to: string, content: EmailContent, deliveryId: string) {
  if (process.env.VERCEL_ENV === 'preview')
    throw new GoogleDeliveryError('failed', 'GMAIL_PREVIEW_MANUAL_TEST_ONLY');
  return deliverGoogleMail(to, content, deliveryId);
}

async function deliverGoogleMail(to: string, content: EmailContent, deliveryId: string) {
  const { value, c } = await connection();
  if (!/^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(to) || /[\r\n]/.test(to + content.subject))
    throw new GoogleDeliveryError('failed', 'INVALID_EMAIL_HEADERS');
  let tokens;
  try {
    tokens = await tokenRequest({ grant_type: 'refresh_token', refresh_token: value.refresh });
  } catch {
    throw new GoogleDeliveryError('failed', 'GMAIL_AUTHORIZATION_FAILED');
  }
  const boundary = 'autocare_' + randomBytes(16).toString('hex');
  const encode = (text: string) =>
    Buffer.from(text)
      .toString('base64')
      .match(/.{1,76}/g)
      ?.join('\r\n') || '';
  const message = [
    `From: AutoCare <${c.from}>`,
    `To: ${to}`,
    `Subject: =?UTF-8?B?${Buffer.from(content.subject).toString('base64')}?=`,
    `Message-ID: <${hash(deliveryId)}@${new URL(origin()).hostname}>`,
    ...(content.unsubscribeUrl ? [
      `List-Unsubscribe: <${content.unsubscribeUrl}>`,
      'List-Unsubscribe-Post: List-Unsubscribe=One-Click',
    ] : []),
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    encode(content.text),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    encode(content.html),
    `--${boundary}--`,
    '',
  ].join('\r\n');
  try {
    const response = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/${encodeURIComponent(c.from)}/messages/send`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokens.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ raw: Buffer.from(message).toString('base64url') }),
        signal: AbortSignal.timeout(12000),
        redirect: 'error',
        cache: 'no-store',
      },
    );
    if (!response.ok)
      throw new GoogleDeliveryError(
        response.status >= 400 && response.status < 500 ? 'failed' : 'unknown',
        `GMAIL_HTTP_${response.status}`,
      );
    const out = await response.json();
    if (typeof out.id !== 'string')
      throw new GoogleDeliveryError('unknown', 'GMAIL_RESPONSE_UNCONFIRMED');
    return out.id as string;
  } catch (e) {
    if (e instanceof GoogleDeliveryError) throw e;
    throw new GoogleDeliveryError('unknown', 'GMAIL_DELIVERY_UNCONFIRMED');
  }
}
