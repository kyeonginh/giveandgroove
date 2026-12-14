# Interaction Tree

## Give & Groove 행사 운영

GitHub Pages는 `docs/`를 게시합니다. 운영 페이지는 Firebase Authentication과 Realtime Database를 사용합니다.

1. Firebase Authentication에서 익명과 이메일/비밀번호 로그인을 켭니다. 운영자 이메일 계정을 만들고 Realtime Database **데이터** 탭에서 `roles/<계정 UID>`에 문자열 `admin`을 저장합니다. 기부·결제 담당 전용 계정은 `staff`, 송출 전용 계정은 `display`로 지정합니다. 관리자 계정으로 모두 열 수도 있습니다.
2. Realtime Database **규칙** 탭에 [규칙 파일](database.rules.json)을 반영합니다. 기존에 별도 설정한 경로가 있으면 병합 후 게시합니다. CLI에서는 `firebase deploy --only database --project interaction-tree`를 사용합니다. GitHub Pages 배포와 DB 규칙 게시는 별도입니다.
3. [리허설 관리](https://kyeonginh.com/interaction_tree/admin/?mode=rehearsal)에서 로그인하고 송출 화면을 열어 로그인합니다. 송출 PC는 전체 화면으로 전환합니다. 관리자 창에서 약 3초마다 갱신되는 미리보기를 확인하고 리허설 QR과 담당자 버튼을 테스트합니다. 실전과 리허설은 각각 송출 한 대를 기준으로 합니다.
4. [실전 관리](https://kyeonginh.com/interaction_tree/admin/)에서 **실전 입장 QR**을 저장해 안내문에 넣습니다. QR은 고정 주소 `join/`으로 연결됩니다. 리허설 링크에는 `?mode=rehearsal`이 붙습니다. 실전과 리허설 기록은 분리됩니다.
5. 행사 종료 시 **행사 마감**으로 집계를 확정한 뒤 **영상 미리 준비**를 누릅니다. 준비 완료 후 재생합니다. 영상은 송출 브라우저에 저장되며 수치가 바뀌면 다시 준비해야 합니다.

| 경로 | 기능 |
| --- | --- |
| `join/` | 이름 없이 익명 로그인 후 입장합니다. 같은 브라우저의 재방문에는 이전 결과가 보입니다. 다른 기기, 시크릿 모드, 저장 공간 삭제까지 구분하지는 않습니다. |
| `staff/donation/`, `staff/payment/` | 담당자가 실제 기부·결제 확인 후 1건씩 기록합니다. 직전 입력을 취소할 수 있습니다. 결제 승인이나 자동 연동은 수행하지 않습니다. |
| `screen/` | 마을만 표시합니다. 화면에는 최대 400채, 결제 300건까지 조명, 기부 150회까지 적설을 반영합니다. 실제 합계는 계속 집계합니다. |
| `admin/` | 입장·결제·기부 증감과 수정, 최근 기록, 송출 상태와 엔딩 제어를 제공합니다. 입장 수치를 0으로 수정하면 재입장이 열립니다. 전체 초기화는 새 회차를 시작하고 이전 회차를 보관합니다. |
| `village/town/` | 행사 데이터와 독립된 시뮬레이터입니다. |

기록은 `wall/{live 또는 rehearsal}/rounds/{회차}/events`에 누적합니다. 행사 전에 예상 동시 접속 수와 현장 공용 Wi-Fi의 IP당 익명 가입 한도를 확인합니다. 운영자 비밀번호와 서비스 계정 키는 저장소에 넣지 않습니다.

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
