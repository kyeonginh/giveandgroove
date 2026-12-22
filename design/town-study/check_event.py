"""Exercise the operator and guest pages on isolated local Firebase emulators."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import base64
import io
import wave
import subprocess
import hashlib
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
    denied(path, token, event)
    data("wall/live/control","owner",dict(round="first",gate="first",closed=False,entryOpen=True))
    data(path, token, event)
    denied(path, token, event)
    denied(path + "_other", token, event)
    denied("wall/live/control", staff["idToken"], dict(round="first", gate="first", closed=True))
    assert len(data(events, staff["idToken"])) == 1
    snow = "wall/live/rounds/first/snow"
    packet = {"id": "snow_12345678901234567890", "trace": "930,250,500,0;"}
    denied(snow,token)
    denied(snow,staff["idToken"],packet)
    gift = dict(owner=staff["localId"], field="gifts", action="add", value=1, at={".sv":"timestamp"})
    denied("wall/live/rounds/first/power",staff["idToken"],{"on": True})
    denied(events+"/"+packet["id"],token,dict(gift,owner=uid))
    data(events+"/"+packet["id"],staff["idToken"],gift)
    denied(events+"/"+packet["id"],staff["idToken"],gift)
    data(snow,staff["idToken"],packet)
    denied(snow,token,packet)
    denied(snow,staff["idToken"],dict(packet,trace="bad"))
    denied(snow,staff["idToken"],dict(packet,trace="0"*6001))
    data(events+"/undo_"+packet["id"],staff["idToken"],dict(gift,action="undo",value=-1,target=packet["id"]))
    denied(snow,staff["idToken"],packet)
    print("Guest, staff, lever, snow and duplicate-entry rules passed")


def verifier(level, password):
    salt = ("giveandgroove/2026/" + level).encode()
    return base64.b64encode(hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 600000)).decode()


def check_sessions(password):
    device = create_user()
    uid, token = device["localId"], device["idToken"]
    grant = "sessions/" + uid
    attempt = "accessAttempts/" + uid
    at = {".sv": "timestamp"}
    code = verifier("device", password + "-device")
    for path in ("accessKeys", "accessKeys/admin", attempt, "sessions"):
        denied(path, token)
    denied("accessKeys/device", token, code)
    denied(grant, token, dict(level="admin", at=at))
    denied(attempt, token, dict(level="admin", at=at, proof=code))
    data(attempt, token, dict(level="device", at=at, proof=code))
    denied(attempt, token)
    denied(grant, token, dict(level="device", at=at))
    denied(grant, token, dict(level="admin", at=at))
    data(grant, "owner", dict(level="device", at=at))
    denied("wall/live/control", token, dict(round="first",gate="first",closed=False,entryOpen=True))
    denied("wall/live/command", token, dict(at=at,action="play",device="x",round="first",id="x"))
    events="wall/live/rounds/first/events"
    denied(events+"/sale", token, dict(owner=uid,field="sales",action="add",value=1,at=at))
    denied(events+"/reset", token, dict(owner=uid,field="gifts",action="set",value=100,at=at))
    data(grant, "owner", dict(level="admin", at=100))
    denied(events, token)
    print("Password isolation, private proof, authorization and expiry passed")


def unlock(page, password):
    expect(page.locator("#email")).to_have_count(0)
    page.locator("#password").fill(password)
    page.locator("#login button.primary").click()


def check_access(browser, base, password):
    page=browser.new_page()
    page.goto(base+"admin/#signup")
    unlock(page,password+"-device")
    expect(page.locator("#status")).to_contain_text("암호",timeout=10000)
    expect(page.locator("#content")).to_be_hidden()
    unlock(page,password)
    expect(page.locator("#toggle-entry")).to_be_enabled(timeout=10000)
    attempts=data("accessAttempts","owner") or {}
    assert len(attempts)==1  # Only the intentionally unconsumed rules-test attempt.
    sessions=data("sessions","owner")
    assert all(set(session)=={"level","at"} for session in sessions.values())
    page.reload()
    expect(page.locator("#toggle-entry")).to_be_enabled()
    page.locator("#logout").click()
    expect(page.locator("#login")).to_be_visible()
    assert len(data("sessions","owner")) == len(sessions)-1
    for route in ("screen/", "guide/", "preview/?device=ipad"):
        page.goto(base+route)
        expect(page.locator("#login")).to_be_visible()
        expect(page.locator("#password")).to_have_attribute("placeholder","admin password")
        unlock(page,password+"-device")
        expect(page.locator("#status")).to_contain_text("암호", timeout=10000)
        expect(page.locator("#content")).to_be_hidden()
    assert page.locator("#phone").get_attribute("src") is None
    page.goto(base+"donate/")
    expect(page.locator("#password")).to_have_attribute("placeholder","device password")
    unlock(page,password)
    expect(page.locator("#status")).to_contain_text("password", timeout=10000)
    expect(page.locator("#content")).to_be_hidden()
    unlock(page,password+"-device")
    expect(page.locator("#content")).to_be_visible(timeout=15000)
    for route in ("screen/", "admin/"):
        page.goto(base+route)
        expect(page.locator("#login")).to_be_visible()
        expect(page.locator("#content")).to_be_hidden()
    page.context.close()
    print("Only Donate accepts the device password. Screen, Admin, Guide and Preview gates passed")


def check_expired_links(browser, base):
    page = browser.new_page()
    connections = []
    page.on("websocket", lambda socket: connections.append(socket.url))
    page.on("request", lambda request: connections.append(request.url)
            if request.resource_type in ("xhr", "fetch") else None)
    for route in ("", "enter/", "preview/", "guide/", "payment/", "join/", "admin/", "screen/", "staff/", "staff/payment/", "staff/donation/",
                  "donate/", "donate/?staff&", "join/?mode=live&"):
        url = base + route + ("" if "?" in route else "?") + "mode=rehearsal"
        page.goto(url)
        expect(page).to_have_url(url)
        expect(page.get_by_role("heading", name="만료된 링크입니다")).to_be_visible()
        expect(page.locator("a, button, input, iframe")).to_have_count(0)
    page.reload()
    expect(page.get_by_role("heading", name="만료된 링크입니다")).to_be_visible()
    assert not connections, connections
    page.goto(base)
    expect(page.locator('a[href="enter/"]')).to_be_visible()
    for old, new in (("join/", "enter/"), ("staff/payment/", "payment/"), ("staff/donation/", "donate/")):
        page.goto(base + old)
        expect(page).to_have_url(base + new)
    page.goto(base + "donate/?staff")
    expect(page).to_have_url(base + "payment/")
    page.goto(base + "admin/?mode=live&lang=ko#signup")
    expect(page).to_have_url(base + "admin/?lang=ko#signup")
    page.context.close()
    print("Expired links blocked before Firebase, live links preserved")


def check_star_at_capacity(tablet, wall):
    # At maximum depth the permanent bulbs are already lit. Watch for the
    # actual star sprite on each canvas, not the brightness of the village.
    canvases = [tablet.locator("#lookout"), wall.locator("#town")]
    for canvas in canvases:
        watch_star(canvas)
    tablet.locator("#lever").press("Enter")
    for canvas in canvases:
        expect(canvas).to_have_attribute("data-star-drawn", "yes", timeout=8000)
    expect(wall.locator("#gifts-value")).to_have_text("150회")
    expect(wall.locator("#gift-focus")).to_be_hidden()


def watch_star(canvas):
    canvas.evaluate("""el => {
        const ctx=el.getContext('2d'), draw=ctx.drawImage;
        ctx.drawImage=function(image,...args) {
            const result=draw.call(this,image,...args);
            if(image.src?.includes('brass-topper') && this.globalAlpha>.5){
                el.dataset.starDrawn='yes';
                ctx.drawImage=draw;
            }
            return result;
        };
    }""")


def check_logo_order(root):
    images = root.locator(".event-logos img")
    expect(images).to_have_count(2)
    expect(images.first).to_have_attribute("alt", "Kiss & Ride")
    expect(images.last).to_have_attribute("alt", "Give & Groove")
    left, right = images.first.bounding_box(), images.last.bounding_box()
    star = root.locator(".event-logos > span").bounding_box()
    body = root.locator("body").bounding_box()
    assert abs(star["x"] + star["width"]/2 - body["x"] - body["width"]/2) < 1
    assert left["x"] + left["width"] < star["x"]
    assert star["x"] + star["width"] < right["x"]


def mock_soundtrack(page):
    # Silent PCM exercises the actual decoder without publishing a song.
    sample = io.BytesIO()
    with wave.open(sample, "wb") as audio:
        audio.setparams((1, 2, 8000, 0, "NONE", ""))
        audio.writeframes(bytes(47 * 8000 * 2))
    sealed = subprocess.check_output(["node", "-e", """
        const {randomBytes,createCipheriv}=require('node:crypto');
        const key=randomBytes(32), iv=randomBytes(12);
        const cipher=createCipheriv('aes-256-gcm',key,iv);
        const body=cipher.update(require('node:fs').readFileSync(0));
        process.stdout.write(Buffer.concat([key,iv,body,cipher.final(),cipher.getAuthTag()]));
    """], input=sample.getvalue())

    def serve_key(route):
        headers = route.request.headers
        assert headers.get("authorization", "").startswith("Bearer ") and headers.get("x-session-uid")
        route.fulfill(body=sealed[:32])
    page.route("**/ending-music", serve_key)
    page.route("**/ending-v1.bin", lambda route: route.fulfill(body=sealed[32:]))


def check_local_soundtrack(page):
    page.locator("#music").click()
    expect(page.locator("#music-panel input[type=file]")).to_have_count(0)
    expect(page.locator("#offset")).to_have_attribute("max","1")
    page.locator("#offset").fill("0")
    page.locator("#later").click()
    expect(page.locator("#offset")).to_have_value("0.1")
    page.locator("#earlier").click()
    page.locator("#listen").click()
    expect(page.locator("#listen")).to_have_text("미리 듣기 정지")
    expect(page.locator("#music-progress")).to_be_visible()
    page.wait_for_function("document.querySelector('#music-progress progress').value > 0.25")
    assert page.locator("#music-panel audio").evaluate(
        "(a) => !a.paused && !a.muted && a.volume > 0 && Math.abs(a.duration - 46) < 0.01")
    page.locator("#later").click()
    expect(page.locator("#music-panel audio")).to_have_count(0)
    expect(page.locator("#music-progress")).to_be_hidden()
    page.locator("#earlier").click()
    page.locator("#listen").click()
    expect(page.locator("#music-progress")).to_be_visible()
    page.locator("#done").click()
    expect(page.locator("#music-panel audio")).to_have_count(0)
    expect(page.locator("#music")).to_have_attribute("data-ready","true")


def check_preview(browser, base, password):
    before = data("wall/live", "owner")
    page = browser.new_page(viewport={"width": 1280, "height": 800})
    mock_soundtrack(page)
    errors, external = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("websocket", lambda socket: external.append(socket.url))
    page.on("request", lambda request: external.append(request.url)
            if request.url.startswith("http") and not request.url.startswith(base) else None)
    page.goto(base)
    expect(page.locator("nav a")).to_have_text(["enter", "screen", "admin", "donate", "guide", "preview"])
    page.evaluate("localStorage.setItem('give-groove.pick.live','untouched')")
    page.get_by_role("link", name="preview").click()
    expect(page).to_have_url(base + "preview/")
    expect(page.locator("header .page-label")).to_have_text("Preview")
    unlock(page,password)
    phone = page.frame_locator("#phone")
    wall = page.frame_locator("#display")
    expect(wall.locator("#guests-value")).to_have_text("0명", timeout=20000)
    expect(phone.locator("header .page-label")).to_have_count(0)
    assert phone.locator("body").evaluate("() => innerWidth") == 390
    expect(page.locator("#play")).to_be_disabled()
    expect(phone.locator("#enter, .swipe-cue, #lift[role=button]")).to_have_count(0)
    expect(phone.locator(".reel-actions button")).to_have_count(2)
    expect(phone.locator("#spin-label")).to_have_text("Spin")
    cue = phone.locator(".entry-cue:visible")
    expect(cue).to_have_text("Find your place.")
    expect(phone.get_by_role("img", name="Kiss & Ride")).to_be_visible()
    check_logo_order(phone)
    expect(phone.locator("#send")).to_be_disabled()
    phone.locator("#spin").click()
    expect(phone.locator("#send")).to_be_enabled(timeout=15000)
    expect(phone.locator(".glass")).to_have_css("opacity", "1")
    expect(phone.locator("#venue")).to_have_css("opacity", "1")
    expect(phone.locator("#spin-label")).to_have_text("Spin Again")
    expect(cue).to_have_text("Send it flying!")
    expect(phone.locator("#send-label")).to_have_text("Send")
    pick=phone.locator("#result").text_content()
    phone.locator("#spin").click()
    expect(phone.locator("#send")).to_be_disabled()
    expect(phone.locator("#send")).to_be_enabled(timeout=15000)
    expect(phone.locator("#result")).not_to_have_text(pick)
    expect(wall.locator("#guests-value")).to_have_text("0명")
    phone.locator("#send").press("Enter")
    expect(phone.locator("#content.launch")).to_have_attribute("data-phase", "done")
    expect(cue).to_have_text("Send it flying!")
    expect(wall.locator("#guests-value")).to_have_text("1명")
    page.locator("#next").click()
    expect(phone.locator("#content")).to_have_attribute("data-phase", "start")
    expect(cue).to_have_text("Find your place.")
    page.locator("#donate-tab").click()
    lever = page.locator("#lever")
    station = page.locator(".station")
    expect(station).to_have_attribute("data-phase", "standby")
    expect(station.get_by_role("img", name="Kiss & Ride")).to_be_visible()
    glass = station.locator(".window").bounding_box()
    marks = station.locator(".station-logos img")
    expect(marks).to_have_count(2)
    expect(marks.first).to_have_attribute("alt", "Kiss & Ride")
    expect(marks.last).to_have_attribute("alt", "Give & Groove")
    left, right = marks.first.bounding_box(), marks.last.bounding_box()
    inset = left["x"] - glass["x"]
    assert 0 < inset < .05 * glass["width"]
    assert abs(inset - (glass["x"] + glass["width"] - right["x"] - right["width"])) < 1
    assert abs(left["y"] + left["height"]/2 - right["y"] - right["height"]/2) < 1
    assert max(left["width"], right["width"]) < glass["width"] * .18
    assert right["y"] < glass["y"] + glass["height"] * .05
    expect(lever).to_be_enabled()
    expect(page.locator("#power, #power-flag, #needle, .console-foot")).to_have_count(0)
    # Sample the garland above the ground glow, outside the animation overlay.
    def earned_lights(gifts):
        page.locator("#gifts").evaluate("""(c, n) => {
            c.value=n;
            c.dispatchEvent(new Event('change'));
        }""", gifts)
        return page.locator("#scene").evaluate("""c => {
            const data=c.getContext('2d').getImageData(658,240,180,285).data;
            let gold=0;
            for(let i=0;i<data.length;i+=4)
                if(data[i]>168 && data[i+1]>112 && data[i]>data[i+2]*1.13)gold++;
            return gold;
        }""")
    dark, partial, full, reset = [earned_lights(n) for n in (0, 76, 150, 0)]
    assert dark == reset and dark < 400 < partial < full, (dark, partial, full, reset)
    expect(station).to_have_attribute("data-phase", "standby")
    expect(station.locator("#seconds")).to_have_count(0)
    expect(station.locator(".arrows")).to_be_visible()
    window = page.locator("#lookout").bounding_box()
    overlay = wall.locator("#local-snow")
    def tap(x, y):
        page.mouse.click(window["x"] + window["width"] * x, window["y"] + window["height"] * y)
    def snowy(x, y):
        # Invert the station perspective, then use the projection's 1.22x camera.
        h = y*1000-110
        depth = h/(.73*.94+.00047*h)
        u = 800+(x-.5)*1500*(1-.00047*depth)/.94*1.22
        v = 450+(depth-450)*1.22
        # Look for bright flakes in the air, not a touch marker on the floor.
        return overlay.evaluate("""(c, [u, v]) => {
            const ctx=c.getContext('2d');
            const air=ctx.getImageData(u-80,v-230,160,210).data;
            const ground=ctx.getImageData(u-40,v,80,35).data;
            let bright=0,clear=0;
            for(let i=3;i<air.length;i+=4)if(air[i]>145)bright++;
            for(let i=3;i<ground.length;i+=4)if(!ground[i])clear++;
            return bright>600 && clear>ground.length/8;
        }""", [u, v])
    tap(.19, .4)
    assert not snowy(.19, .4)
    expect(lever).to_be_enabled()
    for distance, count in ((.4, 0), (1, 1)):
        lever.hover()
        page.mouse.down()
        box = lever.bounding_box()
        page.mouse.move(box["x"] + box["width"]/2, box["y"] + box["height"]*.5 + page.locator(".lever-panel").bounding_box()["height"]*.83*distance, steps=8)
        page.mouse.up()
        expect(page.locator("#gifts-total")).to_have_text(f"{count}회")
        expect(wall.locator("#gifts-value")).to_have_text(f"{count}회")
        page.wait_for_timeout(650)
    expect(lever).to_be_disabled()
    expect(station).to_have_attribute("data-phase", "snow")
    expect(station.locator(".swipe-hint")).to_be_visible()
    expect(station.locator(".swipe-hint")).to_have_text("Swipe to make it snow")
    expect(station.locator(".arrows")).to_be_hidden()
    # The lever lights the tree but generates no snow until a touch.
    def no_snow():
        assert overlay.evaluate('''c=>!c.getContext('2d').getImageData(0,0,c.width,c.height)
            .data.some((v,i)=>i%4===3 && v)''')
        assert page.locator("#lookout").evaluate('''c=>{
            const ctx=c.getContext('2d');
            return [0,1050].every(x=>!ctx.getImageData(x,0,450,1000)
                .data.some((v,i)=>i%4===3 && v));
        }''')
    no_snow()
    assert page.locator("#lookout").evaluate("""c => {
        const data=c.getContext('2d').getImageData(665,255,180,280).data;
        let gold=0;
        for(let i=0;i<data.length;i+=4)
            if(data[i]>data[i+2]+20 && data[i+3]>70)gold++;
        return gold>100;
    }""")
    tap(.19, .4)
    # Wait for the first painted flurry on software-rendered runners.
    for _ in range(10):
        page.wait_for_timeout(50)
        if snowy(.19,.4):
            break
    else:
        raise AssertionError("No flurry above the first touch within 500 ms")
    expect(station).to_have_attribute("data-phase", "snow")
    expect(station.locator(".swipe-hint")).to_be_hidden()
    tap(.76, .69)
    tap(.76, .69)
    page.wait_for_timeout(300)
    assert snowy(.76, .69)
    # One sparse pointer move must also fill in the intervening path.
    page.mouse.down()
    page.mouse.move(window["x"] + window["width"] * .22, window["y"] + window["height"] * .69)
    page.mouse.up()
    page.wait_for_timeout(650)
    assert snowy(.22, .69)
    # Check the air above the middle of the swipe on both views. A ground
    # highlight alone, or restarting snowfall only at the ends, cannot pass.
    for canvas, x, y in ((page.locator("#lookout"), 750, 690), (overlay, 800, 640)):
        assert canvas.evaluate("""(c, [x, y]) => {
            const data=c.getContext('2d').getImageData(x-100,y-270,200,250).data;
            let pixels=0;
            for(let i=3;i<data.length;i+=4)
                if(data[i]>90 && data[i-1]>=data[i-3])pixels++;
            return pixels>500;
        }""", [x, y])
    # Releasing stops the source, leaving enough time for all flakes to land.
    page.wait_for_timeout(3550)
    assert overlay.evaluate("c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4===3&&v)")
    page.wait_for_timeout(2000)
    no_snow()
    # A flurry behind the fir must disappear behind its needles, then
    # cross the same pixels in front when the landing point moves nearer.
    def flakes_on_fir():
        return [canvas.evaluate("""(c, [x, y]) => {
            const data=c.getContext('2d').getImageData(x-26,y-48,52,67).data;
            let white=0;
            for(let i=0;i<data.length;i+=4)
                if(data[i+3]>140 && data[i]>170 && data[i+1]>170)white++;
            return white;
        }""", [x,y]) for canvas,x,y in ((overlay,805,411),(page.locator("#lookout"),756,414))]
    # Warm snow and the stationary strand now share colours. Measure only
    # additional bright pixels above the no-snow baseline in each camera.
    bulbs=flakes_on_fir()
    tap(.505,.46)
    page.wait_for_timeout(850)
    behind=flakes_on_fir()
    page.mouse.move(window["x"] + window["width"]*.505, window["y"] + window["height"]*.60)
    page.mouse.down()
    page.wait_for_timeout(3500)
    page.mouse.up()
    front=flakes_on_fir()
    assert all(a-lit < (b-lit)*.4 and b-lit>150 for a,b,lit in zip(behind,front,bulbs)), (bulbs,behind,front)
    expect(page.locator("#gifts-total")).to_have_text("1회")
    expect(wall.locator("#gifts-value")).to_have_text("1회")
    page.locator("#gifts-minus").click()
    expect(station).to_have_attribute("data-phase", "standby")
    expect(lever).to_be_enabled()
    earned_lights(150)
    check_star_at_capacity(page, wall)
    expect(page.locator("#gifts-total")).to_have_text("151회")
    earned_lights(0)
    page.locator("#entry-tab").click()
    for field, value in (("sales", "1건"), ("gifts", "1회")):
        page.locator("#" + field + "-plus").click()
        expect(wall.locator("#" + field + "-value")).to_have_text(value)
    # Cancel via the same command path before async preparation finishes.
    page.locator("#prepare").evaluate("(b) => {b.click();b.click()}")
    expect(page.locator("#notice")).to_contain_text("취소")
    expect(page.locator("#play")).to_be_disabled()
    expect(page.locator("#reset")).to_be_enabled()
    check_local_soundtrack(page)
    page.locator("#prepare").click()
    expect(page.locator("#play")).to_be_enabled(timeout=20000)
    expect(page.locator("#time")).to_have_text("100%")
    page.locator("#play").click()
    expect(page.locator("#reset")).to_be_disabled()
    expect(page.locator("#music")).to_be_disabled()
    expect(wall.locator("#stage")).to_contain_class("in-ending")
    expect(wall.locator("#prepared-video")).to_be_hidden()
    page.locator("#play").click()
    expect(page.locator("#play")).to_have_text("다시 재생")
    page.locator("#stop").click()
    expect(page.locator("#music")).to_be_enabled()
    expect(page.locator("#reset")).to_be_enabled()
    page.locator("#reset").click()
    expect(wall.locator("#guests-value")).to_have_text("0명")
    expect(wall.locator("#gifts-value")).to_have_text("0회")
    page.reload()
    expect(page.locator("#guests-total")).to_have_text("0명")
    assert page.evaluate("localStorage.getItem('give-groove.pick.live')") == "untouched"
    expect(page.locator("#offset")).to_have_attribute("max","1")
    expect(page.locator("#offset")).to_have_value("0")
    external = [url for url in external if not url.startswith(("http://127.0.0.1:9099/", "http://127.0.0.1:9000/", "ws://127.0.0.1:9000/"))]
    assert not external and not errors, (external, errors)
    assert before == data("wall/live", "owner")
    page.context.close()
    print("Six routes and isolated preview phone, projection, counters, ending and reset passed")


def check_entry_fallback(browser, base):
    # Simulate a venue Wi-Fi network that allows HTTP but stalls persistent connections.
    page = browser.new_page(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
    page.route_web_socket("**/*", lambda socket: None)
    page.route("**/.lp**", lambda route: route.abort())
    page.route("**/app.js?*", lambda route: route.abort(), times=1)
    page.goto(base + "enter/")
    expect(page.locator("#retry")).to_be_visible()
    page.locator("#retry").click()
    expect(page.locator("#spin")).to_be_enabled(timeout=12000)
    expect(page.locator("#retry")).to_be_hidden()
    page.locator("#spin").click()
    expect(page.locator("#send")).to_be_enabled()
    page.locator("#send").press("Enter")
    expect(page.locator("#content")).to_have_attribute("data-phase", "done")
    result = page.locator("#result").inner_text()
    page.reload()
    expect(page.locator("#content")).to_have_attribute("data-phase", "done")
    expect(page.locator("#result")).to_have_text(result)
    expect(page.locator("#connection")).to_be_empty(timeout=12000)
    expect(page.locator("#spin")).to_be_disabled()
    page.context.close()
    print("Guest script retry, HTTP fallback, submission and receipt restoration passed")


def check_screen_mode(screen):
    screen.bring_to_front()
    button = screen.get_by_role("button", name="전체화면", exact=True)
    expect(button).to_be_visible()
    assert not screen.evaluate("!!document.fullscreenElement")
    wall = screen.frame_locator("#wall")
    quality = screen.locator("#quality")
    preparation = screen.locator("#preparation")
    expect(quality).to_be_enabled()
    expect(quality).to_have_value("auto")
    expect(preparation).to_have_value("live")
    quality.select_option("4k")
    expect(wall.locator("#town")).to_have_attribute("width", "3840")
    preparation.select_option("movie")
    quality.select_option("1080p")
    expect(wall.locator("#town")).to_have_attribute("width", "1920")
    screen.reload()
    expect(quality).to_be_enabled(timeout=15000)
    expect(quality).to_have_value("1080p")
    expect(preparation).to_have_value("movie")
    expect(wall.locator("#town")).to_have_attribute("width", "1920")
    preparation.select_option("live")
    quality.select_option("auto")
    screen.evaluate("window.initialWall = document.querySelector('#wall').contentDocument")
    for shortcut in (False, True):
        if shortcut:
            wall.locator("#town").click(force=True)
            assert screen.evaluate("document.activeElement.id === 'wall'")
            screen.keyboard.press("F5")
        else:
            button.click()
        screen.wait_for_function("document.fullscreenElement?.id === 'projection'")
        screen.keyboard.press("F5")
        screen.keyboard.press("Escape")
        screen.wait_for_function("!document.fullscreenElement")
        assert screen.evaluate("window.initialWall === document.querySelector('#wall').contentDocument")
        expect(button).to_be_visible()

    # An embedded browser may deny fullscreen even with a user gesture.
    projection = screen.locator("#projection")
    projection.evaluate("el => { el.requestFullscreen = () => Promise.reject(new Error('denied')) }")
    for keyboard in (True, False):
        button.click()
        screen.wait_for_function("document.querySelector('#projection').classList.contains('expanded')")
        assert projection.evaluate("el => el.offsetWidth === innerWidth && el.offsetHeight === innerHeight")
        if keyboard:
            screen.keyboard.press("Escape")
        else:
            screen.locator("#leave").click()
        assert not projection.evaluate("el => el.classList.contains('expanded')")
        assert screen.evaluate("window.initialWall === document.querySelector('#wall').contentDocument")
    projection.evaluate("el => delete el.requestFullscreen")


def check_pages(browser, base, password):
    errors = []

    def open_page(route, role=None):
        page = browser.new_context(viewport={"width": 1280 if role else 390, "height": 850}).new_page()
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("dialog", lambda dialog: dialog.accept())
        page.goto(base + route + "/")
        expect(page).to_have_url(base + route + "/")
        if route == "enter":
            expect(page.locator("header .page-label")).to_have_count(0)
        else:
            expect(page.locator("header .page-label")).to_have_text(route.capitalize())
        if role:
            unlock(page,password+"-device" if role=="device" else password)
        return page

    admin = open_page("admin", "admin")
    admin.locator("#reset-event").click()
    screen = open_page("screen", "admin")
    wall = screen.frame_locator("#wall")
    clerk = open_page("staff", "admin")
    donation = open_page("donate", "device")
    payment = open_page("payment", "admin")
    expect(admin.locator("#health")).to_contain_text("송출 중", timeout=30000)
    expect(admin.locator("#preview")).to_be_visible()
    check_screen_mode(screen)
    admin.bring_to_front()
    admin.locator("#qr").click()
    assert admin.locator("#join-link").get_attribute("href") == base + "enter/"
    admin.locator("#qr-modal button").click()
    def expect_empty_globe(page, phase):
        expect(page.locator("#spin")).to_be_enabled()
        expect(page.locator("#content")).to_have_attribute("data-phase", phase)
        expect(page.locator("#result")).to_be_empty()
        assert page.locator("#venue").evaluate(
            "c => !c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x)")

    phone = open_page("enter")
    expect(phone.locator("#entry-wait")).to_be_visible()
    expect(phone.locator("#content")).to_be_hidden()
    expect(payment.locator("#add")).to_be_enabled()
    admin.locator("#toggle-entry").click()
    expect_empty_globe(phone, "start")
    admin.locator("#toggle-entry").click()
    expect(phone.locator("#entry-wait")).to_be_visible()
    guest=create_user()
    live=data("wall/live/control","owner")
    denied("wall/live/rounds/"+live["round"]+"/events/"+guest["localId"]+"_"+live["gate"],
           guest["idToken"],dict(owner=guest["localId"],field="guests",action="join",pick=0,value=1,at={".sv":"timestamp"}))
    admin.locator("#toggle-entry").click()
    print("Entry waits for Admin start, opens live and can pause independently")
    expect_empty_globe(phone, "start")
    expect(admin.locator("#guests")).to_have_text("0명")
    phone.reload()
    expect_empty_globe(phone, "start")
    other_tab = phone.context.new_page()
    other_tab.goto(phone.url)
    phone.bring_to_front()
    wall.locator("#town").evaluate("""async el => {
        const {venues} = await import("./admissions.js");
        // The flight sprite is painted once on an independent canvas before landing.
        const proto = CanvasRenderingContext2D.prototype;
        const draw = proto.drawImage;
        proto.drawImage = function(image, ...args) {
          if (this.canvas.closest('#flights') && args.length === 8 && [96,256].includes(args[2])) {
            const hd = args[2] === 256;
            const cell = (args[0]+args[1]*(hd ? 10 : 20))/args[2];
            el.dataset.arrival = hd ? cell : venues.findIndex(v => v.src === cell);
            proto.drawImage = draw;
          }
          return draw.call(this, image, ...args);
        };
    }""")
    phone.locator("#result").evaluate("""el => {
        window.labels = new Set();
        new MutationObserver(() => window.labels.add(el.textContent)).observe(el, {childList:true});
    }""")
    phone.locator("#venue").evaluate("""canvas => {
        const ctx = canvas.getContext('2d');
        const draw = ctx.drawImage.bind(ctx);
        window.rollingFrames = [];
        ctx.drawImage = (image, ...args) => {
          if (canvas.closest('#content').dataset.phase === 'rolling') {
            window.rollingFrames.push([image.naturalWidth, ctx.imageSmoothingEnabled]);
          }
          draw(image, ...args);
        };
    }""")
    phone.locator("#spin").click()
    expect(phone.locator("#send")).to_be_disabled()
    expect(phone.locator("#send")).to_be_enabled(timeout=10000)
    assert phone.evaluate("window.labels.size") > 1
    frames = phone.evaluate("window.rollingFrames")
    assert any(width == 640 for width, _ in frames)
    assert all(width and smooth for width, smooth in frames)
    assert phone.locator("#result [lang=ko]").text_content()
    assert phone.locator("#result [lang=en]").text_content().isascii()
    previous = phone.locator("#result").text_content()
    phone.locator("#spin").click()
    expect(phone.locator("#content")).to_have_attribute("data-phase", "rolling")
    expect(phone.locator("#send")).to_be_enabled(timeout=10000)
    expect(phone.locator("#result")).not_to_have_text(previous)
    result = phone.locator("#result").text_content()
    expect(admin.locator("#guests")).to_have_text("0명")
    expect(wall.locator("#guests-value")).to_have_text("0명")
    for page in (phone, other_tab):
        page.reload()
        expect(page.locator("#result")).to_have_text(result)
        expect(page.locator("#send")).to_be_enabled()
    def swipe(distance):
        glass = phone.locator("#lift").bounding_box()
        x, y = glass["x"] + glass["width"] / 2, glass["y"] + glass["height"] * .7
        phone.mouse.move(x, y)
        phone.mouse.down()
        phone.mouse.move(x, y - distance, steps=6)
        phone.mouse.up()

    phone.bring_to_front()
    swipe(20)
    swipe(-65)
    expect(phone.locator("#content")).to_have_attribute("data-phase", "ready")
    expect(admin.locator("#guests")).to_have_text("0명")
    swipe(90)
    expect(admin.locator("#guests")).to_have_text("0명")
    phone.locator("#send").click()
    other_tab.evaluate("document.getElementById('send').click()")
    expect(phone.locator("#content")).to_have_attribute("data-phase", "done")
    pick = phone.evaluate("JSON.parse(localStorage['give-groove.pick.live']).pick")
    expect(phone.locator("#instruction")).to_contain_text("Added to the village")
    expect(other_tab.locator("#result")).to_have_text(result)
    expect(wall.locator("#town")).to_have_attribute("data-arrival", str(pick), timeout=10000)
    # Even a single intermediate start/ready frame on reload is visible on a phone.
    phone.add_init_script("""window.firstPhases = [];
        new MutationObserver(() => {
            const panel = document.getElementById('content');
            if (panel && !panel.hidden) window.firstPhases.push(panel.dataset.phase);
        }).observe(document, {subtree:true, childList:true, attributes:true,
                             attributeFilter:['hidden','data-phase']});""")
    phone.reload()
    expect(phone.locator("#content")).to_have_attribute("data-phase", "done")
    expect(phone.locator("#result")).to_have_text(result)
    assert not phone.locator("#content").evaluate("el => el.classList.contains('launch')")
    assert set(phone.evaluate("window.firstPhases")) == {"done"}
    expect(phone.locator("#venue")).to_have_css("opacity", "0")
    for selector in ("#send", "#spin"):
        expect(phone.locator(selector)).to_be_hidden()
    expect(admin.locator("#guests")).to_have_text("1명")
    expect(wall.locator("#guests-value")).to_have_text("1명")
    donation.bring_to_front()
    lever = donation.locator("#lever")
    expect(clerk.locator("#power")).to_have_count(0)
    expect(lever).to_be_enabled(timeout=20000)
    lever.click()
    expect(donation.locator("#total")).to_have_text("0 donations")
    lever.press("Enter")
    expect(lever).to_be_disabled()
    expect(donation.locator("#total")).to_have_text("1 donation")
    snow = wall.locator("#local-snow")
    expect(snow).to_be_visible()
    pad = donation.locator("#lookout").bounding_box()
    def aim(x):
        donation.mouse.click(pad["x"] + pad["width"]*x, pad["y"] + pad["height"]*.7)
    def in_snow(x):
        return snow.evaluate("""(c,x)=>{
            const ctx=c.getContext('2d');
            const pixels=ctx.getImageData(c.width*x,0,c.width*.35,c.height).data;
            let n=0;
            for(let i=3;i<pixels.length;i+=4)if(pixels[i]>145)n++;
            return n;
        }""",x)
    aim(.21)
    screen.bring_to_front()
    screen.wait_for_timeout(1300)
    assert in_snow(0)>2*in_snow(.65)
    aim(.80)
    screen.wait_for_timeout(2200)
    assert in_snow(.65)>in_snow(0)
    screen.wait_for_timeout(4000)
    assert in_snow(.65)==in_snow(0)==0
    expect(admin.locator("#gifts")).to_have_text("1회")
    payment.locator("#add").click()
    expect(admin.locator("#sales")).to_have_text("1건")
    # Reload mid-gesture with a newer payment. Resume the existing timer.
    screen.reload()
    expect(snow).to_be_visible(timeout=8000)
    watch_star(wall.locator("#town"))
    expect(wall.locator("#town")).to_have_attribute("data-star-drawn", "yes", timeout=3000)
    expect(wall.locator("#gifts-value")).to_have_text("1회")
    expect(donation.locator(".station")).to_have_attribute("data-phase", "settling", timeout=11000)
    expect(lever).to_be_disabled()
    expect(snow).to_be_hidden(timeout=5000)
    expect(lever).to_be_enabled()
    expect(clerk.locator("#total")).to_have_text("1회")
    clerk.locator("#undo").click()
    expect(snow).to_be_hidden()
    expect(admin.locator("#gifts")).to_have_text("0회")
    for field, limit, unit in (("sales", 300, "건"), ("gifts", 150, "회")):
        slider = admin.locator("#" + field + " + input")
        slider.press("End")
        expect(admin.locator("#" + field)).to_have_text(str(limit) + unit)
        expect(wall.locator("#" + field + "-value")).to_have_text(str(limit) + unit)
        admin.locator("#" + field + " ~ .buttons button").nth(1).click()
        expect(admin.locator("#" + field)).to_have_text(str(limit + 1) + unit)
        expect(slider).to_have_value(str(limit))
        expect(wall.locator("#total-" + field)).to_contain_text(str(limit + 1))
        expect(wall.locator("#" + field + "-value")).to_have_text(str(limit) + unit)
    expect(wall.locator("#gift-focus")).to_be_visible()
    expect(wall.locator("#gift-focus")).to_be_hidden(timeout=9000)
    expect(donation.locator("#total")).to_have_text("151 donations")
    check_star_at_capacity(donation, wall)
    expect(admin.locator("#gifts")).to_have_text("152회")
    expect(donation.locator("#total")).to_have_text("152 donations")
    for count in (402, 0):
        admin.locator("#stats article").first.get_by_text("수정").click()
        admin.locator("#amount").fill(str(count))
        admin.locator("#edit .primary").click()
        expect(admin.locator("#guests")).to_have_text(str(count) + "명")
        expect(wall.locator("#guests-value")).to_have_text(str(min(count, 400)) + "명")
    expect(phone.locator("#spin")).to_be_enabled()
    admin.locator("#close-event").click()
    expect(payment.locator("#add")).to_be_disabled()
    expect(phone.locator("#spin")).to_be_disabled()
    admin.locator("#reset-event").click()
    expect(admin.locator("#sales")).to_have_text("0건")
    phone.emulate_media(reduced_motion="reduce")
    expect(phone.locator("#entry-wait")).to_contain_text("Entry opens soon")
    admin.locator("#toggle-entry").click()
    expect_empty_globe(phone, "start")
    phone.locator("#spin").click()
    phone.locator("#send").press("Enter")
    expect(admin.locator("#guests")).to_have_text("1명")
    prepare = admin.locator("[data-command=prepare]")
    expect(prepare).to_be_disabled()
    admin.locator("#close-event").click()
    expect(lever).to_be_disabled()
    prepare.click()
    expect(admin.locator("#film-progress")).to_be_visible(timeout=15000)
    play = admin.locator("[data-command=play]")
    pause = admin.locator("[data-command=pause]")
    stop = admin.locator("[data-command=stop]")
    expect(play).to_be_enabled(timeout=20000)
    expect(wall.locator("iframe")).to_have_count(0)
    expect(admin.locator("#film-progress")).to_have_attribute("value", "100")
    play.click()
    expect(pause).to_be_enabled(timeout=12000)
    expect(admin.locator("#close-event")).to_be_disabled()
    expect(wall.locator("#stage")).to_contain_class("in-ending")
    expect(wall.locator("#prepared-video")).to_be_hidden()
    pause.click()
    expect(admin.locator("#film-status")).to_contain_text("일시정지", timeout=12000)
    stopped_at = wall.locator("#ending-time").text_content()
    screen.wait_for_timeout(1200)
    expect(wall.locator("#ending-time")).to_have_text(stopped_at)
    play.click()
    expect(admin.locator("#film-status")).to_contain_text("재생 중", timeout=12000)
    stop.click()
    expect(wall.locator("#stage")).not_to_contain_class("in-ending", timeout=12000)
    expect(admin.locator("#close-event")).to_be_enabled(timeout=12000)
    admin.locator("#close-event").click()
    expect(play).to_be_disabled()
    expect(lever).to_be_enabled()
    assert not errors, errors
    print("Entry, projection, operator controls, reset and ending commands passed")


if __name__ == "__main__":
    password = secrets.token_hex(16)
    accounts = {}
    for role in ("admin", "display", "manager", "staff"):
        account = create_user(role + "@example.test", password)
        accounts[role] = account
        data("roles/" + account["localId"], "owner", role)
    data("accessKeys", "owner", {"device":verifier("device",password+"-device"), "admin":verifier("admin",password)})
    check_rules(accounts["staff"])
    check_sessions(password)
    admin, manager = accounts["admin"], accounts["manager"]
    denied("roles/" + admin["localId"], admin["idToken"], "staff")
    denied("roles/" + manager["localId"], manager["idToken"], "admin")
    denied("roles/" + accounts["staff"]["localId"], manager["idToken"], "manager")
    denied("operators", manager["idToken"])
    denied("roles", accounts["staff"]["idToken"])
    denied("wall/live/control", manager["idToken"], dict(round="new", gate="x", closed=False))
    denied("wall/live/command", manager["idToken"], dict(action="play", at={".sv":"timestamp"}, device="x", round="first", id="test"))
    unapproved = create_user("pending@example.test", password)
    uid, token = unapproved["localId"], unapproved["idToken"]
    denied("roles/" + uid, token, "admin")
    denied("roles/" + uid, admin["idToken"], "admin")
    denied("operators/" + uid, token, dict(email="pending@example.test", at={".sv":"timestamp"}))
    denied("wall/live/rounds/first/events", token)
    denied("wall/live/rounds/first/events/sale", token, dict(owner=uid, field="sales", action="add", value=1, at={".sv":"timestamp"}))
    handler = partial(SimpleHTTPRequestHandler, directory="docs")
    with ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as driver:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = driver.chromium.launch(
            executable_path=shutil.which("google-chrome") or shutil.which("chromium"),
            args=["--enable-unsafe-swiftshader"])
        check_expired_links(browser, f"http://127.0.0.1:{server.server_port}/")
        check_access(browser, f"http://127.0.0.1:{server.server_port}/", password)
        check_preview(browser, f"http://127.0.0.1:{server.server_port}/", password)
        check_entry_fallback(browser, f"http://127.0.0.1:{server.server_port}/")
        check_pages(browser, f"http://127.0.0.1:{server.server_port}/", password)
        browser.close()
        server.shutdown()
