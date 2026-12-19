import {onValue,set} from 'firebase/database';
import {snowDepth} from './lookout.js';
import {duration,snowEnd} from '../docs/village/town/snow-timing.js';
import {snowField,snowOverlay} from './snow.js';

function stationGift(event){
  return event?.field==='gifts' && event.action==='add' && event.value===1 &&
    /^snow_[-_A-Za-z0-9]{20}$/.test(event.id);
}

export function villageEvent(summary,time){
  const last=summary.events.at(-1);
  // A payment or arrival may follow the lever before Screen receives its
  // first snapshot. Match the same gesture and clock as the snow overlay.
  const gift=summary.events.findLast(e=>e.field==='gifts');
  if(!stationGift(gift))return last;
  const age=Math.max(0,time-gift.at);
  return {...last,localSnow:true,snowAge:age};
}

// Store only the current gesture in the round. A late subscriber can replay
// the path directly to the current frame without adding any donation events.
export function snowSender({begin,online,fail}){
  let session,timer,pending;
  function stop(){
    clearTimeout(timer);
    session=pending=null;
  }
  function sample(){
    timer=null;
    if(!pending||!session)return;
    const {snow,x,y,at,drag}=pending;
    pending=null;
    const item=[at,x,y,Number(drag)].join(',')+';';
    if(session.trace.length+item.length>6000)return;
    session.trace+=item;
    session.last=performance.now();
    snow.steer(x/1000,y/1000,at,drag);
    const current=session;
    if(current.dest&&online()&&!current.failed){
      set(current.dest,{id:current.id,trace:current.trace}).catch(error=>{
        if(session!==current||current.failed||at>duration-500)return;
        current.failed=true;fail(error);
      });
    }
  }
  return {
    stop,
    begin(){
      const event=begin();
      if(!event)return;
      session={...event,trace:'',last:-Infinity};
      return event.id;
    },
    point(x,y,at,drag,snow){
      if(!session)return;
      pending={x:Math.round(x*1000),y:Math.round(y*1000),at:Math.floor(at),drag,snow};
      const wait=60-(performance.now()-session.last);
      if(!drag || wait<=0){clearTimeout(timer);sample();}
      else if(!timer)timer=setTimeout(sample,wait);
    }
  };
}

export function snowReceiver(stage,wall,{path,now}){
  const canvas=snowOverlay(stage),town=stage.ownerDocument.getElementById('town');
  canvas.hidden=true;
  let off,frame,active,mask,snow,processed,applied;
  function stop(){
    off?.();off=null;
    cancelAnimationFrame(frame);
    if(active)canvas.getContext('2d').clearRect(0,0,1600,900);
    active=mask=snow=applied=null;
    canvas.hidden=true;
  }
  function draw(){
    const age=Math.max(0,now()-active.at);
    if(age>=snowEnd){stop();return;}
    if(canvas.width!==town.width){
      canvas.width=town.width;canvas.height=town.height;
    }
    snow.update(age);
    snow.draw(canvas,age,true,mask);
    frame=requestAnimationFrame(draw);
  }
  function replay(packet){
    if(!active||packet?.id!==active.id||typeof packet.trace!=='string')return;
    const trace=packet.trace;
    if(trace.length>6000||!trace.startsWith(processed)||trace.length===processed.length)return;
    const samples=trace.slice(processed.length).split(';');
    for(const item of samples){
      if(!/^\d{1,5},\d{1,4},\d{1,4},[01]$/.test(item))continue;
      const [at,x,y,drag]=item.split(',').map(Number);
      if(at>=duration||x>1000||y>1000||at>now()-active.at+500)continue;
      snow.steer(x/1000,y/1000,at,drag);
    }
    processed=trace;
  }
  return (control,summary)=>{
    const event=summary.events.findLast(e=>e.field==='gifts');
    if(control.closed||!stationGift(event)||now()-event.at>=snowEnd){
      stop();return;
    }
    if(active?.id!==event.id||active.round!==control.round){
      stop();active={...event,round:control.round};snow=snowField(event.id,wall.treeLights);processed='';
      // No coordinates means no flakes. Tree lighting is independent.
      off=onValue(path('rounds/'+control.round+'/snow'),snapshot=>replay(snapshot.val()),
        error=>console.warn('Snow coordinates unavailable',error.code));
      canvas.hidden=false;
      frame=requestAnimationFrame(draw);
    }
    if(applied!==summary.picks.length){
      mask=snowDepth(wall.snowActors(),wall.treeLights.tree,'wall').wall;
      applied=summary.picks.length;
    }
  };
}
