process.env.AUTOCARE_REQUIRE_EMAIL_VERIFICATION = 'true';
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';
import Stripe from 'stripe';
import webpush from 'web-push';
import { GET as logoGET } from '../src/app/start/route';
import { Webhook } from 'svix';
import { migrate } from '../scripts/migrate';
import { db, closeLocalDb } from '../src/lib/db';
import * as s from '../src/lib/schema';
import * as svc from '../src/lib/service';
import { date } from '../src/lib/validation';
import { daysRemaining, documentStatus } from '../src/lib/config';
import { scheduleReminders, deliverReminders } from '../src/lib/reminders';
import { auth } from '../src/lib/auth';
import { GET, POST, PATCH, PUT, DELETE } from '../src/app/api/v1/[...path]/route';
import { processStripeEvent } from '../src/lib/billing';
import { emailWebhook } from '../src/lib/email-events';
process.env.LOCAL_DATABASE_PATH = 'memory';
process.env.BETTER_AUTH_SECRET = 'autocare-test-secret-only-not-for-production-32';
process.env.APP_URL = 'http://localhost:3000';
process.env.RESEND_API_KEY = 'test-placeholder';
process.env.EMAIL_FROM = 'AutoCare <test@example.invalid>';
process.env.STRIPE_SECRET_KEY = 'sk_test_placeholder';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_placeholder';
process.env.STRIPE_MONTHLY_PRICE_ID = 'price_monthly';
const realFetch = globalThis.fetch;
const mail: Array<{ to: string[]; text: string; html: string }> = [];
let requestRadius: string | null = null;
let uid: string, other: string, cookie: string, car: typeof s.vehicles.$inferSelect;
const now = new Date('2030-03-10T10:00:00Z');
async function call(path: string, method = 'GET', body?: unknown, session = cookie) {
  const req = new Request('http://localhost:3000/api/v1/' + path, {
    method,
    headers: {
      Origin: 'http://localhost:3000',
      Cookie: session || '',
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const handler =
    method === 'POST'
      ? POST
      : method === 'PATCH'
        ? PATCH
        : method === 'PUT'
          ? PUT
          : method === 'DELETE'
            ? DELETE
            : GET;
  return handler(req, { params: Promise.resolve({ path: new URL(req.url).pathname.slice('/api/v1/'.length).split('/') }) });
}
async function authReq(path: string, body?: unknown) {
  return auth().handler(
    new Request('http://localhost:3000/api/auth/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        Origin: 'http://localhost:3000',
        'Content-Type': 'application/json',
        'x-real-ip': '127.0.0.1',
      },
      body: body ? JSON.stringify(body) : undefined,
    }),
  );
}
before(async () => {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    if (String(input) === 'https://api.resend.com/emails') {
      mail.push(JSON.parse(String(init?.body)));
      return Response.json({ id: 'mail-' + mail.length });
    }
    const requestUrl = new URL(String(input));
    if (requestUrl.origin === 'https://photon.komoot.io' && /^\/api\/?$/.test(requestUrl.pathname)) {
      const url = requestUrl;
      assert.equal(url.searchParams.get('q'), 'Calea Șagului 100');
      assert.equal(url.searchParams.get('lat'), '45.72');
      return Response.json({ features: [
        { geometry: { type: 'Point', coordinates: [21.1987, 45.7247] }, properties: { street: 'Calea Șagului', housenumber: '100', city: 'Timișoara' } },
        { geometry: { type: 'Point', coordinates: [200, 45.72] }, properties: { name: 'Invalid place' } },
      ] });
    }
    if (String(input).startsWith('https://routing.openstreetmap.de/routed-car/route/v1/driving/')) {
      const url = new URL(String(input));
      assert.equal(url.searchParams.get('steps'), 'true');
      assert.equal(url.searchParams.get('alternatives'), 'true');
      requestRadius = url.searchParams.get('radiuses');
      const coordinates = [[21.2, 45.7], [21.21, 45.71]];
      const geometry = { coordinates };
      return Response.json({ code: 'Ok', routes: [{
        distance: 1200, duration: 110, geometry, legs: [{ steps: [
          { name: 'Test road', distance: 1200, duration: 110, geometry,
            maneuver: { type: 'depart', modifier: 'straight', location: coordinates[0] } },
        ] }],
      }] });
    }
    throw new Error('Unexpected network request in isolated test');
  }) as typeof fetch;
  await migrate();
});
after(async () => {
  globalThis.fetch = realFetch;
  await closeLocalDb();
});
test('01 Registration, email verification, login, session and wrong password', async () => {
  let r = await authReq('sign-up/email', {
    email: 'alice@example.invalid',
    password: 'correct-test-password-123',
    name: 'Alice',
  });
  assert.equal(r.status, 200);
  assert.equal(mail.length, 1);
  r = await authReq('sign-in/email', {
    email: 'alice@example.invalid',
    password: 'correct-test-password-123',
  });
  assert.equal(r.status, 403);
  const otp = mail[0].text.match(/este: (\d{6})/)![1];
  assert.ok(mail[0].html.includes('text/html') || mail[0].html.includes('<!doctype html>'));
  assert.ok(mail[0].html.includes('Codul tău de verificare'));
  r = await authReq('email-otp/verify-email',{email:'alice@example.invalid',otp});
  assert.ok([200, 302].includes(r.status));
  r = await authReq('sign-in/email', {
    email: 'alice@example.invalid',
    password: 'correct-test-password-123',
  });
  assert.equal(r.status, 200);
  cookie = r.headers
    .getSetCookie()
    .map((x) => x.split(';')[0])
    .join('; ');
  assert.ok(cookie);
  uid = (await db().select().from(s.user).where(eq(s.user.email, 'alice@example.invalid')))[0].id;
  other = crypto.randomUUID();
  await db()
    .insert(s.user)
    .values({ id: other, name: 'Bob', email: 'bob@example.invalid', emailVerified: true });
  r = await call('dashboard');
  assert.equal(r.status, 200);
  r = await call('dashboard', 'GET', undefined, '');
  assert.equal(r.status, 401);
  r = await authReq('sign-in/email', {
    email: 'alice@example.invalid',
    password: 'incorrect-password',
  });
  assert.equal(r.status, 401);
});
test('browser navigation endpoints require authentication, validate input and return actual provider results',async()=>{
 requestRadius=null;
 for(const route of ['smartdrive/destinations','smartdrive/directions'])assert.equal((await call(route,'POST',{},'')).status,401);
 const search=await call('smartdrive/destinations','POST',{query:'Calea Șagului 100',latitude:45.72,longitude:21.2});
 assert.equal(search.status,200);
 const destinations=await search.json();
 assert.equal(destinations.length,1);
 assert.equal(destinations[0].name,'Calea Șagului 100');
 const response=await call('smartdrive/directions','POST',{start:{latitude:45.7,longitude:21.2},end:{latitude:45.71,longitude:21.21},accuracy:300});
 assert.equal(response.status,200);assert.equal(response.headers.get('cache-control'),'private, no-store');
 assert.equal((await response.json())[0].distance,1200);assert.equal(requestRadius,'300;250');
 assert.equal((await call('smartdrive/directions','POST',{start:{latitude:200,longitude:21},end:{latitude:45,longitude:21}})).status,400);
});

test('02 Password recovery token is required and can reset a password', async () => {
  let r = await authReq('request-password-reset', {
    email: 'alice@example.invalid',
    redirectTo: 'http://localhost:3000/resetare-parola',
  });
  assert.equal(r.status, 200);
  const reset = mail[mail.length - 1].text.match(
    /http:\/\/localhost:3000\/api\/auth\/reset-password[^\s]+/,
  )![0];
  const token = new URL(reset).pathname.split('/').pop();
  r = await authReq('reset-password', { token, newPassword: 'another-test-password-123' });
  assert.equal(r.status, 200);
  await db().delete(s.rateLimit);
  r = await authReq('sign-in/email', {
    email: 'alice@example.invalid',
    password: 'another-test-password-123',
  });
  assert.equal(r.status, 200);
  cookie = r.headers
    .getSetCookie()
    .map((x) => x.split(';')[0])
    .join('; ');
});
test('03 Car create/edit, free limit including concurrent attempts', async () => {
  const input = {
    brand: 'Dacia',
    model: 'Duster',
    year: 2024,
    plate: 'TM01TEST',
    fuel: 'Benzină',
    odometer: 12000,
  };
  const results = await Promise.allSettled([
    svc.createVehicle(uid, input),
    svc.createVehicle(uid, { ...input, plate: 'TM02TEST' }),
  ]);
  assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
  car = (results.find((r) => r.status === 'fulfilled') as PromiseFulfilledResult<typeof car>).value;
  const edited = await svc.editVehicle(uid, car.id, { ...input, odometer: 15000 });
  assert.equal(edited.odometer, 15000);
  await assert.rejects(
    () => svc.editVehicle(other, car.id, input),
    (e: unknown) => e instanceof svc.AppError && e.status === 404,
  );
});
test('04 Strict expiry validation, all offsets, past date, month and DST/timezones', () => {
  assert.equal(date.safeParse('2030-02-30').success, false);
  assert.equal(date.safeParse('2032-02-29').success, true);
  for (const n of [30, 14, 7, 3, 1, 0, -1]) {
    const target = new Date(now.getTime() + n * 86400000).toISOString().slice(0, 10);
    assert.equal(daysRemaining(target, now), n);
  }
  assert.equal(documentStatus('2030-03-09', now).state, 'expired');
  assert.equal(documentStatus(null, now).state, 'incomplete');
  assert.equal(daysRemaining('2030-04-01', new Date('2030-03-31T00:30Z'), 'Europe/Bucharest'), 1);
  assert.equal(daysRemaining('2030-03-11', new Date('2030-03-10T23:30Z'), 'Europe/Bucharest'), 0);
  assert.equal(daysRemaining('2030-03-11', new Date('2030-03-10T23:30Z'), 'America/New_York'), 1);
});
test('05 Records enforce owner, track changes, and keep expiry incomplete if omitted', async () => {
  const r = await svc.saveRecord(uid, {
    kind: 'document',
    category: 'RCA',
    title: 'RCA',
    vehicleId: car.id,
    expiresAt: '2030-04-09',
  });
  await assert.rejects(() =>
    svc.saveRecord(other, { kind: 'document', category: 'ITP', title: 'ITP', vehicleId: car.id }),
  );
  await svc.saveRecord(
    uid,
    {
      kind: 'document',
      category: 'RCA',
      title: 'RCA nou',
      vehicleId: car.id,
      expiresAt: '2030-04-09',
    },
    r.id,
  );
  assert.equal(
    (await db().select().from(s.recordHistory).where(eq(s.recordHistory.recordId, r.id))).length,
    1,
  );
  const foreign = await call('records/' + r.id, 'PATCH', {
    kind: 'document',
    category: 'RCA',
    title: 'RCA',
    vehicleId: crypto.randomUUID(),
    expiresAt:'2030-04-09',
  });
  assert.equal(foreign.status, 404);
});
test('archived records restore only for their owner, preserve data, and create one audit revision',async()=>{
 const record=await svc.saveRecord(uid,{kind:'expense',category:'Alte cheltuieli',title:'Restorable receipt',vehicleId:car.id,date:'2030-03-01',amountBani:12345,amountKnown:true});
 await svc.archiveRecord(uid,record.id);
 await assert.rejects(()=>svc.restoreRecord(other,record.id));
 await svc.restoreRecord(uid,record.id);
 await svc.restoreRecord(uid,record.id);
 const restored=await svc.ownedRecord(uid,record.id);
 assert.equal(restored.cancelled,false);assert.equal(restored.amountBani,12345);assert.equal(restored.title,record.title);assert.equal(restored.revision,record.revision+2);
 assert.equal((await db().select().from(s.recordHistory).where(eq(s.recordHistory.recordId,record.id))).length,1);
 await svc.archiveRecord(uid,record.id);
});
test('06 Scheduler offsets, date boundary, deduplication and acceptance', async () => {
  await db()
    .insert(s.subscriptions)
    .values({
      userId: uid,
      subscriptionId: 'sub_fixture',
      status: 'active',
      periodEnd: new Date('2031-01-01'),
    });
  await svc.profile(uid);
  await svc.saveProfile(uid, {
    timezone: 'Europe/Bucharest',
    emailEnabled: true,
    pushEnabled: false,
    afterExpiry: false,
    offsets: [30, 14, 7, 3, 1, 0],
    hour: 9,
  });
  for (const n of [30, 14, 7, 3, 1, 0])
    await svc.saveRecord(uid, {
      kind: 'document',
      category: 'ITP',
      title: 'Alert ' + n,
      vehicleId: car.id,
      expiresAt: new Date(now.getTime() + n * 86400000).toISOString().slice(0, 10),
    });
  const count = await scheduleReminders(now);
  assert.ok(count >= 6);
  assert.equal(await scheduleReminders(now), 0);
  const sent = await deliverReminders(now, async (n) => 'provider-' + n.id);
  assert.equal(sent, count);
  assert.equal(
    await deliverReminders(now, async () => {
      throw new Error('Duplicate');
    }),
    0,
  );
});
test('07 Retry is bounded; parallel workers do not double claim; archive suppresses', async () => {
  const r = await svc.saveRecord(uid, {
    kind: 'document',
    category: 'CASCO',
    title: 'Retry',
    vehicleId: car.id,
    expiresAt: '2030-03-10',
  });
  await scheduleReminders(now);
  let attempts = 0;
  const transient = async () => {
    attempts++;
    throw new Error('EMAIL_PROVIDER_503');
  };
  await deliverReminders(now, transient);
  assert.equal(attempts, 1);
  await deliverReminders(now, transient);
  assert.equal(attempts, 1);
  for (const delta of [3, 8, 17])
    await deliverReminders(new Date(now.getTime() + delta * 60000), transient);
  const n = (
    await db().select().from(s.notifications).where(eq(s.notifications.recordId, r.id))
  ).find(row=>row.channel==='email')!;
  assert.equal(n.status, 'failed');
  assert.equal(n.attempts, 4);
  await deliverReminders(new Date(now.getTime() + 35 * 60000), transient);
  assert.equal(attempts, 4);
  const archived = await svc.saveRecord(uid, {
    kind: 'document',
    category: 'ITP',
    title: 'Archived',
    vehicleId: car.id,
    expiresAt: '2030-03-10',
  });
  await scheduleReminders(now);
  await svc.archiveRecord(uid, archived.id);
  let delivered = 0;
  await Promise.all([
    deliverReminders(now, async () => {
      delivered++;
      return 'ok';
    }),
    deliverReminders(now, async () => {
      delivered++;
      return 'ok';
    }),
  ]);
  assert.equal(delivered, 0);
});
test('08 Mileage uses manual odometer and timezone/hour preferences are respected', async () => {
  await svc.saveRecord(uid, {
    kind: 'service',
    category: 'Ulei',
    title: 'Ulei',
    vehicleId: car.id,
    nextKm: 14000,
  });
  const n = await scheduleReminders(now);
  assert.equal(n, 1);
  const km = (await db().select().from(s.notifications).where(eq(s.notifications.offset, 'km')))[0];
  assert.ok(km.message.includes('Ai atins 14000 km'));
  await svc.saveProfile(uid, {
    timezone: 'America/New_York',
    emailEnabled: true,
    pushEnabled: false,
    afterExpiry: false,
    offsets: [30, 14, 7, 3, 1, 0],
    hour: 23,
  });
  assert.equal(await scheduleReminders(new Date('2030-03-10T12:00Z')), 0);
});
test('09 Private attachment authentication, ownership, MIME and size checks', async () => {
  const r = await svc.saveRecord(uid, {
    kind: 'document',
    category: 'ITP',
    title: 'Fișier',
    vehicleId: car.id,
  });
  const upload = { uploadId: crypto.randomUUID(), name: 'test.pdf', bytes: Buffer.from('%PDF-1.4 test-only') };
  const file = await svc.uploadFile(uid, r.id, upload);
  assert.equal(file.id, upload.uploadId);
  assert.equal((await svc.uploadFile(uid, r.id, upload)).id, file.id);
  await assert.rejects(() => svc.uploadFile(uid, r.id, { ...upload, name: 'different.pdf' }), { status: 409 });
  assert.equal((await svc.getFile(uid, file.id)).name, 'test.pdf');
  await assert.rejects(() => svc.getFile(other, file.id));
  assert.throws(() => svc.detectMime(Buffer.from('<script>alert(1)</script>')));
  await assert.rejects(() =>
    svc.uploadFile(uid, r.id, { name: 'big.pdf', bytes: Buffer.alloc(2097153) }),
  );
  const response = await call('files/' + file.id);
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-disposition') || '', /attachment/);
  assert.equal((await call('files/' + file.id, 'GET', undefined, '')).status, 401);
});
test('10 Cost aggregation is exact and CSV mitigates formula injection', () => {
  const rows = [
    { amountBani: 10001, category: 'Ulei', date: '2030-03-01', odometer: 1000, vehicleId: 'a' },
    { amountBani: 999, category: 'Ulei', date: '2030-03-10', odometer: 2000, vehicleId: 'a' },
    { amountBani: 500, category: 'Taxe', date: '2029-03-01', odometer: null, vehicleId: 'a' },
  ];
  const total = svc.summarize(rows, 2030, '2030-03');
  assert.equal(total.annualBani, 11000);
  assert.equal(total.monthBani, 11000);
  assert.equal(total.costPerKm, 0.11);
  assert.match(svc.csv([{ title: '=1+1', note: 'a"b' }]), /'=1\+1/);
  assert.match(svc.csv([{ a: 'a"b' }]), /a""b/);
});
test('11 Cryptographic Stripe signatures, idempotency, failed payments and cancellation', async () => {
  const client = new Stripe('sk_test_placeholder');
  const sub = {
    id: 'sub_test',
    metadata: { userId: uid },
    customer: 'cus_test',
    status: 'active',
    cancel_at_period_end: false,
    latest_invoice: { id: 'in_test', status: 'paid' },
    items: {
      data: [
        {
          price: { id: 'price_monthly' },
          current_period_end: Math.floor(Date.now() / 1000) + 86400,
        },
      ],
    },
  };
  const fake = { subscriptions: { retrieve: async () => sub } } as unknown as Stripe;
  const event = {
    id: 'evt_valid',
    type: 'customer.subscription.updated',
    livemode: false,
    data: { object: { id: sub.id } },
  } as Stripe.Event;
  const raw = JSON.stringify(event),
    signature = client.webhooks.generateTestHeaderString({
      payload: raw,
      secret: process.env.STRIPE_WEBHOOK_SECRET!,
    });
  const verified = client.webhooks.constructEvent(
    raw,
    signature,
    process.env.STRIPE_WEBHOOK_SECRET!,
  );
  await processStripeEvent(verified, fake);
  assert.equal(await svc.premium(uid), true);
  assert.deepEqual(await processStripeEvent(verified, fake), { duplicate: true });
  assert.throws(() =>
    client.webhooks.constructEvent(raw + ' ', signature, process.env.STRIPE_WEBHOOK_SECRET!),
  );
  sub.status = 'past_due';
  await processStripeEvent({ ...event, id: 'evt_failed' }, fake);
  assert.equal(await svc.premium(uid), false);
  sub.status = 'canceled';
  await processStripeEvent({ ...event, id: 'evt_canceled' }, fake);
  assert.equal(
    (await db().select().from(s.subscriptions).where(eq(s.subscriptions.userId, uid)))[0].status,
    'canceled',
  );
  assert.equal((await call('billing/webhook', 'POST', event)).status, 400);
});
test('12 Server gates exports, plan upgrades and preferences; GDPR JSON remains free', async () => {
  const response = await GET(
    new Request('http://localhost:3000/api/v1/export?format=json', { headers: { Cookie: cookie } }),
    { params: Promise.resolve({ path: ['export'] }) },
  );
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.user.email, 'alice@example.invalid');
  assert.ok(result.attachments[0].data);
  await assert.rejects(() =>
    svc.saveProfile(uid, {
      timezone: 'Europe/Bucharest',
      emailEnabled: true,
      pushEnabled: false,
      afterExpiry: true,
      offsets: [14],
      hour: 9,
    }),
  );
  assert.equal(
    (
      await GET(
        new Request('http://localhost:3000/api/v1/export?format=pdf', {
          headers: { Cookie: cookie },
        }),
        { params: Promise.resolve({ path: ['export'] }) },
      )
    ).status,
    403,
  );
  await db()
    .update(s.subscriptions)
    .set({ status: 'active', periodEnd: new Date(Date.now() + 86400000) })
    .where(eq(s.subscriptions.userId, uid));
  const pdf = await GET(
    new Request('http://localhost:3000/api/v1/export?format=pdf', { headers: { Cookie: cookie } }),
    { params: Promise.resolve({ path: ['export'] }) },
  );
  assert.equal(pdf.status, 200);
  assert.equal(
    Buffer.from(await pdf.arrayBuffer())
      .subarray(0, 5)
      .toString(),
    '%PDF-',
  );
});
test('13 Server role checks and CSRF reject privilege escalation and foreign origins', async () => {
  assert.equal((await call('admin')).status, 403);
  const req = new Request('http://localhost:3000/api/v1/vehicles', {
    method: 'POST',
    headers: {
      Cookie: cookie,
      Origin: 'https://attacker.invalid',
      'Content-Type': 'application/json',
    },
    body: '{}',
  });
  assert.equal((await POST(req, { params: Promise.resolve({ path: ['vehicles'] }) })).status, 403);
  await db().update(s.profiles).set({ role: 'admin' }).where(eq(s.profiles.userId, uid));
  assert.equal((await call('admin')).status, 200);
  assert.equal((await call('admin/limits', 'PUT', { premiumCars: 4, maxFiles: 20 })).status, 403);
  process.env.AUTOCARE_FOUNDER_USER_ID = uid;
  assert.equal((await call('admin/limits', 'PUT', { premiumCars: 4, maxFiles: 20 })).status, 200);
  delete process.env.AUTOCARE_FOUNDER_USER_ID;
  assert.equal((await db().select().from(s.audit)).length, 1);
});
test('An old account workspace request is rejected when the session belongs to another account', async () => {
  const req = new Request('http://localhost:3000/api/v1/support/chat', { headers: { Cookie: cookie, 'X-AutoCare-Account': other } });
  const result = await GET(req, { params: Promise.resolve({ path: ['support','chat'] }) });
  assert.equal(result.status, 409);
  assert.deepEqual(await result.json(), {error:'SESSION_CHANGED'});
});
test('14 Verified delivery callback is distinct from provider acceptance', async () => {
  const n = (
    await db().select().from(s.notifications).where(eq(s.notifications.status, 'accepted'))
  )[0];
  assert.ok(n);
  const secret = 'whsec_' + Buffer.from('test-webhook-secret').toString('base64');
  process.env.RESEND_WEBHOOK_SECRET = secret;
  const wh = new Webhook(secret);
  const payload = JSON.stringify({ type: 'email.delivered', data: { email_id: n.providerId } });
  const id = 'msg_test',
    time = new Date();
  const signature = wh.sign(id, time, payload);
  await emailWebhook(
    payload,
    new Headers({
      'svix-id': id,
      'svix-timestamp': String(Math.floor(time.getTime() / 1000)),
      'svix-signature': signature,
    }),
  );
  assert.equal(
    (await db().select().from(s.notifications).where(eq(s.notifications.id, n.id)))[0].status,
    'delivered',
  );
  await assert.rejects(() => emailWebhook(payload, new Headers()));
});
test('15 Account data cascade removes files and records from active database', async () => {
  const id = crypto.randomUUID();
  await db()
    .insert(s.user)
    .values({ id, name: 'Delete', email: 'delete@example.invalid', emailVerified: true });
  const v = await svc.createVehicle(id, {
    brand: 'Test',
    model: 'Test',
    year: 2020,
    plate: 'TMDEL',
    fuel: 'Diesel',
    odometer: 0,
  });
  const r = await svc.saveRecord(id, {
    vehicleId: v.id,
    kind: 'document',
    category: 'ITP',
    title: 'Delete',
  });
  await svc.uploadFile(id, r.id, { name: 'a.pdf', bytes: Buffer.from('%PDF-1.4') });
  await db().delete(s.user).where(eq(s.user.id, id));
  assert.equal((await db().select().from(s.files).where(eq(s.files.userId, id))).length, 0);
  assert.equal((await db().select().from(s.records).where(eq(s.records.userId, id))).length, 0);
});
test('vehicle onboarding stores optional documents and rejects duplicate identifiers', async () => {
  const id = crypto.randomUUID();
  await db().insert(s.user).values({id,name:'Garage fixture',email:'garage-onboarding@example.invalid',emailVerified:true});
  const input={brand:'Dacia',model:'Logan',year:2022,plate:'TM 43 TEST',vin:'UU1LSDABH12345678',fuel:'Benzină',odometer:100};
  const vehicle=await svc.createVehicle(id,{...input,documents:[{category:'ITP',expiresAt:'2027-09-01'}]});
  const documents=await db().select().from(s.records).where(eq(s.records.vehicleId,vehicle.id));
  assert.deepEqual(documents.map(({userId,kind,category,expiresAt})=>({userId,kind,category,expiresAt})),[
    {userId:id,kind:'document',category:'ITP',expiresAt:'2027-09-01'},
  ]);
  await assert.rejects(()=>svc.createVehicle(id,{...input,plate:'tm43test',vin:null}),{status:409});
  await assert.rejects(()=>svc.createVehicle(id,{...input,plate:'TM44TEST'}),{status:409});
  await db().insert(s.premiumGrants).values({id:crypto.randomUUID(),userId:id,note:'Garage test fixture'});
  const noVin = await svc.createVehicle(id,{...input,plate:'TM44TEST',vin:null});
  await svc.createVehicle(id,{...input,plate:'TM45TEST',vin:null});
  await assert.rejects(()=>svc.editVehicle(id,noVin.id,{...input,plate:'TM44TEST'}),{status:409});
  assert.equal((await svc.editVehicle(id,vehicle.id,{...input,vin:input.vin.toLowerCase()})).vin,input.vin);
  await assert.rejects(() => svc.createVehicle(id, { ...input, plate:'QA SPACE', vin:' uu1 lsdabh12345678 ' }), { status:409 });

  for (let count = 2; count < 100; count++) {
    const row = await svc.createVehicle(id, { ...input, plate:'QA NO VIN '+count, vin:count % 2 ? '' : null });
    assert.equal(row.vin,null);
  }
  const fleet = await db().select().from(s.vehicles).where(eq(s.vehicles.userId, id));
  assert.equal(fleet.filter(row => row.vin === null).length,100);

  const sameVin = await Promise.allSettled(['QA VIN1','QA VIN2'].map(plate =>
    svc.createVehicle(id, { ...input, plate, vin:'WBA3A51010F123456' }),
  ));
  assert.equal(sameVin.filter(result => result.status === 'fulfilled').length,1);
  assert.equal(sameVin.filter(result => result.status === 'rejected' && result.reason.status === 409).length,1);
  await assert.rejects(
    () => db().insert(s.vehicles).values({ ...input, id:crypto.randomUUID(), userId:id, plate:'INDEX', vin:' uu1lsdab h12345678 ' }),
    error => (error as { cause?: { constraint?: string } }).cause?.constraint === 'vehicle_owner_normalized_vin',
  );
  const withoutVin = await svc.editVehicle(id,vehicle.id,{...input,vin:' '});
  assert.equal(withoutVin.vin,null);
  assert.equal((await db().select().from(s.records).where(eq(s.records.vehicleId,vehicle.id)))[0].id,documents[0].id);
});
test('16 Vehicle photos stay private and reject document files', async () => {
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    Buffer.from('test-image-fixture'),
  ]);
  await svc.uploadVehiclePhoto(uid, car.id, png);
  assert.equal((await call('vehicles/' + car.id + '/photo')).status, 200);
  assert.equal((await call('vehicles/' + car.id + '/photo', 'GET', undefined, '')).status, 401);
  await assert.rejects(() => svc.uploadVehiclePhoto(other, car.id, png));
  await assert.rejects(() => svc.uploadVehiclePhoto(uid, car.id, Buffer.from('%PDF-1.4')));
});
test('17 Full refund of latest invoice revokes Premium and stale subscription events cannot restore it', async () => {
  const sub = {
    id: 'sub_test',
    metadata: { userId: uid },
    customer: 'cus_test',
    status: 'active',
    cancel_at_period_end: false,
    latest_invoice: { id: 'in_current', status: 'paid' },
    items: {
      data: [
        {
          price: { id: 'price_monthly' },
          current_period_end: Math.floor(Date.now() / 1000) + 86400,
        },
      ],
    },
  };
  const fake = {
    subscriptions: { retrieve: async () => sub },
    invoicePayments: { list: async () => ({ data: [{ invoice: 'in_current' }] }) },
    invoices: {
      retrieve: async () => ({
        id: 'in_current',
        amount_paid: 1499,
        currency: 'ron',
        status: 'paid',
        parent: { subscription_details: { subscription: 'sub_test' } },
      }),
    },
  } as unknown as Stripe;
  const event = {
    id: 'evt_refund',
    livemode: false,
    type: 'charge.refunded',
    data: { object: { id: 'ch_refund', refunded: true, payment_intent: 'pi_test' } },
  } as Stripe.Event;
  await processStripeEvent(event, fake);
  assert.equal(await svc.premium(uid), false);
  await processStripeEvent(
    {
      ...event,
      id: 'evt_late_sub',
      type: 'customer.subscription.updated',
      data: { object: { id: 'sub_test' } },
    } as Stripe.Event,
    fake,
  );
  assert.equal(await svc.premium(uid), false);
  sub.latest_invoice = { id: 'in_renewed', status: 'paid' };
  await processStripeEvent(
    {
      ...event,
      id: 'evt_renewed',
      type: 'customer.subscription.updated',
      data: { object: { id: 'sub_test' } },
    } as Stripe.Event,
    fake,
  );
  assert.equal(await svc.premium(uid), true);
});
test('18 Free plan cannot receive advanced statistics or gain Premium from checkout URL', async () => {
  await db().update(s.subscriptions).set({ status: 'free' }).where(eq(s.subscriptions.userId, uid));
  const d = await svc.dashboard(uid);
  assert.equal(d.premium, false);
  assert.deepEqual(d.summary.monthly, []);
  assert.deepEqual(d.summary.categories, {});
  const r = await GET(
    new Request('http://localhost:3000/api/v1/dashboard?paid=true&premium=true', {
      headers: { Cookie: cookie },
    }),
    { params: Promise.resolve({ path: ['dashboard'] }) },
  );
  assert.equal((await r.json()).premium, false);
});
test('19 Scheduler is protected; push rejects arbitrary endpoints; body limits apply without Content-Length', async () => {
  assert.equal((await call('jobs/reminders')).status, 401);
  assert.equal(
    (
      await call('push', 'POST', {
        endpoint: 'https://127.0.0.1/internal',
        keys: { p256dh: 'abc', auth: 'abc' },
      })
    ).status,
    400,
  );
  const request = new Request('http://localhost:3000/api/v1/support', {
    method: 'POST',
    headers: {
      Origin: 'http://localhost:3000',
      Cookie: cookie,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ message: 'x'.repeat(70000) }),
  });
  assert.equal(
    (await POST(request, { params: Promise.resolve({ path: ['support'] }) })).status,
    413,
  );
});
test('19a Push test is authenticated, sends only to the current user and reports provider errors', async () => {
  assert.equal((await call('push/test', 'POST', {}, '')).status, 401);
  const keys = webpush.generateVAPIDKeys();
  process.env.VAPID_PUBLIC_KEY = keys.publicKey;
  process.env.VAPID_PRIVATE_KEY = keys.privateKey;
  process.env.VAPID_SUBJECT = 'https://autocare-garaj.vercel.app/contact';
  await db()
    .insert(s.pushes)
    .values([
      {
        id: crypto.randomUUID(),
        userId: uid,
        endpoint: 'https://fcm.googleapis.com/fcm/send/own',
        keys: { auth: 'fixture', p256dh: 'fixture' },
      },
      {
        id: crypto.randomUUID(),
        userId: other,
        endpoint: 'https://fcm.googleapis.com/fcm/send/foreign',
        keys: { auth: 'fixture', p256dh: 'fixture' },
      },
    ]);
  const original = webpush.sendNotification;
  const sent: string[] = [];
  try {
    webpush.sendNotification = (async (subscription, payload) => {
      sent.push(subscription.endpoint);
      assert.match(String(payload), /Notificări activate/);
      return { statusCode: 201, body: '', headers: {} };
    }) as typeof original;
    assert.equal((await call('push/test', 'POST', {})).status, 200);
    assert.deepEqual(sent, ['https://fcm.googleapis.com/fcm/send/own']);
    webpush.sendNotification = (async () => {
      throw new Error('provider unavailable');
    }) as typeof original;
    assert.notEqual((await call('push/test', 'POST', {})).status, 200);
  } finally {
    webpush.sendNotification = original;
    await db().delete(s.pushes);
  }
});
test('19b Disconnecting browser push preserves other devices and accounts', async () => {
  const endpoint = (device: string) => 'https://fcm.googleapis.com/fcm/send/disconnect-' + device;
  const devices = [
    { userId: uid, endpoint: endpoint('current') },
    { userId: uid, endpoint: endpoint('spare') },
    { userId: other, endpoint: endpoint('other-account') },
  ];
  await db().insert(s.pushes).values(devices.map(device => ({
    ...device,
    id: crypto.randomUUID(),
    keys: { auth: 'fixture', p256dh: 'fixture' },
  })));
  try {
    assert.equal((await call('push/device', 'DELETE', { endpoint: endpoint('spare') }, '')).status, 401);
    for (const device of ['other-account', 'current', 'current']) {
      assert.equal((await call('push/device', 'DELETE', { endpoint: endpoint(device) })).status, 200);
    }
    const current = await db().select().from(s.pushes);
    assert.deepEqual(
      current.map(row => row.endpoint).sort(),
      [endpoint('other-account'), endpoint('spare')],
    );
  } finally {
    await db().delete(s.pushes);
  }
});
test('19aa Founder team API rejects anonymous users and authenticated clients', async () => {
  assert.equal(
    (
      await call(
        'founder/team',
        'POST',
        { email: 'bob@example.invalid', role: 'admin', confirm: true },
        '',
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await call('founder/team', 'POST', {
        email: 'bob@example.invalid',
        role: 'admin',
        confirm: true,
      })
    ).status,
    403,
  );
});
test('Mail Center API rejects anonymous users, clients and foreign origins; Founder can preview and save safely', async () => {
  await db().update(s.profiles).set({ role: 'user' }).where(eq(s.profiles.userId, uid));
  for (const route of ['founder/mail', 'founder/mail/campaigns/nonexistent']) {
    assert.equal((await call(route, 'GET', undefined, '')).status, 401);
    assert.equal((await call(route)).status, 403);
  }
  for (const route of ['founder/mail/preview', 'founder/mail/campaigns', 'founder/mail/approve'])
    assert.equal((await call(route, 'POST', {})).status, 403);
  const original = process.env.AUTOCARE_FOUNDER_USER_ID;
  process.env.AUTOCARE_FOUNDER_USER_ID = uid;
  try {
    const preview = await call('founder/mail/preview', 'POST', {
      template: 'welcome',
      name: 'Alice',
    });
    assert.equal(preview.status, 200);
    const content = await preview.json();
    assert.match(content.html, /Salut, Alice/);
    const id = crypto.randomUUID();
    const input = {
      id,
      template: 'administrative',
      category: 'transactional',
      subject: 'Actualizare pentru cont',
      message: 'O informație administrativă pentru contul tău.',
      ctaLabel: 'Deschide contul',
      ctaPath: '/cont',
      recipients: [uid],
    };
    assert.equal((await call('founder/mail/campaigns', 'POST', input)).status, 200);
    assert.equal((await call('founder/mail/campaigns', 'POST', input)).status, 200);
    assert.equal((await call('founder/mail/campaigns/' + id)).status, 200);
    assert.notEqual((await call('founder/mail/campaigns/' + id + '/send', 'POST', {})).status, 200);
    const foreign = await POST(
      new Request('http://localhost:3000/api/v1/founder/mail/preview', {
        method: 'POST',
        headers: {
          Origin: 'https://example.invalid',
          Cookie: cookie,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ template: 'welcome' }),
      }),
      { params: Promise.resolve({ path: ['founder', 'mail', 'preview'] }) },
    );
    assert.equal(foreign.status, 403);
    assert.equal(
      (await call('communication-preferences', 'PUT', { transactional: false, promotional: false }))
        .status,
      200,
    );
    const prefs = await (await call('communication-preferences')).json();
    assert.deepEqual(prefs, { transactional: false, promotional: false,
      categories:{releases:false,news:false,maintenance:true,documents:true,monthly:false,tips:false,offers:false},
    });
    const rows = await db().select().from(s.mailCampaigns);
    assert.ok(!JSON.stringify(rows).includes('token='));
  } finally {
    await db().update(s.profiles).set({ role: 'admin' }).where(eq(s.profiles.userId, uid));
    if (original) process.env.AUTOCARE_FOUNDER_USER_ID = original;
    else delete process.env.AUTOCARE_FOUNDER_USER_ID;
  }
});
test('19b Logo resolves a verified session without exposing data; anonymous stays public', async () => {
  const logged = await logoGET(
    new Request('http://localhost:3000/start', { headers: { Cookie: cookie } }),
  );
  assert.equal(logged.status, 307);
  assert.equal(logged.headers.get('location'), '/cont?tab=Dashboard');
  assert.equal(logged.headers.get('cache-control'), 'private, no-store');
  const anonymous = await logoGET(new Request('http://localhost:3000/start'));
  assert.equal(anonymous.headers.get('location'), '/');
  assert.equal((await call('dashboard', 'GET', undefined, '')).status, 401);
  assert.equal((await call('dashboard')).status, 200);
  assert.equal((await call('dashboard')).status, 200);
});
test('20 Logout revokes session on server', async () => {
  const r = await auth().handler(
    new Request('http://localhost:3000/api/auth/sign-out', {
      method: 'POST',
      headers: {
        Cookie: cookie,
        Origin: 'http://localhost:3000',
        'Content-Type': 'application/json',
      },
      body: '{}',
    }),
  );
  assert.equal(r.status, 200);
  assert.equal((await call('dashboard')).status, 401);
  assert.equal(
    (
      await logoGET(new Request('http://localhost:3000/start', { headers: { Cookie: cookie } }))
    ).headers.get('location'),
    '/',
  );
});
test('21 Account deletion requires email identity confirmation and invalidates the account only after the final link', async () => {
  await db().delete(s.rateLimit);
  let r = await authReq('sign-up/email', {
    email: 'remove@example.invalid',
    name: 'Removal',
    password: 'remove-test-password-123',
  });
  assert.equal(r.status, 200);
  await authReq('email-otp/verify-email',{email:'remove@example.invalid',otp:mail.at(-1)!.text.match(/este: (\d{6})/)![1]});
  r = await authReq('sign-in/email', {
    email: 'remove@example.invalid',
    password: 'remove-test-password-123',
  });
  assert.equal(r.status, 200);
  const cookies = r.headers
    .getSetCookie()
    .map((x) => x.split(';')[0])
    .join('; ');
  const u = (await db().select().from(s.user).where(eq(s.user.email, 'remove@example.invalid')))[0];
  await db()
    .insert(s.subscriptions)
    .values({
      userId: u.id,
      subscriptionId: 'sub_delete',
      status: 'active',
      periodEnd: new Date(Date.now() + 86400000),
    });
  r = await auth().handler(
    new Request('http://localhost:3000/api/auth/delete-user', {
      method: 'POST',
      headers: {
        Origin: 'http://localhost:3000',
        Cookie: cookies,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ password: 'remove-test-password-123' }),
    }),
  );
  assert.equal(r.status, 200);
  assert.equal((await db().select().from(s.user).where(eq(s.user.id,u.id))).length,1);
  assert.equal((await db().select().from(s.subscriptions).where(eq(s.subscriptions.userId,u.id)))[0].status,'active');
  await db()
    .update(s.subscriptions)
    .set({ status: 'canceled' })
    .where(eq(s.subscriptions.userId, u.id));
  r = await call(
    'account',
    'DELETE',
    { confirm: 'ȘTERGE', password: 'remove-test-password-123' },
    cookies,
  );
  assert.equal(r.status, 200);
  assert.equal((await db().select().from(s.user).where(eq(s.user.id,u.id))).length,1);
  const deletionURL=mail.at(-1)!.text.match(/http:\/\/localhost:3000\/api\/auth\/delete-user\/callback[^\s]+/)![0];
  const missingSession=await auth().handler(new Request(deletionURL));
  assert.ok(missingSession.status>=300);
  const confirmed=await auth().handler(new Request(deletionURL,{headers:{Cookie:cookies}}));
  assert.ok([200,302].includes(confirmed.status));
  assert.equal((await db().select().from(s.user).where(eq(s.user.id, u.id))).length, 0);
  const replay=await auth().handler(new Request(deletionURL,{headers:{Cookie:cookies}}));
  assert.ok(replay.status>=300);
});

test('SmartDrive: refresh session after password/session lifecycle tests', async () => {
  await db().delete(s.rateLimit);
  const response = await authReq('sign-in/email', {
    email: 'alice@example.invalid',
    password: 'another-test-password-123',
  });
  assert.equal(response.status, 200);
  cookie = response.headers
    .getSetCookie()
    .map((x) => x.split(';')[0])
    .join('; ');
  assert.ok(cookie);
  assert.equal((await call('dashboard')).status, 200);
});
test('SmartDrive: manual readings persist, reject regressions, and isolate owner', async () => {
  const id = car.id;
  const start = (await db().select().from(s.vehicles).where(eq(s.vehicles.id, id)))[0].odometer;
  let r = await call('smartdrive/vehicles/' + id + '/readings', 'GET', undefined, '');
  assert.equal(r.status, 401, 'missing session');
  r = await call('smartdrive/vehicles/' + id + '/readings', 'POST', { odometer: start + 100 });
  assert.equal(r.status, 201);
  const saved = await r.json();
  assert.equal(saved.reading.source, 'manual');
  assert.equal(saved.vehicle.odometer, start + 100);
  const future=await call('smartdrive/vehicles/' + id + '/readings','POST',{odometer:start+101,date:'2099-01-01'});
  assert.equal(future.status,400,'future readings rejected');
  const invalidDate=await call('smartdrive/vehicles/' + id + '/readings','POST',{odometer:start+101,date:'2026-02-30'});
  assert.equal(invalidDate.status,400,'invalid calendar dates rejected');
  r = await call('smartdrive/vehicles/' + id + '/readings', 'POST', { odometer: start + 100 });
  assert.equal(r.status, 201, 'equal odometer is an allowed repeated reading');
  r = await call('smartdrive/vehicles/' + id + '/readings', 'POST', { odometer: start });
  assert.equal(r.status, 400, 'odometer regression rejected');
  r = await call('smartdrive/vehicles/' + id + '/readings', 'POST', { odometer: -1 });
  assert.equal(r.status, 400);
  r = await call('smartdrive/vehicles/' + id + '/readings');
  assert.equal(r.status, 200);
  const rows = await r.json();
  assert.equal(rows.filter((row: {odometer:number})=>row.odometer===start+100).length, 1, 'same-day retries must not duplicate readings');
  const corrected=await call('smartdrive/vehicles/'+id+'/readings','PATCH',{
    id:saved.reading.id,previous:start+100,odometer:start+99,reason:'Citire verificată pe bord',
  });
  assert.equal(corrected.status,200);
  const history=await (await call('smartdrive/vehicles/'+id+'/readings?history=full')).json();
  assert.equal(history[0].odometer,start+99);
  assert.equal(history[0].corrected,true);
  const correction=(await db().select().from(s.mileageReadingCorrections).where(eq(s.mileageReadingCorrections.readingId,saved.reading.id)))[0];
  assert.equal(correction.previousOdometer,start+100);
  const mileagePdf=await call('smartdrive/vehicles/'+id+'/readings?format=pdf');
  assert.equal(mileagePdf.status,200);
  assert.equal(mileagePdf.headers.get('content-type'),'application/pdf');
  assert.ok(
    rows.every(
      (x: { userId: string; vehicleId: string }) => x.userId === uid && x.vehicleId === id,
    ),
  );
  assert.equal(
    (await db().select().from(s.vehicles).where(eq(s.vehicles.id, id)))[0].odometer,
    start + 99,
  );
  const foreignId = crypto.randomUUID();
  await db().insert(s.vehicles).values({
    id: foreignId,
    userId: other,
    brand: 'Test',
    model: 'Isolated',
    year: 2022,
    plate: 'OTHERTEST',
    fuel: 'Benzină',
    odometer: 500,
  });
  for (const method of ['GET', 'POST']) {
    const resp = await call(
      'smartdrive/vehicles/' + foreignId + '/readings',
      method,
      method === 'POST' ? { odometer: 600 } : undefined,
    );
    assert.equal(resp.status, 404, 'foreign vehicle must be invisible');
  }
  assert.equal(
    (await db().select().from(s.mileageReadings).where(eq(s.mileageReadings.vehicleId, foreignId)))
      .length,
    0,
  );
  // Bypass the API intentionally: PostgreSQL must reject mismatched owner/vehicle pairs.
  await assert.rejects(
    db().insert(s.mileageReadings).values({
      id: crypto.randomUUID(),
      userId: uid,
      vehicleId: foreignId,
      odometer: 600,
      source: 'manual',
    }),
  );
  await assert.rejects(
    db()
      .insert(s.gpsTrips)
      .values({
        id: crypto.randomUUID(),
        userId: uid,
        vehicleId: foreignId,
        distanceMeters: 100,
        durationSeconds: 20,
        startedAt: new Date('2030-03-10T10:00:00Z'),
        endedAt: new Date('2030-03-10T10:00:20Z'),
      }),
  );
  assert.equal(
    (await db().select().from(s.gpsTrips).where(eq(s.gpsTrips.vehicleId, foreignId))).length,
    0,
  );
});
test('SmartDrive: GPS trips validate payload and never modify dashboard odometer', async () => {
  const id = car.id;
  const initial = (await db().select().from(s.vehicles).where(eq(s.vehicles.id, id)))[0].odometer;
  const startedAt = '2020-03-10T10:00:00.000Z',
    endedAt = '2020-03-10T10:10:00.000Z';
  const route = 'smartdrive/vehicles/' + id + '/trips';
  const valid = { distanceMeters: 3200, durationSeconds: 600, startedAt, endedAt };
  let r = await call(route, 'POST', valid);
  assert.equal(r.status, 201);
  const trip = await r.json();
  assert.equal(trip.distanceMeters, 3200);
  assert.equal(trip.durationSeconds, 600);
  for (const invalid of [
    { ...valid, distanceMeters: -1 },
    { ...valid, distanceMeters: 3000000 },
    { ...valid, distanceMeters: 50000, durationSeconds: 600 },
    { ...valid, durationSeconds: -10 },
    { ...valid, endedAt: '2020-03-10T09:00:00.000Z' },
    { ...valid, durationSeconds: 200 },
    { ...valid, startedAt: 'not-a-date' },
  ]) {
    r = await call(route, 'POST', invalid);
    assert.equal(r.status, 400, JSON.stringify(invalid));
  }
  r = await call(route);
  assert.equal(r.status, 200);
  assert.ok((await r.json()).some((x: { id: string }) => x.id === trip.id));
  assert.equal(
    (await db().select().from(s.vehicles).where(eq(s.vehicles.id, id)))[0].odometer,
    initial,
  );
  r = await call(route, 'GET', undefined, '');
  assert.equal(r.status, 401);
});
test('SmartDrive history filters by date in the account timezone and rejects malformed pagination', async () => {
  const route = 'smartdrive/vehicles/' + car.id + '/trips';
  const sameDay = await call(route + '?date=2020-03-10');
  assert.equal(sameDay.status, 200);
  assert.equal((await sameDay.json())[0].distanceMeters, 3200);
  assert.deepEqual(await (await call(route + '?date=2020-03-11')).json(), []);
  assert.deepEqual(await (await call(route + '?page=1')).json(), []);
  assert.equal((await call(route + '?date=2020-02-30')).status, 400);
  assert.equal((await call(route + '?page=-1')).status, 400);
});

test('SmartDrive trip statistics aggregate saved trips by vehicle and date', async () => {
  const route = 'smartdrive/vehicles/' + car.id + '/trip-stats';
  assert.deepEqual(await (await call(route + '?date=2020-03-10')).json(), { count: 1, meters: 3200, seconds: 600 });
  assert.deepEqual(await (await call(route + '?date=2020-03-11')).json(), { count: 0, meters: 0, seconds: 0 });
  assert.equal((await call(route, 'GET', undefined, '')).status, 401);
});

test('AutoCare Maps requires a session and rejects invalid area and category inputs', async () => {
  const path = 'smartdrive/auto-points';
  assert.equal((await call(path, 'POST', { latitude: 45, longitude: 21, category: 'fuel' }, '')).status, 401);
  assert.equal((await call(path, 'POST', { latitude: 91, longitude: 21, category: 'fuel' })).status, 400);
  assert.equal((await call(path, 'POST', { latitude: 45, longitude: 21, category: 'invalid' })).status, 400);
});

test('SmartDrive: explicit sync is atomic, idempotent, carries sub-km distance and preserves interventions', async () => {
  const id=car.id, route='smartdrive/vehicles/'+id+'/trips';
  const initial=(await db().select().from(s.vehicles).where(eq(s.vehicles.id,id)))[0].odometer;
  const records=await db().select().from(s.records).where(eq(s.records.vehicleId,id));
  const valid={id:crypto.randomUUID(),syncMileage:true,expectedOdometer:initial,distanceMeters:1600,durationSeconds:600,startedAt:'2020-03-10T10:00:00.000Z',endedAt:'2020-03-10T10:10:00.000Z'};
  assert.equal((await call(route,'POST',valid)).status,201);
  assert.equal((await call(route,'POST',valid)).status,201);
  assert.equal((await db().select().from(s.vehicles).where(eq(s.vehicles.id,id)))[0].odometer,initial+1);
  const count=(await db().select().from(s.gpsTrips).where(eq(s.gpsTrips.vehicleId,id))).length;
  assert.equal((await call(route,'POST',{...valid,id:crypto.randomUUID()})).status,409);
  assert.equal((await db().select().from(s.gpsTrips).where(eq(s.gpsTrips.vehicleId,id))).length,count);
  assert.equal((await call(route,'POST',{...valid,id:crypto.randomUUID(),expectedOdometer:initial+1,distanceMeters:600})).status,201);
  assert.equal((await db().select().from(s.vehicles).where(eq(s.vehicles.id,id)))[0].odometer,initial+2);
  assert.deepEqual(await db().select().from(s.records).where(eq(s.records.vehicleId,id)),records);
});
test('SmartDrive: automatic trip batches commit once, preserve service records and stop on mileage conflicts',async()=>{
 const id=car.id,route='smartdrive/vehicles/'+id+'/trip-batch';
 const initial=(await db().select().from(s.vehicles).where(eq(s.vehicles.id,id)))[0].odometer;
 const beforeTrips=await db().select().from(s.gpsTrips).where(eq(s.gpsTrips.vehicleId,id));
 const carry=beforeTrips.filter(t=>t.source==='browser-gps-synced').reduce((n,t)=>n+t.distanceMeters,0)%1000;
 const records=await db().select().from(s.records).where(eq(s.records.vehicleId,id));
 const trip={id:crypto.randomUUID(),distanceMeters:1500,durationSeconds:600,startedAt:'2020-03-11T10:00:00.000Z',endedAt:'2020-03-11T10:10:00.000Z'};
 const input={expectedOdometer:initial,trips:[trip,{...trip,id:crypto.randomUUID(),distanceMeters:800,startedAt:'2020-03-12T10:00:00.000Z',endedAt:'2020-03-12T10:10:00.000Z'}]};
 assert.equal((await call(route,'POST',input)).status,201);
 assert.equal((await call(route,'POST',input)).status,201);
 assert.equal((await db().select().from(s.vehicles).where(eq(s.vehicles.id,id)))[0].odometer,initial+Math.floor((carry+2300)/1000));
 const count=(await db().select().from(s.gpsTrips).where(eq(s.gpsTrips.vehicleId,id))).length;
 assert.equal(count,beforeTrips.length+2);
 assert.equal((await call(route,'POST',{...input,trips:[{...trip,id:crypto.randomUUID()}]})).status,409);
 assert.equal((await db().select().from(s.gpsTrips).where(eq(s.gpsTrips.vehicleId,id))).length,count);
 assert.equal((await call(route,'POST',{...input,syncMileage:false,trips:[{...trip,id:crypto.randomUUID()}]})).status,201);
 assert.equal((await db().select().from(s.vehicles).where(eq(s.vehicles.id,id)))[0].odometer,initial+Math.floor((carry+2300)/1000));
 assert.deepEqual(await db().select().from(s.records).where(eq(s.records.vehicleId,id)),records);
 assert.equal((await call(route,'POST',input,'')).status,401);
});
test('SmartDrive: reminder preferences validate frequency and persist', async () => {
  let r = await call('smartdrive/preferences');
  assert.equal(r.status, 200);
  r = await call('smartdrive/preferences', 'PUT', { frequencyDays: 3, enabled: true });
  assert.equal(r.status, 200);
  r = await call('smartdrive/preferences');
  assert.equal((await r.json()).frequencyDays, 3);
  for (const frequencyDays of [0, 91, 2.5, '3']) {
    r = await call('smartdrive/preferences', 'PUT', { frequencyDays, enabled: true });
    assert.equal(r.status, 400);
  }
  r = await call('smartdrive/preferences', 'PUT', { frequencyDays: 7, enabled: false });
  assert.equal(r.status, 200);
  r = await call('smartdrive/preferences');
  assert.deepEqual({ frequencyDays: (await r.json()).frequencyDays }, { frequencyDays: 7 });
});

 test('SmartDrive paused session saves active time and synchronizes mileage exactly once',async()=>{
 const before=(await db().select().from(s.vehicles).where(eq(s.vehicles.id,car.id)))[0].odometer;
 const route='smartdrive/vehicles/'+car.id+'/trips';
 const payload={id:crypto.randomUUID(),syncMileage:true,expectedOdometer:before,distanceMeters:1500,durationSeconds:300,pausedSeconds:300,startedAt:'2020-03-15T10:00:00.000Z',endedAt:'2020-03-15T10:10:00.000Z'};
 const first=await call(route,'POST',payload);assert.equal(first.status,201);const trip=await first.json();assert.equal(trip.durationSeconds,300);
 const updated=(await db().select().from(s.vehicles).where(eq(s.vehicles.id,car.id)))[0].odometer;
 assert.ok(updated>before);const again=await call(route,'POST',payload);assert.equal(again.status,201);assert.equal((await again.json()).id,trip.id);
 assert.equal((await db().select().from(s.vehicles).where(eq(s.vehicles.id,car.id)))[0].odometer,updated);
 assert.equal((await call(route,'POST',{...payload,id:crypto.randomUUID(),expectedOdometer:updated,pausedSeconds:900})).status,400);
 });

test('SmartDrive persists five consecutive sessions and safely retries a lost response', async () => {
  await db().delete(s.requestLimits).where(eq(s.requestLimits.key, `api:${uid}:${Math.floor(Date.now() / 60000)}`));
  const id = crypto.randomUUID();
  await db().insert(s.vehicles).values({ id, userId: uid, brand: 'Dacia', model: 'Logan test', year: 2022, fuel: 'Benzină', plate: 'GPS QA', odometer: 100000 });
  const route = 'smartdrive/vehicles/' + id + '/trips';
  let odometer = 100000;
  let recordedMeters = 0;
  const ids = [];
  for (const [index, distanceMeters] of [5000, 2000, 1500, 1100, 2400].entries()) {
    const id = crypto.randomUUID();
    ids.push(id);
    const startedAt = Date.UTC(2020, 3, 3, index + 10);
    const pausedSeconds = index === 2 ? 60 : 0;
    const trip = {id, syncMileage: true, expectedOdometer: odometer, distanceMeters, durationSeconds: 300, pausedSeconds,
      startedAt: new Date(startedAt).toISOString(), endedAt: new Date(startedAt + (300 + pausedSeconds) * 1000).toISOString()};
    const response = await call(route, 'POST', trip);
    assert.equal(response.status, 201);
    const actual = index === 1 ? await call(route, 'POST', trip) : response;
    assert.equal(actual.status, 201);
    const receipt = await actual.json();
    assert.equal(receipt.id, id);
    recordedMeters += distanceMeters;
    odometer = 100000 + Math.floor(recordedMeters / 1000);
    assert.equal(receipt.odometer, odometer);
  }
  const history = await (await call(route)).json();
  assert.deepEqual(history.map((item: {id: string}) => item.id).sort(), ids.sort());
  const [vehicle] = await db().select().from(s.vehicles).where(eq(s.vehicles.id, id));
  assert.equal(vehicle.odometer, 100012);
  assert.equal((await db().select().from(s.mileageReadings).where(eq(s.mileageReadings.vehicleId, id))).length, 5);
});

test('SmartDrive 40 records 20 consecutive trips and retries each receipt without doubling mileage', async () => {
  await db().delete(s.requestLimits).where(eq(s.requestLimits.key, `api:${uid}:${Math.floor(Date.now() / 60000)}`));
  const vehicleId=crypto.randomUUID();
  await db().insert(s.vehicles).values({id:vehicleId,userId:uid,brand:'Dacia',model:'SmartDrive QA',year:2022,fuel:'Benzină',plate:'GPS 40 QA',odometer:25000});
  const route='smartdrive/vehicles/'+vehicleId+'/trips';
  const ids:string[]=[];
  let odometer=25000;
  let meters=0;
  let readings=0;
  for(let i=0;i<20;i++){
    const id=crypto.randomUUID();
    ids.push(id);
    const start=Date.UTC(2020,4,1+i,10);
    const pausedSeconds=i%3===0?90:0;
    const distanceMeters=600+73*i;
    const syncMileage=i%5!==4;
    const input={id,syncMileage,expectedOdometer:odometer,distanceMeters,durationSeconds:240,pausedSeconds,
      startedAt:new Date(start).toISOString(),endedAt:new Date(start+(240+pausedSeconds)*1000).toISOString()};
    const saved=await call(route,'POST',input);
    assert.equal(saved.status,201);
    assert.equal((await saved.json()).id,id);
    const retry=await call(route,'POST',input);
    assert.equal(retry.status,201);
    assert.equal((await retry.json()).id,id);
    if(syncMileage){meters+=distanceMeters;readings++;}
    odometer=25000+Math.floor(meters/1000);
  }
  const history=await (await call(route)).json();
  assert.deepEqual(history.map((trip:{id:string})=>trip.id).sort(),ids.sort());
  const [vehicle]=await db().select().from(s.vehicles).where(eq(s.vehicles.id,vehicleId));
  assert.equal(vehicle.odometer,odometer);
  assert.equal((await db().select().from(s.mileageReadings).where(eq(s.mileageReadings.vehicleId,vehicleId))).length,readings);
});

test('SmartDrive: expired authenticated session cannot read or write readings', async () => {
  const sessions = await db().select().from(s.session).where(eq(s.session.userId, uid));
  assert.ok(sessions.length > 0);
  const original = sessions.map((x) => ({ id: x.id, expiresAt: x.expiresAt }));
  try {
    await db()
      .update(s.session)
      .set({ expiresAt: new Date('2000-01-01T00:00:00Z') })
      .where(eq(s.session.userId, uid));
    let response = await call('smartdrive/vehicles/' + car.id + '/readings');
    assert.equal(response.status, 401);
    response = await call('smartdrive/vehicles/' + car.id + '/readings', 'POST', {
      odometer: 999999,
    });
    assert.equal(response.status, 401);
  } finally {
    for (const row of original)
      await db()
        .update(s.session)
        .set({ expiresAt: row.expiresAt })
        .where(eq(s.session.id, row.id));
  }
});
