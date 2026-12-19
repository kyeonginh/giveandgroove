// Only the wall owns the clock. The operator and Preview read the same state.
// Store a resume marker, never canvases or a recording. A reload of the same
// closed round can rebuild its layers, but must wait for a fresh play command.
export function realtimeEnding({prepare,key,clock,play,pause,stop,duration}){
  const marker='give-groove.realtime-ending';
  const info=document.getElementById('prepare-status');
  let job=null,layers=null,progress=0;
  function notify(value,message){
    progress=value;
    info.dataset.progress=String(value);
    info.textContent=message;
  }
  function invalidate(message){
    if(!job && !layers)return;
    job=null;layers=null;
    stop();
    if(key())try{sessionStorage.removeItem(marker);}catch{}
    notify(0,message);
  }
  async function build(){
    const id=job={};
    layers=null;
    async function checkpoint(percent){
      if(job!==id)throw Error('Cancelled');
      notify(percent,'엔딩 준비 중 '+percent+'%');
      await new Promise(resolve=>setTimeout(resolve,0));
      if(job!==id)throw Error('Cancelled');
    }
    try{
      await checkpoint(0);
      const next=await prepare(checkpoint);
      if(job!==id)return;
      job=null;layers=next;
      if(key())try{sessionStorage.setItem(marker,key());}catch{}
      stop();
      notify(100,'준비 완료');
    }catch(error){
      if(job!==id)return;
      console.warn('Could not prepare village',error);
      invalidate('엔딩을 준비하지 못했어요. 다시 시도해 주세요.');
    }
  }
  function command(action){
    const {watching,playing}=clock();
    if(action==='prepare' && !watching){
      if(job)invalidate('준비를 취소했어요.');
      else build();
    }
    if(!layers)return;
    if(action==='play' && !playing)play();
    if(action==='pause' && playing)pause();
    if(action==='stop' && watching)stop();
  }
  function report(){
    const {seconds,watching,playing}=clock();
    let status=info.textContent || '마을 전경';
    if(watching){
      const label=playing?'재생 중':seconds>=duration?'재생 완료':'일시정지';
      status=label+' '+seconds+' / '+duration+'초';
    }
    return {ready:Boolean(layers),preparing:Boolean(job),watching,playing,status,progress};
  }
  return {
    command,report,invalidate,
    get layers(){return layers;},
    get busy(){return Boolean(job);},
    restore(){
      if(!key())return;
      try{if(sessionStorage.getItem(marker)===key())build();}catch{}
    }
  };
}
