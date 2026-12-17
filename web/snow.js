import {wallPoint,groundY} from './lookout.js';
export const duration=15000;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const tau=2*Math.PI;
const clamp=x=>Math.max(0,Math.min(1,x));

// Distant flakes land earlier in the picture. Larger, closer ones pass
// the camera. Every layer keeps moving at its own speed as the storm ends.
function townSnow(rand){
  const soft=document.createElement('canvas');
  soft.width=soft.height=32;
  const brush=soft.getContext('2d');
  const lens=brush.createRadialGradient(16,16,0,16,16,16);
  lens.addColorStop(0,'#f6fcff');lens.addColorStop(.52,'#f6fcffdd');lens.addColorStop(1,'#f6fcff00');
  brush.fillStyle=lens;brush.fillRect(0,0,32,32);
  const drift=Array.from({length:300},()=>{
    const z=rand()**1.35,depth=300+z*760;
    // Stagger the last landing rather than accelerating the whole sky at once.
    const y=rand(),end=duration-rand()*1900;
    const cycles=rand()<.55?2:3;
    return {x:rand(),y,phase:rand()*tau,end,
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
export function snowField(seed=String(Math.random())){
  // Both cameras use the same random stream for a given donation.
  let state=2166136261;
  for(const ch of seed)state=Math.imul(state^ch.charCodeAt(0),16777619);
  function rand(){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  }
  const flakes=[],drift=townSnow(rand);
  // Limit births, never remove an airborne flake to make room for a swipe.
  // At most 950 + 260/s * 4.95s flakes can be alive at once.
  const burst=950;
  let target,emitted=0,carry=0,budget=burst,refill=0;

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
  // A short look-ahead lets a finger move before filling the last point.
  // Advance the emitter by event time, independent of each device's FPS.
  function emitUntil(age){
    if(!target)return;
    while(emitted+4<=age){
      emitted+=4;
      if(reserve(1,emitted))spawn(target.x,target.y,emitted,false);
    }
  }
  function steer(x,y,at,drag){
    emitUntil(at);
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
    emitUntil(age-90);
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
  }
  function draw(canvas,age,project,blocked){
    const ctx=canvas.getContext('2d');
    const width=project?1600:1500,height=project?900:1000;
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    ctx.clearRect(0,0,width,height);
    if(!age)return;
    const fade=clamp((duration-age)/1200);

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
  return {steer,update,draw,get target(){return target;}};
}

export function snowOverlay(stage){
  const canvas=stage.ownerDocument.createElement('canvas');
  canvas.id='local-snow';canvas.width=1600;canvas.height=900;
  canvas.style.pointerEvents='none';stage.append(canvas);
  return canvas;
}
