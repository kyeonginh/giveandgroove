import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, randomBytes} from 'node:crypto';
import {summarize} from '../web/round.js';
import {onRequest,receive} from '../functions/webhooks/payments.js';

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
test('service alias requires a separate password and never exposes it',async()=>{
  const inspect=(email,password)=>onRequest({
    request:new Request('https://example.invalid/webhooks/payments',{method:'HEAD'}),
    env:{...env,WALL_STAFF_EMAIL:email,WALL_STAFF_PASSWORD:password}
  }).then(res=>res.headers.get('X-Giveandgroove-Wall'));
  assert.equal(await inspect('wall_staff',''),'pending');
  assert.equal(await inspect('wall_staff','wall_staff'),'invalid');
  assert.equal(await inspect('not-an-email',key),'invalid');
  assert.equal(await inspect('wall_staff',key),'configured');
  assert.equal(await inspect('other@example.com',key),'configured');
  const request=new Request('https://example.invalid/webhooks/payments',
    {method:'POST',headers,body:JSON.stringify(event)});
  let attempted=false;
  const res=await receive(request,{...env,WALL_STAFF_EMAIL:'wall_staff',WALL_STAFF_PASSWORD:key},
    async (url,options)=>{
      attempted=JSON.parse(options.body).email==='wall_staff@giveandgroove.invalid';
      return new Response(null,{status:400});
    });
  assert.equal(attempted,true);
  assert.equal(res.status,429);
  assert.deepEqual(await res.json(),{result:'pending'});
});

test('ask for retry when staff is missing and skip refunds and free sales',async()=>{
  const result = await send();
  assert.equal(result.status,429);
  assert.equal(result.headers.get('Retry-After'),'60');
  assert.deepEqual(await result.json(),{result:'pending'});
  for(const payment_status of ['REFUND','PARTIAL_REFUND']){
    assert.deepEqual(await (await send({...event,data:{...data,payment_status}})).json(),{result:'ignored'});
  }
  assert.deepEqual(await (await send({...event,data:{...data,captured_amount:0}})).json(),{result:'ignored'});
  assert.equal((await send({...event,data:{...data,captured_at:null}})).status,400);
});

const db = 'http://127.0.0.1:9000';
const auth = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com';
const ns = 'ns=demo-interaction-tree-default-rtdb';
async function fixture(path,value) {
  const result = await fetch(db+'/'+path+'.json?'+ns,{
    method:value===undefined?'GET':'PUT',headers:{Authorization:'Bearer owner'},body:JSON.stringify(value)
  });
  assert.equal(result.status,200);
  return result.json();
}

function local(url,options) {
  const u=new URL(url);
  if (u.hostname==='identitytoolkit.googleapis.com') return fetch(auth+u.pathname+'?key=demo',options);
  assert.equal(u.hostname,'interaction-tree-default-rtdb.asia-southeast1.firebasedatabase.app');
  return fetch(db+u.pathname+u.search+'&'+ns,options);
}

test('local Firebase rules and the real wall reducer', {skip:process.env.PAYHERE_TEST_EMULATORS!=='1'},async()=>{
  const email=randomBytes(12).toString('hex')+'@example.com';
  const password=randomBytes(24).toString('hex');
  const account=await fetch(auth+'/v1/accounts:signUp?key=demo',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({email,password,returnSecureToken:true})
  });
  const {localId}=await account.json();
  assert.ok(localId);
  const settings={...env,WALL_STAFF_EMAIL:email,WALL_STAFF_PASSWORD:password};
  const control={round:'-O'+randomBytes(9).toString('hex'),gate:'first',closed:false};
  const path='wall/live/rounds/'+control.round+'/events';
  await fixture('wall/live/control',control);
  const deliver=async(patch={},id='local',opts={},transport=local)=>{
    const request=new Request('https://example.invalid/webhooks/payments',{
      method:'POST',headers:{...headers,'X-Payhere-Request-ID':id},
      body:JSON.stringify({...event,event_id:id,data:{...data,...patch}})
    });
    const response=await receive(request,{...settings,...opts},transport);
    const {result}=await response.json();
    assert.equal(response.status,result==='pending'?429:200);
    return result;
  };
  assert.equal(await deliver(), 'pending'); // signed in, no staff role
  await fixture('roles/'+localId,'staff');
  assert.equal(await deliver({},'scope',{PAYHERE_SID:'other'}),'ignored');
  assert.equal(await deliver({},'time',{PAYHERE_END:'2025-01-01T00:00:00Z'}),'inactive');
  assert.equal(await deliver({captured_at:'2020-01-01T00:00:00Z'}),'inactive');
  assert.equal(await fixture(path),null);
  const batch=await Promise.all(Array.from({length:4},()=>deliver()));
  assert.deepEqual(batch.sort(),['added','duplicate','duplicate','duplicate']);
  assert.equal(await deliver({pid:'A'.repeat(32)},'resend'),'duplicate');
  assert.equal(await deliver({pid:'b'.repeat(32)},'split'),'added');
  assert.equal(await deliver({payment_status:'REFUND'}),'ignored');
  const third={pid:'c'.repeat(32)};
  const close={...control,closed:true};
  assert.equal(await deliver(third,'race',{},async(url,options)=>{
    if(options.method==='PUT') await fixture('wall/live/control',close);
    return local(url,options);
  }),'inactive');
  assert.equal(await deliver(third),'inactive');
  const records=await fixture(path);
  assert.deepEqual(summarize(records).totals,{guests:0,sales:2,gifts:0});
  for(const [key,row] of Object.entries(records)){
    assert.match(key,/^payment_[a-f0-9]{64}$/);
    assert.equal(typeof row.at,'number');
    assert.deepEqual(row,{owner:localId,field:'sales',action:'add',value:1,at:row.at});
  }
  await fixture('wall/live/control',{...control,round:'-Q'+control.round.slice(2)});
  assert.equal(await deliver(),'inactive');
});
