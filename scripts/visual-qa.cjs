// Read-only visual QA with unmocked external assets and public production CMS data.
const {chromium}=require('playwright');
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
const output='visual-qa';
fs.mkdirSync(output,{recursive:true});
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'application/javascript','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.mp4':'video/mp4','.woff2':'font/woff2'};
const cms=new Map();
const server=http.createServer(async(req,res)=>{
 try{
  const u=new URL(req.url,'http://localhost');
  if(!['GET','HEAD'].includes(req.method)){res.writeHead(405).end();return}
  if(u.pathname.startsWith('/api/')){
   if(u.pathname!='/api/content'){res.writeHead(200,{'Content-Type':'application/json'}).end('{}');return}
   const key=u.search;
   if(!cms.has(key))cms.set(key,(async()=>{try{const r=await fetch('https://oyeolaonline.com/api/content'+key,{signal:AbortSignal.timeout(12000)});const j=await r.json();if(!r.ok||!Array.isArray(j.items))throw Error('CMS response invalid');return {items:j.items,backend:'live-public-cms',status:r.status}}catch{return {items:[],backend:'unavailable',status:503}}})());
   const data=await cms.get(key);res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(data));return;
  }
  let file=path.resolve('.'+decodeURIComponent(u.pathname));
  if(file!==process.cwd()&&!file.startsWith(process.cwd()+path.sep)){res.writeHead(403).end();return}
  if(fs.existsSync(file)&&fs.statSync(file).isDirectory())file=path.join(file,'index.html');
  if(!fs.existsSync(file)&&!path.extname(file))file+='.html';
  if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream'});fs.createReadStream(file).pipe(res);
 }catch{res.writeHead(500).end()}
});
const pages=[
 ['home','index.html','[data-home-work-carousel]'],
 ['work','work.html','.pp-grid-card'],
 ['websites','websites.html','.service-related-work'],
 ['additional','additional-services.html','.as-directory-section'],
 ['klaviyo','case-studies/aster-bloom-klaviyo-welcome-flow.html','main'],
 ['reference','industry-portfolios/tillman-tough.html','main'],
 ['contact','contact.html','[data-lead-form]'],
 ['showroom','showroom/index.html','.collection']
];
(async()=>{
 await new Promise(r=>server.listen(8099,'127.0.0.1',r));
 const base='http://127.0.0.1:8099/';
 const browser=await chromium.launch({headless:true});
 const results=[];
 try{
  for(const [width,height,theme] of [[1440,1000,'light'],[390,844,'dark'],[1440,1000,'dark'],[390,844,'light']]){
   const context=await browser.newContext({viewport:{width,height},colorScheme:theme,reducedMotion:'reduce'});
   await context.route('**/*',r=>{if(!['GET','HEAD'].includes(r.request().method()))return r.abort();return r.continue()});
   await context.addInitScript(t=>localStorage.setItem('oyeola-theme',t),theme);
   const page=await context.newPage();
   for(const [name,file,selector] of pages){
    const errors=[],failed=[];
    const onError=e=>errors.push(String(e.message||e).slice(0,180));
    const onFail=req=>{if(['image','font','stylesheet','script'].includes(req.resourceType()))failed.push({type:req.resourceType(),host:(new URL(req.url())).host,reason:req.failure()?.errorText})};
    page.on('pageerror',onError);page.on('requestfailed',onFail);
    try{
     const resp=await page.goto(base+file,{waitUntil:'domcontentloaded',timeout:20000});
     await page.evaluate(async()=>{await Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,3500))]);for(const i of document.querySelectorAll('main img[src]'))i.loading='eager';await Promise.race([Promise.all([...document.querySelectorAll('main img[src]')].map(i=>i.decode().catch(()=>{}))),new Promise(r=>setTimeout(r,4000))])});
     await page.waitForTimeout(450);
     const detail=await page.evaluate(()=>({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,theme:document.documentElement.dataset.theme||null,fonts:[...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family),broken:[...document.querySelectorAll('main img[src]')].filter(i=>i.complete&&!i.naturalWidth).map(i=>({alt:i.alt,host:(new URL(i.src,location.href)).host})),h1:document.querySelector('h1')?.textContent?.trim()}));
     const prefix=output+'/'+name+'-'+width+'-'+theme;
     await page.screenshot({path:prefix+'.jpg',type:'jpeg',quality:80,animations:'disabled',timeout:12000});
     if((name==='home'||name==='work'||name==='showroom'||name==='additional')&&((width===1440&&theme==='light')||(width===390&&theme==='dark'))){
      const target=page.locator(selector).first();
      if(await target.count()){await target.evaluate(el=>el.scrollIntoView({block:'start'}));await page.waitForTimeout(250);await page.screenshot({path:prefix+'-section.jpg',type:'jpeg',quality:80,animations:'disabled',timeout:12000});}
     }
     results.push({name,width,theme,http:resp?.status(),...detail,errors,failed});
    }catch(e){results.push({name,width,theme,error:String(e).slice(0,300),errors,failed})}
    finally{page.off('pageerror',onError);page.off('requestfailed',onFail)}
   }
   await context.close();
  }
 }finally{await browser.close();server.close()}
 const cmsSummary=[];for(const [key,promise] of cms){const data=await promise;cmsSummary.push({query:key,status:data.status,items:data.items.length,backend:data.backend})}
 fs.writeFileSync(output+'/report.json',JSON.stringify({cms:cmsSummary,results},null,2));
 console.log(JSON.stringify({visualChecks:results.length,cms:cmsSummary,findings:results.filter(r=>r.error||r.http!==200||r.scrollWidth>r.width+3||r.broken?.length||r.errors?.length||r.failed?.length).map(r=>({name:r.name,width:r.width,theme:r.theme,error:r.error,overflow:r.scrollWidth>r.width+3,broken:r.broken,errors:r.errors,failed:r.failed})).slice(0,32)}));
})().catch(e=>{console.error(e.message);process.exitCode=1;server.close()});
