import {venues} from '../docs/village/town/admissions.js';

// Each model has three colors. The garden pairs feature different sculptures.
const titles={
  bungeoppang:['붕어빵','Bungeoppang'], eomuk:['어묵 노점','Fish Cake Stall'],
  tteokbokki:['떡볶이','Tteokbokki'], hotteok:['호떡','Hotteok'],
  bakery:['빵집','Bakery'], bookstore:['서점','Bookshop'],
  'record-shop':['음반 가게','Record Shop'], florist:['꽃집','Flower Shop'],
  'courtyard-house':['마당집','Courtyard House'], 'attic-house':['다락집','Attic House'],
  'row-house':['연립주택','Row House'], 'terrace-house':['타운하우스','Townhouse'],
  'pine-garden-1':['크리스마스 트리','Christmas Tree'], 'pine-garden-2':['선물 정원','Gift Garden'],
  'berry-garden-1':['포인세티아 정원','Poinsettia Garden'], 'berry-garden-2':['리스 정원','Wreath Garden'],
  'birch-garden-1':['사탕 지팡이 정원','Candy Cane Garden'], 'birch-garden-2':['종 정원','Bell Garden'],
  'stone-garden':['눈사람 정원','Snowman Garden']
};
function title(pick){
  const {venue}=venues[pick];
  return titles[venue] ?? titles[venue.replace(/-[12]$/,'')];
}

function labelVenue(node,pick){
  const [ko,en]=title(pick);
  const korean=document.createElement('span');
  korean.lang='ko';
  korean.textContent=ko;
  const english=document.createElement('span');
  english.textContent=en;
  node.classList.toggle('long',en.length>=16);
  node.replaceChildren(korean,' ',english);
}
const random=()=>Math.floor(Math.random()*venues.length);
const delays=[65,55,55,55,55,55,55,55,55,55,60,65,70,80,95,115,140,180,235,315,445,645];

function clicks(){
  const button=document.getElementById('sound');
  const Context=window.AudioContext || window.webkitAudioContext;
  let audio;
  button.hidden=!Context;
  const muted=()=>button.getAttribute('aria-pressed')==='false';
  function enable(){
    if(!Context || muted())return;
    try{
      audio??=new Context();
      if(audio.state==='suspended')audio.resume().catch(()=>{});
    }catch{button.hidden=true;}
  }
  button.onclick=()=>{button.setAttribute('aria-pressed',String(muted()));enable();};
  function strike(hz,duration,volume,delay=0){
    if(!audio || muted() || audio.state!=='running')return;
    const osc=audio.createOscillator(),gain=audio.createGain(),t=audio.currentTime+delay;
    osc.type='sine';
    osc.frequency.setValueAtTime(hz,t);
    if(duration<.1)osc.frequency.exponentialRampToValueAtTime(hz*.48,t+duration);
    gain.gain.setValueAtTime(.001,t);
    gain.gain.linearRampToValueAtTime(volume,t+.002);
    gain.gain.exponentialRampToValueAtTime(.0001,t+duration);
    osc.connect(gain).connect(audio.destination);
    osc.start(t);osc.stop(t+duration);
  }
  return {enable,tick(last){
    strike(1350,.042,.18);strike(2450,.019,.045);
    if(last){strike(784,.55,.08,.045);strike(1175,.75,.065,.155);}
  }};
}

// Each render is centered on its own silhouette. Locate its actual base once
// on the small sprite sheet so swapping in the sharp tile never moves the model.
function measureBases(strip){
  const cell=strip.naturalWidth/8;
  const sample=document.createElement('canvas');
  sample.width=sample.height=cell;
  const ctx=sample.getContext('2d',{willReadFrequently:true});
  const bases=new Map();
  return venues.map(({venue},i)=>{
    if(!bases.has(venue)){
      ctx.clearRect(0,0,cell,cell);
      ctx.drawImage(strip,i%8*cell,Math.floor(i/8)*cell,cell,cell,0,0,cell,cell);
      const {data}=ctx.getImageData(0,0,cell,cell);
      let p=data.length-1;
      while(p>=0 && data[p]<128)p-=4;
      bases.set(venue,(Math.floor(p/(cell*4))+1)/cell);
    }
    return bases.get(venue);
  });
}

export function createReel(canvas){
  const ctx=canvas.getContext('2d'),size=canvas.width,sound=clicks();
  const strip=new Image();
  strip.src='join/venues.webp?v=2';
  let bases;
  const ready=strip.decode().then(()=>{bases=measureBases(strip);});
  const ground=size*.9375;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let frame,timer,detail,selected,current,labelled;
  const label=document.getElementById('result');
  function caption(pick){
    if(pick===labelled)return;
    labelled=pick;
    labelVenue(label,pick);
  }
  function preload(pick){
    if(selected===pick)return;
    selected=pick;
    const img=detail=new Image();
    img.src='join/tiles/'+pick+'.webp?v=2';
    img.decode().then(()=>{
      if(detail===img && !frame && current===pick)show(pick);
    }).catch(()=>{}); // The small reel is also a fallback on a slow connection.
  }
  // Downsample only the moving tile, leaving the globe, text and settled art sharp.
  const pixel=document.createElement('canvas');
  pixel.width=pixel.height=64;
  const low=pixel.getContext('2d');
  low.imageSmoothingQuality='high';
  function rollTile(pick,offset){
    const cell=strip.naturalWidth/8,width=size*.645;
    low.clearRect(0,0,pixel.width,pixel.height);
    low.drawImage(strip,pick%8*cell,Math.floor(pick/8)*cell,cell,cell,0,0,pixel.width,pixel.height);
    ctx.imageSmoothingEnabled=false;
    ctx.drawImage(pixel,(size-width)/2,ground+offset-bases[pick]*width,width,width);
    ctx.imageSmoothingEnabled=true;
  }
  function draw(pick){
    const width=size*.76,x=(size-width)*.5,top=ground-bases[pick]*width;
    if(pick===selected && detail.complete && detail.naturalWidth){
      ctx.drawImage(detail,x,top,width,width);
    }else{
      const cell=strip.naturalWidth/8;
      ctx.drawImage(strip,(pick%8)*cell,Math.floor(pick/8)*cell,cell,cell,x,top,width,width);
    }
  }
  function show(pick=24){
    preload(pick);
    current=pick;
    caption(pick);
    ctx.clearRect(0,0,size,size);
    draw(pick);
  }
  function stop(){
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    frame=null;
  }
  function spin(done){
    sound.enable();
    const reel=[current];
    for(const _ of delays){
      let next;
      do{next=random();}while(title(next)===title(reel.at(-1)) || title(next)===title(current));
      reel.push(next);
    }
    const pick=reel.at(-1);
    preload(pick);
    let start=performance.now(),step=0;
    function finish(){
      stop();
      show(pick);
      if(!document.hidden)sound.tick(true);
      done(pick);
    }
    // Webviews may suspend animation frames while a QR tab is in the background.
    timer=setTimeout(finish,delays.reduce((sum,delay)=>sum+delay,0)+200);
    function animate(t){
      if(reduced.matches)return finish();
      const lastStep=step;
      while(step<delays.length && t>=start+delays[step])start+=delays[step++];
      if(step===delays.length)return finish();
      if(step!==lastStep)sound.tick(false);
      // Let each of the last few symbols sit still between successive detents.
      const duration=delays[step];
      const progress=Math.max(0,Math.min(1,1-(start+duration-t)/Math.min(145,duration)));
      const travel=duration<100?progress:progress*progress*(3-2*progress);
      ctx.clearRect(0,0,size,size);
      caption(reel[step+(travel>=.5?1:0)]);
      rollTile(reel[step],travel*size);
      rollTile(reel[step+1],(travel-1)*size);
      frame=requestAnimationFrame(animate);
    }
    frame=requestAnimationFrame(animate);
  }
  return {show,spin,stop,ready};
}
