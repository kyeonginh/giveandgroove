import {setupStation} from './station.js';
import {acceptEventLink} from '../docs/event-link.js';
import {venues} from '../docs/village/town/admissions.js';
import {setupEntry} from './entry.js';
import {fields,units,summarize} from './round.js';

const el=id=>document.getElementById(id);
const limits={guests:400,sales:300,gifts:150};

function pairLogos(primary){
  const root=primary.ownerDocument;
  const pair=root.createElement('span');
  pair.className='event-logos';
  const star=root.createElement('span');
  star.setAttribute('aria-hidden','true');
  const logo=root.createElement('img');
  logo.className='partner-logo';
  logo.src='village/town/credits/kiss-and-ride.webp';
  logo.alt='Kiss & Ride';
  primary.replaceWith(pair);
  pair.append(primary,star,logo);
}

function setupPhone(session,root){
  const style=root.createElement('link');
  style.rel='stylesheet';
  style.href='preview/phone.css?v=2';
  root.head.append(style);
  pairLogos(root.querySelector('.brand img'));
  // Reuse the exact arrows from the controls. Keep the detailed instructions
  // and the receipt in the entry page's existing live region.
  const globe=root.querySelector('.globe-frame');
  for(const [action,text] of [['spin','Find your place.'],['send','Send it flying!']]){
    const cue=root.createElement('p');
    cue.className='entry-cue cue-'+action;
    cue.setAttribute('aria-hidden','true');
    cue.append(root.querySelector('#'+action+' svg').cloneNode(true),text);
    globe.before(cue);
  }

  const status=root.getElementById('status');
  session.render=setupEntry({
    root,uid:'visitor',state:()=>session,canWrite:()=>!session.phone.inert,
    status:message=>{status.textContent=message;},
    fail:()=>{
      status.textContent='Could not load the building. Please try again.';
      const retry=root.getElementById('retry');
      retry.hidden=false;
      retry.onclick=()=>root.location.reload();
    },
    submit:session.submit
  });
}

// Only this tab and its own phone share the sample log. Neither frame starts Firebase.
function setupStudio(){
  const display=el('display'),phone=el('phone');
  // Keep the entry page at phone resolution, including its fixed-size controls.
  const fitPhone=new ResizeObserver(([box])=>{
    phone.style.transform='scale('+box.contentRect.width/phone.width+')';
  });
  fitPhone.observe(phone.parentElement);
  const screen=id=>display.contentDocument.getElementById(id);
  let wall,records=[],totals,lastStatus;
  const station=setupStation({submit(){
    record('gifts','add',1,{localSnow:true});
  }});
  pairLogos(document.querySelector('.station-logo'));
  const session={
    phone,control:{round:'preview',gate:0,closed:false},summary:{entry:null},
    submit(pick){
      if(phone.inert || session.summary.entry)return false;
      session.summary.entry={pick};
      record('guests','join',1,{pick});
      return true;
    }
  };
  function next(){
    session.control.gate++;
    session.summary.entry=null;
    session.render?.();
  }
  function showLevel(field,value){
    const range=el(field);
    range.style.setProperty('--progress',100*range.value/range.max+'%');
    el(field+'-total').textContent=value+units[field];
  }
  function render(first=false){
    const summary=summarize(records);
    totals=summary.totals;
    for(const field of Object.keys(fields)){
      el(field).value=totals[field];
      showLevel(field,totals[field]);
      el(field+'-minus').disabled=!totals[field];
    }
    if(!wall)return;
    const event=summary.events.at(-1);
    wall.sync(totals,summary.picks,first,event,session.control.round,summary.joins);
    station.refresh();
    el('notice').textContent=first?'마을 전경':event.action==='join'?
      (totals.guests>limits.guests?'입장 완료! 마을이 가득 찼어요':venues[event.pick].name+' 도착!'):
      fields[event.field]+' '+totals[event.field]+units[event.field];
  }
  function record(field,action,value,details={}){
    if(field==='gifts'&&!details.localSnow)station.clear();
    records.push({field,action,value,...details,at:records.length});
    render();
  }
  function reset(){
    station.clear();
    records=[];
    next();
    render(true);
  }

  for(const [field,label] of Object.entries(fields)){
    const level=document.createElement('div');
    level.className='level';
    level.innerHTML=`<div class="reading"><label for="${field}">${label}</label><output id="${field}-total" for="${field}"></output></div>
      <div class="stepper">
        <button id="${field}-minus" aria-label="${label} 1 감소">−</button>
        <input id="${field}" type="range" min="0" max="${limits[field]}">
        <button id="${field}-plus" aria-label="${label} 1 추가">+</button>
      </div>`;
    el('levels').append(level);
    el(field).oninput=()=>showLevel(field,el(field).value);
    el(field).onchange=()=>record(field,'set',Number(el(field).value));
    el(field+'-plus').onclick=()=>record(field,'add',1);
    el(field+'-minus').onclick=()=>record(field,'add',-1);
  }
  el('reset').onclick=reset;
  el('next').onclick=next;
  function expand(open){
    display.parentElement.classList.toggle('large',open);
    el('expand').title=open?'스크린 축소':'스크린 확대';
    el('expand').setAttribute('aria-label',el('expand').title);
    el('expand').setAttribute('aria-expanded',String(open));
    document.body.style.overflow=open?'hidden':'';
  }
  el('expand').onclick=()=>expand(!display.parentElement.classList.contains('large'));
  window.onkeydown=e=>{if(e.key==='Escape'){expand(false);station.close();}};
  function updateFilm(){
    const {ready,preparing,watching,playing,status,progress}=wall.report();
    const locked=preparing || watching;
    station.lock(locked);
    if(phone.inert!==locked){
      phone.inert=locked;
      el('levels').inert=locked;
      el('reset').disabled=el('next').disabled=locked;
      if(!locked)session.render?.();
    }
    el('prepare').hidden=watching;
    el('prepare').textContent=preparing?'준비 취소':ready?'다시 준비':'엔딩 준비';
    el('prepare').classList.toggle('primary',!ready && !preparing);
    el('play').disabled=!ready;
    el('play').classList.toggle('primary',ready);
    el('play').textContent=playing?'일시정지':watching?'다시 재생':'엔딩 재생';
    el('stop').hidden=!watching;
    const time=watching?screen('ending-time').textContent:'0:00';
    el('time').textContent=preparing || (ready && !watching)
      ?progress+'%':time+' / 0:25';
    if(status!==lastStatus){
      el('notice').textContent=status;
      lastStatus=status;
    }
  }
  el('prepare').onclick=()=>wall.command('prepare');
  el('play').onclick=()=>wall.command(wall.report().playing?'pause':'play');
  el('stop').onclick=()=>wall.command('stop');
  display.onload=async()=>{
    wall=await display.contentWindow.villageWall;
    if(!wall){
      el('notice').textContent='마을을 열 수 없어요. 새로고침해 주세요.';
      return;
    }
    display.contentWindow.addEventListener('keydown',window.onkeydown);
    const observer=new MutationObserver(updateFilm);
    observer.observe(screen('prepare-status'),{childList:true,attributeFilter:['data-progress']});
    observer.observe(screen('stage'),{attributeFilter:['class']});
    observer.observe(screen('ending-time'),{childList:true});
    observer.observe(screen('play-ending'),{attributeFilter:['disabled']});
    station.attach(screen('stage'),wall);
    el('prepare').disabled=false;
    render(true);
  };
  reset();
  document.querySelector('main').hidden=false;
  display.src='village/town/?wall=1&preview=1&v=20';
  // Browser history can restore a previous menu navigation inside the phone.
  const entryURL=new URL('enter/?preview=1&v=16',document.baseURI).href;
  phone.addEventListener('entry-ready',()=>{
    setupPhone(session,phone.contentDocument);
  });
  phone.onload=()=>{
    if(phone.contentDocument?.querySelector('body.home')){
      session.render=null;
      phone.contentWindow.location.replace(entryURL);
    }
  };
  phone.src=entryURL;
}

if(acceptEventLink())setupStudio();
