import {createHash, randomUUID} from 'node:crypto';
import {eq} from 'drizzle-orm';
import {z} from 'zod';
import {auth} from '../src/lib/auth';
import {closeLocalDb,db} from '../src/lib/db';
import {origin} from '../src/lib/config';
import {premiumGrants,user,vehicles} from '../src/lib/schema';
import {GET} from '../src/app/api/v1/[...path]/route';

const branch = 'feature/signature-26-qa-followup';
const alias = 'https://auto-care-git-feature-signature-26-qa-followup-auto-care4.vercel.app';
const fixtures = z.object({
  run:z.string().regex(/^[a-f0-9]{12}$/),
  expires:z.iso.datetime(),
  passwords:z.tuple([z.string().min(24),z.string().min(24),z.string().min(24)]),
}).strict();

async function seed(fingerprint:string, config:string) {
  if (process.env.AUTOCARE_QA_DATABASE_FINGERPRINT !== fingerprint || origin() !== alias ||
      process.env.AUTOCARE_PREVIEW_DEMO === 'true') throw new Error('Unverified QA database or origin');
  const {run,expires,passwords} = fixtures.parse(JSON.parse(config));
  const until = new Date(expires);
  if (until.getTime() <= Date.now() || until.getTime() > Date.now()+7*86400_000)
    throw new Error('QA fixture expiry must be within seven days');

  const roles = ['free','premium','secondary'] as const;
  const addresses = roles.map(role=>`signature292-${run}-${role}@autocare-qa.invalid`);
  const inbox = new Map<string,string>();
  const network = globalThis.fetch;
  process.env.AUTOCARE_REQUIRE_EMAIL_VERIFICATION = 'true';
  process.env.RESEND_API_KEY = 'isolated-qa-mail-capture';
  process.env.EMAIL_FROM = 'AutoCare QA <verification@autocare-qa.invalid>';
  globalThis.fetch = async (input,init) => {
    if (String(input) !== 'https://api.resend.com/emails' || typeof init?.body !== 'string')
      throw new Error('Network delivery is disabled during fixture preparation');
    const message = z.object({to:z.tuple([z.string()]),text:z.string()}).parse(JSON.parse(init.body));
    const recipient = message.to[0];
    if (!addresses.includes(recipient)) throw new Error('Unexpected QA mail recipient');
    const code = message.text.match(/(?:este|is): (\d{6})\b/)?.[1];
    if (code) inbox.set(recipient,code);
    return Response.json({id:randomUUID()});
  };

  function accountRequest(path:string,body:object) {
    return auth().handler(new Request(alias+'/api/auth/'+path,{method:'POST',
      headers:{Origin:alias,'Content-Type':'application/json','x-vercel-forwarded-for':'192.0.2.92'},
      body:JSON.stringify(body)}));
  }

  const sessions: {id:string;cookie:string;vehicleId:string}[] = [];
  try {
    for (const [index,role] of roles.entries()) {
      const email=addresses[index],password=passwords[index];
      const [existing] = await db().select({id:user.id,verified:user.emailVerified}).from(user).where(eq(user.email,email));
      if (!existing) {
        const response = await accountRequest('sign-up/email',{email,password,name:'Signature 29.2 QA '+role});
        if (!response.ok) throw new Error('QA registration failed: '+response.status);
      }
      if (!existing?.verified) {
        if (!inbox.has(email)) {
          const resend = await accountRequest('email-otp/send-verification-otp',{email,type:'email-verification'});
          if (!resend.ok) throw new Error('QA verification email failed: '+resend.status);
        }
        const otp = inbox.get(email);
        if (!otp) throw new Error('QA verification not received');
        const verify = await accountRequest('email-otp/verify-email',{email,otp});
        if (!verify.ok) throw new Error('QA verification failed: '+verify.status);
      }
      const signedIn = await accountRequest('sign-in/email',{email,password});
      if (!signedIn.ok) throw new Error('QA sign-in failed: '+signedIn.status);
      const account = z.object({user:z.object({id:z.string(),emailVerified:z.literal(true)})}).parse(await signedIn.json()).user;
      const cookie = signedIn.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
      if (!cookie) throw new Error('QA session cookie missing');
      if (index!==0)
        await db().insert(premiumGrants).values({id:'qa-292:'+run+':'+role,userId:account.id,
          expiresAt:until,note:'Temporary Signature 29.2 QA access'}).onConflictDoNothing();
      const [car] = await db().select({id:vehicles.id}).from(vehicles).where(eq(vehicles.userId,account.id)).limit(1);
      const vehicleId=car?.id ?? randomUUID();
      if (!car) await db().insert(vehicles).values({id:vehicleId,userId:account.id,brand:'Dacia',
        model:'Logan QA',year:2022,fuel:'Benzină',plate:'QA-'+(index+1),odometer:23000});
      sessions.push({id:account.id,cookie,vehicleId});
    }

    for (const [index,session] of sessions.entries()) {
      const result = await GET(new Request(alias+'/api/v1/dashboard',{headers:{cookie:session.cookie}}),
        {params:Promise.resolve({path:['dashboard']})});
      if (!result.ok) throw new Error('QA dashboard is unavailable: '+result.status);
      const dashboard = z.object({premium:z.boolean(),vehicles:z.array(z.object({id:z.string()}))}).parse(await result.json());
      if (dashboard.premium !== (index!==0) || dashboard.vehicles.length!==1 ||
          dashboard.vehicles[0].id!==session.vehicleId)
        throw new Error('QA entitlement or account isolation mismatch');
    }
    console.log(JSON.stringify({event:'autocare_qa_accounts',registered:3,verified:3,sessions:3,isolated:3,
      premiumGrantsExpire:expires,commit:process.env.VERCEL_GIT_COMMIT_SHA}));
  } finally {
    globalThis.fetch = network;
    await closeLocalDb();
  }
}

async function main() {
  if (process.env.VERCEL_ENV!=='preview' || process.env.VERCEL_GIT_COMMIT_REF!==branch) return;
  const connection = new URL(process.env.DATABASE_URL ?? '');
  const hostname=connection.hostname.replace(/-pooler\./,'.');
  const fingerprint=createHash('sha256').update(hostname+connection.pathname).digest('hex');
  console.log(JSON.stringify({event:'autocare_qa_database',fingerprint,commit:process.env.VERCEL_GIT_COMMIT_SHA}));
  if (process.env.AUTOCARE_QA_FIXTURES) await seed(fingerprint,process.env.AUTOCARE_QA_FIXTURES);
}

main().catch(error=>{
  // Never publish the DSN, provider payload or fixture credentials in build output.
  console.error(JSON.stringify({event:'autocare_qa_bootstrap_failed',step:error instanceof Error &&
    /^(?:QA |Unexpected |Unverified |Network delivery)/.test(error.message)?error.message:'invalid configuration or database response'}));
  process.exitCode=1;
});
