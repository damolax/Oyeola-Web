import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import crypto from 'node:crypto';

test('one owner, one invitation, single use, normal login and sign out',async()=>{
 const auth=readFileSync(new URL('../api/admin-auth.js',import.meta.url),'utf8');
 const helpers=readFileSync(new URL('../api/_neon.js',import.meta.url),'utf8');
 const email='admin@example.org';
 let state='awaiting-invite',stored=null,mail=[],session=null,expired=false;
 const sql=async (parts,...v)=>{
   const q=parts.join('?').toLowerCase();
   if(q.includes('set setup_hash=?,')){
     if(v[1]!==email||state!=='awaiting-invite'||stored)return [];
     state=v[0];return [{auth_user_id:email}];
   }
   if(q.includes("set setup_hash='awaiting-invite'")){state='awaiting-invite';return []}
   if(q.includes('select id from cms_admin_config'))return !expired&&v[0]===state&&!stored?[{id:1}]:[];
   if(q.includes("set setup_hash='activated'")){
     if(expired||v[1]!==state||stored)return [];
     stored=v[0];state='activated';return [{auth_user_id:email}];
   }
   if(q.includes('select auth_user_id,password_hash'))return [{auth_user_id:email,password_hash:stored,setup_used:true}];
   if(q.includes('insert into cms_admin_sessions')){session=v[0];return []}
   if(q.includes('where token_hash=')&&session===v[0])session=null;
   if(q.includes('cross join'))return session===v[0]?[{auth_user_id:email}]:[];
   if(q.includes('delete from cms_admin_sessions'))return [];
   throw Error('Unexpected statement');
 };
 let online=false;
 const mockFetch=async (_,opts)=>{if(online)mail.push(JSON.parse(opts.body));return {ok:online}};
 const code=helpers.slice(helpers.indexOf('export function sha256'),helpers.indexOf('export async function authorizeAdmin')).replaceAll('export function','function')+
   auth.slice(auth.indexOf('async function invite')).replace('export default async function handler','async function handler')+'\nreturn handler';
 const handler=Function('crypto','getSql','fetch','process',code)(crypto,()=>sql,mockFetch,{env:{RESEND_API_KEY:'test',OYEOLA_FROM_EMAIL:'notify@example.org'}});
 async function request(action,body={},token=''){
   const res={setHeader(k,v){assert.match(v,/no-store/)},status(n){this.code=n;return this},json(data){return {code:this.code,data}}};
   return handler({method:['verify','status'].includes(action)?'GET':'POST',query:{action},body,headers:{authorization:'Bearer '+token}},res);
 }
 assert.equal((await request('status')).data.adminEmail,undefined);
 assert.equal((await request('setup')).code,405);
 await request('invite',{email:'not-owner@example.org'});assert.equal(mail.length,0);
 assert.equal((await request('invite',{email})).code,503);assert.equal(state,'awaiting-invite');
 online=true;await request('invite',{email});await request('invite',{email});
 assert.equal(mail.length,1);assert.deepEqual(mail[0].to,[email]);
 const token=mail[0].text.match(/#activate=([\w-]+)/)[1],password=crypto.randomBytes(24).toString('base64url');
 assert(!state.includes(token));
 assert.equal((await request('activate',{token,password:'short'})).code,400);
 assert.equal((await request('activate',{token:'z'.repeat(43),password})).code,401);
 expired=true;assert.equal((await request('activate',{token,password})).code,401);expired=false;
 const results=await Promise.all([1,2].map(()=>request('activate',{token,password})));
 assert.deepEqual(results.map(x=>x.code).sort(),[200,401]);
 assert(!stored.includes(password));
 assert.equal((await request('login',{email,password:'wrong'})).code,401);
 const login=await request('login',{email,password});assert.equal(login.code,200);
 assert.equal((await request('verify',{},login.data.access_token)).code,200);
 await request('logout',{},login.data.access_token);
 assert.equal((await request('verify',{},login.data.access_token)).code,401);
 await request('invite',{email});assert.equal(mail.length,1);
});
