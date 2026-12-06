#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Davina-v2.glb -> davina_v2.glb: ТОЛЬКО ретаргет 4 клипов (parado/andar/
correr/pular) с fiona.glb. Геометрия, скелет, текстуры и материалы v2
НЕ ТРОГАЮТСЯ (пользователь собрал модель в Blender без сжатия — она идёт
в игру как есть; Body уже заскинён, одежда doubleSided).

Новые accessor'ы/буферы анимации дописываются В КОНЕЦ исходного бинарника.
Rest-скелет не двигается; дельты ротаций гасятся DAMP по «женственным»
костям (как в v2-пайплайне); пальцам запекается расслабленный курс."""
import json, struct, os
import numpy as np

SRC = '/home/z/my-project/upload/Davina-v2.glb'
FIONA = '/home/z/my-project/scripts/assets/people/fiona.glb'
OUT = '/home/z/my-project/scripts/v32/assets_people/davina_v2.glb'
CLIPS = ['parado', 'andar', 'correr', 'pular']

BONE_MAP = {
    'Quadril': 'J_Bip_C_Hips', 'Coluna': 'J_Bip_C_Spine', 'Peito': 'J_Bip_C_Chest',
    'Pescoco': 'J_Bip_C_Neck', 'Cabeca': 'J_Bip_C_Head',
    'Ombro_E': 'J_Bip_L_Shoulder', 'Braco_E': 'J_Bip_L_UpperArm',
    'Antebraco_E': 'J_Bip_L_LowerArm', 'Mao_E': 'J_Bip_L_Hand',
    'Ombro_D': 'J_Bip_R_Shoulder', 'Braco_D': 'J_Bip_R_UpperArm',
    'Antebraco_D': 'J_Bip_R_LowerArm', 'Mao_D': 'J_Bip_R_Hand',
    'Coxa_E': 'J_Bip_L_UpperLeg', 'Canela_E': 'J_Bip_L_LowerLeg', 'Pe_E': 'J_Bip_L_Foot',
    'Coxa_D': 'J_Bip_R_UpperLeg', 'Canela_D': 'J_Bip_R_LowerLeg', 'Pe_D': 'J_Bip_R_Foot',
}
DAMP = {
    'J_Bip_C_Spine': 0.60,
    'J_Bip_C_Chest': 0.35,
    'J_Bip_C_UpperChest': 0.65,
    'J_Bip_C_Neck': 0.80,
    'J_Bip_C_Head': 1.00,
    'J_Bip_L_Shoulder': 0.30, 'J_Bip_R_Shoulder': 0.30,
    'J_Bip_L_Hand': 0.60, 'J_Bip_R_Hand': 0.60,
    'J_Bip_L_Foot': 0.85, 'J_Bip_R_Foot': 0.85,
}
def damp_for(dnm):
    return DAMP.get(dnm, 1.0)

def load(path):
    d = open(path, 'rb').read()
    off = 12; js = None; binb = b''
    L = struct.unpack('<I', d[8:12])[0]
    while off < L:
        clen, ct = struct.unpack('<I4s', d[off:off+8])
        if ct == b'JSON': js = json.loads(d[off+8:off+8+clen].decode())
        elif ct == b'BIN\x00': binb = d[off+8:off+8+clen]
        off += 8 + clen
    return js, binb

def qmul(a, b):
    ax, ay, az, aw = a; bx, by, bz, bw = b
    return np.array([aw*bx+ax*bw+ay*bz-az*by, aw*by-ax*bz+ay*bw+az*bx,
                     aw*bz+ax*by-ay*bx+az*bw, aw*bw-ax*bx-ay*by-az*bz])

def qinv(a):
    x, y, z, w = a
    return np.array([-x, -y, -z, w])

def qmat(q):
    x, y, z, w = q
    return np.array([
      [1-2*(y*y+z*z), 2*(x*y-z*w),   2*(x*z+y*w)],
      [2*(x*y+z*w),   1-2*(x*x+z*z), 2*(y*z-x*w)],
      [2*(x*z-y*w),   2*(y*z+x*w),   1-2*(x*x+y*y)]])

def slerp_id(q, f):
    q = np.array(q, dtype=float)
    if q[3] < 0: q = -q
    n = np.linalg.norm(q)
    if n < 1e-9: return np.array([0., 0., 0., 1.])
    q = q/n
    w = max(-1.0, min(1.0, float(q[3])))
    ang = 2*np.arccos(w)
    if ang < 1e-6: return np.array([0., 0., 0., 1.])
    v = q[:3]/max(np.linalg.norm(q[:3]), 1e-9)
    half = ang*f
    return np.concatenate([v*np.sin(half), [np.cos(half)]])

def acc_data(js, binb, idx):
    """Читатель accessor с поддержкой byteStride."""
    a = js['accessors'][idx]
    bv = js['bufferViews'][a['bufferView']]
    base = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    comps = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    csize = {5126: 4, 5123: 2, 5125: 4, 5121: 1}[a['componentType']]
    stride = bv.get('byteStride') or comps * csize
    dt = {5126: np.float32, 5123: np.uint16, 5125: np.uint32,
          5121: np.uint8}[a['componentType']]
    out = np.zeros((a['count'], comps), dtype=np.float64)
    for i in range(a['count']):
        out[i] = np.frombuffer(binb, dtype=dt, count=comps, offset=base + i*stride)
    return out

def parents_map(js):
    par = {}
    for i, n in enumerate(js['nodes']):
        for c in n.get('children', []): par[c] = i
    return par

def chain_to_root(par, i):
    out = []
    while i is not None:
        out.append(i); i = par.get(i)
    return out[::-1]

def world_rot_chain(js, par, idx):
    R = np.array([0., 0., 0., 1.])
    for j in chain_to_root(par, idx):
        R = qmul(R, np.array(js['nodes'][j].get('rotation', [0., 0., 0., 1.]), dtype=float))
    return R

def world_pos_static(js, par, idx):
    P = np.zeros(3); R = np.array([0., 0., 0., 1.])
    for j in chain_to_root(par, idx):
        P = P + qmat(R) @ np.array(js['nodes'][j].get('translation', [0., 0., 0.]), dtype=float)
        R = qmul(R, np.array(js['nodes'][j].get('rotation', [0., 0., 0., 1.]), dtype=float))
    return P

# ---------------- 1. fiona ----------------
fjs, fbin = load(FIONA)
fpar = parents_map(fjs)
fname2idx = {n.get('name', '?'): i for i, n in enumerate(fjs['nodes'])}

def fiona_clip_tracks(clip):
    tracks = {}
    for ch in clip['channels']:
        tgt = ch['target']['node']
        smp = clip['samplers'][ch['sampler']]
        times = acc_data(fjs, fbin, smp['input'])[:, 0]
        vals = acc_data(fjs, fbin, smp['output'])
        if smp.get('interpolation', 'LINEAR') == 'CUBICSPLINE':
            vals = vals[1::3]
        tracks.setdefault(tgt, {})[ch['target']['path']] = (times, vals)
    return tracks

def sample_quat(times, vals, t):
    i = int(np.searchsorted(times, t))
    if i <= 0: return vals[0].astype(float)
    if i >= len(times): return vals[-1].astype(float)
    a = vals[i-1].astype(float); b = vals[i].astype(float)
    t0, t1 = times[i-1], times[i]
    f = 0.0 if t1 <= t0 else (t - t0)/(t1 - t0)
    if float(a @ b) < 0: b = -b
    q = a*(1-f) + b*f
    n = np.linalg.norm(q)
    return q/n if n > 1e-9 else a

def fiona_local_rot(tracks, node, t):
    tr = tracks.get(node)
    if tr and 'rotation' in tr:
        return sample_quat(tr['rotation'][0], tr['rotation'][1], t)
    return np.array(fjs['nodes'][node].get('rotation', [0., 0., 0., 1.]), dtype=float)

def fiona_world_rot(tracks, node, t):
    R = np.array([0., 0., 0., 1.])
    for j in chain_to_root(fpar, node):
        R = qmul(R, fiona_local_rot(tracks, j, t))
    return R

def fiona_local_tr(tracks, node, t):
    tr = tracks.get(node)
    if tr and 'translation' in tr:
        times, vals = tr['translation']
        i = int(np.searchsorted(times, t)); i = max(1, min(i, len(times)-1))
        t0, t1 = times[i-1], times[i]
        f = 0.0 if t1 <= t0 else (t-t0)/(t1-t0)
        return vals[i-1].astype(float)*(1-f) + vals[i].astype(float)*f
    return np.array(fjs['nodes'][node].get('translation', [0., 0., 0.]), dtype=float)

def fiona_world_pos(tracks, node, t):
    P = np.zeros(3); R = np.array([0., 0., 0., 1.])
    for j in chain_to_root(fpar, node):
        P = P + qmat(R) @ fiona_local_tr(tracks, j, t)
        R = qmul(R, fiona_local_rot(tracks, j, t))
    return P

T0 = 0.0
parado_tracks = fiona_clip_tracks(next(a for a in fjs['animations'] if a.get('name') == 'parado'))

# ---------------- 2. davina v2 ----------------
djs, dbin = load(SRC)
dpar = parents_map(djs)
dname2idx = {n.get('name', '?'): i for i, n in enumerate(djs['nodes'])}

davina_hips_idx = dname2idx['J_Bip_C_Hips']
hips_bind = world_pos_static(djs, dpar, davina_hips_idx)
fiona_hips_rest_tr = np.array(fjs['nodes'][fname2idx['Quadril']].get('translation', [0., 0., 0.]), dtype=float)
s_scale = hips_bind[1] / fiona_hips_rest_tr[1] if fiona_hips_rest_tr[1] > 1e-6 else 1.0
print(f"hips: davina y={hips_bind[1]:.3f} fiona y={fiona_hips_rest_tr[1]:.3f} scale={s_scale:.3f}")

def davina_dir_bind(node):
    nm_ = djs['nodes'][node].get('name', '')
    kids = djs['nodes'][node].get('children', [])
    if 'Head' in nm_:
        return qmat(world_rot_chain(djs, dpar, node)) @ np.array([0., 1., 0.])
    if kids:
        d = world_pos_static(djs, dpar, kids[0]) - world_pos_static(djs, dpar, node)
        n = np.linalg.norm(d)
        if n > 1e-9: return d/n
    if 'Foot' in nm_:
        return qmat(world_rot_chain(djs, dpar, node)) @ np.array([0., 0., 1.])
    return qmat(world_rot_chain(djs, dpar, node)) @ np.array([0., 1., 0.])

def quat_between(a, b):
    a = a/np.linalg.norm(a); b = b/np.linalg.norm(b)
    d = float(a @ b)
    if d > 1 - 1e-9: return np.array([0., 0., 0., 1.])
    if d < -1 + 1e-9:
        ax = np.cross(a, [1, 0, 0])
        if np.linalg.norm(ax) < 1e-6: ax = np.cross(a, [0, 0, 1])
        ax /= np.linalg.norm(ax)
        return np.array([ax[0], ax[1], ax[2], 0.])
    ax = np.cross(a, b); w = 1 + d
    q = np.array([ax[0], ax[1], ax[2], w])
    return q/np.linalg.norm(q)

def fiona_bone_dir(node, t):
    kids = fjs['nodes'][node].get('children', [])
    p = fiona_world_pos(parado_tracks, node, t)
    if kids:
        d = fiona_world_pos(parado_tracks, kids[0], t) - p
        n = np.linalg.norm(d)
        if n > 1e-9: return d/n
    nm_ = fjs['nodes'][node].get('name', '')
    if nm_.startswith('Mao'):
        pp = fiona_world_pos(parado_tracks, fpar.get(node), t)
        d = p - pp
        if np.linalg.norm(d) > 1e-9: return d/np.linalg.norm(d)
    if nm_.startswith('Pe_'):
        return qmat(fiona_world_rot(parado_tracks, node, t)) @ np.array([0., 0., 1.])
    return qmat(fiona_world_rot(parado_tracks, node, t)) @ np.array([0., 1., 0.])

mapped = []
SRC_MAP = {}
for fnm, dnm in BONE_MAP.items():
    di = dname2idx[dnm]
    SRC_MAP[di] = fname2idx[fnm]
    mapped.append(di)
UC_IDX = dname2idx['J_Bip_C_UpperChest']
if UC_IDX not in SRC_MAP:
    SRC_MAP[UC_IDX] = fname2idx['Peito']
    mapped.append(UC_IDX)
mapped.sort(key=lambda i: len(chain_to_root(dpar, i)))

ASW = {}
for di in mapped:
    fi = SRC_MAP[di]
    ASW[di] = quat_between(davina_dir_bind(di), fiona_bone_dir(fi, T0))

# пальцы: расслабленный курс (сгиб к ладони; ладонь в VRM T-позе — вниз)
CURL_ANG = {'Thumb': (12, 15, 10), 'Index': (30, 32, 20), 'Middle': (33, 35, 22),
            'Ring': (30, 32, 20), 'Little': (25, 28, 18)}
def aa_quat(axis, ang):
    axis = np.asarray(axis, dtype=float)
    axis = axis/np.linalg.norm(axis)
    h = ang/2
    return np.array([axis[0]*np.sin(h), axis[1]*np.sin(h), axis[2]*np.sin(h), np.cos(h)])

FINGER_CURL = {}
PALM_REF = np.array([0., -1., 0.])
for side in ('L', 'R'):
    for f in ('Thumb', 'Index', 'Middle', 'Ring', 'Little'):
        prev = None
        for j in (1, 2, 3):
            bi = dname2idx[f'J_Bip_{side}_{f}{j}']
            p0 = world_pos_static(djs, dpar, bi)
            kids = djs['nodes'][bi].get('children', [])
            if kids:
                p1 = world_pos_static(djs, dpar, kids[0])
            elif prev is not None:
                p1 = p0 + (p0 - prev)
            else:
                p1 = p0 + np.array([0., 1., 0.])
            d = p1 - p0
            n = np.linalg.norm(d)
            d = d/n if n > 1e-9 else np.array([0., 1., 0.])
            ax = np.cross(d, PALM_REF)
            if np.linalg.norm(ax) < 1e-6: ax = np.array([1., 0., 0.])
            C = aa_quat(ax, np.radians(CURL_ANG[f][j-1]))
            Wpar = world_rot_chain(djs, dpar, dpar.get(bi))
            q_lb = np.array(djs['nodes'][bi].get('rotation', [0., 0., 0., 1.]), dtype=float)
            q_loc = qmul(qmul(qinv(Wpar), C), qmul(Wpar, q_lb))
            nq = np.linalg.norm(q_loc)
            FINGER_CURL[bi] = (q_loc/nq if nq > 1e-9 else q_lb).astype(np.float32)
            prev = p0
print(f"пальцевых каналов: {len(FINGER_CURL)}")

def build_anim(clip_name):
    clip = next(a for a in fjs['animations'] if a.get('name') == clip_name)
    tracks = fiona_clip_tracks(clip)
    master = max(tracks.values(), key=lambda d: len(next(iter(d.values()))[0]))
    times = next(iter(master.values()))[0]
    n_keys = len(times)
    Dv = {}
    for di in mapped:
        fi = SRC_MAP[di]
        Wv = fiona_world_rot(parado_tracks, fi, T0)
        Dv[di] = [qmul(fiona_world_rot(tracks, fi, float(times[k])), qinv(Wv))
                  for k in range(n_keys)]
    Wnew = {}
    Wloc = {}
    for di in mapped:
        dnm = djs['nodes'][di]['name']
        pi = dpar.get(di)
        Wb = world_rot_chain(djs, dpar, di)
        Wp_list = Wnew.get(pi)
        Wp_static = None if Wp_list is not None else world_rot_chain(djs, dpar, pi)
        dmp = damp_for(dnm)
        Ws, Wl = [], []
        for k in range(n_keys):
            d = Dv[di][k]
            if dmp != 1.0: d = slerp_id(d, dmp)
            w = qmul(qmul(d, ASW[di]), Wb)
            Wp = Wp_list[k] if Wp_list is not None else Wp_static
            Ws.append(w)
            Wl.append(qmul(qinv(Wp), w))
        Wnew[di] = Ws
        Wloc[di] = np.array(Wl, dtype=np.float32)
    fh = fname2idx['Quadril']
    hips_delta = [fiona_world_pos(tracks, fh, float(times[k])) -
                  fiona_world_pos(parado_tracks, fh, T0) for k in range(n_keys)]
    out_rots = {di: Wloc[di] for di in mapped}
    pi_h = dpar.get(davina_hips_idx)
    pp_h = world_pos_static(djs, dpar, pi_h)
    Rp_h = qinv(world_rot_chain(djs, dpar, pi_h))
    Jb_h = world_pos_static(djs, dpar, davina_hips_idx)
    out_trs = {davina_hips_idx: np.array(
        [qmat(Rp_h) @ (Jb_h + hips_delta[k]*s_scale - pp_h) for k in range(n_keys)],
        dtype=np.float32)}
    return times.astype(np.float32), out_rots, out_trs, mapped[:]

# ---------------- 3. append-mode сборка ----------------
# исходный бинарник не пересобирается: новые данные дописываются в конец
bin_parts = [dbin]
cur = len(dbin)
if cur % 4:
    pad = 4 - cur % 4
    bin_parts.append(b'\x00'*pad); cur += pad

def append_blob(data, target=None):
    global cur
    if cur % 4:
        pad = 4 - cur % 4
        bin_parts.append(b'\x00'*pad); cur += pad
    nb = {'buffer': 0, 'byteOffset': cur, 'byteLength': len(data)}
    if target: nb['target'] = target
    djs['bufferViews'].append(nb)
    bin_parts.append(data); cur += len(data)
    return len(djs['bufferViews']) - 1

def add_accessor(data, comp_type, count, arr_type):
    bv = append_blob(np.ascontiguousarray(data).tobytes(), target=34962)
    a = {'bufferView': bv, 'componentType': comp_type, 'count': count, 'type': arr_type}
    djs['accessors'].append(a)
    return len(djs['accessors']) - 1

new_anims = []
for cname in CLIPS:
    times, out_rots, out_trs, nodes_order = build_anim(cname)
    t_acc = add_accessor(times.reshape(-1, 1), 5126, len(times), 'SCALAR')
    samplers, channels = [], []
    for di in nodes_order:
        sidx = len(samplers)
        o_acc = add_accessor(out_rots[di], 5126, len(out_rots[di]), 'VEC4')
        samplers.append({'input': t_acc, 'output': o_acc, 'interpolation': 'LINEAR'})
        channels.append({'sampler': sidx, 'target': {'node': di, 'path': 'rotation'}})
        if di in out_trs:
            sidx = len(samplers)
            o_acc = add_accessor(out_trs[di], 5126, len(out_trs[di]), 'VEC3')
            samplers.append({'input': t_acc, 'output': o_acc, 'interpolation': 'LINEAR'})
            channels.append({'sampler': sidx, 'target': {'node': di, 'path': 'translation'}})
    n_keys = len(times)
    for bi, q_loc in FINGER_CURL.items():
        sidx = len(samplers)
        quats = np.tile(q_loc.astype(np.float32), (n_keys, 1))
        o_acc = add_accessor(quats, 5126, n_keys, 'VEC4')
        samplers.append({'input': t_acc, 'output': o_acc, 'interpolation': 'LINEAR'})
        channels.append({'sampler': sidx, 'target': {'node': bi, 'path': 'rotation'}})
    new_anims.append({'channels': channels, 'name': cname, 'samplers': samplers})
    print(f"clip {cname}: keys={len(times)} channels={len(channels)}")

djs['animations'] = new_anims
djs['buffers'][0]['byteLength'] = cur

# ---------------- 4. запись ----------------
binb = b''.join(bin_parts)
while len(binb) % 4: binb += b'\x00'
jstr = json.dumps(djs, separators=(',', ':')).encode('utf-8')
while len(jstr) % 4: jstr += b' '
total = 12 + 8 + len(jstr) + 8 + len(binb)
out = b'glTF' + struct.pack('<II', 2, total)
out += struct.pack('<II', len(jstr), 0x4E4F534A) + jstr
out += struct.pack('<II', len(binb), 0x004E4942) + binb

os.makedirs(os.path.dirname(OUT), exist_ok=True)
open(OUT, 'wb').write(out)
print(f"\nOK -> {OUT}: {len(out)/1024/1024:.2f} MB (исходник {os.path.getsize(SRC)/1024/1024:.2f} MB)")
