// Browser uses an unresolvable .invalid host. Every request is fulfilled in memory or aborted.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {site,instance,store,data,passwords,root,read}=require('./isolated-edge.cjs');
const directory=path.resolve(process.argv[2]);fs.mkdirSync(directory,{recursive:true});
const origin='https://isolated.invalid';
const headers=Object.fromEntries(JSON.parse(read('edgeone.json')).headers[0].headers.map(x=>[x.key,x.value]));
const pid='autumn_2026_12_math_1',db=data();
db.students[pid][0].name='合成甲<em data-qa>测试</em>';
db.students[pid][1].name='=CMD|fixture';
const blob=store(db),handlers={},errors=[],requests=[];
const media={html:'text/html; charset=utf-8',png:'image/png',js:'application/javascript; charset=utf-8',css:'text/css; charset=utf-8'};
async function intercept(route){
 const req=route.request(),u=new URL(req.url());
 if(u.origin!==origin){errors.push('external request blocked');return route.abort();}
 const file=u.pathname==='/'?'index.html':u.pathname.slice(1);
 requests.push(file);
 if(file.startsWith('api/')){
   const name=file.slice(4),h=await req.allHeaders();
   for(const k of ['origin','referer'])if(h[k])h[k]=h[k].replace(origin,site);
   const call=handlers[name] ||= instance(name,blob);
   const r=await call(req.method(),req.postData()||undefined,h,u.search);
   if(r.headers.location)r.headers.location=r.headers.location.replace(site,origin);
   return route.fulfill({status:r.status,body:r.text,headers:r.headers});
 }
 const f=path.join(root,file);
 if(!fs.existsSync(f))return route.fulfill({status:404,body:''});
 await route.fulfill({body:fs.readFileSync(f),contentType:media[file.split('.').pop()],headers});
}
async function main(){
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,headless:true});
 console.log(browser.version());
 async function create(mobile=false){
   const c=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:960},serviceWorkers:'block',isMobile:mobile});
   await c.route('**/*',intercept);
   const p=await c.newPage();
   p.setDefaultTimeout(9000);
   p.on('pageerror',err=>{console.log('page error',err.message.slice(0,160));errors.push(err.message.slice(0,160))});
   p.on('console',msg=>{if(msg.type()==='error' && !msg.text().includes('401') && !msg.text().includes('404')){console.log('console',msg.text().slice(0,200),msg.location().lineNumber);errors.push(msg.text().slice(0,160));}});
   return p;
 }
 const p=await create();
 async function login(role='teacher'){
   await p.fill('#staffPassword',passwords[role]);
   await p.click('#staffLogin button');
   await p.waitForFunction(()=>window.baofenStateVersion?.()>=123);
   await p.waitForFunction(()=>typeof STATE!=='undefined' && STATE.bootstrap?.papers?.length===13);
 }
 async function download(name,click){
   const [d]=await Promise.all([p.waitForEvent('download',{timeout:22000}),click()]);
   await d.saveAs(path.join(directory,name));console.log('saved',name);
 }
 try{
   await p.goto(origin);
   await p.waitForSelector('#staffLogin button:enabled');
   assert(!requests.includes('api/cloud-state'));
   await p.screenshot({path:path.join(directory,'login.png')});
   await login();
   assert.equal(await p.evaluate(()=>document.cookie.includes('__Host-baofen')),false);
   await p.reload();await p.waitForFunction(()=>window.baofenStateVersion?.()===123);
   console.log('login and session reload OK');
   await p.evaluate(async id=>{await enterScores(id); await saveStudentActualContract(id,'fake_1',102);},pid);
   assert.equal(blob.entries.get('changes-v2/124.json').event.student.confirmed_target,102);
   assert.equal(await p.locator('[data-qa]').count(),0);
   await p.locator('[data-onclick="switchWsTab(\'manual\')"]').first().click();
   await p.fill('#draftName','合成新增');
   await p.locator('.q-score-input').first().fill('1');
   await p.locator('button[data-onclick="saveDraftStudent(false)"]').first().click();
   await p.waitForFunction(()=>window.baofenStateVersion?.()===125);
   assert.equal(blob.entries.get('changes-v2/125.json').event.student.name,'合成新增');
   console.log('manual score save, target confirmation and escaped name OK');
   await download('cohort.xlsx',()=>p.evaluate(id=>{
     const a=document.createElement('a');a.href='/api/export/paper/'+id+'?mode=cohort';document.body.append(a);a.click();
   },pid));
   await p.evaluate(id=>PlanStudio.open(id,'fake_1'),pid);
   await p.fill('[data-setting=note]','建议 <em data-qa>安全文本</em> 13800000001');
   const preview=p.frameLocator('.studio-proof iframe');
   await preview.locator('.bp-page').first().waitFor();
   assert.equal(await preview.locator('[data-qa]').count(),0);
   await download('parent.html',()=>p.click('[data-action=download]'));
   const html=fs.readFileSync(path.join(directory,'parent.html'),'utf8');
   assert(!/13800000001|PRIVATE-NO|fake_1|<em data-qa>|=CMD|student_id|student_no|\bscores\b|\btiers\b/.test(html));
   assert(html.includes('安全文本'));
   await download('parent.pdf',()=>p.click('[data-action=print-parent]'));
   await p.click('[data-action=share]');
   const link=await p.inputValue('#shareUrlInput');
   const token=new URL(link).searchParams.get('share');
   assert(token);
   await p.click('.share-modal [data-close]');
   const start=requests.length;
   const m=await create(true);
   await m.goto(origin+'/?share='+token);await m.waitForSelector('.ps-target-card');
   assert.equal(await m.locator('#staffLogin,[data-qa]').count(),0);
   const body=await m.locator('body').innerText();
   assert(!body.includes('13800000001')&&!body.includes('=CMD') && body.includes('安全文本'));
   await m.screenshot({path:path.join(directory,'family.png'),fullPage:true});
   // Browser routing does not intercept subsequent HTTP redirects. Check the handler's Location then follow it in the same offline context.
   const direct=await handlers['share-plan']('GET',undefined,{accept:'text/html'},'?id='+token);
   assert.equal(direct.status,302);
   assert.equal(direct.headers.location,site+'/share.html?share='+token);
   const r=await m.goto(direct.headers.location.replace(site,origin));
   assert.equal(r.status(),200);await m.waitForSelector('.ps-target-card');
   assert.deepEqual(requests.slice(start).filter(x=>x.startsWith('api/')),['api/share-plan','api/share-plan']);
   console.log('mobile ?share, direct API navigation, independent JSON and escaped note OK');
   await p.click('#planStudio [data-action=close]');
   await p.evaluate(async id=>{const d=await ensurePaperLoaded(id);await PlanStudio.openBatch(id,d.cohort.results.slice(0,2))},pid);
   await download('batch.xlsx',()=>p.click('[data-action=share]'));
   await download('batch.zip',()=>p.click('[data-action=download]'));
   await download('batch.pdf',()=>p.click('[data-action=print-parent]'));
   await p.click('#planStudio [data-action=close]');
   await p.evaluate(()=>{localStorage.setItem('jiahui_baofen_offline_v8','old');localStorage.setItem('jhss_share_old','old');});
   await p.click('#staffLogout');await p.waitForURL('**/?locked=1',{timeout:2000}).catch(()=>{});
   await p.waitForSelector('#staffLogin button:enabled');
   assert(!(await p.context().cookies()).some(x=>x.name==='__Host-baofen'));
   assert.equal(await p.evaluate(()=>localStorage.getItem('jiahui_baofen_offline_v8')||localStorage.getItem('jhss_share_old')),null);
   await login();
   await p.context().clearCookies();
   await p.evaluate(()=>{localStorage.setItem('jiahui_baofen_offline_v7','old');window.syncFromCloud()});
   await p.waitForSelector('#staffLogin button:enabled');
   assert.equal(await p.evaluate(()=>localStorage.getItem('jiahui_baofen_offline_v7')),null);
   await login('leader');
   assert.equal(await p.evaluate(()=>window.baofenRole),'leader');
   await p.locator('#mainNav [data-view=rules]').click();
   await p.locator('#leaderLockCheckbox').check();
   await p.waitForFunction(()=>STATE.bootstrap?.leader_locked===true);
   await p.locator('#leaderLockCheckbox').uncheck();
   await p.waitForFunction(()=>STATE.bootstrap?.leader_locked===false);
   console.log('leader can set and release lock without a second prompt');
   if(process.env.POLL_CHECK){
     await p.evaluate(()=>{window.focus();});
     const started=Date.now(),count=blob.reads.length;
     await p.waitForRequest(r=>r.url().includes('since=127&delta=1&ev=1'),{timeout:41500});
     console.log('visible browser delta poll after '+Math.round((Date.now()-started)/1000)+' s, prior reads='+count);
   }
   assert.deepEqual(errors,[]);
   console.log('logout, session loss and cache deletion OK; 0 JS or CSP errors; all traffic intercepted');
 }catch(e){
   console.error(e.message.split('?share=')[0].slice(0,230),e.stack.split('\n').filter(x=>x.includes('browser323.cjs')).slice(-2));
   console.log('last routes',requests.slice(-12));
   await p.screenshot({path:path.join(directory,'failure.png')}).catch(()=>{});
   console.log((await p.locator('body').innerText()).slice(-260));process.exitCode=1;
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1});
