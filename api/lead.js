import { getSql, logDatabaseError } from './_neon.js';
import crypto from 'node:crypto';
import { notifyOwner, persistOwnerNotification } from './_lead-notification.js';
const allowedTypes=new Set(['contact','website-check','operations-check','planner-download','start-here','smart-match-enquiry']);
// Only quote requests go to the CRM; checks and downloads are not enquiries for a quote.
const crmTypes=new Set(['contact','start-here','smart-match-enquiry']);
const fallbackEmail='hello@oyeolaonline.com';
const clean=(v,max=2000)=>String(v??'').trim().slice(0,max);
const recentAttempts=new Map();
function isRateLimited(req){
  const ip=String(req.headers['x-forwarded-for']||req.headers['x-real-ip']||'unknown').split(',')[0].trim().slice(0,70);
  const now=Date.now(), key=crypto.createHash('sha256').update(ip).digest('hex');
  if(recentAttempts.size>1500){for(const [k,v] of recentAttempts){if(now-v.first>600000) recentAttempts.delete(k);}}
  const prev=recentAttempts.get(key);
  if(!prev||now-prev.first>600000){recentAttempts.set(key,{first:now,count:1});return false;}
  prev.count++;
  return prev.count>8;
}
const safeHtml=s=>String(s??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
// Keep the verified sender fixed. Route replies without exposing the private owner inbox.
const singleLine = s => s.replace(/[\x00-\x1f\x7f]+/g,' ').trim();
function isMailbox(email){
  const [local,domain,...extra]=email.split('@');
  return !extra.length && email.length<=254 && local.length<=64 &&
    /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i.test(local) &&
    Boolean(domain && domain.includes('.') && domain.split('.').every(label=>
      /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)));
}
function ownerSummary(p,capture){
  const fields=[
    ['Type',p.type],['From',p.name ? p.name+' ('+p.email+')' : p.email],
    ['Service',p.service_type],['Website or reference',p.business_url],
    ['Timeline',p.timeline],['Budget',p.details.budget],['What they need',p.problem],
    ['Desired outcome',p.desired_result],['Score',p.score],['Result',p.result_label],
    ['Source',p.source_page]
  ];
  for(const [key,value] of Object.entries(p.details)){
    if(key!=='budget') fields.push([key.replaceAll('_',' '),value]);
  }
  const rows=fields.filter(([,v])=>v!=null && v!=='').map(([label,value])=>{
    const display=typeof value==='object'?JSON.stringify(value):String(value);
    return '<p><strong>'+safeHtml(label)+':</strong> '+safeHtml(display).replace(/\r?\n/g,'<br>')+'</p>';
  });
  return '<div style="font-family:Arial,sans-serif;line-height:1.6"><h2>New Oyeola enquiry</h2>'+
    rows.join('')+'<p>Saved through: '+safeHtml(capture)+'</p></div>';
}
async function sendResendMail(to,subject,html,replyTo){
  const response=await fetch('https://api.resend.com/emails',{method:'POST',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json',Authorization:'Bearer '+process.env.RESEND_API_KEY},body:JSON.stringify({from:process.env.OYEOLA_FROM_EMAIL,to:[to],subject,html,reply_to:replyTo})});
  if(!response.ok)throw new Error('Email provider returned '+response.status);
}


async function deliverByEmail(payload){
  const response=await fetch(`https://formsubmit.co/ajax/${fallbackEmail}`,{method:'POST',signal:AbortSignal.timeout(10000),headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify({
    _subject:`Oyeola ${payload.type} enquiry from ${payload.name||payload.email}`,_template:'table',_captcha:'false',
    name:payload.name,email:payload.email,service_type:payload.service_type,business_url:payload.business_url,problem:payload.problem,desired_result:payload.desired_result,timeline:payload.timeline,source_page:payload.source_page,score:payload.score??'',result_label:payload.result_label,details:JSON.stringify(payload.details||{}),submitted_at:payload.created_at
  })});
  const result=await response.json().catch(()=>null);
  if(!response.ok||!result||![true,'true'].includes(result.success)) throw new Error('FormSubmit fallback failed');
}
// Copy a quote request to the CRM (n8n). A failure here never affects the visitor's enquiry.
async function sendToCrm(payload,receiptSent){
  const url=process.env.CRM_WEBHOOK_URL||(process.env.VERCEL_ENV==='production'?'https://n8n.oyeolaonline.com/webhook/oyeola-enquiry':'');
  if(!url||!crmTypes.has(payload.type))return;
  const {details,score,result_label,created_at,...fields}=payload;
  try{
    const response=await fetch(url,{method:'POST',signal:AbortSignal.timeout(3000),headers:{'Content-Type':'application/json',...(process.env.CRM_WEBHOOK_SECRET?{'x-crm-secret':process.env.CRM_WEBHOOK_SECRET}:{})},body:JSON.stringify({...details,...fields,receipt_sent:receiptSent})});
    if(!response.ok)console.warn('CRM copy not accepted: '+response.status);
  }catch{console.warn('CRM copy unconfirmed')}
}
export default async function handler(req,res){
  if(req.method!=='POST') return res.status(405).json({error:'Method not allowed'});
  const body=req.body||{}; if(clean(body.company_fax,100)) return res.status(200).json({ok:true});
  if(JSON.stringify(body).length>18000)return res.status(413).json({error:'Please shorten your enquiry.'});
  if(isRateLimited(req))return res.status(429).json({error:'Too many requests. Please try again later.'});
  const type=clean(body.type,50),email=String(body.email??'').trim().toLowerCase();
  if(!allowedTypes.has(type)||!isMailbox(email)) return res.status(400).json({error:'Please provide a valid email and enquiry type.'});
  const payload={type,name:singleLine(clean(body.name,160)),email,service_type:clean(body.service_type,120),business_url:clean(body.business_url,1000),problem:clean(body.problem,4000),desired_result:clean(body.desired_result,4000),timeline:clean(body.timeline,200),source_page:clean(body.source_page,500),score:body.score!=null && body.score!=="" && Number.isFinite(Number(body.score))?Number(body.score):null,result_label:clean(body.result_label,120),details:{...(body.details&&typeof body.details==='object'&&!Array.isArray(body.details)?body.details:{}),...Object.fromEntries(['demo','result','source','service','project','request','utm_source','utm_medium','utm_campaign','budget','smart_match_summary'].filter(key=>typeof body[key]==='string'&&body[key].trim()).map(key=>[key,clean(body[key],500)]))},created_at:new Date().toISOString()};
  let capture='', savedSlug='', savedSql=null;
  try{
    const sql=getSql(),slug='lead-'+Date.now()+'-'+crypto.randomBytes(5).toString('hex');
    await sql`insert into cms_items(item_type,slug,title,status,featured_home,sort_order,data) values('lead',${slug},${'Lead: '+(payload.name||payload.email)},'draft',false,0,${JSON.stringify({...payload,owner_notification:'pending',excerpt:payload.problem||payload.desired_result||payload.email})}::jsonb)`;
    capture='neon'; savedSlug=slug; savedSql=sql;
  }catch(error){logDatabaseError('Neon lead insert failed',error)}
  if(!capture){
    try{await deliverByEmail(payload);capture='email'}catch(error){return res.status(502).json({error:'Your enquiry could not be delivered automatically. Please email Oyeola directly.'})}
  }
  // Save is independent of notification. Never report an email as sent unless the provider accepts it.
  const receipt=type==='planner-download'
    ? 'Your requested planner sample is unlocked on the page.'
    : crmTypes.has(type)
      ? 'Your enquiry has been received. You will get a written fixed quote with a breakdown within 12 hours.'
      : 'Your enquiry has been received.';
  const note=ownerSummary(payload,capture);
  const resendConfigured=Boolean(process.env.RESEND_API_KEY&&process.env.OYEOLA_FROM_EMAIL);
  const notification=await notifyOwner({
    capture,
    resendConfigured,
    resend:()=>sendResendMail(process.env.OYEOLA_NOTIFY_EMAIL||fallbackEmail,'New Oyeola '+type+' enquiry from '+(payload.name||payload.email),note,payload.email),
    fallback:()=>deliverByEmail(payload)
  });
  if(notification==='unconfirmed')console.warn('Lead saved but owner email notification unconfirmed');
  // Keep notification status in the private lead record; never confuse provider acceptance with inbox receipt.
  if(savedSql&&savedSlug){
    try{await persistOwnerNotification(savedSql,savedSlug,notification)}
    catch(error){logDatabaseError('Lead notification status update failed',error)}
  }
  let receiptSent=false;
  if(resendConfigured){
    try{await sendResendMail(email,'Oyeola received your enquiry','<div style="font-family:Arial,sans-serif;line-height:1.6"><h2>Thanks'+(payload.name?', '+safeHtml(payload.name):'')+'.</h2><p>'+safeHtml(receipt)+'</p><p>If you need to add anything, reply to this email.</p></div>',fallbackEmail);receiptSent=true}
    catch{console.warn('Lead receipt notification unconfirmed')}
  }
  await sendToCrm(payload,receiptSent);

  return res.status(200).json({ok:true,capture,notification});
}
