#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Точечная верификация v34 на реальном билде: T14 (NPC mixer, 20-кадровые
окна), T15 (походка, 30+4x8 кадров, пик маха), T27 (уровень асфальта) +
скриншот шага со спины. Фон: полный набор 27/27 прошёл на v33 (город в v34
не менялся); здесь проверяется только дельта davina_proc.js."""
import os, sys, json, base64
sys.path.insert(0, "/home/z/my-project/scripts/v32")
from playwright.sync_api import sync_playwright

URL = "file:///home/z/my-project/download/void-rift/dist/void-rift-v34.html"
SHOTS = "/home/z/my-project/download/void-rift/v32-shots"
results = []
def check(name, desc, ok, detail=""):
    results.append((name, desc, bool(ok), detail))
    print("  [%s] %s %s" % ("PASS" if ok else "FAIL", desc, str(detail)[:200]))

def _shot(page, path):
    data = page.evaluate("""(()=>{ G.renderer.render(G.scene, G.camera);
        return G.renderer.domElement.toDataURL('image/png'); })()""")
    with open(path, 'wb') as f:
        f.write(base64.b64decode(data.split(',', 1)[1]))

with sync_playwright() as pw:
    browser = pw.chromium.launch(args=["--enable-unsafe-swiftshader","--use-gl=angle",
                                       "--use-angle=swiftshader","--no-sandbox"])
    page = browser.new_page(viewport={"width":640,"height":360})
    errs=[]
    page.on("pageerror", lambda e: errs.append(str(e)[:300]))
    page.goto(URL, timeout=120000)
    page.wait_for_function("typeof startGame==='function'", timeout=60000)
    page.evaluate("startGame()")
    page.evaluate("""(()=>{ const f0=G.frames||0;
      setTimeout(()=>{ if((G.frames||0)-f0<3 && !window.__pump){
        window.__pump=setTimeout(function pump(){
          tick(Math.min(0.05, G.clock.getDelta())); setTimeout(pump, 30); }, 30);
      } }, 2500); })()""")
    try:
        page.wait_for_function("window.CITY_STATS && CITY_STATS.persons>=12 && CITY_STATS.davinaReady===1", timeout=60000)
    except Exception:
        pass

    # T14: NPC mixer за два окна по 20 кадров
    page.evaluate("window.__f0=G.frames||0")
    page.wait_for_function("(G.frames||0)-(window.__f0||0)>=20", timeout=300000)
    tt1 = page.evaluate("G.walkers[0].mixer.time")
    page.evaluate("window.__f0=G.frames||0")
    page.wait_for_function("(G.frames||0)-(window.__f0||0)>=20", timeout=300000)
    tt2 = page.evaluate("+G.walkers[0].mixer.time.toFixed(3)")
    check("T14","NPC анимация идёт (mixer.time растёт за 20 кадров)",
          tt2>tt1+0.04, {"t1":float(tt1),"t2":tt2})

    # T15: походка — 30 кадров разгон + 4 окна по 8 кадров (пик маха)
    page.evaluate("G.player.pos.set(0,0,-130); G.vel.y=0; G.yaw=3.14159;")
    page.keyboard.down("KeyW")
    MEAS = """(()=>{
        return {mv:DP.moveBlend, ph:DP.phase,
                hipL:(()=>{ const b=DP.bones['J_Bip_L_UpperLeg']; const r=DP.rest['J_Bip_L_UpperLeg'].q;
                  return +(2*Math.acos(Math.min(1,Math.abs(r.dot(b.quaternion))))*180/Math.PI).toFixed(1); })(),
                armL:(()=>{ const b=DP.bones['J_Bip_L_UpperArm']; const r=DP.rest['J_Bip_L_UpperArm'].q;
                  return +(2*Math.acos(Math.min(1,Math.abs(r.dot(b.quaternion))))*180/Math.PI).toFixed(1); })()}; })()"""
    page.evaluate("window.__f0=G.frames||0")
    page.wait_for_function("(G.frames||0)-(window.__f0||0)>=30", timeout=300000)
    walk = page.evaluate(MEAS)
    hipMax = walk["hipL"]
    for i in range(4):
        page.evaluate("window.__f0=G.frames||0")
        page.wait_for_function("(G.frames||0)-(window.__f0||0)>=8", timeout=300000)
        w2 = page.evaluate(MEAS)
        walk = {"mv": w2["mv"], "ph": w2["ph"]}
        hipMax = max(hipMax, w2["hipL"])
        if i == 2: _shot(page, f"{SHOTS}/v34_walk_behind.png")
    page.keyboard.up("KeyW")
    walk["hipMax"] = hipMax
    check("T15","Давина идёт: moveBlend>0.9, фаза>0.5, пик маха бедра >10°",
          walk["mv"]>0.9 and walk["ph"]>0.5 and hipMax>10, walk)

    # T27: уровень асфальта
    page.evaluate("G.player.pos.set(0,0,-130); G.vel.y=0;")
    page.wait_for_timeout(600)
    gr = page.evaluate("""(()=>{ return {py:+G.player.pos.y.toFixed(3),
        dy:G.davina?+G.davina.position.y.toFixed(3):null,
        npcY:+(G.walkers[0]?G.walkers[0].obj.position.y.toFixed(3):0)}; })()""")
    check("T27","Давина на уровне асфальта (py>=-0.02, NPC y=0)",
          gr["py"]>=-0.02 and gr["npcY"]==0.0, gr)

    check("T11","нет JS-ошибок", len(errors if False else errs)==0, errs[:3])
    browser.close()

n_ok = sum(1 for _,_,ok,_ in results if ok)
print(f"\nИТОГ: {n_ok}/{len(results)} PASS")
json.dump([{"id":i,"d":d,"ok":ok,"det":str(det)[:120]} for i,d,ok,det in results],
          open(f"{SHOTS}/result_v34_targeted.json","w"), ensure_ascii=False)
sys.exit(0 if n_ok==len(results) else 1)
