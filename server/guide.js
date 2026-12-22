// The guide is served only after Pages has checked the operator's session.
const sections = [
  ['equipment','준비물'], ['start','Quick Start'], ['setup','화면별 사용법'], ['entry','관객 입장'],
  ['donation','기부 체험'], ['sales','결제와 집계'], ['finale','엔딩 송출'], ['help','문제 해결']
];
const tasks = [
  '모든 기기의 전원 및 인터넷 연결 확인',
  'PC 절전 모드 및 iPad 자동 잠금 해제',
  '대형 디스플레이에서 <b>Screen</b>을 열고 전체화면으로 전환',
  'PC의 별도 창에서 <b>Admin</b>을 열고 <b>송출 중</b> 표시와 마을 화면 확인',
  'iPad에서 <b>Donate</b>를 열고 가로 모드로 전환 후 <b>Expand</b> 선택',
  '페이히어 셀러와 카드 단말기 연결 확인',
  '입장 QR 스캔 후 휴대폰 대기 화면 확인',
  '행사 시작 신호에 맞춰 <b>Admin</b>에서 <b>입장 시작</b> 선택'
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
    ${chapter('equipment','행사 준비물')}
    <table class="equipment">
      <thead><tr><th scope="col">기기</th><th scope="col">수량</th><th scope="col">용도</th></tr></thead>
      <tbody>
        <tr><th scope="row">PC 또는 노트북</th><td>1대</td><td>화면 송출 및 행사 관리</td></tr>
        <tr><th scope="row">iPad</th><td>1대</td><td>기부 체험</td></tr>
        <tr><th scope="row">대형 디스플레이</th><td>1대</td><td>마을 및 엔딩 영상 표시</td></tr>
        <tr><th scope="row">페이히어 단말기</th><td>1대</td><td>결제 자동 집계</td></tr>
      </tbody>
    </table>
    <p>PC 한 대로 송출과 관리가 가능합니다. 대형 디스플레이를 <b>확장 모드</b>로 연결하고, 대형 화면에는 Screen을, PC 화면에는 Admin을 별도 창으로 띄웁니다.</p>
    <p class="note">필요하면 관리자용 PC를 한 대 더 사용할 수 있습니다.</p>
    </section>
    ${chapter('start','행사 시작 전 체크리스트')}
    <div class="progress-line"><output id="completed" aria-live="polite"></output><progress aria-label="준비 진행률" max="${tasks.length}" value="0"></progress><button id="clear-checks" type="button">체크 지우기</button></div>
    <div class="checklist">${tasks.map((task,i)=>`<label><input type="checkbox"><span class="task-number">0${i+1}</span><span>${task}</span></label>`).join('')}</div>
    <p class="note" id="local-note">체크는 이 브라우저에만 저장됩니다. 실제 조작은 각 화면에서 진행합니다.</p>
    </section>
    ${chapter('setup','화면별 사용법')}
    <p><b>Donate</b>만 기기 암호를 사용합니다. 나머지 운영 화면은 관리자 암호로 엽니다. 관객은 암호 없이 QR로 입장합니다.</p>
    <div class="places">
      ${link('screen/','Screen')}<div><b>대형 디스플레이</b> &nbsp; 관리자 암호<br>마을 아래에서 화질과 준비 방식을 고른 뒤 전체화면을 선택합니다. 종료할 때는 Esc를 누릅니다. 송출 창은 항상 맨 앞에 둡니다.</div>
      ${link('admin/','Admin')}<div><b>PC의 별도 창</b> &nbsp; 관리자 암호<br>송출 상태를 확인하고 입장, 집계, 엔딩을 관리합니다.</div>
      ${link('donate/','Donate')}<div><b>기부용 iPad</b> &nbsp; 기기 암호<br>가로 모드에서 Expand를 눌러 확대합니다. 레버는 실제 기부 때만 내립니다.</div>
      ${link('preview/','Preview')}<div><b>연습용 화면</b> &nbsp; 관리자 암호<br>Enter와 Donate 탭에서 체험할 수 있습니다. 연습 기록은 실제 집계에 포함되지 않으며 새로고침하면 사라집니다.</div>
    </div>
    <figure><img loading="lazy" src="guide/screen.webp" alt="마을 아래 화질과 준비 방식, 엔딩 음악, 전체화면을 고르는 Screen"><figcaption>화질과 준비 방식을 고른 다음 전체화면을 누르세요.</figcaption></figure>
    </section>
    ${chapter('entry','QR 입장 안내')}
    <ol>
      <li>Admin 상단의 <b>입장 QR → QR 저장</b>을 눌러 안내문에 넣습니다. 관객 주소는 <b>giveandgroove.pages.dev/enter/</b>입니다.</li>
      <li>송출 미리보기에 마을이 보이면 <b>입장 시작</b>을 누릅니다. 이미 QR을 스캔한 관객의 대기 화면도 자동으로 열립니다.</li>
      <li>입장만 잠시 중단하려면 <b>입장 중지</b>를 누릅니다. 기부와 결제 집계는 계속됩니다.</li>
    </ol>
    <figure><img class="admin-crop" loading="lazy" src="guide/admin.webp" alt="Admin 우측 상단의 입장 QR과 그 아래 입장 시작 버튼"></figure>
    <div class="phone-example">
      <img loading="lazy" src="guide/enter.webp" alt="건물을 뽑은 관객의 스노볼과 초록색 Spin Again, 빨간색 Send">
      <div><h3>관객 안내 예시</h3>
      <p>“초록색 <b>Spin</b>으로 건물을 뽑아 주세요. 마음에 드는 건물이 나올 때까지 <b>Spin Again</b>을 누르셔도 돼요. 빨간색 <b>Send</b>를 누르고 큰 화면을 봐 주세요.”</p>
      <p>건물을 보내면 입장 1명이 기록됩니다. 같은 브라우저로 다시 접속하면 완료 화면이 표시됩니다. 다른 브라우저나 시크릿 모드에서는 중복 참여가 가능합니다.</p></div>
    </div>
    </section>
    ${chapter('donation','기부 체험 진행 순서')}
    <ol>
      <li>직원이 기부를 확인한 뒤 iPad를 건넵니다. 별도의 전원 조작은 필요 없습니다.</li>
      <li>관객이 오른쪽 레버를 <b>끝까지</b> 내리면 기부 1회가 기록되고 트리와 별에 불이 켜집니다.</li>
      <li>레버가 돌아오는 <b>15초</b> 동안 마을을 누르거나 쓸면 손가락을 따라 대형 화면에도 눈이 내립니다. 손을 떼면 남은 눈송이만 마저 떨어집니다.</li>
    </ol>
    <figure><video controls muted playsinline preload="none" poster="guide/donate.webp" src="guide/snow.mp4" aria-label="레버를 내리고 마을에 눈을 내리는 예시"></video>
    <img class="print-only" src="guide/donate.webp" alt="오른쪽 레버가 있는 기부용 아이패드"><figcaption>조작 영상 &nbsp; / &nbsp; 레버가 제자리로 돌아오면 다음 관객이 시작할 수 있습니다.</figcaption></figure>
    <p>레버를 내릴 때마다 한 번씩 집계됩니다. 직전 기부를 잘못 기록했다면 Admin 하단 <b>기부 내역</b>에서 마지막 기록을 확인하고 취소합니다.</p>
    </section>
    ${chapter('sales','결제 자동 집계')}
    <p>페이히어에서 0원을 초과하는 결제가 승인되면 마을의 결제 건수가 1건 늘어납니다. 금액과 관계없이 같은 매장의 같은 결제 ID는 한 번만 집계합니다. 환불해도 누적 건수는 자동으로 줄지 않습니다.</p>
    <h3>집계 수치 정정</h3>
    <p>페이히어 승인 내역과 Admin의 최근 활동을 먼저 대조합니다. 빠진 건이 확실할 때만 Admin 하단 <b>결제 담당</b>에서 추가합니다. 자동 수신한 건을 다시 입력하면 중복 집계됩니다.</p>
    <p>Admin에서 수치를 직접 수정할 수 있습니다. 입장을 0으로 바꾸면 재입장이 가능해집니다. <b>전체 초기화</b>는 기존 기록을 보관하고 새 회차를 시작하므로 단순 수정에는 쓰지 마세요.</p>
    <p class="note">건물은 400채, 결제 조명은 300건, 쌓인 눈은 기부 150회까지 표현됩니다. 그 뒤에도 실제 합계는 늘고 레버를 내릴 때마다 별과 눈이 나타납니다.</p>
    </section>
    ${chapter('finale','46초 엔딩 송출')}
    <h3>Screen에서 화질과 준비 방식 선택</h3>
    <p>전체화면을 열기 전에 화면 아래에서 설정합니다. <b>화질</b>은 자동, 1080p, 4K 중 고릅니다. 자동은 현재 창 크기와 디스플레이 배율을 따릅니다. 두 설정은 송출 PC의 브라우저에 저장됩니다.</p>
    <p><b>실시간</b>은 마을 배경을 먼저 준비하고 재생 중에 움직임을 그립니다. <b>영상 전체</b>는 마감한 마을을 46초짜리 30fps 영상으로 미리 만듭니다. 4K 송출에는 영상 전체를 권장합니다. 준비 시간은 PC 성능에 따라 달라지므로 행사 전에 같은 PC로 리허설하고 마감 후 준비 시간을 확보하세요.</p>
    <p>Admin에 표시되는 실제 준비 결과를 확인합니다. 영상 생성에 실패하면 같은 화질의 실시간 방식으로 전환됩니다. 설정을 바꾸면 Admin에서 다시 준비합니다. 준비 중에는 취소, 재생 중에는 정지 후 변경할 수 있습니다.</p>
    <h3>음악 준비</h3>
    <p>Admin에서 <b>엔딩 재생</b>을 누르면 송출 PC의 Screen에서 <i>When Christmas Comes</i>가 영상과 함께 재생됩니다. 기본 구간은 <b>3:08.9부터 46초</b>입니다.</p>
    <p class="note">송출 PC에서 <b>Screen → 엔딩 음악</b>을 열어 시작 지점을 조절하고 <b>46초 미리 듣기</b>로 출력을 확인하세요. 설정은 같은 브라우저의 Screen과 Preview에 자동 저장됩니다. 새로고침 후 ‘소리 켜기’가 보이면 전체화면 버튼을 한 번 누르세요.</p>
    <h3>Admin에서 진행</h3>
    <ol>
      <li>마지막 결제와 기부까지 들어왔는지 확인하고 Admin에서 <b>집계 마감</b>을 누릅니다. 입장과 모든 수치 입력이 잠깁니다.</li>
      <li>Screen을 전체화면으로 유지하고 <b>엔딩 준비</b>를 누릅니다. 준비 중에도 마을이 계속 표시됩니다.</li>
      <li>진행률이 <b>100%</b>가 되면 행사 신호에 맞춰 <b>재생</b>을 누릅니다. Screen에서 음악과 영상이 함께 시작됩니다. 트리의 별이 떠오른 뒤 최종 집계가 표시되고 음악이 서서히 줄어듭니다.</li>
    </ol>
    <figure><img loading="lazy" src="guide/ending.webp" alt="집계 마감 완료 후 엔딩 준비와 재생 버튼 위치"></figure>
    <p>감사 화면은 <b>정지</b>할 때까지 유지됩니다. 영상 전체로 재생한 경우 브라우저가 지원하면 Admin의 엔딩 진행에 이번 재생에서 누락된 프레임 수가 표시됩니다. 행사 종료 후 공용 기기에서 로그아웃합니다.</p>
    </section>
    ${chapter('help','상황별 확인 사항')}
    <details><summary>로그인 실패</summary><p>Donate는 기기 암호로, Screen과 나머지 운영 화면은 관리자 암호로 엽니다. 인터넷 연결을 확인하고 새로고침한 뒤 다시 입력합니다.</p></details>
    <details><summary>송출 대기 또는 응답 지연</summary><p>PC에서 Screen 창 하나만 열고 대형 디스플레이의 맨 앞에 둡니다. 절전 모드와 네트워크를 점검한 뒤 Admin의 송출 중 표시를 확인합니다.</p></details>
    <details><summary>QR 스캔 후 대기 화면에서 멈춤</summary><p>Admin에서 입장 시작을 눌렀는지 확인합니다. 마감 해제나 전체 초기화 후에는 입장을 다시 엽니다. 만료된 링크라면 Admin에서 현재 QR을 다시 저장합니다.</p></details>
    <details><summary>손가락을 움직여도 눈이 내리지 않는 경우</summary><p>레버가 올라오는 동안만 눈을 내릴 수 있습니다. iPad에서 Donate를, PC에서 Screen을 열었는지 확인합니다. 두 기기의 인터넷 연결을 점검합니다.</p></details>
    <details><summary>결제 승인 후 집계 누락</summary><p>페이히어 셀러 연결과 승인 완료 여부, Admin의 집계 마감 여부를 확인합니다. 마감 중 결제는 마을에 기록되지 않습니다. 같은 카드를 다시 결제하지 마세요.</p></details>
    <details><summary>엔딩 재생 지연 또는 집계 수정</summary><p>준비 중에는 준비 취소, 재생 중에는 정지를 누릅니다. 실시간 재생이 끊기면 Screen에서 영상 전체를 선택하고 다시 준비합니다. 영상 재생도 끊길 때는 1080p로 다시 준비합니다. 수정이 필요하면 마감 해제 후 수치를 고치고 다시 마감합니다. 이후 엔딩 준비부터 다시 진행합니다.</p></details>
    </section>
  </article>
</div>`;
