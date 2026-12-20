import {depthWriter} from './ending-layers.js?v=2';

// The live camera never moves. Keep one opaque surface at the actual output
// resolution. The tree, residents, arrivals and weather remain independent.
export function fixedView(canvas,w,h){
  const target=document.createElement('canvas');
  const brush=target.getContext('2d',{alpha:false});
  let depth,level,cover,occupied=0;
  function reset(){
    occupied=0;
    level=undefined;
    depth=null;
  }
  function draw(ctx,objects,count,sales,snow,ground,prop){
    const resized=target.width!==canvas.width || target.height!==canvas.height;
    if(resized){
      target.width=canvas.width;
      target.height=canvas.height;
    }
    if(count<occupied || cover!==snow)reset();
    const full=resized || level!==sales || count-occupied>6;
    if(full || occupied!==count){
      const matrix=ctx.getTransform();
      const patches=[];
      brush.save();
      if(!full){
        // Include the shop's full sprite, shadow and spill onto the pavement.
        // Clip on integer device pixels so repeated edits leave no seams.
        brush.beginPath();
        for(const b of objects){
          if(b.kind || b.index<occupied || b.index>=count)continue;
          const [x,y]=b.p;
          patches.push(b.p);
          brush.rect(Math.floor((x-96)*matrix.a+matrix.e),Math.floor((y-96)*matrix.d+matrix.f),
            Math.ceil(192*matrix.a)+1,Math.ceil(192*matrix.d)+1);
        }
        brush.clip();
      }
      brush.setTransform(matrix);
      ground(brush,sales);
      const newDepth=!depth;
      depth??=depthWriter(w,h);
      for(const b of objects){
        if(b.kind==='tree' || (!b.kind && b.index>=count))continue;
        if(newDepth || b.index>=occupied)depth.stamp(b,prop);
        // Redraw overlapping neighbours in their original depth order.
        if(!full && !patches.some(([x,y])=>Math.abs(x-b.p[0])<192 && Math.abs(y-b.p[1])<192))continue;
        prop(brush,b,sales,false);
      }
      brush.restore();
      occupied=count;level=sales;cover=snow;
    }
    ctx.save();ctx.resetTransform();ctx.drawImage(target,0,0);ctx.restore();
  }
  return {reset,draw,get depths(){return depth.depths;}};
}
