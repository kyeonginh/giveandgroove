"""Bake sharp phone previews of the same 96 venue/colorway pairs as the wall.
Run blender -b -t 4 -P design/town-study/render_reel.py from the repository root.
"""
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import bpy
from mathutils import Vector

docs = Path(__file__).resolve().parents[2] / 'docs'
assets = docs / 'village/assets/venues'
manifest = json.loads((assets / 'manifest.json').read_text())
schemes = {c['id']: c for c in manifest['colorways']}
catalog = (docs / 'village/town/admissions.js').read_text().split(' = ')[1]
venues = json.loads(catalog.strip().rstrip(';'))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 14
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 3
scene.render.resolution_x = scene.render.resolution_y = 640
scene.render.resolution_percentage = 100
scene.render.film_transparent = True
scene.view_settings.view_transform = 'Standard'
scene.world = bpy.data.worlds.new('Soft skylight')
scene.world.color = (.44, .48, .58)
direction = Vector((6, -9, 6.8)).normalized()
bpy.ops.object.camera_add(location=direction * 5)
cam = scene.camera = bpy.context.object
cam.rotation_euler = (-direction).to_track_quat('-Z', 'Y').to_euler()
cam.data.type = 'ORTHO'
up = cam.rotation_euler.to_matrix() @ Vector((0, 1, 0))
right = cam.rotation_euler.to_matrix() @ Vector((1, 0, 0))
for position, power, tint in [((-3,-5,7),2.45,(1,.84,.70)), ((3,4,5),1.55,(1,.78,.58))]:
    bpy.ops.object.light_add(type='SUN', location=position)
    sun = bpy.context.object
    sun.rotation_euler = (-sun.location).to_track_quat('-Z','Y').to_euler()
    sun.data.energy, sun.data.color, sun.data.angle = power, tint, .32


def color(code):
    return [((int(code[i:i+2],16)/255+.055)/1.055)**2.4 for i in (0,2,4)] + [1]


def paint(model, tile):
    colors = dict(ground='E6DCC8', trim='FFE5AD', ink='352933', glass='FFCC76')
    colors.update(schemes[tile['colorway']])
    if 'garden' in tile['venue']:
        colors['glass'] = '0D514B'
    for mat in model.data.materials:
        role = mat.name.split('.')[0]
        shader = mat.node_tree.nodes['Principled BSDF']
        if role in colors:
            shader.inputs['Base Color'].default_value = color(colors[role])
        if role == 'glass' and 'garden' not in tile['venue']:
            shader.inputs['Emission Color'].default_value = color('FFBD4C')
            shader.inputs['Emission Strength'].default_value = .54
        elif role in ('ivoryglass','berryglass','goldglass','jadeglass','roseglass'):
            shader.inputs['Emission Color'].default_value = shader.inputs['Base Color'].default_value
            shader.inputs['Emission Strength'].default_value = 1.2


with TemporaryDirectory() as temp:
    out = docs / 'join/tiles'
    out.mkdir(exist_ok=True)
    last = None
    files = []
    for index,tile in enumerate(venues):
        print('Reel tile', index, flush=True)
        if tile['venue'] != last:
            if last:
                bpy.data.objects.remove(model, do_unlink=True)
            last = tile['venue']
            bpy.ops.import_scene.gltf(filepath=str(assets / 'models' / (last+'.glb')))
            model, = [o for o in bpy.context.selected_objects if o.type == 'MESH']
            points = [model.matrix_world @ v.co for v in model.data.vertices]
            xs, ys = [[p.dot(axis) for p in points] for axis in (right, up)]
            cam.data.ortho_scale = max(max(xs)-min(xs), max(ys)-min(ys))*1.06
            cam.location = direction*5 + up*((max(ys)+min(ys))/2) + right*((max(xs)+min(xs))/2)
        paint(model,tile)
        scene.render.filepath = str(Path(temp) / f'{index}.png')
        bpy.ops.render.render(write_still=True)
        # Keep the rolling strip light. Fetch the 640px tile only for the final stop.
        subprocess.run(['magick',scene.render.filepath,'-quality','91',str(out / f'{index}.webp')],check=True)
        thumb = str(Path(temp) / f'{index}-small.png')
        subprocess.run(['magick',scene.render.filepath,'-resize','192x192',thumb],check=True)
        files.append(thumb)
    subprocess.run(['montage',*files,'-background','none','-tile','8x12','-geometry','+0+0',
                    '-quality','90',str(docs / 'join/venues.webp')],check=True)
