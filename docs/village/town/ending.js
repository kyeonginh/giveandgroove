export const filmDuration = 48000;
const part = (p, a, b) => Math.max(0, Math.min(1, (p-a)/(b-a)));
function smooth(p) { return p*p*(3-2*p); }
const mix = (a,b,t)=>a+(b-a)*t;

export function endingShot(ms, town, reduced, route) {
  const yaw=reduced?0:.34*smooth(part(ms,11600,29500));
  const laneFade=ms<11600?smooth(part(ms,1500,2600)):0;
  const thread=route.progress(ms);
  const lines=smooth(part(ms,155,340));
  const strand=part(ms,15600,23600);
  const starAge=(ms-25600)/1000;
  const anticipation=smooth(part(starAge,-2,0));
  const burst=smooth(part(starAge,0,reduced?.8:.22));
  const shade=(reduced?.65:.78)*smooth(part(ms,11700,15100))+.095*anticipation;
  const plazaLight=.38*smooth(strand)-.14*anticipation+.76*smooth(part(starAge,0,.48));
  const flight=part(ms,28200,34200);
  const credits=part(ms,34200,47800);
  const [sx,top]=town.star;
  const rise=flight*flight*(2-flight);
  const starX=sx+185*rise;
  const starY=top-11-(top+729)*rise;
  const center=[town.width/2,town.height/2];
  const track=smooth(part(ms,800,3300))*(1-smooth(part(ms,9700,11600)));
  const plaza=smooth(part(ms,9700,11600))*(1-smooth(part(ms,28700,31800)));
  // Frame the visible fir, including the foot of the trunk and the brass
  // topper. Make room for the star during the two-second anticipation.
  const h=town.tree[1]-top;
  const plazaY=(town.tree[1]+.07*h+top-4-23*anticipation)/2;
  const ascent=smooth(part(ms,28200,30800));
  const follow=1-(1-rise)**1.35;
  const heldPlaza=ms>=11600 && ms<28200;
  // Ease the lens back during the climb, then release its displacement
  // as a damped spring. The playhead alone determines each camera pose.
  const release=Math.max(0,starAge);
  const spring=Math.exp(-5*release)*(Math.cos(12*release)-.42*Math.sin(12*release));
  const lens=1-.047*smooth(strand)*spring;
  const zoom=reduced?(heldPlaza?2.96:1.22):(1.22+.52*track+1.74*plaza+.35*ascent-.15*flight)*lens;
  const [headX,headY]=route.map(route.at(route.total*thread));
  const focusX=reduced?(heldPlaza?town.tree[0]:center[0]):mix(mix(mix(center[0],town.tree[0],plaza),headX,track),starX,ascent);
  const focusY=reduced?(heldPlaza?plazaY:center[1]):mix(mix(mix(center[1],plazaY,plaza),headY,track),top-(top+490)*follow+115*Math.sin(flight*Math.PI),ascent);
  return {yaw,laneFade,strand,plazaLight,seconds:ms/1000,thread,lines,starAge,burst,shade,flight,credits,zoom,reduced,focusX,focusY,starX,starY};
}

export function frameCamera(ctx,shot,w,h) {
  const {zoom,focusX,focusY}=shot;
  const dx=Math.max(w*(1-zoom),Math.min(0,w/2-focusX*zoom));
  const dy=Math.max(h*(1-zoom),h/2-focusY*zoom);
  ctx.setTransform(zoom,0,0,zoom,dx,shot.flight?dy:Math.min(0,dy));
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
function paintReindeer(ctx,w){
  const reindeer=[
    [-77,11],[-55,15],[-24,9],[4,13],[22,-13],[37,-24],[54,-19],
    [30,-40],[15,-45],[7,-59],[24,-54],[40,-44],[48,-57],
    [3,37],[24,51],[41,45],[-39,35],[-63,43],[-78,65],[-53,68],
    [-19,49],[-12,62]
  ];
  constellation(ctx,w*.695,348,reindeer,[[0,1,2,3,4,5,6],[5,7,8,9],[8,10],[7,11,12],
    [3,13,14,15],[1,16,17,18],[16,19],[13,20,21]],[1,3,5,9,14,18]);
}
function constellation(ctx,x,y,stars,chains,bright){
  ctx.save();ctx.translate(x,y);
  ctx.strokeStyle='#cfad7d75';ctx.lineWidth=.8;
  for(const chain of chains){
    ctx.beginPath();ctx.moveTo(...stars[chain[0]]);
    for(const id of chain.slice(1))ctx.lineTo(...stars[id]);
    ctx.stroke();
  }
  for(const [i,[x,y]] of stars.entries()){
    const main=bright.includes(i),r=main?2.1:1.35;
    if(main){
      const halo=ctx.createRadialGradient(x,y,0,x,y,6);
      halo.addColorStop(0,'#ffdb9f91');halo.addColorStop(1,'#ffdb9f00');
      ctx.fillStyle=halo;ctx.fillRect(x-6,y-6,12,12);
    }
    ctx.fillStyle=main?'#ffebbf':'#d6c5ab';ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();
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
export function drawSky(ctx, shot, w, h) {
  if (!shot.flight) return;
  sky ??= makeSky(w);
  ctx.save();
  if (shot.reduced) {
    ctx.globalAlpha=smooth(part(shot.flight,.45,1));
    ctx.scale(1,h/780);ctx.translate(0,-160);
    ctx.drawImage(sky,0,0);
  } else {
    // Let the roofs and lamps recede into the horizon. The rising star is
    // drawn afterwards and retains its full contrast against the dusk.
    ctx.globalAlpha=.55*smooth(part(shot.flight,.025,.62));
    ctx.fillStyle='#2a2429'; ctx.fillRect(0,0,w,h);
    ctx.globalAlpha=smooth(part(shot.flight,0,.2));
    ctx.translate(0,-1024);ctx.drawImage(sky,0,0);
  }
  // The figure appears a beat after the meteor fades, then dissolves before the roll.
  const reveal=smooth(part(shot.seconds,34.1,35.3))*(1-smooth(part(shot.seconds,36.1,37.6)));
  if(reveal>0){
    ctx.globalAlpha=reveal;
    paintReindeer(ctx,w);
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
