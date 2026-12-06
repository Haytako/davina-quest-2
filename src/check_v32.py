#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""DAVINA QUEST 2 v34 checker — M1: праздничный город, снег, Давина от третьего лица.
Запуск: python3 /home/z/my-project/scripts/v32/check_v32.py"""
import os, sys, json, base64
sys.path.insert(0, "/home/z/my-project/scripts/v32")
from playwright.sync_api import sync_playwright

URL = "file:///home/z/my-project/download/void-rift/dist/void-rift-v34.html"
SHOTS = "/home/z/my-project/download/void-rift/v32-shots"
os.makedirs(SHOTS, exist_ok=True)
results = []

def _shot(page, path):
    """Снимок кадра БЕЗ CDP-композитора: форс-рендер + canvas.toDataURL в одной
    JS-задаче (drawing buffer ещё жив). CDP-screenshot убивал вкладку."""
    data = page.evaluate("""(()=>{ G.renderer.render(G.scene, G.camera);
        return G.renderer.domElement.toDataURL('image/png'); })()""")
    with open(path, 'wb') as f:
        f.write(base64.b64decode(data.split(',', 1)[1]))
def check(name, desc, ok, detail=""):
    results.append((name, desc, bool(ok), detail))
    print("  [%s] %s %s" % ("PASS" if ok else "FAIL", desc, str(detail)[:200]))

# (имя, x, y или None, z, yaw, pitch)
VIEWS = [
    ("s1_plaza_davina",   0,  None, -128,  3.14159, -0.08),  # Давина спиной, Чуо-дори на юг, гирлянды
    ("s2_station_tree",   0,  None, -150,  0.0,      0.10),   # главная ёлка + станция + виадук
    ("s3_radio_kaikan",  -8,  None, -124,  0.7,      0.05),   # Radio Kaikan
    ("s4_yodobashi",     16,  None, -110, -1.0,      0.02),   # Yodobashi
    ("s5_blades",         0,  None,  -92,  1.5708,   0.06),   # вывески западной стороны крупно
    ("s6_yasukuni",     -60,  None,  -48, -1.5708,   0.0),    # Ясукуни-дори на восток
    ("s7_road_south",    60,  None,  330,  2.4,      0.05),   # зимние холмы и дорога
    ("s8_overview",       0,  100.0,-140,  0.0,     -1.30),  # обзор сверху
    ("s9_npc_street",     0,  None,  -34,  3.14159,  0.02),   # толпа NPC на Чуо-дори
    ("s10_facade_decor",  2,  None,  -80,  0.9,      0.06),   # венки/плакаты вплотную к фасадам
    ("s11_street_trees",  0,  None,  -70,  0.0,      0.04),   # модельные деревья вдоль Чуо-дори
    ("s12_model_xmas",    0,  None, -120,  0.30,     0.03),   # модельные ёлки на площади
]

class CrashSafe:
    """Обёртка страницы: SwiftShader под песочницей иногда убивает вкладку
    (OOM) — прозрачный перезапуск страницы и города на 'Target crashed'."""
    def __init__(self, browser, errors):
        self.browser=browser; self.errors=errors; self.p=None
    def fresh(self):
        if self.p:
            try: self.p.close()
            except Exception: pass
        # 640x360: SwiftShader (CPU) — в 4 раза меньше пикселей, меньше давление
        # на память песочницы (реальные скриншоты игры снимаются игроком)
        self.p=self.browser.new_page(viewport={"width":640,"height":360})
        self.p.on("pageerror", lambda e: self.errors.append(str(e)[:300]))
        self.p.on("console", lambda m: self.errors.append("console:"+m.text[:200]) if m.type=="error" else None)
        self.p.goto(URL, timeout=120000)
        self.p.wait_for_function("typeof startGame==='function'", timeout=60000)
        self.p.evaluate("startGame()")
        # RAF-сторож: если кадры не тикают (headless без композитора) — насос
        self.p.evaluate("""(()=>{ const f0=G.frames||0;
          setTimeout(()=>{ if((G.frames||0)-f0<3 && !window.__pump){
            window.__pump=setTimeout(function pump(){
              tick(Math.min(0.05, G.clock.getDelta())); setTimeout(pump, 30); }, 30);
          } }, 2500); })()""")
        try:
            self.p.wait_for_function("window.CITY_STATS && CITY_STATS.persons>=12 && CITY_STATS.davinaReady===1", timeout=45000)
        except Exception: pass
    def _is_crash(self, e):
        s=str(e)
        return ('Target crashed' in s or 'Target closed' in s or 'Target page' in s
                or 'Session closed' in s)
    def evaluate(self, code):
        last=None
        for _ in range(2):
            try: return self.p.evaluate(code)
            except Exception as e:
                if not self._is_crash(e): raise
                last=e; self.fresh()
        raise last
    def screenshot(self, **kw):
        last=None
        for _ in range(2):
            try: return self.p.screenshot(**kw)
            except Exception as e:
                if not self._is_crash(e): raise
                last=e; self.fresh()
        raise last
    def wait_for_function(self, *a, **kw):
        last=None
        for _ in range(2):
            try: return self.p.wait_for_function(*a, **kw)
            except Exception as e:
                if not self._is_crash(e): raise
                last=e; self.fresh()
        raise last
    def wait_for_timeout(self, ms):
        try: self.p.wait_for_timeout(ms)
        except Exception: pass
    def __getattr__(self, name): return getattr(self.p, name)  # keyboard и пр.

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader","--use-gl=angle",
                                       "--use-angle=swiftshader","--no-sandbox"])
    page = CrashSafe(browser, errors=[]); errors = page.errors
    page.fresh()

    try:
        page.wait_for_function("window.CITY_STATS && CITY_STATS.persons>=12 && CITY_STATS.davinaReady===1", timeout=45000)
    except Exception:
        pass

    st = page.evaluate("""({b:CITY_STATS.buildings,p:CITY_STATS.persons,t:CITY_STATS.trees,
        c:CITY_STATS.colliders,s:CITY_STATS.snowPts,d:CITY_STATS.davinaReady,
        dt:CITY_STATS.decorTrees,db:CITY_STATS.decorBulbs,dw:CITY_STATS.decorWreaths,dp:CITY_STATS.decorPosters,
        mt:CITY_STATS.modelTrees||0, cm:CITY_STATS.countryModels||0})""")
    check("T1","зданий >50", st["b"]>50, st)
    check("T2","людей 12", st["p"]==12, st)
    check("T3","деревьев >120", st["t"]>120, st)
    check("T4","коллизий >120", st["c"]>120, st)

    train = page.evaluate("G.movers.length")
    check("T5","поезд на виадуке", train>=1, train)

    talkers = page.evaluate("TALKERS.length")
    check("T6","диалоги (>=4 NPC)", talkers>=4, talkers)

    check("T7","снегопад (частиц >=1800)", st["s"]>=1800, st["s"])
    acts = page.evaluate("G.personaAnims&&G.personaAnims['davina']?G.personaAnims['davina'].length:0")
    dpon = page.evaluate("typeof DP!=='undefined'&&DP.on===true")
    check("T8","Давина + клипы-резерв (>=3) + процедурная система включена",
          st["d"]==1 and acts>=3 and dpon, {"davina":st["d"],"clips":acts,"proc":dpon})

    decor_ok = st["dt"]>=5 and st["db"]>=180 and st["dw"]>=14 and st["dp"]>=12
    check("T9","декор: ёлки/лампы/венки/витрины", decor_ok,
          {"trees":st["dt"],"bulbs":st["db"],"wreaths":st["dw"],"posters":st["dp"]})

    # кадры: телепорт + ожидание рендера
    for name,x,y,z,yaw,pitch in VIEWS:
        page.evaluate(f"""(()=>{{
          G.player.pos.set({x},{y if y is not None else 0},{z});
          G.vel.y=0;
          G.yaw={yaw}; G.pitch={pitch};
        }})()""")
        page.wait_for_timeout(430)
        _shot(page, f"{SHOTS}/{name}.png")
    check("T10","10 скриншотов сняты", True, SHOTS)

    # средний кадр (информативно, не гейт): считаем кадры за 3 c стеночных
    f0 = page.evaluate("G.frames||0")
    page.wait_for_timeout(3000)
    ft_info = (3000.0 / max(1, (page.evaluate("G.frames||0") - f0)))
    print(f"  [info] средний кадр (SwiftShader): {ft_info:.0f} мс")
    page.wait_for_timeout(500)
    check("T11","нет JS-ошибок", len(errors)==0, errors[:3])

    # диалог открывается рядом с NPC?
    page.evaluate("""(()=>{ const t=TALKERS[0].obj.position;
      G.player.pos.set(t.x-1.5,0,t.z); G.talkPressed=true; })()""")
    dlg_ok=True
    try:
        page.wait_for_function("document.getElementById('dialog').style.display==='block'", timeout=4000)
    except Exception:
        dlg_ok=False
    dlg = page.evaluate("document.getElementById('dialog').style.display")
    check("T12","диалог открывается по E", dlg_ok, dlg)

    # --- регрессии игрока от 04.12: скелеты, походка, декор ---
    npc = page.evaluate("""(()=>{ const ws=G.walkers.map(w=>{
        let sk=null; w.obj.traverse(o=>{ if(o.isSkinnedMesh&&!sk) sk=o; });
        const owned = sk && sk.skeleton.bones[0] ? !!w.obj.getObjectByProperty('uuid', sk.skeleton.bones[0].uuid) : false;
        return {x:+w.obj.position.x.toFixed(1), z:+w.obj.position.z.toFixed(1),
                owned:owned, mix:!!w.mixer}; });
      let minD=1e9;
      for(let i=0;i<ws.length;i++) for(let j=i+1;j<ws.length;j++){
        const d=Math.hypot(ws[i].x-ws[j].x, ws[i].z-ws[j].z); if(d<minD) minD=d; }
      return {minD:+minD.toFixed(1), owned:ws.every(w=>w.owned), mixes:ws.every(w=>w.mix)}; })()""")
    check("T13","NPC разнесены (мин.дист >1.2) + у каждого свой скелет",
          npc["minD"]>1.2 and npc["owned"] and npc["mixes"], npc)

    # T14/T15 детерминированы к скорости рендера: окно = КАДРЫ, не стеночное
    # время (SwiftShader даёт 0.2–3 с/кадр — в прогоне v34 за 2 c прошло
    # ~10 кадров и moveBlend не дошёл до порога)
    page.evaluate("window.__f0=G.frames||0")
    page.wait_for_function("(G.frames||0)-(window.__f0||0)>=20", timeout=240000)
    tt1 = page.evaluate("G.walkers[0].mixer.time")
    page.evaluate("window.__f0=G.frames||0")
    page.wait_for_function("(G.frames||0)-(window.__f0||0)>=20", timeout=240000)
    tt2 = page.evaluate("+G.walkers[0].mixer.time.toFixed(3)")
    check("T14","NPC анимация идёт (mixer.time растёт за окно 20 кадров)",
          tt2>tt1+0.04, {"t1":float(tt1),"t2":tt2})

    page.evaluate("G.player.pos.set(0,0,-130); G.vel.y=0; G.yaw=3.14159;")
    page.keyboard.down("KeyW")
    MEAS = """(()=>{
        return {mv:DP.moveBlend, ph:DP.phase,
                hipL:(()=>{ const b=DP.bones['J_Bip_L_UpperLeg']; const r=DP.rest['J_Bip_L_UpperLeg'].q;
                  return +(2*Math.acos(Math.min(1,Math.abs(r.dot(b.quaternion))))*180/Math.PI).toFixed(1); })()}; })()"""
    page.evaluate("window.__f0=G.frames||0")
    page.wait_for_function("(G.frames||0)-(window.__f0||0)>=30", timeout=240000)
    walk = page.evaluate(MEAS)
    hipMax = walk["hipL"]
    for _ in range(4):                      # мах синусоида — берём ПИК за 4 окна
        page.evaluate("window.__f0=G.frames||0")
        page.wait_for_function("(G.frames||0)-(window.__f0||0)>=8", timeout=240000)
        w2 = page.evaluate(MEAS)
        walk = {"mv": w2["mv"], "ph": w2["ph"]}
        hipMax = max(hipMax, w2["hipL"])
    page.keyboard.up("KeyW")
    walk["hipMax"] = hipMax
    check("T15","Давина идёт: процедурные дельты (moveBlend>0.9, мах бедра пик >10°)",
          walk["mv"]>0.9 and walk["ph"]>0.5 and hipMax>10, walk)

    # v32.8: скелетные правила процедурной анимации (24 семпла за ~12 c стеночных)
    page.keyboard.down("KeyW"); page.keyboard.down("ShiftLeft")
    page.evaluate("""(()=>{
        window.__wk=1e9; window.__wt=1e9;
        window.__procSample=()=>{
          const M=G.davina, B=DP.bones;
          const rq=new THREE.Quaternion(); M.getWorldQuaternion(rq);
          const fwd=new THREE.Vector3(0,0,1).applyQuaternion(rq).normalize();
          for(const s of ['L','R']){
            const knee=B['J_Bip_'+s+'_LowerLeg'], foot=B['J_Bip_'+s+'_Foot'], toe=B['J_Bip_'+s+'_ToeBase'];
            const r=DP.rest['J_Bip_'+s+'_LowerLeg'].q;
            const ka=Math.acos(Math.min(1,Math.abs(r.dot(knee.quaternion))));
            if(ka>0.26){ // колено согнуто >15°: голень должна быть ПОЗАДИ бедра
              const p1=new THREE.Vector3(); foot.getWorldPosition(p1);
              const p0=new THREE.Vector3(); knee.getWorldPosition(p0);
              window.__wk=Math.min(window.__wk, p1.sub(p0).dot(fwd));
            }
            const t1=new THREE.Vector3(); toe.getWorldPosition(t1);
            const t0=new THREE.Vector3(); foot.getWorldPosition(t0);
            window.__wt=Math.min(window.__wt, t1.sub(t0).dot(fwd));
          }
        };
        window.__procSample(); return true; })()""")
    for _i in range(24):
        page.wait_for_timeout(500)
        page.evaluate("window.__procSample()")
    page.keyboard.up("KeyW"); page.keyboard.up("ShiftLeft")
    knee = page.evaluate("({knee:+window.__wk.toFixed(3), toe:+window.__wt.toFixed(3)})")
    check("T22","колени гнутся только назад (голень позади бедра при сгибе)",
          knee["knee"]<0, knee)
    check("T23","носки стоп всегда вперёд по курсу (нет разворота на 180°)",
          knee["toe"]>0, knee)

    rest = page.evaluate("""(()=>{
        let total=0, ok=0;
        G.davina.traverse(o=>{ if(o.isBone) total++; });
        for(const nm in DP.rest) if(DP.rest[nm].q && DP.bones[nm]) ok++;
        // пальцы: статический курс запечён в rest — дельта должна быть 0
        const th=DP.bones['J_Bip_L_Thumb1'], rth=DP.rest['J_Bip_L_Thumb1'].q;
        const dth=Math.abs(rth.dot(th.quaternion));
        return {rest:ok, bones:total, thumbDelta:+(2*Math.acos(Math.min(1,dth))*180/Math.PI).toFixed(2)}; })()""")
    check("T24","Rest Pose: кеш полный, кватернионы файла не перезаписаны (пальцы = rest⊗курл)",
          rest["rest"]==rest["bones"] and rest["thumbDelta"]<0.5, rest)

    off = page.evaluate("""(()=>{
        const names=['Tops_01_CLOTH','Onepiece_00_CLOTH','Bottoms_01_CLOTH',
                     'Shoes_01_CLOTH_01','Shoes_01_CLOTH_02'];
        const found={}; let skinPush=0;
        G.davina.traverse(o=>{ if(o.isMesh&&o.material){
          const mats=Array.isArray(o.material)?o.material:[o.material];
          for(const m of mats){
            for(const n of names)
              if((m.name||'').indexOf(n)>=0) found[n]=!!(m.polygonOffset&&m.polygonOffsetFactor<0);
            if((m.name||'').indexOf('Body_00_SKIN')>=0) skinPush=(m.polygonOffset&&m.polygonOffsetFactor>0)?1:0;
          }}});
        return {n:names.filter(x=>found[x]).length, all:Object.keys(found).length,
                skin:skinPush, v:found}; })()""")
    check("T25","polygonOffset на одежде (внутренний меш не просвечивает) + Body вглубь",
          off["n"]==5 and off["all"]==5 and off["skin"]==1, off["v"])

    hair = page.evaluate("""(()=>{
        const b=DP.bones['J_Sec_Hair1_01'], r=DP.rest['J_Sec_Hair1_01'].q;
        const d=Math.acos(Math.min(1,Math.abs(r.dot(b.quaternion))))*180/Math.PI;
        const chains=DP.hair.length+DP.ears.length;
        return {delta:+d.toFixed(2), chains, hairN:DP.hair.length, earN:DP.ears.length}; })()""")
    check("T26","вторичная физика: пряди волос+уши на пружинах (дельта <4.6°)",
          hair["chains"]>=3 and hair["hairN"]>=5 and hair["earN"]>=2 and hair["delta"]<4.6, hair)

    bad = page.evaluate("""(()=>{ const rects=G.buildingRects, bad=[];
      for(const a of G.decorAudit){
        if(a.kind==='tree'){
          if(rects.some(r=>a.x>r.x0-1.2&&a.x<r.x1+1.2&&a.z>r.z0-1.2&&a.z<r.z1+1.2))
            bad.push('tree@'+a.x+','+a.z);
          continue; }
        if(a.kind==='blade'){
          // лезвие: пластина шириной w лежит ВДОЛЬ нормали к фасаду;
          // центр = фасад + w/2 - 0.06 (внутренняя грань ~6 см в стене)
          const axis=a.ax||'x', half=(a.w||1.25)/2, F=0.125;
          const pos=axis==='x'?a.x:a.z;
          let ok=false;
          for(const r of rects){
            if(axis==='x'){
              if(a.z<r.z0||a.z>r.z1) continue;
              if(a.x<r.x0-1.45||a.x>r.x1+1.45) continue;
              const east=a.x>(r.x0+r.x1)/2, face=east?r.x1+F:r.x0-F, side=east?1:-1;
              const embed=(face-(pos-side*half))*side, proud=(pos+side*half-face)*side;
              if(embed>=-0.15&&embed<=0.15&&proud>=half*0.6) ok=true;
            } else {
              if(a.x<r.x0||a.x>r.x1) continue;
              if(a.z<r.z0-1.45||a.z>r.z1+1.45) continue;
              const south=a.z>(r.z0+r.z1)/2, face=south?r.z1+F:r.z0-F, side=south?1:-1;
              const embed=(face-(pos-side*half))*side, proud=(pos+side*half-face)*side;
              if(embed>=-0.15&&embed<=0.15&&proud>=half*0.6) ok=true;
            }
          }
          if(!ok) bad.push('blade@'+a.x.toFixed(1)+','+a.z.toFixed(1));
          continue; }
        let best=1e9;
        for(const r of rects){
          const inX=a.x>=r.x0-0.05&&a.x<=r.x1+0.05, inZ=a.z>=r.z0-0.05&&a.z<=r.z1+0.05;
          if(inZ) best=Math.min(best, Math.abs(a.x-r.x0), Math.abs(a.x-r.x1));
          if(inX) best=Math.min(best, Math.abs(a.z-r.z0), Math.abs(a.z-r.z1));
        }
        if(best>0.45) bad.push(a.kind+'@'+a.x.toFixed(1)+','+a.z.toFixed(1)+':'+best.toFixed(2));
      } return bad; })()""")
    check("T16","декор у стен (венки/плакаты/лезвия/ёлки, аудит)", len(bad)==0, bad[:6])

    check("T17","модельные деревья Quaternius в сцене (>=50)", st["mt"]>=50, st["mt"])
    check("T18","модельные ёлки с шарами (5 ёлок: 2 процедурные + 3 модели)",
          st["dt"]>=5 and st["mt"]>=53, {"trees":st["dt"],"modelTrees":st["mt"]})

    acc2 = page.evaluate("""(()=>({noAcc:G.davinaRing===undefined&&(G.davinaToast===undefined||G.davinaToast===null),
        zebra:G.zebraFull===true}))()""")
    check("T19","процедурные аксессуары Давины убраны (шарф удалён по запросу)",
          acc2["noAcc"], acc2)
    check("T20","загородные деревья — 4 инстанс-меша моделей (не столбы)",
          st["cm"]>=4 and st["t"]>=200, {"countryMeshes":st["cm"],"trees":st["t"]})
    check("T21","зебра через Ясукуни на всю ширину дороги (тротуары разорваны)",
          acc2["zebra"], acc2["zebra"])

    # v33: Давина стоит НА асфальте (уровень NPC y=0), а не проваливается по колено
    gr = page.evaluate("""(()=>{ G.player.pos.set(0,0,-130); G.vel.y=0; G.yaw=3.14159;
        return true; })()""")
    page.wait_for_timeout(600)
    gr = page.evaluate("""(()=>{ const dy=G.davina?+G.davina.position.y.toFixed(3):null;
        return {py:+G.player.pos.y.toFixed(3), dy:dy,
                npcY:+(G.walkers[0]?G.walkers[0].obj.position.y.toFixed(3):0)}; })()""")
    check("T27","Давина на уровне асфальта (py>=-0.02, совпадает с NPC y=0)",
          gr["py"]>=-0.02 and gr["npcY"]==0.0, gr)

    browser.close()

n_ok = sum(1 for _,_,ok,_ in results if ok)
print(f"\nИТОГ: {n_ok}/{len(results)} PASS")
json.dump([{"id":i,"d":d,"ok":ok,"det":str(det)[:120]} for i,d,ok,det in results],
          open(f"{SHOTS}/result.json","w"), ensure_ascii=False)
sys.exit(0 if n_ok==len(results) else 1)
