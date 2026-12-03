const fs=require('fs'),path=require('path'),os=require('os'),sharp=require('sharp'),{chromium}=require('playwright'),{execFileSync}=require('child_process');
const audit=require('../data/portfolio-audit-2026-11.json');
const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slug=s=>s.toLowerCase().replace(/['’]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const bad=/access denied|just a moment|verify you are human|captcha|domain not connected|website expired|website not found|page not found|connectyourdomain|account suspended|coming soon|under construction|buy this domain|domain for sale|404 not found/i;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const existing=fs.readFileSync('work.html','utf8');
const all=[...audit.pendingBrowserReview,...audit.excludedAtHttpAudit];
const skip=[],targets=[];
for(const p of all){
 const key=slug(p.name);
 if(existing.includes('case-studies/'+key+'.html')||existing.includes('industry-portfolios/'+key+'.html')||key==='warranty-wizards-figma'){skip.push({name:p.name,url:p.url,reason:'Already represented in portfolio'});continue}
 if(/figma\.com/.test(p.url)){skip.push({name:p.name,url:p.url,reason:'Design file requires separate authorized Figma capture'});continue}
 if(targets.some(x=>x.url===p.url))continue;
 targets.push({...p,slug:key});
}
const report=[],cards=[],pages=[];
async function load(page,url){
 const res=await page.goto(url,{waitUntil:'domcontentloaded',timeout:22000});
 await wait(1400);
 await page.evaluate(()=>Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,1500))]));
 try{const b=page.getByRole('button',{name:/^(accept all|accept cookies|allow all|agree|accept|got it|dismiss)$/i}).first();if(await b.isVisible({timeout:350}))await b.click({timeout:700})}catch{}
 const m=await page.evaluate(()=>({title:document.title,body:(document.body?.innerText||'').trim().slice(0,2400),width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight,links:[...document.querySelectorAll('a[href]')].filter(a=>a.offsetParent!==null&&a.innerText.trim()).map(a=>({url:a.href,text:a.innerText.trim().slice(0,80)})).slice(0,150)}));
 if(!res?.ok()||m.body.length<100||bad.test(m.title)||bad.test(m.body.slice(0,380)))throw Error('Inaccessible or incomplete page: '+res?.status()+' '+m.title);
 return {...m,url:page.url()};
}
async function grab(page,file){
 const img=await page.screenshot({animations:'disabled',type:'png',timeout:18000});const s=sharp(img),stats=await s.stats();
 if(stats.channels.slice(0,3).every(c=>c.stdev<8))throw Error('Blank or nearly uniform capture');
 await s.webp({quality:88}).toFile(file);const meta=await sharp(file).metadata();
 if(fs.statSync(file).size<8000)throw Error('Insufficient screenshot detail');
 return {width:meta.width,height:meta.height,bytes:fs.statSync(file).size};
}
function nextPage(m){
 const origin=new URL(m.url).origin,base=new URL(m.url);
 return m.links.find(x=>{try{const u=new URL(x.url);return u.origin===origin&&u.pathname!==base.pathname&&!/\.(pdf|zip|jpg|png|webp|mp4)$/i.test(u.pathname)&&!/login|sign.?in|cart|checkout|privacy|terms|cookie|account|register|mailto/i.test(u.pathname)&&/services|about|collections|shop|products|properties|portfolio|menu|rooms|accommodations|our work|explore|treatments|contact|gallery|projects/i.test(x.text)}catch{return false}});
}
async function scroll(page,ms){await page.evaluate(async ms=>{const end=Math.min(Math.max(0,document.documentElement.scrollHeight-innerHeight),innerHeight*4);const start=performance.now();await new Promise(done=>{function frame(now){const t=Math.min(1,(now-start)/ms);window.scrollTo(0,end*t);t<1?requestAnimationFrame(frame):done()}requestAnimationFrame(frame)})},ms);}
async function record(browser,t,inside,output){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'oyeola-multipage-')),clips=[];
 try{
 const urls=[t.url,...(inside&&inside!==t.url?[inside]:[])];
 for(const [i,url] of urls.entries()){
  const ctx=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1,recordVideo:{dir,size:{width:1440,height:900}}});let video,trim;
  try{const p=await ctx.newPage(),start=Date.now();await load(p,url);trim=(Date.now()-start)/1000;video=p.video();await wait(900);await scroll(p,6500);await wait(600)}finally{await ctx.close()}
  if(!video)throw Error('No video');
  const clip=path.join(dir,'clip'+i+'.mp4');
  execFileSync('ffmpeg',['-y','-loglevel','error','-ss',String(Math.max(0,trim-.1)),'-i',await video.path(),'-t','8','-an','-c:v','libx264','-preset','fast','-crf','20','-pix_fmt','yuv420p','-movflags','+faststart',clip],{timeout:90000});
  const duration=Number(execFileSync('ffprobe',['-v','error','-show_entries','format=duration','-of','default=noprint_wrappers=1:nokey=1',clip],{encoding:'utf8'}).trim());if(duration<5.5||fs.statSync(clip).size<50000)throw Error('Invalid recording segment');clips.push(clip);
 }
 fs.writeFileSync(path.join(dir,'concat.txt'),clips.map(x=>"file '"+x+"'").join('\n'));
 execFileSync('ffmpeg',['-y','-loglevel','error','-f','concat','-safe','0','-i',path.join(dir,'concat.txt'),'-c','copy','-movflags','+faststart',output],{timeout:90000});
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height:format=duration,size','-of','json',output],{encoding:'utf8'}));if(probe.streams[0]?.width!==1440||probe.streams[0]?.height!==900||Number(probe.format.duration)<5.5)throw Error('Invalid final video');
 return {pages:urls,duration:Number(probe.format.duration),bytes:Number(probe.format.size)};
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
}
function detail(t,r){
 const f='assets/industry-captures/'+t.slug,links=[['home','Desktop homepage'],...(r.mobile?[['mobile','Mobile homepage']]:[]),...(r.detail?[['detail','Interior page']]:[])];
 const video=r.video?'<section class="pp-case-enhancement oy-walkthrough" id="project-walkthrough"><div class="container"><div class="pp-section-top"><div><p class="pp-eyebrow">WEBSITE WALKTHROUGH</p><h2>See the website in motion.</h2></div><p>Explore the available pages in a concise screen recording.</p></div><video controls playsinline preload="none" poster="../'+f+'/home.webp" width="1440" height="900" aria-label="'+esc(t.name)+' walkthrough"><source src="../'+f+'/walkthrough.mp4" type="video/mp4"></video></div></section>':'';
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(t.name)+' | Website Showcase | Oyeola Online</title><link rel="canonical" href="https://oyeolaonline.com/industry-portfolios/'+t.slug+'"><link rel="icon" href="../assets/logos/favicon.svg"><link rel="stylesheet" href="../assets/css/styles.css"><link rel="stylesheet" href="../assets/css/portfolio-premium.css"><script>try{document.documentElement.dataset.theme=localStorage.getItem("oyeola-theme")||(matchMedia("(prefers-color-scheme: light)").matches?"light":"dark")}catch(e){}</script></head><body><header class="site-header"></header><main class="pp-project"><section class="pp-hero"><div class="container"><a href="/work" class="pp-back">← All portfolio projects</a><p class="pp-eyebrow">WEBSITE SHOWCASE</p><h1>'+esc(t.name)+'<span class="pp-accent">.</span></h1><p class="pp-lead">Explore the website’s visual direction, layout and browsing experience across available screens.</p><a class="pp-inline-cta" href="#'+(r.video?'project-walkthrough':'project-preview')+'">'+(r.video?'Watch website walkthrough':'Explore website views')+' ↘</a></div></section>'+video+'<section class="oy-industry-device-section"><div class="container"><div class="oy-device-mockup '+(!r.mobile?'oy-desktop-only':'')+'" data-oy-device-mockup><div class="oy-device-desktop"><img src="../'+f+'/home.webp" alt="'+esc(t.name)+' desktop homepage"></div><div class="oy-device-base" aria-hidden="true"></div>'+(r.mobile?'<div class="oy-device-phone"><span class="oy-phone-notch"></span><img src="../'+f+'/mobile.webp" alt="'+esc(t.name)+' mobile homepage"></div>':'')+'</div></div></section><section class="pp-preview-section" id="project-preview"><div class="container"><div class="pp-section-top"><div><p class="pp-eyebrow">THE WEBSITE EXPERIENCE</p><h2>A closer look.</h2></div></div><div class="oy-selected-views">'+links.map(([key,label])=>'<figure class="oy-view-card '+(key==='mobile'?'oy-view-phone':'')+'"><a href="../'+f+'/'+key+'.webp" target="_blank" rel="noopener"><img src="../'+f+'/'+key+'.webp" alt="'+esc(t.name)+' '+label+'" loading="lazy" decoding="async"></a><figcaption><strong>'+label+'</strong><span>Website view</span></figcaption></figure>').join('')+'</div><div class="oy-visit-project"><a class="text-link" href="'+esc(r.source)+'" target="_blank" rel="noopener noreferrer">Visit website ↗</a></div></div></section><section class="pp-next-section"><div class="container"><a class="pp-back" href="/work">View all portfolio projects ↗</a></div></section></main><footer class="footer"></footer><script src="../assets/js/site.js"></script></body></html>';
}
async function capture(browser,t){
 const f='assets/industry-captures/'+t.slug;fs.mkdirSync(f,{recursive:true});let c,r;
 try{
 c=await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1});
 const p=await c.newPage(),m=await load(p,t.url);
 r={slug:t.slug,name:t.name,source:m.url,title:m.title,desktop:await grab(p,f+'/home.webp'),mobile:null,detail:null,video:null};
 const link=nextPage(m);
 if(link)try{const inside=await load(p,link.url);r.detail={...(await grab(p,f+'/detail.webp')),source:inside.url}}catch(e){r.detailError=String(e).slice(0,140)}
 await c.close();c=null;
 try{c=await browser.newContext({viewport:{width:430,height:932},deviceScaleFactor:1,isMobile:true,hasTouch:true});const page=await c.newPage();const mobile=await load(page,t.url);if(mobile.width>435)throw Error('Source has horizontal mobile overflow');r.mobile=await grab(page,f+'/mobile.webp')}catch(e){r.mobileError=String(e).slice(0,140)}finally{if(c)await c.close();c=null}
 // Desktop-only or low-detail screenshots receive a real video before publication.
 if(!r.mobile||r.desktop.bytes<45000){try{r.video=await record(browser,t,r.detail?.source,f+'/walkthrough.mp4')}catch(e){r.videoError=String(e).slice(0,180);if(!r.mobile)throw Error('Mobile unavailable and fallback recording failed')}}
 fs.writeFileSync('industry-portfolios/'+t.slug+'.html',detail(t,r));
 const href='industry-portfolios/'+t.slug+'.html';
 cards.push({slug:t.slug,html:'<article class="pp-grid-card" data-portfolio-kind="Website" data-portfolio-origin="reference" data-portfolio-meta="'+esc(t.category||'Website')+'"><a class="pp-grid-image oy-mockup-link" href="'+href+'"><div class="oy-device-mockup '+(!r.mobile?'oy-desktop-only':'')+'" data-oy-device-mockup><div class="oy-device-desktop"><img src="'+f+'/home.webp" alt="'+esc(t.name)+' desktop homepage" loading="lazy" decoding="async"></div><div class="oy-device-base"></div>'+(r.mobile?'<div class="oy-device-phone"><span class="oy-phone-notch"></span><img src="'+f+'/mobile.webp" alt="'+esc(t.name)+' mobile homepage" loading="lazy" decoding="async"></div>':'')+'</div><span class="pp-card-hover"><span>View project</span><span>↗</span></span></a><div class="pp-grid-meta"><span>'+esc(t.category||'Website')+'</span><span>Reference</span></div><h3><a href="'+href+'">'+esc(t.name)+'</a></h3>'+(r.video?'<a class="text-link" href="'+href+'#project-walkthrough">Watch website walkthrough ↗</a>':'')+'</article>'});
 report.push({...r,status:'verified'});console.log('VERIFIED',t.slug);
 }catch(e){fs.rmSync(f,{recursive:true,force:true});report.push({slug:t.slug,name:t.name,source:t.url,status:'not-published',reason:String(e).slice(0,240)});console.log('NOT PUBLISHED',t.slug,String(e).slice(0,180))}
 finally{if(c)await c.close().catch(()=>{})}
}
(async()=>{
 const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});let i=0;
 try{
 await Promise.all(Array.from({length:4},async()=>{for(;;){const index=i++;if(index>=targets.length)return;await capture(browser,targets[index])}}));
 // Replace earlier homepage-only recordings with short multi-page visits where genuine internal pages exist.
 const improved=[];
 for(const t of [{slug:'forma-health',name:'Forma Health',url:'https://formahealth.ca/'},{slug:'nkari-real-estate',name:'Nkari Real Estate',url:'https://nkari.com/'}]){
 let ctx;try{ctx=await browser.newContext({viewport:{width:1440,height:900}});const page=await ctx.newPage(),m=await load(page,t.url);let inside;const link=nextPage(m);if(link){try{inside=(await load(page,link.url)).url}catch{}}await ctx.close();ctx=null;const f='assets/industry-captures/'+t.slug;const temporary=f+'/walkthrough-new.mp4';const v=await record(browser,t,inside,temporary);fs.renameSync(temporary,f+'/walkthrough.mp4');improved.push({slug:t.slug,...v});}catch(e){improved.push({slug:t.slug,status:'existing-video-preserved',reason:String(e).slice(0,200)})}finally{if(ctx)await ctx.close().catch(()=>{})}
 }
 let w=fs.readFileSync('work.html','utf8');if(!w.includes('<!-- MORE VERIFIED WEBSITES -->'))throw Error('Portfolio insert marker missing');const sorted=cards.sort((a,b)=>targets.findIndex(t=>t.slug===a.slug)-targets.findIndex(t=>t.slug===b.slug));w=w.replace('<!-- MORE VERIFIED WEBSITES -->',sorted.map(x=>x.html).join('\n')+'\n<!-- MORE VERIFIED WEBSITES -->');fs.writeFileSync('work.html',w);
 let sm=fs.readFileSync('sitemap.xml','utf8');sm=sm.replace('</urlset>',sorted.map(x=>'  <url><loc>https://oyeolaonline.com/industry-portfolios/'+x.slug+'</loc></url>').join('\n')+'\n</urlset>');fs.writeFileSync('sitemap.xml',sm);
 fs.writeFileSync('data/remaining-website-capture-report.json',JSON.stringify({attempted:targets.length,verified:cards.length,skipped:skip,report,improved},null,2)+'\n');console.log('SUMMARY',targets.length,cards.length);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)});