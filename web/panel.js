export const panel=`<div class="station" inert>
  <div class="window">
    <canvas id="scene" width="1500" height="1000" aria-hidden="true"></canvas>
    <canvas id="lookout" width="1500" height="1000" tabindex="-1" role="application"
      aria-label="Tap, swipe or use the arrow keys to make it snow while the lever rises."></canvas>
    <span class="swipe-hint" aria-hidden="true">Swipe to make it snow</span>
    <div class="station-logos">
      <img src="village/town/credits/kiss-and-ride.webp" alt="Kiss &amp; Ride">
      <img src="village/town/credits/give-and-groove.webp" alt="Give &amp; Groove">
    </div>
  </div>
  <div class="lever-panel">
    <div class="ticks"></div>
    <div class="rail"></div>
    <svg class="arrows" viewBox="0 0 24 28" aria-hidden="true"><path d="m4 5 8 7 8-7M4 16l8 7 8-7"/></svg>
    <button id="lever" disabled aria-label="Pull the lever down to record one donation" aria-describedby="forecast">
      <span class="grip" aria-hidden="true"></span>
    </button>
  </div>
  <span id="forecast" role="status"></span>
</div>`;
