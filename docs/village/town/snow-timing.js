// Input closes on the last tick. Only light and flakes already in flight remain.
export const duration=15000;
export const snowEnd=duration+3400;
function dim(age,delay,length){
  const t=Math.max(0,Math.min(1,(age-duration-delay)/length));
  return 1-t*t*(3-2*t);
}
export const strandLight=age=>dim(age,0,2600);
export const starLight=age=>dim(age,750,2650);
