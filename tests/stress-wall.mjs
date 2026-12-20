// firebase emulators:exec --project demo-interaction-tree --only auth,database 'node tests/stress-wall.mjs'
// Standalone: run only with a fresh local database. Never sends a request to Payhere.
import assert from 'node:assert/strict';
import {createHash,randomBytes} from 'node:crypto';
import {setTimeout as sleep} from 'node:timers/promises';
import {receive} from '../functions/webhooks/payments.js';
import {summarize} from '../web/round.js';

const {FIREBASE_DATABASE_EMULATOR_HOST:db,FIREBASE_AUTH_EMULATOR_HOST:auth}=process.env;
for(const address of [auth,db])assert.match(address,/^127\.0\.0\.1:\d+$/);
const namespace='ns=demo-interaction-tree-default-rtdb';
const dbURL='http://'+db;
const authURL='http://'+auth+'/identitytoolkit.googleapis.com';
const round='wall/live/rounds/first/';
const events=round+'events';
const timestamp={'.sv':'timestamp'};
const secret=randomBytes(32).toString('hex');
const env={
  WALL_STAFF_EMAIL:'load@example.invalid',WALL_STAFF_PASSWORD:randomBytes(16).toString('hex'),
  PAYHERE_WEBHOOK_SHA256:createHash('sha256').update(secret).digest('hex')
};

async function signup(login={}){
  const res=await fetch(authURL+'/v1/accounts:signUp?key=demo',{
    method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({...login,returnSecureToken:true})
  });
  assert.equal(res.status,200);
  return res.json();
}
async function data(path,value,user){
  const response=await fetch(dbURL+'/'+path+'.json?'+namespace+(user?'&auth='+user.idToken:''),{
    method:value===undefined?'GET':'PUT',headers:user?{}:{Authorization:'Bearer owner'},
    body:JSON.stringify(value)
  });
  assert.equal(response.status,200,path.split('/').at(-2));
  return response.json();
}

function localTransport(url,options){
  const u=new URL(url);
  if(u.hostname==='identitytoolkit.googleapis.com')return fetch(authURL+u.pathname+'?key=demo',options);
  assert.equal(u.hostname,'interaction-tree-default-rtdb.asia-southeast1.firebasedatabase.app');
  return fetch(dbURL+u.pathname+u.search+'&'+namespace,options);
}
async function pay(i){
  const id=randomBytes(12).toString('hex');
  const event={event_type:'payment.status_changed',event_id:id,version:2,sid:'demo',
    data:{pid:i.toString(16).padStart(32,'0'),payment_status:'CAPTURE',captured_amount:1,
      captured_at:new Date().toISOString()}};
  const req=new Request('http://localhost/webhooks/payments',{method:'POST',
    headers:{'X-Payhere-Webhook-Key':secret,'X-Payhere-Request-ID':id,'Content-Type':'application/json'},
    body:JSON.stringify(event)});
  const res=await receive(req,env,localTransport);
  assert.equal(res.status,200);
  return (await res.json()).result;
}

async function batch(name,count,parallel,run){
  const values=[],ms=[];
  let next=0;
  const start=performance.now();
  await Promise.all(Array.from({length:parallel},async()=>{
    while(next<count){
      const i=next++,t=performance.now();
      values[i]=await run(i);
      ms.push(performance.now()-t);
    }
  }));
  ms.sort((a,b)=>a-b);
  console.log(name,{count,parallel,seconds:+((performance.now()-start)/1000).toFixed(2),
    p95:Math.round(ms[Math.ceil(.95*count)-1]),max:Math.round(ms.at(-1))});
  return values;
}

assert.equal(await data('wall/live'),null,'Use a fresh emulator');
const staff=await signup({email:env.WALL_STAFF_EMAIL,password:env.WALL_STAFF_PASSWORD});
await data('roles/'+staff.localId,'staff');
await data('wall/live/control',{round:'first',closed:false,gate:'first',entryOpen:true});
const paced=process.argv.includes('--paced');
const visitors=paced?[]:await batch('guest auth',400,100,()=>signup());
function join(i){
  const user=visitors[i];
  return data(events+'/'+user.localId+'_first',{
    owner:user.localId,at:timestamp,field:'guests',action:'join',pick:i%96,value:1
  },user);
}
const giftId=i=>'snow_'+String(i).padStart(20,'0');
function gift(i){
  return data(events+'/'+giftId(i),{
    owner:staff.localId,at:timestamp,field:'gifts',action:'add',value:1
  },staff);
}
await gift(0);
async function snow(){
  const start=performance.now();
  let trace='';
  for(let i=0;i<240;i++){
    await sleep(Math.max(0,start+60*i-performance.now()));
    trace+=i*60+','+(i*11%1000)+',500,1;';
    await data(round+'snow',{id:giftId(0),trace},staff);
  }
  assert.equal((await data(round+'snow',undefined,staff)).trace,trace);
  console.log('snow trace 240/240 in',Math.round(performance.now()-start),'ms');
}
async function pacedJoins(){
  // Space starts even when the emulator pauses. Include anonymous sign-in.
  const pending=[],times=[];
  const start=performance.now();
  for(let i=0;i<400;i++){
    if(i)await sleep(334);
    pending.push((async()=>{
      const at=performance.now();
      visitors[i]=await signup();
      await join(i);
      times.push(performance.now()-at);
    })());
  }
  await Promise.all(pending);
  times.sort((a,b)=>a-b);
  console.log('paced auth + join',{count:times.length,seconds:+((performance.now()-start)/1000).toFixed(2),
    p95:Math.round(times[379]),max:Math.round(times.at(-1))});
}
const [,payments]=await Promise.all([
  paced?pacedJoins():batch('joins',400,100,join),
  batch('webhooks',360,12,i=>pay(i%301)),
  batch('gifts',151,8,i=>gift(i+1)),
  snow()
]);
assert.equal(payments.filter(result=>result==='added').length,301);
assert.equal(payments.filter(result=>result==='duplicate').length,59);
const summary=summarize(await data(events,undefined,staff));
assert.deepEqual(summary.totals,{guests:400,sales:301,gifts:152});
assert.equal(summary.events.length,853);
console.log('verified',summary.totals,'duplicates',59);
