import {drawPool} from '../village/town/draw-pool.js';
import {venues} from '../village/town/admissions.js';

const el=id=>document.getElementById(id);
const groups=[...document.querySelectorAll('nav a')];
const dialog=document.querySelector('dialog');
const cards=[];
let current;
function open(index){
  current=(index+cards.length)%cards.length;
  const {image,title,color,venue}=cards[current];
  el('large').src=image.src;
  el('label').textContent=title;
  el('finish').textContent=venue.id.includes('-garden-')?'':color.name;
  el('model').href='../village/models/?venue='+venue.id+'&colorway='+color.id;
  if(!dialog.open)dialog.showModal();
}
el('prev').onclick=()=>open(current-1);
el('next').onclick=()=>open(current+1);
dialog.onkeydown=e=>{
  if(e.key==='ArrowLeft')open(current-1);
  if(e.key==='ArrowRight')open(current+1);
};
dialog.onclick=e=>{
  if(e.target===dialog){
    const r=dialog.getBoundingClientRect();
    if(e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom)dialog.close();
  }
};
async function build(){
  const manifest=await (await fetch('../village/assets/venues/manifest.json?v=4')).json();
  const palette=document.createElement('div');
  palette.className='palette';
  for(const color of manifest.colorways){
    const chip=document.createElement('span');
    chip.textContent=color.name;
    chip.style.setProperty('--roof','#'+color.roof);
    chip.style.setProperty('--wall','#'+color.wall);
    palette.append(chip);
  }
  el('palettes').append(palette,palette.cloneNode(true));
  const categories=[...new Set(manifest.venues.map(v=>v.category))];
  let number=0;
  for(const [i,category] of categories.entries()){
    const section=document.createElement('section');
    section.className='group';
    section.id=groups[i].hash.slice(1);
    const items=manifest.venues.filter(v=>v.category===category);
    section.innerHTML='<h2></h2><div class="rows"></div>';
    const heading=section.querySelector('h2');
    heading.textContent=groups[i].textContent;
    const count=document.createElement('small');
    count.textContent=items.length+'종';
    heading.append(count);
    for(const venue of items){
      const row=document.createElement('article');
      row.className='row';
      row.innerHTML='<h3><small></small><b></b><span></span></h3><div class="variants"></div>';
      row.querySelector('small').textContent=String(++number).padStart(2,'0');
      const garden=venue.id.includes('garden');
      const title=garden?venue.label:venue.name+' '+venue.label;
      row.querySelector('b').textContent=garden?venue.label:venue.name;
      row.querySelector('span').textContent=garden?'':venue.label;
      for(const color of manifest.colorways){
        const pick=venues.findIndex(item=>item.venue===venue.id && item.colorway===color.id);
        if(!drawPool.includes(pick))continue;
        const button=document.createElement('button');
        const image=new Image(640,640);
        image.alt=garden?title:title+' '+color.name;
        image.src='../join/tiles/'+pick+'.webp?v=4';
        const index=cards.push({image,title,color,venue})-1;
        button.onclick=()=>open(index);
        button.append(image);
        row.querySelector('.variants').append(button);
      }
      section.querySelector('.rows').append(row);
    }
    el('collection').append(section);
  }
  const sections=[...document.querySelectorAll('.group')];
  function highlight(){
    const atEnd=window.scrollY+window.innerHeight>=document.documentElement.scrollHeight-2;
    const active=atEnd?sections.at(-1):sections.filter(s=>s.getBoundingClientRect().top<=140).at(-1)??sections[0];
    el('palettes').classList.toggle('concealed',active.id==='gardens');
    for(const link of groups){
      if(link.hash==='#'+active.id)link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    }
  }
  window.addEventListener('scroll',highlight,{passive:true});
  window.addEventListener('resize',highlight);
  el(location.hash.slice(1))?.scrollIntoView();
  highlight();
}
build().catch(()=>{el('collection').textContent='도감을 불러오지 못했어요. 새로고침해 주세요.';});
