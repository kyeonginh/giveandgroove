"""Exercise the published simulator in a touch-enabled phone viewport."""
import argparse
import shutil

from playwright.sync_api import expect, sync_playwright


def snapshot(canvas, area):
    return canvas.evaluate("""(canvas, [x, y, width, height]) => {
      const image = document.createElement('canvas');
      image.width = width;
      image.height = height;
      image.getContext('2d').drawImage(canvas, x, y, width, height, 0, 0, width, height);
      return image.toDataURL();
    }""", area)


def mean_luminance(canvas):
    return canvas.evaluate("""canvas => {
      const {width, height} = canvas;
      const pixels = canvas.getContext('2d').getImageData(0, 0, width, height).data;
      const linear = Array.from({length: 256}, (_, i) => {
        const v = i / 255;
        return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
      });
      let total = 0, samples = 0;
      for (let y = 0; y < height; y += 4) for (let x = 0; x < width; x += 4) {
        const i = 4 * (y * width + x);
        total += .2126*linear[pixels[i]] + .7152*linear[pixels[i+1]] + .0722*linear[pixels[i+2]];
        samples++;
      }
      return total / samples;
    }""")


def check(url):
    with sync_playwright() as runner:
        browser = runner.chromium.launch(
            executable_path=shutil.which('google-chrome') or shutil.which('chromium'))
        page = browser.new_page(viewport={'width': 390, 'height': 844}, has_touch=True,
                                is_mobile=True, device_scale_factor=2, reduced_motion='reduce')
        errors = []
        page.on('pageerror', lambda exc: errors.append(str(exc)))
        response = page.goto(url)
        assert response and response.ok
        expect(page.locator('#loading')).to_be_hidden(timeout=30000)
        canvas = page.locator('#town')
        # The far edge of the plaza paving must stay behind the tree even
        # when there are no buildings to draw.
        tree_base = [795, 425, 25, 16]
        empty_tree = snapshot(canvas, tree_base)
        page.locator('#guests').fill('400')
        sales = page.locator('#sales')
        add = page.get_by_role('button', name='구매 +1건')
        expect(sales).to_have_attribute('max', '300')
        block = [740, 335, 340, 200]
        # This walking patch faces a first-purchase storefront in the fixed camera.
        paving = [894, 508, 5, 5]
        page.wait_for_function("document.querySelector('#guests-value').textContent === '400명'")
        page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
        assert snapshot(canvas, tree_base) == empty_tree, "Occupancy changed tree occlusion"
        unlit_paving = snapshot(canvas, paving)
        before = snapshot(canvas, block)
        add.tap()
        expect(page.locator('#sales-value')).to_have_text('1건')
        expect(sales).to_have_value('1')
        page.wait_for_timeout(100)
        assert snapshot(canvas, block) != before, 'First purchase should light the plaza block'
        assert snapshot(canvas, paving) != unlit_paving, 'Storefront light must reach the walking surface'
        sales.fill('299')
        add.tap()
        expect(sales).to_have_value('300')
        expect(add).to_be_disabled()
        sales.fill('49')
        expect(sales).to_have_value('49')
        expect(add).to_be_enabled()
        add.tap()
        expect(sales).to_have_value('50')
        sales.fill('0')
        expect(page.locator('#sales-value')).to_have_text('0건')
        # Tap the physical right end of the range using phone coordinates.
        bounds = sales.bounding_box()
        page.touchscreen.tap(bounds['x'] + bounds['width'] - 1, bounds['y'] + bounds['height']/2)
        expect(sales).to_have_value('300')
        page.wait_for_timeout(100)
        settled = snapshot(canvas, block)
        page.evaluate("""() => {
          const key='winter-village.timeline.v1';
          const rows=JSON.parse(sessionStorage.getItem(key));rows.push(['sales',400,Date.now()]);
          sessionStorage.setItem(key,JSON.stringify(rows));
        }""")
        page.reload()
        expect(page.locator('#loading')).to_be_hidden(timeout=30000)
        expect(sales).to_have_value('300')
        play = page.get_by_role('button', name='엔딩 재생')
        pause = page.get_by_role('button', name='엔딩 일시정지')
        stop = page.get_by_role('button', name='엔딩 정지 및 처음으로')
        seek=page.get_by_role('slider',name='엔딩 재생 위치')
        seek.press('Home')
        expect(page.locator('#ending-time')).to_have_text('0:00')
        page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
        assert snapshot(canvas, block) == settled, 'Start on the current village'
        opening = snapshot(canvas, [0,0,1600,900])
        seek.fill('0.8')
        page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
        assert snapshot(canvas, [0,0,1600,900]) != opening, 'Dimming should start during the first second'
        play.tap()
        expect(pause).to_be_enabled()
        page.wait_for_function("Number(document.querySelector('#ending-seek').value)>=1")
        pause.tap()
        timer = page.locator('#ending-time')
        page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
        paused_time = timer.text_content()
        frozen = snapshot(canvas, block)
        page.wait_for_timeout(1150)
        assert timer.text_content() == paused_time and snapshot(canvas, block) == frozen
        seek.fill('19.4')
        expect(timer).to_have_text('0:19')
        seek.press('ArrowLeft')
        expect(timer).to_have_text('0:18')
        seek.press('Home')
        expect(timer).to_have_text('0:00')
        expect(play).to_be_enabled()
        play.tap()
        seek.fill('23')
        expect(page.locator('#credits')).to_be_visible()
        expect(page.locator('#total-sales')).to_have_text('300')
        stop.tap()
        expect(timer).to_have_text('0:00')
        expect(page.locator('#credits')).to_be_hidden()
        expect(sales).to_have_value('300')
        assert snapshot(canvas, block) == settled
        play.tap()
        expect(timer).to_have_text('0:00')
        stop.tap()
        # This crop contains only the northwest woodland. A flash on the
        # central tree must not be enough to pass the settled snow check.
        woods = [0, 30, 420, 168]
        gifts = page.locator('#gifts')
        bare = snapshot(canvas, woods)
        opening_light = mean_luminance(canvas)
        # Flat water away from the shoreline should retain the same wave pattern
        # at every donation count, with only a uniform change in exposure.
        def sea_samples():
            return canvas.evaluate("""c=>{
              const {data}=c.getContext('2d').getImageData(350,866,740,18);
              return Array.from({length:740},(_,i)=>data[(i+740*(i%18))*4+1]);
            }""")
        dry_sea=sea_samples()
        page.get_by_role('button', name='기부 +1회').tap()
        expect(page.locator('#gifts-value')).to_have_text('1회')
        previous = bare
        for count in (1,25,50,65,75,85,100,125,149,150,0):
            gifts.fill(str(count))
            page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
            sea=sea_samples()
            residual=[wet-(4+(dry-4)*(1-.5823*count/150)) for wet,dry in zip(sea,dry_sea)]
            assert max(map(abs,residual))<4, f'Settled snow patterned the sea at {count}'
            forest = snapshot(canvas, woods)
            assert .85 < mean_luminance(canvas)/opening_light < 1.15, "Snow exposure drifted"
            assert forest != previous, f'Settled woodland snow stalled at {count}'
            previous = forest
        assert previous == bare, 'Moving back to zero should clear the forest'
        page.locator('#reset').tap()
        expect(sales).to_have_value('0')
        expect(sales).to_have_attribute('max', '300')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not errors, errors
        page.reload()
        expect(page.locator('#loading')).to_be_hidden(timeout=30000)
        expect(sales).to_have_value('0')
        expect(gifts).to_have_value('0')
        print(f'Passed mobile controls, saved totals, play/pause/stop, credits and reset at {page.url}')
        browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('url')
    check(parser.parse_args().url)
