import {wallPoint} from './lookout.js';
export const duration=15000;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const tau=2*Math.PI;
const clamp=x=>Math.max(0,Math.min(1,x));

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
  const flakes=[];
  // Limit births, never remove an airborne flake to make room for a swipe.
  // At most 950 + 260/s * 3.3s flakes can be alive at once.
  const burst=950;
  let target,lastTouch=-Infinity,carry=0,budget=burst,refill=0;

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
    const life=2200+rand()*700+(1-weight)*400;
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
  // Each input packet creates a finite batch. A stationary finger sends
  // more samples while held. Losing a release packet cannot leave it snowing.
  function steer(x,y,at,drag){
    const prev=target,elapsed=at-lastTouch;
    target={x,y};lastTouch=at;
    if(!drag||!prev){
      const count=reserve(210,at);
      for(let i=0;i<count;i++)spawn(x,y,at,true);
      carry=0;
      return;
    }
    const distance=Math.hypot((x-prev.x)*1500,(y-prev.y)*1000);
    const count=carry+Math.max(distance/2.3,Math.min(140,elapsed)/4);
    carry=count%1;
    // Keep a visible leading edge even when a quick swipe arrives in one packet.
    const total=reserve(Math.floor(count)+(distance>140?72:0),at);
    const tip=distance>140?Math.min(72,Math.floor(total*.25)):0;
    for(let i=0;i<tip;i++)spawn(x,y,at,true);
    const n=total-tip;
    for(let i=0;i<n;i++){
      const k=(i+.5)/n;
      spawn(prev.x+(x-prev.x)*k,prev.y+(y-prev.y)*k,at,distance>4);
    }
  }
  function update(age){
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
  const layers=Array.from({length:5},()=>[]);
  let wallDirty=false;
  function draw(canvas,age,project,blocked){
    // The wall is transparent between touches. Clear the final frame once.
    if(project){
      if(!wallDirty&&(!age||!flakes.length))return;
      wallDirty=Boolean(age&&flakes.length);
    }
    const ctx=canvas.getContext('2d');
    const width=project?1600:1500,height=project?900:1000;
    ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    ctx.clearRect(0,0,width,height);
    if(!age||!flakes.length)return;
    const fade=clamp((duration-age)/1200);

    // Only the person controlling the tablet needs a touch indicator.
    if(!project && age-lastTouch<130){
      ctx.save();
      ctx.translate(target.x*width,target.y*height);
      ctx.scale(1,.54);
      const frost=ctx.createRadialGradient(0,0,0,0,0,118);
      frost.addColorStop(0,'#e4f4ff56');frost.addColorStop(1,'#d4ebff00');
      ctx.globalAlpha=fade*clamp((130-age+lastTouch)/80);ctx.fillStyle=frost;ctx.fillRect(-118,-118,236,236);
      ctx.restore();
    }
    ctx.fillStyle='#f4fbff';
    for(const f of flakes){
      if(!f.radius)continue;
      const pos=project?f.wall:f.origin;
      const scale=project?1:f.wall.scale/1.22;
      const x=pos.x*width+f.x*scale,y=pos.y*height+f.y*scale;
      if(blocked?.(x,y,f.wall.depth))continue;
      layers[Math.round((f.opacity-.62)*10)].push(x,y,f.radius*scale);
    }
    // Batch circles by opacity to avoid thousands of separate canvas fills.
    for(let i=0;i<layers.length;i++){
      const layer=layers[i];
      if(!layer.length)continue;
      ctx.globalAlpha=Math.min(1,.62+.10*i);ctx.beginPath();
      for(let j=0;j<layer.length;j+=3){
        const x=layer[j],y=layer[j+1],r=layer[j+2];
        ctx.moveTo(x+r,y);ctx.arc(x,y,r,0,tau);
      }
      ctx.fill();layer.length=0;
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
