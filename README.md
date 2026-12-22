# Give & Groove

## 행사 운영

`main`의 `docs/`가 배포 폴더입니다. [메인 화면](https://giveandgroove.pages.dev/)에서 Enter, Screen, Admin, Donate, Guide, Preview 중 하나를 선택합니다.

- **Firebase** 프로젝트 이름은 `giveandgroove`, 웹 앱 닉네임은 `giveandgroove-web`입니다. 프로젝트 ID는 `interaction-tree`로 유지합니다. 로그인 계정과 집계는 기존 Authentication 및 Realtime Database를 사용합니다.
- **Cloudflare Pages**에 연결할 때는 프로젝트 이름 `giveandgroove`, 브랜치 `main`, 프레임워크 `None`, 빌드 명령 `exit 0`, 출력 폴더 `docs`를 사용합니다. 배포 후 실제로 발급된 주소를 확인하세요.
- **주소 변경** 후에는 최종 주소에서 관리자 화면을 열어 입장 QR을 다시 저장하고 운영진 링크도 교체합니다. 도메인이 달라지면 같은 기기에서도 익명 로그인 정보가 공유되지 않아 중복 입장이 가능합니다. 한 행사에서는 하나의 도메인만 안내하세요.
- **배포 점검** 워크플로는 기본적으로 `https://giveandgroove.pages.dev`를 사용합니다. 다른 배포본은 GitHub Actions 저장소 변수 `EVENT_SITE_URL`로 지정할 수 있습니다.

1. Firebase Authentication에서 익명과 이메일/비밀번호 로그인을 켭니다. **Realtime Database → 규칙**에 [규칙 파일](database.rules.json)을 게시합니다. 기존에 별도 설정한 경로가 있으면 병합합니다. CLI에서는 `firebase deploy --only database --project interaction-tree`를 사용합니다. 사이트와 DB 규칙은 따로 배포합니다.
2. 행사 전 Firebase Realtime Database의 비공개 경로 `accessKeys/admin`과 `accessKeys/device`에 서로 다른 암호로 만든 설정값을 문자열로 저장합니다. 암호 원문과 설정값을 공유 문서나 저장소에 넣지 마세요. 결제 수신 전용 계정은 유지합니다.
3. [행사 관리](https://giveandgroove.pages.dev/admin/)와 [송출 화면](https://giveandgroove.pages.dev/screen/)을 관리자 암호로 엽니다. PC 한 대로 운영할 때는 대형 디스플레이를 확장 모드로 연결하고 Screen을 대형 화면에 전체화면으로 표시합니다. Admin은 PC의 별도 창에 두고 절전 모드를 해제합니다. 관리자 창에서 약 2초마다 오는 상태 신호와 약 4초마다 갱신되는 미리보기를 확인합니다. 송출은 한 대를 기준으로 합니다.
4. **입장 QR**을 저장해 안내문에 넣습니다. QR은 고정 주소 `enter/`으로 연결됩니다. **입장 시작**을 누르면 대기 중인 화면이 자동으로 열립니다. **입장 중지**는 결제와 기부에 영향을 주지 않습니다. 전체 초기화 또는 마감 해제 후에는 다시 입장 시작을 누르세요. 예전 리허설 주소는 만료되어 행사에 연결되지 않습니다. 리허설용 QR을 인쇄했다면 관리 화면에서 새로 저장해 교체하세요. 화면 체험은 [프리뷰](https://giveandgroove.pages.dev/preview/)에서, 로그인과 권한 테스트는 로컬 에뮬레이터에서 진행합니다. 기존 `join/`, `staff/donation/`, `staff/payment/`는 각각 새 행사 주소로 이동합니다.
5. 행사 종료 시 **집계 마감 → 엔딩 준비 → 100% 완료 후 재생** 순서로 진행합니다. 마감하면 QR 입장과 모든 수치 입력이 잠깁니다. Screen 하단에서 화질(자동, 1080p, 4K)과 준비 방식(실시간, 영상 전체)을 각자 고릅니다. 기본값은 자동과 실시간입니다. 실시간은 배경을 미리 그리며 영상 전체는 마감한 마을을 선택한 해상도로 46초, 30fps 영상으로 만듭니다. 4K에서는 영상 전체를 권장합니다. 화면을 전체화면으로 연 다음 준비하고 Admin에서 실제 준비 결과를 확인합니다. 브라우저가 인코딩을 지원하지 않거나 생성에 실패하면 같은 화질의 실시간 방식으로 전환됩니다. 화질과 준비 방식은 브라우저에 저장되며 변경하면 다시 준비해야 합니다. 영상은 송출 탭의 메모리에만 있습니다. 같은 탭에서 새로고침하면 마감한 집계가 일치할 때 다시 준비하며 재생은 직접 시작합니다. 마감을 해제하려면 준비 중에는 취소를, 재생 중에는 정지를 먼저 누릅니다. 집계 수정 후에는 다시 마감하고 엔딩을 준비합니다.

**엔딩 음악**은 Admin에서 엔딩을 재생하면 Screen에서 자동으로 시작합니다. 기본 구간은 When Christmas Comes 3:08.9부터 46초이며, 마지막 3초간 음량이 줄어듭니다. Screen 또는 Preview의 엔딩 음악에서 시작 지점을 조정하면 이 브라우저에 자동 저장되고 같은 브라우저의 두 화면에 적용됩니다. 일시정지와 이어보기는 재생을 시작한 구간을 유지합니다. 행사 전 송출 PC에서 전체화면 버튼을 누르거나 미리 듣기로 오디오 출력을 확인하세요.

음원 원본은 저장소에 올리지 않습니다. 인증된 관리자 세션에서만 Pages가 음원 전용 키를 반환합니다. 기존 서버 비밀값으로 보호된 키를 교체하려면 먼저 보관한 음원 전용 키를 Pages Secret `ENDING_MEDIA_KEY`로 설정합니다. 이 값은 32바이트 키의 Base64 표현입니다. `WALL_STAFF_PASSWORD`를 변경하기 전에도 이 작업이 필요합니다.


**46초 엔딩**에서는 사람 눈높이로 불빛을 따라 골목을 걷다가 광장 트리를 만납니다. 카메라가 트리 꼭대기에서 떠오르는 별을 따라 숲과 골짜기 불빛, 눈 덮인 두 겹의 산맥을 지나 밤하늘로 올라갑니다. 37.8초 무렵 감사 문구에 이어 집계가 나타납니다. 결제가 300건을 넘으면 처마를 따라 불빛이 한 번 번지고, 기부가 150회를 넘으면 금빛 눈송이가 섞입니다. 횟수가 더 늘어도 재생 시간은 그대로입니다. 마지막 감사 화면에는 마을의 표시 한도와 관계없이 마감 시점의 실제 입장 인원, 결제 건수, 기부 횟수가 나옵니다. 정지를 누를 때까지 이 화면을 유지합니다.

골목 구간은 마을의 3D 모델로 미리 만든 8초 영상입니다. 골목 안의 배치와 인파는 고정이며 광장과 집계는 해당 회차 기준입니다. Screen은 1080p 골목을 사용하고 폭 960px 이하 Preview는 540p를 사용합니다. 화면 동작 줄이기가 켜져 있거나 영상 다운로드가 실패하면 마을 전경으로 시작합니다. 골목을 다시 만들려면 저장소 루트에서 `npm run build:lane`과 `python design/town-study/render_walk.py`를 차례로 실행하세요.

| 경로 | 기능 |
| --- | --- |
| `enter/` | 빈 스노볼 아래 초록색 뽑기 버튼으로 건물을 고릅니다. 다시 뽑기는 횟수 제한이 없습니다. 빨간색 보내기를 누르면 입장이 기록되고 건물이 마을로 날아갑니다. 같은 브라우저로 다시 방문하면 완료 화면이 보입니다. 다른 기기나 시크릿 모드를 쓰거나 저장 공간을 지우면 중복 입장이 가능합니다. |
| [`staff/`](https://giveandgroove.pages.dev/staff/) | 기부 횟수를 확인하고 마지막 기부를 취소합니다. |
| `donate/` | 기기 암호로 연 아이패드에서 레버를 끝까지 내리면 기부 1회가 기록됩니다. 레버가 올라가는 15초 동안 마을을 누르거나 쓸면 눈이 내립니다. 손을 떼면 떠 있는 눈송이만 마저 내려옵니다. 약 3초 동안 조명이 잦아들고 다음 관객이 바로 사용할 수 있습니다. |
| `payment/` | 결제 수동 기록과 직전 입력 취소에 사용합니다. 자동 수신한 결제를 다시 입력하지 마세요. |
| `screen/` | 마을만 표시합니다. 화면에는 최대 400채, 결제 300건까지 조명, 기부 150회까지 적설을 반영합니다. 실제 합계는 계속 집계합니다. 기부 151회부터도 레버를 내릴 때마다 트리 조명과 별이 켜지고 손가락 위치에 눈이 내립니다. 쌓인 눈의 높이와 상시 전구 수는 150회에서 유지됩니다. |
| `admin/` | 입장, 결제, 기부 슬라이더와 증감, 직접 수정, 최근 기록, 송출 상태와 엔딩 제어를 제공합니다. 입장 수치를 0으로 수정하면 재입장이 열립니다. 전체 초기화는 새 회차를 시작하고 이전 회차를 보관합니다. |
| [`guide/`](https://giveandgroove.pages.dev/guide/) | 관리자 암호로 운영 순서와 체크리스트를 엽니다. 체크는 현재 브라우저에만 저장됩니다. 본문은 Pages Function이 Firebase 관리자 세션을 확인한 후 제공합니다. |
| `preview/` | 관리자 암호로 열고 휴대폰 입장과 아이패드 기부, 마을 송출을 함께 체험합니다. 세 수치는 0부터 시작하며 새로고침하면 초기화됩니다. 엔딩 준비가 100% 완료되면 엔딩 재생을 누릅니다. Screen과 같은 방식으로 실시간 재생하며, 이 탭의 가상 집계를 바꾸면 다시 준비해야 합니다. |
| `village/town/` | 행사 데이터와 독립된 시뮬레이터입니다. |

기록은 `wall/live/rounds/{회차}/events`에 누적합니다. 행사 전에 예상 동시 접속 수와 현장 공용 Wi-Fi의 IP당 익명 가입 한도를 확인합니다. 운영자 비밀번호와 서비스 계정 키는 저장소에 넣지 않습니다.

### 아이패드 눈 연동

Firebase Realtime Database에 [눈 위치 연동 규칙](database.rules.json)을 게시하고 Donate와 Screen을 새로고침합니다. 기존에 별도 설정한 경로가 있으면 보존하고 `wall/$room/rounds/$round` 아래의 `events/$id`와 `snow` 규칙을 함께 반영합니다. 기존 직원 전원 규칙은 제거합니다. 눈 위치 읽기가 거부되면 일반 기부 기록을 사용하고 송출 화면에는 마을 전체에 눈이 내립니다.

직원 확인 없이 레버를 끝까지 내릴 때마다 기부가 기록됩니다. 연습은 [Preview의 Donate 탭](https://giveandgroove.pages.dev/preview/?device=ipad)에서 진행합니다. 손가락 경로는 회차별 `snow` 한 곳에 덮어쓰며 집계에는 영향을 주지 않습니다. 마감 전 해당 기부를 입력한 계정만 15초 동안 전송할 수 있습니다.

### 페이히어 결제 알림

[Pages 수신 함수](functions/webhooks/payments.js)는 조이양조 앱의 `payment.status_changed` 알림을 `https://giveandgroove.pages.dev/webhooks/payments`에서 받습니다. 페이히어 검증 키의 SHA-256 지문을 확인하고, 0원 초과 승인마다 현재 회차의 결제를 1건 올립니다. 같은 매장과 결제 ID는 한 번만 기록합니다. 환불은 누적 건수를 차감하지 않습니다. 집계 마감 중에는 기록하지 않습니다. 자동 집계 중에는 같은 결제를 수동으로 입력하지 마세요.

1. 자동 수신 전용 Firebase 로그인 `wall_staff`는 내부적으로 `wall_staff@giveandgroove.invalid`를 사용합니다. 메일을 받지 않는 계정이므로 Firebase 관리자가 Authentication의 UID를 확인하고 Realtime Database의 `roles/<UID>`에 문자열 `staff`를 한 번 설정합니다. 수신 함수는 다른 역할을 거부합니다.
2. Cloudflare Pages의 giveandgroove 프로젝트에서 Settings → Variables and Secrets → Production에 `WALL_STAFF_EMAIL`과 `WALL_STAFF_PASSWORD`를 각각 Secret으로 저장하고 main을 다시 배포합니다. 첫 값은 `wall_staff` 또는 기존 스태프 이메일, 둘째 값은 해당 Firebase 계정의 별도 비밀번호입니다. Preview에는 운영 정보를 넣지 않습니다. 검증 키 교체 시 `PAYHERE_WEBHOOK_SHA256`에 새 지문(소문자 64자리)을 설정합니다.
3. 기본 범위는 연결된 앱의 전체 매장과 열린 현재 회차입니다. 단말기 구분은 없습니다. 일반 영업과 분리해야 한다면 활성화 전에 `PAYHERE_SID`(매장), `PAYHERE_START` 이상, `PAYHERE_END` 미만(시차 포함 ISO 8601 승인 시각), `WALL_ROUND`(회차)으로 제한합니다. 전체 초기화 이전 승인은 새 회차에 넣지 않습니다.
4. `curl -I https://giveandgroove.pages.dev/webhooks/payments`는 POST 전용이라 405입니다. `X-Giveandgroove-Wall: configured`는 두 설정값의 형식 검사를 통과했다는 뜻이며 로그인 성공을 보장하지 않습니다. `invalid`는 이메일 형식이나 비밀번호 설정 오류, `pending`은 설정 누락을 뜻합니다. 설정 오류나 기록 실패는 429로 재전송을 요청합니다. 공급자 재시도 기한이 지난 건은 자동 복구되지 않습니다.

실제 결제 없이 독립된 로컬 에뮬레이터에서 검증할 수 있습니다.

```sh
firebase emulators:exec --only auth,database --project demo-interaction-tree "PAYHERE_TEST_EMULATORS=1 node --test tests/payhere-pages.test.mjs"
```

### 운영 화면 암호

- Screen, Admin, Guide, Preview, Payment, Staff는 관리자 암호를 사용합니다. 기부 체험용 iPad에서 여는 Donate만 기기 암호를 사용합니다. 관객은 가입이나 암호 입력 없이 QR로 입장합니다.
- 운영 세션은 탭에서 최대 12시간 유지됩니다. 암호를 교체해도 기존 세션은 남으므로 즉시 종료해야 한다면 Firebase 콘솔에서 해당 `sessions/<uid>`를 삭제합니다.
- 설정값은 [앱의 변환 함수](web/accounts.js)와 같은 방식으로 만듭니다. 암호를 UTF-8로 인코딩한 후 `giveandgroove/2026/admin` 또는 `giveandgroove/2026/device`를 salt로 사용해 PBKDF2-HMAC-SHA256을 600,000회 적용하고 32바이트 결과를 표준 Base64로 인코딩합니다. 설정값은 암호와 동일하게 보호합니다.

### 로컬 검증

`npm ci` 후 `npm run build`로 웹 번들을 갱신합니다. localhost와 127.0.0.1은 Auth 9099와 Database 9000 에뮬레이터만 사용합니다. Java 21, Chrome, Python Playwright와 Firebase CLI를 설치한 후 빈 에뮬레이터에서 실행합니다.

```sh
firebase emulators:exec --only auth,database --project demo-interaction-tree "python design/town-study/check_event.py"
```

#### 부하 테스트

아래 두 검사는 따로 실행합니다. 첫 검사는 빈 로컬 에뮬레이터에 관객 400명(초당 최대 3명, 익명 로그인 포함), 결제 웹훅 360건(중복 59건 포함), 기부 152회와 눈 좌표 240개를 보냅니다. 결제는 수신 함수에 모의 요청을 전달합니다. 외부 결제망과 운영 Firebase의 연결 한도는 측정하지 않습니다.

두 번째 검사는 로컬 Chromium에서 송출 화면 한 개를 열어 1080p와 4K를 차례로 검사합니다. 빈 마을과 건물 300개가 있는 마을에 각각 초당 1명, 2명, 3명을 추가합니다. 입장 때는 5초간 입력과 이후 2초간 브라우저 프레임 콜백 간격을, 엔딩 때는 마지막 고정 화면 전까지 그리기 호출 간격을 측정합니다. 현장 송출 장비에서의 실제 표시 속도와 다를 수 있습니다.

```sh
firebase emulators:exec --only auth,database --project demo-interaction-tree "node tests/stress-wall.mjs --paced"
python design/town-study/bench_screen.py
```

## FastAPI health service

## Local run

```sh
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
curl --fail http://127.0.0.1:8000/health
```

Expected response: `{"status":"ok"}`.

## Deployment layout

- `/opt/interaction-tree`: Git checkout and Python virtual environment
- `interaction-tree`: unprivileged runtime user
- `deploy/interaction-tree.service`: systemd unit, listening only on loopback port 8000
- Caddy: public HTTP/HTTPS reverse proxy; install the approved host in `/etc/caddy/Caddyfile`
- OCI ingress: web ports 80/443; SSH 22 should be restricted to the administrator's IP
- Keep SSH private keys and account credentials outside this repository.

## Operations (on the VM)

```sh
sudo systemctl status interaction-tree caddy
sudo systemctl restart interaction-tree
sudo journalctl -u interaction-tree -n 100 --no-pager
sudo journalctl -u caddy -n 100 --no-pager
sudo systemctl enable interaction-tree caddy
```

## Apply a Git update (on the VM)

Run as the checkout owner after pushing changes to GitHub:

```sh
cd /opt/interaction-tree
git pull --ff-only origin main
.venv/bin/pip install -r requirements.txt
sudo systemctl restart interaction-tree
curl --fail http://127.0.0.1:8000/health
git rev-parse HEAD
```

Actual hostname settings belong in the ignored `.private/Caddyfile` or `deploy/Caddyfile`. Keep the tracked `deploy/Caddyfile.example` generic. The server uses `/etc/caddy/Caddyfile`.
