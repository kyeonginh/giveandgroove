// A static pixel backdrop. The middle of the table is reserved for the reel.
const brush=document.querySelector('#winter').getContext('2d');
let seed=25;
const random=n=>Math.floor((seed=seed*16807%2147483647)/2147483647*n);
const ink='#1a1019', timber='#582820', gold='#ffbd4a', cream='#fff3ba';
function box(x,y,w,h,color){
  brush.fillStyle=color;
  brush.fillRect(Math.round(x),Math.round(y),w,h);
}
function glow(x,y,size,color){
  const g=brush.createRadialGradient(x,y,0,x,y,size);
  g.addColorStop(0,color);g.addColorStop(1,'#f3722000');
  box(x-size,y-size,size*2,size*2,g);
}
function sprite(x,y,pixels,colors){
  pixels.split(' ').forEach((line,j)=>[...line].forEach((v,i)=>{
    if(colors[v])box(x+i,y+j,1,1,colors[v]);
  }));
}
function beam(x,y,w,h){
  box(x,y,w,h,ink);box(x+1,y+1,w-2,h-3,timber);
  box(x+1,y+1,w-2,1,'#ab5940');
  for(let i=0;i<w/7;i++)box(x+random(w-8)+1,y+2+random(h-4),random(5)+2,1,'#391e1c');
}
function bulb(x,y){
  glow(x,y,6,'#ffa924c0');box(x-1,y-1,3,3,gold);box(x,y-1,1,2,cream);box(x-1,y,2,1,'#fffbe1');
}
function sprig(x,y){
  sprite(x-4,y-3,'...a.a... .a.bba.a. aabbbbaa. .abcbbbaa aabbccba. .aba.aba. ..a...a..',{a:'#0c211c',b:'#24502e',c:'#558044'});
}
function ribbon(x,y){
  sprite(x-6,y-4,'aaaa.....aaaa abbba...abbba acbbba.acbbba abbbbababbbba .addbbbbbdda. ..aabbdbbaa.. ....ababa.... ...abbaaba... ...aba.aba...',{a:'#461821',b:'#bd2426',c:'#ff8051',d:'#791e25'});
}
// Distant roofs and pine trees against a winter sky.
const blue=brush.createLinearGradient(0,0,0,220);
blue.addColorStop(0,'#100f21');blue.addColorStop(.4,'#192647');
blue.addColorStop(.78,'#535181');blue.addColorStop(1,'#e19b74');
box(0,0,200,260,blue);
for(let i=0;i<215;i++){
  const d=random(8)?1:2;box(random(200),random(175),d,d,['#f0eddb','#9aaed7','#597aa3'][random(3)]);
}
for(const [x,y] of [[27,78],[150,33],[187,72],[49,27],[9,56],[191,31]]){
  box(x-2,y,5,1,gold);box(x,y-3,1,7,gold);box(x-1,y-1,3,3,cream);
}
for(let x=0;x<210;x+=10){
  const h=18+random(45);
  for(let y=0;y<h;y+=2){
    const w=Math.floor(y/5)+1;
    box(x-w,178-h+y,2*w,2,'#172d4a');
    box(x-w,178-h+y,Math.min(3,w),1,'#84a0c7');
  }
}
box(0,177,200,45,'#b4c4d9');
function cottage(x,y){
  box(x-14,y,28,19,ink);
  box(x-13,y,26,17,'#603237');box(x+7,y-13,4,10,timber);
  for(let i=0;i<9;i++){
    box(x-2*i-2,y-12+i*2,i*4+4,3,ink);
    box(x-2*i-2,y-14+i*2,i*4+4,3,'#aec0da');
    box(x-i*2-2,y-14+i*2,5,1,'#f1f1ea');
  }
  for(const dx of [-7,4]){
    box(x+dx,y+6,6,8,ink);box(x+dx+1,y+7,4,6,gold);
    box(x+dx+2,y+7,1,6,timber);box(x+dx+1,y+9,4,1,timber);
    glow(x+dx+3,y+10,13,'#ffa446ba');
  }
}
cottage(188,155);cottage(27,160);
for(let i=0;i<90;i++)box(random(200),179+random(38),random(8)+1,1,'#fff5db70');
brush.save();brush.translate(-1,-5);
// Trim the tree from its lowest branches up.
box(9,185,10,35,'#371b1b');
for(let tier=4;tier>=0;tier--){
  const w=16+tier*5,top=94+tier*18;
  for(let j=0;j<14;j++){
    const radius=Math.round(w*(.07+.07*j))+random(3);
    const shade=j<4?'#16462d':j<11?'#2f6a36':'#16512f';
    box(14-radius-2,top+j*3,2*radius+4,6,'#0d211b');
    box(14-radius,top+j*3,2*radius,3,shade);
    box(14-radius+2,top+j*3,random(4)+1,2,'#51833a');
    box(12+radius-random(4),top+j*3,3,2,'#093a29');
  }
  for(let dx=1-w;dx<w;dx+=3){
    const y=top+37+Math.round(4*Math.cos(.24*dx))-Math.floor(4*Math.abs(dx)/w);
    box(dx+14,y-2,4,5,'#0d211b');
    box(dx+14,y-4,3,4,dx%2?'#16512f':'#206134');
    box(dx+14,top+27+dx%5,2,3,'#558539');
  }
  for(let x=-w+5;x<w-4;x++){
    const y=top+27+Math.sin(x/w*2+tier*2)*5;
    box(x+14,y,1,1,'#efb846');
    if((x+w)%8===0)bulb(x+14,y);
  }
  for(const dx of [-8,tier%2?6:1,w-7]){
    const x=14+dx,y=top+20+random(11);
    sprite(x-3,y-3,'..aa.. .abbaa abccda abbbda .adda. ..aa..',{a:'#471721',b:'#e03528',c:'#ffe3a1',d:'#9b1925'});
  }
}
glow(14,93,19,'#ffb12e99');
sprite(7,86,'.......a....... ......aba...... ......aba...... .....abbba..... aaaaabbbbbaaaaa .abbbbcbbbbbba. ..abbbccbbbba.. ...abbbbbbba... ....abbbbba.... ...abbbbbbba... ...abbaaabba... ..aba.....aba.. ..aa.......aa..',{a:'#e59428',b:'#ffdf6a',c:'#ffffeb'});
brush.restore();
// A wooden table in the foreground, presents and garlands.
for(let y=217;y<270;y+=11)beam(-6,y,214,12);
for(const [x,y,w,h,color] of [[0,202,21,21,'#a82427'],[23,207,17,15,'#27635b'],[12,213,15,13,'#2b5672'],[168,208,19,17,'#92272b'],[187,199,17,24,'#486233']]){
  box(x-1,y-1,w+2,h+2,ink);box(x,y,w,h,color);
  box(x-1,y,w+2,3,'#ffffff36');box(x+w/2-1,y,3,h,gold);box(x,y+4,w,2,gold);
  ribbon(x+w/2,y-2);
}
for(let x=0;x<=202;x+=3){
  const y=1+15*Math.abs(Math.cos(x*.0157));
  sprig(x,y);sprig(x-1,y-5);
  if(x%6===0)sprig(x,y-9);
  if(x%9===0)bulb(x,y+3);
}
ribbon(25,15);ribbon(175,15);
const shade=brush.createLinearGradient(0,0,0,260);
for(const [p,c] of [[0,'#160e1900'],[.12,'#100b1440'],[.22,'#110b1760'],[.34,'#170c1820'],[.75,'#160a1420'],[1,'#1d101220']])shade.addColorStop(p,c);
box(0,0,200,260,shade);
