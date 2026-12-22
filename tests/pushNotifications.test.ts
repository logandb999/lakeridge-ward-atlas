import {test} from 'node:test';
import assert from 'node:assert/strict';
import {directoryReminderPeriod} from '../src/lib/pushSchedule.js';
import {deliverMonthly,validEndpoint,parseSubscription,type Saved} from '../src/server/pushNotifications.js';
test('first Sunday uses Mountain calendar, during both standard time and daylight time',()=>{
  assert.equal(directoryReminderPeriod(new Date('2027-01-03T16:00:00Z')),'2027-01');
  assert.equal(directoryReminderPeriod(new Date('2027-07-04T16:00:00Z')),'2027-07');
  assert.equal(directoryReminderPeriod(new Date('2027-01-10T16:00:00Z')),null);
  assert.equal(directoryReminderPeriod(new Date('2027-01-03T04:00:00Z')),null);
});
test('only opted-in intended authorized recipient is sent once per device and month',async()=>{
  const create=(email:string, endpoint:string):Saved=>({email,endpoint,accessVersion:null,keys:{auth:'',p256dh:''}});
  const all=[create('owner@test.example','a'),create('another-admin@test.example','b'),create('owner@test.example','c')];
  const claimed=new Set<string>(),sent:string[]=[];
  const claim=async(s:Saved,p:string)=>{const k=s.endpoint+p;if(claimed.has(k))return false;claimed.add(k);return true;};
  const send=async(s:Saved)=>{sent.push(s.endpoint);return true;};
  await deliverMonthly('owner@test.example','2027-01',all,async s=>s.endpoint!=='c',claim,send);
  await deliverMonthly('owner@test.example','2027-01',all,async s=>s.endpoint!=='c',claim,send);
  assert.deepEqual(sent,['a']);
});
test('only HTTPS browser push service endpoints accepted and keys validated',()=>{
  assert.equal(validEndpoint('https://web.push.apple.com/Q123'),true);
  assert.equal(validEndpoint('https://fcm.googleapis.com/fcm/send/123'),true);
  for(const endpoint of ['http://web.push.apple.com/a','https://169.254.169.254/a','https://web.push.apple.com.evil.example/a','https://alice@web.push.apple.com/a','https://web.push.apple.com:444/a'])assert.equal(validEndpoint(endpoint),false);
  const key=Buffer.alloc(65);key[0]=4;
  assert.ok(parseSubscription({endpoint:'https://web.push.apple.com/x',keys:{p256dh:key.toString('base64url'),auth:Buffer.alloc(16).toString('base64url')}}));
  assert.equal(parseSubscription({endpoint:'https://web.push.apple.com/x',keys:{p256dh:'abc',auth:'abc'}}),null);
});
