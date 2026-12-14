// The phone and projector share a short visual cue, without displaying a Firebase UID.
export function arrivalMark(eventId){
  let hash=2166136261;
  for(const ch of eventId)hash=Math.imul(hash^ch.charCodeAt(0),16777619)>>>0;
  const letters='ABCDEFGHJKLMNPQRSTUVWXYZ';
  return letters[Math.floor(hash/100)%letters.length]+String(hash%100).padStart(2,'0');
}

export const arrivalDuration=4800;

// Let gravity accelerate the tile, then give the landing one short rebound.
export function arrivalHeight(age,y){
  const height=Math.min(156,y-126);
  if(age<490)return height*(1-(age/490)**2);
  return age<640?7*Math.sin(Math.PI*(age-490)/150):0;
}

function glint(ctx,x,y,r){
  ctx.beginPath();
  ctx.moveTo(x,y-r);
  for(const [dx,dy] of [[.14,-.16],[.72,0],[.14,.16],[0,1],[-.14,.16],[-.72,0],[-.14,-.16]]){
    ctx.lineTo(x+r*dx,y+r*dy);
  }
  ctx.closePath();ctx.fill();
}

export function drawArrival(ctx,[x,y],mark,age,reduced){
  if(age<0 || age>=arrivalDuration)return;
  const life=Math.min(1,(arrivalDuration-age)/600);
  const impact=reduced?1:Math.max(0,(age-490)/1000);
  const pulse=reduced?1:.69+.31*Math.cos(impact*7);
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

  // A compact pin stays over the assigned plot when several guests arrive.
  ctx.save();
  ctx.translate(x,y-56);
  ctx.globalAlpha=life*(reduced?1:Math.max(0,Math.min(1,(age-400)/190)));
  ctx.fillStyle='#132722';ctx.strokeStyle='#ffdc96';ctx.lineWidth=1.3;
  ctx.shadowColor='#160e08';ctx.shadowBlur=6;
  ctx.beginPath();ctx.roundRect(-32,-13,64,26,10);ctx.fill();ctx.stroke();
  ctx.shadowBlur=0;
  ctx.fillStyle='#ffe7a9';
  ctx.beginPath();ctx.moveTo(-5,13);ctx.lineTo(0,20);ctx.lineTo(5,13);ctx.fill();
  glint(ctx,-20,0,7*pulse);
  ctx.font='bold 15px system-ui,sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(mark,6,0);
  ctx.restore();
}
