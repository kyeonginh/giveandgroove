"""Rebuild the seaside plaza variant of the Blender study using its original terrain hooks."""
import sys,json,types
from pathlib import Path
D=Path(__file__).resolve().parent
src=D.parent
sys.path[:0]=[str(src),str(D)]
import plaza
plaza.TREE_Y=0  # place the tree on the central street axis
p=json.loads((D/"plan400.json").read_text())
def module(name,source):
 m=types.ModuleType(name);m.__file__=str(src/(name+'.py'));sys.modules[name]=m;exec(compile(source,m.__file__,'exec'),m.__dict__);return m
fl=(src/'festival_lights.py').read_text().replace('for turn in range(4):','for turn in range(0):').replace('    for x, y in sorted(roads):','    for x, y in []:')
fl=fl.replace('roads = {(x, -y) for x, y in town.plan["roads"]}', 'roads = set()',1)
module('festival_lights',fl)
s=(src/'evening_study.py').read_text().replace('admissions = reserve_sightline(town, admissions, population)','admissions = []').replace('return min(math.hypot(max(0, abs(x - a) - 3.5), max(0, abs(y - b) - 3.5)) for a, b in districts)',"return min(math.hypot(max(0, a-x,x-c),max(0, b-y,y-d)) for a,b,c,d in bounds)")
s=s.replace('def distance_to_town(x, y):','bounds='+repr(p['bounds'])+'\ndef distance_to_town(x, y):')
s=s[:s.index('if festival_preview and preview_layers:\n    from interactive_layers import bake')]
s=s.replace('for a, b in districts:\n    distance = np.minimum(distance, np.maximum(np.abs(x - a) - 3.0, np.abs(y - b) - 3.0))','for a,b,c,d in bounds:\n    distance=np.minimum(distance,np.maximum(np.maximum(a-x,x-c),np.maximum(b-y,y-d)))')
# Continue two streets into the trees, at the ends of actual occupied bands.
exits=[]
for i in (2, len(p['bounds'])-3):
    a,b,c,d=p['bounds'][i]
    y=b+p['w']/2
    exits.append([(a+.2,y),(a-1.8,y),(a-3.3,y+.24),(a-4.5,y+1),(a-6.0,y+1.7),(a-8,y+2.1)])
s=s.replace('lane = town.material("다져진 흙길"', 'paths='+repr(exits)+'\nlane = town.material("다져진 흙길"')
# Let the existing woodland meet the new boundary even beside foreground clearings.
s=s.replace('if front and d < 2.0 and glade < -0.74:', 'if front and d > .80 and d < 2.0 and glade < -0.74:')
s=s[:s.index("def ridge_height")]+(D/"terrain.txt").read_text()+"\n"+s[s.index("def soil_offset"):]
s=s[:s.index("shoreline =")]+(D/"channel.txt").read_text()+"\n"+s[s.index("# Angular boulders"):]
s=s.replace("if v > bank(u) - 0.85:", "a,b=banks(u)\n        if a-.57 < v < b+.57:")
s=s.replace("if front and glade < 0.56 or not front and d < 2.0 and glade < -0.74:", "if front and glade < -.25 and d > 1.25 or not front and d < 2.0 and glade < -.74:")
s=s.replace("h = rng.uniform(1.45, 2.38)", "h = (.67 if front and min(abs(v-a),abs(v-b))<1.55 else 1) * rng.uniform(1.45, 2.38)")
s=s.replace("step = 0.74","step = 0.80")
s=s.replace('shade = blend(inner, outer, growth)',"""a,b=banks((x+y)/root2);v=(x-y)/root2
            gravel=1-smoothstep((min(abs(a-v),abs(b-v))-.06)/.65)
            shade=blend(blend(inner,outer,growth), town.color('A99B88' if colors is tones else 'D5CDC2'), .79*gravel)""")
# Anchor boulder groups on both banks and leave long reaches clear.
i=s.index("for _ in range(145):");j=s.index("for u, v, rad in cliffs:",i)
s=s[:i]+"""for cu,side,count in [(-19,0,12),(-13,1,14),(-7,0,9),(1,1,22),(6,0,8),(13,1,17),(20,0,9)]:
    for _ in range(count):
        u=rng.gauss(cu,.72); v=bank(u)+rng.uniform(-.48,.48)
        size=rng.uniform(.17,.48);boulder(u,v,size,size*.76,size*.64)
"""+s[j:]
s=s.replace("indices.append(len(forest_mats) - 1)","indices.append(9)")
s=s[:s.index("# Stagger the trees")]+(D/"woodland.txt").read_text()+"\n"+s[s.index('print(f"Rendered population:'):]
s+='''
for obj in scene.objects:
    if obj.name.split('.')[0] in {'무대','기둥','무대 차양','등','계단','시장 맞배 차양','장터 매대','차양 기둥','처마 불빛','부지','연결된 길과 광장','streets','등주','등불','갓'}:
        obj.hide_render=True
floor=scene.objects["눈과 포장을 함께 받는 골목 바닥"]
material=floor.data.materials[0]
floor.hide_render=True
vs=[];fs=[]
for a,b,c,d in bounds:
    i=len(vs);vs += [(a,b,.006),(c,b,.006),(c,d,.006),(a,d,.006)];fs.append((i,i+1,i+2,i+3))
mesh_object('new floor',vs,fs,[material])
floor=scene.objects['new floor']
town.snow_amount.default_value=0
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.22,.32,.62,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.28
town.sun.data.color=(.36,.48,.78);town.sun.data.energy=.82
for obj in scene.objects:
    if obj.type=='LIGHT' and obj.data.type in ('POINT','AREA'):obj.data.energy=0
for shader,energy in festive_bulbs:
    if energy:
        shader.inputs['Emission Strength'].default_value=0
        shader.inputs['Base Color'].default_value=town.color('424955')
for shader in [*windows,glow,town.light.node_tree.nodes['Principled BSDF']]:
    shader.inputs['Emission Strength'].default_value=0
scene.render.resolution_x=4800;scene.render.resolution_y=2700;scene.render.resolution_percentage=100
scene.cycles.use_denoising=False
def shot(name):
    scene.render.filepath=str(town.frames/(name+'.png'));bpy.ops.render.render(write_still=True)
mix.inputs[0].default_value=0
shot('ground')
town.snow_amount.default_value=1
mix.inputs[0].default_value=1
shot('snow')
town.snow_amount.default_value=0
mix.inputs[0].default_value=0
floor.pass_index=1;scene.view_layers[0].use_pass_object_index=True
mask=comp.nodes.new('CompositorNodeIDMask');mask.index=1;mask.use_antialiasing=True
comp.links.new(passes.outputs['IndexOB'],mask.inputs[0]);comp.links.new(mask.outputs[0],final.inputs[0])
scene.cycles.samples=1
shot('floor')
scene.objects['숲 비탈과 들판'].pass_index=2
mask.index=2
shot('woodland-floor')
for obj in scene.objects:
    if obj.type not in ('LIGHT','CAMERA') and obj.name.split('.')[0] not in {'축제 거리'}:
        obj.hide_render=True
scene.use_nodes=False;scene.render.use_compositing=False;scene.render.film_transparent=True;scene.cycles.samples=24
shot('tree')
'''
module('render_compact',s)
