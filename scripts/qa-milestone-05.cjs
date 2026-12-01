// Read-only regression suite. The local server and mocked API never send real leads.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http');
const {chromium}=require('playwright');
const inv=JSON.parse(fs.readFileSync('data/portfolio-master-inventory.json','utf8'));
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.svg':'image/svg+xml','.mp4':'video/mp4','.json':'application/json'};
const server=http.createServer((req,res)=>{
 let url;try{url=new URL(req.url,'http://localhost')}catch{res.writeHead(400).end();return}
 if(url.pathname.startsWith('/api/')){res.writeHead(200,{'Content-Type':'application/json'}).end('{"items":[]}');return}
 let file=path.resolve('.'+decodeURIComponent(url.pathname));
 if(file!==process.cwd()&&!file.startsWith(process.cwd()+path.sep)){res.writeHead(403).end();return}
 if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
 if(!fs.existsSync(file)&&!path.extname(file))file+='.html';
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}
 const size=fs.statSync(file).size,type=mime[path.extname(file)]||'application/octet-stream';
 const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/);
 if(range){const start=Number(range[1]),end=range[2]?Math.min(size-1,Number(range[2])):size-1;if(start>end){res.writeHead(416).end();return}res.writeHead(206,{'Content-Type':type,'Content-Range':'bytes '+start+'-'+end+'/'+size,'Accept-Ranges':'bytes','Content-Length':end-start+1});fs.createReadStream(file,{start,end}).pipe(res);return}
 res.writeHead(200,{'Content-Type':type,'Content-Length':size,'Accept-Ranges':'bytes'});fs.createReadStream(file).pipe(res);
});
const results=[]; const failures=[];const record=(name,ok,details)=>{results.push({name,ok,details});if(!ok)failures.push(name)};
(async()=>{
 await new Promise(resolve=>server.listen(8098,'127.0.0.1',resolve));
 const base='http://127.0.0.1:8098/';
 const browser=await chromium.launch({headless:true});
 try{
 const core=['index.html','services.html','websites.html','industries.html','platforms.html','about.html','contact.html','blog.html','additional-services.html','work.html','showroom/index.html','testimonials.html','privacy.html'];
 for(const width of [1440,768,390,320]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
  await context.route('**/*',async route=>{const url=route.request().url();if(url.startsWith(base))await route.continue();else await route.abort()});
  const page=await context.newPage();
  for(const theme of ['light','dark']){
   await page.addInitScript(t=>localStorage.setItem('oyeola-theme',t),theme);
   for(const file of [...core,...inv.entries.map(e=>e.page)]){
    try{
     const response=await page.goto(base+file,{waitUntil:'domcontentloaded',timeout:15000});
     await page.evaluate(t=>{document.documentElement.dataset.theme=t;},theme);
     const detail=await page.evaluate(async()=>{
       const imgs=[...document.querySelectorAll('main img[src]')].filter(i=>new URL(i.src).origin===location.origin);
       for(const i of imgs)i.loading='eager';
       await Promise.race([Promise.all(imgs.map(i=>i.decode().catch(()=>{}))),new Promise(r=>setTimeout(r,3500))]);
       return {overflow:document.documentElement.scrollWidth>innerWidth+3,width:document.documentElement.scrollWidth,broken:imgs.filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.getAttribute('src')),pendingImages:imgs.filter(i=>!i.complete).length,h1:document.querySelectorAll('main h1').length,theme:document.documentElement.dataset.theme};
     });
     record(file+' '+width+' '+theme,response?.ok()&&!detail.overflow&&!detail.broken.length&&!detail.pendingImages&&detail.h1===1&&detail.theme===theme,detail);
    }catch(e){record(file+' '+width+' '+theme,false,String(e))}
   }
  }
  await context.close();
 }
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
 await context.route('**/*',async route=>{const u=route.request().url();if(u.startsWith(base))await route.continue();else await route.abort()});
 const page=await context.newPage();
 await page.goto(base+'work.html');
 for(const [type,expected] of [['project',17],['reference',40],['all',57]]){
  await page.locator('[data-unified-filter="'+type+'"]').click();
  record('Gallery filter '+type,await page.locator('.pp-grid-card:not([hidden])').count()===expected,{expected});
 }
 await page.locator('#portfolio-search').fill('zz-no-match-zz');
 record('Empty search state',await page.locator('#portfolio-empty').isVisible(),{});
 await page.locator('#portfolio-reset').click();
 record('Reset gallery',await page.locator('.pp-grid-card:not([hidden])').count()===57,{});
 await page.locator('.studio-menu-btn').click();
 await page.locator('.studio-menu-close').waitFor({state:'visible'});
 await page.keyboard.press('Escape');
 record('Menu Escape and restored focus',await page.locator('.studio-menu-btn').getAttribute('aria-expanded')==='false',{});
 const before=await page.locator('html').getAttribute('data-theme');await page.locator('.theme-toggle').click();
 record('Theme toggle',await page.locator('html').getAttribute('data-theme')!==before,{});
 await page.goto(base+'contact.html?source=additional-service&service=klaviyo&request=portfolio');
 record('Contact context',await page.locator('[data-enquiry-context]').isVisible()&&await page.locator('#contact-service').inputValue()==='Additional partner-led service',{});
 record('Required fields',await page.locator('form[data-lead-form]').evaluate(f=>!f.checkValidity()),{});
 let mockPayload=null;
 await page.route('**/api/lead',async route=>{mockPayload=route.request().postDataJSON();await route.fulfill({json:{ok:true,capture:'test'}})});
 await page.locator('#contact-name').fill('QA Test');await page.locator('#contact-email').fill('qa@example.invalid');await page.locator('#contact-problem').fill('Mock-only regression test.');
 await page.locator('form[data-lead-form] button[type=submit]').click();
 await page.locator('[data-form-status].success').waitFor();
 record('Mock enquiry context and success',mockPayload?.service==='klaviyo'&&mockPayload?.request==='portfolio',{});
 for(const e of inv.entries.filter(x=>x.walkthrough)){
  try{await page.goto(base+e.page,{waitUntil:'domcontentloaded'});
   const v=page.locator('video').filter({has:page.locator('source[src$="walkthrough.mp4"]')}).first();
   const detail=await v.evaluate(async el=>{el.muted=true;el.preload='auto';el.load();try{await Promise.race([el.play(),new Promise((_,r)=>setTimeout(()=>r(Error('play timeout')),8000))]);await new Promise(r=>setTimeout(r,350));const d={duration:el.duration,time:el.currentTime,controls:el.controls,error:el.error?.message};el.pause();return d}catch(e){return {error:String(e)}}});
   record('Video '+e.slug,detail.controls&&detail.duration>0&&detail.time>0&&!detail.error,detail);
  }catch(e){record('Video '+e.slug,false,String(e))}
 }
 await context.close();
 }finally{await browser.close()}
})().catch(e=>record('Suite execution',false,String(e))).finally(()=>{fs.writeFileSync('milestone-05-qa.json',JSON.stringify({results,failures},null,2));console.log(JSON.stringify({checks:results.length,failures:failures.length,examples:failures.slice(0,20)}));server.close();process.exitCode=failures.length?1:0});
