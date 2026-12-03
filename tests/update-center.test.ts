import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {migrate} from '../scripts/migrate';
import {closeLocalDb} from '../src/lib/db';
import {readAndroidRelease} from '../src/lib/android-release';
import {approveRelease, dispatchReleasePush, releaseNotes, releaseOverview, saveRelease} from '../src/lib/release-center';
import {canNotifyDevice, isAndroidUpdate, releaseProgress, snoozeDuration, type ReleaseDevice, type ReleaseDraft} from '../src/lib/update-center';

process.env.LOCAL_DATABASE_PATH='memory';
before(migrate);
after(closeLocalDb);

test('the published Android artifact matches the manifest and rejects redirected and mismatched paths',async()=>{
  const release=readAndroidRelease();
  assert.ok(release);
  const bytes=await readFile('public'+release.url);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),release.sha256);
  assert.ok(isAndroidUpdate(release));
  assert.equal(isAndroidUpdate({...release,url:'https://example.invalid'+release.url}),false);
  assert.equal(isAndroidUpdate({...release,versionCode:0}),false);
});

test('snooze is bounded and progress is shown only when the actual total is available',()=>{
  assert.equal(snoozeDuration(),24*3600000);
  assert.equal(snoozeDuration(999),168*3600000);
  assert.equal(releaseProgress(21,-1),undefined);
  assert.equal(releaseProgress(101,100),undefined);
  assert.equal(releaseProgress(21,40),52);
});

test('only an older compatible direct distribution can receive the APK announcement',()=>{
  const device:ReleaseDevice={version:'1.7.5',versionCode:26,channel:'direct',language:'en',sdkInt:34};
  assert.ok(canNotifyDevice(device,27,24));
  assert.equal(canNotifyDevice(device,26,24),false);
  assert.equal(canNotifyDevice(device,27,35),false);
  assert.equal(canNotifyDevice({...device,channel:'play'},27,24),false);
  assert.equal(canNotifyDevice(null,27,24),false);
});

test('Founder can store a draft, which is hidden from the public feed and cannot dispatch in Preview',async()=>{
  const old=process.env.VERCEL_ENV;
  process.env.VERCEL_ENV='preview';
  try {
    const draft:ReleaseDraft={version:'1.7.6',versionCode:27,platform:'direct',title:{ro:'Ediția nouă',en:'New edition'},changes:{ro:['Interfață nouă'],en:['New interface']},snoozeHours:24,critical:false};
    const row=await saveRelease(draft);
    assert.equal(row.approvedAt,null);
    assert.equal(await releaseNotes(row.id),undefined);
    assert.equal((await saveRelease({...draft,snoozeHours:36})).details.snoozeHours,36);
    assert.equal((await releaseOverview()).releases.length,1);
    await assert.rejects(approveRelease(row.id),/disponibilă în producție/);
    assert.deepEqual(await dispatchReleasePush(),{accepted:0,failed:0});
  } finally { if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old; }
});

test('release dispatch claims each eligible device once and respects channel, locale and push preferences',async()=>{
  const {db}=await import('../src/lib/db');
  const {appReleases,user,profiles,nativePushTokens,appReleaseDeliveries}=await import('../src/lib/schema');
  const old=process.env.VERCEL_ENV, oldProvider=process.env.AUTOCARE_FIREBASE_SERVICE_ACCOUNT;
  process.env.VERCEL_ENV='production';
  process.env.AUTOCARE_FIREBASE_SERVICE_ACCOUNT='test-only-injected-sender';
  try {
    const draft:ReleaseDraft={version:'1.7.7',versionCode:28,platform:'direct',title:{ro:'Ediția nouă',en:'New edition'},changes:{ro:['Interfață nouă'],en:['New interface']},snoozeHours:24,critical:false};
    await db().insert(appReleases).values({id:'direct:28',details:draft,approvedAt:new Date()});
    for (const [id,language,channel,versionCode,pushEnabled] of [
      ['older','en','direct',27,true],['equal','ro','direct',28,true],['store','ro','play',27,true],['opted-out','ro','direct',27,false],
    ] as const) {
      await db().insert(user).values({id,name:id,email:id+'@example.invalid'});
      await db().insert(profiles).values({userId:id,pushEnabled});
      await db().insert(nativePushTokens).values({token:id,userId:id,releaseDevice:{version:'1.7.6',versionCode,channel,language}});
    }
    const sends:string[][]=[];
    const send:Parameters<typeof dispatchReleasePush>[1]=async(token,id,_release,language)=>{
      sends.push([token,id,language]);
      return 'fake-provider-message';
    };
    const load=()=>Promise.resolve({version:'1.7.7',versionCode:28,url:'/downloads/AutoCare-1.7.7.apk'});
    const results=await Promise.all([dispatchReleasePush(load,send),dispatchReleasePush(load,send)]);
    assert.equal(results.reduce((sum,result)=>sum+result.accepted,0),1);
    assert.deepEqual(sends,[['older','autocare-release-28','en']]);
    assert.deepEqual(await dispatchReleasePush(load,send),{accepted:0,failed:0});
    assert.equal((await db().select().from(appReleaseDeliveries))[0]?.state,'accepted');
  } finally {
    if(old===undefined)delete process.env.VERCEL_ENV;else process.env.VERCEL_ENV=old;
    if(oldProvider===undefined)delete process.env.AUTOCARE_FIREBASE_SERVICE_ACCOUNT;else process.env.AUTOCARE_FIREBASE_SERVICE_ACCOUNT=oldProvider;
  }
});
