import {filmDuration} from './village/town/ending.js?v=34';

const seconds = filmDuration / 1000;
const button = document.getElementById('music');
const frame = document.querySelector('#wall, #display');
// Expired event links have already removed the screen.
if(button && frame)setupMusic();

function setupMusic(){
  const dialog = document.createElement('dialog');
  dialog.id = 'music-panel';
  dialog.setAttribute('aria-labelledby','music-title');
  dialog.innerHTML = `
    <h2 id="music-title">엔딩 음악</h2>
    <p>이 탭에서만 재생합니다. 새로고침하면 파일을 다시 선택해 주세요.</p>
    <input type="file" accept="audio/*,.mp3,.wav,.m4a" hidden>
    <button type="button" id="choose-track">음원 파일 선택</button>
    <p id="music-notice" role="status"></p>
    <div id="cue" hidden>
      <label for="offset">시작 지점 <output for="offset"></output></label>
      <input id="offset" type="range" min="0" step="0.1" value="0">
      <div><button id="listen">25초 미리 듣기</button><button id="remove-track">음악 해제</button></div>
    </div>
    <button class="primary" id="done">닫기</button>`;
  document.body.append(dialog);
  const get = selector => dialog.querySelector(selector);
  const file = get('[type=file]'), offset = get('#offset'), cue = get('#cue');
  const notice = get('#music-notice'), listen = get('#listen'), choose = get('#choose-track');
  let context, buffer, current, edited = false, revision = 0, selection = 0;
  const stamp = n => Math.floor(n/60)+':'+(n%60).toFixed(1).padStart(4,'0');

  function displayCue(){
    get('output').textContent = stamp(+offset.value)+' – '+stamp(+offset.value+seconds);
    offset.setAttribute('aria-valuetext',stamp(+offset.value));
    button.dataset.ready = String(!!buffer);
    button.querySelector('span').textContent = buffer ? '음악 준비됨' : '엔딩 음악';
    button.title = buffer ? choose.textContent+'  '+get('output').textContent : '이 기기에서 음원 선택';
  }
  function stop(){
    revision++;
    if(current){
      current.stop();
      current.disconnect();
      current = null;
    }
    listen.textContent = '25초 미리 듣기';
  }
  function unlock(){
    context ??= new AudioContext();
    return context.state === 'running' ? Promise.resolve() : context.resume();
  }
  function warn(){
    notice.textContent = '소리를 켤 수 없습니다. 미리 듣기를 다시 눌러 주세요.';
    button.querySelector('span').textContent = '음악 확인';
  }
  async function play(elapsed, audition=false){
    stop();
    if(!buffer || elapsed>=seconds)return;
    const ticket = revision, start = performance.now();
    try{
      await unlock();
      if(ticket!==revision)return;
      const position = elapsed + (performance.now()-start)/1000;
      if(position>=seconds)return;
      const source = context.createBufferSource(), gain = context.createGain();
      source.buffer = buffer;
      source.connect(gain).connect(context.destination);
      const now = context.currentTime, end = now+seconds-position;
      const level = 10**(-4.5/20);
      if(!edited){
        // Keep the original fade envelope when resuming inside either ramp.
        gain.gain.setValueAtTime(level*Math.min(1,position/.55,(seconds-position)/3),now);
        if(position<.55)gain.gain.linearRampToValueAtTime(level,now+.55-position);
        if(position<seconds-3)gain.gain.setValueAtTime(level,end-3);
        gain.gain.linearRampToValueAtTime(0,end);
      }
      source.onended = () => {
        source.disconnect();
        gain.disconnect();
        if(current===source){
          current=null;
          listen.textContent='25초 미리 듣기';
        }
      };
      source.start(now,+offset.value+position,seconds-position);
      current=source;
      if(audition){displayCue();listen.textContent='미리 듣기 정지';}
    }catch{warn();}
  }
  function clear(){
    selection++;
    stop();
    buffer=null;
    edited=false;
    choose.textContent='음원 파일 선택';
    choose.removeAttribute('title');
    offset.value='0';
    cue.hidden=true;
    notice.textContent='';
    displayCue();
  }
  choose.onclick = () => {
    try {unlock().catch(warn);}catch{warn();return;}
    stop();
    file.value='';
    file.click();
  };
  file.onchange = async() => {
    const track=file.files[0];
    if(!track)return;
    clear();
    const ticket=selection;
    notice.textContent='음원 확인 중…';
    try{
      const decoded=await context.decodeAudioData(await track.arrayBuffer());
      if(ticket!==selection)return;
      if(decoded.duration<seconds-.05){
        notice.textContent='25초 이상의 음원을 선택해 주세요.';
        return;
      }
      // The album version has a pickup before the lift at 3:22.9.
      // Align the lift with the star at 14 s. Other cuts start at zero.
      const duet = (track.size===11540185 || /when[ _-]+christmas[ _-]+comes/i.test(track.name))
        && Math.abs(decoded.duration-285.28)<.5;
      edited = /^Give-and-Groove-ending-25s/i.test(track.name) && Math.abs(decoded.duration-seconds)<.1;
      buffer=decoded;
      offset.max=String(Math.max(0,Math.floor((buffer.duration-seconds)*10)/10));
      offset.disabled=+offset.max===0;
      offset.value=duet?'188.9':'0';
      choose.textContent=duet || edited ? 'When Christmas Comes' : track.name;
      choose.title=track.name;
      cue.hidden=false;
      notice.textContent=duet || edited ? 'Mariah Carey & John Legend' : '';
      displayCue();
    }catch{
      if(ticket===selection)notice.textContent='재생할 수 없는 파일입니다. MP3 또는 WAV를 선택해 주세요.';
    }
  };
  offset.oninput = () => {stop();displayCue();};
  listen.onclick = () => current ? stop() : play(0,true);
  get('#remove-track').onclick = clear;
  get('#done').onclick = () => dialog.close();
  dialog.addEventListener('keydown',event=>event.stopPropagation());
  dialog.addEventListener('close',()=>{if(!button.disabled)stop();});
  button.onclick = () => dialog.showModal();
  button.disabled=false;
  frame.addEventListener('ending-transport',({detail})=>{
    button.disabled=detail.watching;
    if(dialog.open)dialog.close();
    if(detail.playing)play(detail.elapsed);
    else stop();
  });
  frame.addEventListener('load',()=>{stop();button.disabled=false;});
  window.addEventListener('pagehide',stop);
  document.getElementById('logout').addEventListener('click',clear);
}
