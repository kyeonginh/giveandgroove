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

// A fixed winter skyline. Keep the ridge, treeline and stars still when the
// underlying village refreshes after a donation.
function winterSky(){
  const layer=document.createElement('canvas');
  layer.width=1500;layer.height=225;
  const c=layer.getContext('2d');
  let seed=7835;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const sky=c.createLinearGradient(0,0,0,180);
  sky.addColorStop(0,'#06192b');sky.addColorStop(.39,'#244460');
  sky.addColorStop(.72,'#987580');sky.addColorStop(1,'#f3ac77');
  c.fillStyle=sky;c.fillRect(0,0,1500,225);
  function glow(x,y,r,color){
    const light=c.createRadialGradient(x,y,0,x,y,r);
    light.addColorStop(0,color);light.addColorStop(1,'#ffe6be00');
    c.fillStyle=light;c.fillRect(x-r,y-r,r*2,r*2);
  }
  for(let i=0;i<108;i++){
    const x=rand()*1500,y=rand()*128,r=.36+rand()**3*1.6;
    if(Math.hypot(x-1002,y-57)<29)continue;
    c.fillStyle=i%3?'#ffefd6b8':'#bce2ffb0';
    c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();
    if(r>1.7)glow(x,y,7,'#ffedbe70');
  }
  glow(1002,57,108,'#f6cb8530');glow(1002,57,43,'#ffdb9944');
  c.fillStyle='#fff1cd';
  c.fill(new Path2D('M1009 37 A21 21 0 1 0 1022 66 A20 20 0 0 1 1009 37'));
  function shape(color,d){c.fillStyle=color;c.fill(new Path2D(d));}
  // Broad, irregular planes of blue rock catch the last light on their crests.
  shape('#475974','M0 97L95 66 177 88 228 78 318 97 363 85 465 113 593 75 627 80 693 105 746 87 814 102 899 83 1008 117 1124 94 1213 97 1300 74 1425 85 1500 58V225H0Z');
  shape('#8593a3','M499 103L593 75 627 80 655 91 606 82 614 89 584 81 561 89 565 86Z M728 94L746 87 771 93 746 91 750 95 740 91Z');
  shape('#2e435b','M0 55L85 87 154 79 234 100 340 55 374 65 405 61 517 109 579 114 633 100 726 139 852 110 895 116 937 105 1006 126 1118 76 1140 80 1230 50 1326 92 1360 82 1433 100 1500 72V225H0Z');
  shape('#20364c','M163 126L340 55 295 94 310 91 281 119Z M340 55L374 65 405 61 454 91 391 78 366 78Z M1050 111L1118 76 1106 99 1230 50 1195 82 1200 96 1150 119Z M1230 50L1285 93 1326 92 1380 136 1256 109Z');
  shape('#637f97','M254 92L340 55 374 65 405 61 480 93 412 71 421 80 384 72 360 76 367 70 339 64 315 78 319 70Z M1071 99L1118 76 1140 80 1230 50 1294 78 1252 68 1262 79 1225 60 1205 74 1208 67 1150 88 1117 82Z');
  shape('#b3b4b8','M295 74L340 55 372 65 343 61 348 66 333 61Z M1160 74L1230 50 1272 69 1230 56 1238 62 1221 57Z');
  shape('#1d3346','M0 68 Q145 81 284 118 T552 124 Q601 116 742 152 Q905 115 1071 139 Q1225 73 1305 99 Q1392 109 1500 66 V225 H0Z');
  for(let i=0;i<33;i++){
    const x=[540,755,884,1075][i%4]+rand()*94,y=121+rand()*9;
    glow(x,y,4.5,'#ffc57a73');
    c.fillStyle='#ffd398';c.fillRect(x,y,1+rand()*2,1.6);
  }
  for(let layer=0;layer<2;layer++){
    const edge=new Path2D(layer
      ?'M0 104 C230 179 380 112 625 161 S1080 122 1240 140 Q1390 143 1500 94'
      :'M0 94 Q150 139 333 118 T677 149 Q887 116 1073 138 T1500 78');
    edge.lineTo(1500,225);edge.lineTo(0,225);edge.closePath();
    c.fillStyle=layer?'#122532':'#192f40';c.fill(edge);
    for(let x=-18;x<1520;x+=3+rand()*10){
      let y=75;
      while(y<191&&!c.isPointInPath(edge,x,y))y+=4;
      const h=7+rand()**2*(14+layer*14)+Math.max(0,Math.abs(x-750)-485)*rand()*.19;
      c.beginPath();c.moveTo(x,y-h);
      for(const k of [0.48,0.7,1]){
        c.lineTo(x+h*k*.23,y-h*(1-k));c.lineTo(x+h*k*.09,y-h*(1-k*.88));
      }
      c.lineTo(x-h*.24,y);c.lineTo(x-h*.1,y-h*.32);
      c.lineTo(x-h*.17,y-h*.28);c.lineTo(x-h*.07,y-h*.62);c.lineTo(x-h*.1,y-h*.55);
      c.fill();
    }
  }
  return layer;
}

let skyline;
export function paintLookout(canvas,{road,actors}){
  const c=canvas.getContext('2d');
  c.drawImage(skyline??=winterSky(),0,0);
  for(let v=139;v<1000;v++){
    const y=(v-110)/(.73*.94+.00047*(v-110)),s=scale(y);
    c.globalAlpha=clamp((v-138)/70);
    c.drawImage(road,0,y,1600,1.1,750-800*s,v,1600*s,1);
  }
  c.globalAlpha=1;
  for(const {p,paint} of actors){
    const [x,y]=p,s=scale(y);
    c.save();c.translate(750+(x-800)*s,groundY(y));c.scale(s,s);
    c.translate(-x,-y);paint(c);c.restore();
  }
  const haze=c.createLinearGradient(0,100,0,305);
  haze.addColorStop(0,'#35516a00');haze.addColorStop(.33,'#37556a57');haze.addColorStop(1,'#34445700');
  c.fillStyle=haze;c.fillRect(0,100,1500,205);
}

// Project the upright tree with exactly the same origin as its baked sprite.
export function treeCamera(ctx,[x,y]){
  const s=scale(y);
  ctx.translate(750+(x-800)*s,groundY(y));ctx.scale(s,s);
}
