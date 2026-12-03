// Run against a local build and seeded QA accounts only.
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { chromium, devices } = require(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES
  ? path.join(process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES, 'playwright') : 'playwright');

const base = 'http://127.0.0.1:' + (process.env.QA_PORT || '3038');
const evidence = process.env.QA_EVIDENCE_DIR;
const phase = process.argv[2] || 'after';
async function run() {
 const browser=await chromium.launch({executablePath:process.env.AUTOCARE_BROWSER_EXECUTABLE,args:['--disable-dev-shm-usage']});
 try{
  const fixture=await browser.newContext();
  async function post(path,data){
   const res=await fixture.request.post(base+path,{data,headers:{Origin:base,'x-real-ip':'198.51.100.55'}});
   assert.ok(res.ok(),await res.text());return res.json();
  }
  await post('/api/auth/sign-in/email',{email:'alpha@example.invalid',password:process.env.QA_FIXTURE_PASSWORD});
  const car=await post('/api/v1/vehicles',{brand:'Citroën',model:'C5',plate:'TM426QA',year:2021,fuel:'Diesel',odometer:86000});
  const today=new Date().toISOString().slice(0,10), cursor=new Date(today.slice(0,7)+'-01T00:00:00Z');
  cursor.setUTCMonth(cursor.getUTCMonth()-1);
  const lastMonth=cursor.toISOString().slice(0,7);
  for(const [date,odometer] of [[lastMonth+'-10',86100],[lastMonth+'-13',86300],[lastMonth+'-26',86750],[today,87050],[today,87250]]){
   await post('/api/v1/smartdrive/vehicles/'+car.id+'/readings',{date,odometer,notes:'Fixture'});
  }
  for(const [day,odometer,liters,full,amountBani] of [[10,86100,40,true,29000],[13,86300,12,false,8400],[26,86750,24,true,16800]]){
   const date=lastMonth+'-'+day;
   await post('/api/v1/records',{kind:'expense',category:'Combustibil',title:'Alimentare '+day,vehicleId:car.id,date,amountBani,odometer,
    parts:'AutoCareFuel:'+JSON.stringify({liters,full})});
  }
  await post('/api/v1/records',{kind:'expense',category:'Frâne',title:'Plăcuțe de frână și verificarea sistemului de frânare',vehicleId:car.id,date:today,amountBani:14000});
  cursor.setUTCMonth(cursor.getUTCMonth()-7);
  await post('/api/v1/records',{kind:'expense',category:'Service',title:'Service mai vechi',vehicleId:car.id,date:cursor.toISOString().slice(0,7)+'-10',amountBani:8200});
  await post('/api/v1/records',{kind:'document',category:'ITP',title:'Inspecție tehnică',vehicleId:car.id,date:today,expiresAt:'2027-10-10'});
  if (!phase.startsWith('before')) {
   await post('/api/v1/records',{kind:'service',category:'Revizie',title:'Schimb ulei și filtre',vehicleId:car.id,date:today,nextKm:95000,odometer:87250});
  }
  const storageState=await fixture.storageState();
  await fixture.close();
  if (evidence) await fs.mkdir(evidence,{recursive:true});
  const failures = [];
  const views = [
    ['Dashboard','dashboard'], ['Garaj','garage'], ['Documente','documents'],
    ['Întreținere','maintenance'], ['Calendar','calendar'], ['Kilometraj','mileage'],
    ['Cheltuieli','expenses'], ['Rapoarte','reports'], ['Rapoarte','fuel'],
    ['Istoric auto','history'], ['Plan întreținere','smartdrive'], ['AutoCare AI','ai'],
    ['Centru de suport','support'], ['Centru de ajutor','help'], ['Notificări','notifications'], ['Abonament','subscription'],
    ['Cont','account'], ['Setări','settings'], ['RCA & Rovinietă','renewals'],
  ];
  const evidenceWidths=process.env.QA_WIDTHS?.split(',').map(Number);
  const profiles = evidenceWidths ? evidenceWidths.map(width=>({
    name:String(width),width,height:width<768?844:900,mobile:width<768,native:width<768,
  })) : [
    {name:'desktop',width:1440,height:900},
    {name:'tablet',width:820,height:1024},
    {name:'android-sim',width:390,height:844,mobile:true,native:true},
    {name:'compact-zoom',width:360,height:740,mobile:true,zoom:1.25,homeOnly:true},
    {name:'desktop-zoom',width:1440,height:900,zoom:1.5,homeOnly:true},
  ];
  for (const profile of profiles.filter(item=>!process.env.QA_PROFILE||item.name===process.env.QA_PROFILE)){
    const ctx = await browser.newContext({
      ...(profile.mobile ? devices['Pixel 7'] : {}), storageState,
      viewport:{width:profile.width,height:profile.height}, deviceScaleFactor:1,
    });
    if (profile.native) await ctx.addInitScript(()=>{ window.androidBridge={postMessage(){}}; });
    if (profile.mobile) await ctx.addInitScript(()=>{
      const viewport = new EventTarget();
      let height;
      for (const [key,read] of Object.entries({
        width:()=>innerWidth, height:()=>height??innerHeight,
        offsetTop:()=>0, offsetLeft:()=>0, scale:()=>1,
      })) Object.defineProperty(viewport,key,{get:read});
      Object.defineProperty(window,'visualViewport',{value:viewport,configurable:true});
      window.qaKeyboard = value => {
        height = value;
        document.querySelector('#qa-keyboard-overlay')?.remove();
        if (height) {
          const overlay = document.createElement('div');
          overlay.id = 'qa-keyboard-overlay';
          overlay.style.cssText = 'position:fixed;inset:auto 0 0;z-index:30000;pointer-events:none;background:#e4e6eb;color:#232c3a;padding:14px;font:700 14px system-ui;height:'+(innerHeight-height)+'px;';
          overlay.textContent = 'Zonă IME simulată';
          document.body.append(overlay);
        }
        viewport.dispatchEvent(new Event('resize'));
      };
    });
    const page = await ctx.newPage();
    page.setDefaultTimeout(10000);
    const main = page.locator('#workspace-main[aria-busy=false]');
    async function check(name,action) {
      try {
        await action();
        const dimensions = await page.evaluate(()=>({
          width:innerWidth, height:innerHeight,
          overflow:document.documentElement.scrollWidth-innerWidth,
          pageHeight:document.documentElement.scrollHeight,
        }));
        if (evidence) await page.screenshot({path:path.join(evidence,`${phase}-${name}-${profile.name}.png`),scale:'css',fullPage:!evidenceWidths&&name==='dashboard'});
        assert.ok(dimensions.overflow<=1,`Horizontal document overflow: ${dimensions.overflow}px`);
        console.log(JSON.stringify({profile:profile.name,name,status:'PASS',...dimensions}));
      } catch (error) {
        failures.push(`${profile.name}/${name}: ${error.message}`);
        console.log(JSON.stringify({profile:profile.name,name,status:'FAIL',reason:error.message}));
        if (evidence) await page.screenshot({path:path.join(evidence,`${phase}-${name}-${profile.name}-failure.png`),scale:'css'});
      }
    }
    const open = async tab => {
      if (new URL(page.url()).pathname !== '/cont') {
        const response = await page.goto(base+'/cont?tab='+encodeURIComponent(tab));
        assert.ok(response?.ok());
      } else {
        // Exercise the workspace's actual back/forward handler without reloading all account data.
        await page.evaluate(tab=>{
          history.pushState(null,'','/cont?tab='+encodeURIComponent(tab));
          dispatchEvent(new PopStateEvent('popstate'));
          window.scrollTo(0,0);
        },tab);
      }
      await main.waitFor();
      const names = tab==='Plan întreținere' ? [tab,'Dashboard','Kilometraj','SmartDrive GPS'] : [tab];
      await page.waitForFunction(names=>{
        const current=document.querySelector('#workspace-main')?.closest('[data-workspace-section]')?.dataset.workspaceSection;
        return names.includes(current);
      },names);
      if(profile.zoom) await page.evaluate(zoom=>{document.documentElement.style.zoom=String(zoom);},profile.zoom);
    };
    for (const [tab,name] of profile.homeOnly?views.slice(0,1):views){
      await check(name,async()=>{
        await open(tab);
        const section=await main.evaluate(el=>el.closest('[data-workspace-section]')?.dataset.workspaceSection);
        assert.ok(section===tab||(tab==='Plan întreținere'&&['Dashboard','Kilometraj','SmartDrive GPS'].includes(section)),`Expected ${tab}, found ${section}`);
        assert.ok((await main.innerText()).trim().length>0,'Workspace is blank');
        if(name==='fuel') {
          await main.getByRole('button',{name:'Alimentări',exact:true}).click();
          if (!phase.startsWith('before')) {
            const fuel=main.locator('.rg-fuel-analysis');
            await fuel.getByRole('figure').waitFor();
            await fuel.scrollIntoViewIfNeeded();
            if(evidence)await page.screenshot({path:path.join(evidence,`${phase}-fuel-chart-${profile.name}.png`),scale:'css'});
            await fuel.getByRole('button',{name:'Preț pe litru',exact:true}).click();
            const cursor=fuel.getByRole('slider');
            await cursor.press('Home');
            assert.match(await cursor.getAttribute('aria-valuetext'),/7,25/);
            await fuel.getByRole('button',{name:'Istoric',exact:true}).click();
            assert.match(await fuel.getByRole('table').innerText(),/40 L/);
          }
        }
        if(name==='maintenance' && !phase.startsWith('before')) {
          const layout=main.locator('.ac-service-layout');
          const boxes=await layout.evaluate(el=>{
            const outer=el.getBoundingClientRect();
            const parent=el.parentElement.getBoundingClientRect();
            const plan=el.querySelector('.ac-service-plan').getBoundingClientRect();
            const timeline=el.querySelector('.ac-maintenance-timeline').getBoundingClientRect();
            return {outer:outer.width,parent:parent.width,plan:plan.width,timeline:timeline.width,
              overlaps:plan.right>timeline.left+1&&plan.bottom>timeline.top+1&&plan.top<timeline.bottom-1};
          });
          assert.ok(boxes.outer>=boxes.parent-1 && boxes.plan>=210 && boxes.timeline>=210 && !boxes.overlaps,JSON.stringify(boxes));
          await layout.getByRole('button',{name:/Schimb ulei și filtre/}).first().click();
          const editor=page.getByRole('dialog',{name:'Editează intervenția'});
          await editor.waitFor();
          if(evidence)await page.screenshot({path:path.join(evidence,`${phase}-service-editor-${profile.name}.png`),scale:'css'});
          await editor.getByRole('button',{name:'Anulează',exact:true}).click();
          await editor.waitFor({state:'hidden'});
          await page.evaluate(()=>window.scrollTo(0,0));
        }
        if(name==='mileage' && !phase.startsWith('before')) {
          const mileage = main.locator('.rg-mileage-analysis');
          const figure = mileage.getByRole('figure');
          await figure.waitFor();
          await figure.getByRole('slider').press('End');
          assert.match(await figure.getByRole('slider').getAttribute('aria-valuetext'),/87[.\s]250 km/);
          await page.evaluate(()=>window.scrollTo(0,0));
        }
        if(name==='help' && !phase.startsWith('before')) {
          const search=main.getByRole('searchbox');
          await search.fill('parola');
          const article=main.locator('.ac-help-results details').filter({hasText:'Cum recuperez accesul la cont?'});
          await article.locator('summary').click();
          await article.getByText('Folosește adresa asociată contului',{exact:false}).waitFor();
          await search.clear();
          await main.getByRole('button',{name:'Vezi toate întrebările'}).click();
          assert.equal(await main.locator('.ac-help-results details').count(),15);
          await main.getByRole('button',{name:'Arată mai puține întrebări'}).click();
          await page.evaluate(()=>window.scrollTo(0,0));
        }
        if(name==='dashboard' && !phase.startsWith('before')){
          const metrics = await main.locator('.rg-reborn-home').evaluate(board=>{
            const groups = ['.rg-home-vehicle','.rg-home-snapshot','.rg-home-workbench','.rg-home-activity','.ac-home-smartdrive-compact']
              .map(selector=>board.querySelector(selector));
            const positions=groups.map(group=>group?.getBoundingClientRect());
            const snapshot=Array.from(groups[1].children,child=>child.getBoundingClientRect());
            const panels=groups.slice(2,4).flatMap(group=>Array.from(group.children,child=>child.getBoundingClientRect()));
            const boardBounds=board.getBoundingClientRect();
            const hits=Array.from(board.querySelectorAll('.rg-home-doc-row,.rg-home-secondary li button')).flatMap(row=>{
              const children=Array.from(row.children,child=>child.getBoundingClientRect());
              return children.slice(1).filter((child,index)=>children[index].right>child.left+1);
            });
            return {
              width:board.clientWidth,
              grid:getComputedStyle(board).gridTemplateColumns,
              sidebar:positions[3].left>positions[2].left,
              metricCount:snapshot.length,
              metricRow:snapshot.filter(rect=>Math.abs(rect.top-snapshot[0].top)<1).length,
              panelWidths:panels.map(rect=>Math.round(rect.width)),
              clipped:panels.concat(snapshot).some(rect=>rect.width<=0||rect.left<boardBounds.left-1||rect.right>boardBounds.right+1),
              collisions:hits.length,
              mobile:matchMedia('(max-width:900px)').matches,
              ordered:positions[1].top>=positions[0].bottom-1 && positions[2].top>=positions[0].bottom-1 &&
                (matchMedia('(max-width:900px)').matches
                  ? positions[1].top>=positions[2].bottom-1
                  : positions[2].top>=positions[1].bottom-1),
            };
          });
          console.log(JSON.stringify({profile:profile.name,dashboard:metrics}));
          if(!profile.zoom) assert.equal(metrics.sidebar,profile.width>1050);
          assert.equal(metrics.metricCount,3);
          assert.equal(metrics.metricRow,1);
          assert.equal(metrics.collisions,0,'Dashboard status and labels collide');
          assert.equal(metrics.clipped,false,'Dashboard cards extend outside their grid');
          assert.equal(metrics.ordered,true,'Main dashboard groups overlap');
          await main.getByRole('heading',{name:'Cheltuielile',exact:true}).waitFor();
          const expensePanel=main.locator('.rg-home-expenses');
          const figure=expensePanel.getByRole('figure',{name:'Cheltuieli cumulative',exact:true});
          await figure.waitFor();
          const total=expensePanel.locator('.rg-home-expense-summary strong');
          assert.match(await total.innerText(),/682,00/);
          await expensePanel.getByRole('button',{name:'12 luni',exact:true}).click();
          assert.match(await total.innerText(),/764,00/);
          await expensePanel.getByRole('button',{name:'Tot',exact:true}).click();
          assert.match(await total.innerText(),/764,00/);
          await expensePanel.getByRole('button',{name:'6 luni',exact:true}).click();
          const cursor=figure.getByRole('slider');
          await cursor.press('Home');
          assert.match(await cursor.getAttribute('aria-valuetext'),/0,00/);
          await cursor.press('End');
          assert.match(await cursor.getAttribute('aria-valuetext'),/682,00/);
        }
      });
    }
    if(profile.mobile && !profile.homeOnly && phase.startsWith('before')){
      await check('mobile-menu',async()=>{
        await open('Dashboard');
        await page.getByRole('button',{name:'Mai multe',exact:true}).click();
        await page.getByRole('dialog',{name:'Meniu',exact:true}).waitFor();
        if(evidence)await page.screenshot({path:path.join(evidence,`${phase}-menu-open-${profile.name}.png`),scale:'css'});
        await page.keyboard.press('Escape');
      });
    }
    if(profile.mobile && !profile.homeOnly && !phase.startsWith('before')){
      await check('mobile-menu',async()=>{
        await open('Dashboard');
        const trigger=page.getByRole('button',{name:'Deschide meniul',exact:true});
        await trigger.click();
        const menu=page.getByRole('dialog',{name:'Meniu',exact:true});
        await menu.waitFor();
        assert.equal(await menu.getByRole('button',{name:'Acasă',exact:true}).getAttribute('aria-current'),'page');
        assert.equal(await menu.locator('nav').evaluate(el=>el.scrollHeight>el.clientHeight),true);
        if(evidence)await page.screenshot({path:path.join(evidence,`${phase}-menu-open-${profile.name}.png`),scale:'css'});
        await page.keyboard.press('Escape');
        await menu.waitFor({state:'hidden'});
        assert.equal(await trigger.evaluate(el=>document.activeElement===el),true);
        await page.getByRole('button',{name:'Mai multe',exact:true}).click();
        await menu.getByRole('button',{name:'Garajul meu',exact:true}).click();
        await menu.waitFor({state:'hidden'});
        await main.locator('.rg-garage-page').waitFor();
      });
    }
    if (!profile.homeOnly){
      await check('garage-filter',async()=>{
        await open('Garaj');
        await main.getByRole('button',{name:/Adaugă vehicul|Adaugă mașină/}).filter({visible:true}).first().click();
        const input=page.locator('input[name=brand]');
        await input.fill('citroen');
        const menu=page.locator('.ac-suggestion-menu');
        const result=menu.getByRole('option',{name:'Citroën',exact:true}).first();
        await result.waitFor();
        if(profile.mobile){
          await page.evaluate(()=>window.qaKeyboard(510));
          await page.waitForFunction(()=>document.querySelector('.ac-suggestion-menu')?.getBoundingClientRect().bottom<=511);
          assert.equal(await input.evaluate(field=>document.activeElement===field),true);
        }
        if (evidence) {
          await page.screenshot({path:path.join(evidence,`${phase}-garage-options-${profile.name}.png`),scale:'css'});
        }
        await result.click();
        assert.equal(await input.inputValue(),'Citroën');
        if (profile.mobile) await page.evaluate(()=>window.qaKeyboard(null));
      });
      await check('founder',async()=>{
        const response=await page.goto(base+'/admin');
        assert.ok(response?.ok());
        await page.locator('.founder-sidebar').getByRole('button',{name:'Mail Studio',exact:true}).waitFor();
      });
      await check('mail-studio',async()=>{
        await page.locator('.founder-sidebar').getByRole('button',{name:'Mail Studio',exact:true}).click();
        await page.getByRole('button',{name:'Ciornă nouă',exact:true}).click();
        await page.getByText('Caută un subiect din bibliotecă',{exact:true}).click();
        const library=page.getByRole('region',{name:'Bibliotecă de subiecte'});
        await library.getByLabel('Caută subiecte').fill('statusul unei mentenatne');
        await library.getByText('Statusul unei mentenanțe în curs',{exact:true}).first().waitFor();
      });
    }
    if(evidenceWidths) await check('updates',async()=>{
      await page.goto(base+'/cont?update=1');
      await page.locator('dialog.uc-dialog').getByRole('heading',{name:'Centrul de actualizare',exact:true}).waitFor();
    });
    await ctx.close();
  }
  assert.equal(failures.length,0,failures.join('\n'));
 } finally {
  await browser.close();
 }
}

run().catch(error=>{console.error(error);process.exitCode=1;});
