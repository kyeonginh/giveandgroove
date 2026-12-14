"""Exercise the wall renderer in isolation, without joining or changing a live event."""
import argparse
import shutil

from playwright.sync_api import sync_playwright


def check_arrival(page):
    # Follow a rotated shop through the fall and the permanent paint, including snow.
    page.evaluate("""async () => {
      const player = await window.villageWall;
      const sync = (picks, first) => player.sync({guests:picks.length,sales:0,gifts:120},
        picks,first,first?null:{action:'join',field:'guests',value:1},'arrival',[true]);
      sync([],true);
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const proto=CanvasRenderingContext2D.prototype, draw=proto.drawImage;
      let tile;
      window.landed=false;
      proto.drawImage=function(image,...args){
        if(args.length===8 && [96,256].includes(args[2])){
          if(this.canvas.closest('#flights') && !tile)tile={image,args};
          if(this.canvas.id==='town' && tile?.image===image){
            window.landed=args.every((v,i)=>v===tile.args[i]);
            proto.drawImage=draw;
          }
        }
        return draw.call(this,image,...args);
      };
      sync([17],false);
      if(!tile)throw Error('No flying village tile');
    }""")
    page.wait_for_function("window.landed && !document.querySelector('#flights').childElementCount", timeout=15000)


def check(url):
    with sync_playwright() as driver:
        browser = driver.chromium.launch(executable_path=shutil.which('chromium') or shutil.which('google-chrome'))
        for mode in ('wall', 'preview', 'fallback'):
            errors, layers = [], []
            page = browser.new_page(viewport={'width': 1920, 'height': 1080}, device_scale_factor=2)
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('request', lambda req: layers.append(req.url) if '/layers/projection/' in req.url else None)
            if mode == 'fallback':
                page.route('**/layers/projection/**', lambda route: route.abort())
            page.goto(url + ('?wall=1&preview=1' if mode == 'preview' else '?wall=1'))
            check_arrival(page)
            page.evaluate("""async () => {
              const player = await window.villageWall;
              const picks = Array.from({length:400}, (_,i) => i%96);
              for(const gifts of [0,120,150]){
                player.sync({guests:400,sales:120,gifts},picks,true,null,'local');
                await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
              }
            }""")
            assert len(layers) == (0 if mode == 'preview' else 5), layers
            for size, expected in [((1920,1080),3840), ((960,540),1920), ((2400,1400),3840)]:
                page.set_viewport_size(dict(zip(('width','height'), size)))
                page.wait_for_function("""width => ['town','weather'].every(id=>{
                  const layer=document.getElementById(id);
                  return layer.width===width && layer.height===width*9/16;
                })""", arg=1600 if mode=='preview' else expected)
                page.wait_for_function("""() => {
                  const canvas=document.getElementById('town');
                  return canvas.getContext('2d').getImageData(canvas.width/2,canvas.height/2,1,1).data[3]===255;
                }""")
            assert not errors, errors
            print(mode, 'passed')
            page.close()
        browser.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('url', help='Local base URL ending in /village/town/')
    check(parser.parse_args().url)
