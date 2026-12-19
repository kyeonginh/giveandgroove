export const panel=`<div class="station" inert>
  <div class="window">
    <canvas id="scene" width="1500" height="1000" aria-hidden="true"></canvas>
    <canvas id="lookout" width="1500" height="1000" tabindex="-1" role="application"
      aria-label="레버가 올라가는 동안 눈 내릴 곳을 터치하거나 손가락으로 쓸어 주세요. 방향키로도 움직일 수 있어요"></canvas>
    <span class="swipe-hint" aria-hidden="true">눈을 내릴 곳을 쓸어보세요</span>
  </div>
  <img class="station-logo" src="village/town/credits/give-and-groove.webp" alt="Give &amp; Groove">
  <div class="lever-panel">
    <div class="ticks"></div>
    <div class="rail"></div>
    <svg class="arrows" viewBox="0 0 24 28" aria-hidden="true"><path d="m4 5 8 7 8-7M4 16l8 7 8-7"/></svg>
    <button id="lever" disabled aria-label="레버를 아래로 당겨 기부 1회 추가" aria-describedby="forecast">
      <span class="grip" aria-hidden="true"></span>
    </button>
  </div>
  <span id="forecast" role="status"></span>
</div>`;
