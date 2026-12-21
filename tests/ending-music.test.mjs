import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {serveMusic} from '../functions/ending-music.js';

const request = (method='GET') => new Request('https://example.org/ending-music',{
  method, headers:{'X-Session-Uid':'user_1',Authorization:'Bearer test.token'}
});
const admin = async()=>Response.json({level:'admin',at:Date.now()});
const env = {ENDING_MEDIA_KEY:randomBytes(32).toString('base64')};

test('music requires an authenticated, current admin session',async()=>{
  for(const [req,transport,status] of [
    [new Request('https://example.org/ending-music'),admin,401],
    [request('POST'),admin,405],
    [request(),async()=>Response.json({level:'device',at:Date.now()}),403],
    [request(),async()=>Response.json({level:'admin',at:Date.now()-43200001}),403],
    [request(),async()=>new Response(null,{status:401}),401],
    [request(),async()=>{throw new Error();},503],
  ]){
    const res=await serveMusic(req,env,transport);
    assert.equal(res.status,status);
    assert.equal(res.body,null);
    assert.match(res.headers.get('Cache-Control'),/no-store/);
  }
});

test('music key stays private and the readiness probe returns no content',async()=>{
  const res=await serveMusic(request(),env,admin);
  assert.equal(res.status,200);
  assert.match(res.headers.get('Cache-Control'),/no-store/);
  assert.equal(Buffer.from(await res.arrayBuffer()).toString('base64'),env.ENDING_MEDIA_KEY);
  const head=await serveMusic(request('HEAD'),env);
  assert.equal(head.status,204);
  assert.equal(head.body,null);
  for(const config of [{},{ENDING_MEDIA_KEY:'invalid'},{WALL_STAFF_PASSWORD:randomBytes(48).toString('hex')}]){
    const failed=await serveMusic(request(),config,admin);
    assert.equal(failed.status,503);
    assert.equal(failed.body,null);
  }
});
