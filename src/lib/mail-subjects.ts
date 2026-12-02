import { englishEmailCopy } from './email-copy-en';
import { emailTemplates, type EmailTemplate } from './email-templates';
import { mailTopic } from './mail-topics';

const legacyEnglishSubjects: Partial<Record<EmailTemplate, string>> = {
  monthly_report: 'Your monthly vehicle report',
  onboarding_guide: 'A quick guide to setting up AutoCare',
  auto_tips: 'Service planning tips for your vehicle',
  vehicle_added: 'Your first vehicle is in the garage',
  feedback_received: 'We received your AutoCare feedback',
  invoice_help: 'How to find an AutoCare invoice',
  subscription_cancelled: 'Automatic renewal is switched off',
  export_help: 'How to download garage reports',
  map_help: 'How to enable precise location on the map',
  service_folder: 'Share a temporary vehicle file with a workshop',
  first_vehicle: 'Add your first vehicle and its documents',
  incident_open: 'We are looking into your report',
  incident_progress: 'An update on the reported incident',
  incident_resolved: 'Check the reported issue after the fix',
  android_update: 'Check the current Android release',
  update_failed: 'What to do if the Android update fails',
  permissions_help: 'Review Android permissions for AutoCare',
  gps_review: 'A mileage or route review from SmartDrive',
  bluetooth_help: 'Choose the correct car Bluetooth device',
  offline_help: 'Getting your saved trips online again',
  account_security: 'Review the security of your AutoCare account',
  planned_outage: 'Details of planned service availability',
  data_request: 'Access your AutoCare account data',
  itp: 'An upcoming vehicle inspection deadline',
  rca: 'A reminder to review your RCA policy',
  vignette: 'Review your road vignette before travel',
  oil_change: 'Review the next oil change interval',
  service_due: 'An upcoming maintenance deadline',
  tires: 'Review the next tyre service',
  gps_setup: 'Configure navigation on your Android phone',
  gps_sync: 'Check that your trip synced correctly',
  app_update: 'Look for the latest AutoCare version',
  maintenance_notice: 'Check the upcoming maintenance schedule',
  support_reply: 'You have a new support reply',
  support_received: 'We have recorded your support request',
  support_resolved: 'Review the outcome of your support request',
  document_update: 'Check the latest changes to a saved document',
  premium_grant: 'Your AutoCare Premium access',
  feedback: 'Share your views on AutoCare',
  feature_news: 'See the latest features in your account',
  special_offer: 'Explore the Premium plans shown in your account',
  gmail_test: 'AutoCare Gmail delivery test',
  welcome: 'Start with your AutoCare garage',
  verification: 'One step to verify your AutoCare account',
  password_reset: 'Reset your AutoCare password securely',
  premium_expiry: 'Review the date your Premium plan ends',
  payment_receipt: 'View your AutoCare payment receipt',
  release_news: 'Notes for the latest AutoCare release',
  renewal: 'Your AutoCare subscription renewal',
  payment_failed: 'Check the status of your subscription payment',
  administrative: 'A notice for your AutoCare account',
  promotional: 'See what AutoCare can do for your garage',
  reminder: 'Review upcoming vehicle deadlines',
};

export type MailSubject = {
  id: string;
  template: EmailTemplate;
  topic: string;
  tone: 'standard' | 'short';
  ro: string;
  en: string;
};

const withoutBrand = (value: string) => value.replace(/^AutoCare\s*[—–-]\s*/i, '').trim();
const localizedTitle = {
  itp: ['Pregătește următoarea inspecție ITP', 'Prepare for your next roadworthiness check'],
  document_update: ['Revizuiește documentul modificat', 'Review the edited document record'],
  maintenance_notice: ['Verifică disponibilitatea în timpul mentenanței', 'Check availability during maintenance'],
  android_update: ['Compară versiunea Android instalată', 'Compare your installed Android release'],
  release_news: ['Consultă schimbările din versiunea nouă', 'Read about the changes in the new release'],
  administrative: ['Consultă informarea administrativă', 'Read the administrative notice'],
  feedback_received: ['Feedbackul tău este înregistrat', 'Your feedback is on record'],
} satisfies Partial<Record<EmailTemplate, readonly [string, string]>>;

export const mailSubjects: MailSubject[] = (Object.keys(emailTemplates) as EmailTemplate[]).flatMap(template => {
  const ro = emailTemplates[template];
  const en = englishEmailCopy[template];
  const overrides = (localizedTitle as Partial<Record<EmailTemplate, readonly [string, string]>>)[template];
  const base = { template, topic: mailTopic(template) };
  return [
    { ...base, tone: 'standard', id: template, ro: withoutBrand(ro.subject), en: withoutBrand(legacyEnglishSubjects[template] ?? en.subject ?? en.title) },
    { ...base, tone: 'short', id: template + ':short', ro: overrides?.[0] ?? ro.title, en: overrides?.[1] ?? en.title },
  ];
});
