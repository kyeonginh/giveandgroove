import {drawCredits} from './prepared-ending.js?v=11';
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

export function wallPlayer(sync,ending){
  const thumbnail=document.createElement('canvas');
  thumbnail.width=384;thumbnail.height=216;
  const brush=thumbnail.getContext('2d');
  const draw=source=>brush.drawImage(source,0,0,thumbnail.width,thumbnail.height);
  function preview(){
    const clip=byId('screen-film');
    if(clip && !clip.hidden && clip.readyState>=2)draw(clip);
    else {draw(byId('town'));draw(byId('weather'));}
    const snow=byId('local-snow');
    if(snow&&!snow.hidden)draw(snow);
    if(ending?.report().watching)drawCredits(brush,byId('credits'));
    return thumbnail.toDataURL('image/jpeg',.67);
  }
  return {sync,command:ending?.command,report:ending?.report,preview};
}
