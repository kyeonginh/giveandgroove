"""Bake shop details from the same venue meshes and orthographic placement as the town.

Run with blender -b -P design/town-study/shop_details.py after packing the atlases.
"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from PIL import Image, ImageFilter

sys.path.insert(0, str(Path(__file__).resolve().parent))
from venue_fit import frontage_bounds

ROOT = Path(__file__).resolve().parents[2] / 'docs/village'
LAYERS = ROOT / 'town/layers'
HOLIDAY_ROLES = {'brick', 'slate', 'skylight', 'pastry', 'crust',
                 'pine', 'spruce', 'snowcap', 'cranberry', 'gilt', 'cream', 'cedar', 'ivoryglass', 'goldglass'}
DISPLAY_ROLES = HOLIDAY_ROLES | {'book_cover', 'book_paper', 'book_fold', 'bookmark', 'tray', 'batter',
                 'sear', 'skewer', 'broth', 'sauce', 'tteok'}
STALLS = ('bungeoppang', 'eomuk', 'tteokbokki', 'hotteok')


def detail_at(venue, role, point, normal):
    x, y, z = point
    if venue.startswith('record-shop'):
        return role in ('ink', 'trim', 'stone') and z >= .395
    if venue.startswith(STALLS) and z > .49:
        # Keep the outer lip and the hanging valance. Snow stays on the canopy.
        umbrella_rim = venue == 'hotteok-1' and ((x-.02)/.39)**2 + ((y-.19)/.25)**2 > .64
        return ((role == 'roof' and (abs(normal.z) < .60 or y < .085 or abs(x) > .416 or umbrella_rim))
                or (role == 'wall' and y < .13))
    return False


def project_masks(venue, mesh, front, basis, tile):
    # Match shop_frontages() and the foot alignment in interactive_layers.py.
    faces = [list(poly.vertices) for poly in mesh.polygons]
    roles = [mesh.materials[p.material_index].name.split('.')[0] for p in mesh.polygons]
    verts = np.array([v.co[:] for v in mesh.vertices])
    # Keep the original atlas alignment even when a garland projects past the eaves.
    used = [n for face, role in zip(faces, roles)
            if role != 'ground' and role not in HOLIDAY_ROLES for n in face]
    low, high = frontage_bounds(venue, verts[used])
    span = high - low
    sx, sy = .96/span[0], .87/span[1]
    sz = min(1.13, (sx+sy)/2) if venue.startswith(STALLS) else 1
    dx, dy = front
    local_to_world = np.array([[-dy*sx, -dx*sy, 0], [dx*sx, -dy*sy, 0], [0, 0, sz]])
    # Map tile pixels back into the venue so the first hit resolves occlusion.
    view = basis @ local_to_world
    back = np.linalg.inv(view)
    ray = Vector(-back[:, 2]).normalized()
    tree = BVHTree.FromPolygons(verts.tolist(), faces)
    pigments = {}
    for material in mesh.materials:
        role = material.name.split('.')[0]
        if role in DISPLAY_ROLES:
            color = np.array(material.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value[:3])
            pigments[role] = 255*(1.055*color**(1/2.4)-.055)
    samples = max(192, tile)
    step = 96/samples
    display = np.zeros((samples, samples, 4), dtype=np.uint8)
    lamp = Vector((-.28, -.52, .81)).normalized()
    masks = np.zeros((samples, samples, 4), dtype=np.uint8)
    for row in range(samples):
        for col in range(samples):
            start = back @ [(col+.5)*step-48, (row+.5)*step-67, 2]
            pt, normal, face, dist = tree.ray_cast(Vector(start), ray)
            if face is None:
                continue
            role = roles[face]
            if role in pigments:
                diffuse = .58 + .42*max(normal.dot(lamp), 0)
                display[row, col, :3] = pigments[role] * (1 if role.endswith('glass') else diffuse)
                display[row, col, 3] = 255
            detail = detail_at(venue, role, pt, normal)
            disc = venue.startswith('record-shop') and detail
            masks[row, col] = (255*detail,
                               255*(role == 'glass' and not venue.startswith(STALLS)),
                               255*(role == 'trim' and disc),
                               255*(role == 'ink' and disc))
    return [Image.fromarray(mask).resize((tile,tile), Image.Resampling.BOX)
            for mask in masks.transpose(2, 0, 1)] + [Image.fromarray(display).resize((tile,tile), Image.Resampling.BOX)]


def bake():
    scene = json.loads((LAYERS/'scene.json').read_text())
    cell = {tuple(r['cell']): np.array(r['p']) for r in scene['roads']}
    u, v = cell[1,0]-cell[0,0], cell[0,1]-cell[0,0]
    right = np.array([u[0], v[0], 0])
    down = np.array([u[1], v[1], -np.sqrt(right@right-u[1]**2-v[1]**2)])
    basis = np.stack([right, down, np.cross(down, right)/np.linalg.norm(right)**2])
    dry = Image.open(LAYERS/'buildings.webp').convert('RGBA')
    detail = Image.new('L', dry.size)
    glass = Image.new('L', dry.size)
    paper = Image.new('L', dry.size)
    ink = Image.new('L', dry.size)
    storefronts = Image.new('L', dry.size)
    display = Image.new('RGBA', dry.size)
    meshes, stamps = {}, {}
    tile, columns = scene['tile'], scene['columns']
    # The seaside layout reuses sprites in a different order. Its plot index
    # is not an atlas coordinate. Keep unused tiles in their original order too.
    atlas = json.loads(Path(__file__).with_name('layout.json').read_text())['admissions']['mixed']
    offsets = json.loads((ROOT/'assets/venues/manifest.json').read_text())['modelPlacement']['roadOffsetByQuarterTurn']
    # Slots moved to preserve the tree sightline may face a different road.
    directions = {b.get('src', i): tuple(b['frontage'][2:])
                  for i, b in enumerate(scene['buildings']) if b.get('frontage')}
    for i, building in enumerate(atlas):
        if building['category'] == '겨울 정원':
            continue
        venue = building['venue']
        dx, row = offsets[building['quarterTurn']]
        key = venue, directions.get(i, (dx, -row))
        if venue not in meshes:
            bpy.ops.import_scene.gltf(filepath=str(ROOT/'assets/venues/models'/f'{venue}.glb'))
            meshes[venue] = next(o.data for o in bpy.context.selected_objects if o.type=='MESH')
        if key not in stamps:
            stamps[key] = project_masks(venue, meshes[venue], key[1], basis, tile)
        origin = (i%columns*tile, i//columns*tile)
        storefronts.paste(255, (*origin, origin[0]+tile, origin[1]+tile))
        for atlas, stamp in zip((detail, glass, paper, ink, display), stamps[key]):
            atlas.paste(stamp, origin)

    # Thin snow can cling to the lip; retain the underlying colour and silhouette.
    detail = detail.filter(ImageFilter.MaxFilter(3))
    alpha = np.minimum(np.asarray(detail)*.93, np.asarray(dry.getchannel('A')))
    # A printed ivory label and paper edges pick up the ambient night light.
    # Keep the groove and book binding dark enough to outline them in projection.
    printed = np.array(dry)
    rgb = printed[:, :, :3].astype(float)
    paper_amount = np.asarray(paper)[:, :, None]/255
    ink_amount = np.asarray(ink)[:, :, None]/255
    rgb += paper_amount * (np.maximum(rgb, [158, 124, 87]) - rgb)
    rgb += ink_amount * (np.minimum(rgb, [31, 27, 29]) - rgb)
    printed[:, :, :3] = rgb.round()
    dry = Image.fromarray(printed)
    dry.putalpha(Image.fromarray(alpha.astype('uint8')))
    display_pixels = np.asarray(display)
    night = display_pixels.copy()
    night[:, :, :3] = display_pixels[:, :, :3]*.38
    dry.alpha_composite(Image.fromarray(night))
    dry.save(LAYERS/'shop-details.webp', lossless=True, method=6)

    # Tint the existing window exposure, preserving pane divisions and spill falloff.
    glow = np.array(Image.open(LAYERS/'building-glow.webp').convert('RGBA'))
    rgb = glow[:, :, :3].astype(float)
    pane = np.asarray(glass.filter(ImageFilter.MaxFilter(3))) / 255
    level = rgb.max(axis=2)
    # The window exposure also spills onto adjacent frames and stall counters.
    # Limit green in those bright pixels while retaining food and garden colours.
    spill = np.asarray(storefronts)/255 * np.clip((rgb[:, :, 1]-90)/55, 0, 1)
    weight = np.maximum(pane, spill)
    rgb[:, :, 0] = np.maximum(rgb[:, :, 0], level*weight)
    rgb[:, :, 1] = np.minimum(rgb[:, :, 1], level*(1-.16*weight))
    rgb[:, :, 2] = np.maximum(rgb[:, :, 2], level*.64*weight)
    glow[:, :, :3] = np.clip(rgb.round(), 0, 255)
    lit = Image.fromarray(glow)
    bounce = display_pixels.copy()
    bounce[:, :, :3] = display_pixels[:, :, :3]*.53
    lit.alpha_composite(Image.fromarray(bounce))
    lit.save(LAYERS/'shop-light.webp', lossless=True, method=6)


if __name__ == '__main__':
    bake()
