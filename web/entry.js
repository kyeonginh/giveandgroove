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
    if(persist){
      const waiting=el('entry-wait');
      waiting.hidden=!control || (control.entryOpen===true && !control.closed);
      if(!waiting.hidden){
        waiting.querySelector('h1').textContent=control.closed?'Entry is closed':'Entry opens soon';
        waiting.querySelector('p').textContent=control.closed?'Thank you for joining us.':'Stay here. This page will open automatically.';
      }
      if(!control || !waiting.hidden){
        spin.disabled=send.disabled=true;
        content.hidden=true;
        return;
      }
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
    el('spin-label').textContent=rolling?'Spinning':choice!=null?'Spin Again':'Spin';
    el('send-label').textContent=pending?'Sending':'Send';
    if(complete){
      if(!cached && (!receipt?.done || receipt.pick!==entry.pick))savePick(entry.pick,true);
      reel.caption(entry.pick);
    }else if(loaded && !rolling){
      reel.show(choice);
    }

    el('instruction').textContent=complete?'Added to the village!':
      pending?'Look up at the village!':
      control?.closed?'Entry is closed.':
      rolling?'Finding your building…':
      choice!=null?'Send your building to the village or spin again. Once sent, it cannot be changed.':
      'Spin to discover your building.';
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
