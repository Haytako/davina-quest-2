#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Диагностика v34: (1) амплитуда маха рук по фазам шага + джиттер кисти;
(2) разрывы одежды у бёдер и ботинок — крупные планы в крайних фазах."""
import base64, os, json, sys
from playwright.sync_api import sync_playwright
from PIL import Image

BASE = "/home/z/my-project/scripts/v32"
GLB = sys.argv[1] if len(sys.argv) > 1 else f"{BASE}/assets_people/davina_v2.glb"
OUT = f"{BASE}/test_diag34.html"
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
const camera=new THREE.PerspectiveCamera(45, 640/720, 0.02, 50);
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

DRIVE = """
window.run = (state, seconds)=>{
  const dt=1/60; const n=Math.round(seconds/dt);
  for(let i=0;i<n;i++){ updateDavinaProc(dt, state); window.M.updateMatrixWorld(true); }
  return DP.phase;
};
// замер рук: угол от rest для плеча/предплечья/кисти + ладонь-внутрь + позиции
window.measureArms = ()=>{
  const B=DP.bones, C=DP.C;
  const ang=(nm)=>{ const b=B[nm]; if(!b||!DP.rest[nm]) return null;
    const r=DP.rest[nm].q, c=b.quaternion;
    const d=Math.abs(r.dot(c));
    return +(2*Math.acos(Math.min(1,d))*180/Math.PI).toFixed(1); };
  const wp=(nm)=>{ const v=new THREE.Vector3(); B[nm].getWorldPosition(v); return v; };
  const out={ph:+DP.phase.toFixed(2), mv:+DP.moveBlend.toFixed(2), rn:+DP.runBlend.toFixed(2)};
  for(const s of ['L','R']){
    out['ua'+s]=ang('J_Bip_'+s+'_UpperArm');
    out['la'+s]=ang('J_Bip_'+s+'_LowerArm');
    out['hd'+s]=ang('J_Bip_'+s+'_Hand');
    out['sh'+s]=ang('J_Bip_'+s+'_Shoulder');
    // вылет кисти от бедра (видимость маха сзади): z кисти минус z бедра
    const hz=wp('J_Bip_'+s+'_Hand'), hp=wp('J_Bip_'+s+'_UpperLeg');
    out['hdFwd'+s]=+(hz.z-hp.z).toFixed(3);
    out['hdOut'+s]=+((s==='L'?1:-1)*(hz.x-hp.x)).toFixed(3);
    // локоть: угол между (плечо->локоть) и (локоть->кисть)
    const e=wp('J_Bip_'+s+'_LowerArm');
    const v1=e.clone().sub(wp('J_Bip_'+s+'_UpperArm')).normalize();
    const v2=hz.clone().sub(e).normalize();
    out['elbAng'+s]=+(Math.acos(Math.max(-1,Math.min(1,v1.dot(v2))))*180/Math.PI).toFixed(1);
  }
  return out;
};
"""

with sync_playwright() as pw:
    br = pw.chromium.launch(args=["--enable-unsafe-swiftshader","--use-gl=angle",
                                  "--use-angle=swiftshader","--no-sandbox"])
    page = br.new_page(viewport={"width":640,"height":720})
    errs=[]
    page.on("pageerror", lambda e: errs.append(str(e)[:200]))
    page.goto(f"file://{OUT}", timeout=180000)
    page.wait_for_function("window.READY===true", timeout=180000)
    page.evaluate(DRIVE)

    # --- 1. мах рук: walk, 8 фаз цикла ---
    page.evaluate("window.run({moving:false,run:false,onGround:true,vy:0},0.3)")
    samples=[]
    for i in range(9):
        page.evaluate("window.run({moving:true,run:false,onGround:true,vy:0},0.109)")
        samples.append(page.evaluate("window.measureArms()"))
    print("WALK ARMS:")
    for s in samples: print("  ", json.dumps(s))
    # --- run, 8 фаз ---
    page.evaluate("window.run({moving:true,run:true,onGround:true,vy:0},0.2)")
    samples_r=[]
    for i in range(9):
        page.evaluate("window.run({moving:true,run:true,onGround:true,vy:0},0.0785)")
        samples_r.append(page.evaluate("window.measureArms()"))
    print("RUN ARMS:")
    for s in samples_r: print("  ", json.dumps(s))
    # --- idle джиттер кисти: 10 кадров по 1/60 с ---
    page.evaluate("window.run({moving:false,run:false,onGround:true,vy:0},0.5)")
    jit=[]
    for i in range(10):
        page.evaluate("window.run({moving:false,run:false,onGround:true,vy:0},0.0167)")
        jit.append(page.evaluate("window.measureArms()"))
    hs=[s['hdL'] for s in jit]; hr=[s['hdR'] for s in jit]
    print("IDLE hand jitter L:", hs, "R:", hr)

    # --- 2. разрывы: крайние фазы walk ---
    # фаза 1: макс мах вперёд L ноги (sin(ph)=1)
    page.evaluate("""(()=>{ // докрутить фазу до pi/2: DP.phase управляется run()
      })()""")
    ph0 = page.evaluate("DP.phase")
    # (фаза уже накручена; снимаем в текущей фазе + двигаем на четверть цикла)
    page.evaluate("window.run({moving:true,run:false,onGround:true,vy:0},0.109)")
    page.evaluate("window.shoot(1.15,0.95,0.35, 0,0.86,0)")
    page.screenshot(path=f"{SHOTS}/diag_hips_side.png")
    page.evaluate("window.shoot(0.25,1.02,-1.15, 0,0.86,0)")
    page.screenshot(path=f"{SHOTS}/diag_hips_back.png")
    page.evaluate("window.shoot(0.85,0.30,0.75, 0,0.07,0)")
    page.screenshot(path=f"{SHOTS}/diag_boots_side.png")
    page.evaluate("window.shoot(0.15,0.28,-0.95, 0,0.07,0)")
    page.screenshot(path=f"{SHOTS}/diag_boots_back.png")
    # фаза 2: противоположный мах
    page.evaluate("window.run({moving:true,run:false,onGround:true,vy:0},0.435)")
    page.evaluate("window.shoot(1.15,0.95,0.35, 0,0.86,0)")
    page.screenshot(path=f"{SHOTS}/diag_hips_side2.png")
    page.evaluate("window.shoot(0.85,0.30,0.75, 0,0.07,0)")
    page.screenshot(path=f"{SHOTS}/diag_boots_side2.png")
    # бег крупно ботинки
    page.evaluate("window.run({moving:true,run:true,onGround:true,vy:0},0.15)")
    page.evaluate("window.shoot(0.85,0.30,0.75, 0,0.07,0)")
    page.screenshot(path=f"{SHOTS}/diag_boots_run.png")
    print("errors:", errs if errs else "none")
    br.close()

# монтаж 2 листов: бёдра (side, side2, back), ботинки (side, side2, back, run)
def sheet(tiles, out, cols=2):
    ims=[Image.open(f"{SHOTS}/{t}.png") for t in tiles]
    rows=(len(ims)+cols-1)//cols
    im=Image.new("RGB",(640*cols,720*rows),(15,15,15))
    for i,t in enumerate(ims): im.paste(t,((i%cols)*640,(i//cols)*720))
    im=im.resize((640*cols//2, 720*rows//2), Image.LANCZOS)
    im.save(f"{SHOTS}/{out}")
sheet(["diag_hips_side","diag_hips_side2","diag_hips_back","diag_boots_side"], "diag_sheet_hips.png")
sheet(["diag_boots_side","diag_boots_side2","diag_boots_back","diag_boots_run"], "diag_sheet_boots.png")
print("sheets saved")
