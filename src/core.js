// ============================================================
// DAVINA QUEST 2 v32 — CORE: движок (three.js), рельеф slowroads,
// дорога за горизонт, зимние деревья, снег, Давина от третьего
// лица со скелетными анимациями. Ночь сочельника: матовый свет,
// emissive только у окон/вывесок/гирлянд. Никакого стробоскопа.
// ============================================================
'use strict';
const G = {
  scene:null, camera:null, renderer:null, clock:null,
  colliders:[],   // {minX,maxX,minZ,maxZ,top} — непроходимые сверху вещи
  walkers:[],     // люди (обновление каждый кадр)
  movers:[],      // прочие анимации (поезд и т.п.)
  keys:{}, yaw:0, pitch:0, vel:new THREE.Vector3(),
  onGround:true, locked:false,
  stats:{buildings:0,persons:0,trees:0,colliders:0,draw:0,tris:0,
         snowPts:0,davinaReady:0,decorTrees:0,decorBulbs:0,decorWreaths:0,decorPosters:0},
  davina:null, mixer:null, actions:null, curAction:null, modelYaw:Math.PI,
  sunDir:new THREE.Vector3(0.45,0.62,0.28).normalize(),
};

// ---------- утилиты ----------
const CITY_RECT = {x0:-250,x1:250,z0:-275,z1:255}; // плоский город
function distToCityRect(x,z){
  const dx = Math.max(CITY_RECT.x0-x, 0, x-CITY_RECT.x1);
  const dz = Math.max(CITY_RECT.z0-z, 0, z-CITY_RECT.z1);
  return Math.hypot(dx,dz);
}
function smoothstep(a,b,x){ const t=Math.min(1,Math.max(0,(x-a)/(b-a))); return t*t*(3-2*t); }

// value-noise + fbm
function hash2(x,y){
  let n = Math.sin(x*127.1 + y*311.7)*43758.5453;
  return n - Math.floor(n);
}
function vnoise(x,y){
  const xi=Math.floor(x), yi=Math.floor(y), xf=x-xi, yf=y-yi;
  const u=xf*xf*(3-2*xf), v=yf*yf*(3-2*yf);
  const a=hash2(xi,yi), b=hash2(xi+1,yi), c=hash2(xi,yi+1), d=hash2(xi+1,yi+1);
  return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v;
}
function fbm(x,y){
  let f=0, amp=1, freq=1, tot=0;
  for(let o=0;o<3;o++){ f+=vnoise(x*freq,y*freq)*amp; tot+=amp; amp*=0.5; freq*=2.1; }
  return f/tot;
}
// высота рельефа: город — плита на -0.18м (под асфальтом), вокруг холмы
function terrainH(x,z){
  const CITY_Y=-0.18;
  const d = distToCityRect(x,z);
  const mask = smoothstep(40,150,d);
  if(mask<=0) return CITY_Y;
  const base = (fbm(x/300+7.3, z/300+3.1)-0.5)*52
             + (fbm(x/110+11.7, z/110+5.9)-0.5)*15
             + (fbm(x/38+2.2,  z/38+9.4)-0.5)*3.2;
  const ridge = smoothstep(430,950,d)*55;   // далёкий хребет за туманом
  return CITY_Y + mask*(Math.max(0.4,(base+ridge))-CITY_Y);
}

// ---------- рендер ----------
function initRenderer(){
  const canvas = document.getElementById('game-canvas');
  const r = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'});
  r.setSize(innerWidth, innerHeight);
  r.setPixelRatio(Math.min(devicePixelRatio,2));
  r.outputEncoding = THREE.sRGBEncoding;
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.05;
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFSoftShadowMap;
  G.renderer = r;

  G.scene = new THREE.Scene();
  G.scene.fog = new THREE.Fog(0x2a3450, 220, 880);
  G.camera = new THREE.PerspectiveCamera(72, innerWidth/innerHeight, 0.1, 1600);
  G.camera.position.set(0,1.68,-140);
  G.clock = new THREE.Clock();

  addEventListener('resize', ()=>{
    G.camera.aspect = innerWidth/innerHeight; G.camera.updateProjectionMatrix();
    r.setSize(innerWidth, innerHeight);
  });
}

// ---------- небо (ночь сочельника: синий градиент, луна, звёзды) ----------
function initSky(){
  const geo = new THREE.SphereGeometry(900, 28, 14);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite:false, fog:false,
    uniforms:{ moonDir:{value:G.sunDir.clone()} },
    vertexShader:`varying vec3 vDir; void main(){ vDir=normalize(position);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader:`
      varying vec3 vDir; uniform vec3 moonDir;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        float h = clamp(vDir.y, -0.2, 1.0);
        vec3 horizon = vec3(0.165,0.205,0.315);
        vec3 zenith  = vec3(0.030,0.048,0.100);
        vec3 col = mix(horizon, zenith, pow(max(h,0.0),0.50));
        if(h<0.0) col = mix(horizon, vec3(0.10,0.115,0.15), clamp(-h*4.0,0.0,1.0));
        // звёзды (мелкие, спокойные — без мерцания)
        vec2 cell = floor(vDir.xz/vDir.y*90.0 + vDir.y*13.0);
        float st = hash(cell);
        col += vec3(0.85,0.88,1.0)*step(0.992,st)*0.30*smoothstep(0.16,0.42,h);
        // луна: диск + мягкий ореол
        float s = max(dot(vDir, moonDir), 0.0);
        col += vec3(0.93,0.96,1.0)*pow(s,1600.0)*0.85;
        col += vec3(0.55,0.65,0.85)*pow(s,28.0)*0.12;
        gl_FragColor = vec4(col,1.0);
      }`
  });
  const dome = new THREE.Mesh(geo, mat);
  G.scene.add(dome);
  G.skyDome = dome;
}

// ---------- свет: лунная ночь (тени мягкие, всё матовое) ----------
function initLights(){
  const hemi = new THREE.HemisphereLight(0x55688e, 0x252a34, 0.55);
  G.scene.add(hemi);
  const moon = new THREE.DirectionalLight(0xa9bde2, 0.55);
  moon.position.set(-170,220,80);
  moon.castShadow = true;
  // headless-проверка (SwiftShader, CPU): 1024 вместо 2048 — в 4 раза меньше
  // память/время на shadow-pass; у игрока с реальным GPU качество полное
  const headless = /HeadlessChrome/.test(navigator.userAgent);
  moon.shadow.mapSize.set(headless?1024:2048, headless?1024:2048);
  const c = moon.shadow.camera;
  c.left=-300; c.right=300; c.top=300; c.bottom=-300; c.near=20; c.far=700;
  moon.shadow.bias = -0.0007; moon.shadow.normalBias = 0.03;
  G.scene.add(moon);
  G.scene.add(moon.target);
  G.sunLight = moon;
}

// ---------- земля: рельеф с вершинными цветами ----------
function initTerrain(){
  const W=1500, SEG=150;
  const geo = new THREE.PlaneGeometry(W, W, SEG, SEG);
  geo.rotateX(-Math.PI/2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count*3);
  const cA=new THREE.Color(0x3d5a2e), cB=new THREE.Color(0x5c5a2c), cC=new THREE.Color(0x2f4224);
  const cSnow=new THREE.Color(0xe8edf3);
  const tmp=new THREE.Color();
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), z=pos.getZ(i);
    const y=terrainH(x,z);
    pos.setY(i,y);
    const n = fbm(x/70+3.3, z/70+8.8);
    tmp.copy(cA).lerp(cB, smoothstep(0.30,0.78,n));
    tmp.lerp(cC, smoothstep(6,26,y)*0.55);       // выше — темнее/суше
    tmp.multiplyScalar(0.85+0.30*hash2(Math.round(x*2.3),Math.round(z*2.3)));
    // декабрь: доля снежного покрова пятнами, гуще на холмах
    const snowMix = Math.min(0.92,
      smoothstep(0.42,0.75, fbm(x/60+21.3, z/60+7.7))*0.72 + smoothstep(5,24,y)*0.28);
    tmp.lerp(cSnow, snowMix);
    colors[i*3]=tmp.r; colors[i*3+1]=tmp.g; colors[i*3+2]=tmp.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors,3));
  geo.computeVertexNormals();
  // шум-карта поверх вершинных цветов: мягкая пятнистость травы/снега (не плоская заливка)
  const terrNoise=canvasTex('terrnoise',256,256,(g,w,h)=>{
    g.fillStyle='#ffffff'; g.fillRect(0,0,w,h);
    for(let i=0;i<46;i++){
      const x=Math.random()*w, y=Math.random()*h, r=14+Math.random()*44;
      const gr=g.createRadialGradient(x,y,0,x,y,r);
      gr.addColorStop(0, Math.random()<0.5?'rgba(70,80,60,0.10)':'rgba(255,255,255,0.10)');
      gr.addColorStop(1,'rgba(0,0,0,0)');
      g.fillStyle=gr; g.beginPath(); g.arc(x,y,r,0,6.29); g.fill();
    }
    for(let i=0;i<1600;i++){
      g.fillStyle=`rgba(60,70,55,${0.04+Math.random()*0.08})`;
      g.fillRect(Math.random()*w,Math.random()*h,1.4,1.4);
    }
  });
  terrNoise.wrapS=terrNoise.wrapT=THREE.RepeatWrapping;
  terrNoise.repeat.set(110,110);                 // тайл ~13.6 м на поле 1500 м
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({vertexColors:true, map:terrNoise}));
  mesh.receiveShadow = true;
  G.scene.add(mesh);
}

// ---------- дорога на юг (как в slowroads: уходит за горизонт) ----------
function initRoad(){
  const pts = [
    new THREE.Vector3(0,0,255), new THREE.Vector3(18,0,330),
    new THREE.Vector3(90,0,430), new THREE.Vector3(230,0,540),
    new THREE.Vector3(420,0,660), new THREE.Vector3(640,0,760),
    new THREE.Vector3(860,0,900),
  ].map(p=>{ p.y = terrainH(p.x,p.z); return p; });
  const curve = new THREE.CatmullRomCurve3(pts);
  const NSEG=240, HALF=4.5, SKIRT=3.4;
  const verts=[], uvs=[], idx=[], skirtIdx=[], skirtVerts=[];
  for(let i=0;i<=NSEG;i++){
    const t=i/NSEG, p=curve.getPoint(t), tan=curve.getTangent(t).normalize();
    const side=new THREE.Vector3(-tan.z,0,tan.x).normalize();
    const pL=p.clone().addScaledVector(side,HALF), pR=p.clone().addScaledVector(side,-HALF);
    pL.y=terrainH(pL.x,pL.z)+0.18; pR.y=terrainH(pR.x,pR.z)+0.18;
    p.y=(pL.y+pR.y)/2;
    verts.push(pL.x,pL.y,pL.z, p.x,p.y+0.05,p.z, pR.x,pR.y,pR.z);
    const v=t*NSEG*0.28;
    uvs.push(0,v, 0.5,v, 1,v);
    // юбка-насыпь: наружный край утоплен под землю — не видно на плоском рельефе
    const qL=p.clone().addScaledVector(side,HALF+SKIRT), qR=p.clone().addScaledVector(side,-HALF-SKIRT);
    qL.y=terrainH(qL.x,qL.z)-0.35; qR.y=terrainH(qR.x,qR.z)-0.35;
    skirtVerts.push(pL.x,pL.y-0.14,pL.z, qL.x,qL.y,qL.z, qR.x,qR.y,qR.z, pR.x,pR.y-0.14,pR.z);
    if(i<NSEG){
      const a=i*3;
      for(const off of [0,3,1, 1,3,4, 1,4,2, 2,4,5]) idx.push(a+off);
      const b=i*4;
      skirtIdx.push(b,b+1,b+3, b+3,b+1,b+4, b+1,b+2,b+4, b+4,b+2,b+7, b+2,b+6,b+7, b+3,b+4,b+7, b+3,b+7,b+6);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts,3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs,2));
  geo.setIndex(idx); geo.computeVertexNormals();
  const tex = roadTexture();
  tex.wrapS=THREE.RepeatWrapping; tex.wrapT=THREE.RepeatWrapping;
  const road=new THREE.Mesh(geo, new THREE.MeshLambertMaterial({map:tex}));
  road.receiveShadow=true;
  G.scene.add(road);

  const sg=new THREE.BufferGeometry();
  sg.setAttribute('position', new THREE.Float32BufferAttribute(skirtVerts,3));
  sg.setIndex(skirtIdx); sg.computeVertexNormals();
  const skirt=new THREE.Mesh(sg, new THREE.MeshLambertMaterial({color:0x6e6a52}));
  skirt.receiveShadow=true;
  G.scene.add(skirt);
}
function roadTexture(){
  const c=document.createElement('canvas'); c.width=128; c.height=256;
  const g=c.getContext('2d');
  g.fillStyle='#565a60'; g.fillRect(0,0,128,256);
  for(let i=0;i<700;i++){ // зерно асфальта
    g.fillStyle=`rgba(${200+Math.random()*40|0},${200+Math.random()*40|0},${205+Math.random()*40|0},${0.05+Math.random()*0.06})`;
    g.fillRect(Math.random()*128, Math.random()*256, 1.6, 1.6);
  }
  g.fillStyle='#d8c24a'; // центральный прерывистый жёлтый
  for(let y=0;y<256;y+=64) g.fillRect(62,y+8,4,40);
  g.fillStyle='#ece9e2'; g.fillRect(6,0,3,256); g.fillRect(119,0,3,256);
  const t=new THREE.CanvasTexture(c); t.encoding=THREE.sRGBEncoding;
  t.wrapS=THREE.RepeatWrapping; t.wrapT=THREE.RepeatWrapping;
  return t;
}

// ---------- v42: загрузка GLB-ассетов ФАЙЛАМИ из assets/ (не base64) ----------
// Тяжёлые модели — отдельные файлы рядом с index.html (браузер кеширует их,
// исходник игры не раздувается на десятки мегабайт). window.DQ_ASSETS задаёт
// манифест: { имя: 'assets/xxx.glb' } — в игре, или 'data:...;base64,...' —
// в тестовом стенде. Новая модель будущего NPC = файл в assets/ + строка тут.
function dpLoadGLB(name, ok, fail){
  const src = (typeof DQ_ASSETS!=='undefined') && DQ_ASSETS[name];
  if(!src){ if(fail) fail(new Error('DQ_ASSETS: нет ассета "'+name+'"')); return; }
  const loader=new THREE.GLTFLoader();
  if(src.slice(0,5)==='data:'){            // стенд: инлайн без сети
    const bin=atob(src.split('base64,')[1]);
    const buf=new Uint8Array(bin.length);
    for(let i=0;i<bin.length;i++) buf[i]=bin.charCodeAt(i);
    loader.parse(buf.buffer,'',ok,fail);
  } else {                                  // игра: обычный файл по HTTP
    loader.load(src, ok, undefined, fail);
  }
}

// ---------- деревья за городом: модели Quaternius, слитые в одномеши ----------
// country_1..4.glb — одиночный меш с вершинными цветами (merge_country_trees.py):
// 4 InstancedMesh вместо прежних «стволов-столбов с шарами-кронами»
const COUNTRY_TREE_FILES=['country_1','country_2','country_3','country_4'];
const COUNTRY_TREE_COUNT=[75,60,55,40];  // всего ~230
function initTrees(){
  let left=COUNTRY_TREE_FILES.length;
  COUNTRY_TREE_FILES.forEach((name,vi)=>{
    dpLoadGLB(name, gltf=>{
      let geo=null, mat=null;
      gltf.scene.traverse(o=>{ if(o.isMesh && !geo){ geo=o.geometry; mat=o.material; } });
      if(!geo) return;
      mat=mat.clone(); mat.vertexColors=true;
      const box=geo.boundingBox || geo.computeBoundingBox();
      const h=geo.boundingBox.max.y-geo.boundingBox.min.y || 2.5;
      const COUNT=COUNTRY_TREE_COUNT[vi];
      const inst=new THREE.InstancedMesh(geo, mat, COUNT);
      const m=new THREE.Matrix4(), q=new THREE.Quaternion(),
            s=new THREE.Vector3(), pv=new THREE.Vector3();
      const AXIS=new THREE.Vector3(0,1,0);
      let placed=0, tries=0;
      while(placed<COUNT && tries<6000){
        tries++;
        const x=(Math.random()*2-1)*720, z=(Math.random()*2-1)*720;
        if(distToCityRect(x,z)<150) continue;
        const y=terrainH(x,z);
        if(y<0.4) continue;
        const sc=(5.5+Math.random()*7.5)/h;   // высота 5.5..13 м
        q.setFromAxisAngle(AXIS, Math.random()*Math.PI*2);
        pv.set(x,y-0.15,z); s.set(sc,sc,sc);
        m.compose(pv,q,s);
        inst.setMatrixAt(placed,m);
        placed++;
      }
      inst.count=placed;
      // тени у загородных инстансов выключены: 230 моделей × shadow-pass роняли
      // SwiftShader-кадр до 30+ с; ночью за городом тени всё равно не читаются
      inst.castShadow=false; inst.receiveShadow=false;
      G.scene.add(inst);
      G.stats.trees=(G.stats.trees||0)+placed;
      G.stats.countryModels=(G.stats.countryModels||0)+1;
      if(--left===0) window.CITY_STATS=G.stats;
    },()=>{ console.warn('загородное дерево не декодировано:', name); if(--left===0) window.CITY_STATS=G.stats; });
  });
}

// ---------- коллизии ----------
function addCollider(minX,minZ,maxX,maxZ,top){
  G.colliders.push({minX:Math.min(minX,maxX),maxX:Math.max(minX,maxX),
                    minZ:Math.min(minZ,maxZ),maxZ:Math.max(minZ,maxZ),top});
  G.stats.colliders++;
}
function groundAt(x,z){
  let g = terrainH(x,z);           // город даст плиту -0.18 (под асфальтом)
  // в городе пол = верх асфальта (уровень NPC, y=0): иначе Давина проваливается
  // по колено в дорогу — асфальт/зебра нарисованы на 0.02–0.09 над плитой
  if(g < 0 && distToCityRect(x,z) < 0.5) g = 0;
  for(const c of G.colliders){
    if(x>c.minX-0.3 && x<c.maxX+0.3 && z>c.minZ-0.3 && z<c.maxZ+0.3){
      if(c.top - g <= 0.38 && c.top > g) g = c.top;   // ступенька: бордюр/тротуар
    }
  }
  return g;
}
function resolveXZ(px,pz,py,r){
  for(const c of G.colliders){
    if(py > c.top-0.25) continue;               // выше препятствия — не мешает
    const nx=Math.max(c.minX,Math.min(px,c.maxX));
    const nz=Math.max(c.minZ,Math.min(pz,c.maxZ));
    const dx=px-nx, dz=pz-nz, d2=dx*dx+dz*dz;
    if(d2 < r*r){
      if(d2>1e-6){
        const d=Math.sqrt(d2), push=(r-d)/d;
        px+=dx*push; pz+=dz*push;
      } else {
        // внутри бокса — выталкиваем по ближайшей грани
        const l=px-c.minX, rr=c.maxX-px, f=pz-c.minZ, b=c.maxZ-pz;
        const m=Math.min(l,rr,f,b);
        if(m===l)px=c.minX-r; else if(m===rr)px=c.maxX+r;
        else if(m===f)pz=c.minZ-r; else pz=c.maxZ+r;
      }
    }
  }
  return [px,pz];
}

// ---------- игрок: Давина, вид от третьего лица ----------
function lerpAngle(a,b,t){
  let d=(b-a)%(Math.PI*2);
  if(d>Math.PI) d-=Math.PI*2;
  if(d<-Math.PI) d+=Math.PI*2;
  return a+d*Math.min(1,t);
}
function initPlayer(){
  G.player={pos:new THREE.Vector3(0,0,-126), eye:1.62};
  G.yaw=Math.PI; G.pitch=-0.10; // вид на юг, вдоль Чуо-дори; камера сзади
  document.addEventListener('mousemove',e=>{
    if(!G.locked) return;
    G.yaw   -= e.movementX*0.0022;
    G.pitch -= e.movementY*0.0022;
    G.pitch = Math.max(-1.30, Math.min(1.05, G.pitch));
  });
  addEventListener('keydown',e=>{ G.keys[e.code]=true; if(e.code==='KeyE') G.talkPressed=true; });
  addEventListener('keyup',  e=>{ G.keys[e.code]=false; });
}
function setAction(name, fade){
  if(!G.actions) return;
  const want=G.actions[name];
  if(!want || want===G.curAction) return;
  if(G.curAction) G.curAction.fadeOut(fade||0.25);
  want.reset().fadeIn(fade||0.25).play();
  G.curAction=want;
}
function updatePlayer(dt){
  const cam=G.camera;
  const p=G.player;
  const run = (G.keys.ShiftLeft||G.keys.ShiftRight);
  const spd = run? 9.6 : 4.8;
  let mx=0, mz=0;
  if(G.keys.KeyW) mz-=1; if(G.keys.KeyS) mz+=1;
  if(G.keys.KeyA) mx-=1; if(G.keys.KeyD) mx+=1;
  const moving = (mx||mz);
  let vx=0, vz=0;
  if(moving){
    const l=Math.hypot(mx,mz); mx/=l; mz/=l;
    const sin=Math.sin(G.yaw), cos=Math.cos(G.yaw);
    vx=(mx*cos + mz*sin)*spd;
    vz=(-mx*sin + mz*cos)*spd;
  }
  // гравитация/прыжок
  G.vel.y -= 21*dt;
  if(G.onGround && G.keys.Space){ G.vel.y=7.2; G.onGround=false; }
  let nx=p.pos.x+vx*dt, nz=p.pos.z+vz*dt, ny=p.pos.y+G.vel.y*dt;
  [nx,nz]=resolveXZ(nx,nz,p.pos.y+p.eye,0.45);
  const g=groundAt(nx,nz);
  if(ny<=g){ ny=g; G.vel.y=0; G.onGround=true; } else if(ny-g>0.05) G.onGround=false;
  p.pos.set(nx,ny,nz);
  // модель Давины: позиция + поворот по движению
  if(G.davina){
    G.davina.position.set(nx, ny, nz);
    if(moving) G.modelYaw = lerpAngle(G.modelYaw, Math.atan2(vx,vz), dt*11);
    G.davina.rotation.y = G.modelYaw;
    // v32.8: поза считается процедурно из состояния игрока
    updateDavinaProc(dt, {moving, run, onGround:G.onGround, vy:G.vel.y});
  }
  // камера-орбита сзади, с упором по земле и стенам
  const ty = ny + 1.52;
  const cosP=Math.cos(G.pitch), sinP=Math.sin(G.pitch);
  const fx=Math.sin(G.yaw), fz=Math.cos(G.yaw);
  const SR=G.shopRect;
  // v50: в помещении лавки орбита короче (комната тесная — длинный луч
  // только дёргал камеру между «заблокировано/не заблокировано»)
  const inShop = SR && nx>SR.x0-0.3 && nx<SR.x1+0.3 && nz>SR.z0-0.3 && nz<SR.z1+0.3;
  const camY = ty - sinP*4.7 + 0.25;
  const camX = nx + fx*cosP*4.7;
  const camZ = nz + fz*cosP*4.7;
  let cd = 4.7;
  const dTries = inShop ? [3.0,2.3,1.6] : [4.7,3.4,2.3];
  for(const dTry of dTries){
    const x = nx + fx*Math.cos(G.pitch)*dTry;
    const z = nz + fz*Math.cos(G.pitch)*dTry;
    const y = ty - sinP*dTry + 0.25;
    let blocked=false;
    for(const c of G.colliders){
      if(y < c.top && x>c.minX-0.35 && x<c.maxX+0.35 && z>c.minZ-0.35 && z<c.maxZ+0.35){ blocked=true; break; }
    }
    if(!blocked && inShop && (x<SR.x0+0.5 || x>SR.x1-0.5 || z<SR.z0+0.5 || z>SR.z1-0.5 || y>SR.roofY-0.35)) blocked=true;
    if(!blocked || dTry===dTries[dTries.length-1]){ cd=dTry; break; }
  }
  let cx = nx + fx*Math.cos(G.pitch)*cd;
  let cz = nz + fz*Math.cos(G.pitch)*cd;
  let cy = Math.max(ty - sinP*cd + 0.25, groundAt(cx,cz)+0.4);
  // v44: игрок в помещении (лавка) — камеру не выпускаем сквозь стены/дверь:
  // зажимаем во внутренний объём комнаты (будущие интерьеры зададут свой rect)
  if(inShop){
    const m=0.55;
    cx=Math.min(SR.x1-0.28-m, Math.max(SR.x0+0.28+m, cx));
    cz=Math.min(SR.z1-0.28-m, Math.max(SR.z0+0.28+m, cz));
    cy=Math.min(cy, SR.roofY-0.4);
  }
  cam.position.set(cx, cy, cz);
  cam.lookAt(nx, ty, nz);
}

// ---------- снег (частицы вокруг игрока, матовые) ----------
function softCircleTex(){
  const c=document.createElement('canvas'); c.width=64; c.height=64;
  const g=c.getContext('2d');
  const gr=g.createRadialGradient(32,32,2,32,32,30);
  gr.addColorStop(0,'rgba(255,255,255,0.95)');
  gr.addColorStop(0.6,'rgba(255,255,255,0.55)');
  gr.addColorStop(1,'rgba(255,255,255,0)');
  g.fillStyle=gr; g.fillRect(0,0,64,64);
  const t=new THREE.CanvasTexture(c); t.encoding=THREE.sRGBEncoding;
  return t;
}
function initSnow(){
  const COUNT=2200, R=42, H=26;
  const pos=new Float32Array(COUNT*3);
  const spd=new Float32Array(COUNT), drf=new Float32Array(COUNT), ph=new Float32Array(COUNT);
  for(let i=0;i<COUNT;i++){
    pos[i*3]=(Math.random()*2-1)*R; pos[i*3+1]=Math.random()*H; pos[i*3+2]=(Math.random()*2-1)*R;
    spd[i]=0.75+Math.random()*0.85; drf[i]=(Math.random()-0.5)*0.5; ph[i]=Math.random()*6.28;
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos,3));
  const mat=new THREE.PointsMaterial({size:0.14, map:softCircleTex(), transparent:true,
    opacity:0.85, depthWrite:false, color:0xffffff});
  const pts=new THREE.Points(geo, mat);
  pts.frustumCulled=false;
  G.scene.add(pts);
  G.snow={pts, geo, pos, spd, drf, ph, t:0, R, H, COUNT};
  G.stats.snowPts=COUNT;
}
function updateSnow(dt){
  const s=G.snow; if(!s) return;
  s.t+=dt;
  const p=G.player.pos, a=s.geo.attributes.position.array;
  const shop=G.shopRect;   // v44: в лавке под крышей снега нет
  for(let i=0;i<s.COUNT;i++){
    a[i*3+1]-=s.spd[i]*dt;
    a[i*3]  +=(s.drf[i]+Math.sin(s.t*0.8+s.ph[i])*0.35)*dt;
    if(shop && a[i*3]>shop.x0 && a[i*3]<shop.x1 && a[i*3+2]>shop.z0 && a[i*3+2]<shop.z1
       && a[i*3+1]<shop.roofY){
      a[i*3+1]=shop.roofY+0.5;                       // снежинка «задута» обратно на крышу
    }
    if(a[i*3+1]<p.y-4 || Math.abs(a[i*3]-p.x)>s.R || Math.abs(a[i*3+2]-p.z)>s.R){
      a[i*3]=p.x+(Math.random()*2-1)*s.R;
      a[i*3+2]=p.z+(Math.random()*2-1)*s.R;
      a[i*3+1]=p.y+s.H*(0.55+Math.random()*0.45);
    }
  }
  s.geo.attributes.position.needsUpdate=true;
}

// ---------- Давина: GLB игрока (VRM-риг) + ПРОЦЕДУРНАЯ СКЕЛЕТНАЯ АНИМАЦИЯ ----------
// v32.8: mixer-клипы больше не проигрываются. Вся анимация тела считается
// каждый кадр в davina_proc.js: finalQuat = restQuat ⊗ deltaQuat по правилу
// Rest Pose (исходные кватернионы файла не перезаписываются). Клипы остаются
// в G.personaAnims как резерв и источник запечённого курса пальцев.
function buildDavina(){
  const root=G.personas['davina'];
  if(!root){ console.warn('davina: нет модели'); return; }
  G.actions={};
  initDavinaProc(root, (G.personaAnims&&G.personaAnims['davina'])||[]);
  G.scene.add(root);   // Давина — GLB игрока, добавляем в сцену
  G.davina=root;
  G.stats.davinaReady=1;
}

// ---------- клон скелетной модели: у клона СВОИ кости (мини-SkeletonUtils) ----------
// model.clone(true) оставляет SkinnedMesh привязанным к скелету ОРИГИНАЛА: все клоны
// деформируются чужими костями — тела стекаются к оригиналу (в одну точку мира,
// Т-поза), а статические дети (шарф/тост) остаются на месте клона и висят в воздухе.
function cloneSkinned(src){
  const dst=src.clone(true);
  const bones={};
  dst.traverse(o=>{ if(o.isBone) bones[o.name]=o; });
  dst.traverse(o=>{
    if(o.isSkinnedMesh && o.skeleton){
      const old=o.skeleton;
      o.skeleton=new THREE.Skeleton(old.bones.map(b=>bones[b.name]||b), old.boneInverses.slice());
      o.bind(o.skeleton, o.bindMatrix);
    }
  });
  return dst;
}

// ---------- загрузка GLB-персонажей ----------
// v42: модели — ФАЙЛЫ из assets/ (манифест DQ_ASSETS, грузит dpLoadGLB).
// Пока персонаж один — Давина (NPC, v35+, её перекрашенные клоны); когда
// появятся отдельные модели NPC — просто добавить файл в assets/ и строку
// в DQ_ASSETS, этот цикл подхватит их сам.
function loadPersonas(done){
  // v45: фабрика персонажей — процедурные м/ж модели на скелете Давины
  // (та же rest-поза и имена костей -> proc-анимация/тинты/аттачменты работают)
  // v46: + 6 новых фабричных персонажей — призрак Маруямы, клерк Томо,
  // Мина, Дзюн и дети Цуба/Мио: NPC больше НЕ клоны Давины, у каждого своё
  // тело/причёска/одежда (купол-«скальп» в файле — без лысых макушек)
  const PERSONA_KEYS=['davina','npc_tatsumi','npc_gaku','npc_saori',
                      'npc_maruyama','npc_tomo','npc_mina','npc_jun',
                      'npc_tsuba','npc_mio','npc_kenji','npc_rei','npc_daichi'];
  const names=PERSONA_KEYS.filter(k=>DQ_ASSETS[k]);
  let left=names.length;
  G.personas={}; G.personaAnims={};
  names.forEach(key=>{
    dpLoadGLB(key, gltf=>{
      const root=gltf.scene;
      // v42: маркер запечённых весов (dpBake) — davina_proc пропустит рантайм-фиксы.
      // v51: маркер ПЕР-МОДЕЛИ (root.userData), а не глобальный DPBAKED:
      // глобальный зависел от порядка загрузки (кто первый — у того и правила),
      // из-за чего NPC чинились «по-разному» между запусками
      if(gltf.asset && gltf.asset.extras && gltf.asset.extras.dpBake) root.userData.dpBaked=true;
      if(gltf.asset && gltf.asset.extras && gltf.asset.extras.dpFactory) root.userData.dpFactory=true;
      const box=new THREE.Box3().setFromObject(root);
      const h=Math.max(0.001, box.max.y-box.min.y);
      root.scale.setScalar(1.72/h);
      root.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=true; } });
      G.personas[key]=root;
      G.personaAnims[key]=gltf.animations||[];
      if(--left===0){
        // v35/v39: NPC — варианты модели Давины; все пресеты людей в city.js
        // имеют k:'davina', алиасы старых GLB (lu/bento/ines/multidao) убраны.
        buildDavina(); done&&done();
      }
    }, err=>{
      console.warn('persona fail', key, err);
      const d=document.createElement('div');
      d.style.cssText='position:fixed;inset:0;background:#12090c;color:#e8d7dc;display:flex;align-items:center;justify-content:center;font:16px/1.6 monospace;text-align:center;z-index:9999;white-space:pre-wrap;padding:24px';
      d.textContent='Не найден файл модели: '+((typeof DQ_ASSETS!=='undefined'&&DQ_ASSETS[key])||key)+
        '\n\nЗапускайте игру через start.bat / launcher.py (локальный сервер),\nпапка assets/ должна лежать рядом с index.html.';
      document.body.appendChild(d);
      if(--left===0){ buildDavina(); done&&done(); }
    });
  });
}

// ---------- v36: вариант NPC поверх клона модели Давины ----------
// v.h — целевой рост (дети ~1.2-1.35, подростки ~1.55-1.63, взрослые ~1.66-1.76);
// v.tints — [подстрока имени материала, цвет-множитель] (текстура умножается
// на цвет); v.male — мужской пресет: сплющить грудь (J_Sec_*_Bust, scale 0.15),
// раздвинуть плечевые суставы (UpperArm вдоль кости плеча) и скрыть HairBack
// (коротая стрижка); v.old — сутулость (наклон UpperChest, радианы, mixer его
// не анимирует — держится); v.chibi — крупная голова ребёнка (scale Head);
// v.sh — сдвиг плеч ±мм для индивидуальности; v.noHoodie — скрыть худи.
// v44 «атака клонов — 2»: v.skin — множитель цвета кожи (SKIN*материалы);
// v.headW/headY — ширина головы, v.neckW — толщина шеи, v.hipsW — таз;
// v.noStrings — убрать шнурки худи (кости HoodString -> 0.02);
// v.hs — ярусы причёски {t1:чёлка, t2:середина, t3:затылок} множители длины;
// v.hsBackOff — скрыть HairBack (собранные/короткие причёски);
// v.style — 'ponytail'|'bun'|'twin' — аттачмент к кости головы (цвет = HAIR-тинт);
// v.glasses — цвет оправы (true = тёмная), v.beard — цвет бороды+усов,
// v.muffs — наушники, v.scarf — шарф (кольцо+хвост на шее), v.chain — цепь/часы,
// v.lip — губы (FaceMouth multiply); v.hover — призрак плывёт (city.js).
function applyPersonaVariant(obj, v){
  if(!v) return;
  if(v.h){
    const box=new THREE.Box3().setFromObject(obj);
    const hgt=Math.max(0.001, box.max.y-box.min.y);
    obj.scale.multiplyScalar(v.h/hgt);
  }
  const tints=(v.tints||[]).map(t=>[t[0], new THREE.Color(t[1])]);
  const _wp=new THREE.Vector3(), _lp=new THREE.Vector3();
  obj.updateMatrixWorld(true);
  obj.traverse(o=>{
    if(o.isBone && o.name){
      if(v.male && /J_Sec_[LR]_Bust/.test(o.name)) o.scale.setScalar(0.15);
      // v43 M2: волосы «утоплены» под шапку (объём причёски пробивал купол):
      // пряди прижаты к черепу ТОЛЬКО у носящих шапку — шапка сидит поверх
      if(v.cap!=null && /J_Sec_Hair/.test(o.name)){
        o.scale.multiplyScalar(0.80);
        o.position.y -= 0.010;
      }
      if((v.male||v.sh) && /J_Bip_[LR]_UpperArm$/.test(o.name) && o.parent){
        // сустав плеча наружу: направление кости плеча (мир → локаль родителя)
        o.getWorldPosition(_wp);
        _lp.copy(o.parent.worldToLocal(_wp.clone()));
        if(_lp.lengthSq()>1e-8) o.position.addScaledVector(_lp.normalize(),
          (v.male?0.014:0)+(v.sh||0));
      }
      if(v.chibi && o.name==='J_Bip_C_Head') o.scale.setScalar(v.chibi);
      if(v.old && o.name==='J_Bip_C_UpperChest')
        o.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(1,0,0), v.old));
      // v44: пропорции — у каждого своё тело, а не одно на всех
      if(v.headW && o.name==='J_Bip_C_Head' && !v.chibi) o.scale.set(v.headW, v.headY||1, v.headW);
      if(v.neckW && o.name==='J_Bip_C_Neck') o.scale.setScalar(v.neckW);
      if(v.hipsW && o.name==='J_Bip_C_Hips') o.scale.set(v.hipsW, 1, 1);
      if(v.noStrings && /J_Sec_[LR]_HoodString/.test(o.name)) o.scale.setScalar(0.02);
      // v44: ярусы причёски — множители длины прядей (чёлка/середина/затылок)
      if(v.hs && /J_Sec_Hair[123]_\d+$/.test(o.name)){
        const s=v.hs['t'+o.name.match(/J_Sec_Hair([123])_\d+$/)[1]];
        if(s!=null) o.scale.multiplyScalar(s);
      }
      return;
    }
    if(!o.isMesh || !o.material) return;
    const multi=Array.isArray(o.material);
    const mats=multi?o.material:[o.material];
    let hide=false; const out=[];
    for(const m of mats){
      const nm=m.name||'';
      const m2=m.clone();                       // материалы НЕ разделять между NPC
      // v37: группы материалов гасим точечно (Material.visible) — модель
      // декомпозирована по материалам, сокрытие меша целиком било по лишнему
      if(nm.indexOf('Accessory_Rabbit')>=0 && !(root.userData&&root.userData.dpFactory)) m2.visible=false;   // ушки/хвост — только у Давины
      // v44: мужская стрижка И собранные причёски — без длинных прядей сзади
      if((v.male || v.hsBackOff) && nm.indexOf('HairBack')>=0) m2.visible=false;
      if((v.male||v.old) && nm.indexOf('Onepiece')>=0) m2.visible=false; // мужчины/старик без платья: куртка+штаны
      // v51: правила noHoodie/dress («спрятать Tops_01») УДАЛЕНЫ — фабричные
      // модели одеты по-своему (Tops_01 — единственный верх); скрытие оставляло
      // NPC с голым торсом и T-позой рук («нет руки у всех»)
      for(const t of tints){
        if(nm.indexOf(t[0])>=0){
          if(/HAIR|FaceBrow/.test(nm)){         // v37: волосы/брови — ТОЧНЫЙ цвет
            if(m2.map){ m2.map=null; m2.needsUpdate=true; }  // (розовая база текстуры давала грязь)
            m2.color.copy(t[1]);
          } else {
            m2.color.multiply(t[1]);
          }
          break;
        }
      }
      out.push(m2);
    }
    if(hide) o.visible=false;
    o.material=multi?out:out[0];
  });
  // v37: вязаная шапка на голову — зимний маркер «другой человек», мужчинам
  // заодно закрывает девичьи чёлки. v.cap — цвет 0xRRGGBB; v.cap===null — без шапки.
  let headBone=null;
  obj.traverse(o=>{ if(o.isBone && o.name==='J_Bip_C_Head') headBone=o; });
  if(headBone && v.cap!==null){
    const capMat=new THREE.MeshLambertMaterial({color:new THREE.Color(v.cap!==undefined?v.cap:0x3A3F4A)});
    const cap=new THREE.Group(); cap.name='NPC_Cap';
    const R0=0.088;                               // радиус черепа модели
    const dome=new THREE.Mesh(new THREE.SphereGeometry(R0,14,10,0,Math.PI*2,0,Math.PI*0.52), capMat);
    dome.scale.set(1.1,1.0,1.1); dome.castShadow=true;
    const brim=new THREE.Mesh(new THREE.TorusGeometry(R0*1.12,0.013,8,18), capMat);
    brim.rotation.x=Math.PI/2; brim.position.y=-0.004;
    const pom=new THREE.Mesh(new THREE.SphereGeometry(0.024,10,8),
      new THREE.MeshLambertMaterial({color:0xEDE6DA}));
    pom.position.y=R0*0.95;
    cap.add(dome,brim,pom);
    cap.position.set(0,0.09,0);                   // выше бровей: пивот кости — у основания черепа
    headBone.add(cap);
  }
  // ---------- v44: причёски-аттачменты и аксессуары — «атака клонов» кончилась ----------
  const hairHex=(v.tints||[]).filter(t=>t[0]==='HAIR').map(t=>t[1])[0];
  const hairMat=new THREE.MeshLambertMaterial({color:new THREE.Color(hairHex!=null?hairHex:0x2a2732)});
  const putOnHead=(m)=>{ m.traverse?m.traverse(o=>{if(o.isMesh)o.castShadow=true;}):(m.castShadow=true); headBone.add(m); return m; };
  if(headBone && v.style==='ponytail'){
    const pt=new THREE.Group(); pt.name='NPC_Ponytail';
    const base=new THREE.Mesh(new THREE.SphereGeometry(0.037,8,6), hairMat);
    const shaft=new THREE.Mesh(new THREE.CylinderGeometry(0.026,0.042,0.30,8), hairMat);
    shaft.position.y=-0.16;
    const tip=new THREE.Mesh(new THREE.SphereGeometry(0.042,8,6), hairMat);
    tip.position.y=-0.31; tip.scale.set(1,1.25,1);
    pt.add(base,shaft,tip);
    pt.position.set(0,0.115,-0.078); pt.rotation.x=0.45;
    putOnHead(pt);
  }
  if(headBone && v.style==='bun'){
    const bun=new THREE.Mesh(new THREE.SphereGeometry(0.054,10,8), hairMat);
    bun.name='NPC_Bun'; bun.scale.set(1.12,0.82,1.0);
    bun.position.set(0,0.152,-0.054);
    putOnHead(bun);
  }
  if(headBone && v.style==='twin'){
    for(const sx of [-1,1]){
      const g=new THREE.Group(); g.name='NPC_Twin';
      const shaft=new THREE.Mesh(new THREE.CylinderGeometry(0.023,0.034,0.24,8), hairMat);
      shaft.position.y=-0.13;
      const tip=new THREE.Mesh(new THREE.SphereGeometry(0.034,8,6), hairMat);
      tip.position.y=-0.25; tip.scale.set(1,1.3,1);
      g.add(shaft,tip);
      g.position.set(sx*0.092,0.088,-0.018); g.rotation.x=0.22; g.rotation.z=sx*-0.20;
      putOnHead(g);
    }
  }
  if(headBone && v.glasses){
    const gm=new THREE.MeshLambertMaterial({color:new THREE.Color(v.glasses===true?0x1e1e26:v.glasses)});
    const gl=new THREE.Group(); gl.name='NPC_Glasses';
    const lensMat=new THREE.MeshBasicMaterial({color:0xbfd8e8, transparent:true, opacity:0.20, depthWrite:false});
    for(const sx of [-1,1]){
      const rim=new THREE.Mesh(new THREE.TorusGeometry(0.031,0.005,6,14), gm);
      rim.position.set(sx*0.038,0.098,0.092);
      const lens=new THREE.Mesh(new THREE.CircleGeometry(0.028,12), lensMat);
      lens.position.set(sx*0.038,0.098,0.093);
      const temple=new THREE.Mesh(new THREE.BoxGeometry(0.006,0.005,0.095), gm);
      temple.position.set(sx*0.063,0.104,0.042);
      gl.add(rim,lens,temple);
    }
    const bridge=new THREE.Mesh(new THREE.BoxGeometry(0.026,0.005,0.006), gm);
    bridge.position.set(0,0.104,0.095);
    gl.add(bridge);
    headBone.add(gl);
  }
  if(headBone && v.beard){
    const bm=new THREE.MeshLambertMaterial({color:new THREE.Color(v.beard)});
    const brd=new THREE.Group(); brd.name='NPC_Beard';
    const chin=new THREE.Mesh(new THREE.SphereGeometry(0.050,10,8), bm);
    chin.scale.set(1.06,0.68,0.58); chin.position.set(0,-0.040,0.070);
    const must=new THREE.Mesh(new THREE.BoxGeometry(0.052,0.012,0.014), bm);
    must.position.set(0,-0.012,0.086);
    brd.add(chin,must);
    headBone.add(brd);
  }
  if(headBone && v.muffs){
    const mm=new THREE.MeshLambertMaterial({color:new THREE.Color(v.muffs)});
    const band=new THREE.Mesh(new THREE.TorusGeometry(0.089,0.008,6,16,Math.PI), mm);
    band.position.set(0,0.086,0);
    const gl=new THREE.Group(); gl.name='NPC_Muffs'; gl.add(band);
    for(const sx of [-1,1]){
      const cup=new THREE.Mesh(new THREE.SphereGeometry(0.033,10,8), mm);
      cup.scale.set(1,1,0.7); cup.position.set(sx*0.088,0.082,0.004);
      gl.add(cup);
    }
    headBone.add(gl);
  }
  if(v.scarf){
    const sm=new THREE.MeshLambertMaterial({color:new THREE.Color(v.scarf)});
    let anchor=null;
    obj.traverse(o=>{ if(o.isBone && o.name==='J_Bip_C_Neck') anchor=o; });
    if(!anchor && headBone) anchor=headBone;
    if(anchor){
      const sc=new THREE.Group(); sc.name='NPC_Scarf';
      const ring=new THREE.Mesh(new THREE.TorusGeometry(0.058,0.021,8,16), sm);
      ring.rotation.x=Math.PI/2; ring.position.y=0.012;
      const tail=new THREE.Mesh(new THREE.BoxGeometry(0.056,0.21,0.018), sm);
      tail.position.set(0.052,-0.085,0.052); tail.rotation.z=-0.14;
      sc.add(ring,tail);
      anchor.add(sc);
    }
  }
  if(v.chain){
    const cm=new THREE.MeshLambertMaterial({color:new THREE.Color(v.chain)});
    let anchor=null;
    obj.traverse(o=>{ if(o.isBone && o.name==='J_Bip_C_Neck') anchor=o; });
    if(anchor){
      const ch=new THREE.Group(); ch.name='NPC_Chain';
      const ring=new THREE.Mesh(new THREE.TorusGeometry(0.052,0.006,6,18), cm);
      ring.rotation.x=Math.PI/2-0.45; ring.position.set(0,-0.045,0.022);
      const watch=new THREE.Mesh(new THREE.CylinderGeometry(0.017,0.017,0.008,10), cm);
      watch.rotation.x=Math.PI/2; watch.position.set(0,-0.085,0.075);
      ch.add(ring,watch);
      anchor.add(ch);
    }
  }
  // v37/v43: трость старика. v43 M2 — трость В КИСТИ (J_Bip_L_Hand): раньше
  // висела офсетом у бедра и «уезжала» на чиби-масштабах, старик читался
  // девочкой. Теперь движется с рукой на любой походке.
  // v44: v.cane — трость БЕЗ сутулости (Маруяма держится прямо), v.knob —
  // цвет набалдашника (золото для лавочника).
  if(v.cane || v.old){
    const cane=new THREE.Mesh(new THREE.CylinderGeometry(0.016,0.02,0.72,8),
      new THREE.MeshLambertMaterial({color:0x4A3A2A}));
    cane.name='NPC_Cane'; cane.castShadow=true;
    if(v.knob){
      const knob=new THREE.Mesh(new THREE.SphereGeometry(0.027,10,8),
        new THREE.MeshLambertMaterial({color:new THREE.Color(v.knob)}));
      knob.name='NPC_CaneKnob'; knob.castShadow=true;
      knob.position.y=0.385;
      cane.add(knob);
      const collar=new THREE.Mesh(new THREE.TorusGeometry(0.021,0.005,6,12),
        new THREE.MeshLambertMaterial({color:new THREE.Color(v.knob)}));
      collar.rotation.x=Math.PI/2; collar.position.y=0.345;
      cane.add(collar);
    }
    let handBone=null;
    obj.traverse(o=>{ if(o.isBone && o.name==='J_Bip_L_Hand') handBone=o; });
    if(handBone){
      cane.position.set(0,-0.36,0.02);       // рукоять в кулаке, наконечник у земли
      handBone.add(cane);
    } else {
      cane.position.set(-0.22,0.42,0.06);    // запасной вариант — у бедра
      obj.add(cane);
    }
  }
}

// ---------- главный цикл ----------
// tick(dt) выделен: headless-проверка (RAF не тикает без композитора) гоняет
// кадры своим насосом через tick(); у игрока — RAF как раньше.
function tick(dt){
  updatePlayer(dt);
  updateDialog();
  if(typeof updateQuest==='function') updateQuest();
  updateSnow(dt);
  if(G.mixer) G.mixer.update(dt);
  for(const w of G.walkers) w.update(dt);
  for(const m of G.movers) m.update(dt);
  if(window.DQ_SFX) DQ_SFX.update(dt);
  G.renderer.render(G.scene, G.camera);
  G.stats.draw=G.renderer.info.render.calls;
  G.stats.tris=G.renderer.info.render.triangles;
  G.frames=(G.frames||0)+1;
}
function animate(){
  requestAnimationFrame(animate);
  tick(Math.min(0.05, G.clock.getDelta()));
}

// ---------- v48: ЗВУКОВОЙ СЛОЙ (WebAudio, процедурный — без ассетов) ----------
// Поезд: замкнутый шум через bandpass, громкость по дистанции до состава
// (G.trainX выставляет makeTrain в city.js). Бубенцы колядовщиков и «кто-то
// рядом» — короткие процедурные пинги. Старт — по первому клику (autoplay).
const DQ_SFX=(function(){
  let ctx=null, master=null, trainG=null, trainF=null, ready=false;
  function ensure(){
    if(ready) return;
    const AC=window.AudioContext||window.webkitAudioContext;
    if(!AC) return;
    ctx=new AC();
    master=ctx.createGain(); master.gain.value=0.42; master.connect(ctx.destination);
    // шумовой буфер (коричневый шум — низкий гул)
    const len=ctx.sampleRate*2, buf=ctx.createBuffer(1,len,ctx.sampleRate);
    const d=buf.getChannelData(0); let last=0;
    for(let i=0;i<len;i++){ const w=Math.random()*2-1; last=(last+0.02*w)/1.02; d[i]=last*3.2; }
    // поезд: шум -> bandpass -> gain
    const src=ctx.createBufferSource(); src.buffer=buf; src.loop=true;
    trainF=ctx.createBiquadFilter(); trainF.type='bandpass';
    trainF.frequency.value=120; trainF.Q.value=0.8;
    trainG=ctx.createGain(); trainG.gain.value=0;
    src.connect(trainF); trainF.connect(trainG); trainG.connect(master);
    src.start();
    ready=true;
  }
  function ping(freq, vol, dur, when){
    if(!ready) return;
    const o=ctx.createOscillator(), g=ctx.createGain();
    o.type='sine'; o.frequency.value=freq;
    g.gain.setValueAtTime(vol, ctx.currentTime+when);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime+when+dur);
    o.connect(g); g.connect(master);
    o.start(ctx.currentTime+when); o.stop(ctx.currentTime+when+dur+0.05);
  }
  const PENTA=[659,784,880,988,1175];
  return {
    ensure,
    resume(){ if(ctx&&ctx.state==='suspended') ctx.resume(); },
    bells(){ // бубенцы колядовщиков: россыпь высоких пингов
      for(let i=0;i<7;i++) ping(PENTA[Math.floor(Math.random()*PENTA.length)],
        0.05+Math.random()*0.05, 0.5+Math.random()*0.3, i*0.09+Math.random()*0.05);
    },
    chime(){ ping(880,0.10,1.2,0); ping(1320,0.06,1.0,0.12); },
    update(dt){
      if(!ready||!trainG) return;
      if(ctx.state==='suspended') return;
      // поезд: гул по дистанции (состав на z≈-206, едет по x)
      if(typeof G.trainX==='number'){
        const dx=G.trainX-G.player.pos.x, dz=(G.player.pos.z+206);
        const dist=Math.hypot(dx,dz*0.8);
        const v=Math.max(0, 1-dist/110);
        trainG.gain.value=v*v*0.30;
        trainF.frequency.value=110+Math.abs(dx)*0.15;
      }
    }
  };
})();

// ---------- старт/пауза ----------
function startGame(){
  document.getElementById('overlay').style.display='none';
  document.getElementById('hint').style.display='block';
  document.body.requestPointerLock && document.body.requestPointerLock();
  if(window.DQ_SFX){ DQ_SFX.ensure(); DQ_SFX.resume(); }
  const b=document.getElementById('banner');
  b.style.opacity=1;
  clearTimeout(G._bt); G._bt=setTimeout(()=>{ b.style.opacity=0; }, 5200);
}
document.addEventListener('pointerlockchange', ()=>{
  G.locked = document.pointerLockElement===document.body;
  if(!G.locked){
    const ov=document.getElementById('overlay');
    ov.style.display='flex';
    ov.querySelector('.go').textContent='ПАУЗА — КЛИК, ЧТОБЫ ВЕРНУТЬСЯ';
  } else {
    document.getElementById('overlay').style.display='none';
  }
});
document.getElementById('overlay').addEventListener('click', startGame);
