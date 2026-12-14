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
            !document.getElementById('enter').disabled ||
            document.getElementById('instruction').textContent.includes('Entry is closed')""",
            timeout=25000)
    except PlaywrightTimeoutError:
        print("Timed out waiting for entry status")
    print("Anonymous login completed:", page.locator("#content").is_visible())
    has_art = "c => c.getContext('2d').getImageData(0,0,c.width,c.height).data.some(x=>x)"
    assert not page.locator("#venue").evaluate(has_art)
    assert not page.locator("#result").text_content()
    print("Globe is empty before Spin.")
    print("Entry available:", page.locator("#enter").is_enabled())
    closed = "Entry is closed" in page.locator("#instruction").inner_text()
    print("Event closed:", closed)
    if page.locator("#status").text_content() or not (closed or page.locator("#enter").is_enabled()):
        raise RuntimeError("Guest page did not open cleanly")
    if not closed:
        page.get_by_role("button", name="Power", exact=True).click()
        page.wait_for_selector('#content[data-phase="start"] #spin:enabled')
        assert not page.locator("#venue").evaluate(has_art)
        assert not page.locator("#result").text_content()
        page.get_by_role("button", name="Spin", exact=True).click()
        page.wait_for_selector('#content[data-phase="ready"] #lift[role=button]', timeout=12000)
        assert page.get_by_role("button", name="Spin Again").is_visible()
        assert page.locator("#venue").evaluate(has_art)
        assert page.locator("#result").text_content()
        page.wait_for_function("""() => performance.getEntriesByType('resource')
            .some(entry => entry.name.includes('/join/tiles/') && entry.responseEnd)""")
        print("Spin and placement controls ready. No event written.")
    browser.close()
