// Run with node --test tests/lead-replies.test.mjs. No network or database required.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../api/lead.js',import.meta.url),'utf8')
  .replace(/^import .* from '\.\/_neon.js';/m,'const getSql=()=>async()=>[], logDatabaseError=()=>{};')
  .replace("'./_lead-notification.js'",JSON.stringify(new URL('../api/_lead-notification.js',import.meta.url).href));
const {default: handler}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const sender='notify@example.com', owner='private@example.com', visitor='person+project@example.org';
Object.assign(process.env,{RESEND_API_KEY:'test',OYEOLA_FROM_EMAIL:sender,OYEOLA_NOTIFY_EMAIL:owner});
async function submit(data={},fail=false){
  const sent=[];
  const original=globalThis.fetch;
  globalThis.fetch=async (url,options)=>{
    sent.push([url,JSON.parse(options.body)]);
    return {ok:!(fail && sent.length===1),json:async()=>({success:true})};
  };
  const res={status(code){this.code=code;return this},json(body){this.body=body}};
  try{
    await handler({method:'POST',headers:{'x-real-ip':String(++submit.id)},body:{
      type:'contact',email:visitor,name:'A & B\r\nStudio',budget:'Under $500',timeline:'Next week',
      business_url:'https://example.org',problem:'One\nTwo <script>',...data
    }},res);
    return {...res,sent};
  }finally{globalThis.fetch=original}
}
submit.id=0;
for(const type of ['contact','website-check','operations-check','planner-download','start-here']){
  test(type+' routes each reply to the correct address',async()=>{
    const {sent,code,body}=await submit({type});
    assert.equal(code,200);
    assert.equal(body.notification,'provider-accepted');
    assert.equal(sent.length,2);
    const [[url,a],[url2,b]]=sent;
    assert.equal(url,'https://api.resend.com/emails');
    assert.equal(url2,url);
    assert.deepEqual([a.from,a.to,a.reply_to],[sender,[owner],visitor]);
    assert.deepEqual([b.from,b.to,b.reply_to],[sender,[visitor],'hello@oyeolaonline.com']);
    assert.ok(!JSON.stringify(b).includes(owner));
    assert.doesNotMatch(a.subject,/[\r\n]/);
    for(const part of ['A &amp; B Studio','Under $500','Next week','https://example.org','One<br>Two &lt;script&gt;']) assert.ok(a.html.includes(part),part);
    assert.doesNotMatch(a.html,/undefined|<script>/);
    if(type==='planner-download') assert.match(b.html,/planner sample/);
  });
}
test('rejects ambiguous recipients before delivery',async()=>{
  for(const email of ['a@b.com,c@d.com','a@x.org\r\nBcc:b@x.org','a@x.com;other','<a@x.com>','a@@b.co','bad']){
    const {sent,code}=await submit({email});assert.equal(code,400);assert.equal(sent.length,0);
  }
});
test('preserves fallback when owner delivery fails',async()=>{
  const {sent,code}=await submit({},true);
  assert.equal(code,200);
  assert.equal(sent.length,3);
  assert.match(sent[1][0],/^https:\/\/formsubmit\.co/);
  assert.equal(sent[2][1].reply_to,'hello@oyeolaonline.com');
});
test('copies quote requests to the CRM after the normal emails',async()=>{
  process.env.CRM_WEBHOOK_URL='https://crm.example/webhook';
  try{
    for(const type of ['contact','start-here','smart-match-enquiry']){
      const {sent,code}=await submit({type,smart_match_summary:'Needs bookings'});
      assert.equal(code,200);
      assert.equal(sent.length,3);
      const [url,copy]=sent[2];
      assert.equal(url,'https://crm.example/webhook');
      assert.equal(copy.receipt_sent,true);
      assert.equal(copy.email,visitor);
      assert.equal(copy.budget,'Under $500');
      assert.equal(copy.smart_match_summary,'Needs bookings');
    }
    for(const type of ['website-check','operations-check','planner-download']){
      const {sent}=await submit({type});
      assert.equal(sent.length,2);
    }
  }finally{delete process.env.CRM_WEBHOOK_URL}
});
