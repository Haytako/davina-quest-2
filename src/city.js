// ============================================================
// DAVINA QUEST 2 v32 — CITY: Акихабара в сочельник.
// Процедурные фасады (тёплые окна с emissive-маской), виадук Собу,
// станция, Radio Kaikan, Yodobashi, люди, диалоги.
// Вывески светятся (Basic), земля не светится — закон света.
// + buildChristmas(): ёлки, гирлянды, венки, витрины, снег на крышах.
// ============================================================
'use strict';

G.decorAudit=[];    // аудит размещения декора (wreath/poster/blade/tree) для чекера
G.buildingRects=[]; // прямоугольники зданий: декор обязан стоять у стены, не в воздухе

// ---------- кеш текстур ----------
const TEX_CACHE={};
function canvasTex(key,w,h,draw){
  if(TEX_CACHE[key]) return TEX_CACHE[key];
  const c=document.createElement('canvas'); c.width=w; c.height=h;
  draw(c.getContext('2d'),w,h);
  const t=new THREE.CanvasTexture(c);
  t.encoding=THREE.sRGBEncoding;
  t.anisotropy=4;
  TEX_CACHE[key]=t;
  return t;
}
function grain(g,w,h,n,alpha){
  for(let i=0;i<n;i++){
    const v=200+Math.random()*45|0;
    g.fillStyle=`rgba(${v},${v},${v},${alpha})`;
    g.fillRect(Math.random()*w,Math.random()*h,1.4,1.4);
  }
}

// ---------- фасад: сетка окон, кондиционеры, межэтажные линии + маска свечения ----------
function facadeTexture(wall, floors, seed){
  const key='fac'+wall+floors+seed;
  return canvasTex2(key,256,512,(g,gl)=>{
    let s=seed;
    const rnd=()=>{ s=(s*9301+49297)%233280; return s/233280; };
    g.fillStyle=wall; g.fillRect(0,0,256,512);
    gl.fillStyle='#000000'; gl.fillRect(0,0,256,512);
    grain(g,256,512,420,0.05);
    const fh=512/floors;
    for(let f=0;f<floors;f++){
      const y0=f*fh;
      g.fillStyle='rgba(0,0,0,0.18)'; g.fillRect(0,y0,256,3);       // плита
      const wy=y0+fh*0.22, wh=fh*0.52;
      for(let i=0;i<5;i++){
        const wx=14+i*48, ww=32;
        const lit=rnd()<0.34;
        g.fillStyle= lit? '#e8c98e' : '#2e3a46';                    // стекло
        g.fillRect(wx,wy,ww,wh);
        gl.fillStyle= lit? ('rgba(255,205,138,'+(0.55+Math.random()*0.45).toFixed(2)+')') : 'rgba(60,70,88,0.28)';
        gl.fillRect(wx,wy,ww,wh);
        g.fillStyle='rgba(255,255,255,0.16)'; g.fillRect(wx,wy,ww,wh*0.18);
        g.strokeStyle='rgba(0,0,0,0.35)'; g.lineWidth=2;
        g.strokeRect(wx,wy,ww,wh);
        if(rnd()<0.3){                                              // кондиционер
          g.fillStyle='#9aa0a6'; g.fillRect(wx+2,wy+wh+2,14,9);
          g.strokeStyle='rgba(0,0,0,0.3)'; g.strokeRect(wx+2,wy+wh+2,14,9);
        }
      }
    }
  });
}
// витрина первого этажа (+ маска свечения)
function fasciaTexture(color, seed){
  const key='fas'+color+seed;
  return canvasTex2(key,256,128,(g,gl)=>{
    let s=seed; const rnd=()=>{ s=(s*9301+49297)%233280; return s/233280; };
    g.fillStyle=color; g.fillRect(0,0,256,128);
    gl.fillStyle='#000000'; gl.fillRect(0,0,256,128);
    grain(g,256,128,180,0.05);
    g.fillStyle='#252a30';                                        // остекление
    for(let i=0;i<4;i++) g.fillRect(10+i*62,38,52,74);
    gl.fillStyle='rgba(255,196,120,'+(rnd()<0.62?'0.85':'0.12')+')';
    for(let i=0;i<4;i++) gl.fillRect(10+i*62,38,52,74);
    g.fillStyle='rgba(255,255,255,0.14)';
    for(let i=0;i<4;i++) g.fillRect(10+i*62,38,52,14);
    if(rnd()<0.6){                                                // рольставни
      const sx=72+Math.floor(rnd()*2)*62;
      g.fillStyle='#6e7076'; g.fillRect(sx,38,52,74);
      gl.fillStyle='rgba(0,0,0,1)'; gl.fillRect(sx,38,52,74);
      g.fillStyle='rgba(0,0,0,0.25)';
      for(let y=42;y<108;y+=8) g.fillRect(sx,y,52,3);
    }
  });
}
// канвас-пара: цветовая карта + маска свечения (единый кеш)
function canvasTex2(key,w,h,draw){
  if(TEX_CACHE[key]) return TEX_CACHE[key];
  const c=document.createElement('canvas'); c.width=w; c.height=h;
  const g=document.createElement('canvas'); g.width=w; g.height=h;
  draw(c.getContext('2d'), g.getContext('2d'));
  const t=new THREE.CanvasTexture(c);
  t.encoding=THREE.sRGBEncoding; t.anisotropy=4;
  const gl=new THREE.CanvasTexture(g);
  gl.encoding=THREE.sRGBEncoding;
  const pair={map:t, glow:gl};
  TEX_CACHE[key]=pair;
  return pair;
}
// вертикальная вывеска-лезвие (табличка перпендикулярно фасаду)
function signBladeTexture(chars, bg, fg, latin){
  const key='sgb'+chars+bg+fg+(latin||'');
  return canvasTex(key,128,512,(g)=>{
    g.fillStyle=bg; g.fillRect(0,0,128,512);
    g.strokeStyle='rgba(255,255,255,0.55)'; g.lineWidth=6; g.strokeRect(5,5,118,502);
    g.fillStyle=fg; g.textAlign='center'; g.textBaseline='middle';
    const n=chars.length, cell=Math.min(110, 470/n);
    g.font=`600 ${cell*0.86|0}px sans-serif`;
    for(let i=0;i<n;i++) g.fillText(chars[i],64,24+cell*(i+0.5)+ (470-cell*n)/2);
    if(latin){
      g.save(); g.translate(64,500); g.rotate(0);
      g.font='600 20px sans-serif'; g.fillStyle=fg;
      g.restore();
    }
  });
}
// горизонтальная вывеска-фасад (текст подгоняется под ширину)
function signBoardTexture(text, bg, fg){
  const key='sgb2'+text+bg+fg;
  return canvasTex(key,512,96,(g)=>{
    g.fillStyle=bg; g.fillRect(0,0,512,96);
    g.strokeStyle='rgba(255,255,255,0.4)'; g.lineWidth=4; g.strokeRect(3,3,506,90);
    g.fillStyle=fg; g.textAlign='center'; g.textBaseline='middle';
    let fs=52;
    g.font=`700 ${fs}px sans-serif`;
    while(g.measureText(text).width>480 && fs>18){ fs-=2; g.font=`700 ${fs}px sans-serif`; }
    g.fillText(text,256,50);
  });
}

// ---------- материалы ----------
// земля с процедурным зерном: асфальт с пятнами износа, тротуар со швами плит,
// площадь с крупной плиткой — тон по цвету текстуры (color белый = без тонировки)
function texAsphalt(){
  return canvasTex('asphalt',256,256,(g,w,h)=>{
    g.fillStyle='#3a3d43'; g.fillRect(0,0,w,h);
    for(let i=0;i<26;i++){                       // пятна износа/латки
      const x=Math.random()*w, y=Math.random()*h, r=12+Math.random()*40;
      const gr=g.createRadialGradient(x,y,0,x,y,r);
      gr.addColorStop(0, Math.random()<0.55?'rgba(26,28,32,0.16)':'rgba(82,86,95,0.12)');
      gr.addColorStop(1,'rgba(0,0,0,0)');
      g.fillStyle=gr; g.beginPath(); g.arc(x,y,r,0,6.29); g.fill();
    }
    for(let i=0;i<2800;i++){                     // зерно агрегата
      g.fillStyle = Math.random()<0.55?'rgba(0,0,0,0.10)':'rgba(255,255,255,0.06)';
      g.fillRect(Math.random()*w,Math.random()*h,1.3,1.3);
    }
  });
}
function texWalk(){
  return canvasTex('walk',256,256,(g,w,h)=>{     // плитка 0.6 м (64 px), тайл 2.4 м
    for(let ix=0;ix<4;ix++) for(let iy=0;iy<4;iy++){
      const t=104+(Math.random()*10-5)|0;
      g.fillStyle=`rgb(${t},${t-3},${t-12})`;
      g.fillRect(ix*64,iy*64,64,64);
    }
    g.strokeStyle='rgba(30,28,24,0.35)'; g.lineWidth=2;
    for(let i=0;i<=4;i++){
      g.beginPath(); g.moveTo(i*64,0); g.lineTo(i*64,h); g.stroke();
      g.beginPath(); g.moveTo(0,i*64); g.lineTo(w,i*64); g.stroke();
    }
    for(let i=0;i<1400;i++){
      g.fillStyle = Math.random()<0.5?'rgba(0,0,0,0.08)':'rgba(255,255,255,0.07)';
      g.fillRect(Math.random()*w,Math.random()*h,1.2,1.2);
    }
  });
}
function texPlaza(){
  return canvasTex('plaza',256,256,(g,w,h)=>{    // крупная плитка 2 м, тайл 4 м
    for(let ix=0;ix<2;ix++) for(let iy=0;iy<2;iy++){
      const t=84+(Math.random()*9-4.5)|0;
      g.fillStyle=`rgb(${t},${t-2},${t-8})`;
      g.fillRect(ix*128,iy*128,128,128);
    }
    g.strokeStyle='rgba(20,19,17,0.4)'; g.lineWidth=3;
    for(let i=0;i<=2;i++){
      g.beginPath(); g.moveTo(i*128,0); g.lineTo(i*128,h); g.stroke();
      g.beginPath(); g.moveTo(0,i*128); g.lineTo(w,i*128); g.stroke();
    }
    for(let i=0;i<1800;i++){
      g.fillStyle = Math.random()<0.5?'rgba(0,0,0,0.09)':'rgba(255,255,255,0.06)';
      g.fillRect(Math.random()*w,Math.random()*h,1.3,1.3);
    }
  });
}
function texSnowPatch(){
  return canvasTex('snowpatch',256,256,(g,w,h)=>{
    for(let i=0;i<11;i++){                       // рваные сугробы с мягким краем
      const x=w/2+(Math.random()-0.5)*95, y=h/2+(Math.random()-0.5)*95;
      const r=42+Math.random()*58;
      const gr=g.createRadialGradient(x,y,0,x,y,r);
      gr.addColorStop(0,'rgba(240,244,248,0.92)');
      gr.addColorStop(0.65,'rgba(240,244,248,0.55)');
      gr.addColorStop(1,'rgba(240,244,248,0)');
      g.fillStyle=gr; g.beginPath(); g.arc(x,y,r,0,6.29); g.fill();
    }
    for(let i=0;i<700;i++){
      g.fillStyle=`rgba(255,255,255,${0.05+Math.random()*0.10})`;
      g.fillRect(Math.random()*w,Math.random()*h,1.4,1.4);
    }
  });
}
const M = {
  asphalt:  new THREE.MeshLambertMaterial({color:0xffffff, map:texAsphalt()}),
  street:   new THREE.MeshLambertMaterial({color:0xffffff, map:texAsphalt()}),
  walk:     new THREE.MeshLambertMaterial({color:0xffffff, map:texWalk()}),
  curb:     new THREE.MeshLambertMaterial({color:0x56514a}),
  plaza:    new THREE.MeshLambertMaterial({color:0xffffff, map:texPlaza()}),
  concrete: new THREE.MeshLambertMaterial({color:0x9b968c}),
  viaduct:  new THREE.MeshLambertMaterial({color:0x77736a}),
  brick:    new THREE.MeshLambertMaterial({color:0x7d5a4a}),
  dark:     new THREE.MeshLambertMaterial({color:0x2c2e33}),
  steel:    new THREE.MeshLambertMaterial({color:0x5f656c}),
  tank:     new THREE.MeshLambertMaterial({color:0x9aa0a5}),
  rail:     new THREE.MeshLambertMaterial({color:0x5a5e63}),
  roofclut: new THREE.MeshLambertMaterial({color:0x84888d}),
  taxiY:    new THREE.MeshLambertMaterial({color:0xd9a410}),
  glass:    new THREE.MeshLambertMaterial({color:0x2b3642}),
};

// ---------- здание ----------
function makeBuilding(x, z, w, d, h, opts={}){
  const grp=new THREE.Group();
  const wallCol = opts.wall || ['#d8d2c4','#b6bac2','#8f97a0','#c9b9a1','#71767d','#c4beb2'][Math.floor(Math.random()*6)];
  const floors = Math.max(3, Math.round(h/3.2));
  const seed = Math.floor(Math.random()*9999);
  const tex = facadeTexture(wallCol, floors, seed);
  // корпус: масштаб текстуры по числу этажей — верх корпуса
  const bodyH = h-4.2;
  const geo = new THREE.BoxGeometry(w, bodyH, d);
  // фасадная текстура повторяется по ширине: подгоним repeat
  const face = tex.map.clone(); face.needsUpdate=true;
  face.wrapS=THREE.RepeatWrapping; face.wrapT=THREE.ClampToEdgeWrapping;
  face.repeat.set(Math.max(1, Math.round(w/9)), 1);
  const sideF = tex.map.clone(); sideF.needsUpdate=true;
  sideF.wrapS=THREE.RepeatWrapping; sideF.wrapT=THREE.ClampToEdgeWrapping;
  sideF.repeat.set(Math.max(1, Math.round(d/9)), 1);
  const glowF = tex.glow.clone(); glowF.needsUpdate=true;
  glowF.wrapS=THREE.RepeatWrapping; glowF.wrapT=THREE.ClampToEdgeWrapping;
  glowF.repeat.copy(face.repeat);
  const glowS = tex.glow.clone(); glowS.needsUpdate=true;
  glowS.wrapS=THREE.RepeatWrapping; glowS.wrapT=THREE.ClampToEdgeWrapping;
  glowS.repeat.copy(sideF.repeat);
  const topMat = new THREE.MeshLambertMaterial({color:0x484b50});
  const mats=[ new THREE.MeshLambertMaterial({map:face, emissive:0xffd9a5, emissiveMap:glowF, emissiveIntensity:0.95}),
               new THREE.MeshLambertMaterial({map:sideF, emissive:0xffd9a5, emissiveMap:glowS, emissiveIntensity:0.95}),
               topMat, topMat,
               new THREE.MeshLambertMaterial({map:face, emissive:0xffd9a5, emissiveMap:glowF, emissiveIntensity:0.95}),
               new THREE.MeshLambertMaterial({map:sideF, emissive:0xffd9a5, emissiveMap:glowS, emissiveIntensity:0.95}) ];
  const body = new THREE.Mesh(geo, mats);
  body.position.y = 4.2 + bodyH/2;
  body.castShadow=true; body.receiveShadow=true;
  grp.add(body);
  // первый этаж: витрина по периметру (чуть шире корпуса)
  const ft = fasciaTexture(opts.shop || ['#b23c3c','#1f6a48','#175f96','#c07a20','#5f3d8c'][Math.floor(Math.random()*5)], seed);
  const fas = new THREE.Mesh(new THREE.BoxGeometry(w+0.25, 4.2, d+0.25),
              new THREE.MeshLambertMaterial({map:ft.map, emissive:0xffcf9a, emissiveMap:ft.glow, emissiveIntensity:0.85}));
  fas.position.y=2.1; fas.castShadow=true; fas.receiveShadow=true;
  grp.add(fas);
  // шапка снега на крыше (парапет)
  const cap=new THREE.Mesh(new THREE.BoxGeometry(w+0.4,0.18,d+0.4),
    new THREE.MeshLambertMaterial({color:0xe9eef2}));
  cap.position.y=h+0.79; cap.receiveShadow=true;
  grp.add(cap);
  // парапет крыши
  const par=new THREE.Mesh(new THREE.BoxGeometry(w+0.3,0.7,d+0.3), M.dark);
  par.position.y=h+0.35; par.castShadow=true;
  grp.add(par);
  // крышный «клаттер»: бак, кондиционеры, антенна
  const roof=new THREE.Group();
  const tank=new THREE.Mesh(new THREE.CylinderGeometry(1.3,1.3,2.6,10), M.tank);
  tank.position.set(w*0.18, h+1.7, d*0.15); tank.castShadow=true;
  roof.add(tank);
  for(let i=0;i<3;i++){
    const ac=new THREE.Mesh(new THREE.BoxGeometry(1.6,1.1,1.2), M.roofclut);
    ac.position.set((Math.random()-0.5)*w*0.6, h+0.9, (Math.random()-0.5)*d*0.6);
    ac.castShadow=true; roof.add(ac);
  }
  if(Math.random()<0.5){
    const ant=new THREE.Mesh(new THREE.CylinderGeometry(0.06,0.06,4.5,5), M.steel);
    ant.position.set(-w*0.2, h+2.7, -d*0.2); roof.add(ant);
  }
  grp.add(roof);
  grp.position.set(x,0,z);
  G.scene.add(grp);
  addCollider(x-w/2, z-d/2, x+w/2, z+d/2, h);
  G.stats.buildings++;
  return grp;
}

// вывеска-лезвие: прикреплена к фасаду, торчит наружу
function addBlade(parent, x, y, z, rotY, chars, bg, fg, hgt, wdt){
  const tex=signBladeTexture(chars,bg,fg);
  const m=new THREE.Mesh(new THREE.BoxGeometry(wdt||1.15, hgt, 0.16),
    [new THREE.MeshLambertMaterial({color:0x777a80}),
     new THREE.MeshLambertMaterial({color:0x777a80}),
     new THREE.MeshLambertMaterial({color:0x777a80}),
     new THREE.MeshLambertMaterial({color:0x777a80}),
     new THREE.MeshBasicMaterial({map:tex}),
     new THREE.MeshBasicMaterial({map:tex})]);
  m.position.set(x,y,z); m.rotation.y=rotY;
  m.castShadow=true;
  parent.add(m);
}

// горизонтальная вывеска на фасаде
function addBoard(parent, x, y, z, rotY, text, bg, fg, wdt){
  const tex=signBoardTexture(text,bg,fg);
  const m=new THREE.Mesh(new THREE.BoxGeometry(wdt,1.55,0.18),
    new THREE.MeshBasicMaterial({map:tex}));
  m.position.set(x,y,z); m.rotation.y=rotY; m.castShadow=true;
  parent.add(m);
}

// ---------- Radio Kaikan: башня-цилиндр с радиальными вывесками ----------
function makeRadioKaikan(x,z){
  const grp=new THREE.Group();
  const tiers=[[10.2,20,0],[9.0,14,20],[7.8,13,34]];
  tiers.forEach(([r,hh,y0],ti)=>{
    const fx=facadeTexture('#c4b8a5',Math.round(hh/3.2),(x|0)+ti);
    const tex=fx.map; const glow=fx.glow;
    tex.wrapS=THREE.RepeatWrapping; tex.repeat.set(Math.round(r*2.4/5),1);
    glow.wrapS=THREE.RepeatWrapping; glow.repeat.copy(tex.repeat);
    const c=new THREE.Mesh(new THREE.CylinderGeometry(r,r*0.94,hh,14),
      new THREE.MeshLambertMaterial({map:tex, emissive:0xffd9a5, emissiveMap:glow, emissiveIntensity:0.8}));
    c.position.y=y0+hh/2; c.castShadow=true; c.receiveShadow=true;
    grp.add(c);
  });
  // 8 вывесок-лезвий по кругу — СНАРУЖИ стены
  const texts=['ラジオ','会館','アキバ','ゲーム','コミック','フィギュア','ホビー','カード'];
  const cols=[['#c23a3a','#ffffff'],['#ffffff','#c23a3a'],['#155a96','#ffffff'],['#ffffff','#155a96'],
              ['#c07a20','#ffffff'],['#ffffff','#c07a20'],['#1f6a48','#ffffff'],['#ffffff','#1f6a48']];
  for(let i=0;i<8;i++){
    const a=i/8*Math.PI*2;
    addBlade(grp, Math.cos(a)*11.6, 12, Math.sin(a)*11.6, -a+Math.PI/2,
      texts[i], cols[i][0], cols[i][1], 9.5, 1.35);
  }
  addBoard(grp, 0, 38.5, 8.6, 0, 'RADIO KAIKAN', '#c23a3a', '#ffffff', 11);
  const spire=new THREE.Mesh(new THREE.CylinderGeometry(0.16,0.3,6,6), M.steel);
  spire.position.y=50; grp.add(spire);
  grp.position.set(x,0,z);
  G.scene.add(grp);
  addCollider(x-8.6,z-8.6,x+8.6,z+8.6,47);
  G.stats.buildings++;
}

// ---------- Yodobashi: мегаблок с гигантской вывеской ----------
function makeYodobashi(x,z,w,d,h){
  makeBuilding(x,z,w,d,h,{wall:'#c9c2b0',shop:'#175f96'});
  const grp=new THREE.Group();
  addBoard(grp, 0, h*0.72, d/2+0.3, 0, 'ヨドバシカメラ', '#175f96', '#ffffff', 46);
  addBoard(grp, 0, 6.2,  d/2+0.3, 0, 'AKIBA', '#ffffff', '#175f96', 26);
  // входной козырёк
  const canopy=new THREE.Mesh(new THREE.BoxGeometry(30,0.7,6), M.dark);
  canopy.position.set(0,5.4,d/2+2.6); canopy.castShadow=true;
  grp.add(canopy);
  grp.position.set(x,0,z);
  G.scene.add(grp);
}

// ---------- виадук Собу-линии с арками + поезд ----------
function makeViaduct(z0, x0, x1){
  const deckY=14, wide=20;
  const grp=new THREE.Group();
  // палуба
  const deck=new THREE.Mesh(new THREE.BoxGeometry(x1-x0, 1.4, wide), M.viaduct);
  deck.position.set((x0+x1)/2, deckY+0.7, z0+wide/2);
  deck.castShadow=true; deck.receiveShadow=true;
  grp.add(deck);
  // пролётные опоры: массивные простенки с проёмами-арками
  const len=x1-x0;
  const archGeo=new THREE.BoxGeometry(1.4, deckY, wide);
  const arches=new THREE.InstancedMesh(archGeo, M.viaduct, Math.floor(len/4.4)+8);
  const m=new THREE.Matrix4(); let ai=0;
  for(let xx=x0+0.7; xx<=x1; xx+=4.4){
    m.setPosition(xx, deckY/2, z0+wide/2);
    arches.setMatrixAt(ai++, m);
  }
  arches.count=ai; arches.castShadow=true; arches.receiveShadow=true;
  grp.add(arches);
  // тёмные проёмы между опорами
  const holeGeo=new THREE.BoxGeometry(2.6, deckY-2.4, wide-1.6);
  const holes=new THREE.InstancedMesh(holeGeo, M.dark, Math.floor(len/4.4)+8);
  let hi=0;
  for(let xx=x0+2.9; xx<x1-1.5; xx+=4.4){
    m.setPosition(xx, (deckY-2.4)/2+0.4, z0+wide/2);
    holes.setMatrixAt(hi++, m);
  }
  holes.count=hi; holes.receiveShadow=true;
  grp.add(holes);
  // рельсы (2 нитки) + балластная призма
  const railGeo=new THREE.BoxGeometry(len,0.22,0.14);
  for(const dz of [wide*0.38, wide*0.62]){
    const r=new THREE.Mesh(railGeo, M.rail);
    r.position.set((x0+x1)/2, deckY+1.65, z0+wide/2+dz);
    grp.add(r);
  }
  const bed=new THREE.Mesh(new THREE.BoxGeometry(len,0.16,7.4), M.dark);
  bed.position.set((x0+x1)/2, deckY+1.5, z0+wide/2);
  grp.add(bed);
  // коллизии: только опоры — между ними игрок проходит под арками
  for(let xx=x0+0.7; xx<=x1; xx+=4.4){
    addCollider(xx-0.7, z0, xx+0.7, z0+wide, deckY+1.2);
  }
  G.scene.add(grp);
}
function makeTrain(z){
  const grp=new THREE.Group();
  const carLen=17, gap=0.8;
  for(let i=0;i<3;i++){
    const car=new THREE.Group();
    const body=new THREE.Mesh(new THREE.BoxGeometry(carLen,3.1,2.9),
      new THREE.MeshLambertMaterial({color:0xcfd4d8}));
    body.position.y=1.9; body.castShadow=true;
    car.add(body);
    const band=new THREE.Mesh(new THREE.BoxGeometry(carLen+0.05,0.95,2.94),
      new THREE.MeshLambertMaterial({color:0x27405c}));
    band.position.y=2.5; car.add(band);
    const stripe=new THREE.Mesh(new THREE.BoxGeometry(carLen+0.05,0.5,2.95),
      new THREE.MeshLambertMaterial({color:0x8c2f2f}));
    stripe.position.y=1.15; car.add(stripe);
    car.position.x=-(i*(carLen+gap));
    // окна состава светятся тёплым — поезд живой ночью
    const win=new THREE.Mesh(new THREE.BoxGeometry(carLen-1.4,0.6,2.96),
      new THREE.MeshBasicMaterial({color:0xffd9a0}));
    win.position.y=2.35;
    car.add(win);
    grp.add(car);
  }
  grp.position.set(-320, 15.4, z);
  G.scene.add(grp);
  const state={x:-90, pause:0, dir:1};
  G.movers.push({update(dt){
    if(state.pause>0){ state.pause-=dt; return; }
    state.x += state.dir*16.5*dt;
    if(state.x>340){ state.x=340; state.dir=-1; state.pause=6; }
    if(state.x<-340){ state.x=-340; state.dir=1; state.pause=6; }
    grp.position.x=state.x;
  }});
}

// ---------- станция Акихабара (ниже виадука: палуба видна над ней) ----------
function makeStation(cx, z){
  const grp=new THREE.Group();
  const W=120, D=14, H=9.5;
  const fx=facadeTexture('#8a7263',3,77);
  const tex=fx.map, glow=fx.glow;
  tex.wrapS=THREE.RepeatWrapping; tex.repeat.set(8,1);
  glow.wrapS=THREE.RepeatWrapping; glow.repeat.set(8,1);
  const body=new THREE.Mesh(new THREE.BoxGeometry(W,H,D),
    new THREE.MeshLambertMaterial({map:tex, emissive:0xffd9a5, emissiveMap:glow, emissiveIntensity:0.8}));
  body.position.y=H/2; body.castShadow=true; body.receiveShadow=true;
  grp.add(body);
  const capS=new THREE.Mesh(new THREE.BoxGeometry(W+0.4,0.18,D+0.4),
    new THREE.MeshLambertMaterial({color:0xe9eef2}));
  capS.position.y=H+0.28; capS.receiveShadow=true;
  grp.add(capS);
  addBoard(grp, -30, 7.4, D/2+0.25, 0, '秋葉原駅', '#1f3a5c', '#ffffff', 30);
  addBoard(grp,  18, 7.4, D/2+0.25, 0, 'AKIHABARA STATION', '#1f3a5c', '#ffffff', 34);
  // вход: тёмный стеклянный портал
  const gate=new THREE.Mesh(new THREE.BoxGeometry(12,4.6,1.2), M.glass);
  gate.position.set(0,2.3,D/2+0.4);
  grp.add(gate);
  const gateFrame=new THREE.Mesh(new THREE.BoxGeometry(13,0.5,1.4), M.dark);
  gateFrame.position.set(0,4.8,D/2+0.4);
  grp.add(gateFrame);
  grp.position.set(cx,0,z);
  G.scene.add(grp);
  addCollider(cx-W/2, z-D/2, cx+W/2, z+D/2, H);
}

// ---------- тротуары, переходы, площадь ----------
const MAT_CLONES={};
// клон материала с тайлингом карты под размер плоскости (дороги/тротуары разной длины)
function tiledMat(base, w, d, tile){
  const key=base.uuid+'_'+Math.round(w)+'_'+Math.round(d);
  if(MAT_CLONES[key]) return MAT_CLONES[key];
  const m=base.clone();
  if(base.map){
    const t=base.map.clone(); t.needsUpdate=true;
    t.wrapS=t.wrapT=THREE.RepeatWrapping;
    t.repeat.set(Math.max(1,Math.round(w/tile)), Math.max(1,Math.round(d/tile)));
    m.map=t;
  }
  MAT_CLONES[key]=m;
  return m;
}
function sidewalk(x0,z0,x1,z1){
  const w=x1-x0, d=z1-z0;
  const m=new THREE.Mesh(new THREE.BoxGeometry(w,0.15,d), tiledMat(M.walk, w, d, 2.4));
  m.position.set((x0+x1)/2, 0.075, (z0+z1)/2);
  m.receiveShadow=true; m.castShadow=false;
  G.scene.add(m);
  addCollider(x0,z0,x1,z1,0.15);
}
function crosswalk(cx,cz,horiz,w,d){
  const tex=canvasTex('cw',128,64,(g)=>{
    g.fillStyle='#3d4045'; g.fillRect(0,0,128,64);
    g.fillStyle='#d8d8d2';
    for(let i=0;i<8;i++) g.fillRect(6+i*15,6,9,52);
  });
  const WW=w||14, DD=d||6;
  const ww=horiz?WW:DD, dd=horiz?DD:WW;
  const m=new THREE.Mesh(new THREE.PlaneGeometry(ww,dd),
    new THREE.MeshLambertMaterial({map:tex}));
  m.rotation.x=-Math.PI/2;
  m.position.set(cx,0.09,cz);
  m.receiveShadow=true;
  G.scene.add(m);
}
function roadPlane(x0,z0,x1,z1,mat,y){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(x1-x0,z1-z0),
    tiledMat(mat||M.asphalt, x1-x0, z1-z0, 9));
  m.rotation.x=-Math.PI/2;
  m.position.set((x0+x1)/2, y||0.022, (z0+z1)/2);
  m.receiveShadow=true;
  G.scene.add(m);
}

// ---------- уличный фонарь + провода ----------
function makeStreetlights(zs, sideXs, axis){
  const grp=new THREE.Group();
  const poleGeo=new THREE.CylinderGeometry(0.09,0.13,7.2,6);
  const armGeo=new THREE.BoxGeometry(2.4,0.12,0.14);
  const headGeo=new THREE.BoxGeometry(0.9,0.22,0.5);
  const headMat=new THREE.MeshBasicMaterial({color:0xfff1cf}); // фонарь горит
  const zs2=[];
  for(const z of zs){
    for(const sx of sideXs){
      const p=new THREE.Mesh(poleGeo, M.steel);
      p.position.set(sx,3.6,z); p.castShadow=true;
      let hx;
      if(axis==='x'){ // улица вдоль X: рычаг поперёк дороги, к центру проезда
        const dir=(z < -51) ? 1 : -1;
        hx=sx;
        const a=new THREE.Mesh(armGeo, M.steel);
        a.position.set(sx,7.0,z+dir*1.1);
        const h=new THREE.Mesh(headGeo, headMat);
        h.position.set(sx,6.9,z+dir*2.1);
        grp.add(p,a,h);
        zs2.push([sx, z+dir*2.1]);
        continue;
      }
      hx=sx+(sx>0?-2.1:2.1);
      const a=new THREE.Mesh(armGeo, M.steel);
      a.position.set(sx+(sx>0?-1.1:1.1),7.0,z);
      const h=new THREE.Mesh(headGeo, headMat);
      h.position.set(hx,6.9,z);
      grp.add(p,a,h);
      zs2.push([hx, z]);
    }
  }
  G.scene.add(grp);
  // провода: провисающие кабели между фонарями вдоль улицы
  const cableMat=new THREE.MeshLambertMaterial({color:0x22242a});
  for(let k=0;k<3;k++){
    for(let i=0;i<zs2.length-1;i++){
      const [x1,z1]=zs2[i], [x2,z2]=zs2[i+1];
      if(Math.abs(x1-x2)>3) continue;
      if((i+k)%3!==0) continue;
      const c1=new THREE.Vector3(x1,6.6-k*0.22,z1);
      const c2=new THREE.Vector3((x1+x2)/2,5.8-k*0.22,(z1+z2)/2);
      const c3=new THREE.Vector3(x2,6.6-k*0.22,z2);
      const cur=new THREE.CatmullRomCurve3([c1,c2,c3]);
      const tube=new THREE.Mesh(new THREE.TubeGeometry(cur,10,0.028,4), cableMat);
      G.scene.add(tube);
    }
  }
}

// ---------- торговые автоматы ----------
function vending(x,z,rotY){
  const g=new THREE.Group();
  const bodyCol=['#c23a3a','#175f96','#e0861f','#1f6a48'][Math.floor(Math.random()*4)];
  const b=new THREE.Mesh(new THREE.BoxGeometry(1.1,1.9,0.85),
    new THREE.MeshLambertMaterial({color:bodyCol}));
  b.position.y=0.95; b.castShadow=true; b.receiveShadow=true;
  g.add(b);
  const tex=canvasTex('vm'+bodyCol,128,224,(gg)=>{
    gg.fillStyle=bodyCol; gg.fillRect(0,0,128,224);
    gg.fillStyle='#dfe6ea'; gg.fillRect(10,12,108,150);
    for(let r=0;r<4;r++) for(let cc=0;cc<4;cc++){
      gg.fillStyle=['#c23a3a','#e0b31f','#3a7ac2','#2f9c5a','#e0861f'][Math.floor(Math.random()*5)];
      gg.fillRect(16+cc*26, 20+r*34, 20, 24);
    }
    gg.fillStyle='#20242a'; gg.fillRect(10,172,108,40);
    gg.fillStyle='#8fa3b8'; gg.fillRect(18,180,40,24);
  });
  const front=new THREE.Mesh(new THREE.PlaneGeometry(1.0,1.75),
    new THREE.MeshBasicMaterial({map:tex}));
  front.position.set(0,0.98,0.44);
  g.add(front);
  g.position.set(x,0.12,z); g.rotation.y=rotY||0;
  G.scene.add(g);
  addCollider(x-0.7,z-0.6,x+0.7,z+0.6,1.9);
}

// ---------- скамейки, такси, голубиные мелочи ----------
function bench(x,z,rotY){
  const g=new THREE.Group();
  const seat=new THREE.Mesh(new THREE.BoxGeometry(1.9,0.09,0.5), new THREE.MeshLambertMaterial({color:0x7a5c3e}));
  seat.position.y=0.46; seat.castShadow=true;
  const back=new THREE.Mesh(new THREE.BoxGeometry(1.9,0.42,0.08), seat.material);
  back.position.set(0,0.78,-0.22);
  const l1=new THREE.Mesh(new THREE.BoxGeometry(0.08,0.46,0.44), M.steel);
  l1.position.set(-0.8,0.23,0);
  const l2=l1.clone(); l2.position.x=0.8;
  g.add(seat,back,l1,l2);
  g.position.set(x,0.15,z); g.rotation.y=rotY||0;
  G.scene.add(g);
  addCollider(x-1,z-0.45,x+1,z+0.45,0.8);
}
function taxi(x,z,rotY){
  const g=new THREE.Group();
  const b=new THREE.Mesh(new THREE.BoxGeometry(4.4,1.15,1.8), M.taxiY);
  b.position.y=0.85; b.castShadow=true;
  const cab=new THREE.Mesh(new THREE.BoxGeometry(2.4,0.85,1.7), M.taxiY);
  cab.position.set(-0.2,1.75,0); cab.castShadow=true;
  const gl=new THREE.Mesh(new THREE.BoxGeometry(2.42,0.5,1.72), M.glass);
  gl.position.set(-0.2,1.8,0);
  const sign=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.22,0.4), new THREE.MeshBasicMaterial({color:0xf2ecd9}));
  sign.position.set(-0.2,2.3,0);
  g.add(b,cab,gl,sign);
  for(const [wx,wz] of [[-1.5,0.95],[1.5,0.95],[-1.5,-0.95],[1.5,-0.95]]){
    const wh=new THREE.Mesh(new THREE.CylinderGeometry(0.36,0.36,0.24,10), M.dark);
    wh.rotation.x=Math.PI/2; wh.position.set(wx,0.36,wz);
    g.add(wh);
  }
  g.position.set(x,0,z); g.rotation.y=rotY||0;
  G.scene.add(g);
  addCollider(x-2.4,z-1.2,x+2.4,z+1.2,2);
}

// ---------- люди ----------
const TALKERS=[];
const peopleSpecs=[];   // заполняется в buildCity(), применяется после загрузки GLB
// v35: v = вариант внешности NPC: h — рост по возрасту (метры),
// tints — [подстрока имени материала, цвет-множитель]. Модель у всех — Давина
// (аниме-стиль), ушки/хвост скрываются внутри applyPersonaVariant.
function makePerson(key, name, path, speed, dialog, v){
  const model=G.personas[key];
  if(!model) return null;
  const obj=cloneSkinned(model);   // клоны со СВОИМИ костями
  applyPersonaVariant(obj, v);     // v35: перекраска + рост + без ушек/хвоста
  obj.traverse(o=>{ if(o.isMesh){o.castShadow=true;o.receiveShadow=true;} });
  obj.position.set(path[0][0], 0, path[0][1]);
  if(path.length>1) obj.rotation.y=Math.atan2(path[1][0]-path[0][0], path[1][1]-path[0][1]);
  G.scene.add(obj);
  // v39: процедурная анимация вместо mixer-клипа 'andar'. Замер по GLB: клип
  // махал стопой на 85° и бедром на 45° — на пользовательской раскраске весов
  // это рвало обувь и штанины («взрыв обуви у NPC»). Процедурный шаг с теми же
  // задушенными амплитудами, что у Давины (v34). Инстанс ПОСЛЕ
  // applyPersonaVariant — сутулость/чиби-голова входят в rest-кэш; физика
  // одежды (подол/шнурки) строится на геометрии этого инстанса.
  const proc=makeProcAnim(obj, (G.personaAnims&&G.personaAnims[key])||[]);
  // v43 M2: трость вертикально в МИРЕ в позе шага (ось кости кисти сама по
  // себе не вертикальна — без этого трость торчала горизонтальной палкой)
  const cane=obj.getObjectByName('NPC_Cane');
  if(cane && cane.parent && cane.parent.isBone){
    proc.update(1/60,{moving:true,run:false,onGround:true,vy:0});
    obj.updateMatrixWorld(true);
    const wq=new THREE.Quaternion(); cane.parent.getWorldQuaternion(wq);
    cane.quaternion.copy(wq).invert();
    proc.update(1/60,{moving:false,run:false,onGround:true,vy:0});
  }
  const w={ obj, proc, path, idx:Math.min(1,path.length-1), speed:speed||1.1, wait:0, t:Math.random()*10, name, dialog,
            moving:false };
  w.update=(dt)=>{
    w.t+=dt;
    const target=w.path[w.idx];
    const dx=target[0]-w.obj.position.x, dz=target[1]-w.obj.position.z;
    const d=Math.hypot(dx,dz);
    w.moving=false;
    if(w.wait>0){ w.wait-=dt; }
    else if(d<0.35){ w.idx=(w.idx+1)%w.path.length; w.wait=0.6+Math.random()*1.8; }
    else {
      const step=Math.min(d, w.speed*dt);
      w.obj.position.x+=dx/d*step;
      w.obj.position.z+=dz/d*step;
      w.obj.rotation.y=Math.atan2(dx,dz);
      w.moving=true;
    }
    proc.update(dt, {moving:w.moving, run:false, onGround:true, vy:0});
  };
  G.walkers.push(w);
  if(dialog) TALKERS.push(w);
  G.stats.persons++;
  return w;
}

// ---------- диалог ----------
// v43 M1.15: dialog может быть СТРОКОЙ (как раньше) или МАССИВОМ реплик —
// E листает цепочку; после последней реплики вызывается questOnTalk(говорящий).
function updateDialog(){
  const box=document.getElementById('dialog');
  const pressed=G.talkPressed; G.talkPressed=false;
  if(G.activeDialog){
    if(pressed){
      if(G.arrDlg){
        const d=G.arrDlg.w.dialog;
        if(G.arrDlg.i < d.length){
          box.querySelector('.txt').textContent=d[G.arrDlg.i++];
        } else {
          G.activeDialog=false; G.arrDlg=null; box.style.display='none';
          if(G.questOnTalk) G.questOnTalk(G.arrWho);
        }
      } else { G.activeDialog=false; box.style.display='none'; }
    }
    return;
  }
  if(!pressed) return;
  const pz=G.player.pos;
  let best=null, bd=3.4*3.4;
  for(const t of TALKERS){
    const dx=t.obj.position.x-pz.x, dz=t.obj.position.z-pz.z;
    const d=dx*dx+dz*dz;
    if(d<bd){ bd=d; best=t; }
  }
  if(best){
    G.activeDialog=true;
    box.querySelector('.who').textContent=best.name;
    if(Array.isArray(best.dialog)){
      G.arrDlg={w:best, i:1}; G.arrWho=best;
      box.querySelector('.txt').textContent=best.dialog[0];
      box.style.display='block';
    } else {
      G.arrDlg=null;
      box.querySelector('.txt').textContent=best.dialog;
      box.style.display='block';
      if(G.questOnTalk) G.questOnTalk(best);
    }
  }
}

// ---------- РОЖДЕСТВЕНСКИЙ ДЕКОР (состояние «Настоящее») ----------
const TREE_TIERS=[[2.15,2.0,1.45],[1.72,1.9,2.6],[1.32,1.8,3.7],[0.95,1.6,4.7],[0.62,1.3,5.6]];
function makeXmasTree(x,z,s){
  const grp=new THREE.Group();
  const trunk=new THREE.Mesh(new THREE.CylinderGeometry(0.22,0.30,1.3,7),
    new THREE.MeshLambertMaterial({color:0x4a3c30}));
  trunk.position.y=0.65; trunk.castShadow=true;
  grp.add(trunk);
  const green=new THREE.MeshLambertMaterial({color:0x1f3d2c});
  for(const [r,hh,y] of TREE_TIERS){
    const cone=new THREE.Mesh(new THREE.ConeGeometry(r,hh,9), green);
    cone.position.y=y; cone.castShadow=true;
    grp.add(cone);
  }
  const star=new THREE.Mesh(new THREE.OctahedronGeometry(0.42,0),
    new THREE.MeshBasicMaterial({color:0xffc400}));
  star.position.y=6.55; star.rotation.z=0.4;
  grp.add(star);
  grp.position.set(x,0.12,z); grp.scale.setScalar(s||1);
  G.scene.add(grp);
  addCollider(x-0.5,z-0.5,x+0.5,z+0.5,1.0);
  G.decorAudit.push({kind:'tree',x:x,y:0,z:z});
  G.stats.decorTrees++;
  return grp;
}
const BAUBLE_COLORS=[0xff2a2a,0xffc400,0x66ccff,0xffe06b,0xff4f9a];
function treeBaubles(grp,n,scale){
  const geo=new THREE.SphereGeometry(0.13,8,7);
  const inst=new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({color:0xffffff}), n);
  const m=new THREE.Matrix4(); const col=new THREE.Color();
  for(let i=0;i<n;i++){
    const t=TREE_TIERS[i%TREE_TIERS.length];
    const a=(i*2.399)%6.283;
    const rr=t[0]*0.8;
    m.setPosition(Math.cos(a)*rr, t[2]+(Math.random()-0.3)*t[1]*0.5, Math.sin(a)*rr);
    inst.setMatrixAt(i,m);
    col.setHex(BAUBLE_COLORS[i%BAUBLE_COLORS.length]);
    inst.setColorAt(i,col);
  }
  inst.instanceColor && (inst.instanceColor.needsUpdate=true);
  if(scale) inst.scale.setScalar(scale);
  grp.add(inst);
  G.stats.decorBulbs+=n;
}
function garlandSpan(x0,z0,x1,z1,y0,sag,bulbs){
  const cableMat=new THREE.MeshLambertMaterial({color:0x22242a});
  const c1=new THREE.Vector3(x0,y0,z0);
  const cm=new THREE.Vector3((x0+x1)/2, y0-sag, (z0+z1)/2);
  const c2=new THREE.Vector3(x1,y0,z1);
  const cur=new THREE.CatmullRomCurve3([c1,cm,c2]);
  const tube=new THREE.Mesh(new THREE.TubeGeometry(cur,12,0.04,4), cableMat);
  G.scene.add(tube);
  const geo=new THREE.SphereGeometry(0.105,8,6);
  const inst=new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({color:0xffffff}), bulbs);
  const m=new THREE.Matrix4(); const col=new THREE.Color();
  for(let i=0;i<bulbs;i++){
    const t=(i+0.5)/bulbs;
    const p=cur.getPoint(t);
    m.setPosition(p.x, p.y-0.11, p.z);
    inst.setMatrixAt(i,m);
    col.setHex(BAUBLE_COLORS[(i+((z0*7)|0))%BAUBLE_COLORS.length]);
    inst.setColorAt(i,col);
  }
  inst.instanceColor && (inst.instanceColor.needsUpdate=true);
  G.scene.add(inst);
  G.stats.decorBulbs+=bulbs;
}
function snowMound(x,z,r){
  const m=new THREE.Mesh(new THREE.CircleGeometry(1,22),
    new THREE.MeshLambertMaterial({color:0xeef2f5}));
  m.scale.set(r,r*0.7,1);
  m.rotation.x=-Math.PI/2;
  m.position.set(x,0.09,z);
  m.receiveShadow=true;
  G.scene.add(m);
}
function wreath(x,z,rotY){
  const g=new THREE.Group();
  const tor=new THREE.Mesh(new THREE.TorusGeometry(0.48,0.10,8,20),
    new THREE.MeshLambertMaterial({color:0x2c5c3a}));
  tor.castShadow=true;
  g.add(tor);
  const bow=new THREE.MeshLambertMaterial({color:0xc23a3a});
  const b1=new THREE.Mesh(new THREE.BoxGeometry(0.14,0.18,0.10), bow); b1.position.y=-0.52;
  const b2=new THREE.Mesh(new THREE.BoxGeometry(0.10,0.14,0.09), bow); b2.position.set(-0.08,-0.42,0); b2.rotation.z=0.5;
  const b3=new THREE.Mesh(new THREE.BoxGeometry(0.10,0.14,0.09), bow); b3.position.set(0.08,-0.42,0); b3.rotation.z=-0.5;
  g.add(b1,b2,b3);
  g.position.set(x,2.75,z); g.rotation.y=rotY||0;
  G.scene.add(g);
  G.decorAudit.push({kind:'wreath',x:x,y:2.75,z:z});
  G.stats.decorWreaths++;
}
function posterTexture(variant){
  return canvasTex('xmasPoster'+variant,256,96,(g)=>{
    const themes=[
      {bg:'#123524', fg:'#f3e8c8', t:'メリークリスマス', sub:'MERRY CHRISTMAS'},
      {bg:'#5c1a1a', fg:'#ffd479', t:'クリスマスイブ', sub:'CHRISTMAS EVE'},
      {bg:'#1d2b4a', fg:'#f3e8c8', t:'聖なる夜', sub:'SILENT NIGHT'},
    ];
    const th=themes[variant%3];
    g.fillStyle=th.bg; g.fillRect(0,0,256,96);
    g.strokeStyle=th.fg; g.lineWidth=3; g.strokeRect(6,6,244,84);
    g.fillStyle=th.fg; g.textAlign='center'; g.textBaseline='middle';
    g.font='700 30px sans-serif'; g.fillText(th.t,128,38);
    g.font='600 15px sans-serif'; g.globalAlpha=0.85; g.fillText(th.sub,128,64); g.globalAlpha=1;
    g.fillStyle='rgba(255,255,255,0.5)';
    for(let i=0;i<24;i++){ g.beginPath(); g.arc(Math.random()*256,Math.random()*96,1.5,0,6.3); g.fill(); }
  });
}
function xmasPoster(x,z,rotY,variant){
  const m=new THREE.Mesh(new THREE.PlaneGeometry(3.0,1.12),
    new THREE.MeshBasicMaterial({map:posterTexture(variant)}));
  m.position.set(x,3.35,z); m.rotation.y=rotY;
  G.scene.add(m);
  G.decorAudit.push({kind:'poster',x:x,y:3.35,z:z});
  G.stats.decorPosters++;
}
function buildChristmas(){
  // ёлки: главная на площади (крупная) + четыре по городу — все на открытых местах
  const main=makeXmasTree(-6,-158,1.6);  treeBaubles(main, 16);
  snowMound(-6,-158,4.2);
  const t4=makeXmasTree(-26,-122,0.95); treeBaubles(t4, 6);
  // t2/t3/t5 — модельные ёлки (Quaternius Ultimate Nature, CC0), декор в loadModelTrees
  snowMound(-38,-128,2.6); snowMound(30,-124,2.8); snowMound(-40,-160,2.6);
  // тёплые точечные огни у трёх главных ёлок (матовые, без пульсации)
  for(const [lx,lz] of [[-6,-158],[-38,-128],[30,-124]]){
    const pl=new THREE.PointLight(0xffc98a, 1.0, 32, 2);
    pl.position.set(lx, 3.4, lz);
    G.scene.add(pl);
  }
  // гирлянды над Чуо-дори: концы точно на фонарях (фонари стоят на x=±15.6)
  for(const z of [-135,-105,-75,-45,15,45,75,105,135,165,195,225]){
    garlandSpan(-15.6,z, 15.6,z, 6.35, 1.15, 15);
  }
  // гирлянды вдоль Ясукуни-дори: фонари на z=-68.3 (север) и z=-33.7 (юг)
  garlandSpan(-40,-68.3, -80,-68.3, 6.4, 1.2, 12);
  garlandSpan(-80,-68.3, -120,-68.3, 6.4, 1.2, 12);
  garlandSpan(40,-68.3, 80,-68.3, 6.4, 1.2, 12);
  garlandSpan(80,-68.3, 120,-68.3, 6.4, 1.2, 12);
  // поперёк проезжей части — гирлянды над дорогой
  garlandSpan(-40,-68.3, -40,-33.7, 6.4, 1.2, 12);
  garlandSpan(-80,-68.3, -80,-33.7, 6.4, 1.2, 12);
  garlandSpan(-120,-68.3, -120,-33.7, 6.4, 1.2, 12);
  garlandSpan(40,-68.3, 40,-33.7, 6.4, 1.2, 12);
  garlandSpan(80,-68.3, 80,-33.7, 6.4, 1.2, 12);
  garlandSpan(120,-68.3, 120,-33.7, 6.4, 1.2, 12);
  // венки на фасадах Чуо-дори: вплотную к стене (∓16.875 лицевая плоскость), лицом на улицу.
  // [z венка, x, ry] — запад x=-16.765 (ry=PI/2), восток x=16.765 (ry=-PI/2)
  for(const [wz,wx,ry] of [
    [-103,-16.765,Math.PI/2],[-85,-16.765,Math.PI/2],[-13,-16.765,Math.PI/2],[45,-16.765,Math.PI/2],
    [107,-16.765,Math.PI/2],[161,-16.765,Math.PI/2],[215,-16.765,Math.PI/2],
    [-103,16.765,-Math.PI/2],[-80,16.765,-Math.PI/2],[-19,16.765,-Math.PI/2],[49,16.765,-Math.PI/2],
    [107,16.765,-Math.PI/2],[163,16.765,-Math.PI/2],[211,16.765,-Math.PI/2],
  ]){
    wreath(wx, wz, ry);
  }
  // венки на южных фасадах рейки Ясукуни (стена z=-69.875), вплотную
  for(const wx of [-44,-84,44,84]) wreath(wx, -69.765, 0);
  // праздничные витрины-плакаты: вплотную к стенам, лицом на улицу
  // [x стены, z стены, направление: -1 запад / +1 восток / 0 юг (рейка Ясукуни)]
  let pv=0;
  for(const [wallX,wallZ,dir] of [
    [-16.875,-96,-1],[-16.875,-24,-1],[-16.875,50,-1],[-16.875,148,-1],
    [16.875,-75,1],[16.875,-8,1],[16.875,58,1],[16.875,156,1],
    [-52,-69.875,0],[84,-69.875,0],[-120,-69.875,0],[130,-69.875,0],
  ]){
    const px = dir===0 ? wallX : wallX - dir*0.08;
    const pz = dir===0 ? wallZ+0.08 : wallZ;
    xmasPoster(px, pz, dir>0? -Math.PI/2 : (dir<0? Math.PI/2 : 0), pv++);
  }  // снежный покров: площадь и обочины — сугробы с мягким рваным краем
  const patchMat=new THREE.MeshLambertMaterial({map:texSnowPatch(), transparent:true,
    depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2});
  for(const [cx,cz,r] of [
    [-24,-166,8],[0,-172,9],[-30,-146,8],[24,-151,8],[0,-176,11],
    [-24,-136,6],[25,-129,8],[-38,-136,7],[30,-161,8],[22,-123,6],
    [-7,-59,4],[-100,-59.5,6],[100,-59.5,6],[-160,-60,5],[160,-60,5],
  ]){
    const m=new THREE.Mesh(new THREE.CircleGeometry(1,20), patchMat);
    m.scale.set(r, r*0.62, 1);
    m.rotation.x=-Math.PI/2;
    m.position.set(cx,0.088,cz);
    m.receiveShadow=true;
    G.scene.add(m);
  }
}

// ---------- модельные деревья: Quaternius Ultimate Nature, CC0 ----------
// зимние (снежные пайны/берёза/клён) вдоль улиц, зелёные пайны — модельные ёлки
const TREE_SPOTS={
  // [z] вдоль Чуо-дори: деревья у бордюра x=∓12.3, между фонарями/венками/плакатами
  w:[-80,-58,-19,0,37,62,83,98,120,156,178,205,220],
  e:[-108,-90,-60,-32,27,44.5,78,102.5,130,160,180,203,218],
  // Ясукуни-дори: у бордюра север z=-65.3, юг z=-35.7
  ykN:[-60,-100,-140,-180,-220,60,100,140,180,220],
  ykS:[-60,-100,-140,-180,-220,60,100,140,180,220],
  // площадь у станции
  plaza:[[-40,-127],[40,-127],[-40,-170],[40,-170]],
};
const XMAS_MODEL=[[-38,-128,6.2],[30,-124,7.0],[-40,-160,6.2]]; // вместо t2/t3/t5
const TREE_WINTER=['PineTree_Snow_1','PineTree_Snow_2','PineTree_Snow_3','CommonTree_Snow_1','BirchTree_Snow_1'];
const TREE_GREEN=['PineTree_1','PineTree_2','PineTree_3'];
function loadModelTrees(){
  const proto={winter:[],green:[]};
  let left=TREE_WINTER.length+TREE_GREEN.length;
  function decode(name,kind){
    dpLoadGLB(name, gltf=>{
      const src=gltf.scene;
      src.traverse(o=>{ if(o.isMesh){ o.castShadow=true; o.receiveShadow=false; } });
      const box=new THREE.Box3().setFromObject(src);
      const size=new THREE.Vector3(); box.getSize(size);
      const wrap=new THREE.Group();
      src.position.set(-(box.min.x+box.max.x)/2, -box.min.y, -(box.min.z+box.max.z)/2);
      wrap.add(src);
      wrap.userData={h:size.y};
      proto[kind].push(wrap);
      if(--left===0) placeModelTrees();
    },()=>{ console.warn('дерево не декодировано:', name); if(--left===0) placeModelTrees(); });
  }
  function put(x,z,kind,targetH){
    const arr=proto[kind];
    if(!arr.length) return;
    const src=arr[Math.floor(Math.random()*arr.length)];
    const c=src.clone(true);
    c.scale.setScalar(targetH/(src.userData.h||5));
    c.rotation.y=Math.random()*6.283;
    c.position.set(x,0.14,z);
    G.scene.add(c);
    addCollider(x-0.35,z-0.35,x+0.35,z+0.35,2.0);
    G.stats.modelTrees=(G.stats.modelTrees||0)+1;
  }
  // шары + звезда на модельной ёлке: профиль конуса из её габаритов
  function decorXmas(root,tx,tz){
    const box=new THREE.Box3().setFromObject(root);
    const minY=box.min.y, maxY=box.max.y;
    const w=Math.max(box.max.x-box.min.x, box.max.z-box.min.z);
    const n=11;
    const inst=new THREE.InstancedMesh(new THREE.SphereGeometry(0.12,8,7),
      new THREE.MeshBasicMaterial({color:0xffffff}), n);
    const m=new THREE.Matrix4(); const col=new THREE.Color();
    for(let i=0;i<n;i++){
      const t=0.22+0.62*(i/(n-1));
      const y=minY+t*(maxY-minY);
      const rr=Math.max(0.3, w*0.46*(1-t*0.78));
      const a=(i*2.399)%6.283;
      m.setPosition(tx+Math.cos(a)*rr, y, tz+Math.sin(a)*rr);
      inst.setMatrixAt(i,m);
      col.setHex(BAUBLE_COLORS[i%BAUBLE_COLORS.length]);
      inst.setColorAt(i,col);
    }
    inst.instanceColor && (inst.instanceColor.needsUpdate=true);
    G.scene.add(inst);
    const star=new THREE.Mesh(new THREE.OctahedronGeometry(0.34,0),
      new THREE.MeshBasicMaterial({color:0xffc400}));
    star.position.set(tx, maxY+0.34, tz); star.rotation.z=0.4;
    G.scene.add(star);
  }
  function placeModelTrees(){
    for(const z of TREE_SPOTS.w)  put(-12.3, z,  'winter', 4.8+Math.random()*1.6);
    for(const z of TREE_SPOTS.e)  put( 12.3, z,  'winter', 4.8+Math.random()*1.6);
    for(const x of TREE_SPOTS.ykN) put(x, -65.3, 'winter', 5.0+Math.random()*1.6);
    for(const x of TREE_SPOTS.ykS) put(x, -35.7, 'winter', 5.0+Math.random()*1.6);
    for(const [x,z] of TREE_SPOTS.plaza) put(x, z, 'winter', 5.4+Math.random());
    for(const [tx,tz,th] of XMAS_MODEL){
      const arr=proto.green;
      if(!arr.length) continue;
      const src=arr[Math.floor(Math.random()*arr.length)];
      const c=src.clone(true);
      c.scale.setScalar(th/(src.userData.h||5));
      c.rotation.y=Math.random()*6.283;
      c.position.set(tx,0.14,tz);
      G.scene.add(c);
      addCollider(tx-0.5,tz-0.5,tx+0.5,tz+0.5,1.0);
      decorXmas(c,tx,tz);
      G.decorAudit.push({kind:'tree',x:tx,y:0,z:tz});
      G.stats.decorTrees++;
      G.stats.modelTrees=(G.stats.modelTrees||0)+1;
    }
  }
  TREE_WINTER.forEach(n=>decode(n,'winter'));
  TREE_GREEN.forEach(n=>decode(n,'green'));
}

// ---------- РАЗМЕТКА ГОРОДА ----------
function buildCity(){
  const pushRect=(x,z,w,d,h)=>G.buildingRects.push({x0:x-w/2,x1:x+w/2,z0:z-d/2,z1:z+d/2,h:h});
  // --- земля-асфальт всего города (высоты разнесены против з-файта) ---
  roadPlane(-235,-260,235,240, M.asphalt, 0.02);
  // апрон-переход к загородной дороге на юге
  roadPlane(-14,240,14,258, M.street, 0.045);

  // --- Чуо-дори (главная, x -11..11), от станции на юг ---
  roadPlane(-11,-150,11,255, M.street, 0.05);
  // тротуары 6 м: деревья у бордюра, пешеходный коридор у витрин.
  // разорваны на переезде Ясукуни (там зебра на всю ширину дороги)
  // и у южных ворот (апрон z 240..258 — там дорога)
  sidewalk(-17,-150,-11,-64); sidewalk(-17,-38,-11,240);
  sidewalk(11,-150,17,-64);   sidewalk(11,-38,17,240);
  // --- Ясукуни-дори (поперечная, z -64..-38), тротуары 6 м ---
  roadPlane(-250,-64,-11,-38, M.street, 0.05);
  roadPlane(11,-64,250,-38, M.street, 0.05);
  sidewalk(-250,-70,-11,-64); sidewalk(-250,-38,-11,-32);
  sidewalk(11,-70,250,-64);   sidewalk(11,-38,250,-32);
  crosswalk(0,-51,true,14,26);   // зебра через всю ширину Ясукуни
  G.zebraFull=true;
  // --- площадь у станции ---
  roadPlane(-45,-182,45,-118, M.plaza, 0.065);
  crosswalk(0,-116,true);

  // --- виадук + станция ---
  makeViaduct(-216, -250, 250);
  makeStation(0, -189);
  makeTrain(-206);

  // --- Yodobashi: восточный мегаблок, вывеска на запад к Чуо-дори ---
  makeYodobashi(82, -140, 88, 64, 45);
  pushRect(82, -140, 88, 64, 45);
  // Radio Kaikan
  makeRadioKaikan(-26, -136);

  // --- застройка Чуо-дори: западная и восточная стороны ---
  // фасады на кромке 6-метровых тротуаров (x=∓17), угловые корпуса за своими
  // тротуарами Ясукуни (z=-70 север, z=-32.5 юг), коридор дороги свободен
  // [x-центр, z-центр, w, d, h]
  const west=[
    [-27,-106,20,26,38],[-28,-81,22,22,44],[-29,-12,24,40,30],[-27,42,20,46,26],
    [-28,104,22,44,34],[-27,158,20,44,22],[-28,212,22,56,28],
  ];
  const east=[
    [27,-101.5,20,20,42],[28,-80.5,22,21,36],[28,-4,22,44,46],[27,52,20,44,30],
    [28,110,22,44,38],[27,166,20,44,24],[28,215,22,50,20],
  ];
  for(const [x,z,w,d,h] of west){ makeBuilding(x,z,w,d,h); pushRect(x,z,w,d,h); }
  for(const [x,z,w,d,h] of east){ makeBuilding(x,z,w,d,h,{wall:'#b6bac2'}); pushRect(x,z,w,d,h); }

  // --- вывески Чуо-дори (перпендикулярные лезвия, вдоль X) ---
  // пластина шириной wdt лежит ВДОЛЬ нормали к фасаду: центр = фасад + wdt/2 − 0.06
  // (внутренняя грань на 6 см в стене — «крепление», вся надпись снаружи)
  const signSets=[
    [-16.31,-100,'電気街','#ffffff','#c23a3a',7.5],[16.31,-100,'アキバ','#c23a3a','#ffffff',8.5],
    [-16.31,-30,'ゲーム','#155a96','#ffffff',7.5],[16.31,-16,'コミック','#ffffff','#155a96',9],
    [-16.31,30,'ホビー','#1f6a48','#ffffff',7],[16.31,40,'フィギュア','#ffffff','#1f6a48',8],
    [-16.31,92,'カフェ','#c07a20','#ffffff',7.5],[16.31,98,'メイド','#c23a3a','#ffffff',8.5],
    [-16.31,146,'電器','#155a96','#ffffff',7],[16.31,154,'パーツ','#1f6a48','#ffffff',7.5],
  ];
  for(const [sx,sz,txt,bg,fg,hg] of signSets){
    addBlade(G.scene, sx, 6.2, sz, 0, txt, bg, fg, hg, 1.25);
    G.decorAudit.push({kind:'blade',x:sx,y:6.2,z:sz,ax:'x',w:1.25});
  }
  // пара вывесок вдоль Ясукуни-дори (лезвия вдоль Z, южные фасады рейки z=-69.875)
  addBlade(G.scene, -52, 6.2, -69.335, Math.PI/2, '書店', '#ffffff', '#155a96', 6.5, 1.2);
  addBlade(G.scene, 54.5, 6.2, -69.385, Math.PI/2, '喫茶', '#c07a20', '#ffffff', 6, 1.1);
  G.decorAudit.push({kind:'blade',x:-52,y:6.2,z:-69.335,ax:'z',w:1.2},
                    {kind:'blade',x:54.5,y:6.2,z:-69.385,ax:'z',w:1.1});

  // --- застройка за северным тротуаром Ясукуни-дори (южный фасад z=-69.875) ---
  const yasukuni=[
    [-52,-80,24,20,24],[-80,-80,30,20,18],[-120,-80,34,20,28],[-170,-80,40,20,20],[-215,-80,36,20,26],
    [56,-80,30,20,30],[86,-80,30,20,22],[130,-80,36,20,26],[180,-80,36,20,20],[222,-80,30,20,24],
  ];
  for(const [x,z,w,d,h] of yasukuni){ makeBuilding(x,z,w,d,h,{wall:'#c9b9a1'}); pushRect(x,z,w,d,h); }

  // --- внутренние кварталы (небо-лайн за фасадами) ---
  const inner=[
    [-70,-110.5,50,40,16],[-130,-110.5,56,40,20],[-190,-110.5,60,40,14],
    [-70,-6,50,52,22],[-130,-6,56,52,17],[-190,-6,60,52,24],
    [-70,62,50,56,14],[-130,62,56,56,19],[-190,62,60,56,15],
    [-70,150,50,56,21],[-130,150,56,56,13],[-190,150,60,56,18],
    [-70,220,50,52,16],[-130,220,56,52,20],[-190,220,60,52,14],
    [70,-6,52,52,18],[130,-6,56,52,14],[190,-6,56,52,22],
    [70,62,52,56,15],[130,62,56,56,21],[190,62,56,56,13],
    [70,150,52,56,19],[130,150,56,56,14],[190,150,56,56,17],
    [70,220,52,52,16],[130,220,56,52,21],[190,220,56,52,15],
  ];
  for(const [x,z,w,d,h] of inner){ makeBuilding(x,z,w,d,h,{wall:'#9aa0a8'}); pushRect(x,z,w,d,h); }

  // --- фонари/провода вдоль Чуо-дори и Ясукуни (ось 'x': рычаг поперёк улицы) ---
  makeStreetlights([-135,-105,-75,-45,-15,15,45,75,105,135,165,195,225], [-15.6,15.6]);
  makeStreetlights([-68.3], [-40,-80,-120,40,80,120], 'x');
  makeStreetlights([-33.7], [-40,-80,-120,40,80,120], 'x');

  // --- автоматы: кластеры как в реальной Акихабаре (у витрин, на тротуарах) ---
  for(const [vx,vz,ry] of [[-16.4,150,Math.PI/2],[-16.4,152.6,Math.PI/2],[16.4,60,-Math.PI/2],[16.4,62.6,-Math.PI/2],
      [16.4,63.4,-Math.PI/2],[-16.4,44,Math.PI/2],[16.4,196,-Math.PI/2],[-16.4,196,Math.PI/2],[-16.4,198.6,Math.PI/2],
      [30,-33.4,Math.PI],[-30,-33.4,Math.PI],[16.4,-16,-Math.PI/2]]){
    vending(vx,vz,ry);
  }

  // --- скамейки и такси ---
  bench(-16.4,-124,Math.PI/2); bench(16.4,-124,-Math.PI/2); bench(-16.4,20,Math.PI/2); bench(16.4,150,-Math.PI/2);
  taxi(-6.5,-62.3,0.1); taxi(7,-132,Math.PI/2);

  // --- рождественский декор (сочельник) ---
  buildChristmas();
  // --- модельные деревья (Quaternius): асинхронно, подставятся после декода ---
  loadModelTrees();

  // --- люди: маршруты по тротуарам и площади (модели подставятся после загрузки) ---
  // v36: «атака клонов» снята — у каждого из 12 свой пресет: пол (male:
  // плоская грудь, широкие плечи, короткая стрижка), рост по возрасту,
  // цвет волос/глаз/куртки/брюк, вариация плеч (sh, ±мм), сутулость (old,
  // рад), чиби-голова детей (chibi). Возраст: Цуба ~10, Мио ~8 — дети,
  // Юки/Хана/Ая/Дзюн/Нори — подростки и молодёжь, остальные — взрослые,
  // Рё — седой старик. Розовый — ТОЛЬКО у самой Давины.
  const HAIR_BROWN=0xB98E5F, HAIR_DARK=0x5A5464, HAIR_BLOND=0xE0D29C,
        HAIR_SILVER=0xB9BCC2, HAIR_RUST=0x99552E, HAIR_COAL=0x1D1D22,
        HAIR_MOCHA=0x4A3426, HAIR_WALNUT=0x7A5230, HAIR_CARAMEL=0x9C6A3E,
        HAIR_INK=0x26262E, HAIR_SAPPHIRE=0x2E3140;
  peopleSpecs.push(
    {k:'davina', n:'Мина',  path:[[14.3,-130],[14.3,-65.5],[14.3,-36.5],[14.3,-100]], spd:1.0,
     v:{h:1.66, sh:0.004, cap:0x8A3A2E, tints:[['HAIR',0x8A5A2E],['Tops_01_CLOTH',0x9E4A44],['Bottoms_01_CLOTH',0x4A4E5C],['EyeIris',0x6A4A2A]]},
     dlg:'Добро пожаловать в рождественскую Акихабару! Сегодня сочельник — весь город в огнях, и снег идёт.'},
    {k:'davina', n:'Юки', path:[[-14.3,-136],[-14.3,-118],[-10,-122],[-14.3,-130]], spd:0.8,
     v:{h:1.55, sh:-0.003, cap:null, tints:[['HAIR',HAIR_SAPPHIRE],['Tops_01_CLOTH',0x6FAE94],['Bottoms_01_CLOTH',0x39415E],['Shoes_01_CLOTH',0xD8D4E6],['EyeIris',0x3A5A8A]]},
     dlg:'Радио Кайкан — десять этажей аниме, фигурок и ретро-игр. Смотри: вывески ведут прямо к входу.'},
    {k:'davina', n:'Кайто', path:[[-14.3,-65],[-14.3,-37.5],[-60,-37.5],[-120,-37.5],[-60,-37],[-14.3,-37]], spd:1.2,
     v:{h:1.74, male:1, cap:0x23262E, tints:[['HAIR',HAIR_COAL],['Tops_01_CLOTH',0x2C3A55],['Bottoms_01_CLOTH',0x3A3A42],['Shoes_01_CLOTH',0xD8D0BC]]},
     dlg:'Виадук Собу-линии стоит тут с довоенных лет. Электрический город вырос из лавок под его арками.'},
    {k:'davina', n:'Дзюн', path:[[14.3,30],[14.3,90],[14.3,150],[14.3,110],[14.3,60]], spd:1.05,
     v:{h:1.63, sh:0.005, cap:0x3A5A6E, tints:[['HAIR',HAIR_BROWN],['Tops_01_CLOTH',0xC2933A],['Bottoms_01_CLOTH',0x565A44],['Shoes_01_CLOTH',0x8E8E98],['EyeIris',0x4A6A3A]]},
     dlg:'На юг — переулки с автоматами и старые лавки компонентов. А за городом холмы и дорога на юго-запад.'},
    {k:'davina', n:'Рё', path:[[0,-146],[10,-146],[10,-124],[0,-124],[-10,-140]], spd:0.9,
     v:{h:1.68, male:1, old:-0.14, cap:null, tints:[['HAIR',HAIR_SILVER],['Tops_01_CLOTH',0x5E4A38],['Bottoms_01_CLOTH',0x494950]]},
     dlg:'Смотри — главная ёлка у станции. Говорят, в полночь с неё падает первый настоящий снег.'},
    {k:'davina', n:'Сора', path:[[-40,-36],[-80,-36],[-120,-36],[-80,-35],[-40,-35]], spd:1.0,
     v:{h:1.69, male:1, cap:0x2E2A26, tints:[['HAIR',HAIR_DARK],['Tops_01_CLOTH',0x6E6A4C],['Bottoms_01_CLOTH',0x54423A]]},
     dlg:'Ясукуни-дори — широкая поперечная. Слева офисы, справа живые кварталы.'},
    {k:'davina', n:'Хана', path:[[14.3,185],[14.3,238],[14.3,195],[14.3,155]], spd:0.95,
     v:{h:1.58, sh:-0.004, cap:null, tints:[['HAIR',HAIR_BLOND],['Tops_01_CLOTH',0xB85446],['Bottoms_01_CLOTH',0x46536E],['Shoes_01_CLOTH',0xEFD8D0],['EyeIris',0x8A3A3A]]},
     dlg:null},
    {k:'davina', n:'Ая', path:[[-14.3,90],[-14.3,140],[-14.3,100],[-14.3,60]], spd:1.0,
     v:{h:1.56, sh:0.003, cap:0x5E3A4A, tints:[['HAIR',HAIR_INK],['Tops_01_CLOTH',0x93B384],['Bottoms_01_CLOTH',0x3E3E4A]]},
     dlg:null},
    {k:'davina', n:'Гаку', path:[[40,-36],[80,-36],[120,-36],[80,-35],[40,-35]], spd:1.1,
     v:{h:1.76, male:1, cap:0x30343A, tints:[['HAIR',HAIR_MOCHA],['Tops_01_CLOTH',0x44444C],['Bottoms_01_CLOTH',0x30374E],['Shoes_01_CLOTH',0x8E8E98]]},
     dlg:null},
    {k:'davina', n:'Нори', path:[[-120,-36.3],[-170,-36.3],[-140,-36],[-100,-36]], spd:0.9,
     v:{h:1.60, male:1, cap:0x3A4A3E, tints:[['HAIR',HAIR_RUST],['Tops_01_CLOTH',0x49694D],['Bottoms_01_CLOTH',0x4C4C54]]},
     dlg:null},
    {k:'davina', n:'Цуба', path:[[14.3,238],[14.3,218],[14.3,232],[14.3,225]], spd:0.85,
     v:{h:1.32, male:1, chibi:1.22, cap:0xC87A3A, tints:[['HAIR',HAIR_WALNUT],['Tops_01_CLOTH',0xC87A3A],['Bottoms_01_CLOTH',0x3A4160]]},
     dlg:null},
    {k:'davina', n:'Мио', path:[[-10,-162],[0,-166],[10,-162],[0,-156]], spd:1.0,
     v:{h:1.22, chibi:1.28, cap:0x9A8CC2, tints:[['HAIR',HAIR_CARAMEL],['Tops_01_CLOTH',0x9A8CC2],['Bottoms_01_CLOTH',0x5E4456],['EyeIris',0x7A4A8A]]},
     dlg:null},
  );
}

// ---------- диалог: клавиша E обрабатывается в updateDialog ----------

// ---------- v43 M1.15: ПРОЛОГ — «Лавка Маруямы», призрак, аркада, 35 искр ----------
// По сценарию: сочельник, лавка под арками Собу-виадука, аркада «Davina's
// Quest» (1988), призрак партнёра Маруямы — Свидетель. Механика: цепочка
// целей (метка-искра → разговор E → аркада E) + коллекция «Искры Рождества».
const SHOP_POS=[34,-181.2], CAB_POS=[34,-181.2], TREE_POS=[-38,-128], GHOST_POS=[32.6,-181.3];
G.quest={stage:0, sparks:0, sparksTotal:0, init:false};

function questToast(msg, ms){
  let t=document.getElementById('qtoast');
  if(!t){
    t=document.createElement('div'); t.id='qtoast';
    t.style.cssText='position:fixed;top:64px;left:50%;transform:translateX(-50%);background:rgba(18,12,20,0.85);color:#ffe9c4;font:700 15px/1.4 sans-serif;padding:10px 18px;border-radius:10px;border:1px solid rgba(255,214,150,0.35);z-index:31;opacity:0;transition:opacity .5s;pointer-events:none;text-align:center;max-width:82vw';
    document.body.appendChild(t);
  }
  t.textContent=msg; t.style.opacity=1;
  clearTimeout(t._h); t._h=setTimeout(()=>{ t.style.opacity=0; }, ms||4200);
}
function questHUD(){
  let q=document.getElementById('questhud');
  if(!q){
    q=document.createElement('div'); q.id='questhud';
    q.style.cssText='position:fixed;top:14px;right:14px;min-width:220px;max-width:300px;background:rgba(16,12,18,0.72);color:#f2e7d8;font:600 12.5px/1.5 sans-serif;padding:10px 12px;border-radius:10px;border:1px solid rgba(255,214,150,0.28);z-index:30;pointer-events:none';
    q.innerHTML='<div style="color:#ffd98f;font-weight:800;letter-spacing:.4px">СОЧЕЛЬНИК · ПРОЛОГ</div>'
      +'<div id="qobj" style="margin-top:4px"></div>'
      +'<div id="qspk" style="margin-top:5px;color:#cfe3ff"></div>';
    document.body.appendChild(q);
  }
  return q;
}
function setObj(txt){ const o=document.getElementById('qobj'); if(o) o.textContent=txt; }
function updSpk(){ const s=document.getElementById('qspk'); if(s) s.textContent='✦ Искры Рождества: '+G.quest.sparks+' / '+G.quest.sparksTotal; }

const SPARK_POS=[];
for(let i=0;i<8;i++) SPARK_POS.push([(i%2? 3.2:-3.2), -64-i*8]);            // от вокзальных улиц к площади
for(let i=0;i<12;i++){ const a=i/12*6.283; SPARK_POS.push([Math.sin(a)*28, -148+Math.cos(a)*15]); } // кольцо площади
for(let i=0;i<6;i++) SPARK_POS.push([-50+i*20, -192]);                      // вдоль виадука
SPARK_POS.push([-18,-118],[18,-118],[-30,-133],[30,-136],[-20,-141],[20,-152],[0,-162],[-30,-166],[30,-139]);
function makeSpark(x,z,gold,big){
  const m=new THREE.Mesh(new THREE.OctahedronGeometry(big?0.22:0.10),
    new THREE.MeshLambertMaterial({color:gold?0xffd98f:0xfff2cf, emissive:gold?0xa87c26:0x7a6c40}));
  m.position.set(x, 1.25, z);
  m.userData={phase:Math.random()*6.283, baseY:1.25};
  G.scene.add(m);
  return m;
}
function makeCabinet(){
  const grp=new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(0.62,1.55,0.68),
    new THREE.MeshLambertMaterial({color:0x2a2f3a}));
  body.position.y=0.775; body.castShadow=true; grp.add(body);
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(0.44,0.33),
    new THREE.MeshBasicMaterial({color:0x9fd8ff}));
  screen.position.set(0,1.12,0.35); grp.add(screen);
  const deck=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.1,0.3),
    new THREE.MeshLambertMaterial({color:0x3a4050}));
  deck.position.set(0,0.86,0.28); grp.add(deck);
  grp.position.set(CAB_POS[0],0,CAB_POS[1]);
  G.scene.add(grp);
  // тёплая лампа над лавкой (матовый точечный источник — маяк в темноте арок)
  const lamp=new THREE.PointLight(0xffd9a0, 0.95, 16, 1.6);
  lamp.position.set(CAB_POS[0], 3.3, CAB_POS[1]);
  G.scene.add(lamp);
  const bulb=new THREE.Mesh(new THREE.SphereGeometry(0.09,10,8),
    new THREE.MeshBasicMaterial({color:0xffe4b0}));
  bulb.position.copy(lamp.position); G.scene.add(bulb);
  const wire=new THREE.Mesh(new THREE.CylinderGeometry(0.008,0.008,1.1,4),
    new THREE.MeshLambertMaterial({color:0x222222}));
  wire.position.set(CAB_POS[0], 3.85, CAB_POS[1]); G.scene.add(wire);
  // вывеска лавки
  const cv=document.createElement('canvas'); cv.width=512; cv.height=96;
  const g=cv.getContext('2d');
  g.fillStyle='#1c1410'; g.fillRect(0,0,512,96);
  g.strokeStyle='#caa96a'; g.lineWidth=6; g.strokeRect(6,6,500,84);
  g.fillStyle='#ffd98f'; g.font='700 40px serif'; g.textAlign='center';
  g.fillText('МАРУЯМА и КУРОГАНЭ',256,60);
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(3.4,0.64),
    new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cv)}));
  sign.position.set(SHOP_POS[0],3.4,SHOP_POS[1]-0.55);
  G.scene.add(sign);
}
function spawnGhost(){
  const v={h:1.70, cap:null, tints:[['HAIR',0x9fb4cc],['Tops_01_CLOTH',0x4a5a78],
    ['Bottoms_01_CLOTH',0x3a4258],['Shoes_01_CLOTH',0x6a7a94]]};
  const w=makePerson('davina','Призрак Маруямы', [[GHOST_POS[0],GHOST_POS[1]]], 0.001, [
    'Давина… вишь меня? Рада слышать твой голос. Я — Маруяма. Лавка моя — «Маруяма и Куроганэ», вот она, под арками.',
    'Я при жизни загадал в сочельник одно: чтобы ретро-аркада дожила до своего игрока. Игра заждалась, дорогое.',
    'В углу — «Davina\'s Quest», 1988 год. Ни одна душа в неё не сыграла. Экран зажигается без розетки — значит, ждёт.',
    'Снег идёт — значит, я рядом. Сыграй и загадай своё. Город подождёт — он умеет ждать.'
  ], v);
  w.obj.traverse(o=>{ if(o.material){ const ms=Array.isArray(o.material)?o.material:[o.material];
    ms.forEach(m=>{ m.transparent=true; m.opacity=0.55; }); } });
  G.quest.ghost=w;
}
G.questOnTalk=(who)=>{
  if(!who) return;
  if(G.quest.stage===1 && who.name==='Призрак Маруямы'){
    G.quest.stage=2;
    setObj('Сыграйте на «Davina\'s Quest» (1988) — E у экрана аркады');
    questToast('Призрак улыбнулся и растаял в снегу…');
    if(G.quest.ghost){ G.quest.ghost.obj.visible=false; }
  } else if(G.quest.stage===2 && who.isCab){
    G.quest.stage=3;
    questToast('ПРОЛОГ ЗАВЕРШЁН · «Песнь первая» ждёт своей ночи', 6500);
    setObj('Побудьте на площади у главной ёлки — продолжение следует');
    G.marker.position.set(TREE_POS[0],2.4,TREE_POS[1]+0.4);
  }
};
function updateQuest(){
  if(!G.quest.init) return;
  const t=performance.now()/1000;
  const pz=G.player.pos;
  for(const s of G.sparks){
    if(!s.visible) continue;
    s.position.y=s.userData.baseY+Math.sin(t*2+s.userData.phase)*0.07;
    s.rotation.y+=0.02;
    const dx=s.position.x-pz.x, dz=s.position.z-pz.z;
    if(dx*dx+dz*dz<1.35*1.35){
      s.visible=false; G.quest.sparks++; updSpk();
      questToast(G.quest.sparks===G.quest.sparksTotal
        ? 'Все 35 искр Рождества собраны!'
        : '✦ Искра Рождества '+G.quest.sparks+'/'+G.quest.sparksTotal, 1700);
    }
  }
  if(G.marker.visible){
    G.marker.position.y=G.marker.userData.baseY+Math.sin(t*1.6)*0.15;
    G.marker.rotation.y+=0.02;
  }
  const q=G.quest;
  if(q.stage===0){
    const dx=SHOP_POS[0]-pz.x, dz=SHOP_POS[1]-pz.z;
    setObj('Найдите лавку «Маруяма и Куроганэ» у стены станции, север площади — '+Math.round(Math.hypot(dx,dz))+' м');
    if(dx*dx+dz*dz<36){
      q.stage=1;
      spawnGhost();
      questToast('Снег закружился сильнее… у аркады кто-то стоит', 5000);
      setObj('Поговорите с призраком у аркады (E)');
    }
  }
}
function initQuest(){
  G.sparks=G.sparks||[];
  questHUD();
  makeCabinet();
  for(const [x,z] of SPARK_POS) G.sparks.push(makeSpark(x,z,false));
  G.quest.sparksTotal=G.sparks.length;
  G.marker=makeSpark(SHOP_POS[0],SHOP_POS[1]+1,true,true);
  TALKERS.push({obj:{position:new THREE.Vector3(CAB_POS[0],0.9,CAB_POS[1])},
    name:'«Davina\'s Quest» (1988)', isCab:true, dialog:[
    'Экран загорается без розетки. 8 бит, 3 жизни, один светящийся меч.',
    'НАЖМИТЕ СТАРТ. Давина кладёт ладонь на тёплый джойстик — и лавка на миг полна звёзд.',
    'HIGH SCORE: MARUYAMA — 198 812. «С новым годом, players. Игра дождалась своего человека».'
  ]});
  updSpk(); setObj('Ищите лавку под арками…');
  G.quest.init=true;
}

// ---------- BOOT ----------
(function boot(){
  initRenderer();
  initSky();
  initLights();
  initTerrain();
  initRoad();
  initTrees();
  initSnow();
  initPlayer();
  buildCity();
  initQuest();
  loadPersonas(()=>{
    // люди добавляются после загрузки моделей
    peopleSpecs.forEach(s=>makePerson(s.k,s.n,s.path,s.spd,s.dlg,s.v));
  });
  animate();
  window.CITY_STATS=G.stats;
})();
