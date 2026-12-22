import {filmDuration} from './village/town/ending.js?v=35';

const seconds = filmDuration / 1000;
const listenLabel = seconds+'초 미리 듣기';
const storageKey = 'gg:ending:when-christmas-comes:cue:v1';
const defaultCue = 188.9; // Align the lift at 3:22.9 with the rising star.
const stamp = n => Math.floor(n/60)+':'+(n%60).toFixed(1).padStart(4,'0');
const level = 10**(-4.5/20);
let context;

// Keep the iOS audio session on the media output even with the ringer muted.
function playbackSession(){
  try{
    if(navigator.audioSession && navigator.audioSession.type!=='playback'){
      navigator.audioSession.type='playback';
    }
  }catch{}
}


// The remote Admin command is not a user gesture on the Screen computer.
// Unlock on login, fullscreen or any other interaction within this tab.
function unlock(){
  playbackSession();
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

// Give the native player only the selected interval. Bake in the same fades
// as the live transport, including on iOS where media.volume is read-only.
function auditionClip(buffer,cue){
  const rate=buffer.sampleRate;
  const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  const frames=Math.round(rate*seconds);
  const start=Math.min(Math.round(cue*rate),buffer.length-frames);
  const stride=channels.length*2;
  const data=new ArrayBuffer(44+frames*stride);
  const view=new DataView(data);
  const tag=(pos,text)=>new Uint8Array(data,pos,text.length).set(new TextEncoder().encode(text));
  tag(0,'RIFF');
  view.setUint32(4,data.byteLength-8,true);
  tag(8,'WAVEfmt ');
  view.setUint32(16,16,true);
  view.setUint16(20,1,true);
  view.setUint16(22,channels.length,true);
  view.setUint32(24,rate,true);
  view.setUint32(28,rate*stride,true);
  view.setUint16(32,stride,true);
  view.setUint16(34,16,true);
  tag(36,'data');
  view.setUint32(40,data.byteLength-44,true);
  for(let i=0,pos=44;i<frames;i++){
    const gain=32767*level*Math.min(1,i/(rate*.55),(frames-i)/(rate*3));
    for(let c=0;c<channels.length;c++,pos+=2){
      view.setInt16(pos,Math.min(32767,Math.max(-32768,channels[c][start+i]*gain)),true);
    }
  }
  return new Blob([data],{type:'audio/wav'});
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
      <input id="offset" type="range" min="0" max="${285.2-seconds}" step="0.1">
      <div><button id="earlier">−0.1초</button><button id="listen" disabled>${listenLabel}</button><button id="later">+0.1초</button></div>
    </div>
    <div id="music-progress" hidden>
      <progress aria-label="미리 듣기 진행 시간" value="0" max="${seconds}"></progress>
      <span>0:00 / 0:${seconds}</span>
    </div>
    <p id="music-notice" role="status"></p>
    <button class="primary" id="done">닫기</button>`;
  document.body.append(dialog);
  const get = selector => dialog.querySelector(selector);
  const offset = get('#offset'), notice = get('#music-notice'), listen = get('#listen');
  const progress=get('#music-progress');
  let audition, buffer, loading, current, revision = 0, filmCue = null;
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
    if(audition)return;
    if(!current)listen.textContent = failed ? '다시 시도' : listenLabel;
    notice.textContent = failed ? '음악을 불러오지 못했어요. 다시 시도해 주세요.' :
      !saved ? '이 브라우저에 저장할 수 없어 이번 탭에서만 적용돼요.' :
      !buffer ? '음악을 준비하고 있어요.' : '시작 지점은 이 브라우저에 자동 저장돼요.';
  }
  function readCue(){
    let value;
    try {value=localStorage.getItem(storageKey);}catch{saved=false;}
    offset.value = value && Number.isFinite(+value) && +value>=0 ? Math.min(+value,+offset.max) : defaultCue;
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
    if(audition){
      const {audio,url,timer}=audition;
      audition=null;
      clearTimeout(timer);
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
      audio.remove();
      URL.revokeObjectURL(url);
      progress.hidden=true;
      displayCue();
    }
    if(current){
      current.stop();
      current.disconnect();
      current=null;
    }
    listen.textContent=failed?'다시 시도':listenLabel;
  }
  function auditionCue(){
    stop();
    playbackSession();
    const audio=document.createElement('audio');
    const url=URL.createObjectURL(auditionClip(buffer,+offset.value));
    const active=audition={audio,url};
    const error=()=>{
      if(audition!==active)return;
      stop();
      notice.textContent='소리를 재생하지 못했어요. 브라우저의 소리 권한을 확인해 주세요.';
    };
    audio.onended=()=>{if(audition===active)stop();};
    audio.onerror=error;
    audio.ontimeupdate=()=>{
      if(audition!==active || !audio.currentTime)return;
      clearTimeout(active.timer);
      get('progress').value=audio.currentTime;
      get('#music-progress span').textContent='0:'+String(Math.floor(audio.currentTime)).padStart(2,'0')+' / 0:'+seconds;
      progress.hidden=false;
      listen.textContent='미리 듣기 정지';
      notice.textContent='소리가 안 들리면 탭 음소거와 출력 장치를 확인해 주세요.';
    };
    dialog.append(audio);
    audio.src=url;
    audio.muted=false;
    listen.textContent='재생 준비 중';
    notice.textContent='';
    active.timer=setTimeout(error,5000);
    // Call play directly in the trusted click, before any asynchronous work.
    audio.play().catch(error);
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
    }catch{
      if(ticket===revision){failed=true;displayCue();}
    }
  }

  offset.oninput=changeCue;
  get('#earlier').onclick=()=>{offset.stepDown();changeCue();};
  get('#later').onclick=()=>{offset.stepUp();changeCue();};
  listen.onclick=()=>audition ? stop() : !buffer ? prepare() : auditionCue();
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
