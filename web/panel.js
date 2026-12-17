export const panel=`<div class="station" inert>
        <svg width="0" height="0" style="position:absolute" aria-hidden="true">
          <defs>
            <path id="swipe-hand" d="M-12 17L-24 5Q-27 0 -22 -2Q-19 -3 -12 4L-12 -19Q-12 -26 -5 -24Q-2 -23 -2 -18V-6Q3 -11 7 -5Q12 -8 16 -2Q24 -4 24 3L21 18L17 24H-6Z M0 -18H21 M14 -25L21 -18 14 -11"/>
            <path id="ice-arm" d="M0 0V-25M-6 -19L0 -13 6 -19"/>
          </defs>
        </svg>
        <div class="window">
          <canvas id="scene" width="1500" height="1000" aria-hidden="true"></canvas>
          <canvas id="lookout" width="1500" height="1000" tabindex="0" role="application"
            aria-label="레버가 올라가는 동안 눈 내릴 곳을 터치하거나 손가락으로 쓸어 주세요. 방향키로도 움직일 수 있어요"></canvas>
          <svg class="swipe-hint" viewBox="-32 -32 64 64" aria-hidden="true">
            <use href="#swipe-hand"/>
          </svg>
        </div>
        <div class="lever-panel">
          <div class="rail"></div>
          <svg class="arrows" viewBox="0 0 38 282" aria-hidden="true">
            <path d="M5 6l14 12 14-12"/><path d="M5 70l14 12 14-12"/>
            <path d="M5 134l14 12 14-12"/><path d="M5 198l14 12 14-12"/>
            <path d="M5 262l14 12 14-12"/>
          </svg>
          <button id="lever" disabled aria-label="레버를 아래로 당겨 기부 1회 추가">
            <span class="grip"><span id="power-flag" aria-hidden="true">OFF</span></span>
          </button>
          <div class="catch" aria-hidden="true"></div>
        </div>
        <div class="console-foot">
          <svg class="meter" viewBox="-125 -58 250 116" aria-hidden="true">
            <defs>
              <linearGradient id="ivory" x2="0" y2="1">
                <stop stop-color="#986633"/><stop offset=".25" stop-color="#ffe5a4"/>
                <stop offset=".5" stop-color="#fff1bf"/><stop offset=".75" stop-color="#f8d390"/>
                <stop offset="1" stop-color="#bd8647"/>
              </linearGradient>
              <path id="marks" d="M0 -88V-75 M4.05 -87l-.24 5 M8.09 -86.62l-.47 5"/>
              <g id="tick-block">
                <use href="#marks"/><use href="#marks" transform="rotate(8)"/><use href="#marks" transform="rotate(16)"/>
              </g>
              <g id="pin"><circle r="4" fill="#d7a65e"/><path d="M-2 2L2 -2" stroke="#2c170d" stroke-width="1.5"/></g>
            </defs>
            <rect x="-120" y="-53" width="240" height="106" rx="16" fill="#29211a"/>
            <rect x="-107" y="-47" width="214" height="92" rx="10" fill="url(#ivory)"/>
            <g transform="translate(0 54)" fill="none" stroke="#543118" stroke-width="1.9">
              <path d="M-77 -43A88 88 0 0 1 77 -43"/>
              <path d="M-69 -40A80 80 0 0 1 -47 -65" stroke="#b63120" stroke-width="6"/>
              <use href="#tick-block" transform="rotate(-60)" stroke="#b63120"/>
              <use href="#tick-block" transform="rotate(-36)"/><use href="#tick-block" transform="rotate(-12)"/>
              <use href="#tick-block" transform="rotate(12)"/><use href="#tick-block" transform="rotate(36)"/>
              <path d="M0 -88V-75" transform="rotate(60)"/>
              <path id="needle" d="M-2 -22L-.65 -86L0 -91L.65 -86L2 -22Z" fill="#b32314" stroke="none"/>
            </g>
            <path d="M-38 45V41Q-38 27 -24 27H24Q38 27 38 41V45Z" fill="#3d291c"/>
            <path d="M-97 -41H97" stroke="#fff2b5a0" stroke-width="2"/>
            <use href="#pin" x="-114" y="-34"/><use href="#pin" x="114" y="-34"/>
            <use href="#pin" x="-114" y="34"/><use href="#pin" x="114" y="34"/>
          </svg>
          <svg class="engraving" viewBox="0 0 372 94" aria-hidden="true">
            <rect x="4" y="4" width="364" height="86" rx="19" fill="#1b2019" stroke="#4d200e" stroke-width="3"/>
            <g class="pilot power-light" transform="translate(46 47)">
              <path d="M0 -23V-3 M-10 -15A20 20 0 1 0 10 -15"/>
            </g>
            <path d="M92 39l8 8-8 8M196 39l8 8-8 8" fill="none" stroke="#92673c" stroke-width="3"/>
            <g class="pilot pull-light" transform="translate(146 47)">
              <rect x="-17" y="-21" width="34" height="18" rx="3"/><path d="M0 2V22M-10 12L0 22 10 12"/>
            </g>
            <g class="pilot snow-light">
              <use href="#swipe-hand" x="250" y="47"/>
              <g transform="translate(319 47)">
                <use href="#ice-arm"/><use href="#ice-arm" transform="rotate(60)"/>
                <use href="#ice-arm" transform="rotate(120)"/><use href="#ice-arm" transform="rotate(180)"/>
                <use href="#ice-arm" transform="rotate(240)"/><use href="#ice-arm" transform="rotate(300)"/>
              </g>
            </g>
          </svg>
          <span id="forecast" role="status">마을을 불러오는 중</span>
          <img src="village/town/credits/give-and-groove.webp" alt="Give &amp; Groove">
        </div>
      </div>`;
