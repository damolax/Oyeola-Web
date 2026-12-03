import test from 'node:test';
import assert from 'node:assert/strict';
import {readPublicContent} from '../api/content.js';
test('unfiltered public CMS query restricts allowed types',async()=>{let query='';await readPublicContent(async(parts,...args)=>{query=parts.join('?');return []});assert.match(query,/item_type in \(/i);assert.doesNotMatch(query,/'lead'/i)});
test('private lead type is rejected before querying',async()=>{let called=false;await assert.rejects(()=>readPublicContent(async()=>{called=true;return []},'lead'),/Invalid content type/);assert.equal(called,false)});
