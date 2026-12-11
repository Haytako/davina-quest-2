#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""BAKE v43 — НАСТОЯЩАЯ ЗАШИВКА ОДЕЖДЫ (запечь в davina_v2.glb).

Диагноз 2026-12-11 (кадры ходьбы, 4 ракурса x 4 фазы, скрытие по маскам):
  «Рваная одежда» — это НЕ швы между мешами (скан границ: подол/штаны
  перекрываются на 20 см, щелей нет) и НЕ ленты (скрытие не убрало
  артефакт) и НЕ кожа (скрытие тела не убрало). Виновник — ТОНКАЯ ТЁМНАЯ
  ОТДЕЛКА В САМОМ Tops_01_CLOTH (линия груди, зигзаг кармана, шов рукава):
  эти вершины лежат в 1-3 мм от ткани, но имеют ДРУГИЕ веса -> при шаге
  отстают от поверхности и торчат тёмными рваными зигзагами. Артефакт
  ЕСТЬ В ИСХОДНОЙ МОДЕЛИ (проверено на davina_v2.glb без правок).

Что запекается (поверх всех фиксов v42):
  A. TRIM-КЛЕЙ: вершина, лежащая ближе 6 мм к другой части ТОЙ ЖЕ ткани
     (не соседняя по треугольнику) и с другим весом — получает вес той
     поверхности. Отстать физически не может.
  B. КЛЕЙ ЛЕНТ/ХВОСТА: ленты Onepiece_00_01/02/03 и хвост — вес ближайшей
     вершины Tops/Bottoms/Body/Shoes в радиусе 12 мм (лента сидит как
     пришитая, без жёсткой границы «грудь-нога», которая тянулась).
  C. dpExtendHem в геометрию: подол +2,5 см вниз прямо в файле;
     в davina_proc.js рантайм-вызов теперь под флагом DPBAKED.
  D. Всё из v42: правила весов, ленты на свою ногу, мосты -> родитель,
     сварка кластеров. Маркер asset.extras.dpBake = 43.
"""
import json, re, struct, math, sys
import numpy as np
from collections import defaultdict

SRC = "/home/z/my-project/scripts/v32/assets_people/davina_v2.glb"
DST = "/home/z/my-project/scripts/v32/assets_people/davina_v2_fixed.glb"

raw = open(SRC, "rb").read()
magic, ver, total = struct.unpack_from("<III", raw, 0)
assert magic == 0x46546C67, "не GLB"
off = 12; chunks = {}
while off < total:
    clen, ctype = struct.unpack_from("<II", raw, off)
    chunks[ctype] = raw[off+8:off+8+clen]
    off += 8 + clen
j = json.loads(chunks[0x4E4F534A].decode("utf-8"))
binbuf = bytearray(chunks[0x004E4942])

COMP = {5120:("b",1),5121:("B",1),5122:("h",2),5123:("H",2),5125:("I",4),5126:("f",4)}
NCOMP = {"SCALAR":1,"VEC2":2,"VEC3":3,"VEC4":4,"MAT4":16}

def acc_arr(idx):
    a = j["accessors"][idx]; bv = j["bufferViews"][a["bufferView"]]
    ct, cs = COMP[a["componentType"]]; n = NCOMP[a["type"]]
    base = bv.get("byteOffset",0) + a.get("byteOffset",0)
    cnt = a["count"]
    dt = np.dtype("<u4" if a["componentType"]==5125 else
                  "<u2" if a["componentType"]==5123 else
                  "<u1" if a["componentType"]==5121 else
                  "<i2" if a["componentType"]==5122 else
                  "<i1" if a["componentType"]==5120 else "<f4")
    arr = np.frombuffer(binbuf, dtype=dt, count=cnt*n, offset=base).reshape(cnt,n).copy()
    norm = a.get("normalized", False)
    if norm and a["componentType"]==5121: arr = arr.astype(np.float64)/255.0
    elif norm and a["componentType"]==5122: arr = arr.astype(np.float64)/32767.0
    return arr, a, bv, base, dt, n, norm, ct

def write_acc(arr01, a, bv, base, dt, n, norm):
    out = arr01.astype(np.float64)
    if norm and a["componentType"]==5121: out = np.clip(np.rint(out*255.0),0,255)
    elif norm and a["componentType"]==5122: out = np.clip(np.rint(out*32767.0),-32768,32767)
    data = out.astype(dt).tobytes()
    binbuf[base:base+len(data)] = data

def node_world(idx):
    n = j["nodes"][idx]
    if "matrix" in n:
        return np.array(n["matrix"],dtype=np.float64).reshape(4,4).T
    M = np.eye(4)
    if "translation" in n: M[:3,3] = n["translation"]
    if "rotation" in n:
        x,y,z,w = n["rotation"]
        R = np.eye(4)
        R[:3,:3] = np.array([
            [1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)],
            [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)],
            [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]])
        M = M @ R
    if "scale" in n: M[:3,:3] *= np.diag(n["scale"])
    return M
parent_of = {}
for i,n in enumerate(j["nodes"]):
    for c in n.get("children",[]): parent_of[c] = i
def world_up(idx):
    stack=[]; cur=idx
    while cur is not None: stack.append(cur); cur = parent_of.get(cur)
    M = np.eye(4)
    for k in reversed(stack): M = M @ node_world(k)
    return M

skin = j["skins"][0]
joints = skin["joints"]
bn = [j["nodes"][k].get("name","") for k in joints]
pw = {name: world_up(k)[0,3] for name,k in zip(bn,joints)}
lPlus_lower = pw.get("J_Bip_L_LowerLeg",0) > pw.get("J_Bip_R_LowerLeg",1)
print("костей:", len(bn), "| lPlus:", lPlus_lower)

targets = []
for ni,n in enumerate(j["nodes"]):
    if "mesh" not in n or "skin" not in n: continue
    mesh = j["meshes"][n["mesh"]]
    for pi,prim in enumerate(mesh["primitives"]):
        mat = j["materials"][prim["material"]].get("name","")
        if "CLOTH" in mat or "SKIN" in mat: targets.append((ni, n["mesh"], pi, mat))
print("примитивов (одежда+кожа):", len(targets))

def fb_idx(side, fb_side):
    for k,nm in enumerate(bn):
        m = re.match(r"^J_Bip_([LR])_(.+)$", nm)
        if m and m[1]==side and fb_side in m[2]: return k
    return None
LEG = re.compile(r"UpperLeg|LowerLeg"); FT = re.compile(r"Foot|ToeBase")
def top4(d):
    ent = sorted([x for x in d.items() if x[1] > 1e-9], key=lambda t:-t[1])[:4]
    s2 = sum(v for _,v in ent)
    return [(bn.index(nm), v/s2) for nm,v in ent]

cache = {}
for (ni, mi, pi, mat) in targets:
    key = (mi, pi)
    if key in cache: continue
    prim = j["meshes"][mi]["primitives"][pi]
    parr,_,_,_,_,_,_,_ = acc_arr(prim["attributes"]["POSITION"])
    warr,aW,bvW,baseW,dtW,nW,normW,ctW = acc_arr(prim["attributes"]["WEIGHTS_0"])
    jarr,aJ,bvJ,baseJ,dtJ,nJ,normJ,ctJ = acc_arr(prim["attributes"]["JOINTS_0"])
    iarr = acc_arr(prim["indices"])[0].astype(np.int64).ravel() if "indices" in prim else None
    cache[key] = dict(POSITION=parr.astype(np.float64),
                      WEIGHTS=warr.astype(np.float64),
                      JOINTS=jarr.astype(np.int64),
                      IDX=iarr,
                      mat=mat,
                      aW=aW, bvW=bvW, baseW=baseW, dtW=dtW, nW=nW, normW=normW,
                      aJ=aJ, bvJ=bvJ, baseJ=baseJ, dtJ=dtJ, nJ=nJ, normJ=normJ)

def sig(c, vi):
    d = {}
    for k in range(4):
        w = float(c["WEIGHTS"][vi][k]); nm = bn[int(c["JOINTS"][vi][k])]
        if w > 0.02 and nm: d[nm] = d.get(nm,0)+w
    return d
def setsig(c, vi, d):
    t4 = top4(d)
    for k in range(4):
        if k < len(t4): c["JOINTS"][vi][k], c["WEIGHTS"][vi][k] = t4[k]
        else: c["JOINTS"][vi][k], c["WEIGHTS"][vi][k] = 0, 0.0

# ---------- 1) правила весов (как в v42) ----------
def rules_verts(c, mats_for):
    pos = c["POSITION"]; W = c["WEIGHTS"]; J = c["JOINTS"]
    N = len(pos)
    for vi in range(N):
        y = pos[vi][1]
        slots = [(bn[int(J[vi][k])], float(W[vi][k])) for k in range(4) if float(W[vi][k])>0.02]
        ch = False
        for rule in mats_for:
            if rule["yMin"] is not None and y < rule["yMin"]: continue
            if rule["yMax"] is not None and y > rule["yMax"]: continue
            if rule.get("soften"):
                keep = max(0.0, min(1.0, (0.80-y)/0.10)) * 0.45
                legL = sum(w for nm,w in slots if nm.startswith("J_Bip_L_") and LEG.search(nm))
                legR = sum(w for nm,w in slots if nm.startswith("J_Bip_R_") and LEG.search(nm))
                legSum = legL+legR
                if legSum > 0.01:
                    same_side = (pos[vi][0] > 0) == lPlus_lower
                    sideLeg = legL if same_side else legR
                    toHips = (legSum-sideLeg) + sideLeg*(1-keep)
                    out = {}
                    for nm,w in slots:
                        if LEG.search(nm):
                            isSame = nm.startswith("J_Bip_") and (nm.startswith("J_Bip_L_") == lPlus_lower)
                            if isSame: out[nm] = out.get(nm,0)+w*keep
                        else: out[nm] = out.get(nm,0)+w
                    if "J_Bip_C_Hips" in bn:
                        out["J_Bip_C_Hips"] = out.get("J_Bip_C_Hips",0)+toHips
                    t4 = top4(out)
                    slots = [(bn[k],v) for k,v in t4]; ch = True
                continue
            drop = rule["drop"]
            dropW = sum(w for nm,w in slots if drop.search(nm) and w>0)
            if dropW<=0: continue
            keep = [(nm,w) for nm,w in slots if not (drop.search(nm) and w>0)]
            keepSum = sum(w for _,w in keep)
            if keepSum<=0:
                sd = None
                for nm,w in slots:
                    m = re.match(r"^J_Bip_([LR])_", nm)
                    if m and drop.search(nm): sd = m[1]; break
                fb = fb_idx(sd or "L", rule["fbSide"])
                if fb is not None: slots = [(bn[fb],1.0)]; ch = True
                continue
            s = keepSum
            slots = [(nm, w/s) for nm,w in keep]; ch = True
        if ch:
            setsig(c, vi, dict(slots))
    return N

RULESETS = {
  re.compile("Tops_01_CLOTH"): [
    dict(yMin=0.80, yMax=0.99, drop=LEG, fbSide="Hips"),
    dict(yMin=0.55, yMax=0.80, soften=True),
  ],
  re.compile("Bottoms_01_CLOTH"): [
    dict(yMin=0.70, yMax=0.85, drop=LEG, fbSide="Hips"),
    dict(yMin=0.08, yMax=0.42, drop=FT, fbSide="LowerLeg"),
  ],
  re.compile(r"Shoes_.*_CLOTH"): [
    dict(yMin=0.055, yMax=0.135, drop=FT, fbSide="LowerLeg"),
  ],
}
for (ni, mi, pi, mat) in targets:
    c = cache[(mi,pi)]
    rs = []
    for rx, rules in RULESETS.items():
        if rx.search(mat): rs += rules
    if not rs: continue
    n = rules_verts(c, rs)
    print(f"rules: {mat[:40]:42s} вершин {n}")

# ---------- 2) ленты на свою ногу (v40) ----------
iL = bn.index("J_Bip_L_LowerLeg"); iR = bn.index("J_Bip_R_LowerLeg")
uL = bn.index("J_Bip_L_UpperLeg"); uR = bn.index("J_Bip_R_UpperLeg")
for (ni, mi, pi, mat) in targets:
    if not re.search(r"Onepiece_00_CLOTH_0[12]", mat): continue
    c = cache[(mi,pi)]; P = c["POSITION"]
    n = 0
    for vi in range(len(P)):
        y = P[vi][1]
        if y >= 0.69: continue
        L = (P[vi][0] > 0) == lPlus_lower
        idx = (iL if L else iR) if y < 0.45 else (uL if L else uR)
        c["JOINTS"][vi] = [idx,0,0,0]; c["WEIGHTS"][vi] = [1,0,0,0]; n += 1
    print(f"straps-rigid: {mat[:40]:42s} вершин {n}")

# ---------- 3) TRIM-КЛЕЙ (новое v43) ----------
# вершина ближе RGLUE к чужой (не со-треугольной) вершине с другим весом
# -> принимает вес той поверхности.
def build_adj(c):
    tri = c["IDX"]
    adj = defaultdict(set)
    if tri is None: return adj
    for t in range(0, len(tri), 3):
        a,b,cc = int(tri[t]), int(tri[t+1]), int(tri[t+2])
        adj[a].add(b); adj[a].add(cc)
        adj[b].add(a); adj[b].add(cc)
        adj[cc].add(a); adj[cc].add(b)
    return adj

CELL = 0.006
def grid_of(points):
    g = defaultdict(list)
    for k,(x,y,z) in enumerate(points):
        g[(int(math.floor(x/CELL+0.5)), int(math.floor(y/CELL+0.5)), int(math.floor(z/CELL+0.5)))].append(k)
    return g

glued = defaultdict(int)
# 3а. внутри одной ткани: Tops/Bottoms/Shoes — отделка приливает к своей поверхности
for (ni, mi, pi, mat) in targets:
    if not re.search(r"Tops_01_CLOTH|Bottoms_01_CLOTH|Shoes_.*_CLOTH", mat): continue
    c = cache[(mi,pi)]
    P, N = c["POSITION"], len(c["POSITION"])
    adj = build_adj(c)
    g = grid_of(P)
    for vi in range(N):
        x,y,z = P[vi]
        best, bd = None, 1e9
        cx,cy,cz = (int(math.floor(q/CELL+0.5)) for q in (x,y,z))
        for dx in (-1,0,1):
         for dy in (-1,0,1):
          for dz in (-1,0,1):
            for ui in g.get((cx+dx,cy+dy,cz+dz),()):
                if ui in adj.get(vi,()): continue
                d2 = (P[ui][0]-x)**2+(P[ui][1]-y)**2+(P[ui][2]-z)**2
                if d2 < bd: bd, best = d2, ui
        if best is None or bd > 0.006**2: continue
        s1, s2 = sig(c, vi), sig(c, best)
        mism = False
        for kk,vv in s1.items():
            if abs(s2.get(kk,0)-vv) > 0.15: mism=True; break
        if not mism:
            for kk,vv in s2.items():
                if abs(s1.get(kk,0)-vv) > 0.15: mism=True; break
        if not mism: continue
        setsig(c, vi, s2)
        glued[mat] += 1
    print(f"glue-внутри: {mat[:40]:42s} приклеено {glued[mat]}")

# 3б. ленты и хвост: вес ближайшей вершины одежды/тела в радиусе 12 мм
REFS = [k for k in cache if re.search(r"Tops_01_CLOTH|Bottoms_01_CLOTH|Body_00_SKIN|Shoes_.*_CLOTH", cache[k]["mat"])]
ref_pts, ref_meta = [], []   # координаты и (cache_key, vi)
for rk in REFS:
    c = cache[rk]
    for vi in range(len(c["POSITION"])):
        x,y,z = c["POSITION"][vi]
        ref_pts.append((x,y,z)); ref_meta.append((rk, vi))
rg = grid_of(ref_pts)
R12 = int(0.012/CELL)+1
for (ni, mi, pi, mat) in targets:
    if not re.search(r"Onepiece_00_CLOTH|RabbitTail", mat): continue
    c = cache[(mi,pi)]
    P = c["POSITION"]
    n = 0
    for vi in range(len(P)):
        x,y,z = P[vi]
        best, bd = None, 1e9
        cx,cy,cz = (int(math.floor(q/CELL+0.5)) for q in (x,y,z))
        for dx in range(-R12, R12+1):
         for dy in range(-R12, R12+1):
          for dz in range(-R12, R12+1):
            for gi in rg.get((cx+dx,cy+dy,cz+dz),()):
                rk, uvi = ref_meta[gi]
                d2 = (ref_pts[gi][0]-x)**2+(ref_pts[gi][1]-y)**2+(ref_pts[gi][2]-z)**2
                if d2 < bd: bd, best = d2, (rk, uvi)
        if best is None or bd > 0.012**2: continue
        rk, uvi = best
        setsig(c, vi, sig(cache[rk], uvi))
        n += 1
    glued[mat] += n
    print(f"glue-ленты:  {mat[:40]:42s} приклеено {n}")

# 3в. КРАЙ ПОДОЛА: свободная граница Tops (y<0.66) отходит от тела при взмахе
# ноги -> тёмная щель-«разрез» на бедре. Приклеиваем вес подола к ближайшей
# вершине штанов/тела (12 мм) — край шагает ВМЕСТЕ с ногой.
ref2_pts, ref2_meta = [], []
for rk in [k for k in cache if re.search(r"Bottoms_01_CLOTH|Body_00_SKIN", cache[k]["mat"])]:
    c = cache[rk]
    for vi in range(len(c["POSITION"])):
        x,y,z = c["POSITION"][vi]
        ref2_pts.append((x,y,z)); ref2_meta.append((rk, vi))
rg2 = grid_of(ref2_pts)
R25 = int(0.025/CELL)+1
for (ni, mi, pi, mat) in targets:
    if not re.search(r"Tops_01_CLOTH", mat): continue
    c = cache[(mi,pi)]
    P = c["POSITION"]
    n = 0
    for vi in range(len(P)):
        if P[vi][1] >= 0.66: continue
        x,y,z = P[vi]
        best, bd = None, 1e9
        cx,cy,cz = (int(math.floor(q/CELL+0.5)) for q in (x,y,z))
        for dx in range(-R25, R25+1):
         for dy in range(-R25, R25+1):
          for dz in range(-R25, R25+1):
            for gi in rg2.get((cx+dx,cy+dy,cz+dz),()):
                d2 = (ref2_pts[gi][0]-x)**2+(ref2_pts[gi][1]-y)**2+(ref2_pts[gi][2]-z)**2
                if d2 < bd: bd, best = d2, ref2_meta[gi]
        if best is None or bd > 0.025**2: continue
        rk, uvi = best
        setsig(c, vi, sig(cache[rk], uvi))
        n += 1
    glued["hem->pants/body"] += n
    print(f"glue-подол:  {mat[:40]:42s} приклеено {n}")

# ---------- 4) мосты -> родитель (v41) ----------
parent_of_node = parent_of
def parent_bone(nm):
    ki = bn.index(nm)
    ni2 = joints[ki]; pni = parent_of_node.get(ni2)
    return j["nodes"][pni].get("name","") if pni is not None else ""
def collapseLR(d):
    for nm in list(d.keys()):
        m = re.match(r"^J_Bip_([LR])_(.+)$", nm)
        if not m: continue
        o2 = f"J_Bip_{'R' if m.group(1)=='L' else 'L'}_{m.group(2)}"
        if o2 in d:
            pk = parent_bone(nm) or "J_Bip_C_Hips"
            if pk in bn:
                d[pk] = d.get(pk,0)+d[nm]+d[o2]; del d[nm]; del d[o2]
    return d
allv = []
for (ni, mi, pi, mat) in targets:
    if "CLOTH" not in mat: continue
    c = cache[(mi,pi)]
    for vi in range(len(c["POSITION"])):
        x,y,z = c["POSITION"][vi]
        allv.append(((mi,pi), vi, x, y, z))
bridges = 0
for (ck, vi, x, y, z) in allv:
    c = cache[ck]
    d = sig(c, vi)
    L = sum(w for nm,w in d.items() if nm.startswith("J_Bip_L_"))
    R = sum(w for nm,w in d.items() if nm.startswith("J_Bip_R_"))
    if not (L>0.1 and R>0.1): continue
    collapseLR(d)
    setsig(c, vi, d)
    bridges += 1
print("мостов убито:", bridges)

# ---------- 5) сварка кластеров (v41) ----------
CELLS, EPSS = 0.008, 0.006
grid = {}
for k,(ck,vi,x,y,z) in enumerate(allv):
    key = tuple(int(math.floor(q/CELLS+0.5)) for q in (x,y,z))
    grid.setdefault(key, []).append(k)
par = list(range(len(allv)))
def find(i):
    while par[i]!=i: par[i]=par[par[i]]; i=par[i]
    return i
for k,(ck,vi,x,y,z) in enumerate(allv):
    cx,cy,cz = (int(math.floor(q/CELLS+0.5)) for q in (x,y,z))
    for dx in (-1,0,1):
     for dy in (-1,0,1):
      for dz in (-1,0,1):
        lst = grid.get((cx+dx,cy+dy,cz+dz))
        if not lst: continue
        for id2 in lst:
            if id2<=k: continue
            u = allv[id2]
            d2 = (u[2]-x)**2+(u[3]-y)**2+(u[4]-z)**2
            if d2 < EPSS*EPSS:
                a,b = find(k), find(id2)
                if a!=b: par[a]=b
clusters = {}
for k in range(len(allv)):
    clusters.setdefault(find(k), []).append(k)
seams = 0
for members in clusters.values():
    if len(members)<2: continue
    m0 = allv[members[0]]
    d0 = sig(cache[m0[0]], m0[1])
    mism = False
    for mk in members[1:]:
        dj = sig(cache[allv[mk][0]], allv[mk][1])
        for kk,vv in d0.items():
            if abs(dj.get(kk,0)-vv) > 0.15: mism=True; break
        if mism: break
    if not mism:
        for mk in members[1:]:
            dj = sig(cache[allv[mk][0]], allv[mk][1])
            for kk,vv in dj.items():
                if abs(d0.get(kk,0)-vv) > 0.15: mism=True; break
            if mism: break
    if not mism: continue
    u = {}
    for mk in members:
        for nm,w in sig(cache[allv[mk][0]], allv[mk][1]).items(): u[nm] = u.get(nm,0)+w/len(members)
    collapseLR(u)
    for mk in members:
        ck, vi = allv[mk][:2]
        setsig(cache[ck], vi, u)
    seams += 1
print("сварено швов:", seams)

# ---------- 6) dpExtendHem в геометрию (v43) ----------
for (ni, mi, pi, mat) in targets:
    if not re.search(r"Tops_01_CLOTH", mat): continue
    c = cache[(mi,pi)]
    EXT, Y0 = 0.025, 0.624
    P = c["POSITION"]
    n = 0
    for vi in range(len(P)):
        y = P[vi][1]
        if y < Y0: P[vi][1] = y - EXT; n += 1
        elif y < Y0+0.02: P[vi][1] = y - EXT*(1-(y-Y0)/0.02); n += 1
    print(f"hem+25mm: {mat[:40]:42s} вершин {n}")

# ---------- 7) БАЗОВЫЙ СЛОЙ «термобельё» (v43) ----------
# Клон тела из Body_00_SKIN: +3 мм вдоль нормалей, голова срезана (y>1.28),
# тёмный материал doubleSided. Любой просвет одежды показывает ВТОРОЙ СЛОЙ
# одежды, а не «дыру в теле». Новый примитив в том же mesh0 — наследует скин.
body_key = next((mi,pi) for (ni,mi,pi,mat) in targets if "Body_00_SKIN" in mat)
bc = cache[body_key]
bmesh = j["meshes"][body_key[0]]
P0, I0 = bc["POSITION"], bc["IDX"]
N_all = len(P0)
tri_n = np.zeros((len(I0)//3,3))
for t in range(0,len(I0),3):
    a,b,cc = I0[t],I0[t+1],I0[t+2]
    nv = np.cross(P0[b]-P0[a], P0[cc]-P0[a]); ln2 = np.linalg.norm(nv)
    tri_n[t//3] = nv/ln2 if ln2>1e-12 else np.array([0.,0.,1.])
vnorm = np.zeros((N_all,3))
for t in range(0,len(I0),3):
    for k in range(3): vnorm[I0[t+k]] += tri_n[t//3]
lnv = np.linalg.norm(vnorm,axis=1); lnv[lnv<1e-12]=1
vnorm = vnorm/lnv[:,None]
CUT = 1.28
tris3 = I0.reshape(-1,3)
keep = (P0[tris3[:,0]][:,1]<=CUT)&(P0[tris3[:,1]][:,1]<=CUT)&(P0[tris3[:,2]][:,1]<=CUT)
trisK = tris3[keep]
used = np.unique(trisK)
remap = -np.ones(N_all, dtype=np.int64); remap[used]=np.arange(len(used))
Q = P0[used] + 0.003*vnorm[used]
T = remap[trisK].ravel()
def add_acc(arr, compType, typ, normalized=False):
    dt = {5126:"<f4",5125:"<u4",5123:"<u2",5121:"<u1"}[compType]
    while len(binbuf)%4: binbuf.append(0)
    off0 = len(binbuf)
    b = np.ascontiguousarray(arr, dtype=dt).tobytes()
    binbuf.extend(b)
    j["bufferViews"].append({"buffer":0,"byteOffset":off0,"byteLength":len(b)})
    acc = {"bufferView":len(j["bufferViews"])-1,"componentType":compType,
           "count":int(arr.shape[0]),"type":typ}
    if normalized: acc["normalized"]=True
    j["accessors"].append(acc)
    return len(j["accessors"])-1
aP = add_acc(Q, 5126, "VEC3")
aN = add_acc(vnorm[used], 5126, "VEC3")
aJ = add_acc(np.rint(bc["JOINTS"][used]), 5123, "VEC4", False)      # индексы костей — u16, БЕЗ normalized
aW = add_acc(np.rint(np.clip(bc["WEIGHTS"][used],0,1)*255.0), 5121, "VEC4", True)  # веса — u8 normalized
aI = add_acc(T, 5123, "SCALAR")
j["materials"].append({"name":"DQ_Underlayer_CLOTH","doubleSided":True,
    "pbrMetallicRoughness":{"baseColorFactor":[0.15,0.16,0.22,1.0],
                            "metallicFactor":0.0,"roughnessFactor":0.9}})
bmesh["primitives"].append({"attributes":{"POSITION":aP,"NORMAL":aN,
    "JOINTS_0":aJ,"WEIGHTS_0":aW},"indices":aI,
    "material":len(j["materials"])-1,"mode":4})
print(f"underlayer: вершин {len(used)}, граней {len(trisK)} (+3мм, y<=1.28)")

# ---------- записать accessors ----------
for (ni, mi, pi, mat) in targets:
    c = cache[(mi,pi)]
    prim = j["meshes"][mi]["primitives"][pi]
    parr,aP,bvP,baseP,dtP,nP,normP,ctP = acc_arr(prim["attributes"]["POSITION"])
    write_acc(c["POSITION"], aP, bvP, baseP, dtP, nP, normP)
    write_acc(c["WEIGHTS"], c["aW"], c["bvW"], c["baseW"], c["dtW"], c["nW"], c["normW"])
    write_acc(c["JOINTS"].astype(np.float64), c["aJ"], c["bvJ"], c["baseJ"], c["dtJ"], c["nJ"], c["normJ"])

j.setdefault("asset", {})["extras"] = {
    "dpBake": 43,
    "note": "DQ2 v43: trim-glue (otdelka prilivlena k tkani) + straps/tail glue + hem baked + v42 sew"
}
js = json.dumps(j, separators=(",",":"), ensure_ascii=False).encode("utf-8")
pad = (4 - len(js)%4)%4
js += b" "*pad
binp = len(binbuf); bpad = (4 - binp%4)%4
binbuf += b"\x00"*bpad
out = struct.pack("<III", 0x46546C67, 2, 12+8+len(js)+8+len(binbuf))
out += struct.pack("<II", len(js), 0x4E4F534A) + js
out += struct.pack("<II", len(binbuf), 0x004E4942) + bytes(binbuf)
open(DST,"wb").write(out)
print("OK ->", DST, len(out), "байт (было", len(raw), ")")
print("ИТОГ glue:", dict(glued))
