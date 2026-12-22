import {altitude,starFlare} from './winter-sky.js?v=1';

// Album A starts at 3:08.9. The lift is at 3:22.9 and the refrain at 3:46.7.
export {drawSky,prepareSky} from './winter-sky.js?v=1';
export const filmDuration=46000, titleAt=40500;
const part=(p,a,b)=>Math.max(0,Math.min(1,(p-a)/(b-a)));
const smooth=p=>p*p*(3-2*p);
const mix=(a,b,t)=>a+(b-a)*t;

// The lane, the live plaza and the ascent share one clock, including seeks.
export const walkStart=650, walkEnd=walkStart+8000;
export function endingShot(ms,town,reduced){
  const cue=(start,end)=>smooth(part(ms,start,end));
  const walk=reduced?0:cue(walkStart,walkStart+650)*(1-cue(walkEnd-950,walkEnd));
  const lines=cue(3000,3230)*(1-cue(7050,10100));
  const strand=part(ms,12000,13900);
  const starAge=(ms-14000)/1000;
  const burst=cue(14000,reduced?14700:14300);
  const plazaLight=.46*cue(5500,10600)+.54*burst;
  const shade=(reduced?.43:.58)*cue(0,3000)*(1-cue(15500,19300));
  const flight=part(ms,14200,37800);
  const lift=reduced?0:Math.min(town.height,altitude(ms/1000));
  const [sx,top]=town.star;
  // Move the camera back in depth until the last roof leaves the frame.
  // Projecting distance (1/z) keeps the far end of the move gentle.
  const retreat=reduced?0:cue(14300,23000);
  const push=reduced?0:cue(5500,10600)*(1-retreat);
  const closeZoom=2.34;
  const zoom=retreat?1/mix(1/closeZoom,1,retreat):mix(1.22,closeZoom,push);
  const focusX=mix(town.width/2,sx,push);
  const origin=(top+town.tree[1])/2-8;
  const focusY=mix(town.height/2,origin,push);
  // Frame the topper independently from the pullback. Keep the first lift
  // visible even while the camera starts looking up through the snow.
  const rise=(town.height/2+(top-11-origin)*closeZoom-104)*(.37*flight+.63*smooth(flight));
  // Under reduced motion, crossfade between two static star positions.
  const fixedSky=reduced && ms>=22000;
  const starX=reduced?(fixedSky?town.width/2:sx):focusX+96*Math.sin(Math.PI*flight)**2/zoom;
  const starY=reduced?(fixedSky?focusY+(104-focusY)/zoom:top-11):focusY+((top-11-origin)*closeZoom-lift-rise)/zoom;
  const glow=cue(15500,19300);
  const snow=(reduced?.25:1)*cue(15400,16900)*(1-cue(21200,22900));
  const curtain=cue(34300,37700);
  const credits=cue(37400,38200);
  return {yaw:0,walk,lift,strand,plazaLight,seconds:ms/1000,lines,starAge,burst,shade,flight,
    credits,summary:cue(38600,39600),zoom,reduced,focusX,focusY,starX,starY,glow,snow,curtain};
}

export function frameCamera(ctx,shot,w,h) {
  const {zoom,focusX,focusY}=shot;
  const dx=Math.max(w*(1-zoom),Math.min(0,w/2-focusX*zoom));
  const dy=Math.max(h*(1-zoom),Math.min(0,h/2-focusY*zoom));
  ctx.transform(zoom,0,0,zoom,dx,dy+shot.lift);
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
  if(!burst)return;
  ctx.save();ctx.translate(starX,starY);
  ctx.globalAlpha=smooth(part(burst,0,.55));
  if(shot.reduced)ctx.globalAlpha*=smooth(part(Math.abs(shot.seconds-22),0,1.2));
  if(flight>.04 && flight<.96 && !shot.reduced){
    ctx.save();ctx.rotate(.34*Math.cos(Math.PI*flight));
    const length=80*smooth(part(flight,.04,.44))*(1-smooth(part(flight,.64,.96)));
    const trail=ctx.createLinearGradient(0,0,0,length);
    trail.addColorStop(0,'#fff3cfa6');trail.addColorStop(.38,'#f3ca8e46');trail.addColorStop(1,'#dda66700');
    ctx.fillStyle=trail;ctx.beginPath();ctx.moveTo(-5,0);
    ctx.quadraticCurveTo(-1,length*.43,0,length);
    ctx.quadraticCurveTo(1,length*.43,5,0);ctx.fill();ctx.restore();
  }
  const flare=shot.reduced?0:Math.sin(Math.PI*burst);
  const radius=32+38*flare+46*smooth(flight);
  const size=44*(1-.26*Math.sin(Math.PI*flight)+.14*flight)*(.84+.16*burst);
  drawTopper(ctx,atlas,shot.yaw,size,radius);
  starFlare(ctx,shot);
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
