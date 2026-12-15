import {tireMaintenanceHistory} from '../src/lib/driver-assistant-qa';
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { renderStudioEmail } from '../src/lib/mail-delivery-language';
import { financeClosedMonths,type FinanceEntry } from '../src/lib/finance-overview';
import { savingsProgress } from '../src/lib/finance-savings';
import {issueScanProof} from '../src/lib/scan-provenance';
import {alertStillRelevant} from '../src/lib/smart-alert-state';
import {GET as sharedFile} from '../src/app/api/dosar/[token]/files/[id]/route';
import { eq } from 'drizzle-orm';
import { PDFDocument } from 'pdf-lib';
import { migrate } from '../scripts/migrate';
import { db, closeLocalDb } from '../src/lib/db';
import * as schema from '../src/lib/schema';
import { auth } from '../src/lib/auth';
import { GET, POST, PUT, PATCH, DELETE } from '../src/app/api/v1/[...path]/route';
import { GET as sharedPdf } from '../src/app/api/dosar/[token]/pdf/route';
import { readMechanicShare } from '../src/lib/mechanic-shares';
import { matchingMonthlyCostPerKm, monthlyVehicleReport, previousReportMonth } from '../src/lib/mail-monthly-report';
import { scheduleReminders, deliverReminders } from '../src/lib/reminders';
import { formatDisplayMoney } from '../src/lib/exchange-rate';
import {calculatePremiumSmartAlerts} from '../src/lib/premium-smart-alerts';
import {completedMaintenance,historicalOilForecast,savedMaintenanceBudget} from '../src/lib/predict-history';
import { forecastService } from '../src/lib/service-forecast';

delete process.env.DATABASE_URL;
delete process.env.VERCEL;
process.env.LOCAL_DATABASE_PATH = 'memory';
process.env.APP_URL = 'http://localhost:3000';
process.env.BETTER_AUTH_SECRET = 'signature-231-isolated-account-test-secret';
process.env.AUTOCARE_REQUIRE_EMAIL_VERIFICATION = 'false';
process.env.NEXT_PUBLIC_AUTOCARE_SIGNATURE_231 = '1';
process.env.NEXT_PUBLIC_AUTOCARE_SIGNATURE_232 = '1';
const origin = process.env.APP_URL;
const accounts = new Map<string,{id:string;cookie:string;vehicleId:string}>();

before(async () => {
  await migrate();
  for (const actor of ['owner','other','free']) {
    const email = actor+'@signature-test.invalid';
    const result = await auth().handler(new Request(origin+'/api/auth/sign-up/email',{
      method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},
      body:JSON.stringify({name:'Test '+actor,email,password:'isolated-signature-231-test'}),
    }));
    assert.equal(result.status,200);
    const {user} = await result.json();
    const cookie = result.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');
    if (actor !== 'free') await db().insert(schema.premiumGrants).values({id:crypto.randomUUID(),userId:user.id,note:'Test fixture'});
    const vehicleId=crypto.randomUUID();
    await db().insert(schema.vehicles).values({id:vehicleId,userId:user.id,brand:'Dacia',model:'Logan',
      plate:actor+'-TEST',year:2022,fuel:'Benzină',odometer:10500});
    accounts.set(actor,{id:user.id,cookie,vehicleId});
  }
});
after(closeLocalDb);

function api(actor:string, url:string, method:'GET'|'POST'|'PUT'|'PATCH'|'DELETE'='GET', value?: FormData|object) {
  const handlers={GET,POST,PUT,PATCH,DELETE};
  const form=value instanceof FormData;
  return handlers[method](new Request(origin+'/api/v1/'+url,{
    method,headers:{Origin:origin,Cookie:accounts.get(actor)?.cookie ?? '',
      ...(!form && value && {'Content-Type':'application/json'})},
    body:value ? form ? value : JSON.stringify(value) : undefined,
  }),{params:Promise.resolve({path:url.split('?')[0].split('/')})});
}

test('Scan saves the original and the reviewed record only on confirmation and rejects duplicates and cross-account requests', async()=>{
  const owner=accounts.get('owner')!;
  const pdf=await PDFDocument.create();
  pdf.addPage().drawText('Synthetic inspection PDF');
  const bytes=await pdf.save();
  function confirmation(vehicleId:string, original:Uint8Array=bytes) {
    const data=new FormData();
    data.set('record',JSON.stringify({vehicleId,kind:'document',category:'ITP',title:'Reviewed ITP',amountKnown:false}));
    data.set('file',new Blob([Uint8Array.from(original)],{type:'application/pdf'}),'original.pdf');
    return data;
  }
  assert.equal((await api('owner','auto-assistant/scan/confirm','POST',confirmation(owner.vehicleId,new Uint8Array([37,80,68,70,45])))).status,400);
  assert.equal((await api('other','auto-assistant/scan/confirm','POST',confirmation(owner.vehicleId))).status,404);
  assert.equal((await api('free','auto-assistant/scan/confirm','POST',confirmation(accounts.get('free')!.vehicleId))).status,403);
  assert.equal((await db().select().from(schema.records).where(eq(schema.records.userId,owner.id))).length,0);
  const responses=await Promise.all([1,2].map(()=>api('owner','auto-assistant/scan/confirm','POST',confirmation(owner.vehicleId))));
  assert.deepEqual(responses.map(response=>response.status).sort(),[201,409]);
  const [{recordId,data}]=await db().select().from(schema.files).where(eq(schema.files.userId,owner.id));
  const [record]=await db().select().from(schema.records).where(eq(schema.records.id,recordId));
  assert.equal(record.title,'Reviewed ITP');
  assert.deepEqual(Buffer.from(data,'base64'),Buffer.from(bytes));
});

test('Money category budgets are owner and category scoped without changing the general budget',async()=>{
  const owner=accounts.get('owner')!;
  const fuel='finance/category-budget?vehicleId='+owner.vehicleId+'&category=Combustibil';
  const brakes='finance/category-budget?vehicleId='+owner.vehicleId+'&category='+encodeURIComponent('Frâne');
  assert.equal((await api('owner','finance/budget','PUT',{vehicleId:owner.vehicleId,amountBani:20000})).status,200);
  assert.equal((await api('other',fuel,'PUT',{amountBani:30000})).status,404);
  assert.equal((await api('other',fuel)).status,404);
  assert.equal((await api('owner',fuel,'PUT',{amountBani:12345})).status,200);
  assert.equal((await (await api('owner',fuel)).json()).amountBani,12345);
  assert.equal((await (await api('owner',brakes)).json()).amountBani,null);
  assert.equal((await (await api('owner','dashboard')).json()).financeBudgets[owner.vehicleId],20000);
  assert.equal((await api('owner',fuel,'PUT',{amountBani:null})).status,200);
  assert.equal((await (await api('owner',fuel)).json()).amountBani,null);
});

test('Passport PDF reflects only the selected share and loses access on expiry or revocation',async()=>{
  const owner=accounts.get('owner')!;
  const [record]=await db().select().from(schema.records).where(eq(schema.records.userId,owner.id));
  const payload={vehicleId:owner.vehicleId,recordIds:[record.id],days:1,includeFiles:false,includeCosts:false,includePlate:false};
  assert.equal((await api('other','mechanic-shares','POST',payload)).status,404);
  const created=await api('owner','mechanic-shares','POST',payload);
  assert.equal(created.status,201);
  const share=await created.json();
  const checked=await readMechanicShare(share.token);
  assert.equal(checked.snapshot.vehicle,'Dacia · Logan');
  assert.deepEqual(checked.snapshot.records.map(row=>row.id),[record.id]);
  assert.equal(checked.snapshot.files.length,0);
  await assert.rejects(readMechanicShare(share.token,new Date(share.expiresAt)),/expirat/);
  const get=()=>sharedPdf(new Request(origin+'/api/dosar/token/pdf?language=en'),{params:Promise.resolve({token:share.token})});
  const response=await get();
  assert.equal(response.status,200);
  assert.match(response.headers.get('cache-control')??'',/no-store/);
  assert.match((await PDFDocument.load(await response.arrayBuffer())).getTitle()??'',/Digital vehicle passport/);
  await api('other','mechanic-shares/'+share.id,'DELETE');
  assert.equal((await get()).status,200);
  await api('owner','mechanic-shares/'+share.id,'DELETE');
  assert.equal((await get()).status,404);
});

test('Monthly Review keeps the last closed month, isolates garages and formats dated exchange rates once',async()=>{
  const now=new Date();
  const month=previousReportMonth(now,'Europe/Bucharest');
  for(const [actor,amountBani] of [['owner',12345],['other',999999]] as const) {
    const account=accounts.get(actor)!;
    await db().insert(schema.records).values({id:crypto.randomUUID(),userId:account.id,vehicleId:account.vehicleId,
      kind:'expense',category:'Combustibil',title:'Fuel fixture',date:month+'-12',amountBani});
  }
  const get=(actor:string)=>api(actor,'reports/monthly-review?language=en&currency=RON');
  assert.equal((await get('anonymous')).status,401);
  assert.equal((await get('free')).status,403);
  const response=await get('owner');
  assert.equal(response.status,200);
  assert.match(response.headers.get('content-disposition')??'',new RegExp(month));
  const pdf=await PDFDocument.load(await response.arrayBuffer());
  assert.match(pdf.getTitle()??'',/Monthly vehicle review/);
  const rate={date:now.toISOString().slice(0,10),ronPerEuro:'5.0000'};
  const report=await monthlyVehicleReport(accounts.get('owner')!.id,month,'en',now,{currency:'EUR',rate});
  const expected=formatDisplayMoney('en-GB','EUR',rate)(12345);
  assert.equal(report?.facts?.find(row=>row.label==='Recorded expenses')?.value,expected);
  assert.match(report?.preheader??'',/ECB/);
  assert.equal(await monthlyVehicleReport(accounts.get('owner')!.id,'2020-01','en',now),null);
});

test('A queued mileage alert is cancelled after an odometer correction moves below the threshold',async()=>{
  const owner=accounts.get('owner')!;
  const now=new Date('2030-07-14T12:00:00Z');
  await db().update(schema.profiles).set({pushEnabled:true,hour:0}).where(eq(schema.profiles.userId,owner.id));
  const id=crypto.randomUUID();
  await db().insert(schema.records).values({id,userId:owner.id,vehicleId:owner.vehicleId,kind:'service',
    title:'Mileage alert fixture',category:'Revizie',nextKm:11000,parts:'AutoCare · alertKm: 500',date:'2030-06-05',createdAt:new Date('2030-06-05T12:00:00Z')});
  await scheduleReminders(now);
  await scheduleReminders(now);
  const notices=()=>db().select().from(schema.notifications).where(eq(schema.notifications.recordId,id));
  assert.equal((await notices()).filter(row=>row.channel==='push').length,1);
  await db().update(schema.vehicles).set({odometer:10000}).where(eq(schema.vehicles.id,owner.vehicleId));
  const sent:string[]=[];
  await deliverReminders(now,async row=>{sent.push(row.recordId);return 'test';});
  assert.ok(!sent.includes(id));
  assert.equal((await notices()).find(row=>row.channel==='push')?.status,'cancelled');
  assert.equal(forecastService({currentKm:10000,nextKm:11000})?.basis,'undetermined');
});

test('repair fund and savings survive reads only within the owning Premium account and honor integer bani',async()=>{
  const {vehicleId}=accounts.get('owner')!;
  const route='finance/savings?vehicleId='+vehicleId;
  const savings={repair:{savedBani:37651,targetBani:70000},goal:{title:'Set de anvelope',savedBani:20000,targetBani:119900}};
  assert.equal((await api('owner',route,'PUT',savings)).status,200);
  assert.deepEqual(await (await api('owner',route)).json(),savings);
  assert.equal((await api('other',route)).status,404);
  assert.equal((await api('other',route,'PUT',savings)).status,404);
  assert.equal((await api('free','finance/savings?vehicleId='+accounts.get('free')!.vehicleId,'PUT',savings)).status,403);
  assert.equal((await api('owner',route,'PUT',{...savings,repair:{...savings.repair,savedBani:10.1}})).status,400);
  assert.equal(savingsProgress(savings.repair).remaining,32349);
  assert.equal(formatDisplayMoney('en-GB','EUR',{date:'2026-12-03',ronPerEuro:'5.0000'})(32349),'€64.70');
});

test('budget history uses six closed months and the latest duplicate revision without treating absent or incomplete months as zero',()=>{
  const seed={vehicleId:'car',kind:'expense',title:'Cost',category:'Service',cancelled:false,amountBani:12000,odometer:null};
  const rows: FinanceEntry[] = [
    {...seed,id:'corrected',date:'2026-11-03',revision:2,amountBani:22345},
    {...seed,id:'corrected',date:'2026-11-03',revision:1},
    {...seed,id:'partial',date:'2026-10-04',amountKnown:false},
    {...seed,id:'zero',date:'2026-09-10',amountBani:0},
    {...seed,id:'current',date:'2026-12-01',amountBani:100000},
    {...seed,id:'other',vehicleId:'other',date:'2026-11-01'},
  ];
  assert.deepEqual(financeClosedMonths(rows,'2026-12-15','car').slice(-3),[
    {period:'2026-09',bani:0,incomplete:false},{period:'2026-10',bani:null,incomplete:true},{period:'2026-11',bani:22345,incomplete:false},
  ]);
});

test('passports disclose only selected fields and files; guessed, expired and revoked direct file URLs fail',async()=>{
  const owner=accounts.get('owner')!;
  const pdf=await PDFDocument.create();pdf.addPage().drawText('Synthetic service invoice evidence');
  const bytes=Buffer.from(await pdf.save());
  const proof=issueScanProof(owner.id,owner.vehicleId,bytes,{category:'Factură',number:'AC-952',date:'2026-11-23',expiresAt:null,amountRon:153.27});
  const form=new FormData();
  form.set('record',JSON.stringify({vehicleId:owner.vehicleId,kind:'document',category:'Factură',title:'Invoice source test',number:'CORRECTED',date:'2026-11-23',amountBani:15327}));
  form.set('file',new Blob([Uint8Array.from(bytes)],{type:'application/pdf'}),'invoice.pdf');
  form.set('proof',proof!);
  const added=await api('owner','auto-assistant/scan/confirm','POST',form);
  assert.equal(added.status,201);
  const {id}=await added.json();
  const [file]=await db().select().from(schema.files).where(eq(schema.files.recordId,id));
  const options={vehicleId:owner.vehicleId,recordIds:[id],days:1,includeFiles:true,includeDate:false,includeMileage:false,includeCosts:false,includePlate:false};
  const share=await (await api('owner','mechanic-shares','POST',options)).json();
  const row=(await readMechanicShare(share.token)).snapshot.records[0];
  assert.deepEqual(row.ocrFields,['category']);
  assert.equal(row.hasAttachment,true);
  assert.equal(row.date,null);
  assert.equal(row.odometer,null);
  assert.equal('amountBani' in row,false);
  const get=(token:string,id:string)=>sharedFile(new Request(origin+'/api/dosar/file'),{params:Promise.resolve({token,id})});
  assert.equal((await get(share.token,crypto.randomUUID())).status,404);
  assert.equal((await get('z'.repeat(43),file.id)).status,404);
  const download=await get(share.token,file.id);
  assert.equal(download.status,200);
  assert.deepEqual(Buffer.from(await download.arrayBuffer()),bytes);
  const hidden=await (await api('owner','mechanic-shares','POST',{...options,includeFiles:false})).json();
  assert.equal((await get(hidden.token,file.id)).status,404);
  const expired=await (await api('owner','mechanic-shares','POST',options)).json();
  await db().update(schema.mechanicShares).set({expiresAt:new Date(1)}).where(eq(schema.mechanicShares.id,expired.id));
  assert.equal((await get(expired.token,file.id)).status,404);
  await api('owner','mechanic-shares/'+share.id,'DELETE');
  assert.equal((await get(share.token,file.id)).status,404);
});

test('monthly report uses the same recorded totals and rounded next-month estimate in app, email and selectable PDF',async()=>{
  const owner=accounts.get('owner')!, now=new Date();
  const month=previousReportMonth(now,'Europe/Bucharest');
  for(const [delta,cost] of [[-1,5200],[-2,10000],[-3,25000]]) {
    const date=new Date(month+'-18T12:00:00Z');date.setUTCMonth(date.getUTCMonth()+delta);
    await db().insert(schema.records).values({id:crypto.randomUUID(),userId:owner.id,vehicleId:owner.vehicleId,
      kind:'expense',category:'Combustibil',title:'Monthly review test',date:date.toISOString().slice(0,10),amountBani:cost});
  }
  for(const language of ['ro','en'] as const) {
    const url='reports/monthly-review?language='+language+'&currency=RON';
    const response=await api('owner',url+'&format=json');
    assert.equal(response.status,200);
    const {report}=await response.json();
    const planned=report.facts.find((row:{label:string})=>/Estimare pentru luna următoare|Next month estimate/.test(row.label));
    assert.ok(planned);
    const mail=renderStudioEmail('monthly_report',{...report,language});
    const pdf=await api('owner',url);
    assert.equal(pdf.status,200);
    const task=getDocument({data:new Uint8Array(await pdf.arrayBuffer()),useSystemFonts:true});
    try {
      const doc=await task.promise;
      const text=(await Promise.all(Array.from({length:doc.numPages},(_,i)=>doc.getPage(i+1).then(page=>page.getTextContent()))))
        .flatMap(content=>content.items.map(item=>'str' in item?item.str:'')).join(' ').replace(/\s+/gu,' ');
      for(const row of report.facts) {
        assert.ok(text.includes(row.value.replace(/\s+/gu,' ')),row.label+' PDF value '+row.value);
        assert.ok(mail.text.includes(row.value),row.label+' plain email');
      }
    } finally {await task.destroy();}
  }
});

test('alerts revalidate actual local day, revisions and vehicle status around a timezone boundary',()=>{
  const record={kind:'document',date:'2026-10-01',expiresAt:'2026-11-01',revision:1,cancelled:false,nextKm:null,parts:null};
  const car={archived:false,odometer:30000};
  const now=new Date('2026-10-31T22:30:00Z');
  const preferences={timezone:'Europe/Bucharest',offsets:[0,1],afterExpiry:false};
  assert.equal(alertStillRelevant({revision:1,offset:'0'},record,car,preferences,true,now,true),true);
  assert.equal(alertStillRelevant({revision:1,offset:'1'},record,car,preferences,true,now,true),false);
  assert.equal(alertStillRelevant({revision:1,offset:'1'},record,car,{...preferences,timezone:'America/New_York'},true,now,true),true);
  assert.equal(alertStillRelevant({revision:2,offset:'0'},record,car,preferences,true,now),false);
  assert.equal(alertStillRelevant({revision:1,offset:'0'},record,{...car,archived:true},preferences,true,now),false);
});

test('Signature 26 confirms fuel and odometer against the selected vehicle and keeps originals', async () => {
  const owner=accounts.get('owner')!;
  const vehicleId=crypto.randomUUID();
  await db().insert(schema.vehicles).values({id:vehicleId,userId:owner.id,brand:'Dacia',model:'Logan',
    plate:'SCAN-26',year:2022,fuel:'Benzină',odometer:17000});
  const now=new Date();
  const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Bucharest'}).format(now);
  async function send(category:string,kind:string,fields:Record<string,string>) {
    const pdf=await PDFDocument.create();
    pdf.addPage().drawText(kind);
    const form=new FormData();
    form.set('file',new Blob([Buffer.from(await pdf.save())],{type:'application/pdf'}),kind+'.pdf');
    form.set('record',JSON.stringify({vehicleId,kind:'document',category,title:category,date,amountKnown:kind==='fuel'||kind==='service',amountBani:kind==='fuel'?18500:kind==='service'?23000:0}));
    form.set('kind',kind);
    for(const [key,value] of Object.entries(fields)) form.set(key,value);
    return api('owner','auto-assistant/scan/confirm','POST',form);
  }
  assert.equal((await send('Bon combustibil','fuel',{liters:'0'})).status,400);
  assert.equal((await send('Bon combustibil','fuel',{liters:'24.5',vatRon:'190'})).status,400);
  const accepted=await send('Bon combustibil','fuel',{liters:'24.5',vatRon:'29.54'});
  assert.equal(accepted.status,201);
  const {id}=await accepted.json();
  const [expense]=await db().select().from(schema.records).where(eq(schema.records.id,id));
  assert.equal(expense.kind,'expense');
  assert.equal(expense.category,'Combustibil');
  assert.equal(expense.amountBani,18500);
  assert.match(expense.parts??'',/24\.5/);
  assert.match(expense.parts??'',/AutoCareScannedVat:2954/);
  assert.equal((await db().select().from(schema.files).where(eq(schema.files.recordId,id))).length,1);
  const invoice = await send('Factură service','service',{odometer:'16500'});
  assert.equal(invoice.status,201);
  const serviceId = (await invoice.json()).id;
  const [service] = await db().select().from(schema.records).where(eq(schema.records.id,serviceId));
  assert.equal(service.odometer,16500);
  assert.equal(service.amountBani,23000);
  assert.equal((await db().select().from(schema.files).where(eq(schema.files.recordId,serviceId))).length,1);
  assert.equal((await db().select().from(schema.vehicles).where(eq(schema.vehicles.id,vehicleId)))[0].odometer,17000);
  assert.equal((await send('Evidență kilometraj','odometer',{odometer:'16000'})).status,400);
  assert.equal((await send('Evidență kilometraj','odometer',{odometer:'17200'})).status,201);
  const [reading]=await db().select().from(schema.mileageReadings).where(eq(schema.mileageReadings.vehicleId,vehicleId));
  assert.equal(reading.odometer,17200);
  const [vehicle]=await db().select().from(schema.vehicles).where(eq(schema.vehicles.id,vehicleId));
  assert.equal(vehicle.odometer,17200);
});

test('Monthly Review matches recorded costs and SmartDrive distance by vehicle', () => {
  const expenses=[{vehicleId:'a',amountBani:5000},{vehicleId:'a',amountBani:5000}];
  const trips=[{vehicleId:'a',distance:100000},{vehicleId:'b',distance:150000}];
  assert.equal(matchingMonthlyCostPerKm(expenses,trips),100);
  assert.equal(matchingMonthlyCostPerKm([...expenses,{vehicleId:'c',amountBani:5000}],trips),null);
  assert.equal(matchingMonthlyCostPerKm(expenses,[]),null);
});

test('Premium Smart Alerts are scoped, deduplicated and re-evaluated after dates and records change',()=>{
  const vehicle={id:'a',brand:'Dacia',model:'Logan',archived:false};
  const prefs={seasonal:true,goals:true,unusual:true,budgets:true,springMonth:4,autumnMonth:10};
  const rows=Array.from({length:5},(_,i)=>({id:'c'+i,vehicleId:'a',category:'Combustibil',kind:'expense',date:'2026-10-05',
    title:'Combustibil',cancelled:false,amountBani:i===4?80000:10000,odometer:null,revision:1}));
  const goals=new Map([['a',{goal:{title:'Rezervă',targetBani:60000,savedBani:60000},repair:{targetBani:0,savedBani:0}}]]);
  const budget={a:95000};
  const calculate=(input=rows, preferences=prefs, dismissed:string[]=[], day='2026-10-06')=>
    calculatePremiumSmartAlerts([vehicle],input,day,{preferences,dismissed},goals,budget);
  assert.deepEqual(calculate().map(a=>a.kind).sort(),['autumn','budget','goal','unusual']);
  assert.equal(calculate([...rows,rows[4]]).length,4);
  const hidden=calculate().find(a=>a.kind==='unusual')!.id;
  assert.ok(!calculate(rows,prefs,[hidden]).some(a=>a.id===hidden));
  assert.ok(!calculate(rows,{...prefs,autumnMonth:11}).some(a=>a.kind==='autumn'));
  assert.ok(!calculate([...rows,{...rows[4],cancelled:true,revision:2}]).some(a=>a.kind==='unusual'||a.kind==='budget'));
  const tire={...rows[0],id:'tyre',kind:'service',category:'Anvelope',title:'Schimb anvelope',amountBani:0};
  assert.ok(!calculate([...rows,tire]).some(a=>a.kind==='autumn'));
  assert.ok(!calculate(rows,prefs,[],'2026-11-06').some(a=>a.kind==='autumn'||a.kind==='unusual'));
});

test('Smart Alerts preferences are private to the paid account',async()=>{
  const preferences={seasonal:false,budgets:false,goals:true,unusual:true,springMonth:3,autumnMonth:11};
  const before=await api('owner','notifications/premium');
  assert.equal(before.status,200);
  assert.equal((await api('free','notifications/premium')).status,403);
  const change=await api('owner','notifications/premium','PATCH',{preferences});
  assert.equal(change.status,200);
  assert.deepEqual((await change.json()).preferences,preferences);
  assert.equal((await api('owner','notifications/premium','PATCH',{preferences:{...preferences,springMonth:11}})).status,400);
  const other=await api('other','notifications/premium');
  assert.equal(other.status,200);
  assert.notDeepEqual((await other.json()).preferences,preferences);
});

test('Predict uses comparable oil history, defers to saved thresholds and rejects cross-vehicle or inconsistent readings',()=>{
  const km=[10000,19600,29600];
  const oil=km.map((odometer,i)=>({id:'oil'+i,vehicleId:'car',kind:'service',cancelled:false,title:'Schimb ulei',category:'Schimb ulei',
    odometer,date:'2026-0'+(i+1)+'-08',nextKm:null,expiresAt:null,parts:null}));
  assert.equal(historicalOilForecast(oil,'car','2026-12-01')?.nextKm,39400);
  assert.equal(historicalOilForecast(oil.slice(1),'car','2026-12-01'),null);
  assert.equal(historicalOilForecast(oil,'foreign','2026-12-01'),null);
  assert.equal(historicalOilForecast([...oil.slice(0,2),{...oil[2],nextKm:39000}],'car','2026-12-01'),null);
  assert.equal(historicalOilForecast([...oil.slice(0,2),{...oil[2],odometer:20000}],'car','2026-12-01'),null);
});

test('SmartDrive trip payload updates mileage once and reaches the Predict/reminder threshold',async()=>{
  const actor=accounts.get('other')!, vehicleId=crypto.randomUUID(), id=crypto.randomUUID();
  await db().insert(schema.vehicles).values({id:vehicleId,userId:actor.id,brand:'Dacia',model:'Logan',
    plate:'TRIP-261',year:2022,fuel:'Benzină',odometer:19999});
  const now=new Date();
  const day=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Bucharest'}).format(now);
  await db().insert(schema.profiles).values({userId:actor.id,pushEnabled:true,hour:0}).onConflictDoUpdate({target:schema.profiles.userId,set:{pushEnabled:true,hour:0}});
  await db().insert(schema.records).values({id,userId:actor.id,vehicleId,kind:'service',category:'Revizie',
    title:'Recorded service',nextKm:20000,date:day,parts:'AutoCare · alertKm: 500'});
  const trip={id:crypto.randomUUID(),syncMileage:true,expectedOdometer:19999,distanceMeters:1400,durationSeconds:120,
    startedAt:new Date(now.getTime()-120000).toISOString(),endedAt:now.toISOString()};
  const path='smartdrive/vehicles/'+vehicleId+'/trips';
  const synced=await api('other',path,'POST',trip);
  assert.equal(synced.status,201);
  assert.equal((await synced.json()).odometer,20000);
  assert.equal((await (await api('other',path,'POST',trip)).json()).odometer,20000);
  assert.equal((await api('owner',path,'POST',trip)).status,404);
  assert.equal(forecastService({currentKm:20000,nextKm:20000})?.remainingKm,0);
  await scheduleReminders(now);
  await scheduleReminders(now);
  const notices=()=>db().select().from(schema.notifications).where(eq(schema.notifications.recordId,id));
  assert.equal((await notices()).filter(row=>row.channel==='app'&&row.offset==='km').length,1);
  assert.equal((await notices()).filter(row=>row.channel==='push'&&row.offset==='km').length,1);
  await db().update(schema.records).set({nextKm:23000,revision:2}).where(eq(schema.records.id,id));
  const attempts:string[]=[];
  await deliverReminders(now,async row=>{attempts.push(row.recordId);return 'test';});
  assert.ok(!attempts.includes(id));
  assert.equal((await notices()).find(row=>row.channel==='push')?.status,'cancelled');
});

test('AI in QA without a configured provider reports unavailable and clearly labels an opt-in local calculation',async()=>{
  const keys=['GEMINI_API_KEY','OPENAI_API_KEY','AUTOCARE_AI_MODEL'];
  const environment=keys.map(key=>process.env[key]);
  for(const key of keys) delete process.env[key];
  try {
    const input={vehicleId:accounts.get('owner')!.vehicleId,question:'Cât mă costă mașina lunar?',mode:'finance'};
    assert.equal((await api('owner','auto-assistant','POST',input)).status,503);
    assert.equal((await api('other','auto-assistant','POST',{...input,localFallback:true})).status,404);
    assert.equal((await api('free','auto-assistant','POST',{...input,vehicleId:accounts.get('free')!.vehicleId,localFallback:true})).status,403);
    const calculated=await api('owner','auto-assistant','POST',{...input,localFallback:true});
    assert.equal(calculated.status,200);
    const result=await calculated.json();
    assert.equal(result.source,'local');
    assert.match(result.answer,/^Analiză locală/);
    const streamed = await POST(new Request(origin+'/api/v1/auto-assistant/stream',{
      method:'POST',
      headers:{Origin:origin,Cookie:accounts.get('owner')!.cookie,Accept:'application/x-ndjson','Content-Type':'application/json'},
      body:JSON.stringify({...input,localFallback:true,requestId:crypto.randomUUID()}),
    }),{params:Promise.resolve({path:['auto-assistant']})});
    assert.equal(streamed.status,200);
    const events = (await streamed.text()).trim().split('\n').map(line=>JSON.parse(line));
    assert.equal(events.at(-1)?.type,'done');
    assert.equal(events.at(-1)?.source,'local');

    for (const [question, href] of [
      ['Unde deschid dosarul digital?', 'premium-mechanic-folder'],
      ['Cum scanez o factură?', 'scan=1'],
    ]) {
      const shortcut=await api('owner','auto-assistant','POST',{...input,question,mode:'chat',localFallback:true});
      assert.equal(shortcut.status,200);
      assert.ok((await shortcut.json()).answer.includes(href));
    }
  } finally {keys.forEach((key,index)=>{const value=environment[index];if(value!==undefined)process.env[key]=value;});}
});

test('restricted Web release enables only the three selected modules despite legacy Phase I flags', async () => {
  const keys = [
    'NEXT_PUBLIC_AUTOCARE_PREMIUM_WEB_RELEASE',
    'NEXT_PUBLIC_AUTOCARE_PREDICT',
    'NEXT_PUBLIC_AUTOCARE_MONEY',
    'NEXT_PUBLIC_AUTOCARE_PASSPORT',
    'NEXT_PUBLIC_AUTOCARE_SCAN',
    'NEXT_PUBLIC_AUTOCARE_SMART_ALERTS',
    'NEXT_PUBLIC_AUTOCARE_MONTHLY_REVIEW',
    'AUTOCARE_MONTHLY_REVIEW_MAIL_ENABLED',
  ] as const;
  const previous = keys.map(key => process.env[key]);
  try {
    for (const key of keys.slice(0, 4)) process.env[key] = '1';
    for (const key of keys.slice(4)) delete process.env[key];
    const { predictEnabled, passportEnabled, signature231, signature232 } = await import('../src/lib/premium-release-flags');
    const { scheduleMonthlyVehicleMail } = await import('../src/lib/mail-automation');
    const owner = accounts.get('owner')!;
    const free = accounts.get('free')!;
    const savings = 'finance/savings?vehicleId=' + owner.vehicleId;

    assert.equal(predictEnabled(), true);
    assert.equal(passportEnabled(), true);
    assert.equal(signature231(), false);
    assert.equal(signature232(), false);
    assert.equal((await api('owner', savings)).status, 200);
    assert.equal((await api('anonymous', savings)).status, 401);
    assert.equal((await api('other', savings)).status, 404);
    assert.equal((await api('free', 'finance/savings?vehicleId=' + free.vehicleId)).status, 403);
    assert.equal((await api('owner', 'reports/monthly-review')).status, 404);
    assert.equal((await api('owner', 'notifications/premium')).status, 404);
    assert.equal((await api('owner', 'auto-assistant/scan/confirm', 'POST')).status, 404);
    assert.equal((await api('owner', 'auto-assistant/scan', 'POST')).status, 404);
    assert.equal(await scheduleMonthlyVehicleMail(), 0);

    process.env.NEXT_PUBLIC_AUTOCARE_SCAN = '1';
    const scanPdf = await PDFDocument.create();
    scanPdf.addPage().drawText('FACTURA SERVICE 12345');
    const scan = (vehicleId: string) => {
      const form = new FormData();
      form.set('vehicleId', vehicleId);
      form.set('file', new Blob([Buffer.from(bytes)], {type:'application/pdf'}), 'test-invoice.pdf');
      return form;
    };
    const bytes = await scanPdf.save();
    const extracted = await api('owner', 'auto-assistant/scan', 'POST', scan(owner.vehicleId));
    assert.equal(extracted.status, 200);
    assert.equal(typeof (await extracted.json()).proof, 'string');
    assert.equal((await api('other', 'auto-assistant/scan', 'POST', scan(owner.vehicleId))).status, 404);
    assert.equal((await api('free', 'auto-assistant/scan', 'POST', scan(free.vehicleId))).status, 403);
    assert.equal((await api('owner', 'notifications/premium')).status, 404);

    process.env.NEXT_PUBLIC_AUTOCARE_SMART_ALERTS = '1';
    assert.equal((await api('owner', 'notifications/premium')).status, 200);
    assert.equal((await api('free', 'notifications/premium')).status, 403);
    assert.equal((await api('owner', 'reports/monthly-review')).status, 404);

    process.env.NEXT_PUBLIC_AUTOCARE_MONTHLY_REVIEW = '1';
    process.env.AUTOCARE_MONTHLY_REVIEW_MAIL_ENABLED = '1';
    const manual = await api('owner', 'reports/monthly-review?language=en&currency=RON');
    assert.equal(manual.status, 200);
    assert.equal(manual.headers.get('content-type'), 'application/pdf');
    assert.equal((await api('free', 'reports/monthly-review')).status, 403);
    assert.equal(await scheduleMonthlyVehicleMail(), 0);

    const [record] = await db().select().from(schema.records).where(eq(schema.records.userId, owner.id));
    const payload = { vehicleId: owner.vehicleId, recordIds: [record.id], days: 1, includeFiles: false, includeCosts: false, includePlate: false };
    assert.equal((await api('free', 'mechanic-shares', 'POST', payload)).status, 403);
    assert.equal((await api('other', 'mechanic-shares', 'POST', payload)).status, 404);
    const created = await api('owner', 'mechanic-shares', 'POST', payload);
    assert.equal(created.status, 201);
    const share = await created.json();
    const pdf = () => sharedPdf(new Request(origin + '/api/dosar/token/pdf'), {params: Promise.resolve({token: share.token})});
    const response = await pdf();
    assert.equal(response.status, 200);
    assert.match(response.headers.get('cache-control') ?? '', /no-store/);

    process.env.NEXT_PUBLIC_AUTOCARE_PREDICT = '0';
    process.env.NEXT_PUBLIC_AUTOCARE_PASSPORT = '0';
    process.env.NEXT_PUBLIC_AUTOCARE_MONEY = '0';
    assert.equal(predictEnabled(), false);
    assert.equal(passportEnabled(), false);
    assert.equal((await pdf()).status, 404);
    assert.equal((await api('owner', savings)).status, 404);
    process.env.NEXT_PUBLIC_AUTOCARE_PASSPORT = '1';
    await api('owner', 'mechanic-shares/' + share.id, 'DELETE');
    assert.equal((await pdf()).status, 404);
  } finally {
    keys.forEach((key, index) => {
      if (previous[index] === undefined) delete process.env[key];
      else process.env[key] = previous[index];
    });
  }
});

test('Monthly Review excludes archived documents and maintenance deadlines', async () => {
  const owner = accounts.get('owner')!;
  const now = new Date('2027-01-19T12:00:00Z');
  const due = '2027-01-29';
  const month = previousReportMonth(now, 'Europe/Bucharest');
  const rows = [
    { kind: 'document', category: 'ITP', title: 'Archived inspection' },
    { kind: 'service', category: 'Revizie', title: 'Archived service' },
  ];
  await db().insert(schema.records).values(rows.map(row => ({
    ...row, id: crypto.randomUUID(), userId: owner.id, vehicleId: owner.vehicleId,
    date: '2026-09-10', expiresAt: due, cancelled: true,
  })));
  await db().insert(schema.records).values({
    id: crypto.randomUUID(), userId: owner.id, vehicleId: owner.vehicleId,
    kind: 'document', category: 'ITP', title: 'Active inspection', date: '2026-09-10', expiresAt: due,
  });
  const report = await monthlyVehicleReport(owner.id, month, 'en', now);
  assert.equal(report?.facts?.find(row => row.label === 'Documents expiring in 30 days')?.value, '1');
  assert.equal(report?.facts?.some(row => row.label === 'Upcoming maintenance'), false);
});

test('Smart Alerts replace old deadlines and respect preferences and cancellation',()=>{
  const car={id:'a',brand:'Dacia',model:'Logan',archived:false,odometer:10500};
  const prefs={seasonal:false,goals:false,unusual:false,budgets:false,springMonth:4,autumnMonth:10};
  const document={id:'doc',vehicleId:'a',category:'ITP',kind:'document',date:null,expiresAt:'2026-12-10',
    title:'ITP',cancelled:false,amountBani:0,odometer:null,revision:1};
  const service={...document,id:'service',category:'Revizie',kind:'service',expiresAt:null,nextKm:10700,revision:1};
  const calculate=(rows:Parameters<typeof calculatePremiumSmartAlerts>[1],preferences:Parameters<typeof calculatePremiumSmartAlerts>[3]['preferences']=prefs,dismissed:string[]=[]) =>
    calculatePremiumSmartAlerts([car],rows,'2026-12-08',{preferences,dismissed},new Map(),{});
  assert.deepEqual(calculate([document,document,service]).map(alert=>alert.kind).sort(),['document','maintenance']);
  assert.equal(calculate([service])[0].remainingKm,200);
  assert.equal(calculate([document])[0].inDeadlineCenter,true);
  assert.equal(calculate([service])[0].inDeadlineCenter,false);
  assert.equal(calculate([document,{...document,revision:2,expiresAt:'2027-03-10'}]).length,0);
  assert.equal(calculate([document,{...document,revision:2,cancelled:true}]).length,0);
  assert.equal(calculate([document,service],{...prefs,documents:false,maintenance:false}).length,0);
  assert.equal(calculate([document],prefs,['deadline:doc:1']).length,0);
});

test('vehicle-specific Monthly Review excludes the other vehicles even for the same owner',async()=>{
  const owner=accounts.get('owner')!;
  const vehicleId=crypto.randomUUID();
  await db().insert(schema.vehicles).values({id:vehicleId,userId:owner.id,brand:'QA',model:'Secondary',
    plate:'QA-263',year:2024,fuel:'Benzină',odometer:20000});
  const now=new Date('2019-06-08T12:00:00Z');
  for (const [id,amountBani] of [[owner.vehicleId,4123],[vehicleId,91777]] as const) {
    await db().insert(schema.records).values({id:crypto.randomUUID(),userId:owner.id,vehicleId:id,kind:'expense',
      category:'Service',title:'QA 26.3',date:'2019-05-02',amountKnown:true,amountBani});
  }
  const lookup=(id:string)=>monthlyVehicleReport(owner.id,'2019-05','en',now,{currency:'RON',rate:null,vehicleId:id});
  const expense=(report:Awaited<ReturnType<typeof lookup>>)=>report?.facts?.find(row=>row.label==='Recorded expenses')?.value;
  assert.match(expense(await lookup(owner.vehicleId))??'',/41\.23/);
  assert.match(expense(await lookup(vehicleId))??'',/917\.77/);
  assert.equal(await lookup(accounts.get('other')!.vehicleId),null);
});

test('Tire Manager includes only completed work for the selected vehicle',()=>{
  const row={id:'a',vehicleId:'car',kind:'service',category:'Anvelope',title:'Montaj anvelope',
    date:'2026-12-01',cancelled:false,odometer:21000,amountBani:0};
  const items=[row,{...row,id:'foreign',vehicleId:'other'},{...row,id:'scheduled',date:'2026-12-22'},
    {...row,id:'deleted',cancelled:true},{...row,id:'other-service',category:'Frâne'}];
  assert.deepEqual(tireMaintenanceHistory(items,'car','2026-12-08'),[row]);
});


test('Predict history distinguishes completed service and explicit zero from missing budgets',()=>{
  const service={id:'done',kind:'service',category:'Service',title:'Inspection',date:'2025-01-10',expiresAt:null,
    vehicleId:'car',odometer:45000,nextKm:null,parts:null,cancelled:false};
  const items=[service,{...service,id:'planned',parts:'AutoCare · planned: 1'},
    {...service,id:'completed-plan',parts:'AutoCare · completedBy: some-id'},
    {...service,id:'other',vehicleId:'other'},{...service,id:'cancelled',cancelled:true},
    {...service,id:'future',date:'2025-12-10'}];
  assert.deepEqual(completedMaintenance(items,'car','2025-02-01').map(row=>row.id),['done']);
  assert.equal(savedMaintenanceBudget(null),null);
  assert.equal(savedMaintenanceBudget('AutoCare · budgetEstimat: '),null);
  assert.equal(savedMaintenanceBudget('AutoCare · budgetEstimat: 0'),0);
  assert.equal(savedMaintenanceBudget('AutoCare · budgetEstimat: 175,50'),17550);
});
