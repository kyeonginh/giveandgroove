// Screen only. The wall builds a silent movie in this tab. The existing
// audio transport and the native-resolution DOM credits stay independent.
export async function screenFilm({width,height,duration,render,progress,signal}){
  const {encodeEnding}=await import('./lane/encoder.js?v=4');
  signal.throwIfAborted();
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const c=canvas.getContext('2d',{alpha:false});
  c.scale(width/1600,height/900);
  // 30 fps divides evenly into 60 Hz. Leave headroom above 24 for short stalls.
  const fps=30;
  const blob=await encodeEnding(canvas,duration,ms=>render(c,ms),progress,signal,fps);
  canvas.width=0;
  signal.throwIfAborted();
  const video=document.createElement('video');
  video.id='screen-film';
  video.muted=true;video.playsInline=true;video.hidden=true;
  video.preload='auto';
  const url=URL.createObjectURL(blob);
  function dispose(){
    video.onerror=null;
    video.pause();video.remove();
    video.removeAttribute('src');video.load();
    URL.revokeObjectURL(url);
  }
  try{
    await new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>finish(Error('Movie decode timed out')),10000);
      const abort=()=>finish(signal.reason);
      function finish(error){
        clearTimeout(timer);
        signal.removeEventListener('abort',abort);
        video.onloadeddata=video.onerror=null;
        if(error)reject(error);else resolve();
      }
      signal.addEventListener('abort',abort,{once:true});
      video.onerror=()=>finish(video.error);
      video.onloadeddata=()=>finish();
      video.src=url;
    });
    signal.throwIfAborted();
    if(video.videoWidth!==width || video.videoHeight!==height ||
       !Number.isFinite(video.duration) || Math.abs(video.duration*1000-duration)>40)
      throw Error('Incomplete ending');
    document.getElementById('credits').before(video);
    return {video,dispose,fps};
  }catch(error){
    dispose();
    throw error;
  }
}
