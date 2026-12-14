import {arrivalMark} from '../docs/village/town/arrival.js';
// Replay immutable, server-timestamped events. Reconnecting clients use the same order.
export const fields = {guests:'입장', sales:'결제', gifts:'기부'};
export const units = {guests:'명', sales:'건', gifts:'회'};

export function summarize(records) {
  const events = Object.entries(records || {}).map(([id,event])=>({...event,id}));
  events.sort((a,b)=>a.at-b.at || (a.id<b.id?-1:1));
  const totals = {guests:0, sales:0, gifts:0};
  const picks = [], marks = [];
  const undone = new Set();
  for (const event of events) {
    const {field,action,value} = event;
    const before = totals[field];
    if (action === 'undo') undone.add(event.target);
    totals[field] = action === 'set' ? value : Math.max(0,before+value);
    if (field !== 'guests') continue;
    const visible = Math.min(totals.guests,400);
    while (picks.length < visible) {
      // Manual additions use a stable tile on every display.
      marks.push(action==='join'?arrivalMark(event.id):null);
      picks.push(event.pick ?? (picks.length * 37 + 19) % 96);
    }
    marks.length = picks.length = visible;
  }
  return {events,totals,picks,marks,undone};
}
