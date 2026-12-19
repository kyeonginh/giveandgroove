import {venues} from './admissions.js';

const byId=id=>document.getElementById(id);

// Choose an unused plot that faces the same way as the guest's tile.
// Walking and lighting still use the physical plot coordinates.
export function assignPlots(slots,picks,route){
  const free=slots.slice();
  const directions=[[0,-1],[1,0],[0,1],[-1,0]];
  const assigned=picks.map(pick=>{
    const tile=venues[pick];
    const [dx,dz]=directions[tile.turn];
    const garden=tile.venue.includes('garden');
    const match=free.findIndex(({frontage})=>garden?!frontage:
      frontage && frontage[2]===dx && frontage[3]===dz);
    const [slot]=free.splice(Math.max(0,match),1);
    const [x,z]=route.world(slot.p);
    return {...slot,...tile,pick,frontage:garden?null:slot.frontage??[x,z,dx,dz],
      eave:garden?null:slot.eave};
  });
  return assigned.concat(free);
}

export function wallPlayer(sync){
  const stage=byId('stage'),video=byId('prepared-video');
  const prepare=byId('prepare-ending'),play=byId('play-prepared');
  const thumbnail=document.createElement('canvas');
  thumbnail.width=384;thumbnail.height=216;
  const brush=thumbnail.getContext('2d');
  const watching=()=>stage.classList.contains('watching-film');
  const preparing=()=>stage.classList.contains('preparing-film');
  const draw=source=>brush.drawImage(source,0,0,thumbnail.width,thumbnail.height);
  video.muted=true;
  video.controls=false;
  function command(action){
    if(action==='prepare' && !watching())prepare.click();
    if(action==='stop' && watching())play.click();
    if(action==='pause' && watching())video.pause();
    if(action==='play'){
      if(!watching())play.click();
      else video.play().catch(()=>{byId('prepare-status').textContent='재생을 다시 시도해 주세요.';});
    }
  }
  function preview(){
    if(watching() && video.readyState>=2)draw(video);
    else {
      draw(byId('town'));draw(byId('weather'));
      const snow=byId('local-snow');
      if(snow&&!snow.hidden)draw(snow);
    }
    return thumbnail.toDataURL('image/jpeg',.67);
  }
  function report(){
    const info=byId('prepare-status');
    let status=info.textContent || '마을 전경';
    if(watching())status=(video.ended?'재생 완료':video.paused?'일시정지':'재생 중')+' '+Math.floor(video.currentTime)+' / '+Math.round(video.duration)+'초';
    return {ready:!play.disabled,watching:watching(),preparing:preparing(),
      progress:Number(info.dataset.progress??0),
      playing:watching() && !video.paused,status};
  }
  return {sync,command,report,preview};
}
