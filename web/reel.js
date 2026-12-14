import {venues} from '../docs/village/town/admissions.js';

const titles=['Bungeoppang','Fish Cake Stall','Tteokbokki','Hotteok','Bakery','Bookshop',
  'Record Shop','Flower Shop','Courtyard House','Attic House','Row House','Townhouse',
  'Christmas Tree','Gift Garden','Poinsettia Garden','Wreath Garden','Candy Cane Garden',
  'Bell Garden','Snowman Garden','Snowman Garden'];
export function title(pick){
  // Two forms in three colors per shop, with distinct sculptures for each garden.
  return titles[pick<72?Math.floor(pick/6):12+Math.floor((pick-72)/3)];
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

export function createReel(canvas){
  const ctx=canvas.getContext('2d'),size=canvas.width,sound=clicks();
  const strip=new Image();
  strip.src='join/venues.webp';
  const ready=strip.decode();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let frame,timer,detail,selected,current;
  function preload(pick){
    if(selected===pick)return;
    selected=pick;
    const img=detail=new Image();
    img.src='join/tiles/'+pick+'.webp';
    img.decode().then(()=>{
      if(detail===img && !frame && current===pick)show(pick);
    }).catch(()=>{}); // The small reel is also a fallback on a slow connection.
  }
  function draw(pick,y){
    const width=size*.76,x=(size-width)*.5,top=size*.14+y;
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
    ctx.clearRect(0,0,size,size);
    draw(pick,0);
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
      draw(reel[step],travel*size);
      draw(reel[step+1],(travel-1)*size);
      frame=requestAnimationFrame(animate);
    }
    frame=requestAnimationFrame(animate);
  }
  return {show,spin,stop,ready};
}
