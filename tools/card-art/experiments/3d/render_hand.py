"""Render a posed hand: tone (Cycles, white clay, key + rim), lines (Freestyle, pure red on top), mask (alpha),
and the 2D pixel positions of named points (joints) for placing the drawing in the scene.

  python -I render_hand.py <job.json>
job: { glb, out, size: [w, h], ortho: metres across, view: [rx, ry, rz] deg (the hand's rotation in the camera),
       pose: {...handrig pose...}, back_sign, key: [az, el] deg, rim: [az, el, power], subdiv: 2,
       line_px: thickness, crease: deg, points: { name: [bone, 'head'|'tail'] | [bone, t] } }
Camera looks down -Z of the world; screen x = world X, screen y = world Y."""
import bpy, json, math, os, sys
from mathutils import Vector, Matrix, Euler
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import handrig as HR
from bpy_extras.object_utils import world_to_camera_view

job = json.load(open(sys.argv[-1]))
bpy.ops.wm.read_factory_settings(use_empty=True)
arm, mesh = HR.load_hand(job['glb'])
AX = HR.joint_axes(job['glb'])
HR.pose_info = HR.pose_hand(arm, job.get('pose', {}), AX, job.get('flip', -1))
if job.get('ik'):
    pz, err = HR.solve_touch(arm, job['pose'], AX, job.get('flip', -1), job['ik']['goals'], job['ik']['params'])
    print('IK', round(err * 1000, 1), 'mm', json.dumps(pz))
    job['pose'] = pz

# canonical view: wrist at the origin, the back of the hand towards the camera (+Z), the fingers up (+Y),
# across the palm index -> pinky along +X; then the job's view rotation on top
fr = HR.pose_info
M0 = arm.matrix_world.copy(); R0 = M0.to_3x3()
X, Y, Z = (R0 @ fr['X']).normalized(), (R0 @ fr['Y']).normalized(), (R0 @ fr['Z']).normalized()
wW = M0 @ fr['w']
Rc = Matrix((X, Y, Z)).to_4x4()                       # rows: maps the hand frame onto the world axes
rv = Euler([math.radians(a) for a in job.get('view', [0, 0, 0])], job.get('order', 'XYZ')).to_matrix().to_4x4()
S = Matrix.Diagonal((-1 if job.get('mirror') else 1, 1, 1, 1)) * job.get('scale', 1); S[3][3] = 1
if mesh.parent is not arm: mesh.parent = arm; mesh.matrix_parent_inverse = arm.matrix_world.inverted()
arm.matrix_world = S @ rv @ Rc @ Matrix.Translation(-wW) @ M0
bpy.context.view_layer.update()

if job.get('subdiv', 2):
    m = mesh.modifiers.new('sub', 'SUBSURF'); m.levels = m.render_levels = job.get('subdiv', 2)
    # the armature modifier must come first
    bpy.context.view_layer.objects.active = mesh
    while mesh.modifiers[0].type != 'ARMATURE': bpy.ops.object.modifier_move_up(modifier=mesh.modifiers[-1].name)
for poly in mesh.data.polygons: poly.use_smooth = True

mat = bpy.data.materials.new('clay'); mat.use_nodes = True
bs = mat.node_tree.nodes.get('Principled BSDF')
bs.inputs['Base Color'].default_value = (.8, .8, .8, 1); bs.inputs['Roughness'].default_value = 1
if 'Specular IOR Level' in bs.inputs: bs.inputs['Specular IOR Level'].default_value = 0
mesh.data.materials.clear(); mesh.data.materials.append(mat)

# extra props (purse, cord, cards …): spheres / cylinders / boxes given in camera space
# a prop may be anchored on the hand: at = lerp(boneA.head, boneB.head, t) + palm normal * off (metres)
def anchor(a):
    pa = arm.matrix_world @ arm.pose.bones[a[0]].head; pb = arm.matrix_world @ arm.pose.bones[a[1]].head
    nrm = (S @ rv).to_3x3() @ Vector((0, 0, -1))
    return list(pa.lerp(pb, a[2]) + nrm.normalized() * a[3])
for k, pr in enumerate(job.get('props', [])):
    if 'anchor' in pr: pr['at'] = anchor(pr['anchor'])
    if 'rel' in pr: base = job['props'][pr['rel'][0]]['at']; pr['at'] = [base[i] + pr['rel'][1][i] for i in range(3)]
    if pr['type'] == 'sphere': bpy.ops.mesh.primitive_uv_sphere_add(radius=pr['r'], location=pr['at'], segments=48, ring_count=24)
    elif pr['type'] == 'cyl': bpy.ops.mesh.primitive_cylinder_add(radius=pr['r'], depth=pr['len'], location=pr['at'], rotation=[math.radians(a) for a in pr.get('rot', [0, 0, 0])], vertices=48)
    elif pr['type'] == 'box': bpy.ops.mesh.primitive_cube_add(size=1, location=pr['at'], rotation=[math.radians(a) for a in pr.get('rot', [0, 0, 0])]); bpy.context.object.scale = pr['dim']
    o = bpy.context.object; o.name = f'prop{k}'
    print('prop', k, [round(v, 4) for v in pr['at']])
    if pr.get('scl'): o.scale = pr['scl']
    bpy.ops.object.shade_smooth()
    o.data.materials.append(mat)
    if pr.get('holdout'): o.is_holdout = True        # occludes the hand, drawn by the scene itself

sc = bpy.context.scene
cam_d = bpy.data.cameras.new('cam'); cam_d.type = 'ORTHO'; cam_d.ortho_scale = job['ortho']
cam = bpy.data.objects.new('cam', cam_d); sc.collection.objects.link(cam); sc.camera = cam
cx, cy = job.get('center', [0, 0]); cam.location = (cx, cy, 2); cam_d.clip_end = 10

def sun(name, az, el, power, size=2):
    d = bpy.data.lights.new(name, 'SUN'); d.energy = power; d.angle = math.radians(size)
    o = bpy.data.objects.new(name, d); sc.collection.objects.link(o)
    # direction the light comes FROM: azimuth in the screen (0 = from screen right, 90 = from screen top), elevation
    # towards the viewer (90 = from the camera)
    a, e = math.radians(az), math.radians(el)
    frm = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
    o.rotation_euler = frm.to_track_quat('Z', 'Y').to_euler()
    return o
k = job.get('key', [100, 40]); sun('key', k[0], k[1], 4.0)
if job.get('rim'): r = job['rim']; sun('rim', r[0], r[1], r[2])
world = bpy.data.worlds.new('w'); sc.world = world; world.use_nodes = True
world.node_tree.nodes['Background'].inputs['Strength'].default_value = job.get('ambient', .12)

sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = job.get('samples', 24)
sc.cycles.use_denoising = False
sc.render.resolution_x, sc.render.resolution_y = job['size']; sc.render.resolution_percentage = 100
cam_d.sensor_fit = 'HORIZONTAL'
sc.render.film_transparent = True
sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
out = job['out']; os.makedirs(os.path.dirname(out), exist_ok=True)

sc.render.use_freestyle = False
sc.render.filepath = out + '-tone.png'; bpy.ops.render.render(write_still=True)

# geometry pass for the line drawing: R, G = the camera-space normal (x, y), B = the depth; 16 bit, no view transform
gm = bpy.data.materials.new('geo'); gm.use_nodes = True
nt = gm.node_tree; nt.nodes.clear(); N = nt.nodes.new
o_ = N('ShaderNodeOutputMaterial'); e_ = N('ShaderNodeEmission'); geo = N('ShaderNodeNewGeometry')
vn = N('ShaderNodeVectorTransform'); vn.vector_type = 'NORMAL'; vn.convert_from = 'WORLD'; vn.convert_to = 'CAMERA'
vp = N('ShaderNodeVectorTransform'); vp.vector_type = 'POINT'; vp.convert_from = 'WORLD'; vp.convert_to = 'CAMERA'
sn = N('ShaderNodeSeparateXYZ'); sp_ = N('ShaderNodeSeparateXYZ'); cm = N('ShaderNodeCombineXYZ')
mx = N('ShaderNodeMapRange'); my = N('ShaderNodeMapRange'); mz = N('ShaderNodeMapRange')
for m_, a, b in ((mx, -1, 1), (my, -1, 1), (mz, 1.7, 2.3)): m_.inputs['From Min'].default_value = a; m_.inputs['From Max'].default_value = b
L_ = nt.links.new
L_(geo.outputs['Normal'], vn.inputs[0]); L_(geo.outputs['Position'], vp.inputs[0])
L_(vn.outputs[0], sn.inputs[0]); L_(vp.outputs[0], sp_.inputs[0])
L_(sn.outputs['X'], mx.inputs['Value']); L_(sn.outputs['Y'], my.inputs['Value']); L_(sp_.outputs['Z'], mz.inputs['Value'])
L_(mx.outputs[0], cm.inputs['X']); L_(my.outputs[0], cm.inputs['Y']); L_(mz.outputs[0], cm.inputs['Z'])
L_(cm.outputs[0], e_.inputs['Color']); L_(e_.outputs[0], o_.inputs[0])
hold = {}
for ob in sc.objects:
    if ob.type == 'MESH':
        hold[ob.name] = ob.is_holdout
        ob.data.materials.clear(); ob.data.materials.append(gm)
sc.view_settings.view_transform = 'Raw' if 'Raw' in [v.identifier for v in type(sc.view_settings).bl_rna.properties['view_transform'].enum_items] else 'Standard'
sc.render.image_settings.color_depth = '16'
sc.cycles.samples = 1; sc.render.filter_size = .01
for o in [o for o in sc.objects if o.type == 'LIGHT']: o.hide_render = True
world.node_tree.nodes['Background'].inputs['Strength'].default_value = 0
sc.render.filepath = out + '-geo.png'; bpy.ops.render.render(write_still=True)

# part ids: each face of the hand belongs to the part (palm, thumb, index … pinky) with the most skin weight;
# flat colours (R = part index * 40), no antialiasing
PARTS = ['wrist', 'thumb', 'index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']
def part_of(gname):
    if gname == 'wrist' or gname.endswith('metacarpal') and not gname.startswith('thumb'): return 0
    for k_, p_ in enumerate(PARTS[1:], 1):
        if gname.startswith(p_): return k_
    return 0
gidx = {g.index: part_of(g.name) for g in mesh.vertex_groups}
vpart = []
for v in mesh.data.vertices:
    acc = [0] * 6
    for ge in v.groups: acc[gidx.get(ge.group, 0)] += ge.weight
    vpart.append(acc)
mats = []
for k_ in range(6):
    m_ = bpy.data.materials.new(f'id{k_}'); m_.use_nodes = True; t_ = m_.node_tree; t_.nodes.clear()
    oo_ = t_.nodes.new('ShaderNodeOutputMaterial'); ee_ = t_.nodes.new('ShaderNodeEmission')
    ee_.inputs['Color'].default_value = ((k_ + 1) * 40 / 255, 0, 0, 1); t_.links.new(ee_.outputs[0], oo_.inputs[0]); mats.append(m_)
mesh.data.materials.clear()
for m_ in mats: mesh.data.materials.append(m_)
for poly in mesh.data.polygons:
    acc = [sum(vpart[vi][k_] for vi in poly.vertices) for k_ in range(6)]
    poly.material_index = max(range(6), key=lambda k_: acc[k_])
pm = bpy.data.materials.new('idp'); pm.use_nodes = True; t_ = pm.node_tree; t_.nodes.clear()
oo_ = t_.nodes.new('ShaderNodeOutputMaterial'); ee_ = t_.nodes.new('ShaderNodeEmission'); ee_.inputs['Color'].default_value = (250 / 255, 0, 0, 1); t_.links.new(ee_.outputs[0], oo_.inputs[0])
for ob in sc.objects:
    if ob.type == 'MESH' and ob is not mesh: ob.data.materials.clear(); ob.data.materials.append(pm); ob.is_holdout = False
sc.render.image_settings.color_depth = '8'
sc.render.filepath = out + '-id.png'; bpy.ops.render.render(write_still=True)


# the 2D points
bpy.context.view_layer.update()
W, Hh = job['size']; pts = {}
for name, spec in job.get('points', {}).items():
    pb = arm.pose.bones[spec[0]]
    t = spec[1]
    if t == 'head': p = pb.head
    elif t == 'tail': p = pb.tail
    else: p = pb.head.lerp(pb.tail, t)
    v = world_to_camera_view(sc, cam, arm.matrix_world @ p)
    pts[name] = [v.x * W, (1 - v.y) * Hh, v.z]
for k_, pr in enumerate(job.get('props', [])):
    v = world_to_camera_view(sc, cam, Vector(pr['at'])); pts[f'prop{k_}'] = [v.x * W, (1 - v.y) * Hh, v.z]
json.dump({'size': job['size'], 'ortho': job['ortho'], 'points': pts}, open(out + '-pts.json', 'w'), indent=1)
print('done', out)
