export const filmDuration=25000, titleAt=21100;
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
  const shade=(reduced?.43:.58)*cue(0,3000)*(1-cue(15100,18500));
  const flight=part(ms,14700,19800);
  const lift=reduced?0:town.height*smooth(part(flight,.28,.96));
  const [sx,top]=town.star;
  const push=reduced?0:cue(5500,10600)*(1-cue(14500,19000));
  const zoom=1.22+1.12*push;
  // Track the star while the town recedes, then release it beyond the frame.
  const starX=sx+(reduced?0:190*flight**2);
  const starY=top-11-(reduced?0:(lift+335*flight**4)/zoom);
  const focusX=mix(town.width/2,sx,push);
  const focusY=mix(town.height/2,(top+town.tree[1])/2-8,push);
  const glow=cue(15600,18600);
  const snow=(reduced?.25:1)*cue(16000,17400)*(1-cue(19500,21000));
  const curtain=cue(19600,20900);
  const credits=cue(20000,titleAt);
  return {yaw:0,walk,lift,strand,plazaLight,seconds:ms/1000,lines,starAge,burst,shade,flight,
    credits,zoom,reduced,focusX,focusY,starX,starY,glow,snow,curtain};
}

export function frameCamera(ctx,shot,w,h) {
  const {zoom,focusX,focusY}=shot;
  const dx=Math.max(w*(1-zoom),Math.min(0,w/2-focusX*zoom));
  const dy=Math.max(h*(1-zoom),Math.min(0,h/2-focusY*zoom));
  ctx.transform(zoom,0,0,zoom,dx,dy+shot.lift);
}

// A seeded sky stays still while the camera follows the meteor.
function paintWinterStars(ctx,w){
  let seed=1125;
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  function speck(x,y,r,alpha){
    ctx.globalAlpha=alpha;
    ctx.fillStyle='#f7dfbd';
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
  }
  function bandX(y){
    return w*.62+(y-285)*.49+53*Math.sin((y-285)/200);
  }
  ctx.save();
  // Broken clouds of warm stardust spread away from the final meteor track.
  for(let i=0;i<150;i++){
    const y=random()*1024, x=bandX(y)+(random()+random()-1)*76;
    const r=14+random()*48;
    const dust=ctx.createRadialGradient(x,y,0,x,y,r);
    dust.addColorStop(0,'rgba(197,158,121,.046)');dust.addColorStop(1,'rgba(197,158,121,0)');
    ctx.fillStyle=dust;ctx.fillRect(x-r,y-r,r*2,r*2);
  }
  for(let i=0;i<2600;i++){
    const y=random()*1090;
    const x=i%4 ? bandX(y)+(random()+random()+random()-1.5)*(38+76*random()) : random()*w;
    speck(x,y,.25+random()**3*1.1,.14+random()*.49);
  }
  ctx.restore();
}
let sky;
function makeSky(w) {
  const sheet = document.createElement('canvas');
  sheet.width=w; sheet.height=1190;
  const brush=sheet.getContext('2d');
  const dusk=brush.createLinearGradient(0,0,0,sheet.height);
  dusk.addColorStop(0,'#121117'); dusk.addColorStop(.55,'#1c191e');
  dusk.addColorStop(.84,'#342b2c'); dusk.addColorStop(1,'#453a36');
  brush.fillStyle=dusk; brush.fillRect(0,0,w,sheet.height);
  paintWinterStars(brush,w);
  // Feather the horizon over the baked forest, keeping the join fully opaque.
  const edge=brush.createLinearGradient(0,1024,0,sheet.height);
  edge.addColorStop(0,'#000'); edge.addColorStop(1,'transparent');
  brush.globalCompositeOperation='destination-in';
  brush.fillStyle=edge; brush.fillRect(0,0,w,sheet.height);
  return sheet;
}
export function drawSky(ctx,shot,w,h){
  if(!shot.flight)return;
  sky??=makeSky(w);
  ctx.save();
  // Fade the horizon in before the camera opens up space above the roofs.
  if(shot.reduced){
    ctx.globalAlpha=smooth(part(shot.flight,.45,1));
    ctx.drawImage(sky,0,h-1024);
  }else{
    ctx.globalAlpha=smooth(part(shot.flight,.12,.28));
    ctx.drawImage(sky,0,shot.lift-1024);
  }
  ctx.restore();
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
    ctx.save();ctx.rotate(.22);
    const length=145*smooth(part(flight,0,.48));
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
