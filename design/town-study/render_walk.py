"""Bake the 8-second walk with the original 3D street, independently of the event.

Run npm run build:lane after changing the street renderer, then run this file
with Python, Playwright, Chromium and ffmpeg. No Firebase access is needed.
"""
import base64
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import subprocess
from tempfile import TemporaryDirectory
from threading import Thread

from playwright.sync_api import sync_playwright


DOCS = Path(__file__).resolve().parents[2] / "docs"
LANE = DOCS / "village/town/lane"
FPS = 24
WIDTH = 1920

# Only the local render process exposes the scene. The production page never
# downloads the WebGL renderer, resident rigs or building models.
CAMERA = """
window.makeWalk = async (width, fps) => {
  const {createLane} = await import('./lane/street.js');
  const view = await createLane(town, route, planters, bed, snowCoverMask(),
    plan.segments, images['roadside-snow'], width);
  await view.loadResidents();
  const people = residentWalks(town, route, plan);
  people.setSales(300, 0);
  const walk = gatherTown(town, route, people.poses(300, 800, false));
  window.frameAt = frame => {
    // Start one turn before the square. Slow down as we reach the crowd.
    const t = frame / fps, ms = 7700 + 742*t - 110*Math.max(0, t-6)**2;
    const thread = (ms-160)/13490;
    const shot = {thread, strand:0, seconds:3+3.45*thread, shade:0, burst:0, reduced:false};
    view.draw(shot, {guests:400,sales:300,gifts:125}, walk(ms-800, false));
    return view.canvas.toDataURL('image/jpeg', .974).split(',')[1];
  };
};
"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def render(folder):
    def add_camera(request):
        response = request.fetch()
        request.fulfill(response=response, body=response.text() + "\n" + CAMERA)

    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=DOCS)) as server, sync_playwright() as driver:
        Thread(target=server.serve_forever, daemon=True).start()
        browser = driver.chromium.launch(
            executable_path=shutil.which("chromium"),
            args=["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
        )
        page = browser.new_page()
        page.route("**/town/live.js*", add_camera)
        page.goto(f"http://127.0.0.1:{server.server_port}/village/town/")
        page.locator("#loading").wait_for(state="hidden")
        page.evaluate("([width, fps]) => makeWalk(width, fps)", [WIDTH, FPS])
        for frame in range(8 * FPS):
            data = page.evaluate("i => frameAt(i)", frame)
            (folder / f"{WIDTH}-{frame:03d}.jpg").write_bytes(base64.b64decode(data))
            if frame % FPS == 0:
                print(f"Rendered {frame // FPS} / 8 seconds", flush=True)
        browser.close()


def encode(folder):
    for size, quality, name in [(WIDTH, 16, "walk.mp4"), (960, 19, "walk-small.mp4")]:
        scale = [] if size == WIDTH else ["-vf", f"scale={size}:-2:flags=lanczos"]
        subprocess.run([
            "ffmpeg", "-loglevel", "error", "-y", "-framerate", str(FPS),
            "-i", str(folder / f"{WIDTH}-%03d.jpg"), "-frames:v", str(8 * FPS), *scale,
            "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", str(quality),
            "-preset", "fast", "-g", str(FPS), "-movflags", "+faststart",
            "-an", str(LANE / name),
        ], check=True)


if __name__ == "__main__":
    with TemporaryDirectory() as directory:
        render(Path(directory))
        encode(Path(directory))
