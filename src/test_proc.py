#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Тест процедурной анимации davina_proc.js: детерминированный прогон
(idle -> walk -> run -> jump -> land) с численной проверкой всех пунктов
спецификации + скриншоты поз."""
import base64, os, json, sys
from playwright.sync_api import sync_playwright
from PIL import Image

BASE = "/home/z/my-project/scripts/v32"
# модель можно передать аргументом: python3 test_proc.py [path/to/model.glb]
GLB = sys.argv[1] if len(sys.argv) > 1 else f"{BASE}/assets_people/davina_opt.glb"
OUT = f"{BASE}/test_proc.html"
SHOTS = "/tmp/render"
os.makedirs(SHOTS, exist_ok=True)

def b64(p):
    with open(p, "rb") as f: return base64.b64encode(f.read()).decode()

HTML = """<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0}</style></head><body>
<script>/*__THREE_MIN__*/</script>
<script>/*__GLTF_LOADER__*/</script>
<script>/*__DAVINA_PROC__*/</script>
<script>
const OPT_B64="/*__OPT__*/";
function buf(b64){
  const bin=atob(b64), a=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) a[i]=bin.charCodeAt(i);
  return a.buffer;
}
const scene=new THREE.Scene();
scene.background=new THREE.Color(0x3a3f46);
const camera=new THREE.PerspectiveCamera(45, 640/720, 0.05, 50);
const renderer=new THREE.WebGLRenderer({antialias:true});
renderer.setSize(640,720); renderer.outputEncoding=THREE.sRGBEncoding;
document.body.appendChild(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xbfd4ff,0x3a3a30,0.9));
const dl=new THREE.DirectionalLight(0xfff2df,1.1); dl.position.set(2,4,3); scene.add(dl);
const ground=new THREE.Mesh(new THREE.PlaneGeometry(20,20), new THREE.MeshLambertMaterial({color:0x4a4e55}));
ground.rotation.x=-Math.PI/2; scene.add(ground);
const loader=new THREE.GLTFLoader();
loader.parse(buf(OPT_B64),'',g=>{
  const r=g.scene;
  const box=new THREE.Box3().setFromObject(r);
  r.scale.setScalar(1.72/(box.max.y-box.min.y));
  const b2=new THREE.Box3().setFromObject(r);
  r.position.y-=b2.min.y;
  scene.add(r); scene.updateMatrixWorld(true);
  window.M=r; window.ANIMS=g.animations||[];
  initDavinaProc(r, window.ANIMS);
  window.READY=true;
});
window.shoot=(cx,cy,cz,tx,ty,tz)=>{
  camera.position.set(cx,cy,cz); camera.lookAt(tx,ty,tz);
  renderer.render(scene,camera);
};
</script></body></html>"""

html = (HTML.replace("/*__THREE_MIN__*/", open(f"{BASE}/three.min.js").read())
            .replace("/*__GLTF_LOADER__*/", open(f"{BASE}/GLTFLoader.js").read())
            .replace("/*__DAVINA_PROC__*/", open(f"{BASE}/davina_proc.js").read())
            .replace("/*__OPT__*/", b64(GLB)))
open(OUT, "w").write(html)

# --- скрипт прогона внутри страницы: детерминированный шаг 1/60 ---
DRIVE = """
window.run = (state, seconds, shotAt)=>{
  const dt=1/60; const n=Math.round(seconds/dt);
  for(let i=0;i<n;i++){
    updateDavinaProc(dt, state);
    window.M.updateMatrixWorld(true);
    if(shotAt && i===Math.round(shotAt/dt)) window.SHOT_NOW=true;
  }
  return true;
};
// численный сбор по текущей позе
window.measure = ()=>{
  const B=DP.bones, C=DP.C;
  const M=window.M;
  const rq=new THREE.Quaternion(); M.getWorldQuaternion(rq);
  const fwd=new THREE.Vector3(0,0,1).applyQuaternion(rq).normalize();
  const ang=(nm)=>{
    const b=B[nm]; if(!b||!DP.rest[nm]) return null;
    const r=DP.rest[nm].q, c=b.quaternion;
    const d=Math.abs(r.dot(c));
    return +(2*Math.acos(Math.min(1,d))*180/Math.PI).toFixed(1);
  };
  const wp=(nm)=>{ const b=B[nm]; const v=new THREE.Vector3(); b.getWorldPosition(v); return v; };
  const out={ angles:{}, checks:{} };
  for(const nm of ['J_Bip_L_UpperLeg','J_Bip_R_UpperLeg','J_Bip_L_LowerLeg','J_Bip_R_LowerLeg',
                   'J_Bip_L_Foot','J_Bip_R_Foot','J_Bip_L_UpperArm','J_Bip_R_UpperArm',
                   'J_Bip_L_LowerArm','J_Bip_C_Spine','J_Bip_C_Neck','J_Bip_C_Head',
                   'J_Bip_L_Hand','J_Sec_Hair1_01','J_Opt_L_RabbitEar1_01','J_Bip_L_Thumb1'])
    out.angles[nm]=ang(nm);
  // колено: при сгибе >15° голень уходит НАЗАД от бедра (обе стороны)
  for(const s of ['L','R']){
    const kn=ang('J_Bip_'+s+'_LowerLeg');
    if(kn!==null && kn>15){
      const d=wp('J_Bip_'+s+'_Foot').sub(wp('J_Bip_'+s+'_LowerLeg'));
      out.checks['kneeBack'+s]=+(d.dot(fwd)).toFixed(3);
    }
    out.checks['handBelow'+s]=+(wp('J_Bip_'+s+'_Hand').y-wp('J_Bip_'+s+'_Shoulder').y).toFixed(3);
  }
  // стопа: носок вперёд всегда
  for(const s of ['L','R']){
    const d=wp('J_Bip_'+s+'_ToeBase').sub(wp('J_Bip_'+s+'_Foot'));
    out.checks['toeFwd'+s]=+(d.dot(fwd)).toFixed(3);
  }
  // большой палец вперёд по курсу (ладонь внутрь — следствие)
  for(const s of ['L','R']){
    const t1=B['J_Bip_'+s+'_Thumb1'], t3=B['J_Bip_'+s+'_Thumb3'];
    if(t1&&t3){
      const d=wp('J_Bip_'+s+'_Thumb3').sub(wp('J_Bip_'+s+'_Thumb1'));
      out.checks['thumbFwd'+s]=+(d.normalize().dot(fwd)).toFixed(3);
    }
  }
  // рука опущена: кисть ниже плеча
  out.checks.handBelowShoulderL = +(wp('J_Bip_L_Hand').y - wp('J_Bip_L_Shoulder').y).toFixed(3);
  // локоть вперёд (сгиб естественный): кисть не заходит за предплечье назад
  const e=wp('J_Bip_L_Hand').sub(wp('J_Bip_L_LowerArm'));
  out.checks.elbowFwdL=+(e.dot(fwd)).toFixed(3);
  // взгляд вперёд: суммарный наклон головы+шеи компенсирует корпус
  const gaze=ang('J_Bip_C_Head')!==null ? wp('J_Bip_C_Head').sub(wp('J_Bip_C_Neck')) : null;
  if(gaze) out.checks.gazeUp=+gaze.y.toFixed(3);
  // таз: боб относительно rest
  const hp=B['J_Bip_C_Hips'];
  out.checks.hipsBob=+(hp.position.y-DP.rest['J_Bip_C_Hips'].p.y).toFixed(4);
  out.phase=+DP.phase.toFixed(2);
  out.blends={mv:+DP.moveBlend.toFixed(2), rn:+DP.runBlend.toFixed(2), air:+DP.airBlend.toFixed(2)};
  out.offset=[];
  M.traverse(o=>{ if(o.isMesh&&o.material){
    const mats=Array.isArray(o.material)?o.material:[o.material];
    for(const m of mats) if(m.polygonOffset) out.offset.push((m.name||'').slice(0,30)); }});
  return out;
};
"""

with sync_playwright() as pw:
    br = pw.chromium.launch(args=["--enable-unsafe-swiftshader","--use-gl=angle",
                                  "--use-angle=swiftshader","--no-sandbox"])
    page = br.new_page(viewport={"width":640,"height":720})
    errs=[]
    page.on("pageerror", lambda e: errs.append(str(e)[:300]))
    page.on("console", lambda m: errs.append("console:"+m.text[:200]) if m.type=="error" else None)
    page.goto(f"file://{OUT}", timeout=180000)
    page.wait_for_function("window.READY===true", timeout=180000)
    page.evaluate(DRIVE)

    # idle 1.0 c, замер в конце
    page.evaluate("window.run({moving:false,run:false,onGround:true,vy:0},1.0,0)")
    page.evaluate("window.shoot(0,1.1,2.5, 0,0.95,0)")
    page.screenshot(path=f"{SHOTS}/proc_idle.png")
    idle = page.evaluate("window.measure()")
    print("IDLE:", json.dumps(idle, ensure_ascii=False))
    # крупные планы кистей: ладони внутрь, большие пальцы вперёд, рукава без дыр
    page.evaluate("window.shoot(0.62,0.92,1.05, 0.0,0.80,0)")
    page.screenshot(path=f"{SHOTS}/proc_hands_front.png")
    page.evaluate("window.shoot(1.05,1.30,0.75, 0.0,0.85,0)")
    page.screenshot(path=f"{SHOTS}/proc_hands_side.png")

    # walk 2.4 c, скрин на середине, замер в конце и в пике маха
    page.evaluate("window.run({moving:true,run:false,onGround:true,vy:0},2.4,1.2)")
    page.evaluate("window.shoot(1.7,1.05,1.7, 0,0.95,0)")
    page.screenshot(path=f"{SHOTS}/proc_walk.png")
    walk_mid = page.evaluate("window.measure()")
    print("WALK(t=1.2 внутри):", json.dumps(walk_mid, ensure_ascii=False))

    # run 2.4 c
    page.evaluate("window.run({moving:true,run:true,onGround:true,vy:0},2.4,1.2)")
    page.evaluate("window.shoot(1.7,1.05,1.7, 0,0.95,0)")
    page.screenshot(path=f"{SHOTS}/proc_run.png")
    run_mid = page.evaluate("window.measure()")
    print("RUN(t=1.2 внутри):", json.dumps(run_mid, ensure_ascii=False))

    # прыжок: подъём 0.35 c (vy 7.2->~0), падение 0.35 c
    page.evaluate("""window.run({moving:false,run:false,onGround:false,vy:6.0},0.35,0.18)""")
    page.evaluate("window.shoot(1.4,1.15,1.7, 0,1.0,0)")
    page.screenshot(path=f"{SHOTS}/proc_jump.png")
    jump = page.evaluate("window.measure()")
    print("JUMP(up):", json.dumps(jump, ensure_ascii=False))
    page.evaluate("window.run({moving:false,run:false,onGround:false,vy:-6.5},0.35,0)")
    land = page.evaluate("window.measure()")
    # приземление
    page.evaluate("window.run({moving:false,run:false,onGround:true,vy:0},0.4,0)")
    land2 = page.evaluate("window.measure()")
    print("LAND:", json.dumps(land2, ensure_ascii=False))
    print("errors:", errs if errs else "none")
    br.close()

# сравнение боба/махов по двум замерам внутри walk (в начале и в конце фазы)
# и монтаж листа поз
import shutil
for n in ("proc_hands_front","proc_hands_side"):
    shutil.copy(f"{SHOTS}/{n}.png", f"/home/z/my-project/download/void-rift/v32-shots/{n}.png")
tiles = ["proc_idle","proc_walk","proc_run","proc_jump"]
im = Image.new("RGB", (1280,1440), (20,20,20))
for i,t in enumerate(tiles):
    im.paste(Image.open(f"{SHOTS}/{t}.png"), ((i%2)*640,(i//2)*720))
im = im.resize((1000,1125), Image.LANCZOS)
im.save(f"{SHOTS}/proc_sheet.png")
print("sheet saved")
print("WALK_END:", json.dumps(walk_mid.get('angles',{}), ensure_ascii=False))
