import {createReel} from './reel.js';
import {venues} from '../docs/village/town/admissions.js';

// Both the real phone and preview use the same controls. Only the live caller
// supplies persistence and a Firebase write.
export function setupEntry({uid,state,canWrite,status,fail,submit,persist=false,root=document}) {
  const el=id=>root.getElementById(id);
  const spin=el('spin'),send=el('send');
  const reel=createReel(el('venue'));
  const storageKey='give-groove.pick.live';
  let key,choice,rolling=false,pending=false,loaded=false;
  const content=el('content');
  function readPick(){
    if(!persist)return null;
    try{
      const saved=JSON.parse(localStorage.getItem(storageKey));
      if(saved?.id?.startsWith(uid+'/') && Number.isInteger(saved.pick) && venues[saved.pick])return saved;
    }catch{} // Storage may be unavailable in embedded QR browsers.
    return null;
  }
  function savePick(pick,done){
    receipt={id:key,pick,done};
    if(persist)try{localStorage.setItem(storageKey,JSON.stringify(receipt));}catch{}
  }

  // A confirmed receipt can be painted before the database connects. It never
  // authorizes a write. Wait for the live round and entry before showing controls.
  let receipt=readPick();
  function render(){
    const {control,summary}=state();
    const id=control && [uid,control.round,control.gate].join('/');
    if(id!==key){
      key=id;
      reel.stop();
      for(const spark of content.querySelectorAll('.glint'))spark.remove();
      content.classList.remove('launch');
      rolling=pending=false;
      receipt=readPick();
      if(receipt && receipt.id!==key){
        receipt=null;
        try{localStorage.removeItem(storageKey);}catch{}
      }
      choice=receipt?.pick??null;
      status('');
    }
    const cached=!summary && receipt?.done;
    const entry=cached?receipt:summary?.entry;
    if(!entry && (!summary || (persist && !loaded))){
      content.hidden=true;
      return;
    }
    if(entry && rolling){reel.stop();rolling=false;}
    const complete=entry && !pending;
    const phase=complete?'done':pending?'saving':rolling?'rolling':choice!=null?'ready':'start';
    const locked=!summary || !canWrite() || pending || Boolean(entry);
    content.dataset.phase=phase;
    content.toggleAttribute('data-closed',Boolean(control?.closed));
    spin.disabled=!loaded || locked || rolling;
    send.disabled=locked || phase!=='ready';
    el('spin-label').textContent=rolling?'뽑는 중':choice!=null?'다시 뽑기':'뽑기';
    el('spin-en').textContent=rolling?'Spinning':choice!=null?'Spin Again':'Spin';
    el('send-label').textContent=pending?'보내는 중':'보내기';
    el('send-en').textContent=pending?'Sending':'Send';
    if(complete){
      if(!cached && (!receipt?.done || receipt.pick!==entry.pick))savePick(entry.pick,true);
      reel.caption(entry.pick);
    }else if(loaded && !rolling){
      reel.show(choice);
    }

    let message='Spin to discover your building.',hint='버튼을 눌러 내 건물을 뽑아보세요.';
    if(complete){
      message='Added to the village!';
      hint='마을에 내 건물이 도착했어요.';
    }else if(pending){
      message='Look up at the village!';
      hint='마을 화면을 봐 주세요.';
    }else if(control?.closed){
      message='Entry is closed.';
      hint='입장이 마감됐어요.';
    }else if(rolling){
      message='Finding your building…';
      hint='어떤 건물이 나올까요?';
    }else if(choice!=null){
      message='Send your building to the village, or spin again.';
      hint='마을로 보내면 건물을 바꿀 수 없어요.';
    }
    el('instruction').textContent=message;
    el('hint').textContent=hint;
    content.hidden=false;
  };
  render();
  reel.ready.then(()=>{loaded=true;render();}).catch(error=>{
    if(content.dataset.phase!=='done')fail(error,'이미지');
  });
  send.onclick=place;
  function launch(){
    content.classList.add('launch');
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const frame=content.querySelector('.globe-frame');
    for(let i=0;i<18;i++){
      const spark=root.createElement('span');
      spark.className='glint';
      spark.setAttribute('aria-hidden','true');
      spark.style.left=48+(i%2?1:-1)*(3+6*Math.sin(i*1.2))+'%';
      spark.style.top=50-i*2.7+'%';
      spark.style.animationDelay=(260+i*22)+'ms';
      spark.onanimationend=spark.onanimationcancel=()=>spark.remove();
      frame.append(spark);
    }
  }
  spin.onclick=()=>{
    if(spin.disabled)return;
    rolling=true;
    status('');
    render();
    reel.spin(pick=>{
      choice=pick;
      rolling=false;
      savePick(pick,false);
      render();
    });
  };
  async function place(){
    if(content.dataset.phase!=='ready' || !canWrite() || pending || choice==null)return;
    const submitted=key;
    pending=true;
    status('');
    render();
    try{
      const added=await submit(choice);
      // A restored entry or another tab winning the write must not replay the launch.
      if(added && key===submitted)launch();
    }catch(error){
      if(key===submitted)fail(error);
    }finally{
      if(key===submitted){pending=false;render();}
    }
  }
  return render;
}
