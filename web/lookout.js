// The observatory looks down from the near edge of the same village. Project
// each street row by depth, then place the wall's actual upright shop sprites.
const scale=y=>.94/(1-.00047*y);
export const groundY=y=>110+.73*y*scale(y);
const clamp=n=>Math.max(0,Math.min(1,n));
export function wallPoint(point,dx=0,dy=0){
  const h=point.y*1000-110;
  const y=h/(.73*.94+.00047*h);
  const offset=(point.x-.5)*1500,x=offset/scale(y);
  // Clamp the center only. Clamping each flake would pile them up along an edge.
  const row=h+dy,depth=row/(.73*.94+.00047*row);
  return {
    x:clamp(.5+x*1.22/1600)+((offset+dx)/scale(depth)-x)*1.22/1600,
    y:clamp(.5+(y-450)*1.22/900)+(depth-y)*1.22/900,
    depth,scale:scale(depth)
  };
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

// Store the ground depth of the nearest solid sprite at each pixel. Build once
// per scene change, so flakes only need a lookup as they pass a roof or branch.
export function snowDepth(actors,tree,view='both'){
  function canvas(width,height){
    const c=document.createElement('canvas');
    c.width=width;c.height=height;
    return c.getContext('2d',{willReadFrequently:true});
  }
  const tablet=view!=='wall'&&canvas(1500,1000),wall=view!=='tablet'&&canvas(1600,900);
  const tile=canvas(144,144),fir=canvas(200,260);
  if(wall)wall.setTransform(1.22,0,0,1.22,-176,-99);
  for(const {p,paint} of actors){
    const [x,y]=p;
    const stamp=x===tree[0]&&y===tree[1]?fir:tile;
    const {width,height}=stamp.canvas;
    const left=x-width/2,top=y-height+38;
    stamp.clearRect(0,0,width,height);
    stamp.save();stamp.translate(-left,-top);paint(stamp,true);stamp.restore();
    stamp.save();
    stamp.globalCompositeOperation='source-in';
    stamp.fillStyle='rgb('+Math.round(y*255/900)+' 0 0)';
    stamp.fillRect(0,0,width,height);
    stamp.restore();
    if(wall)wall.drawImage(stamp.canvas,left,top);
    if(!tablet)continue;
    tablet.save();
    treeCamera(tablet,p);
    tablet.drawImage(stamp.canvas,left-x,top-y);
    tablet.restore();
  }
  function sampler(c){
    const {width,height}=c.canvas;
    const data=c.getImageData(0,0,width,height).data;
    return (x,y,depth)=>{
      if(x<0||x>=width||y<0||y>=height)return false;
      const i=4*(Math.floor(y)*width+Math.floor(x));
      // Translucent halos and shadows do not block the snow.
      return data[i+3]>175 && data[i]*900/255>depth+2;
    };
  }
  return {tablet:tablet&&sampler(tablet),wall:wall&&sampler(wall)};
}
