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
 const core=['index.html','services.html','websites.html','industries.html','platforms.html','about.html','contact.html','blog.html','additional-services.html','work.html','showroom/index.html','testimonials.html','privacy.html','additional-portfolios/klaviyo.html','case-studies/aster-bloom-klaviyo-welcome-flow.html'];
 const deployConfig=JSON.parse(fs.readFileSync('vercel.json','utf8'));
 const klaviyoPaths=['/additional-portfolios/klaviyo','/additional-portfolios/klaviyo.html','/case-studies/aster-bloom-klaviyo-welcome-flow','/case-studies/aster-bloom-klaviyo-welcome-flow.html'];
 record('Klaviyo routes are not redirected to private Drive',!deployConfig.redirects.some(r=>klaviyoPaths.includes(r.source)),{});
 record('Klaviyo featured case study remains local',fs.readFileSync('additional-services.html','utf8').includes('href="/case-studies/aster-bloom-klaviyo-welcome-flow"'),{});
 const sitemap=fs.readFileSync('sitemap.xml','utf8');
 const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
 record('Sitemap uses www and unique URLs',urls.length===84&&new Set(urls).size===84&&urls.every(u=>new URL(u).origin==='https://www.oyeolaonline.com'),{count:urls.length});
 for(const url of urls){
  const pathname=new URL(url).pathname;
  const file=pathname==='/'?'index.html':fs.existsSync(pathname.slice(1)+'.html')?pathname.slice(1)+'.html':pathname.slice(1)+'/index.html';
  const html=fs.existsSync(file)?fs.readFileSync(file,'utf8'):'';
  const canonical=html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1];
  record('Canonical '+pathname,canonical===url,{file,canonical:canonical||null,expected:url});
 }
 record('Robots sitemap URLs use www',!fs.readFileSync('robots.txt','utf8').includes('https://oyeolaonline.com/')&&fs.readFileSync('robots.txt','utf8').includes('https://www.oyeolaonline.com/sitemap.xml'),{});
 for(const width of [1440,768,390,320]){
 for(const theme of ['light','dark']){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',colorScheme:theme});
  await context.route('**/*',async route=>{const url=route.request().url();if(url.startsWith(base))await route.continue();else await route.abort()});
  const page=await context.newPage();
   await page.addInitScript(t=>localStorage.setItem('oyeola-theme',t),theme);
   for(const file of [...core,...inv.entries.map(e=>e.page)]){
    try{
     const response=await page.goto(base+file,{waitUntil:'domcontentloaded',timeout:15000});
     if(file!=='showroom/index.html')await page.waitForFunction(t=>document.documentElement.dataset.theme===t,theme,{timeout:5000});
     const detail=await page.evaluate(async()=>{
       const imgs=[...document.querySelectorAll('main img[src]')].filter(i=>new URL(i.src).origin===location.origin);
       for(const i of imgs)i.loading='eager';
       await Promise.race([Promise.all(imgs.map(i=>i.decode().catch(()=>{}))),new Promise(r=>setTimeout(r,3500))]);
       return {overflow:document.documentElement.scrollWidth>innerWidth+3,width:document.documentElement.scrollWidth,broken:imgs.filter(i=>i.complete&&i.naturalWidth===0).map(i=>i.getAttribute('src')),pendingImages:imgs.filter(i=>!i.complete).length,h1:document.querySelectorAll('main h1').length,theme:document.documentElement.dataset.theme||null,overflowElements:document.documentElement.scrollWidth>innerWidth+3?[...document.querySelectorAll('body *')].filter(el=>{const r=el.getBoundingClientRect();return r.width&&r.right>innerWidth+3&&getComputedStyle(el).position!=='fixed'}).slice(0,12).map(el=>({tag:el.tagName,cls:typeof el.className==='string'?el.className:'',right:Math.round(el.getBoundingClientRect().right)})):[]};
     });
     record(file+' '+width+' '+theme,response?.ok()&&!detail.overflow&&!detail.broken.length&&!detail.pendingImages&&detail.h1===1&&(file==='showroom/index.html'||detail.theme===theme),detail);
    }catch(e){record(file+' '+width+' '+theme,false,String(e))}
   }
  await context.close();
 }
 }
 const context=await browser.newContext({viewport:{width:390,height:844},reducedMotion:'reduce'});
 await context.route('**/*',async route=>{const u=route.request().url();if(u.startsWith(base))await route.continue();else await route.abort()});
 const page=await context.newPage();
 page.setDefaultTimeout(8000);
 const check=async(name,fn)=>{try{const result=await fn();record(name,!!result,{})}catch(e){record(name,false,String(e).slice(0,1200))}};
 await page.goto(base+'work.html');
 for(const [type,expected] of [['project',17],['reference',40],['all',57]]){
  await check('Gallery filter '+type,async()=>{await page.locator('[data-unified-filter="'+type+'"]').click();return await page.locator('.pp-grid-card:not([hidden])').count()===expected});
 }
 await check('Empty search state',async()=>{await page.locator('#portfolio-search').fill('zz-no-match-zz');return await page.locator('#portfolio-empty').isVisible()});
 await check('Reset gallery',async()=>{await page.locator('#portfolio-reset').click();return await page.locator('.pp-grid-card:not([hidden])').count()===57});
 await check('Menu Escape and restored focus',async()=>{await page.locator('.studio-menu-btn').click();await page.locator('.studio-menu-close').waitFor({state:'visible'});await page.keyboard.press('Escape');await page.locator('#studio-menu').waitFor({state:'hidden'});return await page.locator('.studio-menu-btn').getAttribute('aria-expanded')==='false'&&await page.locator('.studio-menu-btn').evaluate(el=>document.activeElement===el)});
 await check('Rapid menu close never reopens or steals focus',async()=>{await page.evaluate(()=>{const menu=document.querySelector('.studio-menu-btn');menu.focus();menu.click();document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}));});await page.waitForTimeout(80);return await page.locator('#studio-menu').evaluate(el=>el.hidden&&!el.classList.contains('is-open')&&el.inert)&&await page.locator('.studio-menu-btn').evaluate(el=>el===document.activeElement&&el.getAttribute('aria-expanded')==='false')});
 await check('Theme toggle',async()=>{const before=await page.locator('html').getAttribute('data-theme');await page.locator('.theme-toggle').click();return await page.locator('html').getAttribute('data-theme')!==before});
 await page.goto(base+'contact.html?source=additional-service&service=klaviyo&request=portfolio');
 await check('Contact context',async()=>{await page.locator('[data-enquiry-context]').waitFor({state:'visible'});return await page.locator('#contact-service').inputValue()==='Klaviyo Email Marketing'});
 await check('All seven additional services are selectable',async()=>{const values=await page.locator('#contact-service optgroup[label="Additional services"] option').evaluateAll(els=>els.map(e=>e.value));return JSON.stringify(values)===JSON.stringify(['Klaviyo Email Marketing','Social Media Management','Social Media Post Design','Virtual Assistance','Content & Video','Digital Planner Design','Standalone Automation'])});
 await check('Contact has exactly four required fields',async()=>await page.locator('form[data-lead-form] [required]').count()===4);
 await check('Required fields',async()=>await page.locator('form[data-lead-form]').evaluate(f=>!f.checkValidity()));
 let mockPayload=null;
 await page.route('**/api/lead',async route=>{mockPayload=route.request().postDataJSON();await route.fulfill({json:{ok:true,capture:'test'}})});
 await check('Mock enquiry context and success',async()=>{await page.locator('#contact-name').fill('QA Test');await page.locator('#contact-email').fill('qa@example.invalid');await page.locator('#contact-problem').fill('Mock-only regression test.');await page.locator('form[data-lead-form] button[type=submit]').click();await page.locator('[data-form-status].success').waitFor();return mockPayload?.service==='klaviyo'&&mockPayload?.request==='portfolio'&&mockPayload?.service_type==='Klaviyo Email Marketing'});
 await page.goto(base+'additional-services.html');
 await check('Seven visual service cards with one preview each',async()=>await page.locator('.as-project-card').count()===7&&await page.locator('.as-project-media img').count()===7);
 for(const card of await page.locator('.as-project-card').all()){
  const service=await card.getAttribute('data-service');
  await check('Additional service preview '+service,async()=>{
    const trigger=card.locator('.as-project-media');
    const title=await card.locator('h4').textContent();
    await trigger.click();
    const dialog=page.locator('#as-project-dialog');
    await dialog.waitFor({state:'visible'});
    const image=dialog.locator('#as-dialog-image');
    const loaded=await image.evaluate(async img=>{try{await img.decode();return img.naturalWidth>0}catch{return false}});
    const enquiry=await dialog.locator('#as-dialog-contact').getAttribute('href');
    const ok=loaded&&enquiry==='/contact?source=additional-service&service='+encodeURIComponent(service)&&(await dialog.locator('#as-dialog-title').textContent())===title&&await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+3);
    await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});
    return ok&&await trigger.evaluate(el=>document.activeElement===el);
  });
 }
 await check('Portfolio request links have matching service context',async()=>await page.locator('.as-project-card').evaluateAll(cards=>cards.every(c=>{const a=c.querySelector('[data-more-portfolios]');const u=new URL(a.href,location.href);return u.origin===location.origin?u.searchParams.get('service')===c.dataset.service&&u.searchParams.get('request')==='portfolio':u.hostname==='drive.google.com'})));
 // Real local cover assets and CMS-image fallback at desktop and mobile widths.
 const blogSlugs=['how-to-launch-your-first-website-online','new-website-not-showing-on-google','website-launch-checklist-hidden-failures'];
 const blogCovers=['how-to-launch-your-first-website-online.svg','new-website-not-on-google.svg','website-launch-checklist.svg'];
 const mockPosts=blogSlugs.map((slug,i)=>({slug,title:'QA blog '+i,created_at:new Date(2026,9,19-i).toISOString(),data:{cover_url:i===0?'/assets/blog/'+blogCovers[i]:i===1?'/assets/blog/not-found-qa.svg':'',excerpt:'QA excerpt',blocks:[]}}));
 await page.route('**/api/content?type=blog',r=>r.fulfill({json:{items:mockPosts}}));
 for(const width of [1440,768,390,320]){
  await page.setViewportSize({width,height:844});
  for(const file of ['blog.html','index.html']){
   await page.goto(base+file,{waitUntil:'domcontentloaded'});
   await check('Blog covers '+file+' '+width,async()=>{
    const cards=page.locator(file==='blog.html'?'[data-blog-list] .blog-card':'[data-blog-track] .blog-card');
    await page.waitForFunction(()=>[...document.querySelectorAll('.blog-card h3')].some(e=>e.textContent.includes('QA blog 0')));
    const actual=await cards.evaluateAll(async els=>Promise.all(els.map(async el=>{const img=el.querySelector('img');if(!img)return null;img.loading='eager';for(let i=0;i<20&&!img.naturalWidth;i++)await new Promise(r=>setTimeout(r,100));return {src:new URL(img.src).pathname.split('/').pop(),loaded:img.naturalWidth>0,fit:getComputedStyle(img).objectFit,transform:getComputedStyle(img).transform}})));
    return actual.length===3&&actual.every((x,i)=>x?.loaded&&x.src===blogCovers[i]&&x.fit==='contain'&&x.transform==='none');
   });
  }
  await page.setViewportSize({width,height:844});
  await page.goto(base+'blog.html');
  await check('Article cover preserves intrinsic ratio '+width,async()=>{
   return page.evaluate(async src=>{const section=document.createElement('figure');section.className='blog-cover';const img=document.createElement('img');img.src=src;section.append(img);document.querySelector('main').append(section);await img.decode();const r=img.getBoundingClientRect();return Math.abs(r.width/r.height-img.naturalWidth/img.naturalHeight)<.02&&getComputedStyle(img).objectFit==='contain'},'/assets/blog/'+blogCovers[0]);
  });
 }
 await page.setViewportSize({width:390,height:844});
 await page.unroute('**/api/content?type=blog');
 // Private admin UI: fake session and mocked data, no real admin credentials or production writes.
 const mockLeads=[
  {id:'qa-lead-1',content_type:'lead',slug:'qa-lead-1',title:'QA accepted lead',published:false,featured_home:false,updated_at:'2026-12-03T00:00:00Z',data:{name:'QA',email:'qa@example.invalid',owner_notification:'provider-accepted'}},
  {id:'qa-lead-2',content_type:'lead',slug:'qa-lead-2',title:'QA unconfirmed lead',published:false,featured_home:false,updated_at:'2026-12-03T00:00:00Z',data:{name:'QA',email:'qa@example.invalid',owner_notification:'unconfirmed'}}
 ];
 let adminLoads=0;
 await page.addInitScript(()=>localStorage.setItem('oyeola_admin_session',JSON.stringify({access_token:'mock-only'})));
 await page.route('**/api/config',r=>r.fulfill({json:{}}));
 await page.route('**/api/admin-auth?*',r=>r.fulfill({json:{setupRequired:false,email:'qa@example.invalid'}}));
 await page.route('**/api/admin-content',r=>{adminLoads++;return r.fulfill({json:{items:mockLeads}})});
 await page.goto(base+'admin/lead-inbox.html');
 await check('Private dashboard counts saved and unconfirmed leads',async()=>{await page.waitForFunction(()=>document.querySelector('#count-lead')?.textContent==='2');return await page.locator('#count-lead-alert').textContent()==='1'});
 await check('Private lead list shows truthful provider statuses',async()=>{await page.locator('[data-section="lead"]').click();const t=await page.locator('#content-list').textContent();return t.includes('Private enquiry')&&t.includes('Email provider accepted')&&t.includes('Email unconfirmed')&&!t.includes('Email delivered')});
 await check('Private lead refresh fetches current records',async()=>{const before=adminLoads;await page.locator('#refresh-leads-btn').click();await page.waitForFunction(()=>document.querySelector('#lead-alert-note')?.textContent.includes('Lead list refreshed'));return adminLoads===before+1});
 await check('Lead editor prevents public and featured status',async()=>{await page.locator('[data-edit="qa-lead-2"]').click();const ok=await page.locator('#edit-published').isDisabled()&&await page.locator('#edit-featured').isDisabled();await page.locator('#editor-close').click();return ok});
 for(const e of inv.entries.filter(x=>x.walkthrough)){
  try{await page.goto(base+e.page,{waitUntil:'domcontentloaded'});
   const v=page.locator('video[src$="walkthrough.mp4"],video:has(source[src$="walkthrough.mp4"])').first();
   const detail=await v.evaluate(async el=>{el.muted=true;el.preload='auto';el.load();try{await Promise.race([el.play(),new Promise((_,r)=>setTimeout(()=>r(Error('play timeout')),8000))]);await new Promise(r=>setTimeout(r,350));const d={duration:el.duration,time:el.currentTime,controls:el.controls,error:el.error?.message};el.pause();return d}catch(e){return {error:String(e)}}});
   record('Video '+e.slug,detail.controls&&detail.duration>0&&detail.time>0&&!detail.error,detail);
  }catch(e){record('Video '+e.slug,false,String(e))}
 }
 await context.close();
 }finally{await browser.close()}
})().catch(e=>record('Suite execution',false,String(e))).finally(()=>{fs.writeFileSync('milestone-05-qa.json',JSON.stringify({results,failures},null,2));console.log(JSON.stringify({checks:results.length,failures:failures.length,examples:failures.slice(0,20),diagnostics:results.filter(r=>!r.ok).slice(0,30)}));server.close();process.exitCode=failures.length?1:0});
