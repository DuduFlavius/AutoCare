import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { eq, sql } from 'drizzle-orm';
import { db, closeLocalDb } from '../src/lib/db';
import { migrate } from '../scripts/migrate';
import * as s from '../src/lib/schema';
import * as center from '../src/lib/mail-center';
import {
  queueAutomatedMail,
  automationState,
  scheduleSubscriptionMail,
} from '../src/lib/mail-automation';
import { billingMailValid, recipientAllowed } from '../src/lib/mail-policy';
import { emailTemplates, renderEmail, appLink, templateCategory } from '../src/lib/email-templates';
import { signatureTemplates, signatureTemplateMetadata } from '../src/lib/mail-signature-templates';
import { mailTopics } from '../src/lib/mail-topics';
import { GoogleDeliveryError } from '../src/lib/google-mail';
process.env.LOCAL_DATABASE_PATH = 'memory';
process.env.APP_URL = 'https://project-sxage.vercel.app';
process.env.BETTER_AUTH_SECRET = 'mail-center-test-only-secret-at-least-32-characters';
const founder = crypto.randomUUID(),
  client = crypto.randomUUID(),
  other = crypto.randomUUID(),
  admin = crypto.randomUUID();
process.env.AUTOCARE_FOUNDER_USER_ID = founder;
const now = new Date('2030-01-01T10:00:00Z');
before(async () => {
  await migrate();
  for (const id of [founder, client, other, admin]) {
    await db()
      .insert(s.user)
      .values({
        id,
        name: id === client ? 'Ana <script>' : 'Test',
        email: id + '@example.invalid',
        emailVerified: true,
      });
    await db()
      .insert(s.profiles)
      .values({ userId: id, role: id === admin ? 'admin' : 'user' });
  }
});
after(closeLocalDb);
const input = (overrides: Record<string, unknown> = {}) => ({
  id: crypto.randomUUID(),
  template: 'administrative',
  category: 'transactional',
  subject: 'Actualizare AutoCare',
  message: 'O actualizare administrativă necesară contului tău.',
  ctaLabel: 'Vezi contul',
  ctaPath: '/cont',
  recipients: [client],
  ...overrides,
});
test('Every email template has escaped personalized HTML, responsive editorial header, CTA and plain text', () => {
  for (const id of Object.keys(emailTemplates) as (keyof typeof emailTemplates)[]) {
    const mail = renderEmail(id, {
      name: 'Ana <script>alert(1)</script>',
      message: 'Text <img src=x onerror=alert(1)>\n\nAlt paragraf.',
    });
    assert.match(mail.html, /@media only screen/);
    assert.match(mail.html, /width="600"/);
    assert.match(mail.html, /AUTOCARE · GARAJUL TĂU DIGITAL/);
    assert.match(mail.html, /&lt;script&gt;/);
    assert.ok(!mail.html.includes('<script>'));
    assert.match(mail.html, /role="presentation"/);
    assert.match(mail.text, /https:\/\/project-sxage.vercel.app/);
    assert.ok(mail.html.length < 100000);
  }
  assert.throws(() => appLink('//evil.invalid'));
  assert.throws(() => appLink('/\\evil.invalid'));
  assert.throws(() => renderEmail('administrative', { actionUrl: 'javascript:alert(1)' }));
  const link =
    'https://project-sxage.vercel.app/api/auth/verify-email?token=test-only&callbackURL=%2Fcont';
  const mail = renderEmail('verification', { actionUrl: link });
  assert.ok(mail.text.includes(link));
  assert.ok(mail.html.includes(link.replaceAll('&', '&amp;')));
});
test('Clients cannot author or read Mail Center; security templates cannot be sent as arbitrary campaigns', async () => {
  for (const uid of [client]) {
    await assert.rejects(() => center.mailCenterOverview(uid));
    await assert.rejects(() => center.previewMail(uid, { template: 'welcome' }));
    await assert.rejects(() => center.saveCampaign(uid, input()));
  }
  for (const template of ['verification', 'password_reset', 'gmail_test'])
    await assert.rejects(() => center.saveCampaign(founder, input({ template })));
  await assert.rejects(() => center.saveCampaign(founder, input({ ctaPath: '//evil.invalid' })));
  await assert.rejects(() =>
    center.saveCampaign(founder, input({ template: 'promotional', category: 'transactional' })),
  );
});
test('Campaign creation is idempotent under concurrency and immutable for the same ID', async () => {
  const data = input({ recipients: [client, client, other] });
  const result = await Promise.all([
    center.saveCampaign(founder, data),
    center.saveCampaign(founder, data),
  ]);
  assert.equal(result.filter((x) => !x.duplicate).length, 1);
  const detail = await center.campaignDetail(founder, result[0].id);
  assert.equal(detail.deliveries.length, 2);
  await assert.rejects(() =>
    center.saveCampaign(founder, { ...data, message: 'Un alt conținut în același ID.' }),
  );
  let sent = 0;
  const transport: center.MailTransport = async () => {
    sent++;
    await new Promise((r) => setTimeout(r, 5));
    return 'provider-' + sent;
  };
  await Promise.all([
    center.deliverCampaign(result[0].id, transport),
    center.deliverCampaign(result[0].id, transport),
  ]);
  assert.equal(sent, 2);
  await center.deliverCampaign(result[0].id, transport);
  assert.equal(sent, 2);
  assert.ok(
    (await center.campaignDetail(founder, result[0].id)).deliveries.every(
      (x) => x.status === 'accepted',
    ),
  );
});
test('Promotional opt-in defaults off, opt-out after drafting is honored and client cannot set another user preferences', async () => {
  assert.equal((await center.getCommunicationPreference(client)).promotional, false);
  const first = await center.saveCampaign(
    founder,
    input({ template: 'promotional', category: 'promotional' }),
  );
  let sent = 0;
  await center.deliverCampaign(first.id, async () => {
    sent++;
    return 'id';
  });
  assert.equal(sent, 0);
  assert.equal((await center.campaignDetail(founder, first.id)).deliveries[0].status, 'suppressed');
  await center.saveCommunicationPreference(client, { transactional: true, promotional: true });
  const second = await center.saveCampaign(founder, input({ category: 'promotional' }));
  await center.saveCommunicationPreference(client, { transactional: true, promotional: false });
  await center.deliverCampaign(second.id, async () => {
    sent++;
    return 'id';
  });
  assert.equal(sent, 0);
  await assert.rejects(() =>
    center.saveCommunicationPreference(client, {
      transactional: true,
      promotional: true,
      userId: other,
    }),
  );
});
test('Global email opt-out, unverified accounts and suspension suppress promotional delivery', async () => {
  let sent = 0;
  const transport = async () => {
    sent++;
    return 'id';
  };
  for (const state of ['optout', 'unverified', 'suspended']) {
    if (state === 'optout')
      await db()
        .update(s.profiles)
        .set({ emailEnabled: false })
        .where(eq(s.profiles.userId, other));
    if (state === 'unverified')
      await db().update(s.user).set({ emailVerified: false }).where(eq(s.user.id, other));
    if (state === 'suspended')
      await db().insert(s.accountRestrictions).values({ userId: other, suspendedAt: now });
    const campaign = await center.saveCampaign(founder, input({ recipients: [other], category:'promotional' }));
    await center.deliverCampaign(campaign.id, transport);
    assert.equal(sent, 0);
    await db().update(s.profiles).set({ emailEnabled: true }).where(eq(s.profiles.userId, other));
    await db().update(s.user).set({ emailVerified: true }).where(eq(s.user.id, other));
  }
  await db().delete(s.accountRestrictions).where(eq(s.accountRestrictions.userId, other));
});
test('Manual transactional exception preserves existing delivery rules for unverified accounts', async()=>{
  await db().update(s.user).set({emailVerified:false}).where(eq(s.user.id,other));
  assert.equal(await recipientAllowed(other,'transactional',true),true);
  assert.equal(await recipientAllowed(other,'transactional',false),false);
  assert.equal(await recipientAllowed(other,'promotional',true),false);
  await db().update(s.user).set({emailVerified:true}).where(eq(s.user.id,other));
});
test('Ambiguous Gmail outcomes and interrupted workers are never automatically retried', async () => {
  const c = await center.saveCampaign(founder, input());
  let sent = 0;
  const fail = async () => {
    sent++;
    throw new GoogleDeliveryError('unknown', 'GMAIL_DELIVERY_UNCONFIRMED');
  };
  await center.deliverCampaign(c.id, fail);
  await center.deliverCampaign(c.id, fail);
  assert.equal(sent, 1);
  const detail = await center.campaignDetail(founder, c.id);
  assert.equal(detail.deliveries[0].status, 'unknown');
  assert.equal(detail.deliveries[0].error, 'GMAIL_DELIVERY_UNCONFIRMED');
  const interrupted = await center.saveCampaign(founder, input());
  await db()
    .update(s.mailDeliveries)
    .set({ status: 'sending', attemptedAt: new Date(now.getTime() - 180000) })
    .where(eq(s.mailDeliveries.campaignId, interrupted.id));
  await center.deliverCampaign(interrupted.id, fail, now);
  assert.equal(sent, 1);
  assert.equal(
    (await center.campaignDetail(founder, interrupted.id)).deliveries[0].status,
    'unknown',
  );
});
test('Automation queue is durable and deduplicated but both runtime and Founder approval gates default closed', async () => {
  await queueAutomatedMail(client, 'welcome', 'welcome:test');
  await queueAutomatedMail(client, 'welcome', 'welcome:test');
  const deliveries = await db()
    .select()
    .from(s.mailDeliveries)
    .where(eq(s.mailDeliveries.dedupeKey, 'welcome:test'));
  assert.equal(deliveries.length, 1);
  let sent = 0;
  await center.deliverCampaign(deliveries[0].campaignId, async () => {
    sent++;
    return 'id';
  });
  assert.equal(sent, 0);
  assert.equal((await automationState()).enabled, false);
  process.env.AUTOCARE_MAIL_AUTOMATIONS_ENABLED = 'true';
  assert.equal((await automationState()).enabled, false);
  await db()
    .insert(s.settings)
    .values({
      key: 'mail-automation-approval',
      value: {
        approvedBy: 'not-founder',
        approvedAt: now.toISOString(),
        testedAt: now.toISOString(),
      },
    });
  assert.equal((await automationState()).enabled, false);
  delete process.env.AUTOCARE_MAIL_AUTOMATIONS_ENABLED;
});
test('Expiry only targets finite nonrenewing access; renewal or lifetime grant changes suppress old messages', async () => {
  const periodEnd = new Date(now.getTime() + 3 * 86400000);
  await db().insert(s.subscriptions).values({
    userId: client,
    subscriptionId: 'sub-mail',
    status: 'active',
    periodEnd,
    cancelAtPeriodEnd: false,
  });
  assert.equal(await billingMailValid(client, 'premium_expiry', {}, now), false);
  await scheduleSubscriptionMail(now);
  assert.equal(
    (
      await db()
        .select()
        .from(s.mailDeliveries)
        .where(sql`${s.mailDeliveries.dedupeKey} LIKE 'expiry:%'`)
    ).length,
    0,
  );
  await db()
    .update(s.subscriptions)
    .set({ cancelAtPeriodEnd: true })
    .where(eq(s.subscriptions.userId, client));
  await scheduleSubscriptionMail(now);
  await scheduleSubscriptionMail(now);
  const rows = await db()
    .select()
    .from(s.mailDeliveries)
    .where(sql`${s.mailDeliveries.dedupeKey} LIKE 'expiry:%'`);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'held');
  await db()
    .update(s.subscriptions)
    .set({ cancelAtPeriodEnd: false })
    .where(eq(s.subscriptions.userId, client));
  assert.equal(await billingMailValid(client, 'premium_expiry', rows[0].context, now), false);
  await db()
    .update(s.subscriptions)
    .set({ cancelAtPeriodEnd: true })
    .where(eq(s.subscriptions.userId, client));
  await db().insert(s.premiumGrants).values({
    id: crypto.randomUUID(),
    userId: client,
    grantedBy: founder,
    note: 'test lifetime',
    expiresAt: null,
  });
  assert.equal(await billingMailValid(client, 'premium_expiry', {}, now), false);
  await db().delete(s.premiumGrants).where(eq(s.premiumGrants.userId, client));
});
test('Payment failure is suppressed after recovery; renewal requires paid invoice and current cycle', async () => {
  await db()
    .update(s.subscriptions)
    .set({ status: 'past_due' })
    .where(eq(s.subscriptions.userId, client));
  assert.equal(await billingMailValid(client, 'payment_failed', {}, now), true);
  await db()
    .update(s.subscriptions)
    .set({ status: 'active' })
    .where(eq(s.subscriptions.userId, client));
  assert.equal(await billingMailValid(client, 'payment_failed', {}, now), false);
  await db().insert(s.invoices).values({
    id: 'mail-paid-invoice',
    userId: client,
    amountBani: 1000,
    currency: 'ron',
    status: 'paid',
  });
  assert.equal(
    await billingMailValid(
      client,
      'renewal',
      { invoiceId: 'mail-paid-invoice', subscriptionId: 'sub-mail' },
      now,
    ),
    true,
  );
  assert.equal(
    await billingMailValid(
      client,
      'renewal',
      { invoiceId: 'mail-paid-invoice', periodEnd: '2000-01-01T00:00:00.000Z' },
      now,
    ),
    false,
  );
});

test('Stripe recurring paid and failed invoice events queue held notifications atomically and deduplicate', async () => {
  const { processStripeEvent } = await import('../src/lib/billing');
  process.env.STRIPE_MONTHLY_PRICE_ID = 'price_mail_test';
  const sub = {
    id: 'sub_mail_events',
    metadata: { userId: other },
    customer: 'cus_mail_events',
    status: 'active',
    cancel_at_period_end: false,
    latest_invoice: { id: 'invoice_cycle_mail', status: 'paid' },
    items: {
      data: [
        {
          price: { id: 'price_mail_test' },
          current_period_end: Math.floor(now.getTime() / 1000) + 864000,
        },
      ],
    },
  };
  const fake = {
    subscriptions: { retrieve: async () => sub },
  } as unknown as import('stripe').default;
  const invoice = {
    id: 'invoice_cycle_mail',
    parent: { subscription_details: { subscription: sub.id } },
    billing_reason: 'subscription_cycle',
    status: 'paid',
    amount_paid: 1000,
    currency: 'ron',
    attempt_count: 1,
  };
  const event = {
    id: 'evt_mail_paid',
    type: 'invoice.paid',
    livemode: false,
    data: { object: invoice },
  } as unknown as import('stripe').default.Event;
  await processStripeEvent(event, fake);
  await processStripeEvent(event, fake);
  let rows = await db()
    .select()
    .from(s.mailDeliveries)
    .where(eq(s.mailDeliveries.dedupeKey, 'renewal:invoice_cycle_mail'));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'held');
  sub.status = 'past_due';
  sub.latest_invoice = { id: 'invoice_failed_mail', status: 'open' };
  const failed = { ...invoice, id: 'invoice_failed_mail', status: 'open', amount_paid: 0 };
  await processStripeEvent(
    {
      ...event,
      id: 'evt_mail_failed',
      type: 'invoice.payment_failed',
      data: { object: failed },
    } as unknown as import('stripe').default.Event,
    fake,
  );
  rows = await db()
    .select()
    .from(s.mailDeliveries)
    .where(eq(s.mailDeliveries.dedupeKey, 'payment-failed:invoice_failed_mail:1'));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].status, 'held');
  sub.status = 'active';
  sub.latest_invoice.status = 'paid';
  await processStripeEvent(
    {
      ...event,
      id: 'evt_mail_recovered',
      data: { object: { ...failed, status: 'paid', amount_paid: 1000 } },
    } as unknown as import('stripe').default.Event,
    fake,
  );
  assert.equal(await billingMailValid(other, 'payment_failed', rows[0].context, now), false);
});

test('System history stores no authentication links and respects early delivery webhooks without status regression', async () => {
  const { recordSystemMail } = await import('../src/lib/mail-log');
  await db()
    .insert(s.emailEvents)
    .values({
      id: 'evt-early-system-delivery',
      providerId: 'early-system-provider',
      status: 'email.delivered',
    });
  await recordSystemMail(
    client,
    'verification',
    'hashed-auth-request',
    'recipient@example.invalid',
    'accepted',
    'early-system-provider',
  );
  let records = await db()
    .select()
    .from(s.mailDeliveries)
    .where(eq(s.mailDeliveries.providerId, 'early-system-provider'));
  assert.equal(records.length, 1);
  assert.equal(records[0].status, 'delivered');
  await recordSystemMail(
    client,
    'verification',
    'hashed-auth-request',
    'recipient@example.invalid',
    'unknown',
    undefined,
    'EMAIL_TRANSPORT_UNCONFIRMED',
  );
  records = await db()
    .select()
    .from(s.mailDeliveries)
    .where(eq(s.mailDeliveries.providerId, 'early-system-provider'));
  assert.equal(records[0].status, 'delivered');
  const campaign = (
    await db().select().from(s.mailCampaigns).where(eq(s.mailCampaigns.id, records[0].campaignId))
  )[0];
  assert.ok(!JSON.stringify(campaign).includes('token='));
  assert.equal(campaign.template, 'verification');
});

test('Founder library persists reusable templates and communication types; other roles cannot access it', async () => {
  const entry = { id: crypto.randomUUID(), kind: 'template', label: 'Revizie personalizată', template: 'service_due', category: 'transactional', subject: 'Revizia mașinii tale', message: 'Verifică planul de întreținere pentru mașina ta.', ctaLabel: 'Vezi contul', ctaPath: '/cont' };
  for (const uid of [client]) {
    await assert.rejects(() => center.saveMailLibraryEntry(uid, entry));
    await assert.rejects(() => center.deleteMailLibraryEntry(uid, entry.id));
  }
  await center.saveMailLibraryEntry(founder, entry);
  await center.saveMailLibraryEntry(founder, { ...entry, label: 'Revizie actualizată' });
  let library = (await center.mailCenterOverview(founder)).library;
  assert.equal(library.filter(x => x.id === entry.id).length, 1);
  assert.equal(library.find(x => x.id === entry.id)?.label, 'Revizie actualizată');
  const type = { ...entry, id: crypto.randomUUID(), kind: 'communication', label: 'Informare service' };
  await center.saveMailLibraryEntry(founder, type);
  assert.ok((await center.mailCenterOverview(founder)).library.some(x => x.id === type.id));
  await assert.rejects(() => center.saveMailLibraryEntry(founder, { ...entry, ctaPath: '//evil.invalid' }));
  await assert.rejects(() => center.saveMailLibraryEntry(founder, { ...entry, template: 'password_reset' }));
  for (const template of ['feedback', 'feature_news', 'special_offer']) {
    await assert.rejects(() => center.saveMailLibraryEntry(founder, { ...entry, template }));
    await assert.rejects(() => center.saveCampaign(founder, input({ template, category: 'transactional' })));
    assert.match(renderEmail(template as keyof typeof emailTemplates).text, /acceptat comunicările promoționale/);
  }
  await center.deleteMailLibraryEntry(founder, entry.id);
  library = (await center.mailCenterOverview(founder)).library;
  assert.ok(!library.some(x => x.id === entry.id));
  assert.ok(library.some(x => x.id === type.id));
});


test('Admin and Assistant request Founder approval; Super Admin sends directly; approval is bound to immutable content', async () => {
  const { changeRole } = await import('../src/lib/founder');
  for (const role of ['admin', 'assistant', 'superadmin'] as const) {
    await changeRole(founder, admin, { role, confirm: true });
    const overview = await center.mailCenterOverview(admin);
    assert.equal(overview.permissions.directSend, role === 'superadmin');
    assert.equal(overview.permissions.canApprove, false);
    const campaign = await center.saveCampaign(admin, input());
    let sent = 0;
    const transport = async () => { sent++; return 'test-only'; };
    if (role !== 'superadmin') {
      await assert.rejects(() => center.sendCampaign(admin, campaign.id), /aprobare/);
      await center.deliverCampaign(campaign.id, transport);
      assert.equal(sent, 0);
      assert.ok((await center.mailCenterOverview(founder)).reviews.some(x => x.campaignId === campaign.id && x.status === 'pending'));
      await assert.rejects(() => center.reviewCampaign(admin, campaign.id, { approve: true }));
      await center.reviewCampaign(founder, campaign.id, { approve: false });
      await center.deliverCampaign(campaign.id, transport);
      assert.equal(sent, 0);
      await center.reviewCampaign(founder, campaign.id, { approve: true });
    }
    await center.deliverCampaign(campaign.id, transport);
    assert.equal(sent, 1);
    await center.deliverCampaign(campaign.id, transport);
    assert.equal(sent, 1);
  }
  await changeRole(founder, admin, { role: 'admin', confirm: true });
  await center.requestAutomationApproval(admin);
  assert.ok((await center.mailCenterOverview(founder)).automationRequests.some(x => x.requestedBy === admin));
  await assert.rejects(() => center.approveMailAutomation(admin, { confirmEnable: true }));
  const draft = await center.saveCampaign(admin, input({ communicationType: 'Tip scris manual' }));
  assert.equal((await center.campaignDetail(admin, draft.id)).communicationType, 'Tip scris manual');
  await changeRole(founder, admin, { role: 'user', confirm: true });
  await assert.rejects(() => center.mailCenterOverview(admin));
  await changeRole(founder, admin, { role: 'admin', confirm: true });
});

test('Retry queues only definite failures without a provider ID, preserving accepted, uncertain and suppressed emails', async () => {
  const campaign = await center.saveCampaign(founder, input({recipients:[client,other]}));
  await center.deliverCampaign(campaign.id, async () => {throw new GoogleDeliveryError('failed','GMAIL_AUTHORIZATION_FAILED');});
  const rows=(await center.campaignDetail(founder,campaign.id)).deliveries;
  await db().update(s.mailDeliveries).set({status:'unknown',error:'GMAIL_DELIVERY_UNCONFIRMED'}).where(eq(s.mailDeliveries.id,rows[0].id));
  await assert.rejects(()=>center.retryFailedCampaign(client,campaign.id));
  assert.equal((await center.retryFailedCampaign(founder,campaign.id)).requeued,1);
  const after=(await center.campaignDetail(founder,campaign.id)).deliveries;
  assert.equal(after.find(x=>x.id===rows[0].id)?.status,'unknown');
  assert.equal(after.find(x=>x.id===rows[1].id)?.status,'pending');
  assert.equal((await center.retryFailedCampaign(founder,campaign.id)).requeued,0);
});

test('Release News cannot bypass the explicit publish gate or marketing consent', async () => {
  const draft = await center.saveCampaign(founder, input({
    template: 'release_news', category: 'promotional', message: 'Actualizare importantă pentru calendar.',
  }));
  await assert.rejects(() => center.sendCampaign(founder, draft.id), /publică lansarea/i);
  await assert.rejects(() => center.publishReleaseNews(admin, draft.id, { version: '2.4.0', releaseDate: '2030-01-01' }));
  await assert.rejects(() => center.publishReleaseNews(founder, draft.id, { version: '2.4.0', releaseDate: '2030-01-01' }), /Activează automatizările/);
  assert.equal((await center.campaignDetail(founder, draft.id)).campaign.status, 'draft');
});

test('Payment receipt validation requires the recipient’s own paid invoice', async () => {
  const invoiceId = 'in_finance_test';
  await db().insert(s.invoices).values({ id: invoiceId, userId: client, amountBani: 15000, currency: 'ron', status: 'paid' });
  assert.equal(await billingMailValid(client, 'payment_receipt', { invoiceId }), true);
  assert.equal(await billingMailValid(other, 'payment_receipt', { invoiceId }), false);
  await db().update(s.invoices).set({ status: 'refunded' }).where(eq(s.invoices.id, invoiceId));
  assert.equal(await billingMailValid(client, 'payment_receipt', { invoiceId }), false);
});

test('saved English custom content follows recipient language and survives campaign persistence',async()=>{
 const {languagePreferenceKey}=await import('../src/lib/user-language');
 const key=languagePreferenceKey(client);
 const old=(await db().select().from(s.settings).where(eq(s.settings.key,key)))[0];
 await db().insert(s.settings).values({key,value:{language:'en'}}).onConflictDoUpdate({target:s.settings.key,set:{value:{language:'en'}}});
 try{
  const row=input({englishContent:{subject:'Your custom workshop update',message:'This is the English content written by the founder.',ctaLabel:'View your garage'}});
  await center.saveCampaign(founder,row);
  let subject='',message='';
  await center.deliverCampaign(row.id,async(_to,content)=>{subject=content.subject;message=content.text;return 'localized-provider';});
  assert.equal(subject,'Your custom workshop update');
  assert.match(message,/English content written by the founder/);
 }finally{if(old)await db().update(s.settings).set({value:old.value}).where(eq(s.settings.key,key));else await db().delete(s.settings).where(eq(s.settings.key,key));}
});
test('a recent registration welcome waits for verification and delivers once',async()=>{
 const uid=crypto.randomUUID();
 await db().insert(s.user).values({id:uid,name:'New signup',email:uid+'@example.invalid',emailVerified:false});
 await db().insert(s.profiles).values({userId:uid,role:'user'});
 const old=(await db().select().from(s.settings).where(eq(s.settings.key,'mail-automation-approval')))[0];
 const gate=process.env.AUTOCARE_MAIL_AUTOMATIONS_ENABLED;
 process.env.AUTOCARE_MAIL_AUTOMATIONS_ENABLED='true';
 await db().insert(s.settings).values({key:'mail-automation-approval',value:{approvedBy:founder,approvedAt:new Date().toISOString(),testedAt:new Date().toISOString()}}).onConflictDoUpdate({target:s.settings.key,set:{value:{approvedBy:founder,approvedAt:new Date().toISOString(),testedAt:new Date().toISOString()}}});
 try{
  await queueAutomatedMail(uid,'welcome','welcome:'+uid);
  await queueAutomatedMail(uid,'welcome','welcome:'+uid);
  const [delivery]=await db().select().from(s.mailDeliveries).where(eq(s.mailDeliveries.dedupeKey,'welcome:'+uid));
  let count=0;
  const transport=async()=>{count++;return 'welcome-provider';};
  await center.deliverCampaign(delivery.campaignId,transport);
  assert.equal(count,0);
  const [waiting]=await db().select().from(s.mailDeliveries).where(eq(s.mailDeliveries.id,delivery.id));
  assert.equal(waiting.status,'held');
  await db().update(s.user).set({emailVerified:true}).where(eq(s.user.id,uid));
  await Promise.all([center.deliverCampaign(delivery.campaignId,transport),center.deliverCampaign(delivery.campaignId,transport)]);
  assert.equal(count,1);
  await queueAutomatedMail(uid,'welcome','unrelated:'+uid);
  const [unrelated]=await db().select().from(s.mailDeliveries).where(eq(s.mailDeliveries.dedupeKey,'unrelated:'+uid));
  await center.deliverCampaign(unrelated.campaignId,transport);
  assert.equal(count,1);
 }finally{
  if(gate===undefined)delete process.env.AUTOCARE_MAIL_AUTOMATIONS_ENABLED;else process.env.AUTOCARE_MAIL_AUTOMATIONS_ENABLED=gate;
  if(old)await db().update(s.settings).set({value:old.value}).where(eq(s.settings.key,'mail-automation-approval'));else await db().delete(s.settings).where(eq(s.settings.key,'mail-automation-approval'));
 }
});

test('Studio catalog has at least 80 distinct bilingual templates and shared preview/send formatting persists', async()=>{
  const catalog=Object.keys(emailTemplates) as (keyof typeof emailTemplates)[];
  assert.ok(catalog.length>=80);
  for(const template of catalog){
    const ro=renderEmail(template,{language:'ro'});
    const en=renderEmail(template,{language:'en'});
    assert.notEqual(ro.subject,en.subject,template);
    assert.match(en.html,/<html lang="en">/);
  }
  const draft={...input({message:'AutoCare: **verificare** și _detalii_ <script>alert(1)</script>.'}),
    design:{style:'compact',preheader:'Previzualizare reală',englishPreheader:'English preheader',formatted:true}};
  const preview=await center.previewMail(founder,{
    template:draft.template,subject:draft.subject,message:draft.message,ctaLabel:draft.ctaLabel,ctaPath:draft.ctaPath,
    name:'Ana <script>',design:draft.design,language:'ro',
  });
  await center.saveCampaign(founder,draft);
  assert.deepEqual((await center.campaignDetail(founder,draft.id)).design,draft.design);
  let sent: ReturnType<typeof renderEmail>|undefined;
  await center.deliverCampaign(draft.id,async(_address,content)=>{sent=content;return 'isolated-studio';});
  assert.ok(sent);
  assert.equal(sent.html,preview.html);
  assert.match(preview.html,/<strong>verificare<\/strong>/);
  assert.match(preview.html,/<em>detalii<\/em>/);
  assert.match(preview.html,/Previzualizare reală/);
  assert.doesNotMatch(preview.html,/<script>/);
  assert.doesNotMatch(preview.text,/\*\*/);
});

test('Signature presets have distinct copy, localized preheaders and verified-app destinations', () => {
  const subjects = new Set<string>();
  for (const id of Object.keys(signatureTemplates) as (keyof typeof signatureTemplates)[]) {
    const model = signatureTemplates[id];
    const metadata = signatureTemplateMetadata(id)!;
    const ro = renderEmail(id,{language:'ro'});
    const en = renderEmail(id,{language:'en'});
    for (const mail of [ro,en]) {
      assert.ok(!subjects.has(mail.subject), id);
      subjects.add(mail.subject);
      const link = new URL(mail.text.match(/https?:\/\/[^\s]+\/open-app\?[^\s]+/)![0]);
      assert.equal(link.searchParams.get('next'),new URL(model.path,'https://www.autocareapp.ro').pathname+new URL(model.path,'https://www.autocareapp.ro').search);
    }
    assert.match(ro.text,new RegExp(model.title));
    assert.ok(ro.html.includes(metadata.roPreheader));
    assert.ok(en.html.includes(metadata.enPreheader));
    assert.ok(!en.text.includes(model.body));
    assert.ok(mailTopics.some(topic=>topic.id===metadata.topic));
  }
  for (const id of ['owner_notes_digest','premium_features_guide','return_to_garage'] as const) {
    assert.equal(templateCategory(id),'promotional');
  }
});

test('Mail Studio refuses external campaign delivery on Vercel Preview', async()=>{
  const original=process.env.VERCEL_ENV;
  try {
    process.env.VERCEL_ENV='preview';
    await assert.rejects(()=>center.sendCampaign(founder,crypto.randomUUID()), {status:403});
  } finally {
    if(original===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=original;
  }
});

test('founder can send one bilingual message with the same preview and stored delivery mode',async()=>{
 const englishContent={subject:'Workshop update',message:'English workshop message for our test account.',ctaLabel:'Open your garage'};
 const draft=input({languageMode:'both', subject:'Noutăți de la atelier',message:'Mesaj de atelier pentru contul de test.',englishContent});
 await center.saveCampaign(founder,draft);
 assert.equal((await center.campaignDetail(founder,draft.id)).languageMode,'both');
 const preview=await center.previewMail(founder,{template:draft.template,languageMode:'both',subject:draft.subject,message:draft.message,ctaLabel:draft.ctaLabel,ctaPath:draft.ctaPath,englishContent});
 assert.match(preview.text,/Mesaj de atelier/);
 assert.match(preview.text,/English workshop message/);
 assert.match(preview.html,/section lang="en"/);
 assert.equal((preview.html.match(/<html\b/g)??[]).length,1);
 let calls=0;
 await center.deliverCampaign(draft.id,async(_to,mail)=>{
  calls++;
  assert.equal(mail.subject,preview.subject);
  assert.match(mail.text,/Mesaj de atelier/);
  assert.match(mail.text,/English workshop message/);
  return 'bilingual-test-provider';
 });
 assert.equal(calls,1);
 await assert.rejects(()=>center.saveCampaign(founder,input({languageMode:'both'})),/în engleză/);
});
