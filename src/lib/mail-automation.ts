import { monthlyReviewMailAllowed } from '@/lib/premium-release-flags';
import { previousReportMonth } from './mail-monthly-report';
import { and, eq, sql } from 'drizzle-orm';
import { createHash } from 'node:crypto';
import { profile, assertActiveAccount } from './service';
import { db } from './db';
import * as s from './schema';
import { emailTemplates, templateCategory, type EmailTemplate } from './email-templates';
import { billingMailValid, type DeliveryContext } from './mail-policy';
export async function automationState() {
  const row = (
    await db().select().from(s.settings).where(eq(s.settings.key, 'mail-automation-approval'))
  )[0];
  const approval = row?.value as
    { approvedBy?: string; approvedAt?: string; testedAt?: string } | undefined;
  let trusted = approval?.approvedBy === process.env.AUTOCARE_FOUNDER_USER_ID;
  if (approval?.approvedBy && !trusted) {
    try { await assertActiveAccount(approval.approvedBy); trusted = (await profile(approval.approvedBy)).role === 'superadmin'; } catch { trusted = false; }
  }
  const enabled =
    process.env.VERCEL_ENV !== 'preview' &&
    process.env.AUTOCARE_MAIL_AUTOMATIONS_ENABLED === 'true' &&
    !!approval?.approvedAt &&
    !!approval.testedAt &&
    trusted;
  return {
    enabled,
    deploymentGate: process.env.AUTOCARE_MAIL_AUTOMATIONS_ENABLED === 'true',
    approvedAt: approval?.approvedAt || null,
  };
}
export async function queueAutomatedMail(
  uid: string,
  template: EmailTemplate,
  dedupeKey: string,
  context: DeliveryContext = {},
  store?: Pick<ReturnType<typeof db>, 'insert'>,
): Promise<void> {
  if (!store) return db().transaction(tx=>queueAutomatedMail(uid,template,dedupeKey,context,tx));
  const t = emailTemplates[template];
  const id = 'auto-' + createHash('sha256').update(dedupeKey).digest('hex');
  await store
    .insert(s.mailCampaigns)
    .values({
      id,
      source: 'automation',
      template,
      category: templateCategory(template),
      subject: t.subject,
      message: t.body,
      ctaLabel: t.cta,
      ctaPath: t.path,
      fingerprint: id,
      status: 'held',
    })
    .onConflictDoNothing();
  await store
    .insert(s.mailDeliveries)
    .values({
      id: crypto.randomUUID(),
      campaignId: id,
      userId: uid,
      dedupeKey,
      status: 'held',
      context,
    })
    .onConflictDoNothing();
}
export async function scheduleSubscriptionMail(now = new Date()) {
  const subscriptions = await db()
    .select()
    .from(s.subscriptions)
    .where(
      and(
        eq(s.subscriptions.status, 'active'),
        eq(s.subscriptions.cancelAtPeriodEnd, true),
        sql`${s.subscriptions.periodEnd}>${now.toISOString()}::timestamptz AND ${s.subscriptions.periodEnd}<=${new Date(now.getTime() + 7 * 86400000).toISOString()}::timestamptz`,
      ),
    );
  for (const sub of subscriptions) {
    if (await billingMailValid(sub.userId, 'premium_expiry', {}, now))
      await queueAutomatedMail(
        sub.userId,
        'premium_expiry',
        `expiry:${sub.userId}:${sub.periodEnd!.toISOString()}`,
        { subscriptionId: sub.subscriptionId!, periodEnd: sub.periodEnd!.toISOString() },
      );
  }
  const grants = await db()
    .select()
    .from(s.premiumGrants)
    .where(
      sql`${s.premiumGrants.revokedAt} IS NULL AND ${s.premiumGrants.expiresAt}>${now.toISOString()}::timestamptz AND ${s.premiumGrants.expiresAt}<=${new Date(now.getTime() + 7 * 86400000).toISOString()}::timestamptz`,
    );
  for (const grant of grants) {
    if (await billingMailValid(grant.userId, 'premium_expiry', { grantId: grant.id }, now))
      await queueAutomatedMail(
        grant.userId,
        'premium_expiry',
        `expiry:${grant.userId}:${grant.expiresAt!.toISOString()}`,
        { grantId: grant.id, periodEnd: grant.expiresAt!.toISOString() },
      );
  }
}

export async function scheduleMonthlyVehicleMail(now = new Date()) {
  if (!monthlyReviewMailAllowed()) return 0;
  const users = await db().select({id:s.user.id, timezone:s.profiles.timezone}).from(s.user)
    .innerJoin(s.profiles,eq(s.profiles.userId,s.user.id))
    .innerJoin(s.communicationPreferences,eq(s.communicationPreferences.userId,s.user.id))
    .where(and(eq(s.user.emailVerified,true),eq(s.profiles.emailEnabled,true),sql`
      ${s.communicationPreferences.categories}->>'monthly' = 'true' AND NOT EXISTS (
        SELECT 1 FROM ${s.mailDeliveries}
        WHERE ${s.mailDeliveries.dedupeKey} = 'monthly:' || ${s.user.id} || ':' ||
          to_char(date_trunc('month',${now.toISOString()}::timestamptz AT TIME ZONE ${s.profiles.timezone}) - interval '1 month', 'YYYY-MM')
      )`))
    .orderBy(s.user.id).limit(30);
  for (const user of users) {
    const month = previousReportMonth(now,user.timezone);
    await queueAutomatedMail(user.id,'monthly_report','monthly:'+user.id+':'+month,{month});
  }
  return users.length;
}
