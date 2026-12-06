# -*- coding: utf-8 -*-
# Аудит раскладки города: здания vs тротуары/дороги, декор vs стены, объекты vs дороги.
# Парсит city.js напрямую — единственный источник правды. Запуск: python3 audit_layout.py [after]
import re, sys

SRC = '/home/z/my-project/scripts/v32/city.js'
txt = open(SRC, encoding='utf-8').read()

def arr(name):
    m = re.search(r'const %s\s*=\s*\[(.*?)\];' % name, txt, re.S)
    if not m: raise SystemExit('нет массива ' + name)
    return [[float(v) for v in r.split(',')] for r in re.findall(r'\[([^\]]+)\]', m.group(1))]

def call1(fn):
    m = re.search(r'%s\(\s*(-?[\d.]+,\s*[-\d.]+,\s*[-\d.]+,\s*[-\d.]+,\s*[-\d.]+)\s*\)' % fn, txt)
    if not m: raise SystemExit('нет вызова ' + fn)
    return [float(v) for v in m.group(1).split(',')]

west   = arr('west'); east = arr('east'); yasukuni = arr('yasukuni'); inner = arr('inner')
yodob  = call1('makeYodobashi')

def rects(rows):
    return [(x-w/2, z-d/2, x+w/2, z+d/2, h) for x,z,w,d,h in rows]

bld = rects(west) + rects(east) + rects(yasukuni) + rects(inner)
bld.append((yodob[0]-yodob[2]/2, yodob[1]-yodob[3]/2, yodob[0]+yodob[2]/2, yodob[1]+yodob[3]/2, yodob[4]))

# тротуары и дороги — из кода buildCity
sidewalks = []
for m in re.finditer(r'sidewalk\(([-\d.,]+)\)', txt):
    x0,z0,x1,z1 = [float(v) for v in m.group(1).split(',')]
    sidewalks.append((min(x0,x1), min(z0,z1), max(x0,x1), max(z0,z1)))
roads = []
for m in re.finditer(r'roadPlane\(([-\d.,]+),\s*M\.(\w+)', txt):
    v = [float(x) for x in m.group(1).split(',')]; kind = m.group(2)
    roads.append((min(v[0],v[2]), min(v[1],v[3]), max(v[0],v[2]), max(v[1],v[3]), kind))

def inter(a, b):
    w = min(a[2],b[2]) - max(a[0],b[0]); d = min(a[3],b[3]) - max(a[1],b[1])
    return (w*d) if (w > 0 and d > 0) else 0.0

bad = 0
def err(msg):
    global bad; bad += 1; print('  !! ' + msg)

print('=== 1. Здания (корпус) vs тротуары: строго 0.00 м ===')
for i,(x0,z0,x1,z1,h) in enumerate(bld):
    for s in sidewalks:
        a = inter((x0,z0,x1,z1), s)
        if a > 1e-6:
            err('здание [%s] x %.1f..%.1f z %.1f..%.1f на тротуаре %s: %.1f м2' %
                (i+1, x0, x1, z0, z1, tuple(round(v,1) for v in s), a))

print('=== 2. Здания (корпус) vs проезжие части (улицы, не площадь): строго 0.00 м ===')
for i,(x0,z0,x1,z1,h) in enumerate(bld):
    for (rx0,rz0,rx1,rz1,kind) in roads:
        if kind in ('plaza','asphalt'): continue  # площадь — мощение; asphalt — земля всего города
        a = inter((x0,z0,x1,z1), (rx0,rz0,rx1,rz1))
        if a > 1e-6:
            err('здание [%s] x %.1f..%.1f z %.1f..%.1f на дороге (%s) %s: %.1f м2' %
                (i+1, x0, x1, z0, z1, kind, (round(rx0),round(rz0),round(rx1),round(rz1)), a))

print('=== 3. Здания vs здания (взаимные пересечения) ===')
for i in range(len(bld)):
    for j in range(i+1, len(bld)):
        a = inter(bld[i], bld[j])
        if a > 1e-6:
            err('здания [%d] и [%d] пересекаются: %.1f м2' % (i+1, j+1, a))

print('=== 4. Декор на стенах: лезвия/венки/плакаты у фасадов ===')
# лезвие: пластина wdt лежит ВДОЛЬ нормали к фасаду (rotY=0 -> по X, PI/2 -> по Z);
# центр = фасад + wdt/2 - 0.06: внутренняя грань на ~6 см в стене, надпись снаружи
FASCIA=0.125
blades = []
ss = re.search(r'const signSets=\[(.*?)\];', txt, re.S)
if ss:
    for m in re.finditer(r'\[\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*\'([^\']*)\'\s*,\s*\'([^\']*)\'\s*,\s*\'([^\']*)\'\s*,\s*([-\d.]+)\s*\]', ss.group(1)):
        blades.append([float(m.group(1)), 6.2, float(m.group(2)), 0.0, float(m.group(6)), 1.25])
for m in re.finditer(r"addBlade\(G\.scene,\s*([-\d.]+),\s*([-\d.]+),\s*([-\d.]+),\s*([^,]+?),\s*'[^']*',\s*'[^']*',\s*'[^']*',\s*([-\d.]+),\s*([-\d.]+)\)", txt):
    rot_s = m.group(4).strip()
    rot_v = 1.5708 if 'Math.PI/2' in rot_s else float(rot_s)
    blades.append([float(m.group(1)), float(m.group(2)), float(m.group(3)), rot_v, float(m.group(5)), float(m.group(6))])
for (bx, by, bz, rot, hgt, wdt) in blades:
    half = wdt/2.0
    if abs(rot) < 0.1:   axis = 'x'
    else:                axis = 'z'
    best = None
    for bi,(x0,z0,x1,z1,h) in enumerate(bld):
        fx0, fz0, fx1, fz1 = x0-FASCIA, z0-FASCIA, x1+FASCIA, z1+FASCIA
        cx, cz = (x0+x1)/2, (z0+z1)/2
        if axis == 'x':
            if not (fx0-1.45 <= bx <= fx1+1.45): continue
            if not (fz0 <= bz <= fz1): continue
            side = 1 if bx > cx else -1
            best = (bi, (x1+FASCIA) if side>0 else (x0-FASCIA), side); break
        else:
            if not (fx0 <= bx <= fx1): continue
            if not (fz0-1.45 <= bz <= fz1+1.45): continue
            side = 1 if bz > cz else -1
            best = (bi, (z1+FASCIA) if side>0 else (z0-FASCIA), side); break
    if best is None:
        err('лезвие (%.2f, %.2f) не прилегает ни к одному фасаду' % (bx, bz)); continue
    bi, face, side = best
    pos  = bx if axis=='x' else bz
    embed = (face - (pos - side*half)) * side        # утопление внутренней грани в стену
    proud = (pos + side*half - face) * side          # выступ наружу от фасада
    ok = (-0.14 <= embed <= 0.14) and proud >= half*0.6
    print('  лезвие (%8.3f,%8.3f) фасад#%-2d стена %s=%.3f утоплено=%.3f торчит=%.3f м %s' %
          (bx, bz, bi+1, axis, face, embed, proud, 'OK' if ok else '!! ПЛОХО'))
    if not ok: err('')

print('=== 5. Объекты, которых не должно быть на проезжей части ===')
for m in re.finditer(r'vending\(([-\d.]+),\s*([-\d.]+)', txt):
    x,z = float(m.group(1)), float(m.group(2))
    for (rx0,rz0,rx1,rz1,kind) in roads:
        if kind == 'asphalt': continue
        if rx0 < x < rx1 and rz0 < z < rz1:
            err('автомат (%.1f, %.1f) на дороге %s' % (x, z, kind))
for m in re.finditer(r'snowMound|patch', txt): pass
patches = re.findall(r'\[\s*(-?[\d.]+),\s*(-?[\d.]+),\s*(-?[\d.]+)\]', txt[txt.find('patchMat'):txt.find('patchMat')+900])
for (cx,cz,r) in patches:
    x,z,rr = float(cx), float(cz), float(r)
    for (rx0,rz0,rx1,rz1,kind) in roads:
        if kind in ('plaza','asphalt'): continue
        if rx0+0.4 < x-rr*0.62 and x+rr*0.62 < rx1-0.4 and rz0+0.4 < z-rr*0.62 and z+rr*0.62 < rz1-0.4:
            pass  # целиком на дороге — допустимо (снег у бордюра)
        elif rx0 < x < rx1 and rz0 < z < rz1:
            err('снежный круг (%.1f, %.1f, r=%.1f) наполовину вне дороги %s' % (x, z, rr, kind))
# NPC-точки маршрутов вне дорог (на приподнятых тротуарах-переходах можно)
PLAZA = (-45,-182,45,-118)
npc = re.findall(r'path:\[\[(.*?)\]\]', txt)
for p in npc:
    for pt in re.findall(r'\[\s*(-?[\d.]+),\s*(-?[\d.]+)\]', p):
        x,z = float(pt[0]), float(pt[1])
        if PLAZA[0] < x < PLAZA[2] and PLAZA[1] < z < PLAZA[3]: continue
        if any(s[0] < x < s[2] and s[1] < z < s[3] for s in sidewalks): continue
        for (rx0,rz0,rx1,rz1,kind) in roads:
            if kind in ('plaza','asphalt'): continue
            if rx0+0.3 < x < rx1-0.3 and rz0+0.3 < z < rz1-0.3:
                err('NPC точка (%.1f, %.1f) внутри дороги %s' % (x, z, kind))

print('=== 6. Сводка ===')
print('зданий: %d (запад %d, восток %d, ясукуни %d, внутренние %d, yodobashi 1)' %
      (len(bld), len(west), len(east), len(yasukuni), len(inner)))
ys = sorted(set(z1 for (_,_,_,z1,_) in rects(yasukuni)))
print('рейка Ясукуни: z %.2f..%.2f (южный фасад %.2f; северный тротуар -70..-64 (юг -38..-32))' %
      (min(z0 for (_,z0,_,_,_) in rects(yasukuni)), max(ys), max(ys)))
wx = sorted(set(x1 for (_,_,x1,_,_) in rects(west)) | set(x0 for (x0,_,_,_,_) in rects(east)))
print('фасады Чуо: запад x=%.2f..%.2f, восток x=%.2f..%.2f (тротуары ±11..17 (6 м))' %
      (min(x1 for (_,_,x1,_,_) in rects(west)), max(x1 for (_,_,x1,_,_) in rects(west)),
       min(x0 for (x0,_,_,_,_) in rects(east)), max(x0 for (x0,_,_,_,_) in rects(east))))
print('НАРУШЕНИЙ: %d' % bad)
sys.exit(1 if bad else 0)
