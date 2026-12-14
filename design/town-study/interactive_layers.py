"""Bake fixed-camera scenery and independently placeable buildings for the web simulator.

TOWN_INTERACTIVE_LAYERS=1 TOWN_AUDIENCE=400 TOWN_NIGHT_STUDY=festival
TOWN_RENDER_DIR=<output> blender -b -P design/town-study/evening_study.py
"""
import json
import math
import os

from plaza import tree_point, DROP_PIXELS

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector


def bake(town, admissions, windows, festive_bulbs, glow):
    scene, camera = town.scene, town.scene.camera
    width, height, tile, columns = 1600, 900, 96, 20
    projection = os.environ.get('TOWN_PROJECTION') == '1'
    rows = math.ceil(len(admissions) / columns)
    scene.render.resolution_percentage = 100
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.image_settings.color_mode = 'RGBA'

    def project(x, y, z=0):
        p = world_to_camera_view(scene, camera, Vector((x, y, z)))
        return [round(p.x * width, 2), round((1 - p.y) * height, 2)]

    def render(name, snow):
        if projection and name not in ('buildings', 'buildings-snow'):
            return
        town.snow_amount.default_value = snow
        scene.render.filepath = str(town.frames / (name + '.png'))
        bpy.ops.render.render(write_still=True)

    scene.world.node_tree.nodes['Background'].inputs[0].default_value = (.22, .32, .62, 1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value = .28
    town.sun.data.color = (.36, .48, .78)
    town.sun.data.energy = .82
    dark_glass = town.color('424955')
    for shader, energy in festive_bulbs:
        if not energy:
            continue
        shader.inputs['Emission Strength'].default_value = 0
        shader.inputs['Base Color'].default_value = dark_glass
    for shader in [*windows, glow, town.light.node_tree.nodes['Principled BSDF']]:
        shader.inputs['Emission Strength'].default_value = 0
    for material in bpy.data.materials:
        if material.use_nodes and material.name.split('.')[0] in town.garden_bulbs:
            strength = material.node_tree.nodes['Principled BSDF'].inputs['Emission Strength']
            for link in list(strength.links):
                material.node_tree.links.remove(link)
            strength.default_value = 0
    buildings = [scene.objects[str(i)] for i in range(1, len(admissions) + 1)]
    for obj in buildings:
        obj.hide_render = True
    posts = []
    for obj in scene.objects:
        if obj.type == 'LIGHT' and obj.data.type in ('POINT', 'AREA'):
            x, y, z = obj.location
            if obj.name.startswith('눈길에 비치는 등불') and z < .6:
                # The fixture stands twice the road-center offset of the point source.
                px, py = 2*x-round(x), 2*y-round(y)
                posts.append({'base': project(px, py), 'bulb': project(px, py, .45),
                              'road': [round(x), round(y)]})
            obj.data.energy = 0
    # Capture only paving visible between the static trees, posts and stage.
    pavement = scene.objects["눈과 포장을 함께 받는 골목 바닥"]
    pavement.pass_index = 1
    scene.view_layers[0].use_pass_object_index = True
    nodes = scene.node_tree.nodes
    output = next(n for n in nodes if n.type == 'COMPOSITE').inputs['Image']
    original = output.links[0].from_socket
    mask = nodes.new('CompositorNodeIDMask')
    mask.index = 1
    mask.use_antialiasing = True
    passes = next(n for n in nodes if n.type == 'R_LAYERS')
    scene.node_tree.links.new(passes.outputs['IndexOB'], mask.inputs[0])
    scene.node_tree.links.new(mask.outputs[0], output)
    scene.objects["숲 비탈과 들판"].pass_index = 2
    render('pavement', 0)
    mask.index = 2
    render('woodland-floor', 0)
    scene.node_tree.links.new(original, output)
    nodes.remove(mask)
    render('ground', 0)
    render('ground-snow', 1)
    # Bake the reflected light on the actual needles, baubles and surrounding ground.
    uplights = []
    for dx, dy, z, energy in ((.78,-.84,.62,38),(-.38,-.67,1.37,24),(.58,-.3,2.12,19),(.2,-.22,2.95,8)):
        lamp = bpy.data.lights.new('트리 샴페인 조명', 'POINT')
        lamp.color, lamp.energy, lamp.shadow_soft_size = (1, .69, .33), energy, .33
        obj = bpy.data.objects.new(lamp.name, lamp)
        scene.collection.objects.link(obj)
        obj.location = tree_point(dx, dy, z)
        uplights.append(lamp)
    render('tree-lit', 0)
    for lamp in uplights:
        lamp.energy = 0
    road = [{'cell': [x, -y], 'p': project(x, -y)} for x, y in town.plan['roads']]
    ornaments = []
    for z, radius, count in [(.47, .75, 24), (.97, .64, 21), (1.45, .53, 18),
                             (1.90, .42, 15), (2.30, .32, 13), (2.75, .21, 10), (3.08,.12,7)]:
        for i in range(count):
            angle = i * math.tau / count + z
            if math.cos(angle)-math.sin(angle) > -.08:
                ornaments.append(project(*tree_point(radius*math.cos(angle), radius*math.sin(angle),
                                                      z + .06*math.sin(angle*2))))
    data = dict(width=width, height=height, tile=tile, columns=columns, lamps=posts, roads=road,
                tree=project(*tree_point(0, 0, 0)), star=project(*tree_point(0, 0, 3.51)),
                drop=DROP_PIXELS, ornaments=ornaments)
    rotation = camera.matrix_world.to_quaternion()
    right, up = rotation @ Vector((1, 0, 0)), rotation @ Vector((0, 1, 0))
    forward = rotation @ Vector((0, 0, -1))
    units = camera.data.ortho_scale / width
    data['buildings'] = []
    if projection:
        # Render each live pick once in permanent pick order, retaining its road-facing mesh.
        picks = json.loads((town.OUT/'admissions.js').read_text().split('export const venues = ')[1].strip().rstrip(';'))
        indices = [pick['src'] for pick in picks]
        buildings = [buildings[i] for i in indices]
        admissions = [admissions[i] for i in indices]
        assert all(g['venue'] == p['venue'] and g['colorway'] == p['colorway'] for g,p in zip(admissions,picks))
        columns = 10
        rows = math.ceil(len(picks) / columns)
    for i, (obj, guest) in enumerate(zip(buildings, admissions)):
        pos = obj.location.copy()
        x, y = project(*pos)
        data['buildings'].append(dict(p=[x, y], depth=round(pos.dot(forward), 3),
                                      venue=guest['venue'], colorway=guest['colorway']))
        if guest['category'] != '겨울 정원':
            dx, row = town.manifest['modelPlacement']['roadOffsetByQuarterTurn'][guest['quarterTurn']]
            data['buildings'][-1]['frontage'] = [guest['col'], -guest['row'], dx, -row]
        # Align the foot of each sprite at (48, 67), regardless of its mesh bounds.
        dx = (i % columns + .5)*tile - columns*tile/2 - (x-width/2)
        dy = i//columns*tile + 67 - rows*tile/2 - (y-height/2)
        obj.location += units * (dx*right - dy*up)
    (town.frames/'scene.json').write_text(json.dumps(data, separators=(',', ':')))
    for obj in scene.objects:
        if obj.type not in ('LIGHT', 'CAMERA'):
            obj.hide_render = True
    for obj in buildings:
        obj.hide_render = False
    scene.use_nodes = False
    scene.render.use_compositing = False
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = columns*tile, rows*tile
    camera.data.ortho_scale = units*columns*tile
    if projection:
        scene.render.resolution_x, scene.render.resolution_y = columns*256, rows*256
    # shop_details.py adds the approved rooftop book once, with its own lighting.
    # Render the shell beneath it in the shared dry and snowy sprite sheets.
    for material in bpy.data.materials:
        if material.name.split('.')[0] not in ('book_paper', 'book_cover', 'book_fold', 'bookmark'):
            continue
        nodes = material.node_tree.nodes
        output = next(node for node in nodes if node.type == 'OUTPUT_MATERIAL' and node.is_active_output)
        clear = nodes.new('ShaderNodeBsdfTransparent')
        material.node_tree.links.new(clear.outputs[0], output.inputs['Surface'])
    render('buildings', 0)
    render('buildings-snow', 1)
    if projection:
        return
    from garden_lights import light_garden_displays
    for obj, guest in zip(buildings, admissions):
        obj.hide_render = 'garden' not in guest['venue']
    light_garden_displays(town, buildings, admissions)
    render('gardens-lit', 0)
