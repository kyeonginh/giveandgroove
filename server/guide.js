// The guide is served only after Pages has checked the operator's session.
const sections = [
  ['start','시작 전 확인'], ['setup','기기 준비'], ['entry','관객 입장'],
  ['donation','기부 체험'], ['sales','결제와 집계'], ['finale','엔딩 송출'], ['help','문제 해결']
];
const tasks = [
  '송출 PC와 아이패드의 전원을 연결하고 자동 잠금을 꺼요.',
  'Preview에서 건물 보내기와 눈 내리기를 연습해요.',
  '송출 PC 한 대에서 Screen을 열고 전체화면으로 전환해요.',
  'Admin에서 송출 중 표시와 마을 화면을 확인해요.',
  '기부용 아이패드에서 Donate를 열고 가로로 놓아요.',
  '페이히어 셀러와 카드 단말기가 연결됐는지 확인해요.',
  '입장 QR을 스캔해 휴대폰에 대기 화면이 뜨는지 확인해요.',
  '행사 시작 신호에 맞춰 Admin에서 입장 시작을 눌러요.'
];

function chapter(id, title) {
  const index = sections.findIndex(([key])=>key === id);
  return `<section id="${id}"><div class="chapter">0${index+1} &nbsp; / &nbsp; ${sections[index][1]}</div><h2>${title}</h2>`;
}
function link(path, label) {
  return `<a class="jump" href="${path}" target="_blank" rel="noopener">${label} <span aria-hidden="true">↗</span></a>`;
}
export const guide = `
<div class="cover">
  <div class="cover-text"><span>GIVE &amp; GROOVE &nbsp; / &nbsp; 2026</span><h1>행사 운영 가이드</h1></div>
  <img src="guide/village.webp" alt="" fetchpriority="high">
</div>
<div class="manual">
  <aside>
    <nav aria-label="운영 가이드 목차">${sections.map(([key,label],i)=>`<a href="guide/#${key}"><span>0${i+1}</span>${label}</a>`).join('')}</nav>
    <button id="print-guide" type="button">인쇄 / PDF 저장</button>
  </aside>
  <article>
    ${chapter('start','행사 시작까지 한눈에')}
    <div class="progress-line"><output id="completed" aria-live="polite"></output><progress aria-label="준비 진행률" max="${tasks.length}" value="0"></progress><button id="clear-checks" type="button">체크 지우기</button></div>
    <div class="checklist">${tasks.map(task=>`<label><input type="checkbox"><span>${task}</span></label>`).join('')}</div>
    <p class="note" id="local-note">체크는 이 브라우저에만 저장돼요. 실제 조작은 각 화면에서 진행하세요.</p>
    </section>
    ${chapter('setup','어느 기기에서 열까요?')}
    <p>주소를 각 기기에서 열고 암호만 입력하세요. 새 탭에서는 다시 물어볼 수 있어요.</p>
    <div class="places">
      ${link('admin/','Admin')}<div><b>운영자 노트북</b> &nbsp; 관리자 암호<br>입장을 열고, 집계를 확인하고, 엔딩을 재생해요.</div>
      ${link('screen/','Screen')}<div><b>대형 화면과 연결한 PC</b> &nbsp; 기기 암호<br>마을 아래 전체화면을 누르세요. 나갈 때는 Esc를 눌러요. 송출 탭은 항상 맨 앞에 두세요.</div>
      ${link('donate/','Donate')}<div><b>기부용 아이패드</b> &nbsp; 기기 암호<br>가로 모드에서 Expand를 눌러 확대해요. 레버는 실제 기부 때만 내려요.</div>
      ${link('preview/','Preview')}<div><b>연습용 화면</b> &nbsp; 관리자 암호<br>Enter와 Donate 탭에서 체험해 보세요. 연습 기록은 실제 집계에 섞이지 않고 새로고침하면 사라져요.</div>
    </div>
    <figure><img loading="lazy" src="guide/screen.webp" alt="마을 전경 아래 중앙에 전체화면 버튼이 있는 Screen"><figcaption>Screen에서 먼저 해상도와 전체화면을 설정하세요.</figcaption></figure>
    </section>
    ${chapter('entry','QR로 입장을 열어요')}
    <ol>
      <li>Admin 상단의 <b>입장 QR → QR 저장</b>을 눌러 안내문에 넣어요. 관객 주소는 <b>giveandgroove.pages.dev/enter/</b>예요.</li>
      <li>송출 미리보기에 마을이 보이면 <b>입장 시작</b>을 누르세요. 이미 QR을 스캔한 관객의 대기 화면도 자동으로 열려요.</li>
      <li>잠깐 입장만 막으려면 <b>입장 중지</b>를 눌러요. 기부와 결제 집계는 계속돼요.</li>
    </ol>
    <figure><img class="admin-crop" loading="lazy" src="guide/admin.webp" alt="Admin 우측 상단의 입장 QR과 그 아래 입장 시작 버튼"></figure>
    <div class="phone-example">
      <img loading="lazy" src="guide/enter.webp" alt="건물을 뽑은 관객의 스노볼과 초록색 Spin Again, 빨간색 Send">
      <div><h3>관객에게 이렇게 안내하세요</h3>
      <p>“초록색 <b>Spin</b>으로 건물을 뽑아 주세요. 마음에 드는 건물이 나올 때까지 <b>Spin Again</b>을 누르셔도 돼요. 빨간색 <b>Send</b>를 누르고 큰 화면을 봐 주세요.”</p>
      <p>보낼 때 입장 1명이 기록돼요. 같은 브라우저로 다시 열면 완료 화면이 보여요. 다른 브라우저나 시크릿 모드에서는 중복 참여가 가능해요.</p></div>
    </div>
    </section>
    ${chapter('donation','손끝으로 눈을 내려요')}
    <ol>
      <li>직원이 기부를 확인한 뒤 아이패드를 건네요. 별도의 전원 조작은 없어요.</li>
      <li>관객이 오른쪽 레버를 <b>끝까지</b> 내리면 기부 1회가 기록되고 트리와 별에 불이 켜져요.</li>
      <li>레버가 돌아오는 <b>15초</b> 동안 마을을 누르거나 쓸어 보세요. 손가락을 따라 대형 화면에도 눈이 내려요. 손을 떼면 남은 눈송이만 마저 떨어져요.</li>
    </ol>
    <figure><video controls muted playsinline preload="none" poster="guide/donate.webp" src="guide/snow.mp4" aria-label="레버를 내리고 마을에 눈을 내리는 예시"></video>
    <img class="print-only" src="guide/donate.webp" alt="오른쪽 레버가 있는 기부용 아이패드"><figcaption>조작 영상 &nbsp; / &nbsp; 레버가 제자리로 돌아오면 다음 관객이 시작할 수 있어요.</figcaption></figure>
    <p>레버를 내릴 때마다 한 번씩 집계돼요. 직전 기부를 잘못 기록했다면 Admin 하단 <b>기부 내역</b>에서 마지막 기록을 확인하고 취소하세요.</p>
    </section>
    ${chapter('sales','자동 결제를 확인해요')}
    <p>페이히어에서 0원을 초과하는 결제가 승인되면 마을의 결제가 한 건 늘어요. 금액과 관계없이 같은 매장의 같은 결제 ID는 한 번만 세요. 환불해도 누적 건수는 자동으로 줄지 않아요.</p>
    <h3>수치가 다르면</h3>
    <p>페이히어 승인 내역과 Admin의 최근 활동을 먼저 대조하세요. 빠진 건이 확실할 때만 Admin 하단 <b>결제 담당</b>에서 추가하세요. 자동 수신한 건을 또 입력하면 중복돼요.</p>
    <p>Admin에서 숫자를 직접 수정할 수도 있어요. 입장을 0으로 바꾸면 재입장이 가능해져요. <b>전체 초기화</b>는 기존 기록을 보관하고 새 회차를 시작하므로 단순 수정에는 쓰지 마세요.</p>
    <p class="note">건물은 400채, 결제 조명은 300건, 쌓인 눈은 기부 150회까지 표현돼요. 그 뒤에도 실제 합계는 늘고 레버를 내릴 때마다 별과 눈이 나타나요.</p>
    </section>
    ${chapter('finale','마지막 25초를 준비해요')}
    <ol>
      <li>마지막 결제와 기부까지 들어왔는지 확인하고 Admin에서 <b>집계 마감</b>을 누르세요. 입장과 모든 수치 입력이 잠겨요.</li>
      <li>Screen을 전체화면으로 유지하고 <b>엔딩 준비</b>를 눌러요. 마을이 계속 보여도 정상이에요.</li>
      <li>진행률이 <b>100%</b>가 되면 행사 신호에 맞춰 <b>재생</b>을 눌러요. 골목을 지나 트리의 별이 떠오른 뒤 최종 집계가 나와요.</li>
    </ol>
    <figure><img loading="lazy" src="guide/ending.webp" alt="집계 마감 완료 후 엔딩 준비와 재생 버튼 위치"></figure>
    <p>감사 화면은 <b>정지</b>할 때까지 유지돼요. 행사가 끝나면 공용 기기에서 로그아웃하세요.</p>
    </section>
    ${chapter('help','막혔을 때 확인할 것')}
    <details><summary>암호가 맞는데 열리지 않아요</summary><p>Guide, Preview, Admin은 관리자 암호를 써요. Screen과 Donate는 기기 암호를 써요. 연결을 확인하고 새로고침한 뒤 해당 암호를 다시 입력하세요.</p></details>
    <details><summary>Admin에서 송출 대기나 지연이 보여요</summary><p>송출 PC에서 Screen 한 개만 열고 탭을 맨 앞으로 가져오세요. 절전 모드와 네트워크를 확인한 후 잠시 기다려 송출 중 표시를 확인하세요.</p></details>
    <details><summary>QR을 찍어도 대기 화면에 머물러요</summary><p>Admin에서 입장 시작을 눌렀는지 확인하세요. 마감 해제나 전체 초기화 후에는 입장을 다시 열어야 해요. 만료된 링크라면 Admin에서 현재 QR을 다시 저장하세요.</p></details>
    <details><summary>손가락을 움직여도 눈이 안 내려요</summary><p>레버가 올라오는 동안만 눈을 내릴 수 있어요. 아이패드가 실제 Donate인지, 송출 PC가 Screen인지, 두 기기의 인터넷이 연결됐는지 확인하세요. 연습은 Preview의 Donate 탭에서 하세요.</p></details>
    <details><summary>승인한 결제가 보이지 않아요</summary><p>페이히어 셀러 연결과 승인 완료 여부, Admin의 집계 마감 여부를 확인하세요. 마감 중 결제는 마을에 기록되지 않아요. 같은 카드를 다시 결제하지 마세요.</p></details>
    <details><summary>엔딩이 끊기거나 수치 수정이 필요해요</summary><p>준비 중에는 준비 취소, 재생 중에는 정지를 누르세요. 끊기면 송출 PC 출력을 1080p로 낮추세요. 수정이 필요하면 마감 해제 후 수치를 고치고 다시 마감하세요. 엔딩 준비부터 다시 진행하세요.</p></details>
    </section>
  </article>
</div>`;
