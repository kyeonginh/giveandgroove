"""Open the published QR landing page once. Spin locally without adding a building or writing an event."""
import os
import re
import shutil

from playwright.sync_api import sync_playwright, TimeoutError as PlaywrightTimeoutError


def diagnostic(message):
    # Never log request URLs, participant IDs or authentication tokens.
    for pattern in (r"auth/[a-z-]+", r"permission_denied", r"permission denied", r"image cannot be decoded"):
        match = re.search(pattern, message.text, re.IGNORECASE)
        if match:
            print("Firebase/asset error:", match.group(0))


site = os.environ.get("EVENT_SITE_URL", "https://giveandgroove.pages.dev").rstrip("/")
with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.on("console", diagnostic)
    page.goto(site + "/enter/", wait_until="domcontentloaded")
    try:
        page.wait_for_function("""() => document.getElementById('status').textContent ||
            !document.getElementById('spin').disabled ||
            document.getElementById('entry-wait')?.hidden === false""",
            timeout=25000)
    except PlaywrightTimeoutError:
        print("Timed out waiting for entry status")
    waiting = page.locator("#entry-wait").is_visible()
    print("Anonymous login completed:", waiting or page.locator("#content").is_visible())
    if waiting:
        assert page.locator("#content").is_hidden()
        assert page.locator("#spin").is_disabled() and page.locator("#send").is_disabled()
        assert not page.locator("#status").text_content()
        print("Entry locked. No event written.")
        browser.close()
        raise SystemExit(0)
    has_art = "c => c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x)"
    assert not page.locator("#venue").evaluate(has_art)
    assert not page.locator("#result").text_content()
    print("Globe is empty before Spin.")
    print("Entry available:", page.locator("#spin").is_enabled())
    closed = "Entry is closed" in page.locator("#instruction").inner_text()
    print("Event closed:", closed)
    if page.locator("#status").text_content() or not (closed or page.locator("#spin").is_enabled()):
        raise RuntimeError("Guest page did not open cleanly")
    if not closed:
        assert page.locator("#send").is_disabled()
        page.locator("#spin").click()
        page.wait_for_selector('#content[data-phase="ready"] #send:enabled', timeout=12000)
        assert page.locator("#spin-label").inner_text() == "Spin Again"
        assert page.locator("#venue").evaluate(has_art)
        assert page.locator("#result [lang=ko]").text_content()
        assert page.locator("#result [lang=en]").text_content().isascii()
        assert page.locator("#send-label").inner_text() == "Send"
        page.wait_for_function("""() => performance.getEntriesByType('resource')
            .some(entry => entry.name.includes('/join/tiles/') && entry.responseEnd)""")
        print("Spin and placement controls ready. No event written.")
    browser.close()
