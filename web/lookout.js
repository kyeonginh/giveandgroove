// The observatory looks down from the near edge of the same village. Project
// each street row by depth, then place the wall's actual upright shop sprites.
const scale=y=>.94/(1-.00047*y);
const groundY=y=>110+.73*y*scale(y);
const clamp=n=>Math.max(0,Math.min(1,n));
export function wallPoint(point){
  const h=point.y*1000-110;
  const y=h/(.73*.94+.00047*h);
  const x=(point.x-.5)*1500/scale(y);
  return {x:clamp(.5+x*1.22/1600),y:clamp(.5+(y-450)*1.22/900)};
}

export function paintLookout(canvas,{road,actors}){
  const c=canvas.getContext('2d');
  // Extend only the distant forest into darkness. Village coordinates stay fixed.
  c.fillStyle='#070907';c.fillRect(0,0,1500,1000);
  for(let v=0;v<1000;v++){
    const row=v<240?110+130*v/240:v;
    const y=(row-110)/(.73*.94+.00047*(row-110)),s=scale(y);
    const z=clamp(v/240);
    c.globalAlpha=z*z*(3-2*z);
    c.drawImage(road,0,y,1600,1.4,750-800*s,v,1600*s,1);
  }
  c.globalAlpha=1;
  for(const {p,paint} of actors){
    const [x,y]=p,s=scale(y);
    c.save();c.translate(750+(x-800)*s,groundY(y));c.scale(s,s);
    c.translate(-x,-y);paint(c);c.restore();
  }
  const haze=c.createLinearGradient(0,0,0,340);
  haze.addColorStop(0,'#070b0d55');haze.addColorStop(.44,'#060907bf');haze.addColorStop(1,'#09100e00');
  c.fillStyle=haze;c.fillRect(0,0,1500,340);
  const shade=c.createRadialGradient(750,515,310,750,515,866);
  shade.addColorStop(0,'#030d0b00');shade.addColorStop(1,'#03090abd');
  c.fillStyle=shade;c.fillRect(0,0,1500,1000);
}

// Project the upright tree with exactly the same origin as its baked sprite.
export function treeCamera(ctx,[x,y]){
  const s=scale(y);
  ctx.translate(750+(x-800)*s,groundY(y));ctx.scale(s,s);
}
