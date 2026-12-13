import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
// Load the production handler with in-memory dependencies only.
const source=readFileSync(new URL('../api/admin-content.js',import.meta.url),'utf8')
  .replace(/^import .* from '.\/_neon.js';/m,`const getSql=()=>globalThis.fixtureSql, authorizeAdmin=req=>req.session, mapItem=row=>row;`);
const handler=(await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'))).default;
const id='00000000-0000-4000-9000-000000000001';
async function patch(body,session=true){
  const res={setHeader(){},status(code){this.code=code;return this},json(data){this.data=data}};
  await handler({body,method:'PATCH',session},res);return res;
}
test('stage writes require a session and valid input',async()=>{
  globalThis.fixtureSql=()=>assert.fail('unexpected write');
  assert.equal((await patch({id,stage:'new'},false)).code,401);
  for(const body of [{id,stage:'published'},{id:'',stage:'won'},{id}]) assert.equal((await patch(body)).code,400);
});
test('merge only stage metadata into private leads',async()=>{
  globalThis.fixtureSql=async (sql,changes,key)=>{
    assert.equal(key,id);
    assert.match(sql.join('?'),/coalesce\(data.*\|\|/);
    assert.match(sql.join('?'),/item_type='lead'/);
    assert.match(sql.join('?'),/status='draft', featured_home=false/);
    const data=JSON.parse(changes);
    assert.deepEqual(Object.keys(data).sort(),['lead_stage','stage_updated_at']);
    return [{id,data}];
  };
  for(const stage of ['new','contacted','follow-up','won','closed','test']){
    const res=await patch({id,stage,problem:'ignore'});
    assert.equal(res.code,200);assert.equal(res.data.item.data.lead_stage,stage);
  }
  globalThis.fixtureSql=async()=>[];
  assert.equal((await patch({id,stage:'new'})).code,404);
});
