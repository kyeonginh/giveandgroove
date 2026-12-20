import {walkStart,walkEnd} from './ending.js?v=34';

// Only the eight-second camera move is baked. The same canvas remains the
// source for projection, operator thumbnails, scrubbing and offline export.
export function streetFilm(small,repaint){
  const clip=document.createElement('video');
  clip.playsInline=true;
  clip.muted=true;
  clip.preload='auto';
  let blocked=false,loading,failed=false,held;
  const available=()=>!clip.error && clip.readyState>=2;
  const time=ms=>(ms-walkStart)/1000;
  function waitFor(event,timeout){
    return new Promise(resolve=>{
      const timer=setTimeout(done,timeout);
      function done(){
        clearTimeout(timer);
        clip.removeEventListener(event,done);
        clip.removeEventListener('error',done);
        resolve();
      }
      clip.addEventListener(event,done);
      clip.addEventListener('error',done);
    });
  }
  // Keep a single, seekable clip in this page, even when the host ignores
  // byte ranges. A failed download leaves the existing aerial opening intact.
  async function preload(){
    failed=false;
    const abort=new AbortController();
    const timer=setTimeout(()=>abort.abort(),small?5000:12000);
    try{
      const path=small?'lane/walk-small.mp4':'lane/walk.mp4';
      const response=await fetch(path,{signal:abort.signal});
      if(!response.ok)throw Error('HTTP '+response.status);
      const blob=await response.blob();
      const ready=waitFor('loadeddata',1200);
      if(clip.src)URL.revokeObjectURL(clip.src);
      clip.src=URL.createObjectURL(blob);
      clip.load();
      await ready;
    }catch(error){
      failed=true;
      console.warn('Street clip unavailable, using the aerial view.',error);
    }finally{
      clearTimeout(timer);
    }
  }
  function load(){
    return loading??=preload();
  }
  function holdFrame(){
    if(!available())return;
    if(!held){
      const buffer=document.createElement('canvas');
      buffer.width=clip.videoWidth;buffer.height=clip.videoHeight;
      held=buffer.getContext('2d',{alpha:false});
    }
    held.drawImage(clip,0,0);
  }
  clip.onloadeddata=clip.onseeked=()=>{
    if(blocked)holdFrame();
    repaint();
  };
  function pause(){
    if(!clip.paused)clip.pause();
  }
  function reset(){
    pause();
    blocked=false;held=null;
    if(clip.currentTime && clip.readyState)clip.currentTime=0;
  }
  function frame(ms,playing){
    if(ms<walkStart || ms>=walkEnd){
      pause();
      return null;
    }
    if(!loading)load();
    if(!clip.src || clip.error)return null;
    const target=time(ms);
    if(!playing)pause();
    // On devices that disallow even muted playback, step through the clip
    // with the wall clock. Never stall the totals or wait for a network retry.
    const tolerance=!playing ? .008 : blocked ? .042 : .3;
    if(clip.readyState && !clip.seeking && Math.abs(target-clip.currentTime)>tolerance)
      clip.currentTime=target;
    if(playing && clip.paused && !blocked && !clip.ended)
      clip.play().catch(error=>{
        if(error.name==='AbortError')return;
        blocked=true;
        holdFrame();
      });
    // During a manual seek the decoder briefly has no current frame.
    // Keep the last one visible instead of flashing the aerial view.
    return available()?clip:held?.canvas;
  }
  async function seek(ms){
    if(ms<walkStart || ms>=walkEnd || clip.error)return;
    pause();
    if(!available())await load();
    if(!available() || Math.abs(clip.currentTime-time(ms))<.001)return;
    const done=waitFor('seeked',1200);
    clip.currentTime=time(ms);
    await done;
  }
  function prepare(){
    if(failed || clip.error)loading=null;
    return load();
  }
  return {prepare,load,reset,pause,frame,seek};
}
