import {after,before,test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {eq} from 'drizzle-orm';
import {db,closeLocalDb} from '../src/lib/db';
import {migrate} from '../scripts/migrate';
import * as schema from '../src/lib/schema';
import {GET,POST,PUT,DELETE} from '../src/app/api/v1/[...path]/route';
import {auth} from '../src/lib/auth';
import {askAutoAssistant} from '../src/lib/auto-assistant';
import {batteryAnomaly,estimateMarket,fuelSaving,signatureEntry,type SignatureEntry} from '../src/lib/signature28';
import {smoothUnmatchedPosition} from '../src/lib/gps-animation';
import {autoPointQuery,parseAutoPoints} from '../src/lib/auto-points';
import {writeFuelFill} from '../src/lib/fuel-log';
import {localDate} from '../src/lib/config';
import {encryptIncident,vaultKey} from '../src/lib/signature27-vault';

delete process.env.DATABASE_URL;
delete process.env.GEMINI_API_KEY;
delete process.env.OPENAI_API_KEY;
process.env.LOCAL_DATABASE_PATH = 'memory';
process.env.APP_URL = 'http://localhost:3000';
process.env.BETTER_AUTH_SECRET = 'signature28-local-test-only-secret-935a';
process.env.AUTOCARE_REQUIRE_EMAIL_VERIFICATION = 'false';
process.env.VERCEL_ENV = 'preview';
process.env.NEXT_PUBLIC_AUTOCARE_SIGNATURE_27_QA = '1';
process.env.NEXT_PUBLIC_AUTOCARE_SIGNATURE_231 = '1';
process.env.NEXT_PUBLIC_AUTOCARE_SIGNATURE_232 = '1';
process.env.NEXT_PUBLIC_AUTOCARE_PREMIUM_WEB_RELEASE = '0';

const today = localDate(new Date(),'Europe/Bucharest');
const accounts: {id:string;email:string;cookie:string;vehicle:string}[] = [];
const path = 'signature28/';
async function account(index:number) {
  const email = 's28-test-'+index+'@example.invalid';
  const password = 'local-s28-fixture-password-9876';
  const response = await auth().handler(new Request('http://localhost:3000/api/auth/sign-up/email',{method:'POST',
    headers:{Origin:'http://localhost:3000','Content-Type':'application/json'},body:JSON.stringify({name:'Signature 28 QA',email,password})}));
  assert.equal(response.status,200);
  const {user} = await response.json();
  const id = user.id as string;
  await db().update(schema.user).set({emailVerified:true}).where(eq(schema.user.id,id));
  if (index!==1) await db().insert(schema.premiumGrants).values({id:randomUUID(),userId:id,note:'QA'});
  const vehicle = randomUUID();
  await db().insert(schema.vehicles).values({id:vehicle,userId:id,brand:'Dacia',model:'Logan',year:2021,plate:'QA-'+index,fuel:'Diesel'});
  return {id,email,cookie:response.headers.getSetCookie().map(row=>row.split(';')[0]).join('; '),vehicle};
}
async function request(index:number,endpoint:string,method:'GET'|'POST'|'PUT'|'DELETE'='GET',body?:unknown) {
  const owner=accounts[index];
  return {GET,POST,PUT,DELETE}[method](new Request('http://localhost:3000/api/v1/'+endpoint,{method,
    headers:{Origin:'http://localhost:3000','Content-Type':'application/json',Cookie:owner?.cookie??'',
      ...(owner && {'x-autocare-account':owner.id})},body:body===undefined?undefined:JSON.stringify(body)}),
    {params:Promise.resolve({path:endpoint.split('?')[0].split('/')})});
}
before(async()=>{await migrate();for(let index=0;index<3;index++) accounts.push(await account(index));});
after(closeLocalDb);

test('Signature 28 requires comparable independent listings for its market estimate',()=>{
  const base = {kind:'market',date:'2026-10-10',year:2020,mileage:72100,currency:'EUR'} as const;
  const history = [12000,13500,14700].map((price,index)=>({...base,price,url:'https://example.invalid/'+index}));
  assert.equal(estimateMarket([...history.slice(0,2),history[1]],{year:2021,odometer:80000},'EUR').latest,undefined);
  assert.equal(estimateMarket([
    ...history.slice(0,2),
    {...history[1],url: history[1].url+'?utm_source=referral#listing'},
  ],{year:2021,odometer:80000},'EUR').latest,undefined);
  const range=estimateMarket(history,{year:2021,odometer:80000},'EUR');
  assert.equal(range.latest?.median,13500);
  assert.equal(range.latest?.high,14700);
  assert.equal(estimateMarket(history,{year:2021,odometer:180000},'EUR').latest,undefined);
  assert.equal(estimateMarket(history,{year:2021,odometer:80000},'RON').latest,undefined);
  assert.equal(signatureEntry.safeParse({...history[0],url:'javascript:alert(1)'}).success,false);
  assert.equal(fuelSaving(7.32,7.81,35),1715);
  assert.equal(batteryAnomaly(12.05,[12.6,12.7,12.6]),true);
  assert.equal(batteryAnomaly(12.05,[12.6,12.7]),false);
});

test('Signature 28 gates saved vehicle data, retries idempotently and clears completed recall alerts',async()=>{
  const vehicleId=accounts[0].vehicle;
  assert.equal((await request(-1,path+'entries?vehicle='+vehicleId)).status,401);
  assert.equal((await request(1,path+'entries?vehicle='+accounts[1].vehicle)).status,403);
  assert.equal((await request(2,path+'entries?vehicle='+vehicleId)).status,404);
  const read = {kind:'obd',date:today,codes:['P0133'],voltage:12.4,rpm:null,coolant:null,source:'adapter-export'} satisfies SignatureEntry;
  const payload = {vehicleId,id:randomUUID(),entry:read};
  assert.equal((await request(0,path+'entries','POST',payload)).status,201);
  assert.equal((await request(0,path+'entries','POST',payload)).status,201);
  assert.equal((await request(0,path+'entries','POST',{...payload,entry:{...read,voltage:12.8}})).status,409);
  assert.equal(((await (await request(0,path+'entries?vehicle='+vehicleId)).json()) as unknown[]).length,1);
  assert.equal((await request(2,path+'entries/'+payload.id,'DELETE')).status,404);
  assert.match((await askAutoAssistant(accounts[0].id,vehicleId,'Arată codurile OBD înregistrate','ro','chat',true)).answer,/P0133/);
  const entry={kind:'recall',date:today,campaign:'QA-CAMPAIGN',url:'https://www.rarom.ro/?page_id=300784',
    resolution:'confirmed'} satisfies SignatureEntry;
  assert.equal((await request(0,path+'entries','POST',{vehicleId,id:randomUUID(),entry:{...entry,url:'https://other.invalid'}})).status,422);
  assert.equal((await request(0,path+'entries','POST',{vehicleId,id:randomUUID(),entry})).status,201);
  const active = await (await request(0,'notifications/premium')).json();
  assert.ok(active.alerts.some((alert:{kind:string;subject:string})=>alert.kind==='recall'&&alert.subject===entry.campaign));
  assert.equal((await request(0,path+'entries','POST',{vehicleId,id:randomUUID(),entry:{...entry,resolution:'completed'}})).status,201);
  const finished = await (await request(0,'notifications/premium')).json();
  assert.ok(!finished.alerts.some((alert:{kind:string})=>alert.kind==='recall'));
});

test('Business separates organisations, limits driver projections and enforces revocation on every request',async()=>{
  const owner=accounts[0],driver=accounts[1],other=accounts[2];
  const extra=randomUUID();
  await db().insert(schema.vehicles).values({id:extra,userId:owner.id,brand:'Dacia',model:'Duster',plate:'QA-FLEET-2',year:2020,fuel:'Diesel'});
  await db().insert(schema.records).values({id:randomUUID(),userId:owner.id,vehicleId:owner.vehicle,
    date:today,kind:'expense',title:'QA fleet expense',category:'Carburant',amountBani:12345});
  const fleet={name:'Local isolated fleet',vehicleIds:[owner.vehicle,extra],vehicleKinds:{[extra]:'van'},drivers:[{email:driver.email,vehicleIds:[extra]}]};
  assert.equal((await request(0,path+'business','POST',{...fleet,vehicleIds:[other.vehicle]})).status,400);
  const denied=await request(0,path+'business','POST',{...fleet,vehicleIds:[other.vehicle],vehicleKinds:{},drivers:[]});
  assert.equal(denied.status,404);
  const res=await request(0,path+'business','POST',fleet);
  assert.equal(res.status,201);
  const {id,revision}=await res.json();
  assert.equal((await request(2,path+'business/'+id)).status,404);
  const assigned=await (await request(1,path+'business/'+id)).json();
  assert.equal(assigned.role,'driver');
  assert.deepEqual(assigned.cars.map((row:{id:string})=>row.id),[extra]);
  assert.equal(assigned.cars[0].totalBani,null);
  assert.equal(assigned.cars[0].kind,'van');
  assert.equal((await request(0,path+'business','POST',{...fleet,vehicleKinds:{[other.vehicle]:'truck'}})).status,400);
  assert.equal(assigned.configuration,null);
  assert.equal((await request(1,path+'business/'+id+'/csv')).status,403);
  assert.equal((await request(1,path+'business/'+id,'PUT',{fleet,revision})).status,403);
  const activityPath=path+'business/'+id+'/activity';
  const trip={userId:owner.id,distanceMeters:4200,durationSeconds:360,
    startedAt:new Date('2025-03-09T10:00:00Z'),endedAt:new Date('2025-03-09T10:06:00Z')};
  await db().insert(schema.gpsTrips).values([
    {id:randomUUID(),vehicleId:extra,...trip},
    {id:randomUUID(),vehicleId:other.vehicle,...trip,userId:other.id},
    {id:randomUUID(),vehicleId:extra,...trip,distanceMeters:500,startedAt:new Date('2025-03-31T21:00:00Z'),
      endedAt:new Date('2025-03-31T21:06:00Z')},
  ]);
  assert.equal((await request(1,activityPath+'?month=2025-03')).status,403);
  assert.equal((await request(2,activityPath+'?month=2025-03')).status,404);
  assert.equal((await request(0,activityPath+'?month=2025-13')).status,400);
  const march=await (await request(0,activityPath+'?month=2025-03')).json();
  assert.equal(march.tripCount,1);
  assert.equal(march.totalMeters,4200);
  assert.equal(march.trips[0].vehicleId,extra);
  const current=await (await request(0,activityPath)).json();
  assert.equal(current.totalBani,12345);
  assert.equal(current.expenses[0].title,'QA fleet expense');
  await db().insert(schema.accountRestrictions).values({userId:owner.id,suspendedAt:new Date()});
  try {
    assert.equal((await request(1,path+'business/'+id)).status,404);
    assert.deepEqual(await (await request(1,path+'business')).json(),[]);
  } finally {await db().delete(schema.accountRestrictions).where(eq(schema.accountRestrictions.userId,owner.id));}
  await db().update(schema.user).set({emailVerified:false}).where(eq(schema.user.id,driver.id));
  try {
    assert.equal((await request(1,path+'business/'+id)).status,404);
  } finally {await db().update(schema.user).set({emailVerified:true}).where(eq(schema.user.id,driver.id));}
  const fleetAi = await askAutoAssistant(owner.id,owner.vehicle,'What are the expenses for my fleet?','en','chat',true);
  assert.match(fleetAi.answer,/2 vehicle.*123[.,]45/);
  assert.doesNotMatch(fleetAi.answer,/QA-FLEET|Local isolated fleet/);
  assert.match((await askAutoAssistant(driver.id,driver.vehicle,'What are the expenses for my fleet?','en','chat',true)).answer,/No fleet you own/);
  const csv=await request(0,path+'business/'+id+'/csv');
  assert.equal(csv.status,200);
  assert.match(await csv.text(),/123\.45/);
  assert.equal((await request(0,path+'business/'+id,'PUT',{fleet:{...fleet,drivers:[]},revision})).status,200);
  assert.equal((await request(1,path+'business/'+id)).status,404);
  assert.equal((await request(0,path+'business/'+id,'PUT',{fleet,revision})).status,409);
});

test('Business creates, reads and exports isolated synthetic fleets of 10, 50, 100 and 500 vehicles',async()=>{
  const [owner,driver,foreign]=accounts;
  const cars=Array.from({length:500},(_,index)=>({id:randomUUID(),userId:owner.id,brand:'QA make',model:'Synthetic',
    year:2024,plate:'QA-LARGE-'+String(index+1).padStart(3,'0'),fuel:'Diesel'}));
  await db().insert(schema.vehicles).values(cars);
  const endpoint=path+'business';
  for (const size of [10,50,100,500]) {
    const vehicleIds=cars.slice(0,size).map(car=>car.id);
    const fleet={name:'Scale QA '+size,vehicleIds,vehicleKinds:{[vehicleIds[0]]:'semitrailer'},drivers:[{email:driver.email,vehicleIds:[vehicleIds.at(-1)]}]};
    const res=await request(0,endpoint,'POST',fleet);
    assert.equal(res.status,201);
    const {id}=await res.json();
    const report=await (await request(0,endpoint+'/'+id)).json();
    assert.equal(report.cars.length,size);
    assert.equal(report.cars[0].kind,'semitrailer');
    assert.equal(report.cars.at(-1).id,vehicleIds.at(-1));
    const driverReport=await (await request(1,endpoint+'/'+id)).json();
    assert.deepEqual(driverReport.cars.map((row:{id:string})=>row.id),[vehicleIds.at(-1)]);
    assert.equal((await request(2,endpoint+'/'+id)).status,404);
    assert.equal((await request(0,endpoint+'/'+id+'/csv')).status,200);
  }
  const ids=cars.map(car=>car.id);
  assert.equal((await request(0,endpoint,'POST',{name:'Over capacity',vehicleIds:[...ids,owner.vehicle],drivers:[]})).status,400);
  assert.equal((await request(0,endpoint,'POST',{name:'Outside scope',vehicleIds:[...ids.slice(0,-1),foreign.vehicle],drivers:[]})).status,404);
});

test('Business reports purchased fuel and monthly expenditure per saved GPS kilometre without inventing consumption',async()=>{
  const [owner,,foreign]=accounts;
  const date='2025-01-10';
  const car=randomUUID();
  await db().insert(schema.vehicles).values({id:car,userId:owner.id,brand:'QA',model:'Truck',plate:'QA-METRICS',year:2021,fuel:'Diesel'});
  const fill={kind:'expense',title:'QA refuel',date,category:'Combustibil',amountBani:0,amountKnown:false};
  await db().insert(schema.records).values([
    {...fill,id:randomUUID(),userId:owner.id,vehicleId:car,parts:writeFuelFill('',{liters:37.5,full:false})},
    {...fill,id:randomUUID(),userId:foreign.id,vehicleId:foreign.vehicle,parts:writeFuelFill('',{liters:1000,full:false})},
    {...fill,id:randomUUID(),userId:owner.id,vehicleId:car,cancelled:true,parts:writeFuelFill('',{liters:13,full:false})},
    {id:randomUUID(),userId:owner.id,vehicleId:car,kind:'expense',title:'QA expense',category:'Service',date,amountBani:60000},
  ]);
  await db().insert(schema.gpsTrips).values({id:randomUUID(),userId:owner.id,vehicleId:car,distanceMeters:200_000,
    durationSeconds:14400,startedAt:new Date(date+'T09:00:00Z'),endedAt:new Date(date+'T13:00:00Z')});
  const fleet=await (await request(0,path+'business','POST',{name:'Fuel and cost QA',vehicleIds:[car],drivers:[]})).json();
  const endpoint=path+'business/'+fleet.id+'/activity';
  const january=await (await request(0,endpoint+'?month=2025-01')).json();
  assert.equal(january.litresPurchased,37.5);
  assert.equal(january.costPerGpsKmBani,300);
  assert.equal(january.expenseCount,1);
  const february=await (await request(0,endpoint+'?month=2025-02')).json();
  assert.equal(february.litresPurchased,null);
  assert.equal(february.costPerGpsKmBani,null);
});

test('Finder preserves metadata and the camera eases small precise GPS moves',()=>{
  const output=parseAutoPoints({elements:[{id:1,type:'node',lat:44.4,lon:26.1,tags:{name:'Sample fixture',
    'fuel:diesel':'yes','fuel:lpg':'no','contact:website':'https://example.invalid'}}]},'fuel');
  assert.deepEqual(output[0].fuels,['diesel']);
  assert.equal(output[0].website,'https://example.invalid');
  const from={latitude:44.4,longitude:26.1,accuracy:8,timestamp:1000,speed:5,heading:90,altitude:null};
  const to={...from,longitude:26.1002,timestamp:2000};
  const middle=smoothUnmatchedPosition(from,to,.5,false);
  assert.ok(middle.longitude>from.longitude && middle.longitude<to.longitude);
  const gap={...to,longitude:26.104};
  assert.equal(smoothUnmatchedPosition(from,gap,.5,false).longitude,from.longitude);
});

test('Fuel Finder attributes fresh source prices to their own station and grade',async()=>{
  const {parseFuelDataset,nearbyPriceStations}=await import('../src/lib/fuel-price-source');
  const template={station_id:'P17',brand:'QA fixture',network:'Example',city:'București',address:null,
    lat:'44.4320',lng:'26.1020',fuel_slug:'motorina-standard',unit:'L',last_updated:'2026-12-07T08:00:00+00:00',price_ron_per_unit:7.45};
  const rows=parseFuelDataset({rows:[template,{...template,price_ron_per_unit:7.28,last_updated:'2026-12-07T09:00:00Z'},
    {...template,fuel_slug:'benzina-standard',price_ron_per_unit:6.99},{...template,lat:'not-a-coordinate'},
    {...template,price_ron_per_unit:1,last_updated:'2027-01-01T00:00:00Z'}]});
  const now=Date.parse('2026-12-08T10:00:00Z');
  const location={latitude:44.432,longitude:26.102};
  assert.equal(nearbyPriceStations(rows,location,'diesel',now)[0].providerQuote?.price,7.28);
  assert.equal(nearbyPriceStations(rows,location,'petrol-standard',now)[0].providerQuote?.price,6.99);
  assert.deepEqual(nearbyPriceStations(rows,location,'e10',now),[]);
  assert.deepEqual(nearbyPriceStations(rows,{latitude:46.75,longitude:23.6},'diesel',now),[]);
});

test('Smart Alerts reflects the latest tread measurement and isolates accounts',async()=>{
  const vehicleId=accounts[0].vehicle;
  const entry={kind:'tyre',date:today,position:'front-left',depth:2.9,mileage:80010} satisfies SignatureEntry;
  const alerts = async (index:number) => (await (await request(index,'notifications/premium')).json()).alerts as {kind:string;subject:string}[];
  assert.equal((await request(0,path+'entries','POST',{vehicleId,id:randomUUID(),entry})).status,201);
  assert.ok((await alerts(0)).some(row=>row.kind==='tread'&&row.subject==='2.9 mm'));
  assert.ok(!(await alerts(2)).some(row=>row.kind==='tread'));
  await new Promise(resolve=>setTimeout(resolve,5));
  assert.equal((await request(0,path+'entries','POST',{vehicleId,id:randomUUID(),entry:{...entry,depth:7.5,mileage:80011}})).status,201);
  assert.ok(!(await alerts(0)).some(row=>row.kind==='tread'));
});

test('Signature 30 limits rollout to individually enabled production modules', async () => {
  const keys = ['VERCEL_ENV','NEXT_PUBLIC_AUTOCARE_PREMIUM_WEB_RELEASE',
    'NEXT_PUBLIC_AUTOCARE_FAMILY','NEXT_PUBLIC_AUTOCARE_TIRE_MANAGER','NEXT_PUBLIC_AUTOCARE_BUSINESS',
    'NEXT_PUBLIC_AUTOCARE_ACCIDENT_ASSIST','NEXT_PUBLIC_AUTOCARE_CLOUD','NEXT_PUBLIC_AUTOCARE_SMART_ALERTS'] as const;
  const previous = keys.map(key => process.env[key]);
  try {
    const owner=accounts[0], guest=accounts[1];
    const measurement={kind:'tyre',date:today,position:'front-right',depth:2.8,mileage:2500} satisfies SignatureEntry;
    const diagnostic={kind:'obd', date:today, codes:['P0133'], voltage:null, rpm:null, coolant:null, source:'adapter-export'} satisfies SignatureEntry;
    const oldMeasurement={vehicleId:owner.vehicle,id:randomUUID(),entry:measurement};
    const oldDiagnostic={vehicleId:owner.vehicle,id:randomUUID(),entry:diagnostic};
    assert.equal((await request(0,path+'entries','POST',oldMeasurement)).status,201);
    assert.equal((await request(0,path+'entries','POST',oldDiagnostic)).status,201);
    process.env.VERCEL_ENV='production';
    process.env.NEXT_PUBLIC_AUTOCARE_PREMIUM_WEB_RELEASE='1';
    process.env.NEXT_PUBLIC_AUTOCARE_SMART_ALERTS='1';
    for (const key of keys.slice(2,-1)) delete process.env[key];

    assert.equal((await request(0,path+'entries?vehicle='+owner.vehicle)).status,404);
    assert.equal((await request(0,'signature27/family')).status,404);
    assert.equal((await request(0,path+'business')).status,404);
    assert.equal((await request(0,'signature27/vault')).status,404);
    process.env.NEXT_PUBLIC_AUTOCARE_TIRE_MANAGER='1';
    const list=await request(0,path+'entries?vehicle='+owner.vehicle);
    assert.equal(list.status,200);
    const entries=await list.json();
    assert.ok(entries.some((row:{id:string})=>row.id === oldMeasurement.id));
    assert.ok(entries.every((row:{kind:string})=>row.kind === 'tyre'));
    assert.equal((await request(0,path+'entries','POST',oldDiagnostic)).status,404);
    assert.equal((await request(0,path+'entries/'+oldDiagnostic.id,'DELETE')).status,404);
    const alerts=await (await request(0,'notifications/premium')).json();
    assert.ok(alerts.alerts.some((alert:{id:string})=>alert.id === 'tread:'+oldMeasurement.id));

    process.env.NEXT_PUBLIC_AUTOCARE_CLOUD='1';
    assert.equal((await request(0,'signature27/vault')).status,404);
    process.env.NEXT_PUBLIC_AUTOCARE_ACCIDENT_ASSIST='1';
    assert.equal((await request(0,'signature27/vault')).status,200);

    process.env.NEXT_PUBLIC_AUTOCARE_FAMILY='1';
    assert.equal((await request(0,'signature27/family','POST',{vehicleId:owner.vehicle,email:guest.email})).status,201);
    const [invitation]=await (await request(1,'signature27/family')).json();
    assert.equal(invitation.brand,null);
    assert.equal((await request(1,'signature27/family/'+invitation.id,'POST')).status,200);
    assert.equal((await (await request(1,'signature27/family')).json())[0].brand,'Dacia');
    assert.equal((await request(0,'signature27/family/'+invitation.id,'DELETE')).status,200);
    assert.deepEqual(await (await request(1,'signature27/family')).json(),[]);

    process.env.NEXT_PUBLIC_AUTOCARE_BUSINESS='1';
    assert.equal((await request(1,path+'business')).status,200);
    assert.equal((await request(1,path+'business','POST',{name:'Free portfolio',vehicleIds:[guest.vehicle],drivers:[]})).status,403);
  } finally {
    keys.forEach((key,index)=>{const value=previous[index];if(value===undefined)delete process.env[key];else process.env[key]=value;});
  }
});

test('Signature 31 allows the enabled ledger type only and preserves existing rollout defaults', async () => {
  const keys=['VERCEL_ENV','NEXT_PUBLIC_AUTOCARE_PREMIUM_WEB_RELEASE',
    'NEXT_PUBLIC_AUTOCARE_TIRE_MANAGER','NEXT_PUBLIC_AUTOCARE_BATTERY_MONITOR',
    'NEXT_PUBLIC_AUTOCARE_FUEL_FINDER','NEXT_PUBLIC_AUTOCARE_RECALL_MONITOR'] as const;
  const previous=keys.map(key=>process.env[key]);
  try {
    process.env.VERCEL_ENV='production';
    process.env.NEXT_PUBLIC_AUTOCARE_PREMIUM_WEB_RELEASE='1';
    for (const key of keys.slice(2)) delete process.env[key];
    const vehicleId=accounts[0].vehicle;
    const battery={vehicleId,id:randomUUID(),entry:{kind:'battery',date:today,voltage:12.5,context:'resting'}};
    assert.equal((await request(0,path+'entries','POST',battery)).status,404);
    process.env.NEXT_PUBLIC_AUTOCARE_BATTERY_MONITOR='1';
    assert.equal((await request(0,path+'entries','POST',battery)).status,201);
    const entries=await (await request(0,path+'entries?vehicle='+vehicleId)).json();
    assert.ok(entries.some((row:{id:string})=>row.id === battery.id));
    assert.ok(entries.every((row:{kind:string})=>row.kind === 'battery'));
    assert.equal((await request(1,path+'entries?vehicle='+accounts[1].vehicle)).status,403);
    assert.equal((await request(0,path+'fuel','POST',{})).status,404);
    assert.equal((await request(0,path+'us-recalls/'+vehicleId)).status,404);
  } finally {
    keys.forEach((key,index)=>{const value=previous[index];if(value===undefined)delete process.env[key];else process.env[key]=value;});
  }
});


test('Finder sends the selected radius and returns only explicit specialisation tags',()=>{
  assert.match(autoPointQuery(45.75,21.22,'service',25,'electrical'),/around:25000/);
  assert.match(autoPointQuery(45.75,21.22,'service',25,'electrical'),/service:vehicle:electrical/);
  const [tagged,unverified]=parseAutoPoints({elements:[
    {type:'node',id:9001,lat:45.75,lon:21.22,tags:{name:'QA workshop','service:vehicle:electrical':'yes','service:vehicle:mechanics':'no'}},
    {type:'node',id:9002,lat:45.75,lon:21.22,tags:{name:'QA workshop 2'}},
  ]},'service');
  assert.deepEqual(tagged.services,['electrical']);
  assert.equal(unverified.services,undefined);
});

test('diagnostic PDF is private and can be exported by the vehicle owner',async()=>{
  const vehicle=accounts[0].vehicle;
  const query=path+'report/obd?vehicle='+vehicle+'&language=en';
  const report=await request(0,query);
  assert.equal(report.status,200);
  assert.match(report.headers.get('content-type')??'',/application\/pdf/);
  assert.match(Buffer.from(await report.arrayBuffer()).subarray(0,5).toString(),/^%PDF/);
  assert.equal((await request(1,query)).status,403);
  assert.equal((await request(2,query)).status,404);
});

test('Cloud reports encrypted backup metadata only to the owner and supports older envelopes',async()=>{
  const uid=accounts[0].id;
  const envelope=await encryptIncident({vehicleId:accounts[0].vehicle,occurredAt:'2026-01-01T10:00',notes:'QA',photos:[]},'local-strong-qa-passphrase',uid);
  await db().insert(schema.settings).values({key:vaultKey(uid),value:envelope});
  const summary='signature27/vault?summary=1';
  const legacy=await request(0,summary);
  assert.equal(legacy.status,200);
  assert.deepEqual(await legacy.json(),{savedAt:null,bytes:Buffer.byteLength(JSON.stringify(envelope))});
  assert.equal(await (await request(2,summary)).json(),null);
  assert.equal((await request(1,summary)).status,403);
  assert.equal((await request(0,'signature27/vault','PUT',envelope)).status,200);
  const updated=await (await request(0,summary)).json();
  assert.ok(Number.isFinite(Date.parse(updated.savedAt)));
  assert.equal(updated.bytes,Buffer.byteLength(JSON.stringify(envelope)));
  assert.deepEqual(await (await request(0,'signature27/vault')).json(),envelope);
  assert.equal((await request(0,'signature27/vault','DELETE')).status,200);
  assert.equal(await (await request(0,summary)).json(),null);
});

test('Scan history exposes only identified scans of the active owner vehicle',async()=>{
  const uid=accounts[0].id;
  const vehicleId=accounts[0].vehicle;
  const id=randomUUID();
  await db().insert(schema.records).values({id,userId:uid,vehicleId,kind:'document',category:'Talon',title:'Scan QA'});
  await db().insert(schema.settings).values({key:'scan-history:'+uid+':'+id,value:true});
  const endpoint='auto-assistant/scan/history?vehicleId='+vehicleId;
  assert.equal((await request(-1,endpoint)).status,401);
  assert.equal((await request(2,endpoint)).status,404);
  const response=await request(0,endpoint);
  assert.equal(response.status,200);
  const rows=await response.json();
  assert.ok(rows.some((row:{id:string})=>row.id===id));
});
