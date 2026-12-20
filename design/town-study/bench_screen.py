"""Run from repo root with python design/town-study/bench_screen.py. Local files only."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from shutil import which
from threading import Thread
from time import monotonic

from playwright.sync_api import sync_playwright, expect


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def stats(name, times):
    gaps = sorted(b - a for a, b in zip(times, times[1:]))
    fps = 1000 * len(gaps) / (times[-1] - times[0])
    print(f"{name}: {fps:.1f} fps, p95 {gaps[int(.95*len(gaps))]:.1f} ms, "
          f"max {gaps[-1]:.1f} ms, {sum(g>100 for g in gaps)} gaps >100 ms")


def check(browser, width, url):
    page = browser.new_page(viewport={"width": width, "height": width*9//16})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))

    # Count canvas paints for the finale, and browser frame opportunities for
    # regular projection (idle frames are intentionally not always repainted).
    def instrument(route):
        source = route.fetch()
        marker = "paint(t);dirty=false;lastWalkFrame=t;"
        assert marker in source.text()
        route.fulfill(response=source, body=source.text().replace(
            marker, "if(playing && filmTime(t)<titleAt) window.paints.push(performance.now());" + marker) + """
        window.snapshot=(t,rebuild)=>{
          if(rebuild)backdrop.reset();
          paint(t);
          return ctx.getImageData(0,0,canvas.width,canvas.height).data;
        };""")

    page.route("**/town/live.js*", instrument)
    page.goto(url+"village/town/?wall=1")
    page.evaluate("""async () => {
      window.wall = await window.villageWall;
      const {drawPool}=await import('./draw-pool.js');
      const picks=Array.from({length:400},(_,i)=>drawPool[(i*37+19)%drawPool.length]);
      const joins=Array(400).fill(true);
      window.update=(n,first=false,full=true)=>wall.sync(
        {guests:n,sales:full?301:0,gifts:full?152:0},picks.slice(0,n),first,
        first?null:{field:'guests',action:'join',value:1},'demo',joins,false);
      update(0,true,false);
      window.paints=[];
      await document.fonts.ready;
    }""")
    assert page.locator('#town').evaluate('c=>c.width') == width
    page.wait_for_timeout(1500)
    print(width, "pixel width")
    for base in (0, 300):
        for rate in (1, 2, 3):
            count = 5 * rate
            page.evaluate("base=>update(base,true,base>0)", base)
            page.wait_for_timeout(1600)
            frames = page.evaluate("""([base, count]) => new Promise(resolve=>{
              let added=0;
              const times=[], start=performance.now();
              function tick(){
                const now=performance.now();
                times.push(now);
                while(added<count && now-start >= added*5000/count){
                  added++;
                  update(base+added,false,base>0);
                }
                if(now-start < 7000 || added < count) requestAnimationFrame(tick);
                else resolve(times);
              }
              requestAnimationFrame(tick);
            })""", [base, count])
            expect(page.locator("#totals strong").first).to_have_text(str(base+count))
            expect(page.locator("#flights > div")).to_have_count(0, timeout=25000)
            stats(f"{base} to {base+count} arrivals in 5s plus 2s settling (rAF)", frames)
    if width == 1920:
        # Freeze the walkers. The 15 incremental landings must match a fresh
        # draw of the same plots, allowing for antialiasing on clipped edges.
        changed = page.evaluate("""() => {
          const t=performance.now();
          const partial=snapshot(t,false);
          const full=snapshot(t,true);
          let changed=0;
          for(let i=0;i<full.length;i++) if(Math.abs(full[i]-partial[i])>12) changed++;
          return changed;
        }""")
        print("incremental vs rebuild, channels differing by >12", changed)
        assert changed < 100, changed
    page.evaluate("update(400,true)")
    page.evaluate("wall.command('prepare')")
    start = monotonic()
    page.wait_for_function("wall.report().ready", timeout=30000)
    print("prepare seconds", round(monotonic()-start, 2))
    page.evaluate("wall.command('play')")
    expect(page.locator("#ending-time")).to_have_text('0:25', timeout=35000)
    expect(page.locator("#credits")).to_be_visible()
    expect(page.locator("#totals strong")).to_have_text(['400','301','152'])
    stats("finale paints before static credits", page.evaluate('window.paints'))
    assert not errors, errors
    page.close()


if __name__ == '__main__':
    with ThreadingHTTPServer(('127.0.0.1', 0), partial(Quiet, directory='docs')) as http:
        Thread(target=http.serve_forever, daemon=True).start()
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path=which('chromium'))
            info = browser.new_browser_cdp_session().send('SystemInfo.getInfo')['gpu']
            print(browser.version, info['devices'][0]['deviceString'], info['featureStatus'].get('gpu_compositing'))
            for width in (1920, 3840):
                check(browser, width, f'http://127.0.0.1:{http.server_port}/')
            browser.close()
        http.shutdown()
