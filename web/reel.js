import {drawPool} from '../docs/village/town/draw-pool.js';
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
function random(...exclude){
  const choices=drawPool.filter(id=>!exclude.some(prev=>prev!=null && title(id)===title(prev)));
  return choices[Math.floor(Math.random()*choices.length)];
}
const delays=[65,55,55,55,55,55,55,55,55,55,60,65,70,80,95,115,140,180,235,315,445,645];

function clicks(button){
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
  function switchPower(on){
    enable();
    strike(on?940:720,.038,.14);
    strike(on?550:410,.06,.1,.026);
  }
  return {enable,switchPower,tick(last){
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

// Track a real turn around the spindle. A stationary tap or keyboard click
// starts the same reel. Pointer capture keeps a thumb on the knob past its edge.
function rotaryDial(button,reduced){
  const rotor=button.querySelector('.rotor');
  let drag,angle=0,start=0,turn=0,turned=false;
  function rotate(degrees){
    angle=degrees;
    rotor.style.transform='rotate('+(reduced.matches?0:degrees)+'deg)';
  }
  function reset(){drag=null;rotate(0);}
  button.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0 || button.disabled)return;
    turned=false;
    const rect=rotor.getBoundingClientRect();
    const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    drag={id:e.pointerId,x,y,last:Math.atan2(e.clientY-y,e.clientX-x)};
    button.setPointerCapture(e.pointerId);
  };
  button.onpointermove=e=>{
    if(drag?.id!==e.pointerId || button.disabled)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(Math.hypot(dx,dy)<8)return;
    const next=Math.atan2(dy,dx),delta=next-drag.last;
    drag.last=next;
    rotate(angle+Math.atan2(Math.sin(delta),Math.cos(delta))*180/Math.PI);
  };
  // Mobile browsers suppress a click following a drag. Commit on release,
  // preserving native click for taps, keyboards and assistive devices.
  button.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;
    drag=null;
    turned=Math.abs(angle)>5;
    if(turned)button.click();
    else reset();
  };
  // A mouse may also deliver a native click after the synthetic one. With
  // reduced motion the reel has already finished and the button is enabled.
  button.addEventListener('click',e=>{
    if(turned && e.detail>0)e.stopImmediatePropagation();
  },true);
  button.onpointercancel=reset;
  button.onlostpointercapture=()=>{drag=null;};
  return {reset,wind(){
    start=angle%360;
    turn=(start<0?-720:720)-start;
  },advance(fraction){rotate(start+turn*fraction);}};
}

function buildingLift(glass,reduced,place){
  let drag,enabled=false;
  function reset(){
    drag=null;
    glass.classList.remove('lifting','armed');
    glass.style.removeProperty('--lift');
  }
  glass.onpointerdown=e=>{
    if(!enabled || drag || !e.isPrimary || e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,height:glass.clientHeight};
    glass.setPointerCapture(e.pointerId);
  };
  function distance(e){
    const dy=drag.y-e.clientY;
    return dy>Math.abs(e.clientX-drag.x)?dy:0;
  }
  glass.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return;
    const dy=distance(e);
    glass.classList.toggle('lifting',dy>4);
    glass.classList.toggle('armed',dy>=drag.height*.2);
    if(!reduced.matches)glass.style.setProperty('--lift',-Math.min(dy,drag.height*.45)+'px');
  };
  glass.onpointerup=e=>{
    if(drag?.id!==e.pointerId)return;
    const commit=distance(e)>=drag.height*.2;
    drag=null;
    if(commit)place();
    else reset();
  };
  glass.onlostpointercapture=glass.onpointercancel=e=>{
    if(drag?.id===e.pointerId)reset();
  };
  // A tap on the building never submits it. Support keyboard and AT activation.
  glass.onkeydown=e=>{
    if(enabled && (e.key==='Enter' || e.key===' ')){
      e.preventDefault();
      if(!e.repeat)place();
    }
  };
  glass.onclick=e=>{if(enabled && e.detail===0)place();};
  return (active,pending)=>{
    if(active!==enabled){
      enabled=active;
      if(active){
        glass.tabIndex=0;
        glass.setAttribute('role','button');
        glass.setAttribute('aria-label','Add building to village');
      }else{
        for(const attr of ['tabindex','role','aria-label'])glass.removeAttribute(attr);
      }
    }
    if(!pending && !glass.closest('.launch') && (!active || !drag))reset();
  };
}

export function createReel(canvas,button,place){
  const ctx=canvas.getContext('2d'),size=canvas.width,sound=clicks(canvas.ownerDocument.getElementById('sound'));
  const strip=new Image();
  strip.src='join/venues.webp?v=3';
  let bases;
  const ready=strip.decode().then(()=>{bases=measureBases(strip);});
  const ground=size*.9375;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const dial=rotaryDial(button,reduced);
  const allowLift=buildingLift(canvas.parentElement,reduced,place);
  let frame,timer,current,labelled,preparing;
  const tiles=new Map();
  ctx.imageSmoothingQuality='high';
  const label=canvas.ownerDocument.getElementById('result');
  function caption(pick){
    if(pick===labelled)return;
    labelled=pick;
    labelVenue(label,pick);
  }
  function preload(pick){
    if(!tiles.has(pick)){
      const img=new Image();
      img.src='join/tiles/'+pick+'.webp?v=3';
      // Retain only this spin's full-size tiles. The strip covers slow or failed requests.
      tiles.set(pick,{img,ready:img.decode().catch(()=>{})});
    }
    return tiles.get(pick);
  }
  function draw(pick,width=size*.76,offset=0){
    const x=(size-width)/2,top=ground+offset-bases[pick]*width;
    const img=tiles.get(pick)?.img;
    if(img?.complete && img.naturalWidth){
      ctx.drawImage(img,x,top,width,width);
    }else{
      const cell=strip.naturalWidth/8;
      ctx.drawImage(strip,(pick%8)*cell,Math.floor(pick/8)*cell,cell,cell,x,top,width,width);
    }
  }
  function show(pick){
    if(pick==null){
      current=labelled=undefined;
      tiles.clear();
      label.replaceChildren();
      label.classList.remove('long');
      ctx.clearRect(0,0,size,size);
      return;
    }
    if(current!==pick){
      current=pick;
      const tile=preload(pick);
      tile.ready.then(()=>{
        if(!frame && !preparing && current===pick && labelled===pick && tile.img.naturalWidth)show(pick);
      });
    }
    caption(pick);
    ctx.clearRect(0,0,size,size);
    draw(pick);
  }
  function stop(){
    dial.reset();
    preparing=null;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    frame=null;
    for(const id of tiles.keys())if(id!==current)tiles.delete(id);
  }
  function spin(done){
    sound.enable();
    dial.wind();
    // Decide the result first so the penultimate frame cannot skew its odds.
    const pick=random(current);
    const reel=[current??random()];
    while(reel.length<delays.length){
      const lastFrame=reel.length===delays.length-1;
      reel.push(random(current,reel.at(-1),lastFrame?pick:null));
    }
    reel.push(pick);
    const needed=new Set(reel);
    let start,step=0;
    function finish(){
      show(pick);
      stop();
      if(!document.hidden)sound.tick(true);
      done(pick);
    }
    if(reduced.matches)return finish();
    // Decode the actual 640px frames before the first tick, with a bounded wait
    // so a slow connection cannot stall the reel. stop() invalidates this run.
    function begin(){
      if(preparing!==begin)return;
      preparing=null;
      clearTimeout(timer);
      start=performance.now();
      timer=setTimeout(finish,delays.reduce((sum,delay)=>sum+delay,0)+200);
      frame=requestAnimationFrame(animate);
    }
    preparing=begin;
    timer=setTimeout(begin,600);
    Promise.all([...needed].map(id=>preload(id).ready)).then(begin);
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
      dial.advance((step+travel)/delays.length);
      caption(reel[step+(travel>=.5?1:0)]);
      draw(reel[step],size*.645,travel*size);
      draw(reel[step+1],size*.645,(travel-1)*size);
      frame=requestAnimationFrame(animate);
    }
  }
  return {show,spin,stop,ready,caption,allowLift,switchPower:sound.switchPower};
}
