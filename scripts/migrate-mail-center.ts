// Apply the reviewed additive migrations after a successful production build.
import { readFile } from 'node:fs/promises';
import { sql } from 'drizzle-orm';
import { db, closeLocalDb } from '../src/lib/db';
async function main() {
  // Git branch previews do not share production database credentials.
  // Keep the production migration mandatory; visual previews never mutate a database.
  if (process.env.VERCEL_ENV !== 'production' && !(process.env.RENDER === 'true' && process.env.NODE_ENV === 'production')) {
    console.log('Mail Center migration skipped outside production; production migration remains required.');
    return;
  }
  if (process.env.DATABASE_URL) {
    const url = new URL(process.env.DATABASE_URL);
    if (url.hostname.endsWith('.neon.tech')) url.hostname = url.hostname.replace('-pooler.', '.');
    process.env.DATABASE_URL = url.toString();
  }
  const migrations = ['0010_mail_center.sql', '0011_mechanic_shares.sql', '0012_subscription_extensions.sql', '0013_ai_support_workspace.sql', '0014_ai_conversations.sql', '0015_manual_reading_notes.sql', '0016_native_push.sql', '0017_play_subscriptions.sql', '0018_account_alert_defaults.sql', '0019_feedback.sql', '0020_email_identity.sql', '0021_feedback_opinions.sql', '0022_mileage_corrections.sql', '0023_email_communication.sql', '0024_support_conversation_metadata.sql', '0025_vehicle_owner_normalized_vin.sql', '0026_release_center.sql', '0027_vehicle_specifications.sql'];
  const sources = await Promise.all(migrations.map(name => readFile('migrations/' + name, 'utf8')));
  const source = sources.join('\n--> statement-breakpoint\n');
  await db().transaction(async (tx) => {
    for (const statement of source.split('--> statement-breakpoint').filter((x) => x.trim()))
      await tx.execute(sql.raw(statement));
    await tx.execute(
      sql`CREATE TABLE IF NOT EXISTS autocare_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())`,
    );
    for (const name of migrations) await tx.execute(sql`INSERT INTO autocare_migrations(name) VALUES(${name}) ON CONFLICT DO NOTHING`);
  });
  console.log('Additive migrations completed.');
}
main()
  .then(async () => {
    await closeLocalDb();
    process.exit(0);
  })
  .catch((error: { cause?: { code?: string; constraint?: string }; code?: string; constraint?: string }) => {
    const failure = error.cause ?? error;
    if (failure.code === '23505' && failure.constraint === 'vehicle_owner_normalized_vin') {
      console.error('Production migration blocked by existing duplicate VINs within an account.');
    } else {
      console.error('Mail Center migration failed. No connection details are logged.');
    }
    process.exit(1);
  });
