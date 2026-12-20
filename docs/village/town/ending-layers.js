import {endingShot,frameCamera,shadeVillage} from './ending.js?v=34';
import {drawEndingPaths} from './ending-roads.js?v=8';

function surface(width,height){
  const layer=document.createElement('canvas');
  layer.width=width;layer.height=height;
  return layer;
}

// Build each view at display density. The close view supplies the centre of
// the zoom instead of stretching a crop from the wide view. No movie encoder.
export async function buildLayers({town,canvas,sorted,guests,sales,limit,ground,prop,checkpoint,settledDepths}){
  const {width:W,height:H}=town;
  const width=canvas.width,height=canvas.height;
  const wide=endingShot(0,town,false),near=endingShot(12000,town,false);
  const objects=sorted.filter(b=>b.kind?b.kind!=='tree':b.index<guests);
  let done=0;
  const count=sales<limit?4:2;
  async function layer(shot,level){
    const target=surface(width,height);
    const c=target.getContext('2d',{alpha:false});
    if(!c)throw Error('Canvas unavailable');
    c.scale(width/W,height/H);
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

  function drawScenery(ctx,[far,close],shot){
    const render=({target,shot:{focusX:x,focusY:y,zoom:z}})=>ctx.drawImage(target,x-W/(2*z),y-H/(2*z),W/z,H/z);
    if(shot.zoom<close.shot.zoom)render(far);
    if(shot.zoom>far.shot.zoom)render(close);
  }
  return {
    width,depths,
    draw(ctx,shot,route,visibleStreet){
      if(lit && shot.glow===1)drawScenery(ctx,lit,shot);
      else{
        drawScenery(ctx,base,shot);
        if(lit && shot.glow){
          ctx.globalAlpha=shot.glow;
          drawScenery(ctx,lit,shot);
          ctx.globalAlpha=1;
        }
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
let shadeTile;
export function duskPass(c,shot,shadeMask,outerMask){
  const {canvas}=c;
  shadeTile??=surface(410,336);
  if(!shot.shade)return;
  const left=600,top=250,w=shadeTile.width,h=shadeTile.height;
  const m=c.getTransform(),x=Math.round(m.a*left+m.e),y=Math.round(m.d*top+m.f);
  const right=Math.round(m.a*(left+w)+m.e),bottom=Math.round(m.d*(top+h)+m.f);
  const painter=shadeTile.getContext('2d');
  painter.setTransform(1,0,0,1,-left,-top);
  painter.clearRect(left,top,w,h);
  shadeVillage(painter,shot,shadeMask,outerMask);
  c.save();c.resetTransform();
  c.globalAlpha=shot.shade;c.fillStyle='#100d13';
  c.fillRect(0,0,canvas.width,y);
  c.fillRect(0,y,x,bottom-y);
  c.fillRect(right,y,canvas.width-right,bottom-y);
  c.fillRect(0,bottom,canvas.width,canvas.height-bottom);
  c.globalAlpha=1;c.drawImage(shadeTile,x,y,right-x,bottom-y);
  c.restore();
}
function flakeSprites(size,count,min,max,seed){
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const sprite=surface(48,48);
  const c=sprite.getContext('2d');
  const g=c.createRadialGradient(24,24,0,24,24,24);
  g.addColorStop(0,'#fcfdffff');g.addColorStop(.43,'#f4f9ffd9');g.addColorStop(1,'#e1ecfb00');
  c.fillStyle=g;c.fillRect(0,0,48,48);
  const points=Array.from({length:count},()=>[random()*size,random()*size,min+random()*(max-min),.55+.4*random()]);
  return (ctx,dx,dy,alpha,W,H)=>{
    for(const [x,y,r,opacity] of points){
      ctx.globalAlpha=alpha*opacity;
      for(let px=(x+dx+r)%size-r;px<W+r;px+=size){
        for(let py=(y+dy+r)%size-r;py<H+r;py+=size)ctx.drawImage(sprite,px-r,py-r,r*2,r*2);
      }
    }
  };
}
const flakes=[flakeSprites(568,240,.85,2.6,74),flakeSprites(668,160,2.3,5.6,310),flakeSprites(825,77,5.4,11.5,940)];
export function sparseSnow(c,seconds,storm,W,H){
  c.save();
  for(let i=0;i<3;i++)flakes[i](c,seconds*[10,23,46][i]+Math.sin(seconds*.66+i)*[4,8,17][i],seconds*[37,84,163][i],storm*[.86,.96,.89][i],W,H);
  c.restore();
}
