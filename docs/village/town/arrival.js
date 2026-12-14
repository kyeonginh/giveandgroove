// Match the phone's lift-off. No personal identifier is drawn on either screen.
export const launchDuration=800,fallDuration=670,settleDuration=870,arrivalDuration=fallDuration+1450;

export function drawFlying(ctx,strip,pick,[x,y],age){
  const t=age/fallDuration;
  const matrix=ctx.getTransform();
  const start=-matrix.f/matrix.d-62, end=y-11;
  const center=start+(end-start)*(.2*t+.8*t*t);
  const size=112-58*t,cell=strip.naturalWidth/8;
  ctx.save();
  ctx.translate(x,center);
  const trail=ctx.createLinearGradient(0,-130,0,0);
  trail.addColorStop(0,'#ffc66800');trail.addColorStop(1,'#ffdfa5cf');
  ctx.fillStyle=trail;
  for(const dx of [-12,0,12])ctx.fillRect(dx-1,-130,2,118);
  ctx.shadowColor='#ffce73';ctx.shadowBlur=15;
  ctx.drawImage(strip,pick%8*cell,Math.floor(pick/8)*cell,cell,cell,-size/2,-size/2,size,size);
  ctx.restore();
}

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
  const fade=(1-progress)**2;
  ctx.save();
  ctx.translate(x,y);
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
  ctx.globalAlpha=1-progress;
  ctx.beginPath();ctx.ellipse(0,0,radius,radius*.53,0,0,Math.PI*2);
  ctx.strokeStyle='#ffe3a5';ctx.lineWidth=3.2-2*spread;ctx.stroke();
  ctx.fillStyle='#fff0b8';
  for(let i=0;i<14;i++){
    const angle=i*2.4;
    const r=24+spread*(37+7*(i%4));
    glint(ctx,r*Math.cos(angle),-10+r*.68*Math.sin(angle)-spread*18,(5+i%5)*(1-progress));
  }
  ctx.restore();
}
