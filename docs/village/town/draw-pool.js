import {venues} from './admissions.js';

// Keep historical pick IDs valid. New draws use one finish per garden,
// with twice the weight of a single shop or house colorway.
export const drawPool = venues.flatMap(({venue,colorway}, pick) => {
  if (!venue.includes('-garden-')) return [pick];
  return colorway === 'coral' ? [pick,pick] : [];
});
