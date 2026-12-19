// Four moving points own their trails. Unvisited roads receive no finale overlay.
export function drawEndingPaths(ctx,route,shot){
  if(!shot.lines)return;
  ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
  ctx.globalAlpha=shot.lines;
  for(const path of route.paths){
    const progress=path.progress(shot.seconds*1000);
    if(!progress)continue;
    const distance=path.total*progress;
    ctx.beginPath();ctx.moveTo(...route.map(path.at(0)));
    for(const leg of path.legs){
      ctx.lineTo(...route.map(distance>=leg.end?leg.b:path.at(distance)));
      if(distance<=leg.end)break;
    }
    ctx.lineWidth=10;ctx.strokeStyle='#ffa63844';ctx.stroke();
    ctx.lineWidth=5;ctx.strokeStyle='#ffc76299';ctx.stroke();
    ctx.lineWidth=2;ctx.strokeStyle='#fff1bb';ctx.stroke();
    const [x,y]=route.map(path.at(distance));
    const halo=ctx.createRadialGradient(x,y,0,x,y,13);
    halo.addColorStop(0,'#fff6d7');halo.addColorStop(.18,'#fff0c6');halo.addColorStop(.40,'#ffcb7899');
    halo.addColorStop(1,'#ffb25b00');ctx.fillStyle=halo;ctx.fillRect(x-13,y-13,26,26);
  }
  ctx.restore();
}

// The trail stays behind the roofs. Its moving glow spills across nearby
// buildings so all four lights remain legible even with every plot occupied.
export function drawPathGlow(ctx,route,shot){
  if(!shot.lines)return;
  ctx.save();
  ctx.globalCompositeOperation='lighter';
  for(const path of route.paths){
    const progress=path.progress(shot.seconds*1000);
    if(!progress)continue;
    const distance=path.total*progress;
    const power=shot.lines*(1-.76*Math.max(0,(progress-.94)/.06));
    ctx.globalAlpha=power;
    const [x,y]=route.map(path.at(distance));
    const radius=38;
    const glow=ctx.createRadialGradient(x,y,0,x,y,radius);
    glow.addColorStop(0,'#fffde6');
    glow.addColorStop(.12,'#ffe8a2');
    glow.addColorStop(.32,'#ffb3459c');
    glow.addColorStop(1,'#ff912400');
    ctx.fillStyle=glow;
    ctx.fillRect(x-radius,y-radius,2*radius,2*radius);
    ctx.fillStyle='#ffe6a7';
    for(let i=0;i<22 && i*.14<distance;i++){
      const [px,py]=route.map(path.at(distance-i*.14));
      ctx.globalAlpha=power*(1-i/22);
      ctx.beginPath();ctx.arc(px,py,3-i*.1,0,2*Math.PI);ctx.fill();
    }
  }
  ctx.restore();
}
