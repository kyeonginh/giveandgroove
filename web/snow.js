import {wallPoint} from './lookout.js';
import {duration,snowEnd,strandLight,starLight} from '../docs/village/town/snow-timing.js';
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const tau=2*Math.PI;
const clamp=x=>Math.max(0,Math.min(1,x));

const colors=['#d0e6ff','#f4faff','#fff1cf','#ffdc9f'];
// Soft foreground flakes use the same small brushes in both cameras.
const brushes=colors.map(color=>{
  const c=document.createElement('canvas');c.width=c.height=48;
  const ctx=c.getContext('2d'),g=ctx.createRadialGradient(24,24,0,24,24,24);
  g.addColorStop(0,color);g.addColorStop(.32,color+'e0');
  g.addColorStop(.62,color+'63');g.addColorStop(1,color+'00');
  ctx.fillStyle=g;ctx.fillRect(0,0,48,48);
  return c;
});

// Work in the map's original 1600 x 900 coordinates. Only nearby fixtures
// can light a flake, even where two streets overlap in the oblique view.
function lightField(scene){
  if(!scene)return ()=>0;
  const [tx,ty]=scene.tree,top=scene.star[1];
  const cells=new Map();
  for(const lamp of scene.lamps||[]){
    const [x,y]=lamp.base;
    for(let u=Math.floor((x-66)/128);u<=Math.floor((x+66)/128);u++){
      for(let v=Math.floor((y-72)/128);v<=Math.floor((y+72)/128);v++){
        const key=u+32*v;
        if(!cells.has(key))cells.set(key,[]);
        cells.get(key).push(lamp);
      }
    }
  }
  return (x,y,z,strand,star)=>{
    let level=0;
    const near=cells.get(Math.floor(x/128)+32*Math.floor(z/128));
    if(near)for(const lamp of near){
      const [lx,ly]=lamp.bulb;
      const gain=1-((x-lx)/61)**2-((y-ly)/76)**2-((z-lamp.base[1])/72)**2;
      if(gain>0)level=Math.max(level,gain*scene.lampPower(lamp));
    }
    if(Math.abs(x-tx)<132 && Math.abs(z-ty)<155){
      const depth=((z-ty)/155)**2;
      const row=clamp((y-top)/(ty-top));
      const glow=1-((x-tx)/(87+row*45))**2-((y-top-(ty-top)*row)/85)**2-depth;
      const crown=1-((x-tx)/78)**2-((y-top+28)/78)**2-depth;
      level=Math.max(level,glow*strand,crown*star);
    }
    return level;
  };
}

// Sample distance as well as time so a fast swipe still paints a continuous trail.
// A flake keeps its own landing point, including after the finger moves away.
export function snowField(seed=String(Math.random()),scene){
  const warmth=lightField(scene);
  // Both cameras use the same random stream for a given donation.
  let state=2166136261;
  for(const ch of seed)state=Math.imul(state^ch.charCodeAt(0),16777619);
  function rand(){
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return state/4294967296;
  }
  const flakes=[];
  let target,lastTouch=-Infinity,carry=0;
  // Keep rapid taps and long swipes independent of continuous snowfall.
  function allowance(capacity,rate){
    let available=capacity,last=0;
    return (count,at)=>{
      available=Math.min(capacity,available+Math.max(0,at-last)*rate);
      last=at;
      const n=Math.min(count,Math.floor(available));
      available-=n;
      return n;
    };
  }
  const taps=allowance(250,.32),swipeExtra=allowance(360,.08);
  function spawn(x,y,at,alongPath){
    const weight=rand(),phase=rand()*tau;
    const dx=(rand()+rand()+rand()-1.5)*55,dy=(rand()+rand()-1)*38;
    const origin={x:x+dx/1500,y:y+dy/1000};
    const wall=wallPoint({x,y},dx,dy);
    const depth=clamp(wall.depth/900);
    const near=depth>.54 && weight>.925;
    const size=(1.55+weight*weight*2.8)*(.75+depth*.56);
    // Start each gust at different heights. Late flakes begin lower, keeping
    // their normal speed and distinct landing times even on the last tick.
    const full=4000+rand()*1200+(1-weight)*800;
    const life=Math.min(full*(1-(alongPath ? .59 : .2)*rand()),snowEnd-at-150-rand()*1100);
    const height=(254+rand()*155)*life/full;
    flakes.push({
      origin,wall,at,life,height,phase,near,size,
      sway:6+rand()*13,frequency:.94+rand()*.86,spin:.74+rand()*1.65,
      opacity:.48+.30*weight+.19*depth,
      worldX:800+(wall.x-.5)*1600/1.22
    });
  }
  // Each input packet creates a finite batch. A stationary finger sends
  // more samples while held. Losing a release packet cannot leave it snowing.
  function steer(x,y,at,drag){
    const prev=target,elapsed=at-lastTouch;
    target={x,y};lastTouch=at;
    if(!drag||!prev){
      const count=taps(125,at);
      for(let i=0;i<count;i++)spawn(x,y,at,true);
      carry=0;
      return;
    }
    const distance=Math.hypot((x-prev.x)*1500,(y-prev.y)*1000);
    // Emit 250 flakes per second while held, independent of the input rate.
    const count=carry+Math.max(0,Math.min(160,elapsed))*.25;
    carry=count%1;
    const base=Math.floor(count);
    // Keep a visible leading edge even when a quick swipe arrives in one packet.
    const total=base+swipeExtra(Math.max(0,Math.floor(distance/2.3)-base),at);
    const tip=distance>140?Math.min(72,Math.floor(total*.25)):0;
    for(let i=0;i<tip;i++)spawn(x,y,at,true);
    const n=total-tip;
    for(let i=0;i<n;i++){
      const k=(i+.5)/n;
      spawn(prev.x+(x-prev.x)*k,prev.y+(y-prev.y)*k,at,distance>4);
    }
  }
  function update(age){
    if(!flakes.length)return;
    const seconds=reduced.matches?0:age*.001;
    const strand=clamp(age/1050)*strandLight(age),star=clamp((age-1050)/550)*starLight(age);
    // Broad gusts travel through the scene. Each flake turns at its own rate.
    const wind=16*Math.sin(seconds*1.06)+7*Math.sin(seconds*.61+.6);
    let n=0;
    for(const f of flakes){
      const elapsed=age-f.at;
      if(elapsed>=f.life)continue;
      flakes[n++]=f;
      if(elapsed<0)continue;
      const p=elapsed/f.life,t=reduced.matches?0:elapsed*.001;
      const a=f.phase+t*f.frequency;
      const turn=f.phase+t*f.spin;
      const glide=1-p*p;
      const wave=wind+9*Math.sin(seconds*1.32+f.origin.y*4-f.origin.x*2);
      f.x=reduced.matches?0:glide*(wave+f.sway*Math.sin(a)+4*Math.cos(2.1*a));
      f.y=-f.height*(1-p)*(1+.047*p*Math.sin(a*1.6));
      const light=warmth(f.worldX+f.x/1.22,f.wall.depth+f.y/1.22,f.wall.depth,strand,star);
      f.tint=light>.78?3:light>.32?2:f.size<2.1?0:1;
      f.alpha=clamp(f.opacity+.33*light+.07*Math.sin(turn*2));
      f.radius=f.size*(.89+.12*Math.cos(turn)+.21*light);
      f.angle=turn;
    }
    flakes.length=n;
  }
  const layers=Array.from({length:12},()=>[]);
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
    const fade=clamp((duration-age)/250);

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
    for(const f of flakes){
      if(!f.radius)continue;
      const pos=project?f.wall:f.origin;
      const scale=project?1:f.wall.scale/1.22;
      const x=pos.x*width+f.x*scale,y=pos.y*height+f.y*scale;
      if(blocked?.(x,y,f.wall.depth))continue;
      const r=f.radius*scale;
      if(f.near){
        const radius=r*2.35;
        ctx.globalAlpha=f.alpha*.74;
        ctx.drawImage(brushes[f.tint],x-radius,y-radius,radius*2,radius*2);
      }else if(f.size>3.75){
        ctx.fillStyle=colors[f.tint];ctx.globalAlpha=f.alpha;
        ctx.beginPath();ctx.ellipse(x,y,r,r*.71,f.angle,0,tau);ctx.fill();
      }else{
        const band=f.alpha<.62?0:f.alpha<.82?1:2;
        layers[f.tint*3+band].push(x,y,r);
      }
    }
    // Batch the fine snow by colour and opacity.
    for(let i=0;i<layers.length;i++){
      const layer=layers[i];
      if(!layer.length)continue;
      ctx.fillStyle=colors[Math.floor(i/3)];
      ctx.globalAlpha=.52+.2*(i%3);ctx.beginPath();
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
