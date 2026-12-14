"""Exercise the operator and guest pages on isolated local Firebase emulators."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import secrets
import shutil
from threading import Thread
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from playwright.sync_api import expect, sync_playwright


def create_user(email=None, password=None):
    body = {"returnSecureToken": True}
    if email:
        body.update(email=email, password=password)
    url = "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-key"
    with urlopen(Request(url, json.dumps(body).encode(), {"Content-Type": "application/json"})) as res:
        return json.load(res)


def data(key, token, value=None):
    url = "http://127.0.0.1:9000/" + key + ".json?ns=demo-interaction-tree-default-rtdb"
    headers = {"Content-Type": "application/json"}
    if token == "owner":
        headers["Authorization"] = "Bearer owner"
    else:
        url += "&auth=" + token
    request = Request(url, headers=headers)
    if value is not None:
        request.method = "PUT"
        request.data = json.dumps(value).encode()
    with urlopen(request) as res:
        return json.load(res)


def denied(*args):
    try:
        data(*args)
    except HTTPError as error:
        assert error.code in (401, 403), error.code
        return
    raise AssertionError("Unexpected permission at " + args[0])


def check_rules(staff):
    events = "wall/live/rounds/first/events"
    user = create_user()
    uid, token = user["localId"], user["idToken"]
    path = events + "/" + uid + "_first"
    event = dict(owner=uid, field="guests", action="join", pick=12, value=1, at={".sv": "timestamp"})
    denied("roles/" + uid, token, "admin")
    denied(events, token)
    denied(path, token, dict(event, pick=96))
    denied(path, token, dict(event, field="gifts", action="add"))
    denied(path, token, dict(event, field="sales", action="add"))
    data(path, token, event)
    denied(path, token, event)
    denied(path + "_other", token, event)
    denied("wall/live/control", staff["idToken"], dict(round="first", gate="first", closed=True))
    assert len(data(events, staff["idToken"])) == 1
    print("Guest, staff and duplicate-entry rules passed")


def check_pages(browser, base, password):
    errors = []

    def open_page(route, role=None):
        page = browser.new_context(viewport={"width": 1280 if role else 390, "height": 850}).new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("dialog", lambda dialog: dialog.accept())
        page.goto(base + route + "/?mode=rehearsal")
        if role:
            page.locator("#email").fill(role + "@example.test")
            page.locator("#password").fill(password)
            page.locator("#login button").click()
        return page

    admin = open_page("admin", "admin")
    admin.locator("#reset-event").click()
    screen = open_page("screen", "display")
    donation = open_page("staff/donation", "staff")
    payment = open_page("staff/payment", "staff")
    expect(admin.locator("#health")).to_contain_text("송출 중", timeout=30000)
    expect(admin.locator("#preview")).to_be_visible()
    admin.locator("#qr").click()
    assert admin.locator("#join-link").get_attribute("href") == base + "join/?mode=rehearsal"
    admin.locator("#qr-modal button").click()
    phone = open_page("join")
    other_tab = phone.context.new_page()
    other_tab.goto(phone.url)
    for page in (phone, other_tab):
        expect(page.locator("#enter")).to_be_enabled()
    for page in (phone, other_tab):
        page.evaluate("document.getElementById('enter').click()")
    expect(phone.locator("#result")).not_to_have_text("")
    result = phone.locator("#result").inner_text()
    expect(other_tab.locator("#result")).to_have_text(result)
    phone.reload()
    expect(phone.locator("#result")).to_have_text(result)
    expect(phone.locator("#enter")).to_be_hidden()
    expect(admin.locator("#guests")).to_have_text("1명")
    wall = screen.frame_locator("#wall")
    expect(wall.locator("#guests-value")).to_have_text("1명")
    donation.locator("#add").click()
    payment.locator("#add").click()
    expect(admin.locator("#sales")).to_have_text("1건")
    expect(wall.locator("#gifts-value")).to_have_text("1회")
    donation.locator("#undo").click()
    expect(admin.locator("#gifts")).to_have_text("0회")
    for count in (402, 0):
        admin.locator("#stats article").first.get_by_text("수정").click()
        admin.locator("#amount").fill(str(count))
        admin.locator("#edit .primary").click()
        expect(admin.locator("#guests")).to_have_text(str(count) + "명")
        expect(wall.locator("#guests-value")).to_have_text(str(min(count, 400)) + "명")
    expect(phone.locator("#enter")).to_be_enabled()
    admin.locator("#close-event").click()
    expect(payment.locator("#add")).to_be_disabled()
    expect(phone.locator("#enter")).to_be_disabled()
    admin.locator("#reset-event").click()
    expect(phone.locator("#enter")).to_be_enabled()
    expect(admin.locator("#sales")).to_have_text("0건")
    phone.locator("#enter").click()
    expect(admin.locator("#guests")).to_have_text("1명")
    prepare = admin.locator("[data-command=prepare]")
    prepare.click()
    expect(prepare).to_have_text("준비 취소", timeout=15000)
    prepare.click()
    expect(admin.locator("#film-status")).to_contain_text("취소", timeout=15000)
    assert not errors, errors
    print("Entry, projection, operator controls, reset and ending commands passed")


if __name__ == "__main__":
    password = secrets.token_hex(16)
    for role in ("admin", "display", "staff"):
        account = create_user(role + "@example.test", password)
        data("roles/" + account["localId"], "owner", role)
    check_rules(account)
    handler = partial(SimpleHTTPRequestHandler, directory="docs")
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as driver:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = driver.chromium.launch(
            executable_path=shutil.which("google-chrome") or shutil.which("chromium"),
            args=["--enable-unsafe-swiftshader"])
        check_pages(browser, f"http://127.0.0.1:{server.server_port}/", password)
        browser.close()
        server.shutdown()
