"""Exercise the real Screen transport locally, without a Firebase connection.

Run from the repository root with Python and Playwright. For UHD add --uhd.
"""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from shutil import which
from threading import Thread
from time import monotonic

from playwright.sync_api import expect, sync_playwright


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def check(uhd):
    width = 3840 if uhd else 1920
    size = {"width": width, "height": width * 9 // 16}
    files = partial(StaticFiles, directory="docs")
    with ThreadingHTTPServer(("127.0.0.1", 0), files) as server, sync_playwright() as driver:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = driver.chromium.launch(executable_path=which("google-chrome") or which("chromium"))
        page = browser.new_page(viewport=size)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(f"http://127.0.0.1:{server.server_port}/village/town/?wall=1")
        page.evaluate("""async quality=>{
          window.wall=await window.villageWall;
          const {drawPool}=await import('./draw-pool.js');
          const picks=Array.from({length:300},(_,i)=>drawPool[(i*37+19)%drawPool.length]);
          wall.sync({guests:300,sales:245,gifts:102},picks,true,null,'sample',[],true);
          wall.configure({quality,preparation:'movie'});
          wall.command('prepare');
        }""", "4k" if uhd else "1080p")
        # Cancel an in-progress encode, then restart without reloading the wall.
        page.wait_for_function("wall.report().progress>=11", timeout=90000)
        assert not page.evaluate("wall.configure({quality:'auto',preparation:'live'})")
        page.evaluate("wall.command('prepare')")
        assert not page.evaluate("wall.report().preparing || wall.report().ready")
        start = monotonic()
        page.evaluate("wall.command('prepare')")
        page.wait_for_function("!wall.report().preparing", timeout=600000)
        print("Preparation", round(monotonic()-start, 1), page.evaluate("wall.report()"), flush=True)
        video = page.locator("#screen-film")
        expect(video).to_have_count(1)
        expect(video).to_be_hidden()
        assert video.evaluate("v=>[v.videoWidth,v.videoHeight,v.duration]") == [width, size["height"], 46]
        page.context.set_offline(True)
        page.evaluate("""()=>{
          const video=document.querySelector('#screen-film');
          window.frames=Array(46).fill(0);
          function observe(t,frame){
            frames[Math.floor(frame.mediaTime)]++;
            if(!video.ended)video.requestVideoFrameCallback(observe);
          }
          video.requestVideoFrameCallback(observe);
          window.thumbTimer=setInterval(()=>wall.preview(),4000);
          wall.command('play');
        }""")
        expect(video).to_be_visible()
        page.wait_for_function("!wall.report().playing", timeout=65000)
        page.evaluate("clearInterval(thumbTimer)")
        expect(page.locator("#totals strong")).to_have_text(["300","245","102"])
        expect(page.locator("#credits")).to_be_visible()
        total, dropped = video.evaluate("""v=>{
          const q=v.getVideoPlaybackQuality();
          return [q.totalVideoFrames,q.droppedVideoFrames];
        }""")
        print(f"{width}px playback: {total} frames, {dropped} dropped", flush=True)
        # Compositor callbacks can coalesce when the main thread is busy.
        # Keep them separate from the browser's own dropped frame counter.
        print("Video frame callbacks per media second", page.evaluate("frames"), flush=True)
        assert total == 46 * 30
        assert f"프레임 누락 {dropped}장" in page.evaluate("wall.report().status")
        page.evaluate("wall.command('play')")
        page.wait_for_function("document.querySelector('#screen-film').currentTime>.4")
        page.evaluate("wall.command('pause')")
        paused = video.evaluate("v=>v.currentTime")
        page.wait_for_timeout(300)
        assert video.evaluate("v=>v.paused && v.currentTime") == paused
        page.evaluate("wall.command('play')")
        page.wait_for_function("s=>document.querySelector('#screen-film').currentTime>s+.2", arg=paused)
        page.evaluate("wall.command('stop')")
        expect(video).to_be_hidden()
        assert page.evaluate("wall.configure({quality:'auto',preparation:'live'})")
        assert not page.evaluate("wall.report().ready")
        expect(video).to_have_count(0)
        assert not errors, errors
        browser.close()
        server.shutdown()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--uhd", action="store_true")
    check(parser.parse_args().uhd)
