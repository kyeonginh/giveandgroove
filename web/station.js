import {bulbs,bulbBoost} from '../docs/village/town/tree-trimmings.js';
import {drawGiftStar} from '../docs/village/town/ending.js';
import {paintLookout,wallPoint,treeCamera} from './lookout.js';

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

// Three depths, with a few larger flakes crossing in front of the village.
function townSnow(){
  const drift=Array.from({length:245},()=>{
    const z=Math.random()**2;
    return {x:Math.random(),y:Math.random(),phase:Math.random()*tau,
      r:1.35+z*3.75,speed:.064+.067*z,opacity:.48+.42*z};
  });
  return (ctx,w,h,age,fade)=>{
    const t=reduced.matches?0:age/1000;
    const power=clamp(age/650)*fade;
    ctx.fillStyle='#f6fcff';
    for(const f of drift){
      const x=(f.x+t*.011+.017*Math.sin(f.phase+t*1.2)+1)%1;
      const y=(f.y+t*f.speed)%1;
      ctx.globalAlpha=power*f.opacity*clamp(Math.min(y,1-y)*14);
      ctx.beginPath();ctx.arc(x*w,y*h,f.r,0,tau);ctx.fill();
    }
    ctx.globalAlpha=1;
  };
}

// Sample distance as well as time so a fast swipe still paints a continuous trail.
// A flake keeps its own landing point, including after the finger moves away.
function snowField(){
  const flakes=[],drift=townSnow();
  let target,emitted=0,carry=0;
  const rand=Math.random;
  function spawn(x,y,at,alongPath){
    const depth=rand()**1.6;
    const life=3700+rand()*1600+(1-depth)*1150;
    const height=230+rand()*155;
    const p=alongPath?rand()*.74:rand()*.18;
    const origin={x,y};
    flakes.push({
      origin,wall:wallPoint(origin),at,life,height,p,
      dx:(rand()+rand()+rand()-1.5)*82,dy:(rand()+rand()-1)*56,
      size:1.65+depth*2.95,sway:5+rand()*14,phase:rand()*tau
    });
  }
  function steer(x,y,at,drag){
    const prev=target;
    target={x,y};
    if(!drag||!prev){
      // A separate tap starts locally, without drawing a line between taps.
      const seed=prev?125:230;
      for(let i=0;i<seed;i++)spawn(x,y,at,true);
      carry=0;
      emitted=at;
      return;
    }
    const distance=Math.hypot((x-prev.x)*1500,(y-prev.y)*1000);
    if(!distance)return;
    const spacing=2.3;
    for(let d=spacing-carry;d<=distance;d+=spacing){
      const k=d/distance;
      spawn(prev.x+(x-prev.x)*k,prev.y+(y-prev.y)*k,at,true);
    }
    carry=(carry+distance)%spacing;
  }
  function update(age){
    if(!target)return;
    // Reuse the storage and compute the drift once for both views.
    // Under very fast scribbling retire the oldest flakes first. Always
    // reserve room for the newest stroke instead of stalling the emitter.
    let n=0;
    for(let i=Math.max(0,flakes.length-1800);i<flakes.length;i++){
      const f=flakes[i];
      const elapsed=age-f.at;
      const progress=f.p+elapsed/f.life;
      if(progress>=1)continue;
      const t=(reduced.matches?0:elapsed)*.001;
      f.x=f.dx+f.sway*Math.sin(f.phase+t*1.38)+8*Math.sin(t*.9+f.origin.y*4);
      f.y=f.dy-f.height*(1-(reduced.matches?f.p:progress));
      f.alpha=clamp((1800-flakes.length+i)/300)*clamp(elapsed/190)*clamp((1-progress)*7)*(.49+.11*f.size);
      flakes[n++]=f;
    }
    flakes.length=n;
    // Bound catch-up after returning from a background tab.
    emitted=Math.max(emitted,age-100);
    while(emitted+5<=age){
      emitted+=5;
      spawn(target.x,target.y,emitted,false);
    }
  }
  function draw(canvas,age,project,lights){
    const ctx=canvas.getContext('2d'),{width,height}=canvas;
    ctx.clearRect(0,0,width,height);
    if(!age)return;
    const fade=clamp((duration-age)/1200);
    if(lights)illuminate(ctx,lights,age,fade,project);
    drift(ctx,width,height,age,fade);
    if(!target)return;
    const point=project?wallPoint(target):target;
    ctx.save();
    ctx.translate(point.x*width,point.y*height);
    ctx.scale(1,.54);
    const frost=ctx.createRadialGradient(0,0,0,0,0,118);
    frost.addColorStop(0,'#e4f4ff56');frost.addColorStop(1,'#d4ebff00');
    ctx.globalAlpha=fade;ctx.fillStyle=frost;ctx.fillRect(-118,-118,236,236);
    ctx.restore();
    ctx.fillStyle='#f4fbff';
    for(const f of flakes){
      if(!f.alpha)continue;
      const pos=project?f.wall:f.origin;
      ctx.globalAlpha=fade*f.alpha;
      ctx.beginPath();ctx.arc(pos.x*width+f.x,pos.y*height+f.y,f.size,0,tau);ctx.fill();
    }
    ctx.globalAlpha=1;
  }
  function reset(){flakes.length=0;target=null;carry=emitted=0;}
  return {steer,update,draw,reset,get target(){return target;}};
}

export function setupStation({submit}){
  const station=document.querySelector('.station'),tablet=station.parentElement;
  const view=el('lookout'),lever=el('lever'),zoom=el('zoom-pad');
  const snow=snowField();
  let overlay,wall,lights,gesture,start,frame,locked=true;
  const visible=()=>!tablet.hidden&&!locked;
  function refresh(){
    if(visible()&&wall?.lookout)paintLookout(el('scene'),wall.lookout());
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
