import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, randomBytes} from 'node:crypto';
import {onRequest} from '../functions/webhooks/payments.js';

const key = randomBytes(32).toString('hex');
const hash = createHash('sha256').update(key).digest('hex');
const env = {PAYHERE_WEBHOOK_SHA256:hash};
const data = {pid:'a'.repeat(32),payment_status:'CAPTURE',captured_amount:9000,
  captured_at:'2026-12-12T09:00:00.198062Z'};
const event = {event_type:'payment.status_changed',event_id:'local',sid:'demo',version:2,data};
const headers = {'X-Payhere-Webhook-Key':key,'X-Payhere-Request-ID':'local',
  'Content-Type':'application/json; charset=UTF-8'};
const send = (body=event, options={})=>onRequest({env,request:new Request(
  'https://example.invalid/webhooks/payments',
  {method:'POST',headers,body:JSON.stringify(body),...options})});

test('only authenticated requests with matching delivery IDs',async()=>{
  assert.equal((await send(event,{headers:{}})).status,401);
  assert.equal((await send(event,{headers:{...headers,'X-Payhere-Webhook-Key':hash}})).status,401);
  assert.equal((await send({...event,event_id:'other'})).status,400);
  assert.equal((await send({...event,version:1})).status,400);
  assert.equal((await send(event,{method:'GET',body:null})).status,405);
  assert.equal((await send(event,{body:'x'.repeat(65537)})).status,413);
  assert.equal((await send(event,{body:'{'})).status,400);
});
test('valid approvals and retries are acknowledged without writes',async()=>{
  for(let i=0;i<2;i++) {
    const result = await send();
    assert.equal(result.status,200);
    assert.deepEqual(await result.json(),{result:'verified'});
  }
  for(const payment_status of ['REFUND','PARTIAL_REFUND']){
    assert.deepEqual(await (await send({...event,data:{...data,payment_status}})).json(),{result:'ignored'});
  }
  assert.equal((await send({...event,data:{...data,captured_at:null}})).status,400);
});
