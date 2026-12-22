import {streetFilm} from './street-film.js?v=2';
import {buildLayers,clipResident,duskPass,drawEndingSnow} from './ending-layers.js?v=5';
import {fixedView} from './fixed-view.js?v=4';
import {realtimeEnding} from './realtime-ending.js?v=2';
import {snowEnd, strandLight, starLight} from './snow-timing.js';
import {launchDuration,settleDuration,arrivalDuration,arrivalHeight,impactProgress,drawArrival,animateArrival} from './arrival.js?v=4';
import {preparedEnding} from './prepared-ending.js?v=11';
import {gatherTown} from './plaza-crowd.js';
import {snowBanks,bankSize} from './bough-snow.js';
import {residentWalks,drawResident} from './residents.js?v=6';
import {studyCue,studyStar,drawStudyCue} from './star-cues.js?v=5';
import {ornaments,bulbs,donationBulbs,bulbBoost} from './tree-trimmings.js?v=3';
import {plazaPieces,drawPlazaPiece,treeBed,drawBedFaces} from './plaza.js?v=4';
import {snowCoverMask} from './snow-cover.js';
import {endingRoute} from './ending-route.js?v=5';
import {streetPlan, scatterAdmissions, lightLevel} from './town-plan.js?v=2';
import {streetLights, buildingLights, glimmer} from './festival.js?v=4';
import {frontageReflections} from './reflections.js?v=5';
import {pathLanterns} from './path-lanterns.js?v=3';
import {villageHistory} from './history.js?v=3';
import {drawEndingPaths,drawPathGlow} from './ending-roads.js?v=8';
import {drawGiftStar, prepareSky, drawSky, drawStarKindling, shadeVillage, endingShot, frameCamera, drawRisingStar, filmDuration, titleAt} from './ending.js?v=35';
const byId = id => document.getElementById(id);
const stage = byId('stage');
const giftFocus = byId('gift-focus');
const canvas = byId('town'), ctx = canvas.getContext('2d',{alpha:false});
const weather = byId('weather').getContext('2d');
const W = canvas.width, H = canvas.height;
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const controls = ['guests', 'sales', 'gifts'].map(byId);
const query=new URLSearchParams(location.search);
const starStudy=studyCue(query.get('star'));
const projection=query.has('wall');
const history = projection ? {latest:{guests:0,sales:0,gifts:0},record(){}} : villageHistory();
const encoder=projection && query.has('encoder');
const tablet=projection && query.has('station');
const preview=projection && query.has('preview');
const realtime=projection && !tablet && !encoder;
const backdrop=realtime?fixedView(canvas,W,H):null;
const highRes=projection && !tablet && !preview;
const filmWidth=highRes ? (query.has('uhd') ? 3840 : 1920) : 1280;
let detail=false;
let output={quality:'auto',preparation:'live'};
const treeRect=[710,250,190,260];

// Keep all camera, snow and lighting coordinates in the original 1600 x 900 world.
function resizeProjection(){
  const pixels=Math.min(innerWidth,innerHeight*16/9)*devicePixelRatio;
  // A multiple of 32 keeps 16:9 video heights even for 4:2:0 encoders.
  const step=output.preparation==='movie'?32:16;
  const native=output.quality==='4k'?3840:output.quality==='1080p'?1920:step*Math.round(pixels/step);
  const width=encoder?filmWidth:preview?Math.max(800,Math.min(W,native)):Math.max(W,Math.min(3840,native));
  if(width===canvas.width)return;
  heldTitle=false;
  for(const context of [ctx,weather]){
    context.canvas.width=width;
    context.canvas.height=width*9/16;
    context.setTransform(width/W,0,0,width/W,0,0);
  }
  dirty=true;schedule();
}
let actual,wallKey,wallScene,layoutRevision=0;
let qrJoins=[],highlightUntil=-Infinity;
const flights=new Map();
const flightLayer=byId('flights');
function cancelFlights(){
  for(const effect of flights.values())effect.cancel();
  flights.clear();
  flightLayer.replaceChildren();
}
function queueFlight(index){
  const b={...town.buildings[index],index};
  ctx.save();
  frameCamera(ctx,endingShot(0,town,false),W,H);
  const m=ctx.getTransform();
  ctx.restore();
  const scale=canvas.width/W;
  const p=m.transformPoint({x:b.p[0],y:b.p[1]});
  const paintTile=brush=>{
    brush.translate(-b.p[0],-b.p[1]);
    drawShop(brush,b,settledFrames(clamp(state.gifts/snowLimit)),state.sales,0);
  };
  const effect=animateArrival(flightLayer,arrivals[index],[p.x/scale,p.y/scale],m.a/scale,
    qrJoins[index]?0:town.drop,paintTile,()=>{
    effect.landed=true;
    dirty=true;schedule();
  });
  flights.set(index,effect);
}
if(projection){
  document.body.classList.add('projection');
  stage.classList.add('expanded');
}
const state = {...history.latest};
const units = {guests: '명', sales: '건', gifts: '회'};
const clamp = x => Math.max(0, Math.min(1, x));
const ease = x => 1 - (1 - clamp(x)) ** 3;
// Operator UI revisions can reuse both the scene assets and matching prepared films.
const sceneUrl = new URL(import.meta.url);
sceneUrl.searchParams.delete('ui');
const version = sceneUrl.search;
let town, images, shadeMask, outerMask, crowdLight, sorted, selected = -1, arrivals = [], frame = 0;
let lightFrom = 0, lightStart = -Infinity, burstStart = -Infinity;
let giftFrom = 0;
const giftSweepDuration=1050, starFadeDuration=1200;
let stormDuration=5800;
let giftStarAt=-Infinity, starFrom=1;
function starLightAt(t){
  const age=t-burstStart;
  const remaining=clamp((stormDuration-age)/starFadeDuration);
  const brightness=starFrom+(1-starFrom)*ease(age/350);
  return brightness*(stormDuration===snowEnd?starLight(age):remaining*remaining*(3-2*remaining));
}
let lastWeather = false, dirty = true;
let visibleStreet, drawStreetLights, drawReflections, pathLights;
const purchaseButton = document.querySelector('[data-increment="sales"]');
const purchaseLimit = Number(byId('sales').max);
const snowLimit = Number(byId('gifts').max);
let playing=false, film=false, elapsed=0, started=0;
const seek=byId('ending-seek');
let route,planters,bed,walks,plan;
let assembly;
let walkOffset=0,filmWalkStart=0,lastWalkFrame=-Infinity;
function beginFilm(){
  if(!film){filmWalkStart=performance.now()+walkOffset;assembly=undefined;}
  film=true;
}
const street=streetFilm(preview && canvas.clientWidth<=960,()=>{
  if(film && !playing && !prepared.busy){dirty=true;schedule();}
});
let scrubbing=false, resumeAfterScrub=false;
function filmTime(t) {
  const video=film && realtime && prepared.layers?.movie?.video;
  if(video)return video.ended?filmDuration:Math.min(filmDuration,video.currentTime*1000);
  return Math.min(filmDuration,elapsed+(playing?Math.max(0,t-started):0));
}
// Only signal transport changes. The audio graph belongs to the local
// Screen/Preview tab, never the Firebase command sender.
let lastPlayback = false, lastFilm = false;
function playerControls(ms) {
  if(realtime && (lastPlayback!==playing || lastFilm!==film)){
    lastPlayback=playing;lastFilm=film;
    window.frameElement?.dispatchEvent(new CustomEvent('ending-transport',{
      detail:{playing,watching:film,elapsed:ms/1000}
    }));
  }
  if(byId('play-ending').disabled!==playing)byId('play-ending').disabled=playing;
  byId('pause-ending').disabled=!playing;
  byId('stop-ending').disabled=!film;
  const label='0:'+String(Math.floor(ms/1000)).padStart(2,'0');
  if(!scrubbing && !projection) seek.value=String(ms/1000);
  seek.disabled=!town;
  const spoken=Math.floor(ms/1000)+'초 / '+filmDuration/1000+'초';
  if(seek.getAttribute('aria-valuetext')!==spoken) seek.setAttribute('aria-valuetext',spoken);
  if(byId('ending-time').textContent!==label) byId('ending-time').textContent=label;
}
function stopEnding() {
  street.reset();
  if(film){
    const now=performance.now();
    walkOffset=filmWalkStart+filmTime(now)-now;
  }
  const video=realtime && prepared.layers?.movie?.video;
  if(video){
    video.pause();video.hidden=true;
    if(video.currentTime)video.currentTime=0;
  }
  playing=false;film=false;heldTitle=false;elapsed=0;scrubbing=false;resumeAfterScrub=false;
  playerControls(0);dirty=true;schedule();
}

function streetMask() {
  // The tree is baked into the backdrop. Keep street lighting behind its canopy.
  const path = new Path2D();
  path.rect(0, 0, W, H);
  const [x, base] = town.tree;
  const top = town.star[1], height = base-top;
  const radius = Math.max(...town.ornaments.map(p => Math.abs(p[0]-x))) * 1.16;
  const profile = [[0,0],[.11,.20],[.105,.28],[.26,.39],[.23,.42],
                   [.44,.56],[.39,.57],[.65,.72],[.58,.74],[.85,.88],
                   [.76,.89],[1,.97],[.69,1.025],[0,1.04]];
  path.moveTo(x,top);
  for(const [w,h] of profile) path.lineTo(x+w*radius,top+h*height);
  for(const [w,h] of [...profile].reverse()) path.lineTo(x-w*radius,top+h*height);
  path.closePath();
  return path;
}
function salesAt(t) {
  if (motion.matches) return state.sales;
  return lightFrom + (state.sales-lightFrom)*ease((t-lightStart)/850);
}
function change(key, value, play = false, event) {
  const now = performance.now(), old = state[key];
  // Snow depth and permanent bulbs saturate at 150. Each new donation still
  // starts a fresh timed effect, even when the visible depth stays the same.
  const celebrate=key==='gifts' && play && value>=old;
  if(value===old && !event)return;
  if(!projection)prepared.invalidate('수치가 바뀌었어요. 영상을 다시 준비해 주세요.');
  if(film) stopEnding();
  history.record(key,value);
  if (key === 'sales') {
    walks?.setSales(value,now+walkOffset);
    lightFrom = salesAt(now);
    lightStart = motion.matches ? -Infinity : now;
  }
  if (key === 'guests') {
    arrivals.length = value;
    // The phone has already confirmed the selected building.
    const last=arrivals[old-1]??-Infinity;
    const gap=last-now>2000?30:150;
    const first=Math.max(now+(qrJoins[old] && !motion.matches?launchDuration:0),last+gap);
    for (let i=old; i<value; i++) arrivals[i] = projection ? first+(i-old)*gap : now+Math.min(260,(i-old)*18);
  }
  if (key === 'gifts') {
    giftFrom = giftLightAt(now);
    stormFrom = stormAt(now);
    // A second donation extends the same star, even if it has begun fading.
    const continuing=now<burstStart+stormDuration;
    starFrom=continuing?starLightAt(now):1;
    stormDuration=event?.localSnow?snowEnd:5800;
    burstStart=celebrate?now-(event?.snowAge??0):-Infinity;
    // The lever supplies its own touch-driven snow on both cameras.
    stormStart=event?.localSnow?-Infinity:burstStart;
    if(burstStart===-Infinity)giftStarAt=-Infinity;
    else if(!continuing)giftStarAt=burstStart+giftSweepDuration;
  }
  state[key] = value;
  refreshControls();
  dirty = true;
  schedule();
}
function refreshControls() {
  for (const input of controls) {
    if (input.id === "gifts") {
      input.max = Math.max(Number(input.max), state[input.id]);
    }
    input.value = state[input.id];
    const label = state[input.id] + units[input.id];
    byId(input.id+'-value').textContent = label;
    input.setAttribute('aria-valuetext', label);
  }
  purchaseButton.disabled = state.sales >= purchaseLimit;

  // The end card always uses the raw round snapshot, including overflow.
  for(const key of ['guests','sales','gifts']){
    byId('total-'+key).textContent=(actual??state)[key].toLocaleString('en-US');
  }
}
function showCredits(progress,summary=0) {
  const credits = byId('credits');
  credits.hidden = progress <= 0;
  if (credits.hidden) return;
  credits.style.opacity=progress;
  credits.querySelector('.summary').style.opacity=summary;
}
function radial(ctx,x,y,rx,ry,color) {
  ctx.save(); ctx.translate(x,y); ctx.scale(rx,ry);
  const g=ctx.createRadialGradient(0,0,0,0,0,1);
  for (const [at, shade] of color) g.addColorStop(at,shade);
  ctx.fillStyle=g; ctx.fillRect(-1,-1,2,2); ctx.restore();
}
function dot(ctx,x,y,r,color) {
  ctx.beginPath(); ctx.arc(x,y,r,0,Math.PI*2); ctx.fillStyle=color; ctx.fill();
}
function giftLightAt(t) {
  const age = t-burstStart;
  const until=stormDuration===snowEnd?snowEnd:5500;
  if (!state.gifts || age >= until) return 0;
  const fade=until===snowEnd?strandLight(age):clamp((until-age)/2400);
  if (motion.matches) return .76*fade;
  const rise = giftFrom + (.86-giftFrom)*ease(age/480);
  return rise*fade;
}
let litTreePatch, previousLitCount;
function treeUplight(count) {
  if (count === previousLitCount) return litTreePatch;
  const base = images['tree-glow'];
  litTreePatch ??= document.createElement('canvas');
  litTreePatch.width = base.width;
  litTreePatch.height = base.height;
  const brush = litTreePatch.getContext('2d');
  brush.drawImage(base,0,0);
  // Feather the top edge just above the highest bulb that has been switched on.
  const h=town.tree[1]-town.star[1];
  const highest=town.tree[1]-bulbs[count-1].y*h;
  const top = highest-town.treeGlowOrigin[1];
  const mask = brush.createLinearGradient(0,top-10,0,top+3);
  mask.addColorStop(0,'transparent'); mask.addColorStop(1,'white');
  brush.globalCompositeOperation='destination-in';
  brush.fillStyle=mask;brush.fillRect(0,0,base.width,base.height);
  brush.globalCompositeOperation='source-over';
  previousLitCount=count;
  return litTreePatch;
}
function drawTree(ctx,count,power,strand,yaw,giftGlow,giftAge) {
  const [cx,base]=town.tree, h=base-town.star[1];
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const rotate=p=>[c*p.x+s*p.z,-s*p.x+c*p.z];
  for(const p of ornaments){
    const [dx,dz]=rotate(p);if(dx<dz)continue;
    const x=cx+(dx+dz)*h*.70,y=base-p.y*h+(dx-dz)*h*.20;
    const on=count>0 && p.y<=bulbs[count-1].y;
    ctx.save();ctx.translate(x,y);ctx.rotate(p.tilt);ctx.scale(p.scale,p.scale);
    if(on)radial(ctx,0,0,p.bow?14:11,p.bow?10:11,[[0,'#ffdd9de5'],[.45,'#ffd39650'],[1,'#ffbf6900']]);
    if(p.bow){
      const folds=ctx.createLinearGradient(-8,-3,8,3);
      folds.addColorStop(0,on?'#ef8b68':'#5a3331');folds.addColorStop(.35,on?'#9a2e39':'#392729');
      folds.addColorStop(.54,on?'#ffb47c':'#623836');folds.addColorStop(1,on?'#9e3340':'#422b2e');
      ctx.fillStyle=folds;ctx.beginPath();ctx.moveTo(0,0);
      ctx.bezierCurveTo(-12,-8,-12,5,0,0);ctx.bezierCurveTo(12,5,12,-8,0,0);
      for(const [a,b] of [[5,8],[2,7],[1,9],[0,2],[-4,8],[-5,6],[-7,7]])ctx.lineTo(a,b);
      ctx.closePath();ctx.fill();dot(ctx,0,0,1.6,on?'#ffe1a2':'#665544');
    }else if(on){
      const finish=ctx.createRadialGradient(-1,-1,0,0,0,3.8);
      finish.addColorStop(0,'#fff3d5');finish.addColorStop(.24,p.color);finish.addColorStop(.65,p.color);
      finish.addColorStop(1,'#52352f');dot(ctx,0,0,3.8,finish);dot(ctx,-1,-1,.78,'#fff8e2');
    }else{
      ctx.globalAlpha=.32;
      dot(ctx,0,0,3.8,p.color);
    }
    ctx.restore();
  }
  if (!count) return;
  const giftSweep=motion.matches?1:clamp(giftAge/giftSweepDuration);
  const visibleCount=giftGlow>0?bulbs.length:count;
  for(let i=0;i<visibleCount;i++){
    const p=bulbs[i],[dx,dz]=rotate(p);if(dx<dz)continue;
    const x=cx+(dx+dz)*h*.70,y=base-p.y*h+(dx-dz)*h*.20;
    // A donation briefly energises the whole installed string. Only the earned
    // bulbs keep their base light once the travelling highlight fades.
    const glint=giftGlow*bulbBoost(i,bulbs.length,giftSweep);
    if(i>=count && !glint)continue;
    const boost=Math.max(bulbBoost(i,bulbs.length,strand),glint);
    const behind=strand*(bulbs.length+4)-i;
    const crest=!motion.matches && strand>0 && strand<1 && behind>0 && behind<15?Math.sin(Math.PI*behind/15):0;
    // Offset the glass reflections so that neighbouring lamps do not flash together.
    const sparkle=glint && !motion.matches && i%5===0
      ? glint*Math.max(0,Math.cos(giftAge*.004+i*2.4))**6 : 0;
    const radius=4+.9*Math.sin(i*1.6)+3.7*boost+5*crest+2.8*glint+6*sparkle;
    ctx.globalAlpha=i<count?Math.min(1,power*.73+.47*boost):glint;
    radial(ctx,x,y,radius,radius,[[0,'#fff6d3'],[.22,'#ffd196bd'],[.52,'#ffb85e40'],[1,'#ffa85900']]);
    dot(ctx,x,y,.95+.48*boost+.55*crest+.75*glint+.9*sparkle,boost>.5?'#fff7dc':'#ffdc9e');
  }
  ctx.globalAlpha=1;
}
// In the live view the ornaments only change during a donation or
// when more bulbs are earned. Rasterize them at native display density.
let decorations;
function steadyTree(ctx,count){
  const m=ctx.getTransform();
  if(!decorations || decorations.count!==count || decorations.scale!==m.a){
    const [x,y,w,h]=treeRect;
    const left=Math.floor(x*m.a+m.e),top=Math.floor(y*m.d+m.f);
    const tile=decorations?.tile??document.createElement('canvas');
    tile.width=Math.ceil(w*m.a)+1;tile.height=Math.ceil(h*m.d)+1;
    const brush=tile.getContext('2d');
    brush.setTransform(m.a,0,0,m.d,m.e-left,m.f-top);
    drawTree(brush,count,.8,0,0,0,0);
    decorations={tile,left,top,count,scale:m.a};
  }
  const {tile,left,top}=decorations;
  ctx.save();ctx.resetTransform();ctx.drawImage(tile,left,top);ctx.restore();
}
// Composite the fixed-camera snow once per depth. Flurries, lighting and
// falling buildings can then reuse the same backdrop and sprite atlas.
const winterFrames={}, fullSnow={};
let maskAtDepth,previousDepth=-1;
function snowCanvas(base){
  const c=document.createElement('canvas');c.width=base.width;c.height=base.height;
  return c;
}
function finalSnow(name){
  if(detail)return images[name+'-cover'];
  const c=snowCanvas(images[name]),brush=c.getContext('2d');
  // Water is transparent in the baked snow passes. Preserve that alpha so
  // the repeating deposit mask can only affect snow-receiving surfaces.
  if(name!=='ground')brush.drawImage(images[name],0,0);
  brush.drawImage(images[name+'-dusting'],0,0);
  brush.drawImage(images[name+'-deep'],0,0);
  brush.globalCompositeOperation='source-atop';
  brush.fillStyle=name==='ground'?'rgba(4,4,3,.595)':'rgba(4,4,3,.6551)';
  brush.fillRect(0,0,c.width,c.height);
  brush.globalCompositeOperation='source-over';
  if(name==='ground')brush.drawImage(images['roadside-snow'],0,0);
  if(name==='buildings')brush.drawImage(images['shop-details'],0,0);
  return c;
}
function settledFrames(depth){
  if(!depth)return images;
  if(depth===previousDepth)return winterFrames;
  maskAtDepth??=snowCoverMask();
  const mask=maskAtDepth(depth);
  for(const name of ['ground','buildings','shop-light']){
    const c=winterFrames[name]??=snowCanvas(images[name]),brush=c.getContext('2d');
    brush.clearRect(0,0,c.width,c.height);
    if(name==='shop-light'){
      brush.drawImage(images[name],0,0);
      brush.save();brush.globalCompositeOperation='lighter';brush.globalAlpha=.82*depth;
      brush.drawImage(images['snow-window-glow'],0,0);brush.restore();
    }else{
      fullSnow[name]??=finalSnow(name);
      brush.drawImage(fullSnow[name],0,0);
      brush.save();
      if(depth<1){
        brush.globalCompositeOperation='destination-in';
        if(detail)mask.setTransform(new DOMMatrix().scale(name==='ground'?3:256/town.tile));
        brush.fillStyle=mask;
        brush.fillRect(0,0,c.width,c.height);
      }
      brush.globalCompositeOperation='destination-over';
      if(name==='ground'){
        // Evening exposure changes smoothly on bare land and open sea alike.
        brush.fillStyle='rgba(4,4,3,'+.5823*depth+')';
        brush.fillRect(0,0,c.width,c.height);
      }
      if(depth<1 || name==='ground')brush.drawImage(images[name],0,0);
      brush.restore();
    }
  }
  const tree=winterFrames['tree-occlusion']??=snowCanvas(images['tree-occlusion']);
  const brush=tree.getContext('2d');
  brush.clearRect(0,0,tree.width,tree.height);brush.drawImage(images['tree-occlusion'],0,0);
  brush.save();brush.globalCompositeOperation='source-atop';
  if(detail){brush.scale(3,3);brush.translate(-treeRect[0],-treeRect[1]);}
  const [cx,base]=town.tree, h=base-town.star[1];
  // Back banks sit behind the opaque needles of nearer tiers.
  for(const {center,vertices,shades,delay} of snowBanks){
    if(center[0]<center[2]-.025)continue;
    const size=bankSize(depth,delay);
    if(!size)continue;
    for(let k=0;k<vertices.length;k+=3){
      const tone=Math.round(53+121*shades[k/3]);
      brush.fillStyle='rgb('+tone+' '+(tone+1)+' '+tone+')';
      brush.beginPath();
      for(let j=0;j<3;j++){
        const [x,y,z]=vertices[k+j].map((v,axis)=>center[axis]+(v-center[axis])*size);
        const px=cx+(x+z)*h*.70,py=base-y*h+(x-z)*h*.20;
        if(j===0)brush.moveTo(px,py);else brush.lineTo(px,py);
      }
      brush.closePath();brush.fill();
    }
  }
  brush.restore();
  previousDepth=depth;
  return winterFrames;
}
let cleanGround,cleanDepth;
function lookoutGround(ground,depth){
  if(cleanDepth===depth)return cleanGround;
  cleanGround??=snowCanvas(ground);
  const brush=cleanGround.getContext('2d');
  brush.drawImage(ground,0,0);
  // The static background includes the fir. Fill only its silhouette with
  // nearby paving one block along the same street before drawing it upright.
  const patch=snowCanvas(images['tree-occlusion']);
  const c=patch.getContext('2d');c.drawImage(images['tree-occlusion'],0,0);
  const scale=ground.width/W;
  const [x,y]=detail?treeRect:[0,0];
  c.globalCompositeOperation='source-in';c.drawImage(ground,(142-x)*scale,(71-y)*scale);
  brush.drawImage(patch,x*scale,y*scale);cleanDepth=depth;return cleanGround;
}
// A flying shop and its permanent plot use the same atlas cell, pivot, snow and lights.
function drawShop(brush,b,scene,sales,drop,gain=1){
  const [x,y]=b.p, scale=b.scale??1, tile=town.tile;
  const params=[(b.src%town.columns)*tile,Math.floor(b.src/town.columns)*tile,tile,tile,
    x-tile*scale/2,y-67*scale-drop,tile*scale,tile*scale];
  if(gain!==1)brush.filter='brightness('+gain+')';
  if(detail)brush.drawImage(scene.buildings,b.pick%10*256,Math.floor(b.pick/10)*256,256,256,...params.slice(4));
  else brush.drawImage(scene.buildings,...params);
  if(gain!==1)brush.filter='none';
  buildingLights(brush,scene['shop-light'],b,params,sales,drop);
}
function plazaGlow(ctx,spill){
  if(spill){
    ctx.save();ctx.globalAlpha=spill;ctx.globalCompositeOperation='screen';
    radial(ctx,...town.tree,144,74,[[0,'#ffc676aa'],[.54,'#f7ae535c'],[1,'#df984400']]);
    ctx.restore();
  }
}
function groundPass(ctx,scene,depth,sales,settled,spill,shot,patch){
  ctx.save();
  ctx.drawImage(scene.ground,0,0,W,H);
  drawBedFaces(ctx,bed.floor,route,depth);
  plazaGlow(ctx,spill);
  pathLights.ground(ctx, sales);
  drawReflections(ctx, sales, settled, depth, patch);
  ctx.save();
  ctx.clip(visibleStreet, "evenodd");
  pathLights.lanterns(ctx, sales);
  ctx.strokeStyle='#29241f';ctx.lineWidth=1.4;
  ctx.beginPath();
  for(const lamp of town.lamps){ctx.moveTo(...lamp.base);ctx.lineTo(...lamp.bulb);}
  ctx.stroke();
  drawStreetLights(ctx, sales);
  if(shot)drawEndingPaths(ctx,route,shot);
  ctx.restore();
  ctx.restore();
}

function sceneryPass(scene,depth,guests){
  return {
    ground:(brush,level,patch)=>groundPass(brush,scene,depth,level,guests,0,null,patch),
    prop(brush,b,level,mask){
      if(b.kind==='stone')return drawBedFaces(brush,b.stone.faces,route,depth);
      if(b.kind==='plaza')return drawPlazaPiece(brush,b.piece,route,depth,level>0);
      brush.save();
      if(!mask)shopShadow(brush,b,1);
      drawShop(brush,b,scene,level,0);
      brush.restore();
    }
  };
}
// For the stationary close-up, scale the tree and light spill once. The
// residents still pass behind and in front of these two separate patches.
function closePatches(scene,canvas){
  const shot=endingShot(12000,town,false);
  const m=new DOMMatrix().scale(canvas.width/W);
  frameCamera({transform:(...v)=>m.multiplySelf(new DOMMatrix(v))},shot,W,H);
  function patch(left,top,w,h,paint){
    const x=Math.floor(left*m.a+m.e),y=Math.floor(top*m.d+m.f);
    const tile=document.createElement('canvas');
    tile.width=Math.ceil(w*m.a)+2;tile.height=Math.ceil(h*m.d)+2;
    const c=tile.getContext('2d');
    c.setTransform(m.a,0,0,m.d,m.e-x,m.f-y);
    paint(c);
    return (ctx,mode)=>{
      ctx.save();ctx.resetTransform();ctx.globalCompositeOperation=mode;
      ctx.drawImage(tile,x,y);ctx.restore();
    };
  }
  return {
    width:canvas.width,
    glow:patch(town.tree[0]-145,town.tree[1]-75,290,150,c=>{
      c.globalAlpha=shot.plazaLight;
      radial(c,...town.tree,144,74,[[0,'#ffc676aa'],[.54,'#f7ae535c'],[1,'#df984400']]);
    }),
    tree:patch(...treeRect,c=>{
      if(detail)c.drawImage(scene['tree-occlusion'],...treeRect);
      else c.drawImage(scene['tree-occlusion'],...treeRect,...treeRect);
    })
  };
}
async function prepareLayers(checkpoint,signal){
  const useMovie=highRes && output.preparation==='movie';
  const {width,height}=canvas;
  const report=useMovie?p=>checkpoint(Math.floor(p/10)):checkpoint;
  const lane=motion.matches?null:street.prepare();
  hold=null;
  const depth=clamp(state.gifts/snowLimit),scene=settledFrames(depth);
  const {guests,sales}=state;
  const crowd=motion.matches?null:gatherTown(town,route,walks.poses(sales,performance.now()+walkOffset+800,false));
  const settled=crowd?.(13500,false);
  const layers=await buildLayers({town,canvas,sorted,guests,sales,limit:purchaseLimit,checkpoint:report,
    settledPlaza:crowd && ((brush,depths,ms)=>{
      const shot=endingShot(ms,town,false);
      const spill=shot.plazaLight*(1-shot.flight);
      plazaGlow(brush,spill);
      drawPlaza(brush,scene,settled,{depths},{guests,spill,shot,inFilm:true,ms});
      duskPass(brush,shot,shadeMask,outerMask);
    }),
    settledDepths:backdrop.settledDepths(guests,depth),
    ...sceneryPass(scene,depth,guests)});
  layers.crowd=crowd;
  if(crowd)layers.close=closePatches(scene,canvas);
  prepareSky(canvas.width);
  await lane;
  if(useMovie){
    const start=performance.now()+walkOffset;
    const reduced=motion.matches;
    try{
      const {screenFilm}=await import('./screen-film.js?v=1');
      layers.movie=await screenFilm({
        width,height,duration:filmDuration,signal,
        progress:p=>checkpoint(10+Math.floor(.9*p)),
        async render(target,ms){
          if(ms>=titleAt)return;
          if(!reduced)await street.seek(ms);
          signal.throwIfAborted();
          drawScene(target,start+ms,ms,true,true,layers,endingShot(ms,town,reduced),start);
        }
      });
    }catch(error){
      signal.throwIfAborted();
      console.warn('Using live layers instead',error);
      layers.fallback=true;
    }finally{
      hold=null;
      if(!signal.aborted)street.reset();
    }
  }
  return layers;
}

// Compositor animations finish independently. Commit a prefix in plot order
// so a delayed landing can never expose the next building ahead of its flight.
function landedCount(){
  for(const [index,effect] of flights){
    if(!effect.landed)return index;
    effect.settle();flights.delete(index);
    arrivals[index]=undefined;
  }
  return state.guests;
}
function shopShadow(ctx,b,progress){
  const [x,y]=b.p;
  ctx.fillStyle='rgba(3,10,22,'+(.10+.21*progress)+')';
  ctx.beginPath();ctx.ellipse(x-1.5,y+1.3,15*b.scale,6*b.scale,0,0,Math.PI*2);ctx.fill();
}

function drawEaveWave(ctx,b,finale,ms,shot){
  const [x,y]=b.p;
  if(finale?.lights && b.eave && ms>=15600 && ms<19700 && !shot.reduced){
    const distance=Math.hypot(x-town.tree[0],2*(y-town.tree[1]));
    const phase=(ms-15600-distance*3.1)/1430;
    if(phase>0 && phase<1){
      ctx.save();ctx.globalAlpha=finale.lights*Math.sin(phase*Math.PI)**2;
      const points=b.eave.pts;
      const [gx,gy]=points[Math.floor(points.length/2)]??b.p;
      radial(ctx,gx,gy,20,13,[[0,'#fffde5'],[.23,'#ffdc95cc'],[1,'#ffae4100']]);
      ctx.restore();
    }
  }
}
function drawPlaza(ctx,settledScene,residents,occlusion,{
  guests:guestCount,spill,shot,giftGlow=0,t=0,inFilm,finale,ms,sales,close
}){
  const depth=clamp(state.gifts/snowLimit);
  const earned=donationBulbs(state.gifts);
  const count=inFilm?Math.max(earned,Math.ceil(shot.strand*bulbs.length)):earned;
  const ignition=inFilm?shot.strand:0;
  const treePower = inFilm ? .80 : Math.min(1,.80+.2*giftGlow);

  const actors=residents.map(r=>({kind:'resident',resident:r,p:r.p,depth:-r.p[1]}));
  const drawOrder=actors.length?sorted.concat(actors).sort((a,b)=>b.depth-a.depth):sorted;
  const highlights=[];
  for(const b of drawOrder) {
    if(b.kind==='resident'){
      const resident=b.resident;
      const [dx,dy]=[resident.p[0]-town.tree[0],resident.p[1]-town.tree[1]];
      const warmth=.80*spill*clamp((154-Math.hypot(dx,2*dy))/58);
      if(occlusion)ctx.save();
      if(!occlusion || clipResident(ctx,occlusion.depths,...resident.p,W)){
        drawResident(ctx,images.residents,resident,crowdLight[dx<0?1:0],warmth);
      }
      if(occlusion)ctx.restore();
      continue;
    }
    if(occlusion && b.kind!=='tree')continue;
    if(b.kind==='stone'){
      drawBedFaces(ctx,b.stone.faces,route,depth);
      continue;
    }
    if(b.kind==='plaza'){
      drawPlazaPiece(ctx,b.piece,route,depth,sales>0 || shot.burst>0);
      continue;
    }
    if(b.kind==='tree'){
      if(close)close.tree(ctx,'source-over');
      else ctx.drawImage(settledScene['tree-occlusion'],...(detail?treeRect:[0,0,W,H]));
      if(count){
        ctx.save();ctx.globalAlpha=.62*treePower;ctx.globalCompositeOperation='lighter';
        ctx.drawImage(treeUplight(count),...town.treeGlowOrigin);
        ctx.restore();
      }
      if(occlusion===backdrop && backdrop && !giftGlow)steadyTree(ctx,count);
      else drawTree(ctx,count,treePower,ignition,shot.yaw,giftGlow,t-burstStart);
      const gathered=inFilm && shot.burst<1?route.paths.filter(p=>p.progress(ms)===1).length:0;
      if(gathered && shot.burst<1){
        const [x,y]=town.tree,r=(5+gathered*2)*(1-shot.burst);
        radial(ctx,x,y,r,r*.70,[[0,'#fff3cd'],[.26,'#ffd790'],[1,'#ffbd6d00']]);
      }
      continue;
    }
    if(b.index>=guestCount) continue;
    const effect=!inFilm && flights.get(b.index);
    if(effect && !effect.landed)continue;
    if(effect?.landed){
      effect.settle();flights.delete(b.index);
      arrivals[b.index]=undefined;
    }
    const age=t-arrivals[b.index];
    const joined=!inFilm && qrJoins[b.index];
    if(joined && age>=0 && age<arrivalDuration){
      highlights.push([b.p,age]);
    }
    let progress = 1;
    if (!motion.matches && !inFilm && arrivals[b.index]!==undefined) progress = clamp((t-arrivals[b.index])/500);
    if(!progress)continue;
    const [x,y]=b.p;
    ctx.save();
    const drop=joined && !motion.matches && age<settleDuration?arrivalHeight(age,y):town.drop*(1-ease(progress));
    shopShadow(ctx,b,progress);
    const gain=joined && age<arrivalDuration?1+(motion.matches?.4:1.1)*(1-impactProgress(age,motion.matches))**2:1;
    drawShop(ctx,b,settledScene,sales,drop,gain);
    if(inFilm)drawEaveWave(ctx,b,finale,ms,shot);
    if(b.index===selected){
      ctx.strokeStyle='#f3d48a';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,y-9,26,20,0,0,Math.PI*2);ctx.stroke();
    }
    ctx.restore();
  }
  if (!inFilm && state.gifts && t>=giftStarAt && t<burstStart+stormDuration) {
    drawGiftStar(ctx,town,images['brass-topper'],t-giftStarAt,starLightAt(t),motion.matches);
  }
  return highlights;
}
// During the stationary close-up keep the undisturbed perimeter on screen.
// Cover both the old positions and new positions on seeks or skipped frames.
let hold;
function updateCloseUp(c,residents,previous){
  let left=675,top=242,right=941,bottom=537;
  for(const {p:[x,y]} of residents){
    left=Math.min(left,x-16);right=Math.max(right,x+16);
    top=Math.min(top,y-33);bottom=Math.max(bottom,y+12);
  }
  if(previous?.width===c.canvas.width){
    const m=c.getTransform();
    const x=Math.floor(m.a*Math.min(left,previous.left)+m.e);
    const y=Math.floor(m.d*Math.min(top,previous.top)+m.f);
    const r=Math.ceil(m.a*Math.max(right,previous.right)+m.e);
    const b=Math.ceil(m.d*Math.max(bottom,previous.bottom)+m.f);
    c.resetTransform();c.beginPath();c.rect(x,y,r-x,b-y);c.clip();c.setTransform(m);
  }
  return {width:c.canvas.width,left,top,right,bottom};
}
function paint(t,ms=filmTime(t),capture=false) {
  if (playing && ms>=filmDuration) {playing=false;elapsed=filmDuration;}
  if(!capture){playerControls(ms);stage.classList.toggle('in-ending',film);}
  const layers=film && !capture && realtime && prepared.layers;
  if(layers && heldTitle && ms>=titleAt)return;
  if(layers)heldTitle=ms>=titleAt;
  const shot=endingShot(ms,town,motion.matches);
  showCredits(shot.credits,shot.summary);
  if(layers?.movie)return;
  drawScene(ctx,t,ms,capture,film,layers,shot,filmWalkStart);
}
function drawScene(ctx,t,ms,capture,film,layers,shot,filmWalkStart){
  const previous=hold;hold=null;
  // Once the horizon is out of frame the sky is opaque. Skip the complete
  // scenery, depth and crowd passes until the film is stopped or scrubbed.
  if(shot.lift===H || (shot.reduced && ms>=24000)){
    paintSky(ctx,shot,null,0);
    return;
  }
  const lane=film && !shot.reduced && street.frame(ms,playing);
  if(lane && shot.walk===1){
    backdrop?.invalidateFrame();
    ctx.drawImage(lane,0,0,W,H);
    return;
  }
  const depth=clamp(state.gifts/snowLimit);
  // Finale lighting does not change the recorded purchase or donation totals.
  const sales=film?state.sales+(purchaseLimit-state.sales)*shot.glow:salesAt(t);
  let residents;
  if(layers?.crowd && ms>=14300)residents=[];
  else if(layers?.crowd && ms>=800)residents=layers.crowd(ms-800,false);
  else if(film && ms>=800){
    assembly??=gatherTown(town,route,walks.poses(state.sales,filmWalkStart+800,motion.matches));
    residents=assembly(ms-800,motion.matches);
  }else residents=walks.poses(sales,film?filmWalkStart+ms:t+walkOffset,motion.matches);
  const settledScene = settledFrames(depth);
  ctx.save();
  frameCamera(ctx,shot,W,H);
  const close=layers?.close?.width===ctx.canvas.width && ms>=10600 && ms<14000?layers.close:null;
  if(close)hold=updateCloseUp(ctx,residents,previous);
  const guestCount = state.guests;
  // One wave per finale. Excess purchases brighten the eaves and extra
  // donations add gold flakes, with a fixed rendering cost and duration.
  const finale=film?finaleExtras(actual??state):null;
  let settled = guestCount;
  while (!film && !motion.matches && settled && arrivals[settled-1] !== undefined && t < arrivals[settled-1]+(projection?settleDuration:500)) settled--;
  const giftGlow=film?0:giftLightAt(t);
  const spill=film?shot.plazaLight*(1-shot.flight):.4*giftGlow;
  // Keep the original per-fixture light curve during a payment transition.
  const cached=backdrop && !film && !capture && sales===state.sales &&
    (motion.matches ? t>=highlightUntil : typeof flightLayer.animate==='function');
  if(!cached)backdrop?.invalidateFrame();
  if(cached){
    const occupied=landedCount();
    const {ground,prop}=sceneryPass(settledScene,depth,occupied);
    backdrop.draw(ctx,sorted,occupied,sales,depth,ground,prop,residents);
    plazaGlow(ctx,spill);
  }else if(layers){
    if(layers.draw(ctx,shot,route,visibleStreet)){
      if(finale.lights && ms<19700){
        for(const b of sorted)if(b.index<guestCount)drawEaveWave(ctx,b,finale,ms,shot);
      }
      ctx.restore();
      paintSky(ctx,shot,lane,finale.gold);
      return;
    }
    if(close)close.glow(ctx,'screen');
    else plazaGlow(ctx,spill);
  }else groundPass(ctx,settledScene,depth,sales,settled,spill,shot);
  const highlights=drawPlaza(ctx,settledScene,residents,cached?backdrop:layers,{
    guests:guestCount,spill,shot,giftGlow,t,inFilm:film,finale,ms,sales,close
  });
  if(layers)duskPass(ctx,shot,shadeMask,outerMask);
  else shadeVillage(ctx,shot,shadeMask,outerMask);
  drawPathGlow(ctx,route,shot);
  for(const [p,age] of highlights)drawArrival(ctx,p,age,motion.matches);
  if(starStudy)drawStudyCue(ctx,shot,starStudy);
  drawStarKindling(ctx,shot);
  ctx.restore();
  paintSky(ctx,shot,lane,finale?.gold);
}
function paintSky(ctx,shot,lane,gold){
  drawSky(ctx,shot);
  if(shot.snow)drawEndingSnow(ctx,shot,W,H,gold);
  if(shot.curtain){
    ctx.save();ctx.globalAlpha=shot.curtain*.62;
    ctx.fillStyle='#052723';ctx.fillRect(0,0,W,H);ctx.restore();
  }
  ctx.save();
  frameCamera(ctx,shot,W,H);
  drawRisingStar(ctx,studyStar(shot,starStudy),images['brass-topper']);
  ctx.restore();
  if(lane && shot.walk){
    ctx.save();ctx.globalAlpha=shot.walk;
    ctx.drawImage(lane,0,0,W,H);
    ctx.restore();
  }

}
// Use the same scene limits as the live projection. Never loop over totals.
function finaleExtras(totals){
  const intensity=(n,limit)=>n>limit ? .64+.36*clamp((n-limit)/limit) : 0;
  return {lights:intensity(totals.sales,purchaseLimit),gold:intensity(totals.gifts,snowLimit)};
}
// Repeat seamless snow sheets at three distances. A burst changes their opacity;
// positions keep advancing even when another donation arrives mid-shower.
function snowSheet(size,count,minRadius,maxRadius,seed){
  const sheet=document.createElement('canvas');
  sheet.width=sheet.height=size;
  const brush=sheet.getContext('2d');
  function random(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;}
  for(let i=0;i<count;i++){
    const x=random()*size,y=random()*size,r=minRadius+random()*(maxRadius-minRadius);
    const opacity=.55+.4*random();
    // Wrap the edges of large, soft foreground flakes across the pattern seam.
    for(const dx of [0,x<r?size:-size])for(const dy of [0,y<r?size:-size]){
      const px=x+dx,py=y+dy;
      if(px+r<0 || px-r>size || py+r<0 || py-r>size)continue;
      const g=brush.createRadialGradient(px,py,0,px,py,r);
      g.addColorStop(0,'rgba(252,253,255,'+opacity+')');
      g.addColorStop(.43,'rgba(244,249,255,'+opacity*.85+')');
      g.addColorStop(1,'rgba(225,236,251,0)');
      brush.fillStyle=g;brush.fillRect(px-r,py-r,2*r,2*r);
    }
  }
  return weather.createPattern(sheet,'repeat');
}
let snowSheets;
function drawSnowLayers(brush,seconds,storm){
  snowSheets ??= [snowSheet(568,240,.85,2.6,74),snowSheet(668,160,2.3,5.6,310),snowSheet(825,77,5.4,11.5,940)];
  for(let i=0;i<snowSheets.length;i++){
    brush.save();
    const dx=(seconds*[10,23,46][i]+Math.sin(seconds*.66+i)*[4,8,17][i])%[568,668,825][i];
    const dy=(seconds*[37,84,163][i])%[568,668,825][i];
    brush.translate(dx,dy);
    brush.globalAlpha=storm*[.86,.96,.89][i];brush.fillStyle=snowSheets[i];
    brush.fillRect(-dx,-dy,W,H);
    brush.restore();
  }
}
let stormFrom=0,stormStart=-Infinity;
function stormAt(t){
  const age=t-stormStart;
  if(!state.gifts || age>=stormDuration || motion.matches)return 0;
  return (stormFrom+(1-stormFrom)*ease(age/680))*(1-ease((age-3100)/(stormDuration-3100)));
}
// A separate sparse layer has no haze, camera blur or foreground storm flakes.
const driftingFlakes = Array.from({length:96}, (_,i) => {
  const fraction = n => n - Math.floor(n);
  return {x:W*fraction(i*.61803399+.23), y:H*fraction(i*.75487767+.41),
          speed:14+18*fraction(i*.41421356), radius:.9+1.4*fraction(i*.32471796)};
});
function drawDrift(t, amount) {
  const count = Math.ceil(8 + 88*amount);
  const seconds = t/1000;
  weather.fillStyle = 'rgba(255,246,229,.62)';
  weather.beginPath();
  for (let i=0; i<count; i++) {
    const flake = driftingFlakes[i];
    const x = (flake.x + seconds*5 + 8*Math.sin(seconds*.29+i) + W) % W;
    const y = (flake.y + seconds*flake.speed) % H;
    weather.moveTo(x+flake.radius,y);
    weather.arc(x,y,flake.radius,0,Math.PI*2);
  }
  weather.fill();
}
// Reuse the transparent weather layer so a quiet village stays cached between
// glints. Sleep through the pauses, even when there are no purchases or snow.
let glint, glintTimer, nextGlint=0;
function idleLights(t,quiet) {
  if(!quiet){
    clearTimeout(glintTimer);
    glintTimer=glint=null;
    nextGlint=0;
    return;
  }
  if(glint && (t-glint.start>=1600 || glint.layout!==layoutRevision || glint.index>=state.guests)){
    glint=null;
  }
  if(!glint && !glintTimer){
    if(!nextGlint) nextGlint=t+1200;
    if(t<nextGlint){
      glintTimer=setTimeout(()=>{glintTimer=null;schedule();},nextGlint-t+16);
    }else{
      const occupied=town.buildings.slice(0,state.guests);
      const eaves=occupied.filter(b=>b.eave?.pts.length);
      const shop=eaves[Math.floor(Math.random()*eaves.length)];
      const points=shop?.eave.pts ?? [town.lamps[Math.floor(Math.random()*town.lamps.length)].bulb];
      glint={points,start:t,index:occupied.indexOf(shop),layout:layoutRevision};
      nextGlint=t+3000+Math.random()*1900;
    }
  }
  return glint;
}
let lastDriftFrame = -Infinity;
function snowfall(t) {
  const storm=film ? 0 : stormAt(t);
  const drift = motion.matches || film || projection ? 0 : clamp(state.gifts/snowLimit);
  const sparkle=idleLights(t,!film && !motion.matches && !storm && t>=highlightUntil);
  if((drift || sparkle) && !storm && giftFocus.hidden && t-lastDriftFrame<40) return true;
  if(storm || drift || sparkle || lastWeather) weather.clearRect(0,0,W,H);
  if(sparkle){
    weather.save();
    frameCamera(weather,endingShot(0,town,false),W,H);
    glimmer(weather,sparkle.points,t-sparkle.start);
    weather.restore();
    lastDriftFrame=t;
  }
  if(drift) {
    drawDrift(film ? filmTime(t) : t,drift);
    lastDriftFrame=t;
  }
  if(storm){
    weather.fillStyle='rgba(29,28,26,'+.09*storm+')';
    weather.fillRect(0,0,W,H);
    drawSnowLayers(weather,t/1000,storm);
    giftFocus.hidden=false;
    giftFocus.style.opacity=storm.toFixed(3);
  }else if(lastWeather){
    giftFocus.hidden=true;
  }
  lastWeather=Boolean(storm || drift || sparkle);
  return lastWeather;
}
function schedule(){if(!tablet && !encoder && town && !frame && !prepared.busy)frame=requestAnimationFrame(tick);}
function tick(t){
  frame=0;
  if(prepared.busy)return;
  const last=state.guests-1;
  const falling=!flights.has(last) && t<(arrivals[last]??-Infinity)+530;
  const moving=playing || (!film && (t<highlightUntil || (!motion.matches && (falling || t<lightStart+880))));
  const lighting=!film && t<burstStart+stormDuration;
  const walking=!film && !motion.matches && state.sales>=50;
  // The Preview flurry has its own canvas. Only repaint the entire town
  // for the slower lamp shimmer, preserving full-rate arrivals and playback.
  const lightInterval=preview && t-burstStart>1500 && t-burstStart<stormDuration-3400?95:38;
  const lightFrame=lighting && (!preview || t-lastWalkFrame>=lightInterval);
  if(dirty || moving || lightFrame || (walking && t-lastWalkFrame>=45)){
    paint(t);dirty=false;lastWalkFrame=t;
  }
  const snowing=snowfall(t);
  if(walking || moving || lighting || (snowing && !film)){
    dirty=moving || (lighting && (!preview || t+lightInterval>=burstStart+stormDuration));
    schedule();
  }
}
function compositeTown(target){
  const {width,height}=target.canvas;
  target.drawImage(canvas,0,0,width,height);
}
const logos=Array.from(document.querySelectorAll('.credit-logos img'));
let heldTitle=false;
const prepared=realtime?realtimeEnding({
  prepare:prepareLayers,
  key:()=>preview?null:wallKey,
  clock:()=>({playing,watching:film,seconds:Math.floor(filmTime(performance.now())/1000)}),
  play(){
    cancelFlights();arrivals=[];highlightUntil=-Infinity;
    byId('play-ending').click();
  },
  pause:()=>byId('pause-ending').click(),
  stop:stopEnding,
  duration:filmDuration/1000
}):preparedEnding({
  stage,duration:filmDuration,filmWidth,
  snapshot:projection && !encoder?()=>wallScene:null,
  key:()=>JSON.stringify([version,'alpine-2',location.search,motion.matches,
    wallKey || [state.guests,state.sales,state.gifts]]),
  assets:async()=>{
    await Promise.all([motion.matches?null:street.prepare(),document.fonts.ready,...logos.map(logo=>logo.decode())]);
  },
  begin(still){
    stopEnding();paint(performance.now());compositeTown(still);
    still.drawImage(byId('weather'),0,0);
    beginFilm();showCredits(0);
    for(const id of ['play-ending','pause-ending','stop-ending','ending-seek'])byId(id).disabled=true;
  },
  async render(target,ms){
    if(!motion.matches)await street.seek(ms);
    // Reuse the still village beneath the closing title. Seeking in the
    // interactive player always renders the requested frame from scratch.
    if(ms===0 || !heldTitle){
      paint(performance.now(),ms,true);
      heldTitle=ms>=titleAt;
    }
    compositeTown(target);
  },
  finish(){
    film=false;assembly=undefined;showCredits(0);stopEnding();
  }
});
function expanded(on){
  if(projection)return;
  const player=document.querySelector('.ending-player');
  if(on) stage.append(player);
  else document.querySelector('main').insertBefore(player,document.querySelector('footer'));
  stage.classList.toggle('expanded',on);
  stage.classList.toggle('show-player',on);
  document.body.style.overflow=on?'hidden':'';
  (on?byId('collapse'):byId('expand')).focus();
}
stage.addEventListener('click',e=>{
  if(!stage.classList.contains('expanded') || e.target.closest('button,.ending-player'))return;
  stage.classList.toggle('show-player');
});
byId('expand').onclick=()=>expanded(true);
byId('collapse').onclick=()=>expanded(false);
document.addEventListener('keydown',e=>{if(e.key==='Escape' && stage.classList.contains('expanded'))expanded(false);});
motion.addEventListener('change',()=>{
  cancelFlights();arrivals=[];highlightUntil=-Infinity;
  prepared.invalidate('모션 설정이 바뀌었어요. 엔딩을 다시 준비해 주세요.');dirty=true;schedule();
});
byId('reset').onclick=()=>{
  byId("gifts").max = 150;
  prepared.invalidate('현재 수치로 영상을 준비할 수 있어요.');
  history.clear();walks?.reset();
  stopEnding();
  Object.assign(state,{guests:0,sales:0,gifts:0});
  lightFrom=0;lightStart=burstStart=stormStart=giftStarAt=-Infinity;arrivals=[];dirty=true;refreshControls();schedule();
};
byId('play-ending').onclick=()=>{
  if(playing || !town) return;
  if(elapsed>=filmDuration){elapsed=0;street.reset();}
  const movie=realtime && prepared.layers?.movie;
  beginFilm();playing=true;started=performance.now();
  if(movie){
    const {video}=movie;
    function fallback(error){
      if(prepared.layers?.movie!==movie || error?.name==='AbortError')return;
      elapsed=filmTime(performance.now());started=performance.now();
      movie.dispose();prepared.layers.movie=null;prepared.layers.fallback=true;
      heldTitle=false;dirty=true;schedule();
      console.warn('Returning to live playback',error);
    }
    if(!elapsed)movie.initialDrops=video.getVideoPlaybackQuality?.().droppedVideoFrames;
    video.hidden=false;
    video.onerror=()=>fallback(video.error);
    if(video.ended)video.currentTime=0;
    video.play().catch(fallback);
  }else if(!motion.matches)street.load();
  playerControls(elapsed);dirty=true;schedule();
};
byId('pause-ending').onclick=()=>{
  elapsed=filmTime(performance.now());playing=false;
  street.pause();
  if(realtime)prepared.layers?.movie?.video.pause();
  playerControls(elapsed);dirty=true;schedule();
};
byId('stop-ending').onclick=stopEnding;
function seekTo(seconds) {
  elapsed=Math.max(0,Math.min(filmDuration,seconds*1000));
  started=performance.now();beginFilm();
  if(realtime && prepared.layers?.movie)prepared.layers.movie.video.currentTime=elapsed/1000;
  if(elapsed>=filmDuration) playing=false;
  playerControls(elapsed);dirty=true;schedule();
}
let dragPointer=null;
function seekPointer(e){
  const box=seek.getBoundingClientRect();
  seek.value=String(clamp((e.clientX-box.left)/box.width)*filmDuration/1000);
  seekTo(seek.valueAsNumber);
}
seek.onpointerdown=e=>{
  if(!e.isPrimary || e.button!==0 || dragPointer!==null)return;
  e.preventDefault();seek.focus({preventScroll:true});
  dragPointer=e.pointerId;seek.setPointerCapture(dragPointer);
  resumeAfterScrub=playing;scrubbing=true;playing=false;
  seekPointer(e);
};
function finishScrub(e){
  if(e.pointerId!==dragPointer)return;
  dragPointer=null;scrubbing=false;
  playing=resumeAfterScrub && elapsed<filmDuration;
  resumeAfterScrub=false;started=performance.now();
  playerControls(elapsed);dirty=true;schedule();
}
seek.onpointermove=e=>{
  if(e.pointerId!==dragPointer)return;
  if(!(e.buttons&1)){finishScrub(e);return;}
  seekPointer(e);
};
seek.onpointerup=seek.onlostpointercapture=seek.onpointercancel=finishScrub;
seek.oninput=()=>seekTo(seek.valueAsNumber);
seek.onkeydown=e=>{
  const delta={ArrowRight:1,ArrowUp:1,ArrowLeft:-1,ArrowDown:-1,PageUp:5,PageDown:-5};
  let target;
  if(e.key==='Home') target=0;
  else if(e.key==='End') target=filmDuration/1000;
  else if(Object.hasOwn(delta,e.key))target=seek.valueAsNumber+delta[e.key];
  else return;
  e.preventDefault();seekTo(target);
};
for(const input of controls) input.oninput=()=>change(input.id,input.valueAsNumber);
for(const button of document.querySelectorAll('[data-increment]')) {
  const key = button.dataset.increment;
  button.onclick = () => change(key, state[key]+1, true);
}
async function start(){
  const loadJSON = name => fetch('layers/'+name+'.json'+version).then(response => {
    if (!response.ok) throw Error(name);
    return response.json();
  });
  const loadImages=(names,folder='')=>Promise.all(names.map(async name=>{
    const img=new Image();img.src='layers/'+folder+name+(name==='pavement'?'.png':'.webp')+version;
    await img.decode();return [name,img];
  }));
  async function scenery(){
    if(highRes){
      try{
        const layers=await loadImages(['ground','ground-cover','buildings','buildings-cover','tree'],'projection/');
        detail=true;
        return layers;
      }catch(error){console.warn('Using standard village layers',error);}
    }
    return loadImages(['ground','ground-dusting','ground-deep','buildings','buildings-dusting','buildings-deep','shop-details']);
  }
  const [data, festival, common, layers]=await Promise.all([
    loadJSON('scene'), loadJSON('festival'),
    loadImages(['shop-light','snow-window-glow','tree-glow','pavement','tree-occlusion','brass-topper','roadside-snow','residents']),
    scenery()
  ]);
  images=Object.fromEntries([...common,...layers]);town=data;
  // Cut the actual needle silhouette out of the exposure pass, including its
  // gaps. Shop windows, paving and the crowd all dim around the existing fir.
  shadeMask=snowCanvas(images['tree-occlusion']);
  const shade=shadeMask.getContext('2d');
  shade.fillStyle='#100d13';shade.fillRect(0,0,shadeMask.width,shadeMask.height);
  shade.globalCompositeOperation='destination-out';shade.drawImage(images['tree-occlusion'],0,0);
  outerMask=snowCanvas(shadeMask);
  const outer=outerMask.getContext('2d');outer.drawImage(shadeMask,0,0);
  outer.globalCompositeOperation='destination-out';
  outer.translate(town.tree[0],town.tree[1]-14);outer.scale(175,94);
  const opening=outer.createRadialGradient(0,0,0,0,0,1);
  opening.addColorStop(0,'white');opening.addColorStop(.63,'white');opening.addColorStop(1,'transparent');
  outer.fillStyle=opening;outer.fillRect(-1,-1,2,2);
  crowdLight=[-1,1].map(side=>{
    const tile=document.createElement('canvas');tile.width=tile.height=64;
    const c=tile.getContext('2d');
    const glow=c.createLinearGradient(32+24*side,13,32-18*side,49);
    glow.addColorStop(0,'#ffe8bab8');glow.addColorStop(.43,'#ffcc8754');glow.addColorStop(1,'#f8a35400');
    c.fillStyle=glow;c.fillRect(0,0,64,64);
    const sheet=snowCanvas(images.residents),brush=sheet.getContext('2d');
    brush.drawImage(images.residents,0,0);brush.globalCompositeOperation='source-atop';
    brush.fillStyle=brush.createPattern(tile,'repeat');brush.fillRect(0,0,sheet.width,sheet.height);
    return sheet;
  });
  if(detail)images['tree-occlusion']=images.tree;
  else{
    const signedBuildings=snowCanvas(images.buildings);
    const brush=signedBuildings.getContext('2d');
    brush.drawImage(images.buildings,0,0);
    brush.drawImage(images['shop-details'],0,0);
    images.buildings=signedBuildings;
  }
  plan=streetPlan(town);
  scatterAdmissions(town,festival);
  const basis=new Map(town.roads.map(r=>[String(r.cell),r.p]));
  const [ox,oy]=basis.get('0,0'), [xx,xy]=basis.get('1,0'), [yx,yy]=basis.get('0,1');
  town.buildings.forEach((b,i)=>{
    const frontage=b.frontage;
    const [x,y,dx,dy]=frontage??[0,0,0,0];
    const scale=b.scale??1;
    const ax=x+dx*.82*scale, ay=y+dy*.82*scale;
    const step=frontage ? plan.stepAt(ox+ax*(xx-ox)+ay*(yx-ox),oy+ax*(xy-oy)+ay*(yy-oy)) : plan.stepAt(...b.p);
    b.lightStep=festival.buildings[i].step=step;
    if(festival.buildings[i].eave) festival.buildings[i].eave.step=step;
  });
  festival.lampSteps=town.lamps.map(l=>l.step=plan.stepAt(...l.base));
  for (const group of festival.decorations) {
    const pts=group.pts??group.wire;
    if(pts?.length){const mid=pts[Math.floor(pts.length/2)];group.step=plan.stepAt(mid[0],mid[1]+12);}
  }
  if(!projection)selected=town.buildings.findIndex(b=>b.venue===query.get('venue') && b.colorway===query.get('colorway'));
  if(selected>=0 && state.guests<selected+1) {
    state.guests=selected+1;
    history.record('guests',state.guests);
  }
  route=endingRoute(town);
  // Keep the clear area on the fir in the same 16:9 coordinates as the live map.
  ctx.save();
  frameCamera(ctx,endingShot(0,town,motion.matches),W,H);
  const focus=ctx.getTransform().transformPoint({x:town.tree[0],y:(town.tree[1]+town.star[1])/2});
  ctx.restore();
  giftFocus.style.setProperty('--focus-x',100*focus.x/W+'%');
  giftFocus.style.setProperty('--focus-y',100*focus.y/H+'%');
  walks=residentWalks(town,route,plan);
  walks.setSales(state.sales,performance.now()+walkOffset);
  bed=treeBed(route.world(town.tree));
  planters=plazaPieces(town);
  // Static objects participate in the same back-to-front pass at every occupancy.
  const slots=town.buildings.map((b,i)=>({...b,...festival.buildings[i]}));
  const plazaObjects=[
    ...bed.stones.map(stone=>({kind:'stone',stone,depth:-route.map([stone.x,stone.z])[1]})),
    ...planters.map(piece=>({kind:'plaza',piece,depth:-route.map([piece.x,piece.z])[1]})),
    {kind:'tree',depth:-town.tree[1]}
  ];
  for(const b of plazaObjects){
    if(b.kind==='tree')b.p=town.tree;
    if(b.kind==='stone')b.p=route.map([b.stone.x,b.stone.z]);
    if(b.kind==='plaza')b.p=route.map([b.piece.x,b.piece.z]);
  }
  drawStreetLights=streetLights(town,festival);
  function layout(buildings){
    town.buildings=buildings;
    festival.buildings=buildings;
    sorted=buildings.map((b,index)=>({...b,index})).concat(plazaObjects).sort((a,b)=>b.depth-a.depth);
    drawReflections=frontageReflections(town,festival,images.pavement);
  }
  layout(slots);
  visibleStreet=streetMask();
  pathLights=pathLanterns(town,images.pavement,plan);
  if(highRes || (preview && !encoder)){
    resizeProjection();
    if(!encoder){
      window.addEventListener('resize',resizeProjection);
      // Moving the window to another display can change DPR without changing its CSS size.
      function followDisplay(){
        matchMedia(`(resolution: ${devicePixelRatio}dppx)`).addEventListener('change',()=>{
          resizeProjection();followDisplay();
        },{once:true});
      }
      followDisplay();
    }
  }
  refreshControls(); byId('loading').hidden=true; schedule();
  byId('prepare-ending').disabled=false;
  if(projection){
    const {assignPlots,wallPlayer}=await import('./wall.js?v=9');
    let layoutKey;
    const player=wallPlayer((totals,picks,first,event,round,joins=[],closed=false)=>{
      const key=JSON.stringify([round,totals,picks]);
      if(key===wallKey)return;
      prepared.invalidate('현재 집계로 엔딩을 준비할 수 있어요.');
      const resetLayout=first || (event?.field==='guests' && event.action==='set') ||
        wallScene?.picks.some((pick,i)=>pick!==picks[i]);
      const giftsChanged=first || totals.gifts!==wallScene?.totals.gifts;
      wallScene={totals,picks,round};
      wallKey=key;
      actual=totals;
      const nextLayout=picks.join(',');
      if(layoutKey!==nextLayout){
        layoutRevision++;
        layout(assignPlots(slots,picks,route));
        layoutKey=nextLayout;
      }
      if(first){
        walks.reset();arrivals=[];lightStart=burstStart=stormStart=giftStarAt=-Infinity;
      }
      qrJoins=joins;
      const prior=state.guests;
      const previousSales=state.sales,previousGifts=state.gifts;
      const added=picks.length>prior;
      change('guests',picks.length);
      change('sales',Math.min(totals.sales,purchaseLimit));
      if(giftsChanged){
        const addedGift=!first && event?.action==='add' && event.field==='gifts' && event.value>0;
        const celebrate=!closed && (event?.snowAge!=null ? event.snowAge<snowEnd : addedGift);
        change('gifts',Math.min(totals.gifts,snowLimit),celebrate,event);
      }
      if(resetLayout){
        backdrop?.reset();
        cancelFlights();arrivals=[];highlightUntil=-Infinity;
      }else{
        if(previousSales!==state.sales || previousGifts!==state.gifts){
          for(const effect of flights.values())effect.refresh();
        }
        if(!tablet && added && arrivals.length){
          if(!motion.matches && flightLayer.animate && !encoder){
            for(let i=prior;i<picks.length;i++)queueFlight(i);
          }else if(event?.action==='join')highlightUntil=(arrivals.at(-1)??-Infinity)+arrivalDuration;
        }
      }
      if(first || (event?.action==='set' && event.field==='sales')){
        lightStart=-Infinity;
        walks.setSales(state.sales,performance.now()+walkOffset);
      }
      refreshControls();dirty=true;schedule();
      if(first && realtime && closed)prepared.restore();
    },realtime?prepared:null);
    if(highRes && realtime){
      player.configure=({quality,preparation})=>{
        if(film || prepared.busy || !['auto','1080p','4k'].includes(quality) ||
           !['live','movie'].includes(preparation))return false;
        if(output.quality===quality && output.preparation===preparation)return true;
        prepared.invalidate('송출 설정이 바뀌었어요. 엔딩을 다시 준비해 주세요.');
        output={quality,preparation};
        resizeProjection();
        return true;
      };
    }
    player.treeLights={
      tree:town.tree,star:town.star,topper:images['brass-topper'],
      lamps:town.lamps,
      lampPower:lamp=>lightLevel(state.sales,lamp.step)
    };
    player.snowActors=()=>{
      const {sales,guests,gifts}=state,depth=gifts/snowLimit;
      const scene=settledFrames(depth);
      return sorted.filter(b=>b.kind||b.index<guests).map(b=>({
          p:b.p,
          paint(c,mask=false){
            if(b.kind==='tree'){
              if(detail)c.drawImage(scene['tree-occlusion'],...treeRect);
              else c.drawImage(scene['tree-occlusion'],...treeRect,...treeRect);
              const n=donationBulbs(gifts);
              if(n && !mask){
                c.save();
                c.globalCompositeOperation='lighter';
                c.globalAlpha=.62;
                c.drawImage(treeUplight(n),...town.treeGlowOrigin);
                c.restore();
                // Earned bulbs stay on beneath the tablet's temporary light sweep.
                drawTree(c,n,1,0,0,0,0);
              }
            }else if(b.kind==='plaza')drawPlazaPiece(c,b.piece,route,depth,sales>0);
            else if(b.kind==='stone')drawBedFaces(c,b.stone.faces,route,depth);
            else drawShop(c,b,scene,mask?0:sales,0);
          }
        }));
    };
    if(tablet || preview){
      const road=snowCanvas({width:W,height:H}),brush=road.getContext('2d');
      player.lookout=()=>{
        const {sales,guests,gifts}=state,depth=gifts/snowLimit;
        const scene=settledFrames(depth);
        brush.drawImage(lookoutGround(scene.ground,depth),0,0,W,H);
        drawBedFaces(brush,bed.floor,route,depth);
        pathLights.ground(brush,sales);
        drawReflections(brush,sales,guests,depth);
        pathLights.lanterns(brush,sales);
        drawStreetLights(brush,sales);
        const actors=player.snowActors();
        return {road,actors};
      };
    }
    player.clearFilm=()=>prepared.invalidate('집계를 다시 열었어요.');
    if(encoder)player.encode=(progress,signal)=>{
      stage.classList.add('preparing-film');
      beginFilm();
      return prepared.encode(progress,signal);
    };
    return player;
  }
  prepared.restore();
}
const loaded=start().catch(error=>{
  byId('loading').hidden=false;
  byId('loading').textContent='마을을 열 수 없어요. 새로고침해 주세요.';
  console.error(error);
});
if(projection)window.villageWall=loaded;
