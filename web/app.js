import {initializeApp} from 'firebase/app';
import {initializeAuth, signInAnonymously, connectAuthEmulator,
  browserSessionPersistence, browserLocalPersistence} from 'firebase/auth';
import {getDatabase, ref, push, set, onValue, serverTimestamp, update, connectDatabaseEmulator} from 'firebase/database';
import {operatorLogin, teamManagement} from './accounts.js';
import QRCode from 'qrcode';
import {createReel,title} from './reel.js';
import {arrivalMark} from '../docs/village/town/arrival.js';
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
  el('content').hidden=false;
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
  await auth.authStateReady();
  if(guest){
    if(!auth.currentUser)await signInAnonymously(auth);
    subscribe(auth.currentUser);
    return;
  }
  operatorLogin({auth,db,page,link,subscribe,fail,status});
}

function setupEntry(user) {
  const spin=el('enter'),again=el('reroll'),place=el('place');
  const reel=createReel(el('venue'));
  const storageKey='give-groove.pick.'+room;
  let key,choice,rolling=false,pending=false,loaded=false;
  function restore(id){
    try{
      const saved=JSON.parse(localStorage.getItem(storageKey));
      if(saved?.id===id && Number.isInteger(saved.pick) && venues[saved.pick])return saved.pick;
    }catch{} // Storage may be unavailable in embedded QR browsers.
    return null;
  }

  render=()=>{
    const id=control && [user.uid,control.round,control.gate].join('/');
    if(id!==key){
      key=id;
      reel.stop();
      rolling=pending=false;
      choice=restore(id);
      status('');
    }
    const entry=summary?.entry;
    if(entry && rolling){reel.stop();rolling=false;}
    const complete=entry && !pending;
    const phase=complete?'done':pending?'saving':rolling?'rolling':choice!=null?'ready':'start';
    const locked=!loaded || !summary || !canWrite() || rolling || pending || Boolean(entry);
    el('content').dataset.phase=phase;
    spin.hidden=phase!=='start' && !rolling;
    place.hidden=phase!=='ready' && !pending;
    again.hidden=phase!=='ready';
    spin.disabled=again.disabled=place.disabled=locked;
    spin.textContent=rolling?'Spinning…':'Spin';
    place.textContent=pending?'Adding…':'Add to Village';
    if(loaded && !rolling)reel.show(entry?.pick??choice??undefined);

    let heading='',message='Spin to discover your building.',hint='버튼을 눌러 내 건물을 뽑아보세요.';
    if(complete){
      heading='✦ '+arrivalMark(user.uid+'_'+control.gate);
      message=title(entry.pick)+' · Added to the village';
      hint='마을 화면에서 같은 표시를 찾아보세요.';
    }else if(pending){
      heading=title(choice);
      message='Look up at the village!';
      hint='마을 화면을 봐 주세요.';
    }else if(control?.closed){
      message='Entry is closed.';
      hint='입장이 마감됐어요.';
    }else if(rolling){
      message='Finding your building…';
      hint='어떤 건물이 나올까요?';
    }else if(choice!=null){
      heading=title(choice);
      message='Add it to the village or spin again.';
      hint='마을에 넣은 뒤에는 바꿀 수 없어요.';
    }
    el('result').textContent=heading;
    el('instruction').textContent=message;
    el('hint').textContent=hint;
  };
  reel.ready.then(()=>{loaded=true;render();}).catch(error=>fail(error,'이미지'));
  spin.onclick=again.onclick=()=>{
    if(spin.disabled)return;
    rolling=true;
    status('');
    render();
    reel.spin(pick=>{
      choice=pick;
      rolling=false;
      try{localStorage.setItem(storageKey,JSON.stringify({id:key,pick}));}catch{}
      render();
    });
  };
  place.onclick=async()=>{
    if(place.disabled || place.hidden || choice==null)return;
    const target=path(eventPath()+user.uid+'_'+control.gate);
    const submitted=key;
    pending=true;
    status('');
    render();
    try{
      await set(target,{field:'guests',action:'join',value:1,pick:choice,at:serverTimestamp(),owner:user.uid});
    }catch(error){
      const existing=await once(target).catch(()=>null);
      if(!existing && key===submitted)fail(error);
    }finally{
      if(key===submitted){pending=false;render();}
    }
  };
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
  for(const [key,label] of Object.entries(fields)){
    const card=document.createElement('article');
    card.className='panel';
    card.innerHTML='<h2>'+label+'</h2><output id="'+key+'"></output><div class="buttons">'+
      '<button aria-label="'+label+' 감소">−</button><button aria-label="'+label+' 추가">＋</button><button>수정</button></div>';
    const [subtract,add,edit]=card.querySelectorAll('button');
    subtract.onclick=()=>operation(()=>record(key,-1));
    add.onclick=()=>operation(()=>record(key,1));
    edit.onclick=()=>{
      el('edit-title').textContent=label+' 수치 수정';
      const before=summary.totals[key];
      el('amount').value=before;
      el('edit').showModal();
      el('edit').querySelector('form').onsubmit=e=>{
        e.preventDefault();
        const value=el('amount').valueAsNumber;
        el('edit').close();
        if(before!==summary?.totals[key] || !canWrite()){status('집계가 바뀌었어요. 다시 확인해 주세요.');return;}
        if(value===before)return;
        operation(async()=>{
          if(key==='guests' && value===0){
            if(!confirm('입장을 초기화하고 모든 관객의 재입장을 허용할까요?'))return;
            const gate=push(path('rounds')).key;
            await update(path(''),{control:{...control,gate},[eventPath()+gate]:{
              owner:auth.currentUser.uid,at:serverTimestamp(),action:'set',field:key,value
            }});
          }else await record(key,value,'set');
        });
      };
    };
    el('stats').append(card);
  }
  el('close-event').onclick=()=>{
    const next=!control.closed;
    if(confirm(next?'현재 집계를 확정하고 입장과 입력을 마감할까요?':'행사 입력을 다시 열까요?'))
      operation(()=>set(path('control'),{...control,closed:next}));
  };
  el('reset-event').onclick=()=>{
    if(confirm((rehearsal?'리허설':'실전 행사')+' 전체를 초기화할까요? 기존 기록을 보관하고 모든 수치를 0으로 되돌려요.')){
      operation(()=>set(path('control'),{...initial,round:push(path('rounds')).key}));
    }
  };
  let device,lastSummary;
  const buttons=el('commands').querySelectorAll('button');
  function monitor(){
    const fresh=connected && device && device.round===control?.round && now()-device.at<12000;
    el('health').classList.toggle('off',!fresh);
    el('health').textContent=fresh?'● 송출 중 · '+new Date(device.at).toLocaleTimeString('ko-KR'):'송출 연결 대기';
    el('waiting').hidden=Boolean(fresh && device.preview);
    el('preview').hidden=!el('waiting').hidden;
    if(fresh && device.preview && el('preview').src!==device.preview)el('preview').src=device.preview;
    el('film-status').textContent=fresh?device.status:'';
    const [prepare,play,pause,stop]=buttons;
    prepare.textContent=device?.preparing?'준비 취소':'영상 미리 준비';
    prepare.disabled=!fresh || device.watching;
    play.disabled=!fresh || !device.ready || device.playing;
    pause.disabled=!fresh || !device.playing;
    stop.disabled=!fresh || !device.watching;
  }
  onValue(path('display'),s=>{device=s.val();monitor();},fail);
  setInterval(monitor,2500);
  buttons.forEach(button=>button.onclick=()=>operation(async()=>{
    await set(path('command'),{action:button.dataset.command,at:serverTimestamp(),device:device.id,round:control.round,id:push(path('command')).key});
  }));
  render=()=>{
    monitor();
    el('close-event').textContent=control?.closed?'마감 해제':'행사 마감';
    el('close-event').disabled=el('reset-event').disabled=!summary || busy || !connected;
    for(const key of Object.keys(fields)){
      const output=el(key);
      const value=summary?.totals[key] || 0;
      output.textContent=value+units[key];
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
  let wall,applied,previousRound,lastCommand;
  function report(){
    if(!connected || !wall || !summary)return;
    set(path('display'),{id,round:control.round,at:serverTimestamp(),...wall.report()}).catch(fail);
  }
  render=()=>{
    if(!wall || !summary || applied===summary)return;
    const first=previousRound!==control.round;
    wall.sync(summary.totals,summary.picks,first,summary.events.at(-1),control.round,summary.marks);
    previousRound=control.round;
    applied=summary;
    requestAnimationFrame(report);
  };
  frame.onload=async()=>{
    wall=await frame.contentWindow.villageWall;
    if(!wall)return;
    render();
    setInterval(report,3000);
  };
  frame.src='village/town/?wall=1';
  onValue(path('command'),snapshot=>{
    const command=snapshot.val();
    if(!command || !wall || !summary || command.id===lastCommand || command.device!==id ||
       command.round!==control.round || now()-command.at>12000)return;
    lastCommand=command.id;
    wall.command(command.action);
    report();
  },fail);
}

// Read persisted identity inside the lock, including when two new tabs open at once.
const startup=guest && navigator.locks ? navigator.locks.request('gg-entry',start) : start();
startup.catch(error=>fail(error,guest?'익명 로그인':'운영 화면 연결'));
