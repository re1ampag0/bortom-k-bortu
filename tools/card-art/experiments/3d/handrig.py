"""Pose the WebXR generic hand (MIT, @webxr-input-profiles/assets) by joint angles, then render it the way an
illustrator draws from a wooden manikin: three flat tones (light / half / shadow), an outline (Freestyle) and a mask.

Used inside Blender's Python (pip package bpy).  Everything is in the hand's rest space, metres.
Posing: each finger is a chain metacarpal -> proximal -> intermediate -> distal -> tip.  A pose gives, per finger,
the flexion of the 3 joints (MCP, PIP, DIP) in degrees, a spread (abduction) at the MCP, and for the thumb a
rotation at the CMC joint as well.  The bones are unparented in the import, so the chain transforms are composed
here and written into pose_bone.matrix (armature space)."""
import bpy, math
from mathutils import Vector, Matrix

FINGERS = ['index-finger', 'middle-finger', 'ring-finger', 'pinky-finger']
SEG = ['metacarpal', 'phalanx-proximal', 'phalanx-intermediate', 'phalanx-distal', 'tip']
TSEG = ['metacarpal', 'phalanx-proximal', 'phalanx-distal', 'tip']


def load_hand(path):
    bpy.ops.import_scene.gltf(filepath=path)
    arm = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
    mesh = next(o for o in bpy.data.objects if o.type == 'MESH' and o.name.endswith('handMeshNode'))
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o is not mesh: bpy.data.objects.remove(o)
    return arm, mesh


def rot_about(pivot, axis, deg):
    return Matrix.Translation(pivot) @ Matrix.Rotation(math.radians(deg), 4, axis.normalized()) @ Matrix.Translation(-pivot)


def frames(arm):
    """The hand's rest frame: x across the palm (index -> pinky), y along the fingers, z out of the back of the hand
    (flexion curls the fingers towards -z)."""
    B = arm.data.bones
    w = B['wrist'].head_local
    ip, pp = B['index-finger-phalanx-proximal'].head_local, B['pinky-finger-phalanx-proximal'].head_local
    mp = B['middle-finger-phalanx-proximal'].head_local
    y = (mp - w).normalized()
    x = (pp - ip); x = (x - y * x.dot(y)).normalized()
    z = x.cross(y)
    return w, x, y, z


def joint_axes(path):
    """Per joint (WebXR convention, from the GLB's node rotations): x = the flexion axis, y = dorsal (out of the back
    of the finger), z = back along the bone (the bone points to -z).  Converted to Blender's armature space."""
    import json, struct
    b = open(path, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; js = json.loads(b[20:20 + n])
    from mathutils import Quaternion
    out = {}
    for nd in js['nodes']:
        if 'rotation' not in nd: continue
        x, y, z, w = nd['rotation']; q = Quaternion((w, x, y, z))
        cv = lambda v: Vector((v[0], -v[2], v[1]))
        out[nd['name']] = tuple(cv(q @ Vector(a)) for a in ((1, 0, 0), (0, 1, 0), (0, 0, 1)))
    return out


def pose_hand(arm, pose, axes, flip=1):  # noqa
    """pose = { 'index-finger': {'flex': [mcp, pip, dip], 'spread': deg, 'twist': deg}, …,
    'thumb': {'cmc': [flex, abd, twist], 'flex': [mcp, ip]}, 'wrist': [flex, dev] }.
    Positive flex curls towards the palm (flip=-1 if a hand turns out the other way)."""
    B = arm.data.bones
    w, X, Y, Z = frames(arm)
    if Z.dot(axes['middle-finger-metacarpal'][1]) < 0: Z = -Z; X = Y.cross(Z)   # Z = out of the back of the hand
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='POSE')
    PB = arm.pose.bones
    wr = pose.get('wrist', [0, 0])
    ax0 = axes['wrist']
    Tw = rot_about(w, ax0[0], flip * wr[0]) @ rot_about(w, ax0[1], wr[1])
    PB['wrist'].matrix = Tw @ B['wrist'].matrix_local
    chains = [(fn, [f'{fn}-{s}' for s in SEG], 3) for fn in FINGERS] + [('thumb', [f'thumb-{s}' for s in TSEG], 2)]
    for fn, names, nj in chains:
        p = pose.get(fn, {})
        T = Tw
        if fn == 'thumb':
            c = p.get('cmc', [0, 0, 0]); j = B[names[0]].head_local; a = axes[names[0]]
            T = T @ rot_about(j, a[0], flip * c[0]) @ rot_about(j, a[1], c[1]) @ rot_about(j, a[2], c[2])
            fl = [None] + list(p.get('flex', [0, 0])); first = 1
        else:
            fl = [None] + list(p.get('flex', [0, 0, 0])); first = 1
        PB[names[0]].matrix = T @ B[names[0]].matrix_local
        for k in range(1, len(names)):
            j = B[names[k]].head_local; a = axes[names[k]]
            if k <= nj:
                M = rot_about(j, a[0], flip * fl[k])
                if k == 1 and fn != 'thumb':
                    M = M @ rot_about(j, a[1], p.get('spread', 0)) @ rot_about(j, a[2], p.get('twist', 0))
                T = T @ M
            PB[names[k]].matrix = T @ B[names[k]].matrix_local
    bpy.context.view_layer.update()
    bpy.ops.object.mode_set(mode='OBJECT')
    return dict(w=w, X=X, Y=Y, Z=Z)


def joint_world(arm, name, tail=False):
    pb = arm.pose.bones[name]
    return arm.matrix_world @ (pb.tail if tail else pb.head)


def get_path(pose, path):
    o = pose
    for k in path[:-1]: o = o.setdefault(k, {} if not isinstance(k, int) else [])
    return o, path[-1]


def solve_touch(arm, pose, axes, flip, goals, params, iters=60):
    """A tiny IK: coordinate descent over pose numbers so that pairs of joints meet.
    goals: [[boneA, boneB, distance_m], …]; params: [[path…, lo, hi], …] where path is e.g. ['thumb', 'cmc', 0]."""
    import copy
    pose = copy.deepcopy(pose)
    def setp(p, v):
        o = pose
        for k in p[:-1]:
            if isinstance(k, str): o = o.setdefault(k, {})
            else: o = o[k]
        o[p[-1]] = v
    def getp(p):
        o = pose
        for k in p: o = o[k]
        return o
    def cost():
        pose_hand(arm, pose, axes, flip)
        PB = arm.pose.bones; c = 0
        for a, b, d in goals: c += ((PB[a].head - PB[b].head).length - d) ** 2
        return c
    step = 16.0; best = cost()
    for it in range(iters):
        improved = False
        for p in params:
            path, lo, hi = p[:-2], p[-2], p[-1]
            v = getp(path)
            for dv in (step, -step):
                nv = min(hi, max(lo, v + dv)); setp(path, nv); c = cost()
                if c < best - 1e-12: best = c; v = nv; improved = True; break
                setp(path, v)
        if not improved:
            step /= 2
            if step < .25: break
    pose_hand(arm, pose, axes, flip)
    return pose, best ** .5
