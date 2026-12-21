import {filmDuration} from './village/town/ending.js?v=34';

const seconds = filmDuration / 1000;
const storageKey = 'gg:ending:when-christmas-comes:cue:v1';
const defaultCue = 188.9; // Align the lift at 3:22.9 with the rising star.
const stamp = n => Math.floor(n/60)+':'+(n%60).toFixed(1).padStart(4,'0');
let context;

// The remote Admin command is not a user gesture on the Screen computer.
// Unlock on login, fullscreen or any other interaction within this tab.
function unlock(){
  context ??= new AudioContext();
  if(context.state !== 'running')return context.resume();
}
function prime(){
  try {unlock()?.catch(()=>{});}catch{}
}
for(const event of ['pointerdown','keydown','click'])document.addEventListener(event,prime,true);

async function decodeTrack(user){
  const headers = {'Authorization':'Bearer '+await user.getIdToken(),'X-Session-Uid':user.uid};
  const response = await fetch(new URL('ending-music',document.baseURI),{
    headers,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)
  });
  if(!response.ok)throw new Error('Music unavailable');
  const key = await crypto.subtle.importKey('raw',await response.arrayBuffer(),'AES-GCM',false,['decrypt']);
  const asset = await fetch(new URL('ending-v1.bin',document.baseURI),{
    redirect:'error',signal:AbortSignal.timeout(60000)
  });
  if(!asset.ok)throw new Error('Music unavailable');
  const data = await asset.arrayBuffer();
  const mp3 = await crypto.subtle.decrypt({name:'AES-GCM',iv:new Uint8Array(data,0,12)},key,new Uint8Array(data,12));
  const decoded = await context.decodeAudioData(mp3);
  if(decoded.duration < seconds)throw new Error('Track too short');
  return decoded;
}

export function setupMusic(user){
  const button = document.getElementById('music');
  const frame = document.querySelector('#wall, #display');
  if(!button || !frame || document.getElementById('music-panel'))return;
  const dialog = document.createElement('dialog');
  dialog.id = 'music-panel';
  dialog.setAttribute('aria-labelledby','music-title');
  dialog.innerHTML = `
    <h2 id="music-title" lang="en">When Christmas Comes</h2>
    <p lang="en">Mariah Carey &amp; John Legend</p>
    <div id="cue">
      <label for="offset">시작 지점 <output for="offset"></output></label>
      <input id="offset" type="range" min="0" max="260.2" step="0.1">
      <div><button id="earlier">−0.1초</button><button id="listen" disabled>25초 미리 듣기</button><button id="later">+0.1초</button></div>
    </div>
    <p id="music-notice" role="status"></p>
    <button class="primary" id="done">닫기</button>`;
  document.body.append(dialog);
  const get = selector => dialog.querySelector(selector);
  const offset = get('#offset'), notice = get('#music-notice'), listen = get('#listen');
  let buffer, loading, current, revision = 0, filmCue = null;
  let saved = true, failed = false, disposed = false;

  function displayCue(){
    get('output').textContent = stamp(+offset.value)+' – '+stamp(+offset.value+seconds);
    offset.setAttribute('aria-valuetext',stamp(+offset.value));
    get('#earlier').disabled = +offset.value<=0;
    get('#later').disabled = +offset.value>=+offset.max;
    const ready = !!buffer && context.state==='running';
    button.dataset.ready = String(ready);
    button.querySelector('span').textContent = failed ? '음악 재시도' :
      !buffer ? '음악 준비 중' : ready ? '엔딩 음악' : '소리 켜기';
    button.title = 'When Christmas Comes  '+get('output').textContent;
    listen.disabled = !buffer && !failed;
    if(!current)listen.textContent = failed ? '다시 시도' : '25초 미리 듣기';
    notice.textContent = failed ? '음악을 불러오지 못했어요. 다시 시도해 주세요.' :
      !saved ? '이 브라우저에 저장할 수 없어 이번 탭에서만 적용돼요.' :
      !buffer ? '음악을 준비하고 있어요.' : '시작 지점은 이 브라우저에 자동 저장돼요.';
  }
  function readCue(){
    let value;
    try {value=localStorage.getItem(storageKey);}catch{saved=false;}
    offset.value = value && Number.isFinite(+value) && +value>=0 && +value<=+offset.max ? value : defaultCue;
    displayCue();
  }
  function changeCue(){
    stop();
    try {localStorage.setItem(storageKey,offset.value);saved=true;}catch{saved=false;}
    displayCue();
  }
  function prepare(){
    if(loading || buffer || disposed)return loading;
    failed=false;
    context ??= new AudioContext();
    context.onstatechange=displayCue;
    displayCue();
    loading=decodeTrack(user).then(decoded=>{
      if(disposed)return;
      buffer=decoded;
      offset.max=String(Math.floor((buffer.duration-seconds)*10)/10);
    }).catch(()=>{failed=true;}).finally(()=>{
      loading=null;
      if(!disposed)displayCue();
    });
    return loading;
  }
  function stop(){
    revision++;
    if(current){
      current.stop();
      current.disconnect();
      current=null;
    }
    listen.textContent=failed?'다시 시도':'25초 미리 듣기';
  }
  async function play(elapsed, cue){
    stop();
    if(disposed || elapsed>=seconds)return;
    const ticket=revision, start=performance.now();
    try{
      await Promise.all([unlock(),prepare()]);
      if(ticket!==revision || !buffer)return;
      const position=elapsed+(performance.now()-start)/1000;
      if(position>=seconds)return;
      const source=context.createBufferSource(), gain=context.createGain();
      source.buffer=buffer;
      source.connect(gain).connect(context.destination);
      const now=context.currentTime, end=now+seconds-position;
      const level=10**(-4.5/20);
      gain.gain.setValueAtTime(level*Math.min(1,position/.55,(seconds-position)/3),now);
      if(position<.55)gain.gain.linearRampToValueAtTime(level,now+.55-position);
      if(position<seconds-3)gain.gain.setValueAtTime(level,end-3);
      gain.gain.linearRampToValueAtTime(0,end);
      source.onended=()=>{
        source.disconnect();
        gain.disconnect();
        if(current===source){current=null;displayCue();}
      };
      source.start(now,cue+position,seconds-position);
      current=source;
      if(dialog.open)listen.textContent='미리 듣기 정지';
    }catch{
      if(ticket===revision){failed=true;displayCue();}
    }
  }

  offset.oninput=changeCue;
  get('#earlier').onclick=()=>{offset.stepDown();changeCue();};
  get('#later').onclick=()=>{offset.stepUp();changeCue();};
  listen.onclick=()=>current ? stop() : !buffer ? prepare() : play(0,+offset.value);
  get('#done').onclick=()=>dialog.close();
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  dialog.addEventListener('close',()=>{if(!button.disabled)stop();});
  button.onclick=()=>{prepare();dialog.showModal();};
  button.disabled=false;
  window.addEventListener('storage',event=>{
    if(event.key!==storageKey && event.key!==null)return;
    if(dialog.open)stop();
    readCue();
  });
  frame.addEventListener('ending-transport',({detail})=>{
    button.disabled=detail.watching;
    if(dialog.open)dialog.close();
    // A cue change in another tab only affects the next film, never a resume.
    if(!detail.watching || detail.elapsed===0)filmCue=null;
    if(detail.playing)play(detail.elapsed,filmCue ??= +offset.value);
    else stop();
  });
  frame.addEventListener('load',()=>{stop();filmCue=null;button.disabled=false;});
  window.addEventListener('pagehide',stop);
  document.getElementById('logout').addEventListener('click',()=>{
    disposed=true;stop();buffer=null;
  });
  readCue();
  prepare();
}
