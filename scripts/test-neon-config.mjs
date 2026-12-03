import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDatabaseUrl } from '../api/_neon.js';
const valid='postgresql://testuser:fake-password@db.example.invalid/testdb?sslmode=require';
test('prefers valid DATABASE_URL',()=>assert.equal(resolveDatabaseUrl({DATABASE_URL:valid,POSTGRES_URL_NON_POOLING:'broken'}),valid));
test('skips malformed higher priority configuration',()=>assert.equal(resolveDatabaseUrl({DATABASE_URL:'not-a-url',POSTGRES_URL_NON_POOLING:'postgresql://',POSTGRES_PRISMA_URL:valid}),valid));
test('strips accidental matching shell quotes and whitespace',()=>assert.equal(resolveDatabaseUrl({NEON_DATABASE_URL:'  "'+valid+'"  '}),valid));
test('supports POSTGRES_URL',()=>assert.equal(resolveDatabaseUrl({POSTGRES_URL:valid}),valid));
test('rejects missing, placeholder or incomplete connections without echoing values',()=>{for(const env of [{},{DATABASE_URL:'private-value-that-must-not-leak'},{DATABASE_URL:'https://example.invalid/db'},{DATABASE_URL:'postgresql://testuser@db.example.invalid/testdb'}])assert.throws(()=>resolveDatabaseUrl(env),e=>e.code==='DB_CONFIGURATION_INVALID'&&!e.message.includes('private-value-that-must-not-leak'));});
