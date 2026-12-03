import type {ReleaseDevice, ReleaseDraft} from './update-center';
import {sql} from 'drizzle-orm';
import {
  pgTable,
  text,
  timestamp,
  boolean,
  integer,
  bigint,
  jsonb,
  index,
  uniqueIndex,
  foreignKey,
  primaryKey,
  unique,
} from 'drizzle-orm/pg-core';
export const user = pgTable('app_user', {
  id: text().primaryKey(),
  name: text().notNull(),
  email: text().notNull().unique(),
  emailVerified: boolean().notNull().default(false),
  image: text(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, table=>[uniqueIndex('app_user_email_normalized_unique').on(sql`lower(btrim(${table.email}))`)]);
export const session = pgTable('session', {
  id: text().primaryKey(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  token: text().notNull().unique(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  ipAddress: text(),
  userAgent: text(),
  userId: text()
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
});
export const account = pgTable('account', {
  id: text().primaryKey(),
  accountId: text().notNull(),
  providerId: text().notNull(),
  userId: text()
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  accessToken: text(),
  refreshToken: text(),
  idToken: text(),
  accessTokenExpiresAt: timestamp({ withTimezone: true }),
  refreshTokenExpiresAt: timestamp({ withTimezone: true }),
  scope: text(),
  password: text(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const verification = pgTable('verification', {
  id: text().primaryKey(),
  identifier: text().notNull(),
  value: text().notNull(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const rateLimit = pgTable('rate_limit', {
  id: text().primaryKey(),
  key: text().notNull().unique(),
  count: integer().notNull(),
  lastRequest: bigint({ mode: 'number' }).notNull(),
});
export const profiles = pgTable('profiles', {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  timezone: text().notNull().default('Europe/Bucharest'),
  emailEnabled: boolean().notNull().default(true),
  pushEnabled: boolean().notNull().default(false),
  afterExpiry: boolean().notNull().default(false),
  offsets: jsonb().$type<number[]>().notNull().default([30, 15, 7, 1, 0]),
  hour: integer().notNull().default(9),
  role: text().notNull().default('user'),
});
export const vehicles = pgTable(
  'vehicles',
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    brand: text().notNull(),
    model: text().notNull(),
    year: integer().notNull(),
    plate: text().notNull(),
    vin: text(),
    engine: text(),
    generation: text(),
    transmission: text(),
    powerKw: integer('power_kw'),
    fuel: text().notNull(),
    capacity: integer(),
    odometer: integer().notNull().default(0),
    purchasedAt: text(),
    notes: text(),
    archived: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => {
    const normalizedVin = sql`upper(regexp_replace(${t.vin}, '[[:space:]]', '', 'g'))`;
    return [
      index('vehicle_owner').on(t.userId),
      unique('vehicle_owner_pair').on(t.id, t.userId),
      uniqueIndex('vehicle_owner_normalized_vin').on(t.userId, normalizedVin).where(sql`${normalizedVin} <> ''`),
    ];
  },
);
// SmartDrive history is independent of the vehicle's confirmed odometer.
export const mileageReadings = pgTable('mileage_readings', {
  id: text().primaryKey(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  vehicleId: text().notNull(),
  odometer: integer().notNull(),
  notes: text(),
  source: text().notNull().default('manual'),
  recordedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('mileage_readings_owner_vehicle').on(t.userId, t.vehicleId, t.recordedAt),
  foreignKey({ name: 'mileage_reading_owner_vehicle_fk', columns: [t.vehicleId, t.userId], foreignColumns: [vehicles.id, vehicles.userId] }).onDelete('cascade'),
]);

export const mileageReadingCorrections = pgTable('mileage_reading_corrections', {
  id: text().primaryKey(),
  readingId: text().notNull().references(() => mileageReadings.id,{onDelete:'cascade'}),
  previousOdometer: integer().notNull(),
  correctedOdometer: integer().notNull(),
  reason: text().notNull(),
  createdAt: timestamp({withTimezone:true}).notNull().defaultNow(),
});

export const gpsTrips = pgTable('gps_trips', {
  id: text().primaryKey(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  vehicleId: text().notNull(),
  distanceMeters: integer().notNull(),
  durationSeconds: integer().notNull(),
  startedAt: timestamp({ withTimezone: true }).notNull(),
  endedAt: timestamp({ withTimezone: true }).notNull(),
  source: text().notNull().default('browser-gps'),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  index('gps_trips_owner_vehicle').on(t.userId, t.vehicleId, t.startedAt),
  foreignKey({ name: 'gps_trip_owner_vehicle_fk', columns: [t.vehicleId, t.userId], foreignColumns: [vehicles.id, vehicles.userId] }).onDelete('cascade'),
]);

export const mileageReminderPreferences = pgTable('mileage_reminder_preferences', {
  userId: text().primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  frequencyDays: integer().notNull().default(3),
  enabled: boolean().notNull().default(true),
  lastSentAt: timestamp({ withTimezone: true }),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const records = pgTable(
  'records',
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    vehicleId: text()
      .notNull()
      .references(() => vehicles.id, { onDelete: 'cascade' }),
    kind: text().notNull(),
    category: text().notNull(),
    title: text().notNull(),
    date: text(),
    expiresAt: text(),
    nextKm: integer(),
    odometer: integer(),
    amountBani: integer().notNull().default(0),
    amountKnown: boolean().notNull().default(true),
    provider: text(),
    number: text(),
    notes: text(),
    parts: text(),
    cancelled: boolean().notNull().default(false),
    revision: integer().notNull().default(1),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('record_owner').on(t.userId)],
);
export const files = pgTable('files', {
  id: text().primaryKey(),
  userId: text()
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  recordId: text()
    .notNull()
    .references(() => records.id, { onDelete: 'cascade' }),
  name: text().notNull(),
  mime: text().notNull(),
  data: text().notNull(),
  size: integer().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const subscriptions = pgTable('subscriptions', {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  customerId: text().unique(),
  subscriptionId: text().unique(),
  refundedInvoiceId: text(),
  status: text().notNull().default('free'),
  periodEnd: timestamp({ withTimezone: true }),
  cancelAtPeriodEnd: boolean().notNull().default(false),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const notifications = pgTable(
  'notifications',
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    recordId: text()
      .notNull()
      .references(() => records.id, { onDelete: 'cascade' }),
    revision: integer().notNull(),
    channel: text().notNull(),
    offset: text().notNull(),
    localDate: text().notNull(),
    status: text().notNull().default('pending'),
    attempts: integer().notNull().default(0),
    nextAttemptAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    lockedAt: timestamp({ withTimezone: true }),
    message: text().notNull(),
    error: text(),
    providerId: text(),
    readAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('notification_dedupe').on(t.recordId, t.revision, t.channel, t.offset),
    index('notification_queue').on(t.status, t.nextAttemptAt),
  ],
);
export const pushes = pgTable('pushes', {
  id: text().primaryKey(),
  userId: text()
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  endpoint: text().notNull().unique(),
  keys: jsonb().$type<{ p256dh: string; auth: string }>().notNull(),
});
export const webhookEvents = pgTable('webhook_events', {
  id: text().primaryKey(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const jobRuns = pgTable('job_runs', {
  id: text().primaryKey(),
  startedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp({ withTimezone: true }),
  status: text().notNull(),
  queued: integer().default(0),
  sent: integer().default(0),
});
export const support = pgTable('support', {
  id: text().primaryKey(),
  userId: text()
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  message: text().notNull(),
  status: text().notNull().default('open'),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const settings = pgTable('settings', { key: text().primaryKey(), value: jsonb().notNull() });
export const invoices = pgTable('invoices', {
  livemode: boolean().notNull().default(false),
  id: text().primaryKey(),
  userId: text()
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  amountBani: integer().notNull(),
  currency: text().notNull(),
  status: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const recordHistory = pgTable('record_history', {
  id: text().primaryKey(),
  userId: text()
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  recordId: text()
    .notNull()
    .references(() => records.id, { onDelete: 'cascade' }),
  snapshot: jsonb().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const deliveryAttempts = pgTable('delivery_attempts', {
  id: text().primaryKey(),
  notificationId: text()
    .notNull()
    .references(() => notifications.id, { onDelete: 'cascade' }),
  status: text().notNull(),
  error: text(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const audit = pgTable('audit', {
  id: text().primaryKey(),
  actorId: text().references(() => user.id, { onDelete: 'set null' }),
  action: text().notNull(),
  target: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const requestLimits = pgTable('request_limits', {
  key: text().primaryKey(),
  count: integer().notNull().default(1),
  window: timestamp({ withTimezone: true }).notNull(),
});

export const emailEvents = pgTable(
  'email_events',
  {
    id: text().primaryKey(),
    providerId: text().notNull(),
    status: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('email_event_provider').on(t.providerId)],
);
export const vehiclePhotos = pgTable('vehicle_photos', {
  vehicleId: text()
    .primaryKey()
    .references(() => vehicles.id, { onDelete: 'cascade' }),
  userId: text()
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' }),
  mime: text().notNull(),
  data: text().notNull(),
  size: integer().notNull(),
});

export const supportThreads = pgTable(
  'support_threads',
  {
    assignedTo: text().references(() => user.id, { onDelete: 'set null' }),
    workingAt: timestamp({ withTimezone: true }),
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    title: text().notNull(),
    category: text().notNull().default('other'),
    language: text(),
    platform: text(),
    status: text().notNull().default('open'),
    completedAt: timestamp({ withTimezone: true }),
    trashedAt: timestamp({ withTimezone: true }),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('support_thread_owner').on(t.userId), index('support_thread_status').on(t.status)],
);
export const supportChatMessages = pgTable(
  'support_chat_messages',
  {
    id: text().primaryKey(),
    threadId: text()
      .notNull()
      .references(() => supportThreads.id, { onDelete: 'cascade' }),
    authorId: text().references(() => user.id, { onDelete: 'set null' }),
    authorName: text().notNull(),
    authorRole: text().notNull(),
    body: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('support_message_thread').on(t.threadId, t.createdAt)],
);
export const supportParticipants = pgTable(
  'support_participants',
  {
    threadId: text()
      .notNull()
      .references(() => supportThreads.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    joinedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('support_participant_unique').on(t.threadId, t.userId)],
);

export const premiumGrants = pgTable(
  'premium_grants',
  {
    id: text().primaryKey(),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    grantedBy: text().references(() => user.id, { onDelete: 'set null' }),
    grantedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp({ withTimezone: true }),
    revokedAt: timestamp({ withTimezone: true }),
    revokedBy: text().references(() => user.id, { onDelete: 'set null' }),
    note: text().notNull().default(''),
  },
  (t) => [index('premium_grant_owner').on(t.userId)],
);
export const accountRestrictions = pgTable('account_restrictions', {
  userId: text()
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  suspendedAt: timestamp({ withTimezone: true }),
  reason: text().notNull().default(''),
  updatedBy: text().references(() => user.id, { onDelete: 'set null' }),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const billingPrices = pgTable('billing_prices', {
  id: text().primaryKey(),
  interval: text().notNull(),
  amountBani: integer().notNull(),
  currency: text().notNull().default('ron'),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const supportReads = pgTable(
  'support_reads',
  {
    threadId: text()
      .notNull()
      .references(() => supportThreads.id, { onDelete: 'cascade' }),
    userId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    lastReadAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('support_reads_unique').on(t.threadId, t.userId)],
);
export const supportChatFiles = pgTable(
  'support_chat_files',
  {
    id: text().primaryKey(),
    threadId: text()
      .notNull()
      .references(() => supportThreads.id, { onDelete: 'cascade' }),
    messageId: text()
      .notNull()
      .references(() => supportChatMessages.id, { onDelete: 'cascade' }),
    authorId: text().references(() => user.id, { onDelete: 'set null' }),
    name: text().notNull(),
    mime: text().notNull(),
    data: text().notNull(),
    size: integer().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('support_files_thread').on(t.threadId)],
);

export const supportMessages = pgTable(
  'support_messages',
  {
    id: text().primaryKey(),
    threadId: text()
      .notNull()
      .references(() => support.id, { onDelete: 'cascade' }),
    authorId: text()
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    authorRole: text().notNull().default('user'),
    message: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('support_messages_thread').on(t.threadId, t.createdAt, t.id)],
);

export const communicationPreferences = pgTable('communication_preferences', {
  userId: text().primaryKey().references(() => user.id, { onDelete: 'cascade' }),
  transactional: boolean().notNull().default(true),
  promotional: boolean().notNull().default(false),
  categories: jsonb().$type<Record<string, boolean>>().notNull().default({}),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const mailConsents = pgTable('mail_consents', {
  id: text().primaryKey(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  preferences: jsonb().notNull(),
  source: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, t => [index('mail_consents_user').on(t.userId, t.createdAt)]);
export const mailSuppressions = pgTable('mail_suppressions', {
  addressHash: text().primaryKey(),
  reason: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
export const mailCampaigns = pgTable('mail_campaigns', {
  id: text().primaryKey(),
  actorId: text().references(() => user.id, { onDelete: 'set null' }),
  source: text().notNull().default('manual'),
  template: text().notNull(),
  category: text().notNull(),
  subject: text().notNull(),
  message: text().notNull(),
  ctaLabel: text().notNull(),
  ctaPath: text().notNull(),
  fingerprint: text().notNull(),
  status: text().notNull().default('draft'),
  scheduledAt: timestamp({ withTimezone: true }),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, t => [index('mail_campaigns_created').on(t.createdAt), index('mail_campaigns_schedule').on(t.status,t.scheduledAt)]);
export const mailDeliveries = pgTable('mail_deliveries', {
  id: text().primaryKey(),
  campaignId: text().notNull().references(() => mailCampaigns.id, { onDelete: 'cascade' }),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  dedupeKey: text().notNull().unique(),
  recipientEmail: text(),
  status: text().notNull().default('draft'),
  error: text(),
  providerId: text(),
  context: jsonb().$type<{ subscriptionId?: string; periodEnd?: string; invoiceId?: string; grantId?: string; retryCount?: number; month?: string; threadId?: string; vehicleId?: string }>().notNull().default({}),
  attemptedAt: timestamp({ withTimezone: true }),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, t => [index('mail_delivery_campaign_status').on(t.campaignId,t.status), index('mail_delivery_provider').on(t.providerId)]);

export const mechanicShares=pgTable('mechanic_shares',{
 id:text().primaryKey(),userId:text().notNull().references(()=>user.id,{onDelete:'cascade'}),
 tokenHash:text().notNull().unique(),snapshot:jsonb().notNull(),fileIds:jsonb().$type<string[]>().notNull(),
 expiresAt:timestamp({withTimezone:true}).notNull(),revoked:boolean().notNull().default(false),createdAt:timestamp({withTimezone:true}).notNull().defaultNow(),
},t=>[index('mechanic_share_owner').on(t.userId)]);

export const subscriptionExtensions=pgTable('subscription_extensions',{
 id:text().primaryKey(),userId:text().notNull().references(()=>user.id,{onDelete:'cascade'}),sessionId:text().notNull().unique(),paymentIntent:text(),months:integer().notNull(),amountBani:integer().notNull(),status:text().notNull().default('pending'),startsAt:timestamp({withTimezone:true}),endsAt:timestamp({withTimezone:true}),createdAt:timestamp({withTimezone:true}).notNull().defaultNow(),
},t=>[index('subscription_extension_owner').on(t.userId),uniqueIndex('subscription_extension_pending').on(t.userId).where(sql`${t.status} IN ('pending','processing')`)]);

export const autoAiTurns = pgTable('autocare_ai_turns', {
  id: text().primaryKey(),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  vehicleId: text().notNull().references(() => vehicles.id, { onDelete: 'cascade' }),
  question: text().notNull(),
  answer: text().notNull(),
  conversationId: text(),
  feedback: integer(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, t => [index('autocare_ai_owner_vehicle').on(t.userId, t.vehicleId, t.createdAt)]);

export const supportOperations = pgTable('support_thread_operations', {
  threadId: text().primaryKey().references(() => supportThreads.id, { onDelete: 'cascade' }),
  priority: text().notNull().default('normal'),
  workflow: text().notNull().default('working'),
  rating: integer(),
});

export const supportInternalNotes = pgTable('support_internal_notes', {
  id: text().primaryKey(),
  threadId: text().notNull().references(() => supportThreads.id, { onDelete: 'cascade' }),
  authorId: text().references(() => user.id, { onDelete: 'set null' }),
  body: text().notNull(),
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, t => [index('support_notes_thread_time').on(t.threadId, t.createdAt)]);

export const supportTyping = pgTable('support_typing', {
  threadId: text().notNull().references(() => supportThreads.id, { onDelete: 'cascade' }),
  userId: text().notNull().references(() => user.id, { onDelete: 'cascade' }),
  typingAt: timestamp({ withTimezone: true }),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});

export const nativePushTokens = pgTable('native_push_tokens', {
  token: text().primaryKey(),
  userId: text('user_id').notNull().references(() => user.id, {onDelete:'cascade'}),
  updatedAt: timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
  releaseDevice:jsonb('release_device').$type<ReleaseDevice>(),
}, t => [index('native_push_user').on(t.userId)]);

export const playSubscriptions = pgTable('play_subscriptions', {
  tokenHash:text().primaryKey(),
  userId:text().notNull().references(()=>user.id,{onDelete:'cascade'}),
  productId:text().notNull(),
  expiresAt:timestamp({withTimezone:true}).notNull(),
  active:boolean().notNull().default(false),
  updatedAt:timestamp({withTimezone:true}).notNull().defaultNow(),
},t=>[index('play_subscription_owner').on(t.userId)]);

export const feedbackItems = pgTable('feedback_items', {
  id:text().primaryKey(), userId:text().notNull().references(()=>user.id,{onDelete:'cascade'}),
  clientId:text().notNull(), category:text().notNull(), area:text().notNull().default('general'),
  rating:integer(), message:text().notNull(), fingerprint:text().notNull(),
  status:text().notNull().default('new'), priority:text().notNull().default('normal'), revision:integer().notNull().default(1),
  createdAt:timestamp({withTimezone:true}).notNull().defaultNow(),updatedAt:timestamp({withTimezone:true}).notNull().defaultNow(),
},t=>[uniqueIndex('feedback_client_dedupe').on(t.userId,t.clientId),index('feedback_owner_date').on(t.userId,t.createdAt),index('feedback_queue').on(t.status,t.priority,t.updatedAt)]);
export const feedbackReplies=pgTable('feedback_replies',{
 id:text().primaryKey(),feedbackId:text().notNull().references(()=>feedbackItems.id,{onDelete:'cascade'}),
 authorId:text().references(()=>user.id,{onDelete:'set null'}),authorRole:text().notNull(),message:text().notNull(),clientId:text().notNull(),createdAt:timestamp({withTimezone:true}).notNull().defaultNow(),
},t=>[uniqueIndex('feedback_reply_dedupe').on(t.feedbackId,t.clientId)]);
export const feedbackFiles=pgTable('feedback_files',{
 id:text().primaryKey(),feedbackId:text().notNull().references(()=>feedbackItems.id,{onDelete:'cascade'}),name:text().notNull(),mime:text().notNull(),size:integer().notNull(),data:text().notNull(),createdAt:timestamp({withTimezone:true}).notNull().defaultNow(),
},t=>[index('feedback_file_parent').on(t.feedbackId)]);
export const feedbackEvents=pgTable('feedback_events',{
 id:text().primaryKey(),feedbackId:text().notNull().references(()=>feedbackItems.id,{onDelete:'cascade'}),actorId:text().references(()=>user.id,{onDelete:'set null'}),action:text().notNull(),details:jsonb().$type<Record<string,string>>().notNull().default({}),createdAt:timestamp({withTimezone:true}).notNull().defaultNow(),
},t=>[index('feedback_event_parent').on(t.feedbackId,t.createdAt)]);
export const feedbackPreferences=pgTable('feedback_preferences',{
 userId:text().primaryKey().references(()=>user.id,{onDelete:'cascade'}),dismissedAt:timestamp({withTimezone:true}),invitedAt:timestamp({withTimezone:true}),submittedAt:timestamp({withTimezone:true}),
});
export const feedbackNotices=pgTable('feedback_notices',{
 id:text().primaryKey(),userId:text().notNull().references(()=>user.id,{onDelete:'cascade'}),feedbackId:text().notNull().references(()=>feedbackItems.id,{onDelete:'cascade'}),kind:text().notNull(),readAt:timestamp({withTimezone:true}),pushState:text().notNull().default('pending'),createdAt:timestamp({withTimezone:true}).notNull().defaultNow(),
},t=>[index('feedback_notice_owner').on(t.userId,t.readAt)]);

export const appReleases = pgTable('app_releases',{
  id:text().primaryKey(),
  details:jsonb().$type<ReleaseDraft>().notNull(),
  approvedAt:timestamp('approved_at',{withTimezone:true}),
  createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
});

export const appReleaseDeliveries = pgTable('app_release_deliveries',{
  releaseId:text('release_id').notNull().references(()=>appReleases.id,{onDelete:'cascade'}),
  token:text().notNull().references(()=>nativePushTokens.token,{onDelete:'cascade'}),
  state:text().notNull().default('claimed'),
}, t=>[primaryKey({columns:[t.releaseId,t.token]})]);
