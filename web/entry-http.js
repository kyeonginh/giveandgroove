// Only used when the realtime transport stalls. The same Firebase ID token,
// gate-specific event ID and create-only database rules apply to both transports.
export function entryHttp({user,base,local,initial,receive,unavailable}){
  let timer,reading=false,writing=false,revision=0;
  async function request(path,body){
    const url=new URL('wall/live/'+path+'.json',base);
    if(local)url.searchParams.set('ns','demo-interaction-tree-default-rtdb');
    url.searchParams.set('auth',await user.getIdToken());
    const abort=new AbortController();
    const timeout=setTimeout(()=>abort.abort(),7000);
    try{
      const response=await fetch(url,{
        cache:'no-store',signal:abort.signal,
        ...(body?{method:'PUT',body:JSON.stringify(body)}:{})
      });
      if(!response.ok){
        const error=new Error('Entry request failed ('+response.status+')');
        if([401,403].includes(response.status))error.code='PERMISSION_DENIED';
        throw error;
      }
      return await response.json();
    }finally{clearTimeout(timeout);}
  }
  const target=c=>'rounds/'+c.round+'/events/'+user.uid+'_'+c.gate;
  async function refresh(){
    if(reading || writing)return;
    clearTimeout(timer);
    reading=true;
    const current=revision;
    try{
      const control=await request('control') || initial;
      const entry=await request(target(control));
      if(current===revision)receive(control,entry);
    }catch(error){
      if(current===revision)unavailable(error);
    }finally{
      reading=false;
      if(!document.hidden)timer=setTimeout(refresh,3000);
    }
  }
  window.addEventListener('online',refresh);
  window.addEventListener('pageshow',refresh);
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden)clearTimeout(timer);
    else refresh();
  });
  refresh();
  return async (control,event)=>{
    // A delayed poll must never overwrite a successful receipt.
    writing=true;
    revision++;
    const path=target(control);
    try{
      const saved=await request(path,event);
      receive(control,saved);
      return true;
    }catch(error){
      const existing=await request(path).catch(()=>null);
      if(!existing)throw error;
      receive(control,existing);
      return false;
    }finally{
      writing=false;
      refresh();
    }
  };
}
