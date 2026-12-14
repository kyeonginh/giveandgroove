import {initializeApp} from 'firebase/app';
import {initializeAuth, signInAnonymously, connectAuthEmulator,
  browserSessionPersistence, browserLocalPersistence} from 'firebase/auth';
import {getDatabase, goOffline, goOnline, ref, push, set, onValue, serverTimestamp, update, connectDatabaseEmulator} from 'firebase/database';
import {operatorLogin, teamManagement} from './accounts.js';
import QRCode from 'qrcode';
import {createReel} from './reel.js';
import {venues} from '../docs/village/town/admissions.js';
import {fields, units, summarize} from './round.js';

const el = id => document.getElementById(id);
const page = document.body.dataset.page;
const guest = page === 'join';
const rehearsal = new URLSearchParams(location.search).get('mode') === 'rehearsal';
const room = rehearsal ? 'rehearsal' : 'live';
const link = route => new URL(route + (rehearsal ? '?mode=rehearsal' : ''), document.baseURI).href;
const local = ['localhost','127.0.0.1'].includes(location.hostname);
const config = local ? {
  projectId:'demo-interaction-tree', apiKey:'demo-key',
  databaseURL:'https://demo-interaction-tree-default-rtdb.firebaseio.com'
} : window.eventFirebase;
const app = initializeApp(config, guest ? 'admission' : 'operator');
let auth, db;
const path = suffix => ref(db,'wall/'+room+'/'+suffix);
const status = text => {
  el('status').textContent = text;
  if(guest && el('retry'))el('retry').hidden=!text;
};
const initial = {round:'first', gate:'first', closed:false};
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
  if(code==='PERMISSION_DENIED' || code==='permission-denied'){
    if(guest){
      status('입장 정보를 확인할 수 없어요. 현장 스태프에게 이 화면을 보여 주세요. ('+step+' · DB 권한 오류)');
    }else{
      status(step+' 권한이 없어요. Firebase Realtime Database 규칙과 운영 계정의 역할을 확인해 주세요.');
    }
  }else if(code==='auth/operation-not-allowed'){
    status('Firebase에서 '+(guest?'익명':'이메일/비밀번호')+' 로그인이 꺼져 있어요. 운영자에게 알려 주세요.');
  }else if(code==='auth/too-many-requests'){
    status('로그인 요청이 너무 많아요. 잠시 후 다시 시도해 주세요.');
  }else if(['auth/invalid-credential','auth/invalid-email','auth/wrong-password','auth/user-not-found'].includes(code)){
    status('이메일 또는 비밀번호를 확인해 주세요.');
  }else if(step==='이미지'){
    status('건물 이미지를 불러오지 못했어요. 다시 시도해 주세요.');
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

function subscribe(user,role) {
  if(!guest)el('content').hidden=false;
  if(guest) setupEntry(user);
  else if(page==='admin') setupAdmin(user,role);
  else if(page==='screen') setupScreen();
  else setupStaff(user);
  onValue(ref(db,'.info/serverTimeOffset'),s=>{clockOffset=s.val()||0;});
  onValue(ref(db,'.info/connected'),s=>{
    connected=s.val();
    el('connection').textContent=connected ? (guest?'':'● 연결됨') : '재연결 중…';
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
    const source=guest?eventPath()+user.uid+'_'+control.gate:eventPath();
    unsubscribe=onValue(path(source),snapshot=>{
      summary=guest ? {entry:snapshot.val()} : summarize(snapshot.val());
      render();
    },error=>fail(error,guest?'입장 기록 조회':'집계 조회'));
  },error=>fail(error,'행사 상태 조회'));
}

async function start(){
  if(guest && el('retry'))el('retry').onclick=()=>location.reload();
  el('mode').textContent=rehearsal?'리허설':guest?'':'실전';
  auth=initializeAuth(app,{persistence:guest?browserLocalPersistence:browserSessionPersistence});
  db=getDatabase(app);
  if(local) {
    connectAuthEmulator(auth,'http://'+location.hostname+':9099',{disableWarnings:true});
    connectDatabaseEmulator(db,location.hostname,9000);
  }
  // Pause retries on a known outage. Resume immediately instead of waiting out backoff.
  if(page==='screen' || page==='admin'){
    window.addEventListener('offline',()=>goOffline(db));
    window.addEventListener('online',()=>goOnline(db));
    window.addEventListener('pageshow',()=>{if(navigator.onLine && !connected)goOnline(db);});
  }
  await auth.authStateReady();
  if(guest){
    if(!auth.currentUser)await signInAnonymously(auth);
    subscribe(auth.currentUser);
    return;
  }
  operatorLogin({auth,db,page,link,subscribe,fail,status});
}

function setupEntry(user) {
  const power=el('enter'),spin=el('spin');
  const reel=createReel(el('venue'),spin,place);
  const storageKey='give-groove.pick.'+room;
  const welcomeKey='give-groove.opened.'+room;
  let opened=false,lightingTimer;
  let key,choice,rolling=false,pending=false,loaded=false;
  const content=el('content');
  function readPick(){
    try{
      const saved=JSON.parse(localStorage.getItem(storageKey));
      if(saved?.id?.startsWith(user.uid+'/') && Number.isInteger(saved.pick) && venues[saved.pick])return saved;
    }catch{} // Storage may be unavailable in embedded QR browsers.
    return null;
  }
  function savePick(pick,done){
    receipt={id:key,pick,done};
    try{localStorage.setItem(storageKey,JSON.stringify(receipt));}catch{}
  }

  // A confirmed receipt can be painted before the database connects. It never
  // authorizes a write. Wait for the live round and entry before showing controls.
  let receipt=readPick();
  render=()=>{
    const id=control && [user.uid,control.round,control.gate].join('/');
    if(id!==key){
      key=id;
      clearTimeout(lightingTimer);
      lightingTimer=null;
      opened=false;
      try{opened=localStorage.getItem(welcomeKey)===key;}catch{}
      reel.stop();
      content.classList.remove('launch');
      rolling=pending=false;
      receipt=readPick();
      if(receipt && receipt.id!==key){
        receipt=null;
        try{localStorage.removeItem(storageKey);}catch{}
      }
      choice=receipt?.pick??null;
      status('');
    }
    const cached=!summary && receipt?.done;
    const entry=cached?receipt:summary?.entry;
    if(!entry && (!summary || !loaded)){
      content.hidden=true;
      return;
    }
    if(entry && rolling){reel.stop();rolling=false;}
    const complete=entry && !pending;
    const emptyPhase=lightingTimer?'lighting':opened?'start':'welcome';
    const phase=complete?'done':pending?'saving':rolling?'rolling':choice!=null?'ready':emptyPhase;
    const locked=!loaded || !summary || !canWrite() || rolling || pending || Boolean(entry);
    content.dataset.phase=phase;
    content.toggleAttribute('data-closed',Boolean(control?.closed));
    power.disabled=locked || phase==='lighting' || phase==='ready';
    power.setAttribute('aria-pressed',String(phase!=='welcome'));
    el('power-label').textContent=phase==='welcome'?'Enter':'On';
    spin.disabled=locked || (phase!=='start' && phase!=='ready');
    el('spin-label').textContent=rolling?'Spinning…':choice!=null?'Spin Again':'Spin';
    reel.allowLift(phase==='ready' && !locked,pending);
    if(complete){
      if(!cached && (!receipt?.done || receipt.pick!==entry.pick))savePick(entry.pick,true);
      reel.caption(entry.pick);
    }else if(loaded && !rolling){
      reel.show(choice);
    }

    let message='Spin to discover your building.',hint='버튼을 눌러 내 건물을 뽑아보세요.';
    if(complete){
      message='Added to the village!';
      hint='마을에 내 건물이 도착했어요.';
    }else if(pending){
      message='Look up at the village!';
      hint='마을 화면을 봐 주세요.';
    }else if(control?.closed){
      message='Entry is closed.';
      hint='입장이 마감됐어요.';
    }else if(phase==='welcome'){
      message='Enter to light the lantern.';
      hint='버튼을 눌러 랜턴을 켜보세요.';
    }else if(rolling){
      message='Finding your building…';
      hint='어떤 건물이 나올까요?';
    }else if(choice!=null){
      message='Swipe your building up to add it to the village, or spin again.';
      hint='건물을 위로 밀어 마을에 넣어주세요. 마을에 넣은 뒤에는 바꿀 수 없어요.';
    }
    el('instruction').textContent=message;
    el('hint').textContent=hint;
    content.hidden=false;
  };
  render();
  reel.ready.then(()=>{loaded=true;render();}).catch(error=>{
    if(content.dataset.phase!=='done')fail(error,'이미지');
  });
  power.onclick=()=>{
    if(power.disabled || power.hidden)return;
    // Power is local. Only lifting the chosen building records an entry.
    opened=!opened;
    reel.switchPower(opened);
    try{
      if(opened)localStorage.setItem(welcomeKey,key);
      else localStorage.removeItem(welcomeKey);
    }catch{}
    if(opened && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      lightingTimer=setTimeout(()=>{lightingTimer=null;render();},950);
    }
    render();
  };
  spin.onclick=()=>{
    if(spin.disabled)return;
    rolling=true;
    status('');
    render();
    reel.spin(pick=>{
      choice=pick;
      rolling=false;
      savePick(pick,false);
      render();
    });
  };
  async function place(){
    if(content.dataset.phase!=='ready' || !canWrite() || pending || choice==null)return;
    const target=path(eventPath()+user.uid+'_'+control.gate);
    const submitted=key;
    pending=true;
    status('');
    render();
    try{
      await set(target,{field:'guests',action:'join',value:1,pick:choice,at:serverTimestamp(),owner:user.uid});
      // A restored entry or another tab winning the write must not replay the launch.
      if(key===submitted)content.classList.add('launch');
    }catch(error){
      const existing=await once(target).catch(()=>null);
      if(!existing && key===submitted)fail(error);
    }finally{
      if(key===submitted){pending=false;render();}
    }
  }
}

async function record(field,value,action='add',target) {
  const events=eventPath();
  const dest=target?path(events+'undo_'+target):push(path(events));
  await set(dest,{field,value,action,owner:auth.currentUser.uid,at:serverTimestamp(),...(target?{target}:{})});
}

function setupStaff(user){
  const add=el('add'),undo=el('undo');
  let previous,lastRound;
  add.textContent=fields[page]+' +1'+units[page];
  render=()=>{
    const total=summary?.totals[page] || 0;
    el('total').textContent=total+units[page];
    previous=summary?.events.findLast(e=>e.field===page && (e.action==='set' || (e.owner===user.uid && e.action==='add' && e.value===1)));
    if(previous?.action==='set')previous=null;
    add.disabled=!summary || !canWrite();
    undo.disabled=add.disabled || !previous || !total || summary.undone.has(previous.id);
    if(lastRound!==control?.round || el('receipt').textContent==='행사가 마감됐어요.')el('receipt').textContent='';
    lastRound=control?.round;
    if(control?.closed)el('receipt').textContent='행사가 마감됐어요.';
  };
  add.onclick=()=>operation(async()=>{
    await record(page,1);
    el('receipt').textContent=fields[page]+' 1'+units[page]+' 기록 완료';
    await new Promise(resolve=>setTimeout(resolve,650));
  });
  undo.onclick=()=>{
    if(!previous || !confirm('내 직전 입력을 취소할까요?'))return;
    const target=previous.id;
    operation(async()=>{
      await record(page,-1,'undo',target);
      el('receipt').textContent='직전 입력을 취소했어요.';
    });
  };
}

function setupAdmin(user,role){
  if(role==='admin')teamManagement(db,user,link);
  else {
    for(const node of document.querySelectorAll('[data-admin]'))node.hidden=true;
    el('content').querySelector('h1').textContent='행사 관리 · 운영진';
  }
  document.querySelectorAll('[data-route]').forEach(a=>{a.href=link(a.dataset.route);});
  el('switch').href=rehearsal?'admin/':'admin/?mode=rehearsal';
  el('switch').textContent=rehearsal?'실전 열기':'리허설 열기';
  el('join-link').href=link('join/');
  el('qr').onclick=async()=>{
    await QRCode.toCanvas(el('code'),link('join/'),{width:720,margin:4,errorCorrectionLevel:'M'});
    el('download').href=el('code').toDataURL();
    el('download').download='give-groove-'+room+'.png';
    el('qr-modal').querySelector('h2').textContent=(rehearsal?'리허설':'실전')+' 입장 QR';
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
  el('close-event').onclick=()=>{
    const next=!control.closed;
    if(confirm(next?'집계를 마감할까요? QR 입장, 결제, 기부와 수치 수정이 모두 중단돼요.':'집계를 다시 열까요? 준비한 영상은 해제돼요.'))
      operation(()=>set(path('control'),{...control,closed:next}));
  };
  el('reset-event').onclick=()=>{
    if(confirm((rehearsal?'리허설':'실전 행사')+' 전체를 초기화할까요? 기존 기록을 보관하고 모든 수치를 0으로 되돌려요.')){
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
      age>=30000?'송출 응답 없음 · 마지막 '+time:!fresh?'송출 응답 지연 · 마지막 '+time:
      device.background?'송출 탭이 백그라운드에 있어요 · '+time:'● 송출 중 · '+time;
    el('waiting').hidden=Boolean(current && device.preview);
    el('preview').hidden=!el('waiting').hidden;
    el('preview').parentElement.classList.toggle('stale',!fresh);
    if(current && device.preview && el('preview').src!==device.preview)el('preview').src=device.preview;
    const closed=control?.closed;
    const preparing=current && device.preparing, watching=current && device.watching;
    const ready=current && device.ready;
    const locked=!fresh || !closed || busy || !summary;
    el('close-event').textContent=closed?'마감 해제':'집계 마감';
    el('close-event').disabled=!summary || !connected || busy || Boolean(closed && (preparing || watching));
    el('gate-label').textContent=closed?'집계 마감 완료':'집계 진행 중';
    el('gate-help').textContent=!closed?'마감하면 입장·결제·기부와 수치 수정이 멈춰요.':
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
  let wall,applied,previousRound,lastCommand,wasClosed,wakeLock,reportTimer;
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
      if(info.preparing)interval=1000;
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
    wall.sync(summary.totals,summary.picks,first,summary.events.at(-1),control.round,summary.joins,control.closed);
    previousRound=control.round;
    applied=summary;
    if(first)nextPreview=0;
    report();
  };
  frame.onload=async()=>{
    wall=await frame.contentWindow.villageWall;
    if(!wall)return;
    keepAwake();render();
  };
  frame.src='village/town/?wall=1';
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

// Read persisted identity inside the lock, including when two new tabs open at once.
const startup=guest && navigator.locks ? navigator.locks.request('gg-entry',start) : start();
startup.catch(error=>fail(error,guest?'익명 로그인':'운영 화면 연결'));
