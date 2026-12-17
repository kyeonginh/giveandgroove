# Give & Groove

## 행사 운영

`main`의 `docs/`가 배포 폴더입니다. [메인 화면](https://giveandgroove.pages.dev/)에서 Enter, Screen, Admin, Donate, Payment, Preview 중 하나를 선택합니다.

- **Firebase** 프로젝트 이름은 `giveandgroove`, 웹 앱 닉네임은 `giveandgroove-web`입니다. 프로젝트 ID는 `interaction-tree`로 유지합니다. 로그인 계정과 집계는 기존 Authentication 및 Realtime Database를 사용합니다.
- **Cloudflare Pages**에 연결할 때는 프로젝트 이름 `giveandgroove`, 브랜치 `main`, 프레임워크 `None`, 빌드 명령 `exit 0`, 출력 폴더 `docs`를 사용합니다. 배포 후 실제로 발급된 주소를 확인하세요.
- **주소 변경** 후에는 최종 주소에서 관리자 화면을 열어 입장 QR을 다시 저장하고 운영진 링크도 교체합니다. 도메인이 달라지면 같은 기기에서도 익명 로그인 정보가 공유되지 않아 중복 입장이 가능합니다. 한 행사에서는 하나의 도메인만 안내하세요.
- **배포 점검** 워크플로는 기본적으로 `https://giveandgroove.pages.dev`를 사용합니다. 다른 배포본은 GitHub Actions 저장소 변수 `EVENT_SITE_URL`로 지정할 수 있습니다.

1. Firebase Authentication에서 익명과 이메일/비밀번호 로그인을 켭니다. **Realtime Database → 규칙**에 [규칙 파일](database.rules.json)을 게시합니다. 기존에 별도 설정한 경로가 있으면 병합합니다. CLI에서는 `firebase deploy --only database --project interaction-tree`를 사용합니다. 사이트와 DB 규칙은 따로 배포합니다.
2. **최초 총관리자**는 기존 이메일 로그인 계정으로 `roles/<UID>` 값이 `admin`이면 그대로 사용합니다. 처음 설정할 때는 [회원가입](https://giveandgroove.pages.dev/admin/#signup) 후 인증 메일의 링크를 열고 돌아와 승인 신청을 누릅니다. ‘최초 총관리자 설정’에서 내 UID를 복사해 Firebase 데이터의 `roles` 아래 키로 넣고 문자열 값 `admin`을 저장합니다. 익명 UID에 운영 권한을 부여하지 마세요.
3. [행사 관리](https://giveandgroove.pages.dev/admin/)에서 로그인하고 송출 화면을 열어 로그인합니다. 송출 PC에서는 송출 탭을 별도 창으로 열어 전체 화면에 두고 절전 모드를 해제합니다. 관리자 창에서 약 2초마다 오는 상태 신호와 약 4초마다 갱신되는 미리보기를 확인합니다. 송출은 한 대를 기준으로 합니다.
4. **입장 QR**을 저장해 안내문에 넣습니다. QR은 고정 주소 `enter/`으로 연결됩니다. 예전 리허설 주소는 만료되어 행사에 연결되지 않습니다. 리허설용 QR을 인쇄했다면 관리 화면에서 새로 저장해 교체하세요. 화면 체험은 [프리뷰](https://giveandgroove.pages.dev/preview/)에서, 로그인과 권한 테스트는 로컬 에뮬레이터에서 진행합니다. 기존 `join/`, `staff/donation/`, `staff/payment/`는 각각 새 행사 주소로 이동합니다.
5. 행사 종료 시 **집계 마감 → 엔딩 준비 → 100% 완료 후 재생** 순서로 진행합니다. 마감하면 QR 입장과 모든 수치 입력이 잠깁니다. 송출 브라우저의 별도 화면에서 영상을 만들며, 재생을 누를 때까지 관객에게는 마을이 계속 보입니다. 현장 장비의 성능에 따라 준비 시간이 달라지므로 독립된 마을 시뮬레이터에서 미리 측정합니다. 마감을 해제하려면 준비 중에는 취소를, 재생 중에는 정지를 먼저 누릅니다. 집계 수정 후에는 다시 마감하고 영상을 준비합니다.

| 경로 | 기능 |
| --- | --- |
| `enter/` | 첫 방문에는 Enter로 스노볼의 랜턴을 켭니다. 황동 다이얼을 돌리거나 눌러 건물을 뽑고 Spin Again으로 다시 뽑습니다. 스노볼 안의 건물을 위로 밀어 올리면 입장이 기록됩니다. 키보드에서는 건물에 초점을 맞추고 Enter 또는 스페이스를 누릅니다. 같은 브라우저의 재방문에는 이전 결과가 보입니다. 휴대폰 스노볼에서 날아오른 건물이 송출 화면의 빈자리에 떨어지며 금빛 고리와 별빛이 한 번 크게 퍼집니다. 다른 기기, 시크릿 모드, 저장 공간 삭제까지 구분하지는 않습니다. |
| [`staff/`](https://giveandgroove.pages.dev/staff/) | 점원 휴대폰에서 기부를 확인한 뒤 전원을 켭니다. 사용 전에는 직접 끌 수 있고 60초 동안 사용하지 않으면 자동으로 꺼집니다. 아이패드와 같은 계정이면 내 직전 입력을 취소할 수 있습니다. |
| `donate/` | 전원이 들어오면 아이패드 레버를 끝까지 내립니다. 한 번만 집계되고 15초간 트리가 켜집니다. 마을을 누르거나 쓸 때만 두 화면에 같은 위치로 눈이 내립니다. 손을 떼면 떠 있는 눈송이만 마저 내려옵니다. 15초가 되면 레버가 잠기고 약 3초간 전구와 별빛이 차례로 잦아듭니다. 바로 다음 전원을 켤 수 있습니다. |
| `payment/` | 결제 수동 기록과 직전 입력 취소에 사용합니다. 자동 수신한 결제를 다시 입력하지 마세요. |
| `screen/` | 마을만 표시합니다. 화면에는 최대 400채, 결제 300건까지 조명, 기부 150회까지 적설을 반영합니다. 실제 합계는 계속 집계합니다. 기부 151회부터는 순간적인 눈보라만 재생합니다. |
| `admin/` | 입장·결제·기부 슬라이더와 증감, 직접 수정, 최근 기록, 송출 상태와 엔딩 제어를 제공합니다. 입장 수치를 0으로 수정하면 재입장이 열립니다. 전체 초기화는 새 회차를 시작하고 이전 회차를 보관합니다. |
| `preview/` | 로그인 없이 휴대폰 입장과 아이패드 기부, 마을 송출을 함께 체험합니다. 세 수치는 0부터 시작하며 새로고침하면 초기화됩니다. 엔딩 준비가 100% 완료되면 엔딩 재생을 누릅니다. 프리뷰 영상은 이 탭에서만 재생되며 집계를 바꾸면 다시 준비해야 합니다. |
| `village/town/` | 행사 데이터와 독립된 시뮬레이터입니다. |

기록은 `wall/live/rounds/{회차}/events`에 누적합니다. 행사 전에 예상 동시 접속 수와 현장 공용 Wi-Fi의 IP당 익명 가입 한도를 확인합니다. 운영자 비밀번호와 서비스 계정 키는 저장소에 넣지 않습니다.

### 아이패드 눈 연동

운영 전에 Firebase Realtime Database에 [전원과 눈 위치를 포함한 규칙](database.rules.json)을 게시합니다. 기존에 별도 설정한 경로가 있으면 보존하고 `wall/$room/rounds/$round`의 `power`, `events/$id`, `snow` 규칙을 함께 반영합니다. 게시 후 Staff, Donate, Screen을 새로고침합니다. [Preview의 Donate 탭](https://giveandgroove.pages.dev/preview/?device=ipad)에서는 아이패드 아래 직원 전원으로 체험할 수 있습니다. 운영 레버는 실제 기부로 집계됩니다.

같은 회차의 아이패드는 전원 하나를 공유합니다. 매번 전원을 켤 때 새 식별자를 발급하고 같은 식별자의 기부 기록이 있으면 재사용할 수 없습니다. 입력을 취소해도 전원은 꺼진 상태로 남습니다. 손가락 경로는 회차별 `snow` 한 곳에 덮어쓰며 집계에는 영향을 주지 않습니다. 마감 전 해당 기부를 입력한 계정만 15초 동안 전송할 수 있습니다.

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

### 운영진 관리

- 총관리자가 **계정 관리 → 가입 링크 복사**로 공유합니다. 신청자가 자신의 이메일과 비밀번호를 등록한 뒤 이메일 인증을 마치고 **인증 완료 후 승인 신청**을 누르면 대기 목록에 표시됩니다. 로그인 화면에서 비밀번호 재설정 메일도 요청할 수 있습니다.
- 총관리자가 신청자의 이메일을 확인하고 역할을 선택해 승인합니다. 승인 대기 중에는 운영 데이터를 사용할 수 없습니다.
- 총관리자(`admin`)는 계정 관리와 행사 전체 운영을 담당합니다. 운영진(`manager`)은 입장·결제·기부 수치 조정과 송출 상태 확인, 스태프(`staff`)는 기부·결제 입력 및 본인 직전 기록 취소, 송출 담당(`display`)은 마을 송출을 할 수 있습니다.
- 다른 계정의 역할을 바꾸거나 **삭제**로 운영진 권한과 명단을 제거할 수 있습니다. 삭제해도 과거 행사 기록과 Firebase Authentication 로그인 계정은 남습니다. 다시 신청하면 승인 대기부터 시작합니다. 인증 계정의 영구 삭제가 필요하면 Firebase Authentication에서 처리합니다.
- 기존 수동 등록 계정은 명단에서 UID로 표시될 수 있습니다. 로그인 비밀번호는 Firebase Authentication에서 처리하고, 신청자 명단에는 인증한 이메일과 신청 시각만 기록합니다.

### 로컬 검증

`npm ci` 후 `npm run build`로 웹 번들을 갱신합니다. localhost와 127.0.0.1은 Auth 9099와 Database 9000 에뮬레이터만 사용합니다. Java 21, Chrome, Python Playwright와 Firebase CLI를 설치한 후 빈 에뮬레이터에서 실행합니다.

```sh
firebase emulators:exec --only auth,database --project demo-interaction-tree "python design/town-study/check_event.py"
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
