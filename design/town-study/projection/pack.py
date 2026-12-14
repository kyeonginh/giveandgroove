"""Pack the Blender projection passes. See the build instructions in README.md."""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

here = Path(__file__).resolve().parent
sys.path.insert(0, str(here.parent))
from pack_interactive import charcoal_night
from settled_snow import snow_layers

layers = here.parents[2] / 'docs/village/town/layers'
dest = layers / 'projection'
dest.mkdir(exist_ok=True)
scene = json.loads((layers/'scene.json').read_text())
cells = {tuple(r['cell']): np.array(r['p']) for r in scene['roads']}
origin = cells[0, 0]
u, v = cells[1, 0]-origin, cells[0, 1]-origin


def grade(image, roads=None, strength=0):
    r, g, b, a = image.convert('RGBA').split()
    return charcoal_night(Image.merge('RGBA', (r.point(lambda n: round(.83*n)),
                                              g.point(lambda n: round(.90*n)), b, a)), roads, strength)


def save(image, name):
    image.save(dest/(name+'.webp'), quality=96, method=4, exact=True)
    print(name, image.size, flush=True)


def cover(bare, snowy, woods=None, roads=None, plaza=None, receiver=None):
    # Flatten both exposures at build time. The live mask still controls every donation.
    ground = woods is not None
    scale = 3 if ground else 256/96
    result = Image.new('RGBA', bare.size) if ground else bare.copy()
    for stage, layer in snow_layers(bare, snowy, woods, roads, scale):
        if ground:
            pixels = np.array(layer)
            light = np.max(pixels[:, :, :3], axis=2).astype('f')
            lift = (1-receiver)*(1-woods)*np.clip((light-44)/80, 0, 1)*29
            for k, gain in enumerate((.9, 1, 1.04)):
                pixels[:, :, k] = np.minimum(255, pixels[:, :, k]+lift*gain)
            layer = Image.fromarray(pixels)
            blanket = Image.new('RGBA', bare.size, (105, 103, 101, 72 if stage=='dusting' else 170))
            layer = Image.composite(blanket, layer, Image.fromarray(np.uint8(plaza*255)))
        result.alpha_composite(layer)
    strength = .5823 if ground else .6551
    result = Image.merge('RGBA', tuple(ch.point(lambda n: round(n*(1-strength)+strength*value))
                         for ch, value in zip(result.split(), (4,4,3)))+(result.getchannel('A'),))
    return result


def terrain(source):
    plan = json.loads((here/'plan400.json').read_text())
    dry = Image.open(source/'ground-clean.png')
    receiver = np.asarray(Image.open(source/'floor.png').convert('L'), dtype='f')/255
    woods = np.asarray(Image.open(source/'woodland-floor.png').convert('L'), dtype='f')/255
    # Project street rectangles at subpixel precision, in the original 1600x900 world.
    inv = np.linalg.inv(np.stack((u, v), axis=1))
    x = (np.arange(dry.width, dtype='f')-1)/3-origin[0]
    y = (np.arange(dry.height, dtype='f')[:,None]-1)/3-origin[1]
    a = inv[0,0]*x+inv[0,1]*y
    b = inv[1,0]*x+inv[1,1]*y
    def footprint(rects):
        mask = np.zeros_like(receiver)
        for left, top, right, bottom in rects:
            corners = np.array([[i,j] for i in (left,right) for j in (top,bottom)])
            xy = (corners @ np.stack((u,v))+origin)*3
            lo, hi = np.maximum(0, xy.min(0).astype(int)-3), xy.max(0).astype(int)+4
            box = np.s_[lo[1]:hi[1],lo[0]:hi[0]]
            dist = np.minimum(np.minimum(a[box]-left,right-a[box]),np.minimum(b[box]-top,bottom-b[box]))
            np.maximum(mask[box],np.clip(dist*54+.5,0,1),out=mask[box])
        return mask*receiver
    roads, plaza = footprint(plan['roads']), footprint(plan['plaza'])
    base = grade(dry, roads, .18)
    height, width = .238, .448
    across = (b+.007*np.sin(a*5+b))/height
    row = np.floor(across)
    along = (a+.005*np.sin(b*8))/width+.5*(row%2)+.12*np.sin(row*51)
    seam = np.minimum(abs(across-np.rint(across))*height,abs(along-np.rint(along))*width)
    shade = (np.asarray(base.convert('RGB')).mean(2)-85)*.54
    shade += 5*np.sin(np.floor(along)*132+row*173)-23*np.clip(1-seam/.03,0,1)
    stone = [86,68,55]+shade[:,:,None]*[1,.81,.69]
    stone = np.where(plaza[:,:,None]>.5,stone*.88+[10,10,9],stone)
    stones = Image.fromarray(np.uint8(np.clip(stone,0,255)))
    save(Image.composite(stones,base.convert('RGB'),Image.fromarray(np.uint8(255*np.maximum(roads,plaza)))), 'ground')
    del a,b,row,across,along,seam,shade,stone
    snowy = grade(Image.open(source/'snow-clean.png'), roads, .13)
    winter = cover(base, snowy, woods, roads, plaza, receiver)
    winter.alpha_composite(Image.open(layers/'roadside-snow.webp').convert('RGBA').resize(base.size))
    save(winter,'ground-cover')
    tree = Image.open(source/'tree.png').convert('RGBA')
    # Matching world rectangle is also used for painter order and the orbit cutout.
    rect = (710*3,250*3,900*3,510*3)
    assert tree.size == dry.size == (4800,2700)
    left, top, right, bottom = tree.getbbox()
    assert left >= rect[0] and top >= rect[1] and right <= rect[2] and bottom <= rect[3]
    save(grade(tree.crop(rect)), 'tree')


def buildings(source):
    import bpy
    from shop_details import project_masks, ROOT
    layout = json.loads((source/'scene.json').read_text())
    dry = grade(Image.open(source/'buildings.png'))
    wet = grade(Image.open(source/'buildings-snow.png'))
    winter = cover(dry, wet)
    right = np.array([u[0],v[0],0])
    down = np.array([u[1],v[1],-np.sqrt(right@right-u[1]**2-v[1]**2)])
    basis = np.stack([right,down,np.cross(down,right)/np.linalg.norm(right)**2])
    cache = {}
    meshes = {}
    for i, item in enumerate(layout['buildings']):
        if 'frontage' not in item:
            continue
        venue, front = item['venue'], tuple(item['frontage'][2:])
        if venue not in meshes:
            bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/venues/models'/f'{venue}.glb'))
            meshes[venue] = next(o.data for o in bpy.context.selected_objects if o.type=='MESH')
        if (venue,front) not in cache:
            cache[venue,front] = project_masks(venue,meshes[venue],front,basis,256)
        detail, _, paper, ink, display = cache[venue,front]
        x,y = i%10*256, i//10*256
        patch = dry.crop((x,y,x+256,y+256))
        rgb = np.asarray(patch.convert('RGB'),dtype='f')
        rgb += (np.maximum(rgb,[158,124,87])-rgb)*(np.asarray(paper)[:,:,None]/255)
        rgb += (np.minimum(rgb,[31,27,29])-rgb)*(np.asarray(ink)[:,:,None]/255)
        label = Image.fromarray(np.uint8(rgb))
        alpha = np.minimum(np.asarray(detail.filter(ImageFilter.MaxFilter(5)))*.93,np.asarray(patch.getchannel('A')))
        label.putalpha(Image.fromarray(np.uint8(alpha)))
        details = np.array(display)
        details[:,:,:3] = details[:,:,:3]*.38
        label.alpha_composite(Image.fromarray(details))
        for image in (dry,winter):
            image.alpha_composite(label,(x,y))
    save(dry,'buildings')
    save(winter,'buildings-cover')


if __name__ == '__main__':
    kind, folder = sys.argv[-2:]
    {'terrain':terrain,'buildings':buildings}[kind](Path(folder))
