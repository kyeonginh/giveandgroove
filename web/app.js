import {initializeApp} from 'firebase/app';
import {initializeAuth, signInAnonymously, signInWithEmailAndPassword, connectAuthEmulator,
  browserSessionPersistence, browserLocalPersistence, signOut} from 'firebase/auth';
import {getDatabase, ref, push, set, onValue, serverTimestamp, update, connectDatabaseEmulator} from 'firebase/database';
import QRCode from 'qrcode';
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

function subscribe(user) {
  el('content').hidden=false;
  if(guest) setupEntry(user);
  else if(page==='admin') setupAdmin();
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
  const login=el('login');
  async function authorize(user) {
    let role;
    try { role=await once(ref(db,'roles/'+user.uid)); }
    catch(error){
      login.hidden=false;
      fail(error,'계정 역할 조회');
      return;
    }
    const needed=page==='screen'?'display':page==='admin'?'admin':'staff';
    if(role!=='admin' && role!==needed){
      status('로그인은 됐지만 이 계정에는 '+(page==='admin'?'관리자':'운영')+' 권한이 없어요.');
      login.hidden=false;
      return;
    }
    login.hidden=true;
    el('logout').hidden=false;
    el('logout').onclick=async()=>{await signOut(auth);location.reload();};
    status('');
    subscribe(user);
  }
  login.onsubmit=async e=>{
    e.preventDefault();
    login.querySelector('button').disabled=true;
    try{
      const {user}=await signInWithEmailAndPassword(auth,el('email').value.trim(),el('password').value);
      await authorize(user);
    }catch(error){fail(error,'로그인');}
    finally{el('password').value='';login.querySelector('button').disabled=false;}
  };
  if(auth.currentUser)await authorize(auth.currentUser);
  else login.hidden=false;
}

function setupEntry(user) {
  const enter=el('enter'),canvas=el('venue'),ctx=canvas.getContext('2d');
  const images=['buildings','shop-details'].map(name=>{
    const image=new Image();
    image.src='village/town/layers/'+name+'.webp';
    return image;
  });
  ctx.imageSmoothingQuality='high';
  let loaded=false,rolling=false,pending=false;
  const randomPick=()=>Math.floor(Math.random()*venues.length);
  const opening=randomPick();
  function show(pick){
    const {src}=venues[pick];
    ctx.clearRect(0,0,192,192);
    for(const image of images)ctx.drawImage(image,src%20*96,Math.floor(src/20)*96,96,96,-20,-50,232,232);
  }
  render=()=>{
    const entry=summary?.entry;
    // An onValue callback can include an optimistic write before the server confirms it.
    const complete=entry && !rolling && !pending;
    enter.hidden=Boolean(complete);
    enter.disabled=!loaded || !canWrite() || !summary || pending || rolling || Boolean(entry);
    if(loaded && !rolling)show(complete?entry.pick:opening);
    el('result').textContent=complete ? venues[entry.pick].name : '';
    let message='마을 화면 앞에서 입장하기를 눌러 주세요.<br><small>Tap Enter in front of the village screen.</small>';
    if(complete)message='입장 완료! 마을에서 내 건물을 찾아보세요.<br><small>Welcome! Find your building in the village.</small>';
    else if(rolling || pending)message='내 건물을 뽑고 있어요…<br><small>Finding your building…</small>';
    else if(control?.closed)message='입장이 마감됐어요.<br><small>Entry is closed.</small>';
    el('instruction').innerHTML=message;
  };
  Promise.all(images.map(image=>image.decode())).then(()=>{loaded=true;render();}).catch(error=>fail(error,'이미지'));
  enter.onclick=async()=>{
    if(enter.disabled)return;
    const target=path(eventPath()+user.uid+'_'+control.gate);
    pending=true;rolling=true;status('');render();
    const spin=matchMedia('(prefers-reduced-motion: reduce)').matches?null:setInterval(()=>show(randomPick()),95);
    const delay=new Promise(resolve=>setTimeout(resolve,1150));
    try{
      await set(target,{field:'guests',action:'join',value:1,pick:randomPick(),at:serverTimestamp(),owner:user.uid});
    }catch(error){
      // The other tab may have won the one allowed write.
      const existing=await once(target).catch(()=>null);
      if(!existing)fail(error);
    }finally{
      pending=false;
      await delay;
      clearInterval(spin);rolling=false;render();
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

function setupAdmin(){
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
    wall.sync(summary.totals,summary.picks,first,summary.events.at(-1),control.round);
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
