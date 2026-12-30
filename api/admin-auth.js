import { getSql, sha256, hashPassword, verifyPassword, newToken, bearer } from './_neon.js';

// Only a pre-provisioned, still inactive account can request this first sign-in.
// Never return the address or token, accept a destination URL, or mail a password.
async function invite(sql,email){
  if(!process.env.RESEND_API_KEY||!process.env.SAY_MARVEL_FROM_EMAIL)throw Error('Unavailable');
  const token=newToken();
  const digest='invite:'+sha256(token);
  const rows=await sql`update cms_admin_config set setup_hash=${digest}, updated_at=now()
    where id=1 and setup_used and password_hash is null and auth_user_id=${email}
    and (setup_hash='awaiting-invite' or (setup_hash like 'invite:%' and updated_at<now()-interval '24 hours'))
    returning auth_user_id`;
  if(!rows.length)return;
  try{
    const siteUrl=String(process.env.SAY_MARVEL_SITE_URL||'https://say-marvel.com').replace(/\/$/,'');
    const link=siteUrl+'/admin#activate='+token;
    const response=await fetch('https://api.resend.com/emails',{
      method:'POST',signal:AbortSignal.timeout(10000),
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+process.env.RESEND_API_KEY},
      body:JSON.stringify({from:process.env.SAY_MARVEL_FROM_EMAIL,to:[rows[0].auth_user_id],
        subject:'Activate your SAY MARVEL admin login',
        text:'Open your private SAY MARVEL portal to save your generated password and sign in. This link works once and expires in 24 hours. Do not forward it.\n\n'+link+'\n\nIf you did not request access, ignore this email.'})
    });
    if(!response.ok)throw Error('Delivery unavailable');
  }catch{
    await sql`update cms_admin_config set setup_hash='awaiting-invite' where id=1 and password_hash is null and setup_hash=${digest}`;
    throw Error('Delivery unavailable');
  }
}

export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store');
  try{return await handle(req,res,getSql())}
  catch{return res.status(503).json({error:'Portal temporarily unavailable. Please try again.'})}
}
async function handle(req,res,sql){
  const action=String(req.query.action||req.body?.action||'status');
  if(req.method==='GET' && action==='status'){
    return res.status(200).json({backend:'neon',setupRequired:false});
  }
  if(req.method==='POST' && action==='invite'){
    const email=String(req.body?.email||'').trim().toLowerCase();
    if(email && email.length<=254)await invite(sql,email);
    return res.status(202).json({ok:true});
  }
  if(req.method==='POST' && action==='activate'){
    const {token,password}=req.body||{};
    if(typeof token!=='string'||!/^[A-Za-z0-9_-]{43}$/.test(token)||typeof password!=='string'||password.length<16||password.length>256)
      return res.status(400).json({error:'Use the emailed link and a password of 16 to 256 characters.'});
    const digest='invite:'+sha256(token);
    const invalid=()=>res.status(401).json({error:'Link expired or already used. Sign in or request a new link.'});
    const pending=await sql`select id from cms_admin_config where id=1 and setup_used and password_hash is null and setup_hash=${digest} and updated_at>now()-interval '24 hours'`;
    if(!pending.length)return invalid();
    const passwordHash=hashPassword(password);
    const rows=await sql`update cms_admin_config set setup_hash='activated', password_hash=${passwordHash}, updated_at=now()
      where id=1 and setup_used and password_hash is null and setup_hash=${digest} and updated_at>now()-interval '24 hours' returning auth_user_id`;
    if(!rows.length)return invalid();
    return res.status(200).json({email:rows[0].auth_user_id});
  }
  if(req.method==='POST' && action==='login'){
    const {email,password}=req.body||{};
    if(typeof email!=='string'||typeof password!=='string'||password.length>256) return res.status(401).json({error:'Invalid email or password.'});
    const rows=await sql`select auth_user_id,password_hash,setup_used from cms_admin_config where id=1`;
    const c=rows[0]; if(!c?.setup_used||!c?.password_hash) return res.status(401).json({error:'Invalid email or password.'});
    if(email.trim().toLowerCase()!==String(c.auth_user_id||'').toLowerCase()||!verifyPassword(password,c.password_hash)) return res.status(401).json({error:'Invalid email or password.'});
    await sql`delete from cms_admin_sessions where expires_at<=now()`;
    const token=newToken(),tokenHash=sha256(token);
    const expires=new Date(Date.now()+1000*60*60*24*14);
    await sql`insert into cms_admin_sessions(token_hash,expires_at) values(${tokenHash},${expires.toISOString()})`;
    return res.status(200).json({access_token:token,expires_at:expires.toISOString(),email:c.auth_user_id,backend:'neon'});
  }

  if(req.method==='GET' && action==='verify'){
    const token=bearer(req); if(!token) return res.status(401).json({error:'Unauthorized'});
    const rows=await sql`select s.expires_at,c.auth_user_id from cms_admin_sessions s cross join cms_admin_config c where s.token_hash=${sha256(token)} and s.expires_at>now() and c.id=1 limit 1`;
    if(!rows[0]) return res.status(401).json({error:'Unauthorized'});
    return res.status(200).json({ok:true,email:rows[0].auth_user_id,expires_at:rows[0].expires_at});
  }

  if(req.method==='POST' && action==='logout'){
    const token=bearer(req); if(token) await sql`delete from cms_admin_sessions where token_hash=${sha256(token)}`;
    return res.status(200).json({ok:true});
  }
  return res.status(405).json({error:'Unsupported action'});
}

