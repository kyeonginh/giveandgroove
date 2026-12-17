import {bulbs,bulbBoost} from '../docs/village/town/tree-trimmings.js';
import {drawGiftStar} from '../docs/village/town/ending.js';
import {panel} from './panel.js';
import {duration,snowEnd,strandLight,starLight} from '../docs/village/town/snow-timing.js';
import {snowField,snowOverlay} from './snow.js';
import {paintLookout,treeCamera,snowDepth} from './lookout.js';

const clamp=x=>Math.max(0,Math.min(1,x));

const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const el=id=>document.getElementById(id);
const tau=2*Math.PI;

// The tablet has its own camera but shares the Screen's installed strand and star.
function illuminate(ctx,{tree,star,topper},age){
  const [x,y]=tree,h=y-star[1];
  ctx.save();
  treeCamera(ctx,tree);
  ctx.globalCompositeOperation='lighter';
  const halo=ctx.createRadialGradient(0,0,0,0,0,10);
  halo.addColorStop(0,'#fff6d4');halo.addColorStop(.22,'#ffd282cd');
  halo.addColorStop(.52,'#ffac4944');halo.addColorStop(1,'#ffa94100');
  const fade=strandLight(age);
  const sweep=reduced.matches?1:clamp(age/1050);
  for(const [i,p] of bulbs.entries()){
    if(p.x<p.z)continue;
    const light=bulbBoost(i,bulbs.length,sweep);
    if(!light)continue;
    const shimmer=reduced.matches?1:.86+.14*Math.sin(age*.003+i*2.4);
    ctx.globalAlpha=fade*light*shimmer*(.77+.16*Math.cos(i*1.6));
    ctx.save();
    ctx.translate((p.x+p.z)*h*.70,(-p.y+(p.x-p.z)*.20)*h);
    ctx.fillStyle=halo;ctx.fillRect(-10,-10,20,20);
    ctx.restore();
  }
  ctx.globalCompositeOperation='source-over';
  if(age>1050&&topper?.width)drawGiftStar(ctx,{star:[0,-h]},topper,age-1050,starLight(age),reduced.matches);
  ctx.restore();
}

export function setupStation({submit,live,onPhase}){
  document.querySelector('.station-mount').innerHTML=panel;
  const station=document.querySelector('.station'),tablet=station.closest('.tablet');
  const view=el('lookout'),lever=el('lever'),zoom=el('zoom-pad');
  let snow=snowField(),masks,contact;
  let overlay,wall,lights,gesture,start,after,frame,locked=true,armed=false;
  const visible=()=>!tablet.hidden&&!locked;
  function refresh(){
    if(!visible()||!wall?.lookout)return;
    const scene=wall.lookout();
    paintLookout(el('scene'),scene);
    if(start!=null)masks=snowDepth(scene.actors,wall.treeLights.tree,live?'tablet':'both');
  }
  function draw(age=0){
    snow.update(age);
    if(!tablet.hidden){
      snow.draw(view,age,false,masks?.tablet);
      if(lights&&age)illuminate(view.getContext('2d'),lights,age);
    }
    if(overlay)snow.draw(overlay,age,true,masks?.wall);
  }
  const needle=el('needle');
  function travel(value,age=0){
    lever.style.transform='translateY('+(value*76/22*100)+'%)';
    // Wind continuously on the pull. On return each tooth drops, then settles
    // before the next second. Derive position from the same clock as the snow.
    let position=value;
    if(start!=null&&!reduced.matches){
      const phase=age%1000;
      const drop=clamp((phase-783)/84);
      const settle=clamp((phase-867)/133);
      const step=drop<1?1.19*drop*drop*(3-2*drop):
        1+.19*Math.cos(tau*settle)*(1-settle)**2;
      position=1-(Math.floor(age/1000)+step)*1000/duration;
    }
    needle.setAttribute('transform','rotate('+(120*position-60)+')');
  }
  function status(){
    const busy=start!=null;
    el('power-flag').textContent=!locked&&(busy||armed)?'ON':'OFF';
    station.dataset.phase=locked?'locked':busy?'snow':armed?'standby':'off';
    station.classList.toggle('snowing',busy);
    lever.disabled=locked||busy||!armed;
    onPhase?.(station.dataset.phase);
    view.tabIndex=busy?0:-1;
    el('forecast').textContent=locked?(overlay?'엔딩 진행 중':'마을을 불러오는 중'):
      busy?'눈을 내릴 곳을 누르거나 쓸어 주세요':armed?'전원이 켜졌어요. 레버를 끝까지 내려 주세요':'직원이 전원을 켤 때까지 기다려 주세요';
  }
  function cancel(){
    gesture=null;station.classList.remove('pulling');
    if(start==null)travel(0);
  }
  function clear(){
    cancelAnimationFrame(frame);
    contact=after=null;station.classList.remove('touched','afterglow');
    start=null;armed=false;masks=null;live?.stop();cancel();draw();status();
  }
  function animate(now){
    const age=Math.max(0,now-(start??after));
    if(age>=snowEnd){clear();return;}
    if(age>=duration){
      if(start!=null){
        after=start;start=contact=null;live?.stop();
        station.classList.add('afterglow');
        cancel();status();
      }
      draw(age);
      frame=requestAnimationFrame(animate);
      return;
    }
    if(contact&&age-contact.last>=90){
      contact.last=age;
      sprinkle(contact.x,contact.y,true);
    }
    travel(1-age/duration,age);draw(age);
    frame=requestAnimationFrame(animate);
  }
  function release(){
    if(!visible()||!armed||start!=null)return;
    const id=live?.begin();
    if(live&&!id){cancel();return;}
    armed=false;
    snow=snowField(id,wall.treeLights);
    start=performance.now();
    cancel();travel(1);status();
    lights=submit()===false?null:wall.treeLights;
    frame=requestAnimationFrame(animate);
  }
  function sprinkle(x,y,drag=false){
    if(!visible()||start==null)return;
    const at=performance.now()-start;
    if(at>=duration)return;
    if(!snow.target)station.classList.add('touched');
    if(live)live.point(x,y,at,drag,snow);
    else snow.steer(x,y,at,drag);
  }
  function touch(e,drag){
    const box=view.getBoundingClientRect();
    const x=clamp((e.clientX-box.left)/box.width),y=clamp((e.clientY-box.top)/box.height);
    contact={id:e.pointerId,x,y,last:performance.now()-start};
    sprinkle(x,y,drag);
  }
  view.onpointerdown=e=>{
    if(start==null||e.button!==0||!e.isPrimary)return;
    e.preventDefault();view.setPointerCapture(e.pointerId);
    touch(e,false);
  };
  view.onpointermove=e=>{
    if(contact?.id!==e.pointerId)return;
    if(!(e.buttons&1)){contact=null;return;}
    touch(e,true);
  };
  view.onpointerup=view.onpointercancel=view.onlostpointercapture=e=>{
    if(contact?.id===e.pointerId)contact=null;
  };
  window.addEventListener('blur',()=>{contact=null;});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)contact=null;});
  view.onkeydown=e=>{
    if(start==null)return;
    const offset={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0],Enter:[0,0],' ':[0,0]}[e.key];
    if(!offset)return;
    e.preventDefault();
    const prev=snow.target;
    sprinkle(clamp((prev?.x??.5)+offset[0]*.08),clamp((prev?.y??.5)+offset[1]*.08));
  };
  lever.onpointerdown=e=>{
    if(!visible()||!armed||gesture||start!=null||e.button!==0||!e.isPrimary)return;
    e.preventDefault();lever.setPointerCapture(e.pointerId);
    gesture={id:e.pointerId,y:e.clientY,travel:lever.parentElement.getBoundingClientRect().height*.76};
    station.classList.add('pulling');
  };
  const progress=e=>clamp((e.clientY-gesture.y)/gesture.travel);
  lever.onpointermove=e=>{
    if(gesture?.id===e.pointerId)travel(progress(e));
  };
  lever.onpointerup=e=>{
    if(gesture?.id!==e.pointerId)return;
    if(progress(e)>=.92)release();else cancel();
  };
  lever.onlostpointercapture=lever.onpointercancel=e=>{
    if(gesture?.id===e.pointerId)cancel();
  };
  lever.onclick=e=>{if(e.detail===0&&!e.pointerType&&!gesture){release();view.focus({preventScroll:true});}};
  window.addEventListener('blur',cancel);
  window.addEventListener('resize',cancel);
  function expand(open){
    cancel();tablet.classList.toggle('large',open);
    zoom.setAttribute('aria-expanded',String(open));
    zoom.textContent=open?'축소':'확대';
    document.body.style.overflow=open?'hidden':'';
  }
  zoom.onclick=()=>expand(!tablet.classList.contains('large'));
  function select(donate){
    if(!donate&&tablet.classList.contains('large'))expand(false);
    document.querySelector('.desk').classList.toggle('donating',donate);
    document.querySelector('.handset').hidden=donate;
    tablet.hidden=!donate;
    el('entry-tab').setAttribute('aria-pressed',String(!donate));
    el('donate-tab').setAttribute('aria-pressed',String(donate));
    if(start==null)clear();
    refresh();
  }
  if(!live){
    el('entry-tab').onclick=()=>select(false);
    el('donate-tab').onclick=()=>select(true);
    const params=new URLSearchParams(location.search);
    select(params.get('device')==='ipad');
  }else window.addEventListener('keydown',e=>{if(e.key==='Escape')expand(false);});
  return {
    attach(stage,player){
      wall=player;
      if(stage)overlay=snowOverlay(stage);
      if(!live)locked=station.inert=false;
      status();
    },
    power(value){
      if(locked||start!=null||armed===value)return;
      if(after!=null)clear();
      armed=value;
      if(!armed)cancel();
      status();
    },
    lock(value){
      if(value===locked)return;
      locked=station.inert=value;clear();
      if(!locked)refresh();
    },
    close:()=>expand(false),clear,refresh
  };
}
