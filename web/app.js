import {screenSettings} from './screen-settings.js';
import {initializeApp} from 'firebase/app';
import {initializeAuth, signInAnonymously, connectAuthEmulator,
  browserSessionPersistence, browserLocalPersistence} from 'firebase/auth';
import {getDatabase, goOffline, goOnline, ref, push, set, onValue, serverTimestamp, update, runTransaction, connectDatabaseEmulator} from 'firebase/database';
import {operatorLogin, accessLevel} from './accounts.js';
import QRCode from 'qrcode';
import {acceptEventLink} from '../docs/event-link.js';
import {entryHttp} from './entry-http.js';
import {setupEntry} from './entry.js';
import {setupStation} from './station.js';
import {snowSender,snowReceiver,villageEvent} from './live-snow.js';
import {fields, units, summarize} from './round.js';

const el = id => document.getElementById(id);
const page = document.body.dataset.page;
const guest = page === 'join';
const link = route => new URL(route, document.baseURI).href;
const local = ['localhost','127.0.0.1'].includes(location.hostname);
const config = local ? {
  projectId:'demo-interaction-tree', apiKey:'demo-key',
  databaseURL:'https://demo-interaction-tree-default-rtdb.firebaseio.com'
} : window.eventFirebase;
let auth, db;
const path = suffix => ref(db,'wall/live/'+suffix);
const status = text => {
  delete el('status').dataset.delayed;
  el('status').textContent = text;
  if(guest && el('retry'))el('retry').hidden=!text;
};
const initial = {round:'first', gate:'first', closed:false, entryOpen:false};
let control, summary, unsubscribe, connected=false, clockOffset=0, busy=false;
let render = ()=>{};
const now = ()=>Date.now()+clockOffset;
const once = reference => new Promise((resolve,reject)=>
  onValue(reference,s=>resolve(s.val()),reject,{onlyOnce:true}));
const eventPath = ()=>'rounds/'+control.round+'/events/';
const canWrite = ()=>connected && control && !control.closed && !busy;

function fail(error, step='저장') {
  console.error(error);
  const code=error.code || '';
  if(guest || page==='gifts'){
    if(code==='PERMISSION_DENIED'||code==='permission-denied'){
      status(guest?'We could not verify your entry. Please show this screen to staff.':'Access denied. Please check your account permissions.');
    }else if(['auth/invalid-credential','auth/invalid-email','auth/wrong-password','auth/user-not-found'].includes(code)){
      status('Check your password.');
    }else if(code==='auth/too-many-requests'){
      status('Too many attempts. Please try again later.');
    }else if(step==='이미지'){
      status('Could not load the building. Please try again.');
    }else{
      status('Please check your connection and try again.'+(code?' ('+code+')':''));
    }
    return;
  }
  if(code==='PERMISSION_DENIED' || code==='permission-denied'){
    status(step+' 권한이 없어요. Firebase Realtime Database 규칙과 운영 계정의 역할을 확인해 주세요.');
  }else if(code==='auth/operation-not-allowed'){
    status('Firebase에서 이메일/비밀번호 로그인이 꺼져 있어요. 운영자에게 알려 주세요.');
  }else if(code==='auth/too-many-requests'){
    status('로그인 요청이 너무 많아요. 잠시 후 다시 시도해 주세요.');
  }else if(['auth/invalid-credential','auth/invalid-email','auth/wrong-password','auth/user-not-found'].includes(code)){
    status('암호를 확인해 주세요.');
  }else{
    status(step+'에 실패했어요. 네트워크를 확인한 뒤 다시 시도해 주세요.'+(code?' ('+code+')':''));
  }
}
async function operation(task) {
  if(busy || !connected)return;
  busy=true;
  status('');
  render();
  try { await task(); }
  catch(error){ fail(error); }
  finally { busy=false; render(); }
}

function subscribeGuest(user){
  let fallback,waiting,submitting=false;
  const connection=el('connection');
  const show=()=>{
    if(connected && summary){
      clearTimeout(waiting);
      waiting=null;
      connection.textContent='';
    }else if(!fallback && !waiting){
      waiting=setTimeout(switchTransport,4000);
      connection.textContent='Checking entry…';
    }
    render();
  };
  render=setupEntry({
    uid:user.uid, state:()=>({control,summary}), canWrite:()=>control?.entryOpen===true && canWrite(), status, fail, persist:true,
    async submit(pick){
      const event={field:'guests',action:'join',value:1,pick,at:serverTimestamp(),owner:user.uid};
      if(fallback)return fallback(control,event);
      const target=path(eventPath()+user.uid+'_'+control.gate);
      submitting=true;
      try{
        await set(target,event);
        return true;
      }catch(error){
        if(await once(target).catch(()=>null))return false;
        throw error;
      }finally{submitting=false;}
    }
  });
  const stopConnection=onValue(ref(db,'.info/connected'),s=>{
    connected=s.val();
    show();
  });
  const stopControl=onValue(path('control'),s=>{
    const next=s.val() || initial;
    const changed=control?.round!==next.round || control?.gate!==next.gate;
    control=next;
    if(!changed){show();return;}
    unsubscribe?.();
    summary=null;
    show();
    unsubscribe=onValue(path(eventPath()+user.uid+'_'+control.gate),snapshot=>{
      summary={entry:snapshot.val()};
      show();
    },error=>fail(error,'입장 기록 조회'));
  },error=>fail(error,'행사 상태 조회'));
  function switchTransport(){
    // Never abandon or duplicate a write already queued in the realtime SDK.
    if(submitting){waiting=setTimeout(switchTransport,4000);return;}
    stopConnection();
    stopControl();
    unsubscribe?.();
    goOffline(db);
    connected=false;
    connection.textContent='Reconnecting…';
    render();
    fallback=entryHttp({
      user,local,initial,
      base:local?'http://'+location.hostname+':9000/':config.databaseURL,
      receive(next,entry){
        if(!connected)status('');
        control=next;
        summary={entry};
        connected=true;
        show();
      },
      unavailable(error){
        connected=false;
        connection.textContent='';
        fail(error,'입장 확인');
        render();
      }
    });
  }
}

function subscribe(user) {
  el('content').hidden=false;
  if(page==='screen'||page==='preview'){
    import(link('ending-music.js?v=4')).then(module=>module.setupMusic(user))
      .catch(()=>{el('music').querySelector('span').textContent='음악 로딩 실패';});
  }
  if(page==='guide'){
    import(link('guide/guide.js?v=2')).then(module=>module.startGuide(user))
      .catch(error=>fail(error,'Guide 로딩'));
    return;
  }
  if(page==='preview'){
    // Only the access check uses Firebase. No live wall listeners in Preview.
    import(link('preview.js?v=37')).catch(error=>fail(error,'Preview 로딩'));
    return;
  }
  if(page==='admin') setupAdmin();
  else if(page==='screen') setupScreen();
  else if(page==='gifts')render=setupDonate(user);
  else setupStaff(user);
  onValue(ref(db,'.info/serverTimeOffset'),s=>{clockOffset=s.val()||0;render();});
  onValue(ref(db,'.info/connected'),s=>{
    connected=s.val();
    el('connection').textContent=page==='gifts' ? (connected?'Connected':'Reconnecting…') : (connected?'● 연결됨':'재연결 중…');
    render();
  });
  onValue(path('control'),s=>{
    const next=s.val() || initial;
    const changed=control?.round!==next.round || control?.gate!==next.gate;
    control=next;
    if(!changed){render();return;}
    unsubscribe?.();
    summary=null;
    render();
    unsubscribe=onValue(path(eventPath()),snapshot=>{
      summary=summarize(snapshot.val());
      render();
    },error=>fail(error,'집계 조회'));
  },error=>fail(error,'행사 상태 조회'));
}

async function start(){
  const app = initializeApp(config, guest ? 'admission' : accessLevel(page));
  if(guest && el('retry'))el('retry').onclick=()=>location.reload();
  auth=initializeAuth(app,{persistence:guest?browserLocalPersistence:browserSessionPersistence});
  db=getDatabase(app);
  if(local) {
    connectAuthEmulator(auth,'http://'+location.hostname+':9099',{disableWarnings:true});
    connectDatabaseEmulator(db,location.hostname,9000);
  }
  // Pause retries on a known outage. Resume immediately instead of waiting out backoff.
  if(page==='screen' || page==='admin' || page==='gifts' || page==='staff'){
    window.addEventListener('offline',()=>goOffline(db));
    window.addEventListener('online',()=>goOnline(db));
    window.addEventListener('pageshow',()=>{if(navigator.onLine && !connected)goOnline(db);});
  }
  await auth.authStateReady();
  if(guest){
    if(!auth.currentUser)await signInAnonymously(auth);
    subscribeGuest(auth.currentUser);
    return;
  }
  operatorLogin({auth,db,page,subscribe,fail,status});
}

async function record(field,value,action='add',target) {
  const events=eventPath();
  const dest=target?path(events+'undo_'+target):push(path(events));
  await set(dest,{field,value,action,owner:auth.currentUser.uid,at:serverTimestamp(),...(target?{target}:{})});
}

function setupDonate(user){
  const village=el('village'),receipt=el('receipt');
  let wall,applied,round,current,saving=false,canTrack=false,trackingFailed=false;
  const pending='The big screen shows snow across the whole village until touch tracking connects.';
  const live=snowSender({
    begin(){
      if(!canWrite()||!summary||saving)return;
      // A completed pull creates one immutable event. Touches only update its trace.
      const key=push(path(eventPath())).key;
      current=canTrack?'snow_'+key:key;
      return {id:current,dest:canTrack?path('rounds/'+round+'/snow'):null};
    },
    online:()=>connected&&!control.closed,
    fail(){
      trackingFailed=true;
      receipt.textContent='Touch tracking stopped. Please do not record the donation again.';
    }
  });
  const station=setupStation({live,submit(){
    const id=current;
    status('');receipt.textContent=canTrack?'':pending;saving=true;
    set(path(eventPath()+id),{field:'gifts',action:'add',value:1,owner:user.uid,at:serverTimestamp()})
      .catch(error=>{
        if(current===id){current=null;station.clear();}
        fail(error,'기부 기록');
      }).finally(()=>{saving=false;render();});
  }});
  village.onload=async()=>{
    wall=await village.contentWindow.villageWall;
    if(!wall?.lookout){status('Could not load the village. Please refresh.');return;}
    station.attach(null,wall);render();
  };
  village.src='village/town/?wall=1&station=1&v=5';
  return ()=>{
    const gifts=summary?.totals.gifts||0;
    el('total').textContent=gifts+(gifts===1?' donation':' donations');
    if(round!==control?.round){
      receipt.textContent='';
      round=control?.round;current=applied=null;station.clear();
      canTrack=trackingFailed=false;
      const checked=round;
      // Older deployments accept donations but have no gesture channel.
      // Use the normal town-wide snowfall in that case, never a second write.
      if(checked)once(path('rounds/'+checked+'/snow')).then(()=>{
        if(checked===round){canTrack=true;render();}
      }).catch(()=>{
        if(checked!==round)return;
        trackingFailed=true;
        if(!control.closed)receipt.textContent=pending;
        render();
      });
    }
    if(control?.closed)receipt.textContent='The event has ended.';
    else if(receipt.textContent==='The event has ended.')receipt.textContent=trackingFailed?pending:'';
    if(!wall||!summary||!canWrite()||(!canTrack&&!trackingFailed)){station.lock(true);return;}
    if(applied!==summary){
      const last=summary.events.findLast(e=>e.field==='gifts');
      if(current && last?.id!==current){
        station.clear();current=null;
      }
      wall.sync(summary.totals,summary.picks,!applied,villageEvent(summary,now()),round,summary.joins);
      applied=summary;
      station.refresh();
    }
    station.lock(false);
  };
}

function setupStaff(user){
  const add=el('add'),undo=el('undo');
  let previous,lastRound;
  const field=page==='staff'?'gifts':page;
  if(add)add.textContent=fields[field]+' +1'+units[field];
  render=()=>{
    const total=summary?.totals[field] || 0;
    el('total').textContent=total+units[field];
    previous=summary?.events.findLast(e=>e.field===field && (e.action==='set' || ((field==='gifts' || e.owner===user.uid) && e.action==='add' && e.value===1)));
    if(previous?.action==='set')previous=null;
    const disabled=!summary || !canWrite();
    if(add)add.disabled=disabled;
    undo.disabled=disabled || !previous || !total || summary.undone.has(previous.id);
    if(lastRound!==control?.round || el('receipt').textContent==='행사가 마감됐어요.')el('receipt').textContent='';
    lastRound=control?.round;
    if(control?.closed)el('receipt').textContent='행사가 마감됐어요.';
  };
  if(add)add.onclick=()=>operation(async()=>{
    await record(field,1);
    el('receipt').textContent=fields[field]+' 1'+units[field]+' 기록 완료';
    await new Promise(resolve=>setTimeout(resolve,650));
  });
  undo.onclick=()=>{
    if(!previous || !confirm(field==='gifts'?'마지막 기부를 취소할까요?':'내 직전 입력을 취소할까요?'))return;
    const target=previous.id;
    operation(async()=>{
      await record(field,-1,'undo',target);
      el('receipt').textContent='직전 입력을 취소했어요.';
    });
  };
}

function setupAdmin(){
  document.querySelectorAll('[data-route]').forEach(a=>{a.href=link(a.dataset.route);});
  el('join-link').href=link('enter/');
  el('qr').onclick=async()=>{
    await QRCode.toCanvas(el('code'),link('enter/'),{width:720,margin:4,errorCorrectionLevel:'M'});
    el('download').href=el('code').toDataURL();
    el('qr-modal').showModal();
  };
  const limits={guests:400,sales:300,gifts:150};
  const dragging=new Map();
  for(const [key,label] of Object.entries(fields)){
    const card=document.createElement('article');
    card.className='panel';
    card.innerHTML='<h2>'+label+'</h2><output id="'+key+'"></output>'+
      '<input type="range" aria-label="'+label+' 조절" min="0" max="'+limits[key]+'" step="1" value="0">'+
      '<div class="row"><small>0</small><small>화면 최대 '+limits[key]+units[key]+'</small></div><div class="buttons">'+
      '<button aria-label="'+label+' 감소">−</button><button aria-label="'+label+' 추가">＋</button><button>수정</button></div>';
    const [subtract,add,edit]=card.querySelectorAll('button');
    subtract.onclick=()=>operation(()=>record(key,-1));
    add.onclick=()=>operation(()=>record(key,1));
    const range=card.querySelector('input');
    function apply(before,value){
      if(before!==summary?.totals[key] || !canWrite()){
        status('집계가 바뀌었어요. 다시 확인해 주세요.');render();return;
      }
      if(value===before){render();return;}
      operation(async()=>{
        if(key==='guests' && value===0){
          if(!confirm('입장을 초기화하고 모든 관객의 재입장을 허용할까요?'))return;
          const gate=push(path('rounds')).key;
          await update(path(''),{control:{...control,gate},[eventPath()+gate]:{
            owner:auth.currentUser.uid,at:serverTimestamp(),action:'set',field:key,value
          }});
        }else await record(key,value,'set');
      });
    }
    // Preview locally while dragging. Only release writes an event.
    range.oninput=()=>{
      if(!dragging.has(key))dragging.set(key,summary.totals[key]);
      el(key).textContent=range.value+units[key];
    };
    range.onchange=()=>{
      const before=dragging.get(key);
      dragging.delete(key);
      apply(before,range.valueAsNumber);
    };
    range.onpointercancel=range.onblur=()=>{if(dragging.delete(key))render();};
    edit.onclick=()=>{
      el('edit-title').textContent=label+' 수치 수정';
      const before=summary.totals[key];
      el('amount').value=before;
      el('edit').showModal();
      el('edit').querySelector('form').onsubmit=e=>{
        e.preventDefault();
        el('edit').close();
        apply(before,el('amount').valueAsNumber);
      };
    };
    el('stats').append(card);
  }
  el('toggle-entry').onclick=()=>operation(async()=>{
    const entryOpen=!control.entryOpen;
    if(control.closed || (!entryOpen && !confirm('QR 입장을 일시 중지할까요? 결제와 기부는 계속돼요.')))return;
    const round=control.round;
    const result=await runTransaction(path('control'),current=>{
      const live=current || initial;
      if(live.round!==round || live.closed)return;
      return {...live,entryOpen};
    },{applyLocally:false});
    if(!result.committed)status('행사 상태가 바뀌었어요. 다시 확인해 주세요.');
  });
  el('close-event').onclick=()=>{
    const next=!control.closed;
    if(confirm(next?'집계를 마감할까요? QR 입장, 결제, 기부와 수치 수정이 모두 중단돼요.':'집계를 다시 열까요? 준비한 엔딩은 해제돼요.'))
      operation(()=>set(path('control'),{...control,closed:next,entryOpen:false}));
  };
  el('reset-event').onclick=()=>{
    if(confirm('행사 전체를 초기화할까요? 기존 기록을 보관하고 모든 수치를 0으로 되돌려요.')){
      operation(()=>set(path('control'),{...initial,round:push(path('rounds')).key}));
    }
  };
  let device,lastSummary;
  const buttons=document.querySelectorAll('.finale [data-command]');
  const steps=document.querySelectorAll('.step');
  function monitor(){
    const current=device && device.round===control?.round;
    const age=current?now()-device.at:Infinity;
    const fresh=connected && age<12000;
    const time=current?new Date(device.at).toLocaleTimeString('ko-KR'):'';
    const health=el('health');
    health.classList.toggle('off',!connected || age>=30000);
    health.classList.toggle('warn',connected && current && (age>=12000 && age<30000 || device.background));
    health.textContent=!connected?'관리창 재연결 중':!current?'송출 연결 대기':
      age>=30000?'송출 응답 없음, 마지막 응답 '+time:!fresh?'송출 응답 지연, 마지막 응답 '+time:
      device.background?'송출 탭이 백그라운드에 있어요 '+time:'송출 중 '+time;
    el('waiting').hidden=Boolean(current && device.preview);
    el('preview').hidden=!el('waiting').hidden;
    el('preview').parentElement.classList.toggle('stale',!fresh);
    if(current && device.preview && el('preview').src!==device.preview)el('preview').src=device.preview;
    const closed=control?.closed;
    const preparing=current && device.preparing, watching=current && device.watching;
    const ready=current && device.ready;
    const locked=!fresh || !closed || busy || !summary;
    const open=control?.entryOpen===true && !closed;
    el('entry-state').textContent=closed?'집계 마감':open?'입장 진행 중':'입장 대기';
    el('toggle-entry').textContent=open?'입장 중지':'입장 시작';
    el('toggle-entry').disabled=!summary || !connected || busy || Boolean(closed);
    el('close-event').textContent=closed?'마감 해제':'집계 마감';
    el('close-event').disabled=!summary || !connected || busy || Boolean(closed && (preparing || watching));
    el('gate-label').textContent=closed?'집계 마감 완료':'집계 진행 중';
    el('gate-help').textContent=!closed?'마감하면 입장, 결제, 기부와 수치 수정이 멈춰요.':
      preparing?'마감을 해제하려면 준비를 먼저 취소해 주세요.':watching?'마감을 해제하려면 재생을 먼저 정지해 주세요.':'모든 입력을 잠갔어요.';
    el('prepare-help').textContent=!closed?'집계를 먼저 마감해 주세요.':!fresh?'송출 연결을 확인해 주세요.':
      preparing?'송출 화면에는 마을이 계속 보여요.':ready?'재생할 수 있어요.':'마감한 수치로 엔딩을 만들어요.';
    el('film-status').textContent=closed && current?device.status:'';
    el('film-progress').hidden=!closed || !(preparing || ready);
    el('film-progress').value=device?.progress??0;
    steps.forEach((step,i)=>step.classList.toggle('active',i===(!closed?0:ready?2:1)));
    const [prepare,play,pause,stop]=buttons;
    prepare.textContent=preparing?'준비 취소':ready?'다시 준비':'엔딩 준비';
    prepare.disabled=locked || watching;
    play.disabled=locked || !ready || device.playing;
    pause.disabled=locked || !device.playing;
    stop.disabled=locked || !watching;
  }
  onValue(path('display'),s=>{device=s.val();monitor();},fail);
  setInterval(monitor,2500);
  buttons.forEach(button=>button.onclick=()=>operation(async()=>{
    await set(path('command'),{action:button.dataset.command,at:serverTimestamp(),device:device.id,round:control.round,id:push(path('command')).key});
  }));
  render=()=>{
    monitor();
    el('reset-event').disabled=!summary || busy || !connected || Boolean(device?.round===control?.round && (device?.preparing || device?.watching));
    for(const key of Object.keys(fields)){
      const output=el(key);
      const value=summary?.totals[key] || 0;
      const range=output.parentElement.querySelector('input');
      range.disabled=!summary || !canWrite();
      if(range.disabled)dragging.delete(key);
      if(!dragging.has(key)){
        output.textContent=value+units[key];
        range.value=Math.min(limits[key],value);
      }
      const buttons=output.parentElement.querySelectorAll('button');
      buttons.forEach(b=>{b.disabled=!summary || !canWrite();});
      if(!value)buttons[0].disabled=true;
    }
    if(lastSummary===summary)return;
    lastSummary=summary;
    const rows=(summary?.events || []).slice(-30).reverse().map(event=>{
      const li=document.createElement('li');
      const time=document.createElement('time');
      time.textContent=new Date(event.at).toLocaleTimeString('ko-KR',{hour12:false});
      const note=document.createElement('small');
      note.textContent={join:'QR',set:'수정',undo:'취소',add:'입력'}[event.action];
      const sign=event.action==='set'?'→ ':event.value>0?'+':'';
      li.append(time,fields[event.field]+' '+sign+event.value+units[event.field],note);
      return li;
    });
    el('recent').replaceChildren(...rows);
    if(!rows.length)el('recent').textContent='아직 기록이 없어요.';
  };
}

function setupScreen(){
  const frame=el('wall');
  const id=push(path('display')).key;
  let syncSettings,wall,receiveSnow,applied,previousRound,lastCommand,wasClosed,wakeLock,reportTimer;
  let nextPreview=0,reporting=false,hasPreview=false;
  async function keepAwake(){
    if(document.hidden || !navigator.wakeLock || (wakeLock && !wakeLock.released))return;
    try{wakeLock=await navigator.wakeLock.request('screen');}catch{/* Requires browser and OS support. */}
  }
  // Send lightweight heartbeats between thumbnails. Never queue snapshots while offline.
  async function report(){
    clearTimeout(reportTimer);reportTimer=null;
    if(!connected || !wall || !summary || reporting)return;
    reporting=true;
    let interval=2000;
    try{
      const info=wall.report();
      syncSettings?.();
      if(info.preparing || info.playing)interval=1000;
      if(performance.now()>=nextPreview){
        try{
          info.preview=wall.preview();
          nextPreview=performance.now()+4000;
        }catch(error){
          if(!hasPreview)throw error;
          console.warn('Thumbnail unavailable',error);
        }
      }
      await update(path('display'),{id,round:control.round,at:serverTimestamp(),background:document.hidden,...info});
      hasPreview=true;
    }catch(error){nextPreview=0;fail(error);}
    finally{
      reporting=false;
      reportTimer=setTimeout(report,interval);
    }
  }
  function resume(){
    keepAwake();nextPreview=0;report();
  }
  document.addEventListener('visibilitychange',resume);
  window.addEventListener('pageshow',resume);
  window.addEventListener('online',resume);
  render=()=>{
    if(!wall || !summary)return;
    if(applied===summary && wasClosed===control.closed){
      if(connected && !reporting && !reportTimer)report();
      return;
    }
    const first=previousRound!==control.round;
    if(wasClosed && !control.closed)wall.clearFilm();
    wasClosed=control.closed;
    wall.sync(summary.totals,summary.picks,first,villageEvent(summary,now()),control.round,summary.joins,control.closed);
    receiveSnow(control,summary);
    previousRound=control.round;
    applied=summary;
    if(first)nextPreview=0;
    report();
  };
  frame.onload=async()=>{
    wall=await frame.contentWindow.villageWall;
    if(!wall)return;
    syncSettings=screenSettings(wall,report);
    receiveSnow=snowReceiver(frame.contentDocument.getElementById('stage'),wall,{path,now});
    keepAwake();render();
  };
  frame.src='village/town/?wall=1&v=73';
  onValue(path('command'),snapshot=>{
    const command=snapshot.val();
    if(!control?.closed || !command || !wall || !summary || command.id===lastCommand || command.device!==id ||
       command.round!==control.round || now()-command.at>12000)return;
    lastCommand=command.id;
    wall.command(command.action);
    nextPreview=0;
    report();
  },fail);
}

if(acceptEventLink()){
  if(page==='gifts' && new URLSearchParams(location.search).has('staff')){
    location.replace(link('payment/'));
  }else startLive();
}

function startLive(){
  // Read persisted identity inside the lock, including when two new tabs open at once.
  const startup=guest && navigator.locks ? navigator.locks.request('gg-entry',start) : start();
  startup.catch(error=>fail(error,guest?'익명 로그인':'운영 화면 연결'));
}
