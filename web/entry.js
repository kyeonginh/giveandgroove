import {createReel} from './reel.js';
import {venues} from '../docs/village/town/admissions.js';



// Both the real phone and preview use the same controls. Only the live caller
// supplies persistence and a Firebase write.
export function setupEntry({uid,state,canWrite,status,fail,submit,persist=false,root=document}) {
  const el=id=>root.getElementById(id);
  const power=el('enter'),spin=el('spin');
  const reel=createReel(el('venue'),spin,place);
  const storageKey='give-groove.pick.live';
  const welcomeKey='give-groove.opened.live';
  let opened=false,lightingTimer;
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
      clearTimeout(lightingTimer);
      lightingTimer=null;
      opened=false;
      if(persist)try{opened=localStorage.getItem(welcomeKey)===key;}catch{}
      reel.stop();
      el('lift').querySelector('.pop-away')?.remove();
      content.classList.remove('launch');
      rolling=pending=false;
      receipt=readPick();
      if(receipt && receipt.id!==key){
        receipt=null;
        try{localStorage.removeItem(storageKey);}catch{}
      }
      choice=opened?receipt?.pick??null:null;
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
    const poweredPhase=lightingTimer?'lighting':rolling?'rolling':choice!=null?'ready':'start';
    const phase=complete?'done':pending?'saving':opened?poweredPhase:'welcome';
    const locked=!summary || !canWrite() || pending || Boolean(entry);
    content.dataset.phase=phase;
    content.toggleAttribute('data-closed',Boolean(control?.closed));
    power.disabled=locked;
    power.setAttribute('aria-pressed',String(phase!=='welcome'));
    el('power-label').textContent=phase==='welcome'?'Off':'On';
    spin.disabled=!loaded || locked || (phase!=='start' && phase!=='ready');
    el('spin-label').textContent=rolling?'Spinning…':choice!=null?'Spin Again':'Spin';
    reel.allowLift(phase==='ready' && !locked,pending);
    if(complete){
      if(!cached && (!receipt?.done || receipt.pick!==entry.pick))savePick(entry.pick,true);
      reel.caption(entry.pick);
    }else if(loaded && !rolling){
      reel.show(opened?choice:null);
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
    }else if(phase==='welcome'){
      message='Enter to light the lantern.';
      hint='버튼을 눌러 랜턴을 켜보세요.';
    }else if(rolling){
      message='Finding your building…';
      hint='어떤 건물이 나올까요?';
    }else if(choice!=null){
      message='Swipe your building up to add it to the village, or spin again.';
      hint='건물을 위로 밀어 마을에 넣어주세요. 마을에 넣은 뒤에는 바꿀 수 없어요.';
    }
    el('instruction').textContent=message;
    el('hint').textContent=hint;
    content.hidden=false;
  };
  render();
  reel.ready.then(()=>{loaded=true;render();}).catch(error=>{
    if(content.dataset.phase!=='done')fail(error,'이미지');
  });
  power.onclick=()=>{
    if(power.disabled || power.hidden)return;
    // Power is local. Only lifting the chosen building records an entry.
    el('lift').querySelector('.pop-away')?.remove();
    opened=!opened;
    if(!opened){
      clearTimeout(lightingTimer);
      lightingTimer=null;
      if(rolling || choice!=null){
        const canvas=el('venue');
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
          // Animate a snapshot so clearing the reel never races the next spin.
          const copy=canvas.cloneNode(false);
          copy.removeAttribute('id');
          copy.getContext('2d').drawImage(canvas,0,0);
          const effect=root.createElement('span');
          effect.className='pop-away';
          effect.setAttribute('aria-hidden','true');
          effect.append(copy);
          effect.onanimationend=effect.onanimationcancel=e=>{
            if(e.animationName==='pop-away')effect.remove();
          };
          el('lift').append(effect);
        }
        reel.stop();
        rolling=false;
        choice=null;
        if(receipt && !receipt.done){
          receipt=null;
          if(persist)try{localStorage.removeItem(storageKey);}catch{}
        }
      }
    }
    reel.switchPower(opened);
    if(persist)try{
      if(opened)localStorage.setItem(welcomeKey,key);
      else localStorage.removeItem(welcomeKey);
    }catch{}
    if(opened && !matchMedia('(prefers-reduced-motion: reduce)').matches){
      lightingTimer=setTimeout(()=>{lightingTimer=null;render();},950);
    }
    render();
  };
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
      if(added && key===submitted)content.classList.add('launch');
    }catch(error){
      if(key===submitted)fail(error);
    }finally{
      if(key===submitted){pending=false;render();}
    }
  }
  return render;
}
