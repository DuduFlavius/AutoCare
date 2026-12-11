import { and, eq } from 'drizzle-orm';
import { getApps, initializeApp, cert } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { db } from './db';
import type {ReleaseDraft} from './update-center';
import { nativePushTokens } from './schema';
import productionFirebase from '../../mobile/firebase/google-services.production.json';

export function nativePushCredentials(env: NodeJS.ProcessEnv = process.env) {
  if (env.VERCEL_ENV !== 'preview') return env.AUTOCARE_FIREBASE_SERVICE_ACCOUNT;
  const credentials = env.AUTOCARE_FIREBASE_QA_SERVICE_ACCOUNT;
  const project = env.AUTOCARE_FIREBASE_QA_PROJECT_ID;
  if (!credentials || !project || project === productionFirebase.project_info.project_id) return undefined;
  try {
    const account = JSON.parse(credentials);
    if (account.project_id === project && account.client_email && account.private_key) return credentials;
  } catch {
    return undefined;
  }
  return undefined;
}

export function nativePushConfigured() { return !!nativePushCredentials(); }
function messaging() {
  const credential = nativePushCredentials();
  if (!credential) throw new Error('NATIVE_PUSH_NOT_CONFIGURED');
  const account = JSON.parse(credential);
  const name = process.env.VERCEL_ENV === 'preview' ? `autocare-qa-push-${account.project_id}` : 'autocare-push';
  const app = getApps().find(app => app.name === name) ?? initializeApp({
    credential: cert(account),
  }, name);
  return getMessaging(app);
}
/** Notification payloads are displayed by Android while the WebView is suspended. */
export async function sendNativePush(uid: string, payload: {id:string;title:string;body:string}, send = (message: Parameters<ReturnType<typeof getMessaging>['send']>[0]) => messaging().send(message)) {
  const tokens = await db().select().from(nativePushTokens).where(eq(nativePushTokens.userId, uid));
  if (!tokens.length) return 0;
  if (!nativePushConfigured()) throw new Error('NATIVE_PUSH_NOT_CONFIGURED');
  let accepted = 0;
  let providerError: unknown;
  for (const row of tokens) {
    try {
      await send({token:row.token,notification:{title:payload.title,body:payload.body},
        data:{notificationId:payload.id,url:payload.id.startsWith('support-')?'/cont?tab=Centru%20de%20suport':payload.id.startsWith('feedback-team-')?'/cont?tab=Feedback%20utilizatori':payload.id.startsWith('feedback-')?'/cont?tab=Feedback':'/cont?tab=Notific%C4%83ri'},
        android:{priority:'high',ttl:3600000,notification:{channelId:'autocare-updates',tag:payload.id}}});
      accepted++;
    } catch (error) {
      const code = (error as {code?:string}).code;
      if (code === 'messaging/registration-token-not-registered' || code === 'messaging/invalid-registration-token') {
        await db().delete(nativePushTokens).where(and(eq(nativePushTokens.token,row.token),eq(nativePushTokens.userId,uid)));
      } else providerError ??= error;
    }
  }
  if(!accepted && providerError) throw new Error('NATIVE_PUSH_PROVIDER_ERROR', {cause:providerError});
  return accepted;
}


export async function sendReleasePush(token:string, id:string, release:ReleaseDraft, language:'ro'|'en', test=false) {
  if (!nativePushConfigured()) throw new Error('NATIVE_PUSH_NOT_CONFIGURED');
  const label = test ? 'Test · ' : '';
  return messaging().send({
    token,
    notification:{title:label+release.title[language], body:release.changes[language][0]},
    data:{kind:'release',notificationId:id,url:'/cont?update=1'},
    android:{priority:'normal',ttl:86400000,notification:{channelId:'autocare-updates',tag:id}},
  });
}
