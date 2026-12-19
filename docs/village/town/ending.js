export const filmDuration=25000, titleAt=21100;
const part=(p,a,b)=>Math.max(0,Math.min(1,(p-a)/(b-a)));
const smooth=p=>p*p*(3-2*p);
const mix=(a,b,t)=>a+(b-a)*t;

// One continuous aerial shot. All motion follows the playhead, including
// when seeking backwards or generating the movie faster than real time.
export function endingShot(ms,town,reduced){
  const cue=(start,end)=>smooth(part(ms,start,end));
  const lines=cue(3000,3230)*(1-cue(7050,10100));
  const strand=part(ms,12000,13900);
  const starAge=(ms-14000)/1000;
  const burst=cue(14000,reduced?14700:14300);
  const plazaLight=.46*cue(7000,12000)+.54*burst;
  const shade=(reduced?.43:.58)*cue(0,3000)*(1-cue(15100,18500));
  const flight=part(ms,14700,16000);
  const [sx,top]=town.star;
  const starX=sx+(reduced?0:58*flight*flight);
  const starY=top-11-(reduced?0:230*flight*flight);
  const push=reduced?0:cue(7000,12000)*(1-cue(14500,19000));
  const zoom=1.22+1.12*push;
  const focusX=mix(town.width/2,sx,push);
  const focusY=mix(town.height/2,(top+town.tree[1])/2-8,push);
  const glow=cue(15600,18600);
  const snow=(reduced?.25:1)*cue(16000,17400)*(1-cue(19500,21000));
  const curtain=cue(19600,20900);
  const credits=cue(20000,titleAt);
  return {yaw:0,strand,plazaLight,seconds:ms/1000,lines,starAge,burst,shade,flight,
    credits,zoom,reduced,focusX,focusY,starX,starY,glow,snow,curtain};
}

export function frameCamera(ctx,shot,w,h) {
  const {zoom,focusX,focusY}=shot;
  const dx=Math.max(w*(1-zoom),Math.min(0,w/2-focusX*zoom));
  const dy=Math.max(h*(1-zoom),Math.min(0,h/2-focusY*zoom));
  ctx.transform(zoom,0,0,zoom,dx,dy);
}

// The finale and live donations use the same folded brass topper and warm glass halo.
function drawTopper(ctx,atlas,yaw,size,radius){
  const halo=ctx.createRadialGradient(0,0,0,0,0,radius);
  for(const [p,c] of [[0,'#fff6d8'],[.19,'#ffedbfce'],[.48,'#ffc77663'],[.78,'#ffbb6321'],[1,'#ffbd6500']])halo.addColorStop(p,c);
  ctx.fillStyle=halo;ctx.fillRect(-radius,-radius,2*radius,2*radius);
  const frame=Math.round(15*yaw/.34),tile=atlas.width/4;
  ctx.drawImage(atlas,(frame%4)*tile,Math.floor(frame/4)*tile,tile,tile,-size/2,-size/2,size,size);
}

export function drawRisingStar(ctx,shot,atlas){
  const {burst,flight,starX,starY}=shot;
  if(!burst || flight>=1)return;
  ctx.save();ctx.translate(starX,starY);
  ctx.globalAlpha=smooth(part(burst,0,.55))*(1-smooth(part(flight,.83,1)));
  if(flight){
    ctx.save();ctx.rotate(.18);
    const length=115*smooth(part(flight,0,.55));
    const trail=ctx.createLinearGradient(0,0,0,length);
    trail.addColorStop(0,'#fff3cf');trail.addColorStop(.3,'#f3ca8ea6');trail.addColorStop(1,'#dda66700');
    ctx.fillStyle=trail;ctx.beginPath();ctx.moveTo(-2,0);ctx.quadraticCurveTo(-1,length*.57,0,length);
    ctx.quadraticCurveTo(1,length*.53,2,0);ctx.fill();ctx.restore();
  }
  const flare=shot.reduced?0:Math.sin(Math.PI*burst);
  const radius=32+38*flare;
  const size=44*(1-.46*flight)*(.84+.16*burst);
  drawTopper(ctx,atlas,shot.yaw,size,radius);
  ctx.restore();
}

// Small warm motes gather into the topper, then disappear as its glass lights.
export function drawStarKindling(ctx,shot){
  const t=part(shot.starAge,-1,.12);
  if(!t || t===1 || shot.reduced)return;
  ctx.save();ctx.translate(shot.starX,shot.starY);ctx.globalCompositeOperation='lighter';
  for(let i=0;i<16;i++){
    const u=part(t,(i%5)*.046,.73+(i%4)*.08);
    if(!u || u===1)continue;
    const left=1-smooth(u),a=i*2.39996+u*.8;
    const x=Math.cos(a)*(13+i%4*2)*left,y=(13+i%6*3)*left+Math.sin(a)*3*left;
    ctx.globalAlpha=.86*Math.sin(Math.PI*u);
    ctx.fillStyle='#fff1bc';ctx.beginPath();ctx.arc(x,y,.45+.5*u,0,2*Math.PI);ctx.fill();
  }
  ctx.restore();
}

export function shadeVillage(ctx,shot,shadeMask,outerMask){
  if(!shot.shade)return;
  ctx.save();
  const inner=shot.shade*(1-shot.plazaLight);
  ctx.globalAlpha=inner;ctx.drawImage(shadeMask,0,0);
  ctx.globalAlpha=(shot.shade-inner)/(1-inner);ctx.drawImage(outerMask,0,0);
  ctx.restore();
}

// Catch the light on the three upper tips of the folded brass star.
function tipGlint(ctx,x,y,phase){
  if(phase<=0 || phase>=1)return;
  const strength=Math.sin(Math.PI*phase)**2;
  ctx.save();
  ctx.translate(x,y);
  ctx.globalAlpha*=strength;
  ctx.globalCompositeOperation='lighter';
  const light=ctx.createRadialGradient(0,0,0,0,0,6);
  light.addColorStop(0,'#ffedbd');
  light.addColorStop(.35,'#ffc76188');
  light.addColorStop(1,'#ffaf3600');
  ctx.fillStyle=light;
  ctx.fillRect(-6,-6,12,12);
  ctx.restore();
}

export function drawGiftStar(ctx,town,atlas,age,brightness,reduced){
  const reveal=smooth(part(age,0,350));
  const rise=reduced?1:smooth(part(age,0,880));
  const hover=reduced?0:1.4*rise*Math.sin((age-880)*.0028);
  ctx.save();
  ctx.translate(town.star[0],town.star[1]-16-16*rise-hover);
  ctx.globalAlpha=reveal*brightness;
  ctx.scale(.8+.2*rise,.8+.2*rise);
  drawTopper(ctx,atlas,.17,44,39+hover);
  if(!reduced){
    tipGlint(ctx,-17,-6,(age-480)/740);
    tipGlint(ctx,0,-16,(age-1240)/950);
    tipGlint(ctx,17,-5,(age-2380)/800);
  }
  ctx.restore();
}
