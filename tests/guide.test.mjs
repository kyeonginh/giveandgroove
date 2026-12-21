import {test} from 'node:test';
import assert from 'node:assert/strict';
import {serveGuide} from '../functions/guide-content.js';

function request(uid='u_1', token='test.token',method='GET'){
  const headers = {'X-Session-Uid':uid, Authorization:'Bearer '+token};
  return new Request('https://example.org/guide-content',{headers,method});
}

test('guide requires a well-formed GET with token and session UID',async()=>{
  for(const [req,status] of [[request('', ''),401],[request('../other'),401],
    [request('u_1',''),401],[request('u_1','token','POST'),405]]){
    let called = false;
    const res=await serveGuide(req,()=>{called=true;});
    assert.equal(res.status,status);
    assert.equal(called,false);
  }
});

test('invalid token, missing session, device, expired or invalid clock, and outages cannot read the guide',async()=>{
  const now=Date.now();
  for(const [session,status] of [[null,403],[{level:'device',at:now},403],
    [{level:'admin',at:now-43200000},403],[{level:'admin',at:now+60000},403],
    [{level:'admin'},403],[{level:'admin',at:String(now)},403],[401,401],[500,503]]){
    const res=await serveGuide(request(),async()=>typeof session==='number'
      ? new Response(null,{status:session}) : Response.json(session));
    assert.equal(res.status,status);
    assert.match(res.headers.get('Cache-Control'),/no-store/);
    assert.deepEqual(await res.json(),{error:status});
  }
  assert.equal((await serveGuide(request(),async()=>{throw new Error();})).status,503);
});

test('guide checks only the caller’s own Firebase session and does not cache the result',async()=>{
  const res=await serveGuide(request(),async(url,options)=>{
    assert.equal(new URL(url).pathname,'/sessions/u_1.json');
    assert.equal(new URL(url).searchParams.get('auth'),'test.token');
    assert.equal(options.redirect,'manual');
    return Response.json({level:'admin',at:Date.now()});
  });
  assert.equal(res.status,200);
  assert.match(res.headers.get('Cache-Control'),/no-store/);
  const {html}=await res.json();
  assert.match(html,/행사 운영 가이드/);
  assert.equal(html.match(/type="checkbox"/g).length,8);
  const checklist = html.split('<div class="checklist">')[1].split('</div>')[0];
  assert.deepEqual([...checklist.matchAll(/class="task-number">(\d+)</g)].map(m=>m[1]),
    ['01','02','03','04','05','06','07','08']);
  assert.doesNotMatch(checklist,/Preview/);
  assert.match(checklist,/별도 창.*Admin/);
  assert.match(html,/대형 디스플레이<\/b> &nbsp; 관리자 암호/);
  assert.match(html,/기부용 iPad<\/b> &nbsp; 기기 암호/);
  assert.doesNotMatch(html,/test\.token/);
});
