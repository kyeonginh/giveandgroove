import {depthWriter} from './ending-layers.js?v=4';

// The live camera never moves. Keep one opaque surface at the actual output
// resolution. The tree, residents, arrivals and weather remain independent.
export function fixedView(canvas,w,h){
  const target=document.createElement('canvas');
  const brush=target.getContext('2d',{alpha:false});
  const tile=document.createElement('canvas');
  const patch=tile.getContext('2d',{alpha:false});
  let previous;
  let depth,level,cover,occupied=0;
  function reset(){
    previous=null;
    occupied=0;
    level=undefined;
    depth=null;
  }
  function draw(ctx,objects,count,sales,snow,ground,prop,residents){
    const resized=target.width!==canvas.width || target.height!==canvas.height;
    if(resized){
      target.width=canvas.width;
      target.height=canvas.height;
    }
    if(count<occupied || cover!==snow)reset();
    const matrix=ctx.getTransform();
    const full=resized || level!==sales || count-occupied>6;
    if(full || occupied!==count){
      const present=objects.filter(b=>b.kind?b.kind!=='tree':b.index<count);
      const added=present.filter(b=>!b.kind && b.index>=occupied);
      const newDepth=!depth;
      depth??=depthWriter(w,h);
      for(const b of (newDepth?present:added))depth.stamp(b,prop);
      if(full){
        brush.save();brush.setTransform(matrix);
        ground(brush,sales);
        for(const b of present)prop(brush,b,sales,false);
        brush.restore();
      }else{
        // Include the shop, shadow and the long reflection on the pavement.
        // Render directly into a small surface so even blend operations
        // with a full-size source are bounded by the plot's pixel footprint.
        const rx=100,ry=60;
        const width=Math.ceil(2*rx*matrix.a)+1,height=Math.ceil(2*ry*matrix.d)+1;
        if(tile.width!==width || tile.height!==height){tile.width=width;tile.height=height;}
        for(const {p:[x,y]} of added){
          const left=Math.floor((x-rx)*matrix.a+matrix.e);
          const top=Math.floor((y-ry)*matrix.d+matrix.f);
          patch.setTransform(matrix.a,0,0,matrix.d,matrix.e-left,matrix.f-top);
          ground(patch,sales,{x,y,rx,ry});
          for(const b of present){
            if(Math.abs(x-b.p[0])<rx+60 && Math.abs(y-b.p[1])<ry+82)prop(patch,b,sales,false);
          }
          brush.drawImage(tile,left,top);
          previous?.push([left,top,width,height]);
        }
      }
      occupied=count;level=sales;cover=snow;
    }
    ctx.save();ctx.resetTransform();
    if(full || !previous)ctx.drawImage(target,0,0);
    else for(const [x,y,w,h] of previous)ctx.drawImage(target,x,y,w,h,x,y,w,h);
    ctx.restore();

    // Next frame, restore the previous walkers and the full plaza, including
    // the star and its halo. Round outward to avoid subpixel seams.
    const rect=(x,y,w,h)=>[Math.floor(matrix.a*x+matrix.e),Math.floor(matrix.d*y+matrix.f),
      Math.ceil(w*matrix.a)+1,Math.ceil(h*matrix.d)+1];
    previous=residents.map(({p:[x,y]})=>rect(x-9,y-26,18,31));
    previous.push(rect(630,190,340,370));
  }
  return {
    reset,draw,invalidateFrame(){previous=null;},
    get depths(){return depth.depths;},
    // A new layout resets depth. Arrivals still in flight have no stamp yet.
    settledDepths(count,snow){
      return count===occupied && cover===snow ? depth?.depths : null;
    }
  };
}
