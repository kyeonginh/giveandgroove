import {endingShot,frameCamera,shadeVillage} from './ending.js?v=35';
import {drawEndingPaths} from './ending-roads.js?v=8';

function surface(width,height){
  const layer=document.createElement('canvas');
  layer.width=width;layer.height=height;
  return layer;
}

// Build each view at display density. The close view supplies the centre of
// the zoom instead of stretching a crop from the wide view. No movie encoder.
export async function buildLayers({town,canvas,sorted,guests,sales,limit,ground,prop,checkpoint,settledDepths,settledPlaza}){
  const {width:W,height:H}=town;
  const width=canvas.width,height=canvas.height;
  const opening=endingShot(0,town,false),near=endingShot(12000,town,false);
  // Reserve the entire landscape for the pullback, retaining the same pixel
  // density as the opening crop. The close plate still covers the full display.
  const wide={...opening,zoom:1};
  const extra=Math.ceil(width*opening.zoom/16)*16;
  const objects=sorted.filter(b=>b.kind?b.kind!=='tree':b.index<guests);
  let done=0;
  const count=sales<limit?4:2;
  async function layer(shot,level){
    const target=shot===wide?surface(extra,extra*9/16):surface(width,height);
    const c=target.getContext('2d',{alpha:false});
    if(!c)throw Error('Canvas unavailable');
    c.scale(target.width/W,target.height/H);
    frameCamera(c,shot,W,H);
    ground(c,level);
    for(const b of objects)prop(c,b,level,false);
    // Flush deferred drawing before play, while the normal wall is still visible.
    c.getImageData(0,0,1,1);
    await checkpoint(Math.round(75*++done/count));
    return {target,shot};
  }
  const views=async level=>[await layer(wide,level),await layer(near,level)];
  const base=await views(sales),lit=sales<limit?await views(limit):null;
  const roof=surface(W,H),c=roof.getContext('2d');
  const trail=surface(W,H).getContext('2d');
  // With a settled wall we already have all the occlusion pixels. Only the
  // street glow needs a silhouette. Avoid a second depth grid and avoid
  // reading back an entire 384px tile for every shop on mobile.
  const writer=settledDepths?null:depthWriter(W,H);
  const depths=settledDepths??writer.depths;
  for(const [index,b] of objects.entries()){
    if(index%64===0)await checkpoint(76+Math.floor(22*index/objects.length));
    if(writer)writer.stamp(b,prop,c);
    else prop(c,b,0,true);
  }

  // The last walker reaches the plaza at 14.3s. From here both lighting
  // endpoints contain the same people, ornaments and tree at their final poses.
  // Retain the clean plates for seeking and the earlier walk.
  async function assemble(plates,time,copy){
    const result=[];
    for(const {target,shot} of plates){
      const image=copy?surface(target.width,target.height):target;
      const c=image.getContext('2d',{alpha:false});
      c.save();c.resetTransform();
      if(copy)c.drawImage(target,0,0);
      c.scale(image.width/W,image.height/H);
      frameCamera(c,shot,W,H);
      settledPlaza(c,depths,time);
      c.restore();
      result.push({target:image,shot});
      await checkpoint(98);
    }
    return result;
  }
  const dark=settledPlaza && await assemble(base,14300,true);
  const bright=settledPlaza && await assemble(lit??base,19300,!lit);

  function drawScenery(ctx,[far,close],shot){
    const {focusX:x,focusY:y,zoom:z}=close.shot;
    // Never sample the wide texture under the opaque centre. Snap only the
    // cutout inward to device pixels, keeping both image transforms continuous.
    const left=x-W/(2*z),top=y-H/(2*z);
    if(shot.zoom<z){
      const m=ctx.getTransform();
      const l=Math.ceil(left*m.a+m.e),r=Math.floor((left+W/z)*m.a+m.e);
      const t=Math.ceil(top*m.d+m.f),b=Math.floor((top+H/z)*m.d+m.f);
      ctx.save();ctx.resetTransform();ctx.beginPath();
      ctx.rect(0,0,ctx.canvas.width,ctx.canvas.height);
      ctx.rect(l,t,r-l,b-t);ctx.clip('evenodd');
      ctx.setTransform(m);
      ctx.drawImage(far.target,0,0,W,H);
      ctx.restore();
    }
    ctx.drawImage(close.target,left,top,W/z,H/z);
  }
  return {
    width,depths,
    draw(ctx,shot,route,visibleStreet){
      const staticPlaza=dark && shot.seconds>=14.3;
      if(staticPlaza){
        if(shot.glow<1)drawScenery(ctx,dark,shot);
        if(shot.glow){
          ctx.globalAlpha=shot.glow;
          drawScenery(ctx,bright,shot);
          ctx.globalAlpha=1;
        }
        return true;
      }
      drawScenery(ctx,base,shot);
      if(!dark && lit && shot.glow){
        ctx.globalAlpha=shot.glow;
        drawScenery(ctx,lit,shot);
        ctx.globalAlpha=1;
      }
      if(!shot.lines)return;
      trail.clearRect(0,0,W,H);trail.save();
      trail.clip(visibleStreet,'evenodd');
      drawEndingPaths(trail,route,shot);
      trail.restore();
      trail.save();trail.globalCompositeOperation='destination-out';
      trail.drawImage(roof,0,0);trail.restore();
      ctx.drawImage(trail.canvas,0,0);
    }
  };
}

// A live arrival can land behind an existing shop. Keep the nearest
// depth regardless of insertion order, using the same mask as the finale.
export function depthWriter(W,H){
  // Stamp the atlas once. Retain the nearest static object at every half world pixel.
  const depths=new Uint16Array(W*H*4);
  const temp=surface(384,384).getContext('2d',{willReadFrequently:true});
  function stamp(b,prop,roof){
    const left=Math.floor(b.p[0])-96,top=Math.floor(b.p[1])-96;
    temp.setTransform(2,0,0,2,-left*2,-top*2);
    temp.clearRect(left,top,192,192);
    prop(temp,b,0,true);
    roof?.drawImage(temp.canvas,left,top,192,192);
    const data=temp.getImageData(0,0,384,384).data,d=Math.round(-b.depth*4);
    for(let j=Math.max(0,-top*2);j<Math.min(384,(H-top)*2);j++){
      const offset=(top*2+j)*2*W+left*2;
      for(let i=Math.max(0,-left*2);i<Math.min(384,(W-left)*2);i++){
        if(data[(384*j+i)*4+3]>110) depths[offset+i]=Math.max(depths[offset+i],d);
      }
    }
  }
  return {depths,stamp};
}

// Clip just the portion of the moving sprite hidden by a nearer shop or bench.
export function clipResident(c,depths,x,y,W){
  // The painted pixels of the 64px resident tiles occupy x=22..41,
  // y=14..51. Include the foot shadow and a margin for bilinear filtering.
  const left=Math.floor(x*2)-16,top=Math.floor(y*2)-48,d=y*4;
  const width=32,height=56;
  let hidden=0,path;
  for(let row=0;row<height;row++){
    const offset=(row+top)*W*2+left;
    for(let i=0;i<width;){
      if(!(depths[offset+i]>d)){i++;continue;}
      const start=i;
      while(i<width && depths[offset+i]>d)i++;
      hidden+=i-start;
      if(!path){path=new Path2D();path.rect(left/2,top/2,width/2,height/2);}
      path.rect((left+start)/2,(top+row)/2,(i-start)/2,.5);
    }
  }
  if(hidden===width*height)return false;
  if(path)c.clip(path,'evenodd');
  return true;
}
// Only the area around the tree needs the two masks. Elsewhere they are solid.
let shadeTile,exposure;
export function duskPass(c,shot,shadeMask,outerMask){
  const {canvas}=c;
  shadeTile??=surface(410,336);
  if(!shot.shade)return;
  const left=600,top=250,w=shadeTile.width,h=shadeTile.height;
  const m=c.getTransform(),x=Math.round(m.a*left+m.e),y=Math.round(m.d*top+m.f);
  const right=Math.round(m.a*(left+w)+m.e),bottom=Math.round(m.d*(top+h)+m.f);
  // During the hold only people and bulbs change. Do not rescale the same
  // twilight mask on every frame. Keep it at the exact output pixel density.
  const hold=shot.seconds>=10.6 && shot.seconds<14;
  if(hold && exposure?.width===canvas.width && exposure.zoom===shot.zoom){
    c.save();c.resetTransform();c.drawImage(exposure.tile,0,0);c.restore();
    return;
  }
  const painter=shadeTile.getContext('2d');
  painter.setTransform(1,0,0,1,-left,-top);
  painter.clearRect(left,top,w,h);
  shadeVillage(painter,shot,shadeMask,outerMask);
  const output=c;
  if(hold){
    exposure={width:canvas.width,zoom:shot.zoom,tile:surface(canvas.width,canvas.height)};
    c=exposure.tile.getContext('2d');
  }
  c.save();c.resetTransform();
  c.globalAlpha=shot.shade;c.fillStyle='#100d13';
  c.fillRect(0,0,canvas.width,y);
  c.fillRect(0,y,x,bottom-y);
  c.fillRect(right,y,canvas.width-right,bottom-y);
  c.fillRect(0,bottom,canvas.width,canvas.height-bottom);
  c.globalAlpha=1;c.drawImage(shadeTile,x,y,right-x,bottom-y);
  c.restore();
  if(hold){
    output.save();output.resetTransform();output.drawImage(exposure.tile,0,0);output.restore();
  }
}

// A fixed, finite bank of flakes above the roofs. Each flake falls relative
// to the horizon and exits the shot exactly once as the camera climbs.
function snowSprite(center,edge){
  const sprite=surface(48,48),c=sprite.getContext('2d');
  const g=c.createRadialGradient(24,24,0,24,24,24);
  g.addColorStop(0,center);g.addColorStop(.38,edge);g.addColorStop(1,'transparent');
  c.fillStyle=g;c.fillRect(0,0,48,48);
  return sprite;
}
const white=snowSprite('#fffefa','#e7f1ffb0'),gold=snowSprite('#fff9d4','#ffdc96a6');
function snowBank(){
  let seed=740;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  return Array.from({length:810},(_,i)=>{
    const near=random()**2;
    return {
      x:random(),y:random()*1.55-.55,phase:random()*2*Math.PI,
      speed:45+82*near+random()*18,wind:8+near*14,
      r:1.45+near*4.6,opacity:(.6+.37*random())*(1-.16*near),gold:i%9===0
    };
  });
}
const flakes=snowBank();

export function drawEndingSnow(ctx,shot,W,H,extraGold){
  const t=shot.reduced?0:shot.seconds-15.5;
  ctx.save();
  for(const f of flakes){
    const localY=f.y*H+f.speed*t;
    const y=localY+shot.lift;
    // No respawn at the top of the sky, even for the bonus gold flakes.
    if(localY<=-110 || y>=H+f.r || y<=-f.r || (f.gold && !extraGold))continue;
    const x=f.x*W+f.wind*(Math.sin(f.phase+t*.95)+.35*t);
    const density=Math.min(1,(localY+110)/240);
    ctx.globalAlpha=shot.snow*f.opacity*density*(f.gold?extraGold:1);
    ctx.drawImage(f.gold?gold:white,x-f.r,y-f.r,2*f.r,2*f.r);
  }
  ctx.restore();
}
