/** Run against a localhost build with a synthetic Premium account and an isolated database. */
const assert=require('node:assert/strict');
const { mkdtemp } = require('node:fs/promises');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const {chromium,devices}=require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
 ? join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,'playwright') : 'playwright');
const base='http://127.0.0.1:3038';
(async()=>{
 assert.ok(process.env.QA_FIXTURE_PASSWORD,'Run against a localhost fixture with a seeded synthetic account.');
 const artifacts=await mkdtemp(join(tmpdir(),'autocare-chart-layout-'));
 const browser=await chromium.launch({executablePath:process.env.AUTOCARE_BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']});
 try {
  const fixture = await browser.newContext();
  const post = async (path, data) => {
    const response = await fixture.request.post(base + path, { headers:{Origin:base}, data });
    assert.ok(response.ok(), response.status() + ' ' + await response.text());
    return response.json();
  };
  await post('/api/auth/sign-in/email',{email:'alpha@example.invalid',password:process.env.QA_FIXTURE_PASSWORD});
  const car=await post('/api/v1/vehicles',{brand:'Citroën',model:'C5',plate:'TM426QA',year:2021,fuel:'Diesel',odometer:86000});
  const day=(offset)=>new Date(Date.now()+offset*86400000).toISOString().slice(0,10);
  for(const [i,n] of [86505,87820,90010].entries())
    await post('/api/v1/smartdrive/vehicles/'+car.id+'/readings',{date:day(i-4),odometer:n,notes:'Fixture'});
  await post('/api/v1/records',{kind:'expense',category:'Combustibil',title:'Alimentare test',vehicleId:car.id,date:day(-2),amountBani:48000});
  const storageState=await fixture.storageState();
  await fixture.close();

  const androidMode = process.argv.includes('--android-surface');
  const viewports = androidMode ? [[390,740,true],[320,640,true],[740,390,true]]
    : [[1440,900,false],[390,740,true],[320,640,true],[740,390,true]];
  for(const [width,height,mobile] of viewports){
   const native=androidMode;
   const context=await browser.newContext({...mobile?devices['Pixel 7']:{},viewport:{width,height},storageState});
   if(native)await context.addInitScript(()=>{window.androidBridge={postMessage(){}};});
   const page=await context.newPage();
   page.on('response',response=>{
    if(response.url().startsWith(base+'/api/')&&response.status()>=400)
      console.log('Fixture API failure',new URL(response.url()).pathname,response.status());
   });
   await page.goto(base+'/cont?tab=Kilometraj');
   const plot=page.locator('.ac-mileage-plot');
   await plot.waitFor();
   await page.waitForFunction(()=>document.querySelector('.ac-mileage-plot')?.querySelectorAll('button').length>=3);
   const audit=await plot.evaluate(plot=>{
    const rect=node=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
    const roots=[...plot.querySelectorAll('svg,button')], outer=rect(plot);
    const bad=roots.filter(node=>{const r=rect(node);return r.x<outer.x-2||r.y<outer.y-2||r.right>outer.right+2||r.bottom>outer.bottom+2;});
    return {plot:outer,figureBottom:plot.closest('figure').getBoundingClientRect().bottom,historyTop:plot.closest('section').nextElementSibling.getBoundingClientRect().top,children:roots.map(node=>({tag:node.tagName,position:getComputedStyle(node).position,background:getComputedStyle(node).backgroundColor,rect:rect(node)})),out:bad.length,overflow:document.documentElement.scrollWidth-innerWidth};
   });
   console.log(JSON.stringify({width,height,mobile,native,...audit}));
   if(width===390||width===1440){
    await plot.scrollIntoViewIfNeeded();
    await page.screenshot({path:join(artifacts,'mileage-'+(native?'android-mode-':'')+width+'.png')});
   }
   assert.equal(audit.out, 0);
   assert.equal(audit.overflow, 0);
   assert.ok(audit.plot.bottom<=audit.figureBottom&&audit.figureBottom<audit.historyTop,'chart in normal page flow');
   assert.ok(audit.children.filter(n=>n.tag==='BUTTON').every(n=>n.background==='rgba(0, 0, 0, 0)'&&n.rect.width>=44&&n.rect.height>=44));
   if(native)await page.waitForFunction(()=>window.Capacitor?.getPlatform?.()==='android');
   await plot.getByRole('button',{name:/86[. ]505 km/}).first().click();
   await page.locator('.ac-mileage-figure figcaption').getByText(/86[. ]505 km/).waitFor();
   const filter=page.locator('.ac-mileage-board input[type=date]').last();
   await filter.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
   await filter.click({trial:true});
   assert.equal(await filter.evaluate(e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e;}),true);
   await filter.fill(day(-4));
   assert.equal(await page.locator('.ac-mileage-table tbody tr').count(),1);
   const archive = page.locator('.ac-mileage-archive');
   if (!await archive.evaluate(element=>element.open)) await archive.locator('summary').click();
   const legacyChart = archive.locator('.ac-mileage-chart.rg-chart-surface svg');
   await legacyChart.waitFor();
   assert.ok(await legacyChart.evaluate(element=>element.getBoundingClientRect().bottom<=element.parentElement.getBoundingClientRect().bottom));
   await page.goto(base+'/cont?tab=Cheltuieli');
   await page.getByRole('button',{name:'Evoluție',exact:true}).click();
   for(const selector of ['.ac-step-plot','.ac-finance-plot']){
    const bounds=await page.locator(selector).evaluate(node=>{const p=node.getBoundingClientRect(),s=node.querySelector('svg').getBoundingClientRect();return s.right<=p.right+1&&s.bottom<=p.bottom+1&&s.left>=p.left-1&&s.top>=p.top-1;});
    assert.equal(bounds,true,selector);
   }
   await page.goto(base+'/cont?tab=Rapoarte');
   await page.getByRole('button',{name:'Finanțe',exact:true}).click();
   await page.locator('.ed-report-overview .ac-step-plot svg').waitFor();
   console.log('PASS '+(native?'Android-mode web':'Web')+' '+width+'×'+height);
   await context.close();
  }
  console.log(JSON.stringify({escapingChartElements:0,artifacts}));
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
