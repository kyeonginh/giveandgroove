// Match the phone's lift-off. No personal identifier is drawn on either screen.
export const launchDuration=800,fallDuration=670,settleDuration=870,arrivalDuration=fallDuration+1450;

export function arrivalHeight(age,y){
  if(age<fallDuration)return (y+30)*(1-(age/fallDuration)**2);
  return age<settleDuration?8*Math.sin(Math.PI*(age-fallDuration)/(settleDuration-fallDuration)):0;
}

function glint(ctx,x,y,r){
  ctx.beginPath();
  ctx.moveTo(x,y-r);
  for(const [dx,dy] of [[.14,-.16],[.72,0],[.14,.16],[0,1],[-.14,.16],[-.72,0],[-.14,-.16]]){
    ctx.lineTo(x+r*dx,y+r*dy);
  }
  ctx.closePath();ctx.fill();
}

// One impact clock drives the roof, the expanding ring and all of its sparks.
export function impactProgress(age,reduced){
  const start=reduced?0:fallDuration;
  return Math.min(1,Math.max(0,(age-start)/(arrivalDuration-start)));
}

export function drawArrival(ctx,[x,y],age,reduced){
  if((!reduced && age<fallDuration) || age>=arrivalDuration)return;
  const progress=impactProgress(age,reduced);
  const spread=reduced?.45:1-(1-progress)**3;
  ctx.save();ctx.translate(x,y);
  paintImpact(ctx,spread,1-progress);
  ctx.restore();
}

function paintImpact(ctx,spread,opacity){
  const fade=opacity**2;
  ctx.save();
  ctx.globalAlpha=fade;
  ctx.globalCompositeOperation='lighter';
  const glow=ctx.createRadialGradient(0,-10,0,0,-10,76);
  glow.addColorStop(0,'#ffda8130');
  glow.addColorStop(.42,'#ffb6436a');
  glow.addColorStop(1,'#ff982800');
  ctx.fillStyle=glow;
  ctx.fillRect(-76,-86,152,152);
  ctx.shadowColor='#ffb847';ctx.shadowBlur=10;
  const radius=26+55*spread;
  ctx.globalAlpha=opacity;
  ctx.beginPath();ctx.ellipse(0,0,radius,radius*.53,0,0,Math.PI*2);
  ctx.strokeStyle='#ffe3a5';ctx.lineWidth=3.2-2*spread;ctx.stroke();
  ctx.fillStyle='#fff0b8';
  for(let i=0;i<14;i++){
    const angle=i*2.4;
    const r=24+spread*(37+7*(i%4));
    glint(ctx,r*Math.cos(angle),-10+r*.68*Math.sin(angle)-spread*18,(5+i%5)*opacity);
  }
  ctx.restore();
}

// Put the fall and its single impact on small compositor layers. The village
// can keep its own walking cadence even when the 4K canvas is busy.
export function animateArrival(layer,at,position,zoom,manualDrop,paint,onLanding){
  const [x,y]=position;
  const size=208;
  const root=document.createElement('div');
  root.style.cssText=`position:absolute;left:${100*x/1600}%;top:${100*y/900}%;width:${100*size*zoom/1600}%;aspect-ratio:1;transform:translate(-50%,-50%)`;
  layer.append(root);
  function sprite(){
    const el=document.createElement('canvas');
    el.width=el.height=608;
    root.append(el);
    const brush=el.getContext('2d');
    brush.scale(el.width/size,el.height/size);
    brush.translate(size/2,size/2);
    return brush;
  }
  const house=sprite();
  let trail;
  if(!manualDrop){
    // Keep the streaks behind the shop and fade them out at first contact.
    trail=document.createElement('div');
    trail.className='arrival-trail';
    root.prepend(trail);
  }
  function refresh(){
    house.clearRect(-size/2,-size/2,size,size);
    house.save();paint(house);house.restore();
  }
  refresh();

  // The transform origin is the exact anchor used when the plot is painted.
  // Percentage translations follow fullscreen and display size changes.
  const initial=manualDrop?-manualDrop:-y/zoom-62;
  const move=(dy,scale)=>`translateY(${100*dy/size}%) scale(${scale})`;
  const duration=manualDrop?500:settleDuration;
  const frames=Array.from({length:21},(_,i)=>{
    const t=i/20;
    if(manualDrop)return {transform:move(initial*(1-t)**3,1),opacity:1};
    const dy=initial*(1-.2*t-.8*t*t);
    return {offset:t*fallDuration/duration,transform:move(dy,1.64-.64*t)};
  });
  if(!manualDrop){
    for(let i=1;i<=8;i++){
      const age=fallDuration+(settleDuration-fallDuration)*i/8;
      frames.push({offset:age/duration,transform:move(-arrivalHeight(age,0),1)});
    }
  }
  const delay=at-performance.now();
  if(manualDrop)house.canvas.style.opacity='0';
  const fall=house.canvas.animate(frames,{duration,delay,fill:manualDrop?'forwards':'both'});
  const streak=trail?.animate(frames.map(frame=>({
    ...frame,opacity:Math.min(1,Math.max(0,(fallDuration-frame.offset*duration)/80))
  })),{duration,delay,fill:'both'});
  fall.onfinish=onLanding;
  let impact;
  if(!manualDrop){
    const ring=sprite();
    paintImpact(ring,1,1);
    ring.canvas.style.opacity='0';
    ring.canvas.style.mixBlendMode='plus-lighter';
    impact=ring.canvas.animate(Array.from({length:21},(_,i)=>{
      const t=i/20;
      return {transform:'scale('+(1-.68*(1-t)**3)+')',opacity:(1-t)**2};
    }),{duration:arrivalDuration-fallDuration,delay:delay+fallDuration,fill:'forwards'});
    impact.onfinish=()=>{ring.canvas.remove();if(!root.childElementCount)root.remove();};
  }
  return {
    refresh,
    settle(){trail?.remove();house.canvas.remove();if(!root.childElementCount)root.remove();},
    cancel(){streak?.cancel();fall.cancel();impact?.cancel();root.remove();}
  };
}
