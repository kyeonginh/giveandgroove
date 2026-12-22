// Settings belong to the projection computer. They never alter a round.
export function screenSettings(wall,notify){
  const quality=document.getElementById('quality');
  const preparation=document.getElementById('preparation');
  if(!quality || !preparation || !wall.configure)return;
  const key='gg:screen-output:v1';
  let selected={quality:'auto',preparation:'live'};
  try{
    const saved=JSON.parse(localStorage.getItem(key));
    for(const [name,el] of Object.entries({quality,preparation})){
      if([...el.options].some(o=>o.value===saved?.[name]))selected[name]=saved[name];
    }
  }catch{}
  function sync(){
    quality.value=selected.quality;
    preparation.value=selected.preparation;
    const {watching,preparing}=wall.report();
    quality.disabled=preparation.disabled=watching || preparing;
  }
  wall.configure(selected);
  sync();
  quality.onchange=preparation.onchange=()=>{
    const next={quality:quality.value,preparation:preparation.value};
    if(wall.configure(next)){
      selected=next;
      try{localStorage.setItem(key,JSON.stringify(next));}catch{}
      notify();
    }
    sync();
  };
  return sync;
}
