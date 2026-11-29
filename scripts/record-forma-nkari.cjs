const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{execFileSync}=require('node:child_process'),{chromium}=require('playwright');
const targets=[{slug:'forma-health',name:'Forma Health',url:'https://formahealth.ca/'},{slug:'nkari-real-estate',name:'Nkari Real Estate',url:'https://nkari.com/'}];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
execFileSync('ffmpeg',['-version'],{stdio:'ignore'});execFileSync('ffprobe',['-version'],{stdio:'ignore'});
const browser=await chromium.launch({headless:true,args:['--disable-dev-shm-usage']});
const report=[];
try{
for(const t of targets){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'oyeola-screen-'));let ctx;
 try{
 const width=1440,height=900;
 ctx=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,recordVideo:{dir,size:{width,height}},locale:'en-US'});
 const p=await ctx.newPage(),start=Date.now();
 const res=await p.goto(t.url,{waitUntil:'domcontentloaded',timeout:40000});
 await sleep(2500);
 try{const button=p.getByRole('button',{name:/^(accept all|accept cookies|agree|allow all|accept|got it|dismiss)$/i}).first();if(await button.isVisible({timeout:500}))await button.click({timeout:1000})}catch{}
 await p.evaluate(()=>Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,2000))]));
 const info=await p.evaluate(()=>({title:document.title,body:document.body.innerText.slice(0,1500),height:document.documentElement.scrollHeight}));
 if(!res?.ok()||info.body.length<100||/access denied|captcha|just a moment|verify you are human/i.test(info.title)||info.height<1000)throw Error('Original website not suitable: '+info.title);
 const trim=(Date.now()-start)/1000,video=p.video();
 await sleep(1800);
 await p.evaluate(async()=>{const end=Math.min(document.documentElement.scrollHeight-innerHeight,innerHeight*8);const duration=19000,start=performance.now();await new Promise(resolve=>{function frame(now){const f=Math.min(1,(now-start)/duration);window.scrollTo(0,Math.max(0,end)*f);if(f<1)requestAnimationFrame(frame);else resolve()}requestAnimationFrame(frame)})});
 await sleep(1600);await ctx.close();ctx=null;
 const src=await video.path(),folder='assets/industry-captures/'+t.slug,output=folder+'/walkthrough.mp4';
 execFileSync('ffmpeg',['-y','-loglevel','error','-ss',String(Math.max(0,trim-.15)),'-i',src,'-t','22','-an','-c:v','libx264','-preset','fast','-crf','21','-pix_fmt','yuv420p','-movflags','+faststart',output],{timeout:120000});
 const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-select_streams','v:0','-show_entries','stream=width,height,codec_name:format=duration,size','-of','json',output],{encoding:'utf8'}));
 if(Number(probe.format.duration)<18||probe.streams[0]?.width!==width||probe.streams[0]?.height!==height||Number(probe.format.size)<100000)throw Error('Invalid video '+JSON.stringify(probe));
 let file='industry-portfolios/'+t.slug+'.html',html=fs.readFileSync(file,'utf8');
 html=html.replace(/<!-- OYEOLA WALKTHROUGH START -->[\s\S]*?<!-- OYEOLA WALKTHROUGH END -->/g,'');
 const heroEnd=html.indexOf('</section>',html.indexOf('<main'))+'</section>'.length;
 if(heroEnd<'</section>'.length)throw Error('Missing hero');
 const section='<section class="pp-case-enhancement oy-walkthrough" id="project-walkthrough"><div class="container"><div class="pp-section-top"><div><p class="pp-eyebrow">WEBSITE WALKTHROUGH</p><h2>Experience the website in motion.</h2></div><p>Explore the live website through a full-width screen recording.</p></div><video controls playsinline preload="none" poster="../'+folder+'/home.webp" aria-label="'+t.name+' website walkthrough" width="1440" height="900" style="display:block;width:100%;height:auto;max-height:80vh;object-fit:contain;background:#101713;border-radius:16px"><source src="../'+output+'" type="video/mp4">Your browser does not support this video.</video></div></section>';
 html=html.slice(0,heroEnd)+'<!-- OYEOLA WALKTHROUGH START -->'+section+'<!-- OYEOLA WALKTHROUGH END -->'+html.slice(heroEnd);
 html=html.replace('href="#project-preview">Explore website views ↘','href="#project-walkthrough">Watch website walkthrough ↘');
 fs.writeFileSync(file,html);
 let index=fs.readFileSync('industry-portfolios.html','utf8');
 index=index.replace(/<article\b[^>]*>[\s\S]*?<\/article>/g,a=>{if(!a.includes('industry-portfolios/'+t.slug+'.html')||a.includes('#project-walkthrough'))return a;return a.replace('</h3>','</h3><a class="text-link" href="industry-portfolios/'+t.slug+'.html#project-walkthrough">Watch website walkthrough ↗</a>')});
 fs.writeFileSync('industry-portfolios.html',index);
 report.push({slug:t.slug,source:t.url,output,durationSeconds:Number(probe.format.duration),width,height,bytes:Number(probe.format.size)});
 console.log('RECORDED',JSON.stringify(report[report.length-1]));
 }finally{if(ctx)await ctx.close().catch(()=>{});fs.rmSync(dir,{recursive:true,force:true})}
}
}finally{await browser.close()}
if(report.length!==targets.length)throw Error('Both recordings required');
fs.writeFileSync('data/industry-walkthroughs-forma-nkari.json',JSON.stringify({recordedOn:new Date().toISOString(),report},null,2)+'\n');
})().catch(e=>{console.error(e);process.exit(1)});