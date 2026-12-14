import {acceptEventLink} from '../docs/event-link.js';
import {venues} from '../docs/village/town/admissions.js';
import {setupEntry} from './entry.js';
import {fields,units,summarize} from './round.js';

const el=id=>document.getElementById(id);
const sample={guests:160,sales:125,gifts:55};
const limits={guests:400,sales:300,gifts:150};

function setupPhone(){
  const session=window.parent.previewSession;
  if(!session || session.phone.contentWindow!==window){
    location.replace(new URL('preview/',document.baseURI));
    return;
  }
  document.querySelector('.brand').removeAttribute('href');
  el('connection').textContent='';
  session.render=setupEntry({
    uid:'visitor',state:()=>session,canWrite:()=>true,
    status:message=>{el('status').textContent=message;},
    fail:()=>{el('status').textContent='이미지를 불러오지 못했어요. 새로고침해 주세요.';},
    submit:session.submit
  });
}

// Only this tab and its own phone share the sample log. Neither frame starts Firebase.
function setupStudio(){
  const display=el('display'),phone=el('phone');
  const screen=id=>display.contentDocument.getElementById(id);
  let wall,records=[],totals;
  const session=window.previewSession={
    phone,control:{round:'preview',gate:0,closed:false},summary:{entry:null},
    submit(pick){
      if(session.summary.entry)return false;
      session.summary.entry={pick};
      record('guests','join',1,pick);
      return true;
    }
  };
  function next(){
    session.control.gate++;
    session.summary.entry=null;
    session.render?.();
  }
  function render(first=false){
    const summary=summarize(records);
    totals=summary.totals;
    for(const field of Object.keys(fields)){
      el(field).value=totals[field];
      el(field+'-total').textContent=totals[field]+units[field];
      el(field+'-minus').disabled=!totals[field];
    }
    if(!wall)return;
    const event=summary.events.at(-1);
    wall.sync(totals,summary.picks,first,event,session.control.round,summary.joins);
    el('notice').textContent=first?'마을 전경':event.action==='join'?
      (totals.guests>limits.guests?'입장 완료! 마을이 가득 찼어요':venues[event.pick].name+' 도착!'):
      fields[event.field]+' '+totals[event.field]+units[event.field];
  }
  function stop(){
    if(wall && !screen('stop-ending').disabled)screen('stop-ending').click();
  }
  function record(field,action,value,pick){
    stop();
    records.push({field,action,value,pick,at:records.length});
    render();
  }
  function reset(values){
    stop();
    records=Object.keys(fields).map((field,at)=>({field,action:'set',value:values[field]??0,at}));
    next();
    render(true);
  }

  for(const [field,label] of Object.entries(fields)){
    const level=document.createElement('div');
    level.className='level';
    level.innerHTML=`<label for="${field}">${label}<output id="${field}-total" for="${field}"></output></label>
      <input id="${field}" type="range" min="0" max="${limits[field]}">
      <div class="stepper">
        <button id="${field}-minus" aria-label="${label} 1 감소">−</button>
        <button id="${field}-plus" aria-label="${label} 1 추가">+</button>
      </div>`;
    el('levels').append(level);
    el(field).oninput=()=>{el(field+'-total').textContent=el(field).value+units[field];};
    el(field).onchange=()=>record(field,'set',Number(el(field).value));
    el(field+'-plus').onclick=()=>record(field,'add',1);
    el(field+'-minus').onclick=()=>record(field,'add',-1);
  }
  el('reset').onclick=()=>reset({});
  el('sample').onclick=()=>reset(sample);
  el('next').onclick=next;
  function expand(open){
    display.parentElement.classList.toggle('large',open);
    el('expand').title=open?'스크린 축소':'스크린 확대';
    el('expand').setAttribute('aria-label',el('expand').title);
    el('expand').setAttribute('aria-expanded',String(open));
    document.body.style.overflow=open?'hidden':'';
  }
  el('expand').onclick=()=>expand(!display.parentElement.classList.contains('large'));
  window.onkeydown=e=>{if(e.key==='Escape')expand(false);};
  function updateFilm(){
    const playing=!screen('pause-ending').disabled;
    el('play').textContent=playing?'일시정지':screen('stop-ending').disabled?'엔딩 재생':'다시 재생';
    el('stop').disabled=screen('stop-ending').disabled;
    el('time').textContent=screen('ending-time').textContent+' / 0:48';
  }
  el('play').onclick=()=>screen(screen('pause-ending').disabled?'play-ending':'pause-ending').click();
  el('stop').onclick=stop;
  display.onload=async()=>{
    wall=await display.contentWindow.villageWall;
    if(!wall){
      el('notice').textContent='마을을 열 수 없어요. 새로고침해 주세요.';
      return;
    }
    display.contentWindow.addEventListener('keydown',window.onkeydown);
    const observer=new MutationObserver(updateFilm);
    observer.observe(screen('ending-time'),{childList:true});
    for(const id of ['pause-ending','stop-ending'])observer.observe(screen(id),{attributeFilter:['disabled']});
    updateFilm();
    el('play').disabled=false;
    render(true);
  };
  reset(sample);
  document.querySelector('main').hidden=false;
  display.src='village/town/?wall=1&preview=1';
  phone.src='enter/?preview=1';
}

if(acceptEventLink()){
  if(document.body.dataset.page==='join')setupPhone();
  else setupStudio();
}
