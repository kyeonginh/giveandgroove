import {bulbs,bulbBoost} from '../docs/village/town/tree-trimmings.js';
import {drawGiftStar} from '../docs/village/town/ending.js';
import {paintLookout,wallPoint,treeCamera,snowDepth,groundY} from './lookout.js';

const clamp=x=>Math.max(0,Math.min(1,x));
const duration=15000;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const el=id=>document.getElementById(id);
const tau=2*Math.PI;

// The tablet has its own camera but shares the Screen's installed strand and star.
function illuminate(ctx,{tree,star,topper},age,fade,project){
  const [x,y]=tree,h=y-star[1];
  ctx.save();
  if(project){
    ctx.translate(800+(x-800)*1.22,450+(y-450)*1.22);ctx.scale(1.22,1.22);
  }else treeCamera(ctx,tree);
  ctx.globalCompositeOperation='lighter';
  const halo=ctx.createRadialGradient(0,0,0,0,0,10);
  halo.addColorStop(0,'#fff6d4');halo.addColorStop(.22,'#ffd282cd');
  halo.addColorStop(.52,'#ffac4944');halo.addColorStop(1,'#ffa94100');
  const sweep=reduced.matches?1:clamp(age/1050);
  for(const [i,p] of bulbs.entries()){
    if(p.x<p.z)continue;
    const light=bulbBoost(i,bulbs.length,sweep);
    if(!light)continue;
    const shimmer=reduced.matches?1:.86+.14*Math.sin(age*.003+i*2.4);
    ctx.globalAlpha=fade*light*shimmer*(.77+.16*Math.cos(i*1.6));
    ctx.save();
    ctx.translate((p.x+p.z)*h*.70,(-p.y+(p.x-p.z)*.20)*h);
    ctx.fillStyle=halo;ctx.fillRect(-10,-10,20,20);
    ctx.restore();
  }
  ctx.globalCompositeOperation='source-over';
  if(age>1050&&topper?.width)drawGiftStar(ctx,{star:[0,-h]},topper,age-1050,fade,reduced.matches);
  ctx.restore();
}

// Distant flakes land earlier in the picture. Larger, closer ones pass
// the camera. Every layer keeps moving at its own speed as the storm ends.
function townSnow(){
  const soft=document.createElement('canvas');
  soft.width=soft.height=32;
  const brush=soft.getContext('2d');
  const lens=brush.createRadialGradient(16,16,0,16,16,16);
  lens.addColorStop(0,'#f6fcff');lens.addColorStop(.52,'#f6fcffdd');lens.addColorStop(1,'#f6fcff00');
  brush.fillStyle=lens;brush.fillRect(0,0,32,32);
  const drift=Array.from({length:300},()=>{
    const z=Math.random()**1.35,depth=300+z*760;
    // Stagger the last landing rather than accelerating the whole sky at once.
    const y=Math.random(),end=duration-Math.random()*1900;
    const cycles=Math.random()<.55?2:3;
    return {x:Math.random(),y,phase:Math.random()*tau,end,
      depth,tablet:groundY(depth),wall:450+(depth-450)*1.22,
      r:1.2+z*z*3.65,speed:(cycles-y)/end,opacity:.44+.48*z};
  });
  return (ctx,w,h,age,blocked,project)=>{
    const t=reduced.matches?0:age/1000;
    ctx.fillStyle='#f6fcff';
    for(const f of drift){
      if(age>=f.end)continue;
      const x=w*((f.x+t*.011+.017*Math.sin(f.phase+t*1.2)+1)%1);
      const floor=Math.min(h+6,project?f.wall:f.tablet);
      const y=((f.y+t*1000*f.speed)%1)*floor;
      if(blocked?.(x,y,f.depth))continue;
      ctx.globalAlpha=f.opacity;
      if(f.depth>900){
        const r=f.r*1.45;
        ctx.drawImage(soft,x-r,y-r,2*r,2*r);
      }else{
        ctx.beginPath();ctx.arc(x,y,f.r,0,tau);ctx.fill();
      }
    }
    ctx.globalAlpha=1;
  };
}

// Sample distance as well as time so a fast swipe still paints a continuous trail.
// A flake keeps its own landing point, including after the finger moves away.
function snowField(){
  const flakes=[],drift=townSnow();
  // Limit births, never remove an airborne flake to make room for a swipe.
  // At most 950 + 260/s * 4.95s flakes can be alive at once.
  const burst=950;
  let masks,target,emitted=0,carry=0,budget=burst,refill=0;
  const rand=Math.random;
  function reserve(count,at){
    if(at>refill){
      budget=Math.min(burst,budget+(at-refill)*.26);
      refill=at;
    }
    const n=Math.min(count,Math.floor(budget));
    budget-=n;
    return n;
  }
  function spawn(x,y,at,alongPath){
    const weight=rand()**1.6;
    const life=3300+rand()*950+(1-weight)*700;
    // Late touches start closer to the ground so they can land within 15s.
    const settleTime=1850+rand()*1050;
    const height=(230+rand()*155)*clamp((duration-at)/settleTime);
    const p=alongPath?rand()*.74:rand()*.18;
    // Project each landing point independently so a single flurry can
    // straddle the tree, with some flakes in front and some behind.
    const dx=(rand()+rand()+rand()-1.5)*82,dy=(rand()+rand()-1)*56;
    const origin={x:x+dx/1500,y:y+dy/1000};
    const wall=wallPoint({x,y},dx,dy);
    const distance=clamp(wall.depth/900);
    flakes.push({
      origin,wall,at,life,height,p,settleTime:Math.min(settleTime,duration-at),
      size:(1.6+weight*2.8)*(.73+.56*distance),
      opacity:.62+.21*weight+.16*distance,
      sway:5+rand()*14,phase:rand()*tau
    });
  }
  function steer(x,y,at,drag){
    const prev=target;
    target={x,y};
    if(!drag||!prev){
      // A separate tap starts locally, without drawing a line between taps.
      const seed=reserve(prev?125:230,at);
      for(let i=0;i<seed;i++)spawn(x,y,at,true);
      carry=0;
      emitted=at;
      return;
    }
    const distance=Math.hypot((x-prev.x)*1500,(y-prev.y)*1000);
    if(!distance)return;
    // Distribute even a limited batch across the entire pointer segment.
    const count=carry+Math.max(distance/2.3,Math.min(100,at-emitted)/4);
    carry=count%1;
    emitted=at;
    const n=reserve(Math.floor(count),at);
    for(let i=0;i<n;i++){
      const k=(i+.5)/n;
      spawn(prev.x+(x-prev.x)*k,prev.y+(y-prev.y)*k,at,true);
    }
  }
  function update(age){
    if(!target)return;
    // Reuse the storage and compute the drift once for both views.
    let n=0;
    for(let i=0;i<flakes.length;i++){
      const f=flakes[i];
      const elapsed=age-f.at;
      if(elapsed<0){flakes[n++]=f;continue;}
      // Keep full contrast until contact. The last flakes drop into their
      // landing points instead of fading out together with the tree lights.
      const settle=clamp(1-(duration-age)/f.settleTime);
      const progress=f.p+elapsed/f.life+settle*settle;
      if(progress>=1)continue;
      const t=(reduced.matches?0:elapsed)*.001;
      const fall=reduced.matches?f.p:progress;
      const wind=reduced.matches?0:Math.sin(age*.0016+f.origin.y*5);
      f.x=f.sway*Math.sin(f.phase+t*1.38)+13*wind*(1-fall);
      f.y=-f.height*(1-fall)*(.88+.12*fall);
      f.radius=f.size*(.92+.08*Math.cos(f.phase+t*5));
      flakes[n++]=f;
    }
    flakes.length=n;
    // Bound catch-up after returning from a background tab.
    emitted=Math.max(emitted,age-100);
    while(emitted+4<=age){
      emitted+=4;
      if(reserve(1,emitted))spawn(target.x,target.y,emitted,false);
    }
  }
  function draw(canvas,age,project,lights){
    const ctx=canvas.getContext('2d'),{width,height}=canvas;
    ctx.clearRect(0,0,width,height);
    if(!age)return;
    const fade=clamp((duration-age)/1200);
    if(lights)illuminate(ctx,lights,age,fade,project);
    const blocked=project?masks?.wall:masks?.tablet;
    drift(ctx,width,height,age,blocked,project);
    if(!target)return;
    // Only the person controlling the tablet needs a touch indicator.
    if(!project){
      ctx.save();
      ctx.translate(target.x*width,target.y*height);
      ctx.scale(1,.54);
      const frost=ctx.createRadialGradient(0,0,0,0,0,118);
      frost.addColorStop(0,'#e4f4ff56');frost.addColorStop(1,'#d4ebff00');
      ctx.globalAlpha=fade;ctx.fillStyle=frost;ctx.fillRect(-118,-118,236,236);
      ctx.restore();
    }
    ctx.fillStyle='#f4fbff';
    for(const f of flakes){
      if(!f.radius)continue;
      const pos=project?f.wall:f.origin;
      const scale=project?1:f.wall.scale/1.22;
      const x=pos.x*width+f.x*scale,y=pos.y*height+f.y*scale;
      if(blocked?.(x,y,f.wall.depth))continue;
      ctx.globalAlpha=f.opacity;
      ctx.beginPath();ctx.arc(x,y,f.radius*scale,0,tau);ctx.fill();
    }
    ctx.globalAlpha=1;
  }
  function reset(){flakes.length=0;masks=target=null;carry=emitted=refill=0;budget=burst;}
  return {steer,update,draw,reset,get target(){return target;},
    setScene(actors,tree){masks=snowDepth(actors,tree);}
  };
}

export function setupStation({submit}){
  const station=document.querySelector('.station'),tablet=station.parentElement;
  const view=el('lookout'),lever=el('lever'),zoom=el('zoom-pad');
  const snow=snowField();
  let overlay,wall,lights,gesture,start,frame,locked=true;
  const visible=()=>!tablet.hidden&&!locked;
  function refresh(){
    if(!visible()||!wall?.lookout)return;
    const scene=wall.lookout();
    paintLookout(el('scene'),scene);
    if(start!=null)snow.setScene(scene.actors,wall.treeLights.tree);
  }
  function draw(age=0){
    snow.update(age);
    if(!tablet.hidden)snow.draw(view,age,false,lights);
    if(overlay)snow.draw(overlay,age,true);
  }
  const needle=el('needle');
  function travel(value,age=0){
    station.style.setProperty('--travel',value);
    // Wind continuously on the pull. On return each tooth drops, then settles
    // before the next second. Derive position from the same clock as the snow.
    let position=value;
    if(start!=null&&!reduced.matches){
      const phase=age%1000;
      const drop=clamp((phase-783)/84);
      const settle=clamp((phase-867)/133);
      const step=drop<1?1.19*drop*drop*(3-2*drop):
        1+.19*Math.cos(tau*settle)*(1-settle)**2;
      position=1-(Math.floor(age/1000)+step)*1000/duration;
    }
    needle.setAttribute('transform','rotate('+(120*position-60)+')');
  }
  function status(){
    const busy=start!=null;
    station.dataset.phase=locked?'locked':busy?'snow':'standby';
    station.classList.toggle('snowing',busy);
    lever.disabled=locked||busy;
    view.tabIndex=busy?0:-1;
    el('forecast').textContent=locked?(overlay?'엔딩 진행 중':'마을을 불러오는 중'):
      busy?'마을을 손가락으로 쓸어 주세요':'레버를 끝까지 내려 주세요';
  }
  function cancel(){
    gesture=null;station.classList.remove('pulling');
    if(start==null)travel(0);
  }
  function clear(){
    cancelAnimationFrame(frame);
    station.classList.remove('touched');
    start=null;snow.reset();cancel();draw();status();
  }
  function animate(now){
    const age=Math.max(0,now-start);
    if(age>=duration){clear();return;}
    travel(1-age/duration,age);draw(age);
    frame=requestAnimationFrame(animate);
  }
  function release(){
    if(!visible()||start!=null)return;
    start=performance.now();
    cancel();travel(1);status();
    lights=submit()===false?null:wall.treeLights;
    frame=requestAnimationFrame(animate);
  }
  function sprinkle(x,y,drag=false){
    if(!visible()||start==null)return;
    const at=performance.now()-start;
    if(at>=duration)return;
    if(!snow.target)station.classList.add('touched');
    snow.steer(x,y,at,drag);
  }
  function touch(e,drag){
    const box=view.getBoundingClientRect();
    sprinkle(clamp((e.clientX-box.left)/box.width),clamp((e.clientY-box.top)/box.height),drag);
  }
  view.onpointerdown=e=>{
    if(start==null||e.button!==0)return;
    e.preventDefault();view.setPointerCapture(e.pointerId);
    touch(e,false);
  };
  view.onpointermove=e=>{
    if(start==null||!view.hasPointerCapture(e.pointerId)||!(e.buttons&1))return;
    const samples=e.getCoalescedEvents?.();
    if(samples?.length)for(const sample of samples)touch(sample,true);
    else touch(e,true);
  };
  view.onkeydown=e=>{
    if(start==null)return;
    const offset={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],Enter:[0,0],' ':[0,0]}[e.key];
    if(!offset)return;
    e.preventDefault();
    const prev=snow.target;
    sprinkle(clamp((prev?.x??.5)+offset[0]*.08),clamp((prev?.y??.5)+offset[1]*.08));
  };
  lever.onpointerdown=e=>{
    if(!visible()||gesture||start!=null||e.button!==0||!e.isPrimary)return;
    e.preventDefault();lever.setPointerCapture(e.pointerId);
    gesture={id:e.pointerId,y:e.clientY,travel:lever.parentElement.getBoundingClientRect().height*.76};
    station.classList.add('pulling');
  };
  const progress=e=>clamp((e.clientY-gesture.y)/gesture.travel);
  lever.onpointermove=e=>{
    if(gesture?.id===e.pointerId)travel(progress(e));
  };
  lever.onpointerup=e=>{
    if(gesture?.id!==e.pointerId)return;
    if(progress(e)>=.92)release();else cancel();
  };
  lever.onlostpointercapture=lever.onpointercancel=e=>{
    if(gesture?.id===e.pointerId)cancel();
  };
  lever.onclick=e=>{if(e.detail===0&&!e.pointerType&&!gesture){release();view.focus({preventScroll:true});}};
  window.addEventListener('blur',cancel);
  window.addEventListener('resize',cancel);
  function expand(open){
    cancel();tablet.classList.toggle('large',open);
    zoom.setAttribute('aria-expanded',String(open));
    zoom.textContent=open?'축소':'확대';
    document.body.style.overflow=open?'hidden':'';
  }
  zoom.onclick=()=>expand(!tablet.classList.contains('large'));
  function select(donate){
    if(!donate&&tablet.classList.contains('large'))expand(false);
    document.querySelector('.desk').classList.toggle('donating',donate);
    document.querySelector('.handset').hidden=donate;
    tablet.hidden=!donate;
    el('entry-tab').setAttribute('aria-pressed',String(!donate));
    el('donate-tab').setAttribute('aria-pressed',String(donate));
    if(start==null)clear();
    refresh();
  }
  el('entry-tab').onclick=()=>select(false);
  el('donate-tab').onclick=()=>select(true);
  const params=new URLSearchParams(location.search);
  select(params.get('device')==='ipad');
  return {
    attach(stage,player){
      wall=player;
      overlay=stage.ownerDocument.createElement('canvas');
      overlay.id='local-snow';overlay.width=1600;overlay.height=900;
      overlay.style.pointerEvents='none';stage.append(overlay);
      locked=station.inert=false;status();
    },
    lock(value){
      if(value===locked)return;
      locked=station.inert=value;clear();
      if(!locked)refresh();
    },
    close:()=>expand(false),clear,refresh
  };
}
