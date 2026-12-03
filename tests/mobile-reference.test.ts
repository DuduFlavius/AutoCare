import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {readFileSync} from 'node:fs';
import {renderToStaticMarkup} from 'react-dom/server';
import {MobileCockpit} from '../src/components/application/mobile-cockpit';
import {DocumentVault} from '../src/components/application/document-vault';
import {mobileWorkspaceSections} from '../src/lib/workspace';
import type {dashboard} from '../src/lib/service';
const noop=()=>{};
const today=new Date().toISOString().slice(0,10);
const car={id:'11111111-1111-4111-8111-111111111111',brand:'User vehicle',model:'One',plate:'OWNER',odometer:12345,archived:false};
const document={id:'doc',vehicleId:car.id,kind:'document',category:'ITP',title:'ITP',amountBani:10000,amountKnown:true,cancelled:false,date:today,expiresAt:null,provider:null,notes:null,parts:null,odometer:null,nextKm:null,status:{state:'incomplete',days:null,label:'Termen necompletat'}};
const data={profile:{timezone:'UTC'},vehicles:[car],records:[document],attachments:[],premium:true,notifications:[]} as unknown as Awaited<ReturnType<typeof dashboard>>;
test('mobile home and document vault show owner data, no stock BMW or pretend validity',()=>{
 const home=renderToStaticMarkup(createElement(MobileCockpit,{data,selectedVehicle:car.id,onSelectVehicle:noop,navigate:noop,onVehicle:noop,onCreate:noop,onRecord:noop,onNextService:noop,money:bani=>String(bani/100),exchangeNote:''}));
 assert.match(home,/User vehicle/);assert.match(home,/OWNER/);assert.match(home,/12[.,]345/);assert.doesNotMatch(home,/<img|BMW/);
 // One recorded expense owns the full distribution. The document status still has no made-up validity.
 assert.match(home,/Distribuția cheltuielilor.*<span>ITP<\/span><strong>100%<\/strong>/);
 assert.doesNotMatch(home.slice(home.indexOf('rg-home-attention')),/100%/);
 const vault=renderToStaticMarkup(createElement(DocumentVault,{data,vehicleId:'',onVehicle:noop,onEdit:noop,onCreate:noop,onArchive:noop,onRestore:noop,onHistory:noop,onUpload:async()=>{},onDeleteFile:noop,preview:true,busy:false}));
 assert.match(vault,/Termen necunoscut/);assert.match(vault,/Adaugă data de expirare/);assert.doesNotMatch(vault,/api\/v1\/files\//);assert.doesNotMatch(vault,/status=&|vehicleId=&|<img|BMW/);
 assert.match(vault,/kind=document/);assert.match(vault,/CSV/);assert.match(vault,/PDF/);
});
test('Signature 15 mobile navigation exposes Home, Garage, Add, Drive and More',()=>{
 assert.deepEqual(mobileWorkspaceSections.map(section=>section.id),['Dashboard','Garaj','Acțiuni','Plan întreținere','Mai multe']);
});

test('mobile Add opens Signature Quick Add while search keeps the workspace launcher',()=>{
 const nav=readFileSync(new URL('../src/components/application/mobile-navigation.tsx',import.meta.url),'utf8');
 const dashboard=readFileSync(new URL('../src/components/dashboard.tsx',import.meta.url),'utf8');
 assert.match(nav,/isAdd \? <button/);
 assert.match(nav,/type="button"/);
 assert.match(nav,/onClick=\{onAdd\}/);
 assert.match(dashboard,/onAdd=\{\(\)=>setQuickAddOpen\(true\)\}/);
 assert.match(dashboard,/onSearch=\{\(\)=>setLauncherOpen\(true\)\}/);
 assert.match(dashboard,/<QuickAdd [^\n]*onAction=\{openQuickAction\}/);
 assert.doesNotMatch(nav,/navigate\('Acțiuni'\)/);
});
test('mobile reference navigation keeps five unique functional destinations',()=>{
 assert.equal(new Set(mobileWorkspaceSections.map(s=>s.id)).size,5);
 for(const section of mobileWorkspaceSections){
  assert.ok(section.ro && section.en);
 }
});

test('home labels the last known expense when the current month has no known amounts',()=>{
 const previous=new Date(today.slice(0,7)+'-01T00:00:00Z');
 previous.setUTCDate(0);
 const old={...data.records[0],id:'old',date:previous.toISOString().slice(0,10),amountBani:25000};
 const unpriced={...data.records[0],id:'unpriced',kind:'expense',amountKnown:false};
 const home=renderToStaticMarkup(createElement(MobileCockpit,{data:{...data,records:[old,unpriced]},selectedVehicle:car.id,onSelectVehicle:noop,navigate:noop,onVehicle:noop,onCreate:noop,onRecord:noop,onNextService:noop,money:bani=>bani/100+' RON',exchangeNote:''}));
 const metrics=home.slice(home.indexOf('rg-home-snapshot'),home.indexOf('rg-home-activity'));
 assert.match(metrics,/Ultima cheltuială/);
 assert.match(metrics,/<strong>250 RON<\/strong>/);
 assert.match(metrics,/Fără sume luna aceasta/);
 assert.match(metrics,/Date insuficiente/);
 assert.doesNotMatch(metrics,/<strong>—<\/strong>/);
});
