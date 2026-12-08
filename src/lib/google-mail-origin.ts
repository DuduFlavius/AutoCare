/** Match the public OAuth origin, including HTTPS terminated by Render's edge proxy. */
export function isGoogleMailProductionRequest(request:Request,callback:string,renderProxy=false){
 try {
  const expected=new URL(callback);
  const actual=new URL(request.url);
  if(request.method!=='GET'&&request.headers.get('origin')!==expected.origin)return false;
  if(actual.origin===expected.origin)return true;
  // Forwarded headers are considered only on the configured Render deployment.
  // Require the actual Host too: a forwarded host alone never establishes trust.
  if(!renderProxy||expected.protocol!=='https:')return false;
  const host=request.headers.get('host')?.trim().toLowerCase();
  const forwardedHost=request.headers.get('x-forwarded-host')?.trim().toLowerCase();
  return host===expected.host&&request.headers.get('x-forwarded-proto')==='https'&&(!forwardedHost||forwardedHost===expected.host);
 }catch{return false;}
}

/** Gmail in Preview is limited to one branch and one manual test recipient. */
export function googleMailQaRecipient(env: Record<string, string | undefined> = process.env) {
 const recipient = env.AUTOCARE_GMAIL_QA_RECIPIENT?.trim().toLowerCase();
 return env.VERCEL_ENV === 'preview' &&
  !!env.AUTOCARE_GMAIL_QA_BRANCH &&
  env.VERCEL_GIT_COMMIT_REF === env.AUTOCARE_GMAIL_QA_BRANCH &&
  env.AUTOCARE_MAIL_AUTOMATIONS_ENABLED === '0' &&
  env.AUTOCARE_MONTHLY_REVIEW_MAIL_ENABLED !== '1' &&
  recipient && /^[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+$/.test(recipient)
   ? recipient : null;
}
