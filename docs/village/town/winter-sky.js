import {alpineLayers} from './alpine.js?v=1';

const unit=x=>Math.max(0,Math.min(1,x));
function ease(t,a,b){
  const u=unit((t-a)/(b-a));
  return u*u*(3-2*u);
}

// A ramp into a steady tilt through the valley. Only the foreground clamps
// at one screen height. Distant ridges continue to travel behind the firs.
export function altitude(seconds){
  const t=Math.max(0,seconds-16);
  return 148*(t<1.8?t*t/3.6:t-.9);
}
const W=1600,H=900;
function skyPlate(){
  const sky=document.createElement('canvas');
  sky.width=W;sky.height=2300;
  const c=sky.getContext('2d',{alpha:false});
  let seed=2601;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const g=c.createLinearGradient(0,0,0,sky.height);
  for(const [p,color] of [[0,'#040e19'],[.27,'#08172a'],[.41,'#0e2342'],[.64,'#25416a'],[.76,'#736c8b'],[.84,'#be8d88'],[1,'#c79c80']])g.addColorStop(p,color);
  c.fillStyle=g;c.fillRect(0,0,W,sky.height);
  c.globalCompositeOperation='lighter';
  function haze(x,y,r,color,power){
    const glow=c.createRadialGradient(x,y,0,x,y,r);
    glow.addColorStop(0,color);glow.addColorStop(1,'transparent');
    c.fillStyle=glow;c.globalAlpha=power;c.fillRect(x-r,y-r,2*r,2*r);
  }
  // A diagonal spine of warm dust, with two cooler arms and dark gaps.
  const band=y=>-210+1.03*y+98*Math.sin(y*.007);
  for(let i=0;i<600;i++){
    const y=random()*1610,x=band(y)+(random()+random()-1)*295;
    haze(x,y,24+random()*115,i%3?'#6369a2':'#d1a387',(.007+.036*random())*(1-ease(y,900,1560)));
  }
  for(let i=0;i<9100;i++){
    const y=random()*2000;
    const x=i%3?band(y)+(random()+random()+random()-1.5)*260:random()*W;
    if(x<0 || x>W)continue;
    const power=(.21+.78*random())*(1-.82*ease(y,900,1950));
    const r=.25+random()**8*(i%3?.76:1.28);
    if(r>1.15)haze(x,y,r*5,'#afd5ff',power*.32);
    c.globalAlpha=power;c.fillStyle=i%4?'#dee9ff':'#ffdfa3';
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
  }
  return sky;
}
let sky,ridges;
export function prepareSky(width){
  if(!sky)sky=skyPlate();
  const scale=Math.max(width/W,width>1800?2:1);
  if(!ridges || ridges[0].canvas.width<W*scale)ridges=alpineLayers(scale);
}
export function drawSky(c,shot){
  if(!shot.flight)return;
  const t=shot.seconds;
  const a=altitude(t);
  if(t<15.25)return;
  prepareSky(c.canvas.width);
  c.save();
  // Sky scrolls past the last ridge and gently eases into the credit frame.
  const travel=Math.min(a,altitude(37.8));
  const end=Math.max(0,travel-altitude(34));
  const top=shot.reduced?-360:-1920+.55*(travel-end*end/(2*148*3.8));
  // Anchor the nearest trees to the actual top edge of the moving terrain.
  // More distant planes share the tilt, with less sideways expansion.
  const horizon=a+H/2-shot.focusY*shot.zoom;
  if(!shot.reduced && horizon<-150){c.restore();return;}
  const edge=Math.min(H,horizon+26);
  if(shot.reduced)c.globalAlpha=ease(t,20,24);
  if(shot.reduced || horizon>195){
    const height=shot.reduced?H:Math.min(H,horizon*.66-96);
    c.drawImage(sky,0,-top,W,height,0,0,W,height);
  }
  if(!shot.reduced){
    for(const {canvas,top,bottom,speed,depth} of ridges){
      const scale=1/(1-(1-1/shot.zoom)*depth);
      const y=top*scale+speed*horizon;
      if(y>=H)continue;
      // Crop each plate at the opaque ridge in front of it.
      const end=speed===1?H:speed===.87?edge:
        Math.min(edge,speed===.66?horizon*.76-90:horizon*.87-114);
      const height=Math.min((end-y)/scale,bottom-top);
      if(height<=0)continue;
      const x=(W/2-shot.focusX)*depth*scale+(1-scale)*W/2;
      c.drawImage(canvas,0,0,canvas.width,height*canvas.width/W,x,y,W*scale,height*scale);
    }
  }
  c.restore();
}

export function starFlare(c,shot){
  if(shot.reduced || shot.seconds<22)return;
  const t=shot.seconds;
  const pulse=center=>Math.max(0,1-Math.abs(t-center)/.86)**2;
  const strength=.34*pulse(23.39)+.62*pulse(32.74)+pulse(37.8);
  if(!strength)return;
  c.save();c.globalCompositeOperation='lighter';
  c.globalAlpha=.64*strength;
  const halo=c.createRadialGradient(0,0,0,0,0,122);
  halo.addColorStop(0,'#ffda81');halo.addColorStop(1,'transparent');
  c.fillStyle=halo;c.fillRect(-122,-122,244,244);
  for(const r of [176,80]){
    c.rotate(Math.PI/2);
    const g=c.createLinearGradient(-r,0,r,0);
    g.addColorStop(0,'transparent');g.addColorStop(.5,'#fff2cf');g.addColorStop(1,'transparent');
    c.fillStyle=g;c.beginPath();c.moveTo(-r,0);c.lineTo(0,2);c.lineTo(r,0);c.lineTo(0,-2);c.fill();
  }
  c.restore();
}
