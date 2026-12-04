import { and, eq } from 'drizzle-orm';
import { getApps, initializeApp, cert } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { db } from './db';
import { supportAppDestination } from './app-links';
import type {ReleaseDraft} from './update-center';
import { nativePushTokens } from './schema';

export function nativePushConfigured() { return !!process.env.AUTOCARE_FIREBASE_SERVICE_ACCOUNT; }
function messaging() {
  const name = 'autocare-push';
  const app = getApps().find(app => app.name === name) ?? initializeApp({
    credential: cert(JSON.parse(process.env.AUTOCARE_FIREBASE_SERVICE_ACCOUNT || '{}')),
  }, name);
  return getMessaging(app);
}
/** Notification payloads are displayed by Android while the WebView is suspended. */
export async function sendNativePush(uid: string, payload: {id:string;title:string;body:string;supportThreadId?:string}, send = (message: Parameters<ReturnType<typeof getMessaging>['send']>[0]) => messaging().send(message)) {
  const tokens = await db().select().from(nativePushTokens).where(eq(nativePushTokens.userId, uid));
  if (!tokens.length) return 0;
  if (!nativePushConfigured()) throw new Error('NATIVE_PUSH_NOT_CONFIGURED');
  let accepted = 0;
  let providerError: unknown;
  for (const row of tokens) {
    try {
      await send({token:row.token,notification:{title:payload.title,body:payload.body},
        data:{notificationId:payload.id,url:payload.id.startsWith('support-')
          ? (payload.supportThreadId ? supportAppDestination(payload.supportThreadId) : '/cont?tab=Centru%20de%20suport')
          : payload.id.startsWith('feedback-team-')?'/cont?tab=Feedback%20utilizatori':payload.id.startsWith('feedback-')?'/cont?tab=Feedback':'/cont?tab=Notific%C4%83ri'},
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
