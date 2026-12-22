"""Check the star flight and credit roll on the 16:9 wall view."""
import argparse
import shutil

from playwright.sync_api import expect, sync_playwright


def check(url):
    with sync_playwright() as driver:
        browser = driver.chromium.launch(
            executable_path=shutil.which("google-chrome") or shutil.which("chromium"))
        page = browser.new_page(viewport={"width": 1920, "height": 1080})
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.add_init_script("localStorage.setItem('give-groove.closing-logos','kiss-and-ride')")
        # Observe actual decoded video frames reaching the wall canvas.
        page.add_init_script("""{
          const draw=CanvasRenderingContext2D.prototype.drawImage;
          CanvasRenderingContext2D.prototype.drawImage=function(image,...args){
            if(image instanceof HTMLVideoElement && this.canvas.id==='town'){
              window.walkVideo=image;
              window.walkTime=image.currentTime;
            }
            return draw.call(this,image,...args);
          };
        }""")
        page.goto(url)
        title = 'Give & Groove - interaction wall'
        expect(page).to_have_title(title)
        expect(page.get_by_role('heading', level=1)).to_have_text(title)
        expect(page.locator('#loading')).to_be_hidden(timeout=30000)
        for control, value in [('guests', 400), ('sales', 295), ('gifts', 123)]:
            page.locator('#'+control).fill(str(value))
        page.locator('#expand').click()
        expect(page.locator('#stage')).to_contain_class('expanded')

        seek = page.get_by_role('slider', name='엔딩 재생 위치')
        play = page.get_by_role('button', name='엔딩 재생')
        pause = page.get_by_role('button', name='엔딩 일시정지')
        # Scrub the actual wall player, both while paused and while playing.
        page.mouse.move(400, 950)
        seek.hover()
        page.wait_for_timeout(2800)
        expect(page.locator('.ending-player')).to_have_css('opacity','1')
        box=seek.bounding_box()
        def hover_sweep():
            for fraction in (.85,.2,.67):
                page.mouse.move(box['x']+box['width']*fraction,box['y']+box['height']/2,steps=5)
        hover_sweep()
        assert seek.input_value()=='0'
        page.mouse.click(box['x'],150)
        hover_sweep()
        expect(page.locator('.ending-player')).to_have_css('opacity','0')
        page.mouse.click(box['x'],150)
        expect(page.locator('.ending-player')).to_have_css('opacity','1')
        seek.fill('10')
        expect(play).to_be_enabled()
        expect(page.locator('#ending-time')).to_have_text('0:10')
        expect(page.locator('#street-camera')).to_have_count(0)
        # Keep the light paths inside the actual street footprint.
        geometry = page.evaluate("""async () => {
          const town = await (await fetch('layers/scene.json')).json();
          const {endingRoute} = await import('./ending-route.js');
          const route = endingRoute(town);
          const {drawEndingPaths}=await import('./ending-roads.js');
          const {endingShot,frameCamera}=await import('./ending.js');
          const {drawEndingSnow}=await import('./ending-layers.js');
          const sample=(ms,reduced=false)=>endingShot(ms,town,reduced);
          const sequence=[0,3000,7000,10000,12000,13999,14190,15400,20600,40500,46000];
          const [start,dark,arrive,zoom,tree,ready,star,rise,snow,card,lastFrame]=sequence.map(t=>sample(t));
          if(start.shade || dark.shade<.4 || dark.lines || !arrive.lines ||
             !(arrive.walk===1 && !zoom.walk && zoom.zoom>start.zoom && tree.zoom>zoom.zoom))
            throw Error('Street walk and tree zoom out of order');
          if(start.walk || dark.walk!==1 || !snow.lift || card.lift!==town.height ||
             sequence.some(t=>sample(t,true).walk || sample(t,true).lift))
            throw Error('Check the street camera, sky and reduced motion');
          if(tree.strand || ready.strand!==1 || ready.burst || !star.burst || star.flight ||
             !rise.flight || rise.snow || !snow.snow || snow.credits)
            throw Error('Check the tree, star and snowfall sequence');
          if(card.credits!==1 || lastFrame.credits!==1 || lastFrame.snow || lastFrame.zoom!==1)
            throw Error('End card must hold');
          // The town recedes all the way past the horizon, even while the
          // last rows of rooftops cross the lower edge of the display.
          for(let t=14400;t<=23000;t+=100){
            if(sample(t).zoom>=sample(t-100).zoom || sample(t).zoom<1)
              throw Error('Camera stopped retreating above the village');
          }
          // Track each sprite by radius (seeded, unique) on both sides of the
          // donation threshold. Camera movement must never overtake a flake.
          for(const gold of [0,1]){
            const seen=new Map();
            let starY=Infinity;
            const ctx={save(){},restore(){}};
            for(let t=14200;t<=37800;t+=40){
              const shot=sample(t);
              frameCamera({transform(z,b,c,d,x,y){
                const screenY=shot.starY*z+y;
                if(screenY>=starY)throw Error('Star must climb continuously in screen coordinates');
                starY=screenY;
              }},shot,town.width,town.height);
              if(!shot.snow)continue;
              ctx.drawImage=(img,x,y,diameter)=>{
                const localY=y+diameter/2-shot.lift;
                if(localY<=seen.get(diameter))throw Error('Snow rose above the village');
                seen.set(diameter,localY);
              };
              drawEndingSnow(ctx,shot,town.width,town.height,gold);
            }
            if(seen.size<100 || sample(23390).snow)throw Error('Snow must stay over the village');
          }
          if(sample(37400).credits || Math.abs(sample(37800).credits-.5)>.01 || sample(38200).summary || card.summary!==1)
            throw Error('Thank You cue moved');
          if(sequence.some(t=>sample(t,true).zoom!==start.zoom))
            throw Error('Reduced motion must retain a fixed camera');
          const {bulbs,bulbBoost,donationBulbs}=await import('./tree-trimmings.js');
          for(const gifts of [0,1,50,150]){
            const count=donationBulbs(gifts);
            for(let i=0;i<bulbs.length;i++){
              if(bulbBoost(i,count,0)!==0 || bulbBoost(i,count,1)!==Number(i<count))
                throw Error('A strand boost must stay within the supplied count');
              if(i && bulbBoost(i,count,.5)>bulbBoost(i-1,count,.5))
                throw Error('The upper strand must wait for the lower bulbs');
            }
          }
          const canvas=document.createElement('canvas');
          canvas.width=town.width; canvas.height=town.height;
          const ctx=canvas.getContext('2d');
          drawEndingPaths(ctx,route,{seconds:3.11,lines:1,burst:0,flight:0});
          const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
          const origins=route.paths.map(path=>route.map(path.at(0)));
          const ranges=route.paths.map((path,i)=>{
            const [x,y]=route.map(path.at(path.total*path.progress(3110)));
            return Math.hypot(x-origins[i][0],y-origins[i][1])+14;
          });
          const visible=origins.map(()=>0);
          for(let i=3;i<pixels.length;i+=4){
            if(!pixels[i])continue;
            const pixel=(i-3)/4,x=pixel%canvas.width,y=Math.floor(pixel/canvas.width);
            const source=origins.findIndex((p,k)=>Math.hypot(x-p[0],y-p[1])<ranges[k]);
            if(source<0)throw Error('Early light outside the four starting points');
            visible[source]++;
          }
          if(visible.length!==4 || visible.some(n=>!n))throw Error('Missing starting point');
          const arrivals=[6300,6500,6700,6900,7000].map(ms=>
            route.paths.filter(p=>p.progress(ms)===1).length);
          if(String(arrivals)!=='0,1,2,3,4')throw Error('Lights should arrive separately');
          const streets = town.endingRoads.map(pair => pair.map(route.world));
          function deviation([x,z], [[a,b],[c,d]]) {
            const t = Math.max(0,Math.min(1,((x-a)*(c-a)+(z-b)*(d-b))/((c-a)**2+(d-b)**2)));
            return Math.hypot(x-a-t*(c-a),z-b-t*(d-b));
          }
          const {streetPlan}=await import('./town-plan.js');
          const {residentWalks}=await import('./residents.js');
          const plan=streetPlan(town), walkers=residentWalks(town,route,plan);
          for(const [sales,n] of [[49,0],[50,10],[51,10],[52,11],[100,35],[299,134],[300,135],[50,10],[0,0],[52,11]]){
            walkers.setSales(sales,0);
            for(let time=0;time<180000;time+=1250){
              const crowd=walkers.poses(sales,time,false);
              if(crowd.length!==n)throw Error('Resident threshold '+sales);
              for(const r of crowd){
                if(plan.stepAt(...r.p)>sales ||
                   !streets.some(edge=>deviation([r.x,r.z],edge)<.002))
                  throw Error('Resident left a lit street');
              }
            }
          }
          let worst = 0;
          for (let i=0;i<=500;i++) {
            const p = route.at(route.total*i/500);
            worst = Math.max(worst,Math.min(...streets.map(edge=>deviation(p,edge))));
          }
          const end = route.map(route.at(route.total));
          const turns=route.legs.slice(1).filter((l,i)=>Math.abs(l.dx*route.legs[i].dx+l.dz*route.legs[i].dz)<.005);
          return [worst, Math.hypot(end[0]-town.tree[0],end[1]-town.tree[1]),turns.length];
        }""")
        assert geometry[0] <= .005 and geometry[1] < .01 and geometry[2] >= 4, geometry
        figures = page.evaluate("""performance.getEntriesByType('resource')
            .filter(e=>e.name.endsWith('/duffle.glb') || e.name.endsWith('/longpuffer.glb'))
            .map(e=>e.name.split('/').pop())""")
        assert not figures, figures
        seek.press('End')
        expect(page.locator('#ending-time')).to_have_text('0:46')
        seek.press('Home')
        expect(page.locator('#ending-time')).to_have_text('0:00')
        play.click()
        bounds = seek.bounding_box()
        y = bounds['y'] + bounds['height']/2
        page.mouse.move(bounds['x']+8,y)
        page.mouse.down()
        page.mouse.move(bounds['x']+bounds['width']*.65,y,steps=4)
        page.mouse.up()
        expect(pause).to_be_enabled()
        pause.click()
        held=seek.input_value()
        hover_sweep()
        assert seek.input_value()==held
        seek.fill('19.4')
        expect(page.locator('#street-camera')).to_be_hidden()
        assert not page.locator('#star-style').count()
        expect(page.locator('#ending-time')).to_have_text('0:19')
        page.locator('#stop-ending').click()

        def seek_frame(seconds):
            seek.fill(f"{seconds:g}")
            page.evaluate("() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")

        # Exercise real playback and read the exact presented frame via the same
        # seek bar the operator uses. A clock swap can strand an already queued RAF.
        seek_frame(21)
        page.locator('#play-ending').evaluate('button=>button.click()')
        page.wait_for_function("Number(document.querySelector('#ending-seek').value)>=22")
        pause.evaluate('button=>button.click()')

        def lit_pixels():
            return page.locator('#town').evaluate("""canvas => {
              const ctx = canvas.getContext('2d');
              const {data} = ctx.getImageData(0,0,canvas.width,canvas.height);
              let lamps = 0;
              for(let i=0;i<data.length;i+=4) if(data[i]>150 && data[i+1]>110) lamps++;
              return lamps;
            }""")

        seek_frame(0)
        seek_frame(3)
        page.wait_for_function("Math.abs(window.walkTime-2.35)<.05")
        assert page.evaluate("walkVideo.paused && Math.abs(walkVideo.duration-8)<.05")
        seek_frame(6)
        page.wait_for_function("Math.abs(window.walkTime-5.35)<.05")
        seek_frame(14.5)
        assert lit_pixels()>500
        seek_frame(21)
        # The horizon must have distant warm windows between the blue ridges
        # and the foreground treeline, above the brighter live village.
        assert page.locator("#town").evaluate("""canvas => {
          const ctx=canvas.getContext('2d'), w=canvas.width, h=canvas.height;
          const pixels=ctx.getImageData(0,Math.floor(h*.4),w,Math.floor(h*.16)).data;
          let lights=0, valley=0;
          for(let i=0;i<pixels.length;i+=4){
            if(pixels[i]>170 && pixels[i+1]>105 && pixels[i]>pixels[i+2]+45)lights++;
            if(pixels[i+2]>pixels[i]+25)valley++;
          }
          return lights>30 && valley>pixels.length*.12;
        }""")
        seek_frame(24.5)
        # The upper half should now be dark sky with a bright rising star.
        assert page.locator("#town").evaluate("""canvas => {
          const c=canvas.getContext('2d'), w=canvas.width, h=canvas.height;
          const pixels=c.getImageData(0,0,w,Math.floor(h*.4)).data;
          let sky=0, gold=0;
          for(let i=0;i<pixels.length;i+=4){
            if(pixels[i]<75)sky++;
            if(pixels[i]>225 && pixels[i+1]>150 && pixels[i+2]<180)gold++;
          }
          return sky>pixels.length*.2 && gold>30;
        }""")
        seek_frame(31.5)
        expect(page.locator('#credits')).to_be_hidden()
        assert lit_pixels()>1200
        seek_frame(38.3)
        expect(page.locator('.summary')).to_have_css('opacity','0')
        expect(page.locator('.greeting')).to_be_visible()
        seek_frame(41)
        expect(page.locator('#totals strong')).to_have_text(['400','295','123'])
        expect(page.locator(".greeting")).to_have_text("Thank you, everyone")
        expect(page.locator("#ending-brand")).to_have_count(0)
        logos = page.locator(".credit-logos img:visible")
        expect(logos).to_have_count(2)
        for logo,name in zip(logos.all(),["kiss-and-ride","give-and-groove"]):
            logo.evaluate("img => img.decode()")
            assert logo.get_attribute("src") == "credits/" + name + ".webp"
            assert logo.bounding_box()["width"] > 200
        settled=page.locator('.summary').bounding_box()
        seek_frame(46)
        assert page.locator('.summary').bounding_box()==settled
        assert settled['y']>0 and settled['y']+settled['height']<1080
        expect(page.locator('#credits')).to_have_css('opacity','1')
        assert not page.evaluate("""performance.getEntriesByType('resource').some(r=>
            r.name.includes('/lane/street.js') || r.name.endsWith('.glb'))""")
        # Drive the same wall snapshot as the Preview and production encoder.
        page.goto(url.rstrip('/')+'/?wall=1&preview=1')
        page.evaluate("""async()=>{
          const wall=await window.villageWall;
          const {drawPool}=await import('./draw-pool.js');
          const picks=Array.from({length:400},(_,i)=>drawPool[(i*37+19)%drawPool.length]);
          window.testSnapshot=(guests,sales,gifts)=>{
            wall.sync({guests,sales,gifts},picks.slice(0,guests),true,null,'test');
          };
        }""")
        for guests,sales,gifts in [(0,0,0),(400,300,150),(401,301,152),(1234,9876,1234),(999999,999999,999999)]:
            page.evaluate("v=>testSnapshot(...v)",[guests,sales,gifts])
            expect(page.locator('#guests-value')).to_have_text(f'{min(400,guests)}명')
            expect(page.locator('#sales-value')).to_have_text(f'{min(300,sales)}건')
            expect(page.locator('#gifts-value')).to_have_text(f'{min(150,gifts)}회')
            for second in (17.5,46):
                page.locator('#ending-seek').evaluate("""(s,t)=>{
                    s.value=t;s.dispatchEvent(new Event('input'));
                }""",second)
                page.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))")
            expect(page.locator('#totals strong')).to_have_text([f'{n:,}' for n in (guests,sales,gifts)])
            assert page.locator('#totals strong').evaluate_all("els=>els.every(e=>e.scrollWidth<=e.clientWidth)")
        assert not errors, errors
        browser.close()
        print('Passed 1920×1080 street walk, star ascent, snowfall and held totals')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url')
    check(parser.parse_args().url)
