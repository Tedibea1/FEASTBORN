/* Run: CHROMIUM_PATH=/path/to/chromium THREE_PATH=/path/to/three.min.js node --test tests/i18n.browser.test.cjs
 * Playwright and local Chromium required. THREE_PATH optionally supplies the
 * unchanged Three.js 0.150.1 referenced in the original index. */
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const base='c5e88f4b625392c3d4147dc6ee8948cdf42fb6d2';
const {chromium}=require('playwright');
const launch=()=>chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const scriptFiles=['index.html','js/game.js','js/world.js'];
const mime = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'};
function localServer(){
  const stable=Object.fromEntries(scriptFiles.map(f=>[f,execFileSync('git',['show',base+':'+f],{cwd:root})]));
  const server=http.createServer((req,res)=>{
    const u=new URL(req.url,'http://127.0.0.1');const parts=u.pathname.split('/');
    const mode=parts[1],rel=parts.slice(2).join('/')||'index.html';
    const target=path.resolve(root,rel);if(!target.startsWith(root+path.sep)){res.writeHead(403);return res.end();}
    try{
      const data=mode==='stable'&&stable[rel]?stable[rel]:fs.readFileSync(target);
      res.setHeader('content-type',mime[path.extname(target)]||'application/octet-stream');res.end(data);
    }catch{res.writeHead(404);res.end();}
  });
  return new Promise(resolve=>server.listen(0,'127.0.0.1',()=>resolve({server,origin:'http://127.0.0.1:'+server.address().port})));
}
async function routeThree(page,enable){
  await page.route('https://cdnjs.cloudflare.com/ajax/libs/three.js/**',r=>enable&&process.env.THREE_PATH?r.fulfill({path:process.env.THREE_PATH,contentType:'application/javascript'}):r.abort());
}
async function language(page,where,lang){
  await page.locator(where+' [data-feast-lang='+lang+']').click();
  await page.waitForFunction(lang=>document.documentElement.lang===lang,lang);
}
async function waitStorage(page){await page.waitForFunction(()=>document.querySelector('#saveList')?.children.length>0);}
const savedData=page=>page.evaluate(()=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('feastborn_v1_sauvegardes',1);
  req.onerror=()=>reject(req.error);req.onsuccess=()=>{let db=req.result;const tx=db.transaction('slots','readonly'),get=tx.objectStore('slots').getAll();get.onsuccess=()=>{const result=get.result;db.close();resolve(result)};get.onerror=()=>{db.close();reject(get.error)}};
}));

test('stable save restored in English, all tabs, paused switch, dynamic journal and reload', {timeout:90000},async()=>{
 const b=await launch(),{server,origin}=await localServer();
 try{
  const page=await b.newPage({viewport:{width:1440,height:950}}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));await routeThree(page,false);
  await page.goto(origin+'/stable/index.html');await waitStorage(page);
  await page.locator('#newCareer').click();
  await page.locator('#partyName').fill('Force');await page.locator('#playerName').fill('Classe');
  await page.locator('#playerClass').selectOption('Épéiste');
  await page.locator('#characterForm button[type=submit]').click();
  await page.locator('#app').waitFor({state:'visible'});
  await page.locator('#pauseBtn').click();await page.locator('#homeBtn').click();await page.locator('#welcome').waitFor({state:'visible'});
  await page.waitForTimeout(300);
  const old=(await savedData(page))[0];assert.equal(old.label,'Force');assert.equal(old.data.player.class,'Épéiste');assert.equal(old.data.player.name,'Classe');assert.equal(old.data.paused,true);
  await page.goto(origin+'/translated/index.html');await waitStorage(page);
  await page.locator('#feastLanguageGate').waitFor({state:'visible'});
  await language(page,'#feastLanguageGate','en');
  assert.match(await page.locator('#saveList').innerText(),/Force[\s\S]*Classe[\s\S]*Swordswoman/);
  await page.locator('.load-world').click();await page.locator('#app').waitFor({state:'visible'});
  await page.waitForTimeout(200);const before=(await savedData(page))[0].data;
  for(const field of ['name','class','gold','hunger','rank'])assert.equal(before.player[field],old.data.player[field]);
  assert.equal(before.worldMinutes,old.data.worldMinutes);
  for(const [tab,phrase] of Object.entries({dashboard:'CHARACTER SHEET',inventory:'EQUIPPED GEAR',training:'Gym',shop:'MERCHANT CATALOG',association:'Gross loot',guilds:'GUILD',finance:'Investment market',bank:'SAVINGS & LOANS',debts:'BILLS AND DUE DATES',mail:'Inbox',journal:'Classe',ranking:'RANKINGS'})){
    await page.locator('[data-page='+tab+']').click();
    assert.ok((await page.locator('#page-'+tab).innerText()).includes(phrase),tab);
  }
  await language(page,'.header-tools','fr');
  assert.equal((await page.locator('[data-page=dashboard]').innerText()).trim(),'◈ Fiche personnage');
  await language(page,'.header-tools','en');
  assert.equal((await page.locator('[data-page=dashboard]').innerText()).trim(),'◈ Character Sheet');
  await page.locator('#saveBtn').click();await page.waitForTimeout(300);
  const after=(await savedData(page))[0].data;
  assert.deepEqual(after,before,'language switching cannot modify paused game data');
  const confirmPromise=page.waitForEvent('dialog');await page.locator('#pauseBtn').click();await page.locator('[data-page=bank]').click();
  const click=page.locator('[data-take-loan="500"]').click();const dialog=await confirmPromise;
  assert.match(dialog.message(),/Request|Ask for|Apply for/);assert.match(dialog.message(),/500 gold/);assert.match(dialog.message(),/560 gold/);await dialog.dismiss();await click;
  await page.locator('#pauseBtn').click();
  await page.locator('#homeBtn').click();await page.locator('#welcome').waitFor({state:'visible'});await page.reload();await waitStorage(page);
  assert.equal(await page.locator('html').getAttribute('lang'),'en');
  assert.equal(await page.locator('#feastLanguageGate').isHidden(),true);
  assert.match(await page.locator('#saveList').innerText(),/Force[\s\S]*Classe[\s\S]*Swordswoman/);
  assert.deepEqual(errors,[]);
 }finally{await b.close();await new Promise(r=>server.close(r));}
});

test('direct index.html on mobile, locale change and offline preference fallback', {timeout:60000},async()=>{
 const b=await launch();
 try{
  const page=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await routeThree(page,false);
  await page.addInitScript(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k==='feastborn_ui_language_v1')throw Error('Preference unavailable');return original.call(this,k,v)}});
  await page.goto('file://'+path.join(root,'index.html'));await language(page,'#feastLanguageGate','en');
  assert.equal((await page.locator('#newCareer').innerText()).trim(),'+ Create a new game');
  await language(page,'.feast-language-menu','fr');
  assert.equal((await page.locator('#newCareer').innerText()).trim(),'+ Créer une nouvelle partie');
  assert.equal(await page.locator('.feast-language-menu [data-feast-lang=fr]').isVisible(),true);
  await language(page,'.feast-language-menu','en');
 }finally{await b.close();}
});

test('real map canvas label redraw on language change',{skip:!process.env.THREE_PATH,timeout:60000},async()=>{
 const b=await launch();
 try{
  const page=await b.newPage({viewport:{width:1100,height:700}});
  await routeThree(page,true);
  await page.addInitScript(()=>{window.__mapLabels=[];const f=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(text,...rest){window.__mapLabels.push(text);return f.call(this,text,...rest)}});
  await page.goto('file://'+path.join(root,'index.html'));
  await page.waitForFunction(()=>window.FeastbornWorld?.isReady());
  assert.ok(await page.evaluate(()=>window.__mapLabels.includes('Banque')));
  await language(page,'#feastLanguageGate','en');
  assert.ok(await page.evaluate(()=>window.__mapLabels.includes('Bank')));
  assert.ok(await page.evaluate(()=>window.__mapLabels.includes('Dungeon E')));
  await page.evaluate(()=>{window.__mapLabels.length=0;});
  await language(page,'.feast-language-menu','fr');
  assert.ok(await page.evaluate(()=>window.__mapLabels.includes('Banque')));
  assert.ok(await page.evaluate(()=>window.__mapLabels.includes('Donjon E')));
 }finally{await b.close();}
});
