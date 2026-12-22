// Screen coordinates are relative to the upper edge of the original village.
// The mountain faces, distant window lights and firs are rasterized once.
const W=1600;
const lerp=(a,b,t)=>a+t*(b-a);
function seed(n){
  return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
}
const clamp=t=>Math.min(1,Math.max(0,t));
function blend(a,b,k){
  return 'rgb('+a.map((x,i)=>Math.round(lerp(x,b[i],clamp(k)))).join(',')+')';
}
function layer(top,bottom,scale,draw){
  const canvas=document.createElement('canvas');
  canvas.width=W*scale;canvas.height=(bottom-top)*scale;
  const ctx=canvas.getContext('2d');
  ctx.setTransform(scale,0,0,scale,0,-top*scale);
  draw(ctx);
  return {canvas,top,bottom};
}
function polygon(c,color,points,seam=false){
  c.beginPath();
  for(const [x,y] of points)c.lineTo(x,y);
  c.closePath();
  c.fillStyle=color;c.fill();
  if(seam){c.strokeStyle=color;c.lineWidth=.75;c.stroke();}
}
function tint(c,y1,y2,stops){
  const g=c.createLinearGradient(0,y1,0,y2);
  for(const [p,color] of stops)g.addColorStop(p,color);
  c.fillStyle=g;c.fillRect(0,y1,W,y2-y1);
}
function lamp(c,x,y,r,alpha){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'#fff6d3');g.addColorStop(.11,'#ffc477cf');
  g.addColorStop(.36,'#ff975755');g.addColorStop(1,'#ff793000');
  c.globalAlpha=alpha;c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);c.globalAlpha=1;
}

// Subdivide a folded ridgeline, carrying the creases downhill through the
// successive snowfields. Face normals determine snow retention and moonlight.
function mountains(c,knots,far){
  const rnd=seed(far?214:1233);
  const palette=far?[[49,63,92],[73,91,125],[127,146,178]]:[[18,34,57],[43,62,88],[133,154,183]];
  const [dark,rock,snow]=palette;
  const line=[];
  function divide(a,b){
    if(b[0]-a[0]<10){line.push(a);return;}
    const k=.37+.26*rnd();
    const mid=[lerp(a[0],b[0],k),lerp(a[1],b[1],k)+(rnd()-.5)*(b[0]-a[0])**.77*.69];
    divide(a,mid);divide(mid,b);
  }
  knots.slice(1).forEach((p,i)=>divide(knots[i],p));
  line.push(knots.at(-1));
  const floor=far?-98:-40;
  polygon(c,blend(dark,far?[100,102,139]:[61,80,106],.66),[...line,[1780,610],[-180,610]]);
  let previous;
  for(let j=0;j<=22;j++){
    const t=j/22;
    const row=line.map(([x,y],i)=>{
      const peak=clamp((floor-y)/200);
      const rib=.55*Math.sin(x*.061)+.25*Math.sin(x*.13)+.18*Math.sin(x*.31);
      const ridge=Math.sin(x*.032)+.53*Math.sin(x*.012);
      const relief=(rib*17+ridge*20)*Math.sin(Math.PI*t);
      const drift=(70*Math.sin(x*.011+1.4)-147)*t;
      return [x+drift+(rnd()-.5)*6,lerp(y,floor,t)+relief+(rnd()-.5)*7,
        160*t+Math.sin(Math.PI*t)*(rib*11+peak*19+ridge*11),t,peak];
    });
    function face(a,b,d){
      const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
      const ux=d[0]-a[0],uy=d[1]-a[1],uz=d[2]-a[2];
      const nx=dy*uz-dz*uy,ny=dz*ux-dx*uz,nz=dx*uy-dy*ux;
      const norm=Math.hypot(nx,ny,nz)||1;
      const light=clamp(.20+(-.94*nx-.31*ny+.03*nz)/norm);
      const pack=clamp((.35*a[4]-.92*t+.41*(-ny/norm)-.46+rnd()*.13+.11*light)*6);
      const color=dark.map((v,i)=>lerp(lerp(v,rock[i],light),lerp(rock[i],snow[i],light),pack));
      polygon(c,blend(color,far?[100,102,139]:[61,80,106],t*.66),[a,b,d],true);
    }
    if(j)for(let i=1;i<row.length;i++){
      face(previous[i-1],previous[i],row[i]);
      face(previous[i-1],row[i],row[i-1]);
    }
    previous=row;
  }
  c.save();
  c.globalCompositeOperation='source-atop';
  tint(c,-295,240,[[0,'#56648b00'],[.33,far?'#8c86a46b':'#4f709343'],[.57,'#667f9b82'],[1,'#415775']]);
  c.restore();
}
function pine(c,x,y,h,rnd,palette){
  const k=.18+.15*rnd();
  const angle=(rnd()-.5)*.11;
  const [shadow,light]=palette;
  for(let i=0;i<4;i++){
    const a=i*.16,dx=h*angle*(1-a),b=a+.34+i*.05,w=k*h*(.45+i*.2);
    const top=[x+dx,y-h+a*h],base=y-h+b*h;
    polygon(c,shadow,[top,[x+w,base-2],[x,base],[x-w,base-1]]);
    polygon(c,light,[top,[x-w,base-1],[x-w*.24,base-h*.025]]);
  }
}
function cabin(c,x,y,k,rnd,church){
  c.save();c.translate(x,y);c.scale(k,k);
  const w=4+rnd()*7;
  polygon(c,'#172438',[[-w,0],[-w,-6],[w,-7],[w,-1]]);
  polygon(c,'#263248',[[w,-1],[w,-7],[w-4,-13],[w-8,-6],[w-8,0]]);
  polygon(c,'#96a5b7',[[-w-2,-5.5],[-w+3,-12],[w-4,-13],[w-8,-6]]);
  if(church){
    c.fillStyle='#28384a';c.fillRect(-4,-19,7,15);
    polygon(c,'#101f30',[[-5,-19],[0,-36],[4,-19]]);
    lamp(c,0,-16,6,1);
  }
  for(let wx=-w+1;wx<w;wx+=3){
    if(rnd()<.4)continue;
    lamp(c,wx,-3.5,6+rnd()*5,.73);
    c.fillStyle='#ffdf98';c.fillRect(wx,-4.5,1.3,2);
  }
  c.restore();
}
function valley(c){
  const rnd=seed(115);
  // A lower, wooded saddle hides the distant range as the camera clears it.
  const ridgeAt=x=>-168+24*Math.sin(x*.005+1)+10*Math.cos(x*.013)+4*Math.sin(x*.043);
  const saddle=Array.from({length:163},(_,i)=>[10*(i-1),ridgeAt(10*(i-1))]);
  polygon(c,'#435a72',[...saddle,[W,260],[0,260]]);
  const distant=seed(764);
  for(let i=0;i<1700;i++){
    const x=distant()*W;
    const band=i%3;
    pine(c,x,ridgeAt(x)+4+band*(12+8*Math.sin(.013*x))+distant()*7,5+8*distant(),
      distant,['#354d65','#445e76']);
  }
  const hills=[
    x=>-132+39*Math.sin(x*.006-2)+11*Math.sin(x*.014),
    x=>-82+27*Math.sin(x*.009+.2)+23*Math.sin(x*.004-1),
    x=>-35+26*Math.sin(x*.007-1.8)-9*Math.cos(x*.018)
  ];
  for(const [i,base] of hills.entries()){
    const forest=[['#253c52','#344d65'],['#172f40','#2d4556'],['#132838','#293e4e']][i];
    const ridge=Array.from({length:163},(_,j)=>[(j-1)*10,base((j-1)*10)]);
    polygon(c,['#374d65','#2e4256','#1d3244'][i],[...ridge,[W,420],[0,420]]);
    for(let j=0;j<760;j++){
      const x=rnd()*W;
      pine(c,x,base(x)+rnd()*8+2,(6+15*rnd())*(.68+i*.36),rnd,forest);
    }
    for(let j=0;j<520;j++){
      const x=rnd()*W;
      if(Math.sin(x*.025+i*3)+.62*rnd()<.16)continue;
      pine(c,x,base(x)+12+45*rnd(),4+12*rnd(),rnd,forest);
    }
    if(i===2){
      for(let j=0;j<730;j++){
        const x=rnd()*W;
        pine(c,x,64+55*rnd()+32*Math.sin(.011*x),10+29*rnd(),rnd,['#0f222f','#213746']);
      }
      break;
    }
    const centres=i?[222,649,1140,1485]:[55,405,930,1320];
    for(const center of centres){
      const y=base(center)+20;
      lamp(c,center,y,55,.12);
      const houses=Array.from({length:i?13:9},()=>{
        const x=center+(rnd()+rnd()-1)*97;
        return [x,base(x)+13+rnd()*26];
      });
      houses.sort((a,b)=>a[1]-b[1]);
      for(const [n,[x,y]] of houses.entries())cabin(c,x,y,(.48+.33*i)*(.62+.58*rnd()),rnd,i===1 && center===649 && n===3);
    }
    for(let x=0;x<W;x+=6+rnd()*14){
      if(rnd()<.4)continue;
      lamp(c,x,base(x)+42+5*Math.sin(x/36),2+rnd()*3,.48+rnd()*.32);
    }
  }
}
function treeline(c){
  const rnd=seed(14);
  for(let j=0;j<3;j++){
    const colors=[['#142633','#263847'],['#102029','#29383e'],['#141c20','#273136']][j];
    const base=x=>j*17+Math.sin(x*.009-2)*14+Math.sin(x*.016)*8+Math.sin(x*.025+j)*6;
    const ridge=Array.from({length:163},(_,i)=>[(i-1)*10,base((i-1)*10)]);
    polygon(c,colors[0],[...ridge,[1600,132],[0,132]]);
    for(let x=-8;x<1620;x+=4+rnd()*(6+j*7)){
      const h=(14+rnd()**2*31)*(1+j*.31)*(1+.21*Math.sin(.039*x));
      pine(c,x,base(x)+rnd()*16,h,rnd,colors);
    }
  }
  // Stagger the closest boughs over the canopy so the last row has no flat base.
  for(let x=-10;x<1620;x+=5+rnd()*10){
    pine(c,x,67+rnd()*32,(23+rnd()*45)*(1+.23*Math.cos(.033*x)),rnd,['#121b1e','#202b2d']);
  }
  c.globalCompositeOperation='destination-in';
  tint(c,-104,132,[[0,'#000'],[.56,'#000'],[.72,'#0008'],[1,'#0000']]);
}
export function alpineLayers(scale){
  return [
    {...layer(-398,122,scale,c=>mountains(c,[[-210,-180],[38,-300],[120,-258],[240,-326],[425,-204],[552,-302],[642,-266],[730,-326],[900,-250],[1002,-343],[1150,-277],[1302,-360],[1520,-226],[1870,-294]],true)),speed:.66,depth:.08},
    {...layer(-390,192,scale,c=>mountains(c,[[-160,-240],[48,-181],[183,-270],[246,-243],[339,-338],[449,-273],[502,-287],[658,-172],[743,-205],[888,-157],[1034,-273],[1091,-255],[1208,-326],[1294,-263],[1425,-210],[1568,-320],[1870,-234]],false)),speed:.76,depth:.19},
    {...layer(-224,211,scale,valley),speed:.87,depth:.47},
    {...layer(-104,132,scale,treeline),speed:1,depth:.90}
  ];
}
