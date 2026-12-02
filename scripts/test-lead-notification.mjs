import test from 'node:test';
import assert from 'node:assert/strict';
import {notifyOwner} from '../api/_lead-notification.js';
const fail=async()=>{throw Error('provider unavailable')};
test('database capture without Resend attempts the existing fallback',async()=>{let calls=0;assert.equal(await notifyOwner({capture:'neon',resendConfigured:false,resend:fail,fallback:async()=>{calls++}}),'provider-accepted');assert.equal(calls,1)});
test('Resend success does not duplicate the notification',async()=>{let calls=0;assert.equal(await notifyOwner({capture:'neon',resendConfigured:true,resend:async()=>{},fallback:async()=>{calls++}}),'provider-accepted');assert.equal(calls,0)});
test('Resend error uses existing fallback',async()=>assert.equal(await notifyOwner({capture:'neon',resendConfigured:true,resend:fail,fallback:async()=>{}}),'provider-accepted'));
test('failed notification leaves database capture intact',async()=>assert.equal(await notifyOwner({capture:'neon',resendConfigured:false,resend:fail,fallback:fail}),'unconfirmed'));
test('email-only capture is never sent a second time',async()=>{let calls=0;assert.equal(await notifyOwner({capture:'email',resendConfigured:true,resend:async()=>{calls++},fallback:async()=>{calls++}}),'provider-accepted');assert.equal(calls,0)});
