// Keep one complete local film. Render revision and event totals are part of its identity.
async function storedFilm(write){
  const db=await new Promise((resolve,reject)=>{
    const request=indexedDB.open('give-groove-ending',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('films');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>resolve(request.result);
  });
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction('films',write?'readwrite':'readonly');
      const store=tx.objectStore('films');
      const request=write?store.put(write,'latest'):store.get('latest');
      tx.oncomplete=()=>resolve(request.result);
      tx.onabort=()=>reject(tx.error);
    });
  }finally{db.close();}
}

export function drawCredits(ctx,credits){
  if(credits.hidden)return;
  const bounds=credits.getBoundingClientRect();
  const scale=ctx.canvas.width/bounds.width;
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
  for(const el of credits.querySelectorAll('.greeting,#totals strong,#totals span,.credit-logos img:not([hidden])')){
    const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
    ctx.globalAlpha=Number(credits.style.opacity)*Number(el.closest('.summary')?.style.opacity || 1);
    if(el instanceof HTMLImageElement){
      ctx.drawImage(el,(rect.x-bounds.x)*scale,(rect.y-bounds.y)*scale,rect.width*scale,rect.height*scale);
      continue;
    }
    ctx.font=style.fontStyle+' '+style.fontWeight+' '+parseFloat(style.fontSize)*scale+'px '+style.fontFamily;
    ctx.fillStyle=style.color;
    ctx.fillText(el.textContent,(rect.x+rect.width/2-bounds.x)*scale,(rect.y+rect.height/2-bounds.y)*scale,rect.width*scale);
  }
  ctx.restore();
}

export function preparedEnding({stage,key,duration,filmWidth,assets,begin,render,finish,snapshot}){
  // Preview films belong to this tab and must never replace the projection's saved film.
  const persist=!new URLSearchParams(location.search).has('preview');
  const prepare=document.querySelector('#prepare-ending'),play=document.querySelector('#play-prepared');
  const status=document.querySelector('#prepare-status'),video=document.querySelector('#prepared-video');
  const hold=document.querySelector('#prepare-still'),credits=document.querySelector('#credits');
  const still=hold.getContext('2d');
  let revision=0,job=null,ready=false,watching=false,url=null,pendingLoad=null;
  const notify=text=>{if(status.textContent!==text)status.textContent=text;};

  // The projection owns playback. Only the off-screen scene advances the movie clock.
  async function encode(progress,signal){
    const [{encodeEnding}]=await Promise.all([import('./lane/encoder.js?v=3'),assets()]);
    signal.throwIfAborted();
    const canvas=document.createElement('canvas');canvas.width=filmWidth;canvas.height=filmWidth*9/16;
    const ctx=canvas.getContext('2d',{alpha:false});
    return encodeEnding(canvas,duration,async ms=>{
      await render(ctx,ms);drawCredits(ctx,credits);
    },progress,signal);
  }
  async function background(scene,progress,signal){
    // Only request UHD on large outputs with an accelerated encoder available.
    if(persist && document.querySelector('#town').width>=3200 && window.VideoEncoder){
      try{
        const config={codec:'avc1.640033',width:3840,height:2160,bitrate:35_000_000,
          framerate:24,hardwareAcceleration:'prefer-hardware'};
        if((await VideoEncoder.isConfigSupported(config)).supported){
          return await renderInFrame(scene,progress,signal,'&uhd=1');
        }
      }catch(error){
        signal.throwIfAborted();
        console.warn('Retrying ending at 1080p',error);
      }
    }
    signal.throwIfAborted();
    return renderInFrame(scene,progress,signal,persist?'':'&preview=1');
  }
  async function renderInFrame(scene,progress,signal,quality){
    const frame=document.createElement('iframe');
    frame.inert=true;
    frame.style.cssText='position:fixed;left:-1400px;top:0;width:1280px;height:720px;border:0;visibility:hidden';
    frame.src='?wall=1&encoder=1&v=67'+quality;
    const loaded=new Promise((resolve,reject)=>{
      frame.onload=()=>resolve(frame.contentWindow.villageWall);
      frame.onerror=()=>reject(new Error('Renderer failed to load'));
    });
    document.body.append(frame);
    let timeout;
    try{
      const child=await Promise.race([loaded,new Promise((_,reject)=>{
        timeout=setTimeout(()=>reject(new Error('Renderer timed out')),45000);
        signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
      })]);
      signal.throwIfAborted();
      child.sync(scene.totals,scene.picks,true,null,scene.round);
      return await child.encode(progress,signal);
    }finally{
      clearTimeout(timeout);
      frame.remove();
    }
  }
  function closePlayer(){
    video.pause();watching=false;video.hidden=true;
    stage.classList.remove('watching-film');
    play.textContent='준비 영상 재생';
  }
  function discard(){
    closePlayer();ready=false;play.disabled=true;
    pendingLoad?.abort();
    if(url){
      video.removeAttribute('src');video.load();
      URL.revokeObjectURL(url);url=null;
    }
  }
  function leaveRender(){
    job=null;hold.hidden=true;stage.classList.remove('preparing-film');
    prepare.textContent='영상 미리 준비';if(!snapshot)finish();
  }
  function invalidate(message){
    revision++;
    const hadFilm=job || ready || url;
    if(job){job.abort();leaveRender();}
    discard();
    if(hadFilm)notify(message);
    delete status.dataset.progress;
  }
  async function load(blob,token){
    if(token!==revision)return false;
    url=URL.createObjectURL(blob);
    const controller=new AbortController();
    pendingLoad=controller;
    const playable=new Promise((resolve,reject)=>{
      const done=()=>{cleanup();resolve();};
      const failed=()=>{cleanup();reject(new Error('영상을 열지 못했어요. 다시 준비해 주세요.'));};
      const cancelled=()=>{cleanup();resolve();};
      function cleanup(){
        video.removeEventListener('loadeddata',done);video.removeEventListener('error',failed);
        controller.signal.removeEventListener('abort',cancelled);
      }
      video.addEventListener('loadeddata',done);video.addEventListener('error',failed);
      controller.signal.addEventListener('abort',cancelled);
    });
    video.src=url;
    try{await playable;}finally{if(pendingLoad===controller)pendingLoad=null;}
    if(token!==revision)return false;
    if(video.readyState<2 || Math.abs(video.duration-duration/1000)>.1 || !Number.isFinite(video.duration))
      throw new Error('영상 길이를 확인하지 못했어요. 다시 준비해 주세요.');
    return true;
  }
  function markReady(message){
    ready=true;play.disabled=false;status.dataset.progress='100';notify(message+' 100%');
  }
  async function restore(){
    if(!persist)return;
    const token=revision;
    try{
      const item=await storedFilm();
      if(token===revision && item?.key===key() && await load(item.blob,token)){
        markReady('준비 완료');
      }
    }catch{if(token===revision && url){discard();notify('영상을 다시 준비해 주세요.');}}
  }
  prepare.onclick=async()=>{
    if(job){invalidate('준비를 취소했어요.');return;}
    const token=++revision,signature=key(),controller=new AbortController();
    discard();job=controller;
    try{
      const scene=snapshot?.();
      if(!scene){begin(still);hold.hidden=false;}
      stage.classList.add('preparing-film');
      prepare.textContent='준비 취소';
      const progress=(p,label='영상 만드는 중')=>{
        if(token!==revision)return;
        status.dataset.progress=String(p);
        notify(label+' '+p+'%');
      };
      progress(0,'장면 불러오는 중');
      const frames=p=>progress(Math.min(98,p));
      const blob=scene?await background(scene,frames,controller.signal):await encode(frames,controller.signal);
      controller.signal.throwIfAborted();
      progress(99,'재생 확인 중');
      if(!await load(blob,token))return;
      let message='준비 완료';
      if(persist){
        progress(99,'영상 저장 중');
        try{await storedFilm({key:signature,blob});}
        catch{message='준비 완료 (이 탭에서 재생 가능)';}
      }
      if(token===revision){leaveRender();markReady(message);}
    }catch(error){
      if(token!==revision)return;
      discard();leaveRender();delete status.dataset.progress;
      notify(error.message?.includes('브라우저')?error.message:'준비하지 못했어요. 다시 시도해 주세요.');
      console.warn('Ending preparation failed',error);
    }
  };
  play.onclick=async()=>{
    if(watching){closePlayer();finish();return;}
    if(!ready || job)return;
    finish();watching=true;stage.classList.add('watching-film');video.hidden=false;
    stage.classList.remove('show-player');
    video.currentTime=0;play.textContent='마을로 돌아가기';
    try{await video.play();}
    catch{if(watching){closePlayer();finish();notify('재생을 시작하지 못했어요. 다시 눌러 주세요.');}}
  };
  video.addEventListener('error',()=>{
    if(!watching)return;
    invalidate('재생 오류가 발생했어요. 영상을 다시 준비해 주세요.');finish();
  });
  return {restore,invalidate,encode,get busy(){return (!snapshot && Boolean(job)) || watching;}};
}
