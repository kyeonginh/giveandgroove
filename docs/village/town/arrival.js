// Match the phone's lift-off. No personal identifier is drawn on either screen.
export const launchDuration=800,fallDuration=670,settleDuration=870,arrivalDuration=3050;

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

export function drawArrival(ctx,[x,y],age,reduced){
  if((!reduced && age<fallDuration) || age>=arrivalDuration)return;
  const life=Math.min(1,(arrivalDuration-age)/600);
  const impact=reduced?1:Math.max(0,(age-fallDuration)/1000);
  ctx.save();
  ctx.translate(x,y);
  ctx.globalAlpha=life;
  ctx.globalCompositeOperation='lighter';
  const glow=ctx.createRadialGradient(0,-10,0,0,-10,56);
  glow.addColorStop(0,'#ffda8130');
  glow.addColorStop(.48,'#ffb6434d');
  glow.addColorStop(1,'#ff982800');
  ctx.fillStyle=glow;
  ctx.fillRect(-56,-66,112,112);
  ctx.shadowColor='#ffb847';ctx.shadowBlur=9;
  for(const offset of [0,.42]){
    const wave=reduced?0:(impact+offset)%1;
    ctx.globalAlpha=life*(1-wave)*.86;
    ctx.beginPath();ctx.ellipse(0,0,30+wave*20,16+wave*11,0,0,Math.PI*2);
    ctx.strokeStyle='#ffe3a5';ctx.lineWidth=1.8;ctx.stroke();
    if(!impact || reduced)break;
  }
  ctx.fillStyle='#fff0b8';
  for(let i=0;i<12;i++){
    const t=reduced?.3:(impact*1.25+i*.381)%1;
    const angle=i*2.4;
    const r=23+t*24;
    ctx.globalAlpha=life*Math.sin(t*Math.PI);
    glint(ctx,r*Math.cos(angle),-12+r*.7*Math.sin(angle)-t*10,3+i%4);
  }
  ctx.restore();
}
