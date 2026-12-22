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
    G.trainX=state.x;   // v48: позиция состава для звукового слоя (DQ_SFX)
  }});
}

// ---------- станция Акихабара (ниже виадука: палуба видна над ней) ----------
// v50: в восточном крыле станции — ПРОЛЁТ-ЛАВКА («Маруяма и Куроганэ» в
// здании станции, как реальные магазинчики на первом этаже): фасад остаётся
// одной плоскостью z=-182, вывеска 'AKIHABARA STATION' не перекрывается,
// отдельных коробок перед станцией больше нет.
const STATION_BAY_X0=29.3, STATION_BAY_X1=38.7, STATION_BAY_TOP=4.2;
function makeStation(cx, z){
  const grp=new THREE.Group();
  const W=120, D=14, H=9.5;
  const fx=facadeTexture('#8a7263',3,77);
  const tex=fx.map, glow=fx.glow;
  const facMat=(w)=>{                       // тайлинг фасада по ширине части
    const t=tex.clone(), g=glow.clone();
    t.wrapS=THREE.RepeatWrapping; t.repeat.set(Math.max(1,Math.round(w/15)),1);
    g.wrapS=THREE.RepeatWrapping; g.repeat.copy(t.repeat);
    return new THREE.MeshLambertMaterial({map:t, emissive:0xffd9a5,
      emissiveMap:g, emissiveIntensity:0.8});
  };
  // корпус из трёх объёмов: западное крыло, восточное крыло, простенок над пролётом
  const parts=[
    [cx-W/2,            cx+STATION_BAY_X0, 0,              H],  // запад (вывески, вход)
    [cx+STATION_BAY_X1, cx+W/2,            0,              H],  // восток
    [cx+STATION_BAY_X0, cx+STATION_BAY_X1, STATION_BAY_TOP, H],  // над лавкой
  ];
  for(const [x0,x1,y0,y1] of parts){
    const w=x1-x0, hh=y1-y0;
    const m=new THREE.Mesh(new THREE.BoxGeometry(w,hh,D), facMat(w));
    m.position.set((x0+x1)/2, y0+hh/2, 0);
    m.castShadow=true; m.receiveShadow=true;
    grp.add(m);
    const cap=new THREE.Mesh(new THREE.BoxGeometry(w+0.4,0.18,D+0.4),
      new THREE.MeshLambertMaterial({color:0xe9eef2}));
    cap.position.set((x0+x1)/2, H+0.28, 0); cap.receiveShadow=true;
    grp.add(cap);
  }
  addBoard(grp, -30, 7.4, D/2+0.25, 0, '秋葉原駅', '#1f3a5c', '#ffffff', 30);
  addBoard(grp,  18, 7.4, D/2+0.25, 0, 'AKIHABARA STATION', '#1f3a5c', '#ffffff', 34);
  // вход: тёмный стеклянный портал
  const gate=new THREE.Mesh(new THREE.BoxGeometry(12,4.6,1.2), M.glass);
  gate.position.set(0,2.3,D/2+0.4);
  grp.add(gate);
  const gateFrame=new THREE.Mesh(new THREE.BoxGeometry(13,0.5,1.4), M.dark);
  gateFrame.position.set(0,4.8,D/2+0.4);
  grp.add(gateFrame);
  // тёмные устои пролёта между внешними стенами и стенами комнаты
  const pierW=new THREE.Mesh(new THREE.BoxGeometry(0.4,STATION_BAY_TOP,D), M.dark);
  pierW.position.set(cx+STATION_BAY_X0+0.2, STATION_BAY_TOP/2, 0); grp.add(pierW);
  const pierE=pierW.clone(); pierE.position.x=cx+STATION_BAY_X1-0.2; grp.add(pierE);
  grp.position.set(cx,0,z);
  G.scene.add(grp);
  addCollider(cx-W/2, z-D/2, cx+STATION_BAY_X0, z+D/2, H);
  addCollider(cx+STATION_BAY_X1, z-D/2, cx+W/2, z+D/2, H);
  // тыл пролёта за комнатой (комната занимает z-1.4..z+D/2 — стены даст makeShop)
  addCollider(cx+STATION_BAY_X0, z-D/2, cx+STATION_BAY_X1, z-1.4, H);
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
            moving:false, hover:(v&&v.hover)?1:0,
            // v48: зеваки — у витрины разворачиваются к «lookAt» и стоят дольше
            lookAt:(v&&v.lookAt)?v.lookAt.slice(0):null,
            pauseMin:(v&&v.pause)?v.pause[0]:0.6, pauseMax:(v&&v.pause)?v.pause[1]:2.4 };
  w.update=(dt)=>{
    w.t+=dt;
    const target=w.path[w.idx];
    const dx=target[0]-w.obj.position.x, dz=target[1]-w.obj.position.z;
    const d=Math.hypot(dx,dz);
    w.moving=false;
    if(w.wait>0){ w.wait-=dt;
      if(w.lookAt){
        const ty=Math.atan2(w.lookAt[0]-w.obj.position.x, w.lookAt[1]-w.obj.position.z);
        let dy=ty-w.obj.rotation.y; dy=Math.atan2(Math.sin(dy),Math.cos(dy));
        w.obj.rotation.y+=dy*Math.min(1,dt*3);
      }
    }
    else if(d<0.35){ w.idx=(w.idx+1)%w.path.length;
      w.wait=w.pauseMin+Math.random()*(w.pauseMax-w.pauseMin); }
    else {
      const step=Math.min(d, w.speed*dt);
      w.obj.position.x+=dx/d*step;
      w.obj.position.z+=dz/d*step;
      w.obj.rotation.y=Math.atan2(dx,dz);
      w.moving=true;
    }
    // v44: призрак не стоит на земле — плывёт (лёгкий боб по синусу)
    w.obj.position.y = w.hover ? (0.045+Math.sin(w.t*0.9)*0.028) : 0;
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

  // --- скамейки; v49: статичные машины убраны — весь транспорт ездит (makeTraffic) ---
  bench(-16.4,-124,Math.PI/2); bench(16.4,-124,-Math.PI/2); bench(-16.4,20,Math.PI/2); bench(16.4,150,-Math.PI/2);

  // --- рождественский декор (сочельник) ---
  buildChristmas();
  // --- модельные деревья (Quaternius): асинхронно, подставятся после декода ---
  loadModelTrees();

  // --- люди: маршруты по тротуарам и площади (модели подставятся после загрузки) ---
  // v44 «атака клонов — 2»: у каждого своё ТЕЛО (скин-тон, шея, таз, ширина
  // головы), своя ПРИЧЁСКА (ярусы прядей + собранные: хвост/пучок/два хвоста),
  // своё ЛИЦО (брови/глаза/губы) и СИЛУЭТ (платье вместо худи, шарф, борода,
  // очки, наушники, трость). Розовый — ТОЛЬКО у самой Давины.
  const HAIR_BROWN=0xB98E5F, HAIR_DARK=0x5A5464, HAIR_BLOND=0xE0D29C,
        HAIR_SILVER=0xB9BCC2, HAIR_RUST=0x99552E, HAIR_COAL=0x1D1D22,
        HAIR_MOCHA=0x4A3426, HAIR_WALNUT=0x7A5230, HAIR_CARAMEL=0x9C6A3E,
        HAIR_INK=0x26262E, HAIR_SAPPHIRE=0x2E3140, HAIR_AUBURN=0x6A3E42;
  peopleSpecs.push(
    {k:'npc_mina', n:'Мина',  path:[[14.3,-130],[14.3,-65.5],[14.3,-36.5],[14.3,-100]], spd:1.0,
     v:{h:1.66, sh:0.004, cap:0x8A3A2E, scarf:0xC98080,
        tints:[['HAIR',0x8A5A2E],['Onepiece',0x1F2A44],['Bottoms_01_CLOTH',0x6A6E7C],
               ['EyeIris',0x6A4A2A],['SKIN',0xD8B79E],['FaceMouth',0xB45A5A]]},
     dlg:'Добрый вечер! Идите на север — там лавка «Маруяма и Куроганэ» под стеной станции: приставки, картриджи, диски. Дверь светится.'},
    {k:'npc_saori', n:'Юки', path:[[-14.3,-136],[-14.3,-118],[-10,-122],[-14.3,-130]], spd:0.8,
     v:{h:1.55, sh:-0.003, cap:null, dress:1, style:'long', hs:{t1:1.04,t2:1.08,t3:1.32},
        muffs:0xE8E0EE, scarf:0x6FAE94,
        tints:[['HAIR',HAIR_SAPPHIRE],['Onepiece',0xAEC2F0],['Bottoms_01_CLOTH',0x6A78A0],
               ['Shoes_01_CLOTH',0x241A12],['EyeIris',0x3A5A8A],['SKIN',0xE8D2C2],['FaceMouth',0xC26A6A]]},
     dlg:'Радио Кайкан — десять этажей аниме, фигурок и ретро-игр. Но лавка Маруямы старше их всех: там ещё продают картриджи россыпью.'},
    {k:'npc_tatsumi', n:'Кайто', path:[[-14.3,-65],[-14.3,-37.5],[-60,-37.5],[-120,-37.5],[-60,-37],[-14.3,-37]], spd:1.2,
     v:{h:1.74, male:1, cap:null, style:'buzz', hs:{t1:0.72,t2:0.72,t3:0.62}, hsBackOff:1,
        glasses:true, noStrings:1, neckW:1.15, hipsW:0.97, headW:1.05,
        tints:[['HAIR',HAIR_COAL],['Tops_01_CLOTH',0x1F2A44],['Bottoms_01_CLOTH',0x262A30],['Shoes_01_CLOTH',0xC8B494]]},
     dlg:'Виадук Собу-линии стоит тут с довоенных лет. Электрический город вырос из лавок под его арками — Маруяма был из первых.'},
    {k:'npc_jun', n:'Дзюн', path:[[14.3,30],[14.3,90],[14.3,150],[14.3,110],[14.3,60]], spd:1.05,
     v:{h:1.63, sh:0.005, cap:0x3A5A6E,
        tints:[['HAIR',HAIR_BROWN],['Tops_01_CLOTH',0xD8CCB6],['Bottoms_01_CLOTH',0x2E333A],
               ['Shoes_01_CLOTH',0x2E2A28],['EyeIris',0x4A6A3A],['SKIN',0xDCAE96],['FaceMouth',0xB85A5A]]},
     dlg:'На юг — переулки с автоматами и старые лавки компонентов. А за городом холмы и дорога на юго-запад.'},
    {k:'npc_gaku', n:'Рё', path:[[0,-146],[10,-146],[10,-124],[0,-124],[-10,-140]], spd:0.9,
     v:{h:1.68, male:1, old:-0.12, cap:null, style:'buzz', hs:{t1:0.7,t2:0.68,t3:0.58}, hsBackOff:1,
        beard:0xD9D4C8, glasses:0x50483E, noStrings:1, neckW:1.1,
        tints:[['HAIR',HAIR_SILVER],['FaceBrow',0xC2C2C6],['Tops_01_CLOTH',0x5A4632],['Bottoms_01_CLOTH',0x2E333A],['SKIN',0xC9B6AB]]},
     dlg:'Смотри — главная ёлка у станции. Говорят, в полночь с неё падает первый настоящий снег. Маруяма с напарником её сами наряжали, в 88-м.'},
    {k:'npc_tatsumi', n:'Сора', path:[[-40,-36],[-80,-36],[-120,-36],[-80,-35],[-40,-35]], spd:1.0,
     v:{h:1.69, male:1, cap:0x2E2A26, style:'short', hs:{t3:0.8}, hsBackOff:1, beard:0x3A3630,
        noStrings:1, neckW:1.14,
        tints:[['HAIR',HAIR_DARK],['Tops_01_CLOTH',0xC8B494],['Bottoms_01_CLOTH',0x2E333A],['SKIN',0xD8A98C]]},
     dlg:'Ясукуни-дори — широкая поперечная. Слева офисы, справа живые кварталы.'},
    {k:'npc_saori', n:'Хана', path:[[14.3,185],[14.3,238],[14.3,195],[14.3,155]], spd:0.95,
     v:{h:1.58, sh:-0.004, cap:null, dress:1, style:'twin', muffs:0xEFD8D0,
        tints:[['HAIR',HAIR_BLOND],['Onepiece',0xE8A090],['Bottoms_01_CLOTH',0x7684AC],
               ['Shoes_01_CLOTH',0x3A3238],['EyeIris',0x8A3A3A],['SKIN',0xEAD6C6],['FaceMouth',0xC25A6A]]},
     dlg:null},
    {k:'npc_saori', n:'Ая', path:[[-14.3,90],[-14.3,140],[-14.3,100],[-14.3,60]], spd:1.0,
     v:{h:1.56, sh:0.003, cap:0x5E3A4A, style:'ponytail',
        tints:[['HAIR',HAIR_INK],['Tops_01_CLOTH',0xC8B494],['Bottoms_01_CLOTH',0x3E3E4A],['SKIN',0xE2C0A8]]},
     dlg:null},
    {k:'npc_gaku', n:'Гаку', path:[[40,-36],[80,-36],[120,-36],[80,-35],[40,-35]], spd:1.1,
     v:{h:1.76, male:1, cap:null, sh:0.006, style:'buzz', hs:{t1:0.68,t2:0.7,t3:0.6}, hsBackOff:1,
        beard:0x2E2A28, glasses:true, noStrings:1, neckW:1.18, hipsW:1.0,
        tints:[['HAIR',HAIR_MOCHA],['Tops_01_CLOTH',0x5A4632],['Bottoms_01_CLOTH',0x1F2A44],['Shoes_01_CLOTH',0x8E8E98],['SKIN',0xC9A182]]},
     dlg:null},
    {k:'npc_gaku', n:'Нори', path:[[-120,-36.3],[-170,-36.3],[-140,-36],[-100,-36]], spd:0.9,
     v:{h:1.60, male:1, cap:0x3A4A3E, style:'short', hs:{t3:0.82}, hsBackOff:1, noStrings:1,
        tints:[['HAIR',HAIR_RUST],['Tops_01_CLOTH',0x2E333A],['Bottoms_01_CLOTH',0x262A30]]},
     dlg:null},
    {k:'npc_tsuba', n:'Цуба', path:[[14.3,238],[14.3,218],[14.3,232],[14.3,225]], spd:0.85,
     v:{h:1.32, cap:null, scarf:0xD8A24A,
        tints:[['HAIR',HAIR_WALNUT],['Tops_01_CLOTH',0xC8B494],['Bottoms_01_CLOTH',0x1F2A44],
               ['SKIN',0xE4C4AA]]},
     dlg:null},
    {k:'npc_mio', n:'Мио', path:[[-10,-162],[0,-166],[10,-162],[0,-156]], spd:1.0,
     v:{h:1.22, cap:null, muffs:0xE8D8EE, style:'twin',
        tints:[['HAIR',HAIR_CARAMEL],['Onepiece',0x6B2230],['Bottoms_01_CLOTH',0x5E4456],
               ['EyeIris',0x7A4A8A],['SKIN',0xEAD2C2]]},
     dlg:null},
    // клерк лавки Маруямы: стоит за прилавком, живая (хозяин — призрак).
    // v46: своя фабричная модель (блузка+юбка+гольфы, хвост) — не клон Давины
    {k:'npc_tomo', n:'Томо', path:[[SHOP_CLERK_POS[0],SHOP_CLERK_POS[1]]], spd:0.001,
     v:{h:1.62, sh:-0.002, cap:null,
        tints:[['HAIR',HAIR_AUBURN],['Tops_01_CLOTH',0xC8B494],['Bottoms_01_CLOTH',0x6B2230],
               ['Shoes_01_CLOTH',0x3A3238],['EyeIris',0x8A5A3A],['SKIN',0xDCAE96],['FaceMouth',0xC26A6A]]},
     dlg:['Добрый вечер! Лавка «Маруяма и Куроганэ»: приставки, картриджи, диски — всё как при хозяине. Полки трогать можно, смотреть — нужно.',
          'Телеящик в углу подключён к Famicom ещё с прошлого века. Хозяин играл в сочельник каждый год — теперь экран живёт сам по себе.',
          'А аркада у стены — «Davina\'s Quest», единственный экземпляр. Хозяин говорил: однажды в сочельник придёт игрок. Вы, случайно, не…?']},
    {k:'npc_kenji', n:'Кэнджи', path:[[14.3,60],[14.3,110],[14.3,150],[14.3,90]], spd:0.95,
     v:{h:1.76, male:1, cap:null, style:'short', hs:{t1:0.7,t2:0.7,t3:0.6}, hsBackOff:1,
        noStrings:1, neckW:1.1, hipsW:1.0, headW:1.0,
        tints:[['HAIR',0x2E2620],['Tops_01_CLOTH',0x2E333A],['Bottoms_01_CLOTH',0x1F2A44],
               ['Shoes_01_CLOTH',0x241A12]]},
     dlg:['Зимой у виадука продувает всё. Длинное пальто и графитовый цвет — единственное, что спасает.',
          'Лавка Маруямы ещё держится. Старик говорил: пока играет музыка в аркаде, улица жива.']},
    {k:'npc_rei', n:'Рэй', path:[[-14.3,60],[-14.3,110],[-14.3,150],[-14.3,90]], spd:0.9,
     v:{h:1.64, cap:null, style:'long', hs:{t1:0.8,t2:0.8,t3:0.7},
        noStrings:1, neckW:1.0, hipsW:1.02, headW:1.0,
        tints:[['HAIR',0x1A1A20],['Tops_01_CLOTH',0x1F2A44],['Bottoms_01_CLOTH',0x2E333A],
               ['Shoes_01_CLOTH',0x241A12]]},
     dlg:['Синие вывески отражаются в лужах даже зимой. Я прихожу сюда смотреть на этот свет.',
          'Говорят, в сочельник аркада включает игру сама. Проверить не удалось — охрана гоняет.']},
    {k:'npc_daichi', n:'Дайти', path:[[40,-36],[80,-36],[120,-36],[80,-35],[40,-35]], spd:1.05,
     v:{h:1.72, male:1, cap:null, style:'buzz', hs:{t1:0.72,t2:0.72,t3:0.62}, hsBackOff:1,
        noStrings:1, neckW:1.12, hipsW:0.98, headW:1.02,
        tints:[['HAIR',0x3E2E22],['Tops_01_CLOTH',0x6B2230],['Bottoms_01_CLOTH',0x262A30],
               ['Shoes_01_CLOTH',0xC8B494]]},
     dlg:['Бордовая куртка — как у отца в девяностых. Он говорил, Акихабара тогда гудела иначе.',
          "Если найдёшь аркаду с «Davina's Quest» — сыграй за меня. Мне до закрытия ещё дежурить."]},

  );
}

// ---------- диалог: клавиша E обрабатывается в updateDialog ----------

// ---------- v43 M1.15: ПРОЛОГ — «Лавка Маруямы», призрак, аркада, искры ----------
// По сценарию: сочельник, лавка под стеной станции, аркада «Davina's Quest»
// (1988), призрак партнёра Маруямы — Свидетель. Механика: цепочка целей
// (метка-искра → разговор E → аркада E) + коллекция «Искры Рождества».
// v44: лавка — НАСТОЯЩЕЕ ПОМЕЩЕНИЕ: стены/дверь, внутри полки с
// приставками, картриджами и дисками, CRT-телевизор с запущенной игрой,
// прилавок с клерком. Призрак и аркада — ВНУТРИ лавки.
// v50: комната ВСТРОЕНА в пролёт восточного крыла станции (фасад z=-182
// общий со станцией), выше и шире — камере в помещении есть где жить:
// 8.6 × 8.4 м, высота 4.2.
const SHOP_X0=29.7, SHOP_X1=38.3, SHOP_ZB=-190.4, SHOP_ZF=-182.0, SHOP_H=4.2;
const SHOP_DOOR_X0=33.2, SHOP_DOOR_X1=34.8;
const SHOP_POS=[34,-186.2], SHOP_DOOR=[34,-182.0], TREE_POS=[-38,-128];
const GHOST_POS=[33.3,-186.7], CAB_POS=[30.95,-188.55], SHOP_CLERK_POS=[36.3,-185.95];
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
SPARK_POS[18]=[-16,-140.5];  // v49: точка кольца (i=10) в западном корпусе → на площадь
// v49: линия «вдоль виадука» (z=-192) целиком попадала ВНУТРЬ здания станции
// и была недоступна — поднята на южную кромку площади (z=-176, в границах плиты)
for(let i=0;i<6;i++) SPARK_POS.push([-40+i*16, -176]);
// v49: западная дуга кольца и угол у вокзала — в корпусах зданий; сдвинуты
// на свободную мощёную часть площади (колонка x -14..-16 свободна)
SPARK_POS.push([-6,-118],[18,-118],[-14,-129],[30,-136],[-14,-141],[20,-152],[0,-162],[-30,-166],[30,-139]);
SPARK_POS.push([31.4,-177.5],[36.5,-178.9],[35.8,-178.7]);                  // v44: три искры ВНУТРИ лавки
function makeSpark(x,z,gold,big){
  const m=new THREE.Mesh(new THREE.OctahedronGeometry(big?0.22:0.10),
    new THREE.MeshLambertMaterial({color:gold?0xffd98f:0xfff2cf, emissive:gold?0xa87c26:0x7a6c40}));
  m.position.set(x, 1.25, z);
  m.userData={phase:Math.random()*6.283, baseY:1.25};
  G.scene.add(m);
  return m;
}

// ---------- v44: интерьер лавки — общий инвентарь ----------
const CART_COLS=[0xB8352F,0x2F55B8,0xD8B23A,0x3E8E4A,0xE8E2D4,0x6A3E8E,0x2E8E8E,0xB86A2F];
function shopWoodTex(dark){
  const c=document.createElement('canvas'); c.width=128; c.height=128;
  const g=c.getContext('2d');
  g.fillStyle=dark?'#4a3a2c':'#6a5240'; g.fillRect(0,0,128,128);
  for(let i=0;i<8;i++){
    g.fillStyle=(i%2)?(dark?'#423427':'#5e4a39'):(dark?'#523f30':'#72593f');
    g.fillRect(0,i*16,128,16);
    g.strokeStyle='rgba(30,22,16,0.5)'; g.strokeRect(-1,i*16,130,16);
    for(let k=0;k<3;k++){ const x=(Math.random()*128)|0;
      g.fillStyle='rgba(30,22,16,0.25)'; g.fillRect(x,i*16+3,2,10); }
  }
  const t=new THREE.CanvasTexture(c); t.encoding=THREE.sRGBEncoding; return t;
}
// стеллаж: стойки + полки (ys — высоты досок) + задник; rotY: π/2 — вдоль Z
function shelfUnit(cx,cz,ry,len,ys,depth){
  const grp=new THREE.Group();
  const wood=new THREE.MeshLambertMaterial({map:shopWoodTex(true)});
  const top=ys[ys.length-1]+0.35;
  for(const sx of [-len/2,len/2]){
    const u=new THREE.Mesh(new THREE.BoxGeometry(0.07,top,depth), wood);
    u.position.set(sx,top/2,0); u.castShadow=u.receiveShadow=true; grp.add(u);
  }
  for(const y of ys){
    const b=new THREE.Mesh(new THREE.BoxGeometry(len,0.045,depth), wood);
    b.position.set(0,y,0); b.castShadow=b.receiveShadow=true; grp.add(b);
  }
  const back=new THREE.Mesh(new THREE.BoxGeometry(len,top,0.03), wood);
  back.position.set(0,top/2,-depth/2+0.015); back.receiveShadow=true; grp.add(back);
  grp.position.set(cx,0,cz); grp.rotation.y=ry||0;
  G.scene.add(grp);
  return grp;
}
function localPos(grp,x,y,z){ // точка на полке стеллажа (локаль -> мир, ry=0 или π/2)
  const v=new THREE.Vector3(x,y,z); if(grp.rotation.y) v.applyAxisAngle(new THREE.Vector3(0,1,0),grp.rotation.y);
  v.add(grp.position); return v;
}
// ряд картриджей (стоя, как книги)
function cartRow(x,y,z,ry,n,step){
  const grp=new THREE.Group();
  for(let i=0;i<n;i++){
    const m=new THREE.Mesh(new THREE.BoxGeometry(0.072,0.105,0.017),
      new THREE.MeshLambertMaterial({color:CART_COLS[(i*7+3)%CART_COLS.length]}));
    m.position.set((i-(n-1)/2)*step,0.053,0); m.castShadow=true; grp.add(m);
  }
  grp.position.set(x,y,z); grp.rotation.y=ry||0; G.scene.add(grp);
}
// ряд дисков в джевел-боксах (цветная плёнка-вкладыш)
function discRow(x,y,z,ry,n,step){
  const grp=new THREE.Group();
  for(let i=0;i<n;i++){
    const col=CART_COLS[(i*5+2)%CART_COLS.length];
    const box=new THREE.Mesh(new THREE.BoxGeometry(0.011,0.125,0.126),
      new THREE.MeshLambertMaterial({color:0x20242c}));
    box.position.set(0,0.063,(i-(n-1)/2)*step); grp.add(box);
    const ins=new THREE.Mesh(new THREE.BoxGeometry(0.013,0.10,0.115),
      new THREE.MeshLambertMaterial({color:col}));
    ins.position.copy(box.position); grp.add(ins);
  }
  grp.position.set(x,y,z); grp.rotation.y=ry||0; G.scene.add(grp);
}
// ряд коробок с играми (стоят, разноцветные корешки)
function gameBoxRow(x,y,z,ry,n,step){
  const grp=new THREE.Group();
  for(let i=0;i<n;i++){
    const col=CART_COLS[(i*3+1)%CART_COLS.length];
    const b=new THREE.Mesh(new THREE.BoxGeometry(0.20,0.26,0.045),
      new THREE.MeshLambertMaterial({color:0x3a3440}));
    b.position.set((i-(n-1)/2)*step,0.13,0); b.castShadow=true; grp.add(b);
    const spine=new THREE.Mesh(new THREE.BoxGeometry(0.16,0.22,0.049),
      new THREE.MeshLambertMaterial({color:col}));
    spine.position.copy(b.position); grp.add(spine);
  }
  grp.position.set(x,y,z); grp.rotation.y=ry||0; G.scene.add(grp);
}
// приставка в коробке на полке (Famicom/SFC/MD/PCE — цвет корпуса+крышка)
function consoleBox(x,y,z,ry,col,lid){
  const grp=new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(0.34,0.26,0.24),
    new THREE.MeshLambertMaterial({color:col}));
  body.position.y=0.13; body.castShadow=true; grp.add(body);
  const stripe=new THREE.Mesh(new THREE.BoxGeometry(0.345,0.07,0.245),
    new THREE.MeshLambertMaterial({color:lid}));
  stripe.position.y=0.21; grp.add(stripe);
  grp.position.set(x,y,z); grp.rotation.y=ry||0; G.scene.add(grp);
}
// плакат на стену (пиксель-арт на канвасе)
function shopPoster(w,h,draw){
  const cv=document.createElement('canvas'); cv.width=128; cv.height=160;
  draw(cv.getContext('2d'));
  const t=new THREE.CanvasTexture(cv); t.magFilter=THREE.NearestFilter;
  return new THREE.Mesh(new THREE.PlaneGeometry(w,h), new THREE.MeshBasicMaterial({map:t}));
}
// v50.1: ЖИВОЙ ЭКРАН «Davina Quest» — общий генератор анимации (звёзды,
// платформы, прыгающий герой, враг, счёт). Используется и CRT-телевизором,
// и аркадным автоматом: у автомата экран больше не пустой.
function makeGameScreenTex(){
  const cv=document.createElement('canvas'); cv.width=128; cv.height=96;
  const g2=cv.getContext('2d');
  const tex=new THREE.CanvasTexture(cv); tex.magFilter=THREE.NearestFilter;
  const stars=[]; for(let i=0;i<26;i++) stars.push([Math.random()*128,Math.random()*58,Math.random()*1.5+0.5]);
  const grounds=[]; for(let i=0;i<20;i++) grounds.push(Math.random()<0.15?2:(Math.random()<0.5?1:0));
  let acc=0, t=0;
  G.movers.push({update(dt){
    acc+=dt; t+=dt;
    if(acc<0.12) return; acc=0;
    g2.fillStyle='#0b0e1c'; g2.fillRect(0,0,128,96);
    for(const s of stars){ s[0]-=s[2]; if(s[0]<0){s[0]=128; s[1]=Math.random()*58;}
      g2.fillStyle='#cfd8ff'; g2.fillRect(s[0]|0,s[1]|0,2,2); }
    const off=(t*26)|0;
    for(let i=0;i<16;i++){
      const gt=grounds[(i+off)%20];
      g2.fillStyle=gt===2?'#0b0e1c':(gt===1?'#3f8f3f':'#7a4e2a');
      g2.fillRect(i*8,72,8,8);
      if(gt!==2){ g2.fillStyle='#241a10'; g2.fillRect(i*8,80,8,16); }
    }
    const ph=(t%1.5)/1.5, jy=ph<0.5? Math.sin(ph*2*Math.PI)*14 : 0;
    g2.fillStyle='#241a10'; g2.fillRect(24,(72-jy)|0,8,8);
    g2.fillStyle='#ffd479'; g2.fillRect(24,(64-jy)|0,8,8);
    g2.fillStyle='#e85a8a'; g2.fillRect(24,(64-jy)|0,8,3);
    const ex=128-((t*30)%150);
    g2.fillStyle='#b85446'; g2.fillRect(ex|0,64,7,7);
    g2.fillStyle='#e8ecf2'; g2.font='8px monospace';
    g2.fillText('SCORE',4,10); g2.fillText('198812',4,20);
    g2.fillText('DAVINA QUEST',60,10);
    tex.needsUpdate=true;
  }});
  return tex;
}
// CRT-телевизор в углу: тумба, корпус, экран с ИДУЩЕЙ игрой (CanvasTexture,
// redraw каждые ~0.12 c), антенна, Famicom на нижней полке, пады, провода
function makeCRT(x,z,ry){
  const grp=new THREE.Group();
  const woodD=new THREE.MeshLambertMaterial({map:shopWoodTex(true)});
  const stand=new THREE.Mesh(new THREE.BoxGeometry(0.95,0.55,0.62), woodD);
  stand.position.y=0.275; stand.castShadow=stand.receiveShadow=true; grp.add(stand);
  const body=new THREE.Mesh(new THREE.BoxGeometry(0.58,0.46,0.5),
    new THREE.MeshLambertMaterial({color:0x35322e}));
  body.position.y=0.78; body.castShadow=true; grp.add(body);
  const tex=makeGameScreenTex();
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(0.43,0.32),
    new THREE.MeshBasicMaterial({map:tex}));
  screen.position.set(-0.05,0.80,0.253); grp.add(screen);
  for(let i=0;i<2;i++){
    const kn=new THREE.Mesh(new THREE.CylinderGeometry(0.02,0.02,0.015,8),
      new THREE.MeshLambertMaterial({color:0x181614}));
    kn.rotation.x=Math.PI/2; kn.position.set(0.20,0.84-i*0.1,0.253); grp.add(kn);
  }
  for(const a of [-0.45,0.3]){
    const ant=new THREE.Mesh(new THREE.CylinderGeometry(0.006,0.006,0.42,6),
      new THREE.MeshLambertMaterial({color:0x8a8a8a}));
    ant.position.set(0.02+a*0.15,1.12,0); ant.rotation.z=a; grp.add(ant);
  }
  const fc=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.07,0.22),
    new THREE.MeshLambertMaterial({color:0xE8E2D4}));
  fc.position.set(0,0.10,0.06); grp.add(fc);
  const fcl=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.05,0.22),
    new THREE.MeshLambertMaterial({color:0x8E2F2F}));
  fcl.position.set(0,0.16,0.06); grp.add(fcl);
  for(const sx of [-0.36,0.36]){
    const pad=new THREE.Mesh(new THREE.BoxGeometry(0.09,0.025,0.06),
      new THREE.MeshLambertMaterial({color:0x8E2F2F}));
    pad.position.set(sx,0.575,0.18); grp.add(pad);
  }
  const wire=new THREE.Mesh(new THREE.BoxGeometry(0.85,0.012,0.012),
    new THREE.MeshLambertMaterial({color:0x2a2420}));
  wire.position.set(0,0.028,0.26); grp.add(wire);
  grp.position.set(x,0,z); grp.rotation.y=ry||0;
  G.scene.add(grp);
}
// ---------- v44: постройка лавки-помещения ----------
function makeShop(){
  const wallMat=new THREE.MeshLambertMaterial({color:0x7A6858});
  const woodD=new THREE.MeshLambertMaterial({map:shopWoodTex(true)});
  // пол (деревянный настил поверх площади)
  const floor=new THREE.Mesh(new THREE.BoxGeometry(SHOP_X1-SHOP_X0-0.4,0.06,SHOP_ZF-SHOP_ZB-0.55), woodD);
  floor.position.set(34,0.045,(SHOP_ZB+SHOP_ZF)/2+0.1); floor.receiveShadow=true;
  G.scene.add(floor);
  // стены: задняя (к станции), левая, правая, фасад с дверным проёмом
  const back=new THREE.Mesh(new THREE.BoxGeometry(SHOP_X1-SHOP_X0,SHOP_H,0.28), wallMat);
  back.position.set(34,SHOP_H/2,SHOP_ZB+0.14); back.castShadow=back.receiveShadow=true; G.scene.add(back);
  const left=new THREE.Mesh(new THREE.BoxGeometry(0.28,SHOP_H,SHOP_ZF-SHOP_ZB), wallMat);
  left.position.set(SHOP_X0+0.14,SHOP_H/2,(SHOP_ZB+SHOP_ZF)/2); left.castShadow=left.receiveShadow=true; G.scene.add(left);
  const right=new THREE.Mesh(new THREE.BoxGeometry(0.28,SHOP_H,SHOP_ZF-SHOP_ZB), wallMat);
  right.position.set(SHOP_X1-0.14,SHOP_H/2,(SHOP_ZB+SHOP_ZF)/2); right.castShadow=right.receiveShadow=true; G.scene.add(right);
  const fl=new THREE.Mesh(new THREE.BoxGeometry(SHOP_DOOR_X0-SHOP_X0,SHOP_H,0.28), wallMat);
  fl.position.set((SHOP_X0+SHOP_DOOR_X0)/2,SHOP_H/2,SHOP_ZF-0.14); fl.castShadow=fl.receiveShadow=true; G.scene.add(fl);
  const fr=new THREE.Mesh(new THREE.BoxGeometry(SHOP_X1-SHOP_DOOR_X1,SHOP_H,0.28), wallMat);
  fr.position.set((SHOP_DOOR_X1+SHOP_X1)/2,SHOP_H/2,SHOP_ZF-0.14); fr.castShadow=fr.receiveShadow=true; G.scene.add(fr);
  // притолока над дверью + косяки
  const lintel=new THREE.Mesh(new THREE.BoxGeometry(SHOP_DOOR_X1-SHOP_DOOR_X0+0.3,SHOP_H-2.15,0.3), wallMat);
  lintel.position.set(34,2.15+(SHOP_H-2.15)/2,SHOP_ZF-0.15); lintel.castShadow=true; G.scene.add(lintel);
  for(const dx of [SHOP_DOOR_X0,SHOP_DOOR_X1]){
    const post=new THREE.Mesh(new THREE.BoxGeometry(0.12,2.15,0.34), woodD);
    post.position.set(dx,1.075,SHOP_ZF-0.17); post.castShadow=true; G.scene.add(post);
  }
  // потолок комнаты (низ пролёта): тёмная плита в уровень простенка
  const ceil=new THREE.Mesh(new THREE.BoxGeometry(STATION_BAY_X1-STATION_BAY_X0,0.3,SHOP_ZF-SHOP_ZB),
    new THREE.MeshLambertMaterial({color:0x3A352E}));
  ceil.position.set(34,SHOP_H-0.15,(SHOP_ZB+SHOP_ZF)/2); ceil.castShadow=ceil.receiveShadow=true; G.scene.add(ceil);
  // витрины-окна фасада: тёплое свечение с обеих сторон + рамы
  const wcv=document.createElement('canvas'); wcv.width=128; wcv.height=64;
  const wg=wcv.getContext('2d');
  const wgr=wg.createLinearGradient(0,0,0,64);
  wgr.addColorStop(0,'#2c2318'); wgr.addColorStop(0.55,'#c9944a'); wgr.addColorStop(1,'#f2c477');
  wg.fillStyle=wgr; wg.fillRect(0,0,128,64);
  wg.fillStyle='rgba(40,30,20,0.85)';
  for(let i=0;i<7;i++) wg.fillRect(8+i*17,26+(i%3)*6,10,34);   // силуэты коробок на витрине
  wg.fillStyle='rgba(255,240,200,0.9)';
  for(let i=0;i<12;i++) wg.fillRect(Math.random()*128|0,Math.random()*22|0,3,3);
  const wtex=new THREE.CanvasTexture(wcv);
  for(const wx of [31.45,36.55]){
    const winIn=new THREE.Mesh(new THREE.PlaneGeometry(1.55,1.0),
      new THREE.MeshBasicMaterial({map:wtex}));
    winIn.position.set(wx,1.95,SHOP_ZF-0.33); winIn.rotation.y=Math.PI; G.scene.add(winIn);
    const winOut=new THREE.Mesh(new THREE.PlaneGeometry(1.55,1.0),
      new THREE.MeshBasicMaterial({map:wtex}));
    winOut.position.set(wx,1.95,SHOP_ZF+0.015); G.scene.add(winOut);
    for(const wy of [1.44,2.46]){
      const bar=new THREE.Mesh(new THREE.BoxGeometry(1.7,0.06,0.32), woodD);
      bar.position.set(wx,wy,SHOP_ZF-0.15); G.scene.add(bar);
    }
    for(const bx of [wx-0.82,wx+0.82]){
      const bar=new THREE.Mesh(new THREE.BoxGeometry(0.06,1.1,0.32), woodD);
      bar.position.set(bx,1.95,SHOP_ZF-0.15); G.scene.add(bar);
    }
  }
  // вывеска над дверью (канвас) + вертикальное лезвие-маяк
  const cv=document.createElement('canvas'); cv.width=512; cv.height=96;
  const g=cv.getContext('2d');
  g.fillStyle='#1c1410'; g.fillRect(0,0,512,96);
  g.strokeStyle='#caa96a'; g.lineWidth=6; g.strokeRect(6,6,500,84);
  g.fillStyle='#ffd98f'; g.font='700 40px serif'; g.textAlign='center';
  g.fillText('МАРУЯМА и КУРОГАНЭ',256,60);
  const sign=new THREE.Mesh(new THREE.PlaneGeometry(2.9,0.55),
    new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cv)}));
  sign.position.set(34,2.78,SHOP_ZF+0.005); G.scene.add(sign);
  addBlade(G.scene, 35.35, 2.5, SHOP_ZF+0.35, Math.PI/2, '店', '#2a1a12', '#ffd98f', 1.5, 0.8);
  // v63: аниме-плакаты Маруямы (картинки в assets/posters/) — 6 штук на
  // СВОБОДНЫХ стенах: восток и запад между стеллажами, две узких у фасада
  // (между витринами и дверью). Размер скорректирован по пропорциям
  // картинки, центр ~1.8 — на уровне глаз; стеллажи/витрины/дверь не
  // пересекаются (стеллажи: задний 30.7-37.3 до h 2.73, восток z -188.1..-184.5,
  // запад z -187.9..-185.1; витрины x 30.68-32.23 и 35.78-37.33).
  const posterLoader=new THREE.TextureLoader();
  const POSTERS=[
    // [файл, ширина, высота, позиция, поворот (лицом ВНУТРЬ комнаты)]
    ['assets/posters/poster_1.jpg', 0.62, 0.62, [38.14, 1.80, -189.15], -Math.PI/2],
    ['assets/posters/poster_3.png', 0.62, 0.62, [38.14, 1.80, -183.30], -Math.PI/2],
    ['assets/posters/poster_2.png', 0.60, 0.60, [29.86, 1.80, -189.10],  Math.PI/2],
    ['assets/posters/poster_5.jpg', 0.58, 0.61, [29.86, 1.80, -183.55],  Math.PI/2],
    ['assets/posters/poster_4.png', 0.44, 0.66, [32.72, 1.78, -182.30],  Math.PI],
    ['assets/posters/poster_6.png', 0.46, 0.64, [35.30, 1.78, -182.30],  Math.PI],
  ];
  for(const [src,w,h,pos,ry] of POSTERS){
    posterLoader.load(src, (tex)=>{
      tex.encoding=THREE.sRGBEncoding;
      const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),
        new THREE.MeshBasicMaterial({map:tex, color:0xd8d4cc}));
      m.position.set(pos[0],pos[1],pos[2]); m.rotation.y=ry;
      G.scene.add(m);
    });
  }
  // стеллажи: задняя стена (приставки+картриджи+коробки), восток (диски), запад (картриджи)
  const backS=shelfUnit(34,-189.86,0,6.6,[0.52,1.14,1.76,2.38],0.42);
  for(let i=0;i<6;i++) consoleBox(31.6+i*0.88,0.545,-189.86,0,
    [0xE8E2D4,0x9a9aa4,0x2a2a30,0xE8E2D4,0x6a6a74,0xE8E2D4][i], [0xB8352F,0x3a3a44,0x3a3a44,0x8E2F2F,0x3a3a44,0xB8352F][i]);
  cartRow(32.4,1.165,-189.9,0,12,0.085);
  cartRow(35.6,1.165,-189.9,0,8,0.085);
  gameBoxRow(34,1.785,-189.82,0,10,0.24);
  cartRow(34,2.405,-189.9,0,14,0.085);
  const eastS=shelfUnit(37.8,-186.3,Math.PI/2,3.6,[1.0,1.6,2.2],0.4);
  discRow(37.74,1.025,-186.9,0,14,0.019);
  discRow(37.74,1.625,-186.4,0,14,0.019);
  discRow(37.74,2.225,-185.9,0,14,0.019);
  cartRow(37.74,1.025,-188.0,Math.PI/2,10,0.085);   // вдоль стеллажа (ось Z)
  const westS=shelfUnit(30.2,-186.5,Math.PI/2,2.8,[1.05,1.65,2.25],0.38);
  cartRow(30.28,1.075,-187.2,Math.PI/2,10,0.085);
  gameBoxRow(30.28,1.675,-186.9,Math.PI/2,5,0.26);
  cartRow(30.28,2.255,-186.6,Math.PI/2,10,0.085);
  // прилавок + касса (восточная стена, клерк за прилавком)
  const counter=new THREE.Mesh(new THREE.BoxGeometry(1.7,0.95,0.62), woodD);
  counter.position.set(35.9,0.475,-185.3); counter.castShadow=counter.receiveShadow=true; G.scene.add(counter);
  const ctop=new THREE.Mesh(new THREE.BoxGeometry(1.8,0.06,0.7),
    new THREE.MeshLambertMaterial({color:0x3a2f24}));
  ctop.position.set(35.9,0.98,-185.3); ctop.castShadow=true; G.scene.add(ctop);
  const reg=new THREE.Mesh(new THREE.BoxGeometry(0.3,0.22,0.26),
    new THREE.MeshLambertMaterial({color:0x554a3e}));
  reg.position.set(36.3,1.12,-185.35); reg.castShadow=true; G.scene.add(reg);
  // v50.1: телевизор вернулся в СВ-угол («телеящик вон в том углу» — призрак),
  // плакат-«экран» p1 со стены снят (путал с экраном игры), а у аркадного
  // автомата теперь ЖИВОЙ экран с идущей игрой (makeCabinet)
  makeCRT(37.5,-188.9,-Math.PI/2);
  // плакат на задней стене
  const p2=shopPoster(0.62,0.78,g2=>{
    g2.fillStyle='#1c1410'; g2.fillRect(0,0,128,160);
    g2.strokeStyle='#caa96a'; g2.strokeRect(4,4,120,152);
    g2.fillStyle='#ffd98f'; g2.font='11px serif';
    g2.fillText('МАРУЯМА',26,40); g2.fillText('и КУРОГАНЭ',26,56);
    for(let i=0;i<4;i++){
      g2.fillStyle=CART_COLS[i*2%CART_COLS.length];
      g2.fillRect(22+i*20,84,14,20);
    }
    g2.fillStyle='#cfe3ff'; g2.font='8px monospace'; g2.fillText('FAMILY COMPUTER',16,132);
  });
  p2.position.set(32.0,1.75,-190.11); G.scene.add(p2);
  // свет: тёплая люстра, синий отсвет ТВ, лампа над аркадой, фонарь над дверью
  const lampIn=new THREE.PointLight(0xffd9a0,1.15,13,1.7);
  lampIn.position.set(34,3.4,-186.2); G.scene.add(lampIn);
  const cord=new THREE.Mesh(new THREE.CylinderGeometry(0.008,0.008,0.5,4),
    new THREE.MeshLambertMaterial({color:0x222222}));
  cord.position.set(34,3.75,-186.2); G.scene.add(cord);
  const bulb=new THREE.Mesh(new THREE.SphereGeometry(0.07,10,8),
    new THREE.MeshBasicMaterial({color:0xffe4b0}));
  bulb.position.set(34,3.46,-186.2); G.scene.add(bulb);
  const lampTV=new THREE.PointLight(0x9fc4ff,0.55,5,1.8);
  lampTV.position.set(37.4,2.0,-188.9); G.scene.add(lampTV);
  const lampCab=new THREE.PointLight(0xffd9a0,0.8,9,1.7);
  lampCab.position.set(31.1,2.55,-188.55); G.scene.add(lampCab);
  const lampDoor=new THREE.PointLight(0xffd9a0,0.8,10,1.7);
  lampDoor.position.set(34,3.6,-181.2); G.scene.add(lampDoor);
  const dbulb=new THREE.Mesh(new THREE.SphereGeometry(0.07,10,8),
    new THREE.MeshBasicMaterial({color:0xffe4b0}));
  dbulb.position.copy(lampDoor.position); G.scene.add(dbulb);
  const dwire=new THREE.Mesh(new THREE.CylinderGeometry(0.008,0.008,1.0,4),
    new THREE.MeshLambertMaterial({color:0x222222}));
  dwire.position.set(34,4.1,-181.2); G.scene.add(dwire);
  // коллизии: стены (проём двери свободен), стеллажи, прилавок, тумба ТВ, аркада
  addCollider(SHOP_X0,SHOP_ZB,SHOP_X1,SHOP_ZB+0.28,SHOP_H);
  addCollider(SHOP_X0,SHOP_ZB,SHOP_X0+0.28,SHOP_ZF,SHOP_H);
  addCollider(SHOP_X1-0.28,SHOP_ZB,SHOP_X1,SHOP_ZF,SHOP_H);
  addCollider(SHOP_X0,SHOP_ZF-0.28,SHOP_DOOR_X0,SHOP_ZF,SHOP_H);
  addCollider(SHOP_DOOR_X1,SHOP_ZF-0.28,SHOP_X1,SHOP_ZF,SHOP_H);
  addCollider(30.6,-190.1,37.4,-189.62,2.4);
  addCollider(37.58,-188.12,38.02,-184.48,2.4);
  addCollider(29.99,-187.92,30.41,-185.08,2.4);
  addCollider(35.03,-185.65,36.77,-184.95,1.05);
  addCollider(37.19,-189.4,37.81,-188.4,1.1);
  addCollider(30.63,-188.91,31.27,-188.19,1.6);
  // снегу нельзя падать внутрь комнаты (купл roofY): updateSnow перехватит
  G.shopRect={x0:SHOP_X0,x1:SHOP_X1,z0:SHOP_ZB,z1:SHOP_ZF,roofY:SHOP_H+0.3};
}

// аркадный автомат «Davina's Quest» (1988) — стоит ВНУТРИ лавки у западной
// стены; лампу и вывеску ставит makeShop
function makeCabinet(){
  const grp=new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(0.62,1.55,0.68),
    new THREE.MeshLambertMaterial({color:0x2a2f3a}));
  body.position.y=0.775; body.castShadow=true; grp.add(body);
  // v50.1: экран автомата ЖИВОЙ — на нём идёт «Davina Quest» (своя анимация),
  // а не пустая заливка; экран чуть утоплен и обрамлён рамкой
  const frame=new THREE.Mesh(new THREE.BoxGeometry(0.52,0.41,0.04),
    new THREE.MeshLambertMaterial({color:0x14171e}));
  frame.position.set(0,1.12,0.33); grp.add(frame);
  const screen=new THREE.Mesh(new THREE.PlaneGeometry(0.44,0.33),
    new THREE.MeshBasicMaterial({map:makeGameScreenTex()}));
  screen.position.set(0,1.12,0.351); grp.add(screen);
  const deck=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.1,0.3),
    new THREE.MeshLambertMaterial({color:0x3a4050}));
  deck.position.set(0,0.86,0.28); grp.add(deck);
  grp.position.set(CAB_POS[0],0,CAB_POS[1]);
  G.scene.add(grp);
}
// призрак Маруямы — v44 «сексуальный дедушка»: прямая осанка (трость без
// сутулости), серебряный зачёс, борода, золотые очки и набалдашник, цепочка
// с часами, бархатно-винный пиджак; плывёт над полом лавки (hover)
function spawnGhost(){
  // v46: у призрака СВОЯ фабричная модель npc_maruyama (седой «ёжик»,
  // винный пиджак с длинным рукавом) — не клон Давины. Аксессуары навешивает
  // applyPersonaVariant: золотые очки, борода, цепочка с часами, трость.
  const v={h:1.78, hover:1, cap:null,
    glasses:0xC9A24B, beard:0xE8E4DA, chain:0xC9A24B,
    cane:1, knob:0xC9A24B, neckW:1.14, sh:0.006};
  const w=makePerson('npc_maruyama','Призрак Маруямы', [[GHOST_POS[0],GHOST_POS[1]]], 0.001, [
    'О-о… живая девочка с кроличьими ушками. Прости старика, Давина: я сорок лет любовал покупателей — привычка и смерть не разлучили.',
    'Маруяма. Лавка моя — «Маруяма и Куроганэ». Куроганэ — напарник мой, Куросава… долгая история. Всё на полках: приставки, картриджи, диски.',
    'Говорят, я был красавцем в эпоху Сёва. Аритмия и налоги доконали всех, кроме осанки. Смотри — спина прямая: умер, и то красиво.',
    'У самой стены — «Davina\'s Quest», 1988 год. Ни одна душа не сыграла. Экран зажигается без розетки — она ждала тебя, не меня.',
    'А телеящик вон в том углу я сам приволок в 89-м — и он до сих пор играет. Сыграй и загадай своё, дорогое. Снег идёт — значит, я рядом.'
  ], v);
  if(!w) return;   // модель ещё не загрузилась — призрак подставится при следующем входе
  w.obj.traverse(o=>{ if(o.material){ const ms=Array.isArray(o.material)?o.material:[o.material];
    ms.forEach(m=>{ m.transparent=true; m.opacity=0.55; }); } });
  G.quest.ghost=w;
}
G.questOnTalk=(who)=>{
  if(!who) return;
  if(G.quest.stage===1 && who.name==='Призрак Маруямы'){
    G.quest.stage=2;
    setObj('Сыграйте на «Davina\'s Quest» (1988) — аркада здесь же, в лавке (E у экрана)');
    questToast('Призрак улыбнулся и растаял в тепле лавки…');
    if(G.quest.ghost){ G.quest.ghost.obj.visible=false;
      const ti=TALKERS.indexOf(G.quest.ghost);       // призрак больше не собеседник
      if(ti>=0) TALKERS.splice(ti,1); }
  } else if(G.quest.stage===2 && who.isCab){
    G.quest.stage=3;
    questToast('ПРОЛОГ ЗАВЕРШЁН · «Песнь первая» ждёт своей ночи', 6500);
    setObj('Побудьте на площади у главной ёлки — продолжение следует');
    G.marker.position.set(TREE_POS[0],2.4,TREE_POS[1]+0.4);
    G.marker.userData.baseY=2.4;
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
        ? 'Все '+G.quest.sparksTotal+' искр Рождества собраны!'
        : '✦ Искра Рождества '+G.quest.sparks+'/'+G.quest.sparksTotal, 1700);
    }
  }
  if(G.marker.visible){
    G.marker.position.y=G.marker.userData.baseY+Math.sin(t*1.6)*0.15;
    G.marker.rotation.y+=0.02;
  }
  const q=G.quest;
  if(q.stage===0){
    const dx=SHOP_DOOR[0]-pz.x, dz=SHOP_DOOR[1]-pz.z;
    setObj('Найдите лавку «Маруяма и Куроганэ» в здании станции — восточное крыло, вход с площади — '+Math.round(Math.hypot(dx,dz))+' м');
    if(dx*dx+dz*dz<81){
      q.stage=1;
      questToast('Дверь лавки открыта… внутри — тёплый свет и запах старых картриджей', 5000);
      setObj('Войдите в лавку');
      G.marker.position.set(SHOP_DOOR[0],1.7,SHOP_DOOR[1]+0.3);
      G.marker.userData.baseY=1.7;
    }
  } else if(q.stage===1){
    const inside=pz.x>SHOP_X0+0.4 && pz.x<SHOP_X1-0.4 && pz.z>SHOP_ZB+0.3 && pz.z<SHOP_ZF-0.2;
    if(inside){
      // v46 ФИКС ЛАГА: раньше spawnGhost() дёргался КАЖДЫЙ КАДР, пока стадия 1 —
      // каждая копия это полный клон скелетной модели + клон материалов +
      // proc-анимация: десятки моделей в одной точке -> лаг и «куча призраков».
      // Теперь: объявление один раз, спавн — ретраями до первой удачной загрузки.
      if(!q.announced){
        q.announced=true;
        questToast('Внутри у аркады кто-то стоит… снежинки за дверью кружатся сильнее', 5000);
        setObj('Поговорите с призраком у аркады (E)');
        G.marker.visible=false;
      }
      if(!G.quest.ghost) spawnGhost();
    }
  }
}
function initQuest(){
  G.sparks=G.sparks||[];
  questHUD();
  makeShop();
  // v50: пристройка-«коробка» перед станцией удалена — лавка встроена в пролёт
  // восточного крыла станции (makeStation), фасад — общий со станцией
  makeCabinet();
  for(const [x,z] of SPARK_POS) G.sparks.push(makeSpark(x,z,false));
  G.quest.sparksTotal=G.sparks.length;
  G.marker=makeSpark(SHOP_DOOR[0],SHOP_DOOR[1]+0.3,true,true);
  G.marker.userData.baseY=1.7; G.marker.position.y=1.7;
  TALKERS.push({obj:{position:new THREE.Vector3(CAB_POS[0],0.9,CAB_POS[1])},
    name:'«Davina\'s Quest» (1988)', isCab:true, dialog:[
    'Экран загорается без розетки. 8 бит, 3 жизни, один светящийся меч.',
    'НАЖМИТЕ СТАРТ. Давина кладёт ладонь на тёплый джойстик — и лавка на миг полна звёзд.',
    'HIGH SCORE: MARUYAMA — 198 812. «С новым годом, players. Игра дождалась своего человека».'
  ]});
  updSpk(); setObj('Загляните в лавку в здании станции — восточное крыло, витрины светятся');
  G.quest.init=true;
}

// ============================================================
// v48 ОЖИВЛЕНИЕ АКИХАБАРЫ: транспорт, зеваки, колядовщики,
// коты/голуби/ворон, пар, городской реквизит, лавка в здании.
// ============================================================
// палитра волос (копия локальных констант buildCity — тут свой скоуп)
const HAIR_BROWN=0xB98E5F, HAIR_DARK=0x5A5464, HAIR_BLOND=0xE0D29C,
      HAIR_SILVER=0xB9BCC2, HAIR_RUST=0x99552E, HAIR_COAL=0x1D1D22,
      HAIR_MOCHA=0x4A3426, HAIR_WALNUT=0x7A5230, HAIR_CARAMEL=0x9C6A3E;

// ---------- процедуры: машина на петле ----------
function makeCarMesh(kind){
  const col = kind==='taxi'?0xd9a410 : kind==='van'?0x8a94a0 :
              [0xc8ccd4,0x5a78a8,0x7a8a6a,0xb0b6c0][Math.floor(Math.random()*4)];
  const grp=new THREE.Group();
  const body=new THREE.Mesh(new THREE.BoxGeometry(1.72,0.52,3.9),
    new THREE.MeshLambertMaterial({color:col}));
  body.position.y=0.62; body.castShadow=true; grp.add(body);
  const cab=new THREE.Mesh(new THREE.BoxGeometry(1.58,0.5,1.9),
    new THREE.MeshLambertMaterial({color:0x2b3642}));
  cab.position.set(0,1.1,kind==='van'?0.45:-0.15); cab.castShadow=true; grp.add(cab);
  const wg=new THREE.CylinderGeometry(0.32,0.32,0.22,10); wg.rotateZ(Math.PI/2);
  const wm=new THREE.MeshLambertMaterial({color:0x1c1e22});
  for(const [wx,wz] of [[-0.82,1.25],[0.82,1.25],[-0.82,-1.25],[0.82,-1.25]]){
    const wh=new THREE.Mesh(wg,wm); wh.position.set(wx,0.32,wz); grp.add(wh);
  }
  const hm=new THREE.MeshBasicMaterial({color:0xffe9b8});
  const tm=new THREE.MeshBasicMaterial({color:0xd23a2a});
  for(const sx of [-0.55,0.55]){
    const h=new THREE.Mesh(new THREE.BoxGeometry(0.28,0.12,0.06),hm);
    h.position.set(sx,0.62,1.96); grp.add(h);
    const t=new THREE.Mesh(new THREE.BoxGeometry(0.28,0.12,0.06),tm);
    t.position.set(sx,0.62,-1.96); grp.add(t);
  }
  if(kind==='taxi'){
    const sign=new THREE.Mesh(new THREE.BoxGeometry(0.5,0.16,0.2),
      new THREE.MeshBasicMaterial({color:0xe8e2c8}));
    sign.position.set(0,1.42,-0.15); grp.add(sign);
  }
  return grp;
}
// левостороннее движение: на юг (+z) — восточная полоса x=+5.6, на север — x=-5.6
function makeTraffic(){
  const Z0=-145, Z1=245;
  const spec=[
    {x:5.6,  dir:1,  z:30,  spd:10.5, kind:'car'},
    {x:5.6,  dir:1,  z:170, spd:9.0,  kind:'van'},
    {x:-5.6, dir:-1, z:100, spd:11.0, kind:'car'},
    {x:-5.6, dir:-1, z:-20, spd:8.5,  kind:'car'},
    // такси у бордюра площади: подъезжает к станции, стоит, уезжает на юг
    {x:8.2,  dir:1,  z:-150, spd:7.5, kind:'taxi', stopAt:-122, stopFor:6},
  ];
  for(const s of spec){
    const grp=makeCarMesh(s.kind);
    grp.position.set(s.x, 0.02, s.z);
    grp.rotation.y = s.dir>0 ? 0 : Math.PI;
    G.scene.add(grp);
    const st={z:s.z, stop:0, didStop:false};
    G.movers.push({update(dt){
      if(st.stop>0){ st.stop-=dt; return; }
      st.z += s.dir*s.spd*dt;
      // такси: остановка у площади станции — ОДИН раз за круг
      if(s.stopAt!==undefined && !st.didStop && s.dir>0 && st.z>s.stopAt){
        st.didStop=true; st.stop=s.stopFor; grp.position.z=st.z=s.stopAt;
      }
      if(st.z>Z1){ st.z=Z0; st.didStop=false; }
      if(st.z<Z0){ st.z=Z1; st.didStop=false; }
      grp.position.z=st.z;
    }});
  }
}

// ---------- зеваки у витрин + парочки + мейд-кафе + турист ----------
function addCrowdSpecs(){
  peopleSpecs.push(
    // отаку у витрин Радио Кайкан: стоят, разглядывают (lookAt на фасад)
    {k:'npc_tatsumi', n:'Отаку Син', path:[[16.2,-118],[16.2,-102]], spd:0.55,
     v:{h:1.70, male:1, cap:0x3A3430, style:'buzz', hs:{t3:0.75}, hsBackOff:1, noStrings:1,
        lookAt:[-26,-110], pause:[2.5,4.5],
        tints:[['HAIR',HAIR_COAL],['Tops_01_CLOTH',0x6B2230],['Bottoms_01_CLOTH',0x2E333A],
               ['SKIN',0xE2C0A8]]},
     dlg:'Там, в витрине — лимитка с первого сезона. Завтра поднимут цену в два раза. Всё, беру.'},
    {k:'npc_saori', n:'Кейко', path:[[-16.2,-44],[-16.2,-56]], spd:0.5,
     v:{h:1.52, cap:null, dress:1, style:'twin', muffs:0xE8D8EE,
        lookAt:[-20,-50], pause:[3,5],
        tints:[['HAIR',0x7A5A8A],['Onepiece',0xE8C8D8],['Bottoms_01_CLOTH',0x8A8A9A],
               ['SKIN',0xEAD6C6]]},
     dlg:'Фигурки из «Полярной звезды» вышли на прошлой неделе. Кот у них настоящий… то есть плюшевый. Хочу.'},
    // турист: фотографирует Radio Kaikan (телефон в руке не рисуем — жест в диалоге)
    {k:'npc_gaku', n:'Турист Дэн', path:[[10.5,-126],[13.5,-128]], spd:0.4,
     v:{h:1.72, male:1, cap:null, style:'short', hs:{t3:0.8}, hsBackOff:1, noStrings:1,
        lookAt:[-26,-136], pause:[4,7],
        tints:[['HAIR',HAIR_MOCHA],['Tops_01_CLOTH',0xC05A3A],['Bottoms_01_CLOTH',0x5A5A66],
               ['SKIN',0xE8C8B0]]},
     dlg:'Простите… это и есть легендарный Радио Кайкан? Один кадр. Ещё один. Ладно, двадцать кадров.'},
    // парочка на сочельник — идут рядом к ёлке у станции
    {k:'npc_tatsumi', n:'Хироси', path:[[-14.3,8],[-14.3,44]], spd:0.8,
     v:{h:1.71, male:1, cap:null, style:'short', hs:{t3:0.8}, hsBackOff:1, noStrings:1,
        pause:[1.5,3],
        tints:[['HAIR',HAIR_DARK],['Tops_01_CLOTH',0x4A6A5A],['Bottoms_01_CLOTH',0x3A3A44],
               ['SKIN',0xE2C0A8]]},
     dlg:null},
    {k:'npc_saori', n:'Ай', path:[[-14.9,8],[-14.9,44]], spd:0.8,
     v:{h:1.54, cap:null, dress:1, style:'long', hs:{t1:1.04,t2:1.08,t3:1.30},
        scarf:0xC25A6A, pause:[1.5,3],
        tints:[['HAIR',HAIR_RUST],['Onepiece',0xE8B8C0],['Bottoms_01_CLOTH',0x6A7898],
               ['SKIN',0xEAD2C2]]},
     dlg:'Сочельник в Токио — это как Рождество и свидание в одном. Курицу заказали? Мне KFC!'},
    // мейд-кафе раздаёт флаеры у станции (контраст к инди-студии Масато из П-2)
    {k:'npc_saori', n:'Мэй из «Неко Няна»', path:[[-8,-156],[-8,-166]], spd:0.35,
     v:{h:1.50, cap:0x2A2A34, dress:1, style:'twin', muffs:0xE8E8F0,
        lookAt:[0,-186], pause:[2,4],
        tints:[['HAIR',HAIR_BLOND],['Onepiece',0x2A2A34],['Bottoms_01_CLOTH',0x3A3A44],
               ['SKIN',0xEAD6C6],['FaceMouth',0xC26A7A]]},
     dlg:'Мяу-привет! «Неко Няна» — у самой станции, омулет с котиком, мастер нарисует ваш заказ кетчупом. Сегодня — сочельник-се!'},
  );
}

// ---------- колядовщики: четверо у переулка у лавки (сцена П-3) ----------
const CAROLER_POS=[24.4,-167.2];
function addCarolers(){
  const base=[
    {k:'npc_tsuba', n:'Аки',  h:1.18, cap:0x8A3A2E, off:[-0.6,0.4]},
    {k:'npc_mio',   n:'Саки', h:1.14, cap:0x2E5A3E, off:[-0.2,1.0]},
    {k:'npc_tsuba', n:'Рэн',  h:1.22, cap:0x3A4A6E, off:[0.5,0.3]},
    {k:'npc_mio',   n:'Юта',  h:1.20, cap:0x6E3A4A, off:[1.0,0.9]},
  ];
  const dlg=[
    '«В зале снежок, в лавке — огонёк…» — поют вразнобой, тянут друг друга за рукава.',
    'Куроганэ-сан обещал монетки, если споём ХОРОШО. А плохо мы не умеем!',
    'У Саки в кармане бубенцы, у Аки — флейта из камня. Говорят, он из амулета.'
  ];
  for(const c of base){
    const px=CAROLER_POS[0]+c.off[0], pz=CAROLER_POS[1]+c.off[1];
    peopleSpecs.push({k:c.k, n:c.n, path:[[px,pz],[px+0.14,pz+0.1],[px,pz]], spd:0.14,
      v:{h:c.h, cap:c.cap, scarf:0xD8A24A,
         tints:c.k==='npc_mio'
           ?[['HAIR',HAIR_CARAMEL],['Onepiece',0xB88BC2],['Bottoms_01_CLOTH',0x5E4456],['SKIN',0xEAD2C2]]
           :[['HAIR',HAIR_WALNUT],['Tops_01_CLOTH',0xC87A3A],['Bottoms_01_CLOTH',0x3A4160],['SKIN',0xE4C4AA]]},
      dlg:dlg});
  }
  // бубенцы: раз в 6-12 с, если игрок рядом (DQ_SFX.bells в core.js)
  const st={next:4};
  G.movers.push({update(dt){
    st.next-=dt;
    if(st.next>0) return;
    const px=G.player.pos;
    const dx=px.x-CAROLER_POS[0], dz=px.z-CAROLER_POS[1];
    if(dx*dx+dz*dz<11*11 && window.DQ_SFX){ DQ_SFX.bells(); st.next=6+Math.random()*6; }
    else st.next=1.5;
  }});
}

// ---------- коты (v49: 4 лапы, хвост-дуга прикреплён к крупу и изогнут) ----------
function makeCat(x,z,y,ry,col){
  const grp=new THREE.Group();
  const bm=new THREE.MeshLambertMaterial({color:col});
  const body=new THREE.Mesh(new THREE.SphereGeometry(0.12,10,8), bm);
  body.scale.set(0.82,0.60,1.32); body.position.y=0.155; body.castShadow=true; grp.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.075,10,8), bm);
  head.position.set(0,0.245,0.15); grp.add(head);
  for(const sx of [-0.04,0.04]){
    const ear=new THREE.Mesh(new THREE.ConeGeometry(0.026,0.05,6), bm);
    ear.position.set(sx,0.325,0.15); grp.add(ear);
  }
  for(const sx of [-0.03,0.03]){
    const eye=new THREE.Mesh(new THREE.SphereGeometry(0.011,6,6),
      new THREE.MeshBasicMaterial({color:0x9adf6a}));
    eye.position.set(sx,0.25,0.215); grp.add(eye);
  }
  // лапы: четыре столбика от брюха до земли
  const legG=new THREE.CylinderGeometry(0.021,0.017,0.11,8);
  for(const [lx,lz] of [[-0.052,0.085],[0.052,0.085],[-0.052,-0.085],[0.052,-0.085]]){
    const lg=new THREE.Mesh(legG,bm);
    lg.position.set(lx,0.055,lz); lg.castShadow=true; grp.add(lg);
  }
  // хвост: дуга из изгибов (CatmullRom + Tube), база В крупе — не «отдельная палка»
  const tailG=new THREE.Group();
  tailG.position.set(0,0.13,-0.14);
  const tailCur=new THREE.CatmullRomCurve3([
    new THREE.Vector3(0,0,-0.02), new THREE.Vector3(0,0.07,-0.11),
    new THREE.Vector3(0,0.17,-0.09), new THREE.Vector3(0,0.23,-0.02)]);
  const tail=new THREE.Mesh(new THREE.TubeGeometry(tailCur,10,0.017,6), bm);
  tailG.add(tail); grp.add(tailG);
  grp.position.set(x,y,z); grp.rotation.y=ry;
  G.scene.add(grp);
  let t0=Math.random()*10;
  G.movers.push({update(dt){
    const t=(t0+=dt);
    tailG.rotation.z=Math.sin(t*1.7)*0.22;   // хвост качается от основания
    tailG.rotation.x=Math.sin(t*0.6)*0.08;
    head.rotation.y=Math.sin(t*0.33)*0.7;
    body.scale.y=0.60+Math.sin(t*1.1)*0.012; // дыхание
  }});
  return grp;
}
function addCats(){
  makeCat(-16.35,-124.1, 0.66, 2.2, 0x4A4A50);   // на скамейке Чуо-дори
  makeCat(-16.45,152.7, 2.02, -1.4, 0xE8E2D4);   // на автомате (тёплый верх)
  makeCat(34.7,-175.3, 0.02, 2.6, 0x8A6A4A);     // у двери лавки Маруямы
  makeCat(24.4,-171.6, 0.38, 0.4, 0x3A3E44);     // на коробках в переулке
}

// ---------- голуби у станции (клюют, взлетают от игрока) ----------
function makePigeon(x,z){
  const grp=new THREE.Group();
  const bm=new THREE.MeshLambertMaterial({color:0x8a9099});
  const body=new THREE.Mesh(new THREE.SphereGeometry(0.055,8,7), bm);
  body.scale.set(0.8,0.9,1.25); body.position.y=0.075; grp.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.032,8,7), bm);
  head.position.set(0,0.155,0.06); grp.add(head);
  const beak=new THREE.Mesh(new THREE.ConeGeometry(0.011,0.03,5),
    new THREE.MeshLambertMaterial({color:0x4a4238}));
  beak.rotation.x=Math.PI/2; beak.position.set(0,0.155,0.098); grp.add(beak);
  grp.position.set(x,0,z); grp.rotation.y=Math.random()*6.28;
  G.scene.add(grp);
  const st={t:Math.random()*10, t0:0, mode:'peck', orig:[x,z], dir:[1,0]};
  G.movers.push({update(dt){
    st.t+=dt;
    const px=G.player.pos;
    if(st.mode==='peck'){
      head.position.y=0.155+Math.max(0,Math.sin(st.t*3.1))*0.05;
      if(px){
        const dx=px.x-grp.position.x, dz=px.z-grp.position.z;
        if(dx*dx+dz*dz<3.4*3.4){
          st.mode='fly'; st.t0=st.t;
          const l=Math.hypot(dx,dz)||1;
          st.dir=[dx/l, dz/l];
          st.start=[grp.position.x, grp.position.z];
          grp.rotation.y=Math.atan2(st.dir[0], st.dir[1]);
        }
      }
    } else if(st.mode==='fly'){
      const k=Math.min(1,(st.t-st.t0)/1.4);
      grp.position.x=st.start[0]+st.dir[0]*8*k;
      grp.position.z=st.start[1]+st.dir[1]*8*k;
      grp.position.y=Math.sin(k*Math.PI)*2.0;
      if(k>=1){ st.mode='walk'; grp.position.y=0; }
    } else { // 'walk': не спеша возвращается на своё место у станции
      const dx=st.orig[0]-grp.position.x, dz=st.orig[1]-grp.position.z;
      const d=Math.hypot(dx,dz);
      if(d<0.15){ st.mode='peck'; grp.rotation.y=Math.random()*6.28; }
      else {
        grp.position.x+=dx/d*0.55*dt; grp.position.z+=dz/d*0.55*dt;
        grp.rotation.y=Math.atan2(dx,dz);
        head.position.y=0.155;
      }
    }
  }});
}
function addPigeons(){
  const spots=[[2,-158],[-3,-161],[5,-163],[-6,-156],[0,-153],[-2.5,-166]];
  for(const [x,z] of spots) makePigeon(x,z);
}

// ---------- ворон на проводах у фонаря ----------
function makeCrow(x,y,z){
  const grp=new THREE.Group();
  const bm=new THREE.MeshLambertMaterial({color:0x1a1c20});
  const body=new THREE.Mesh(new THREE.SphereGeometry(0.085,8,7), bm);
  body.scale.set(0.7,0.9,1.3); body.position.y=0; grp.add(body);
  const head=new THREE.Mesh(new THREE.SphereGeometry(0.045,8,7), bm);
  head.position.set(0,0.09,0.08); grp.add(head);
  const beak=new THREE.Mesh(new THREE.ConeGeometry(0.014,0.045,5),
    new THREE.MeshLambertMaterial({color:0x4a4a42}));
  beak.rotation.x=Math.PI/2; beak.position.set(0,0.09,0.13); grp.add(beak);
  grp.position.set(x,y,z);
  G.scene.add(grp);
  let t0=Math.random()*9;
  G.movers.push({update(dt){
    const t=(t0+=dt);
    head.rotation.y=Math.sin(t*0.21)*0.9;
    grp.rotation.z=Math.sin(t*1.1)*0.02;   // покачивание на проводе
  }});
}
function addCrows(){
  makeCrow(15.45, 5.86, -104.2);
  makeCrow(-15.45, 5.86, 78.6);
}

// ---------- пар из люков/тележек (спрайты, без emissive земли) ----------
function makeSteamTex(){
  return canvasTex('steam',64,64,(g,w,h)=>{
    const gr=g.createRadialGradient(w/2,h/2,2,w/2,h/2,w/2);
    gr.addColorStop(0,'rgba(240,244,248,0.55)');
    gr.addColorStop(0.6,'rgba(240,244,248,0.22)');
    gr.addColorStop(1,'rgba(240,244,248,0)');
    g.fillStyle=gr; g.fillRect(0,0,w,h);
  });
}
function addSteamEmitters(spots){
  const tex=makeSteamTex();
  for(const [x,z,y,rate] of spots){
    const sprites=[];
    for(let i=0;i<3;i++){
      const m=new THREE.SpriteMaterial({map:tex, transparent:true, depthWrite:false, opacity:0});
      const s=new THREE.Sprite(m);
      s.position.set(x,y,z); G.scene.add(s);
      sprites.push({s, m, ph:i/3});
    }
    let t0=Math.random()*10;
    G.movers.push({update(dt){
      const t=(t0+=dt)*rate;
      for(const it of sprites){
        const p=(t+it.ph)%1;
        it.s.position.set(x+Math.sin((t+it.ph)*5)*0.08, y+p*1.35, z+Math.cos((t+it.ph)*4)*0.06);
        const sc=0.5+p*0.6;
        it.s.scale.set(sc,sc,1);
        it.m.opacity=Math.sin(Math.min(1,p*3)*Math.PI/2)*(1-p)*0.5;
      }
    }});
  }
}
// люки на дороге + тележка такояки у переулка лавки
function addSteam(){
  addSteamEmitters([[0.5,-96,0.05,0.22],[6.5,18,0.05,0.18],[-6.5,64,0.05,0.2],[8.8,-121,0.05,0.15]]);
  // тележка такояки: дым + тёплая жаровня (emissive, не освещает улицу)
  const cart=new THREE.Group();
  const bodyM=new THREE.Mesh(new THREE.BoxGeometry(1.0,0.85,0.62),
    new THREE.MeshLambertMaterial({color:0x8a5a3a}));
  bodyM.position.y=0.62; bodyM.castShadow=true; cart.add(bodyM);
  const top=new THREE.Mesh(new THREE.BoxGeometry(1.04,0.06,0.66),
    new THREE.MeshLambertMaterial({color:0x3a3e44}));
  top.position.y=1.06; cart.add(top);
  const grill=new THREE.Mesh(new THREE.BoxGeometry(0.7,0.03,0.4),
    new THREE.MeshBasicMaterial({color:0x5a3822}));
  grill.position.set(0,1.10,0.05); cart.add(grill);
  const wheelG=new THREE.CylinderGeometry(0.12,0.12,0.06,8); wheelG.rotateZ(Math.PI/2);
  for(const sx of [-0.4,0.4]){
    const wh=new THREE.Mesh(wheelG, M.dark); wh.position.set(sx,0.12,0.28); cart.add(wh);
  }
  cart.position.set(28.7,0,-173.1); cart.rotation.y=0.5;
  G.scene.add(cart);
  addCollider(28.1,-173.6,29.3,-172.6,1.2);
  addSteamEmitters([[28.55,-173.0,1.16,0.5],[28.85,-173.2,1.16,0.45]]);
}

// ---------- реквизит: урны, газета, банка, коробки ----------
function makeBin(x,z,ry){
  const grp=new THREE.Group();
  const bm=new THREE.MeshLambertMaterial({color:0x3e5a44});
  const body=new THREE.Mesh(new THREE.CylinderGeometry(0.26,0.22,0.78,10), bm);
  body.position.y=0.39; body.castShadow=true; grp.add(body);
  const rim=new THREE.Mesh(new THREE.CylinderGeometry(0.28,0.28,0.06,10),
    new THREE.MeshLambertMaterial({color:0x2c3e33}));
  rim.position.y=0.78; grp.add(rim);
  const bag=new THREE.Mesh(new THREE.SphereGeometry(0.15,8,6),
    new THREE.MeshLambertMaterial({color:0x24262a}));
  bag.scale.y=0.55; bag.position.y=0.86; grp.add(bag);
  grp.position.set(x,0,z); grp.rotation.y=ry;
  G.scene.add(grp);
  addCollider(x-0.32,z-0.32,x+0.32,z+0.32,1);
}
function makeNewspaper(x,y,z,ry){
  if(!window.NEWS_TEX){
    window.NEWS_TEX=canvasTex('paper',64,64,(g,w,h)=>{
      g.fillStyle='#e8e4da'; g.fillRect(0,0,w,h);
      g.fillStyle='#8a8a86';
      for(let c=0;c<3;c++) for(let i=0;i<9;i++) g.fillRect(6+c*20, 5+i*6, 15, 2);
    });
  }
  const m=new THREE.Mesh(new THREE.BoxGeometry(0.30,0.008,0.42),
    new THREE.MeshLambertMaterial({map:window.NEWS_TEX}));
  m.position.set(x,y+0.004,z); m.rotation.y=ry; m.rotation.z=0.03;
  m.receiveShadow=true;
  G.scene.add(m);
}
function makeCan(x,z){
  const m=new THREE.Mesh(new THREE.CylinderGeometry(0.033,0.033,0.09,8),
    new THREE.MeshLambertMaterial({color:0xb8bcc2}));
  m.rotation.z=Math.PI/2; m.rotation.y=Math.random()*3;
  m.position.set(x,0.036,z);
  G.scene.add(m);
}
function makeCardboard(x,z,ry){
  const bm=new THREE.MeshLambertMaterial({color:0xa8845c});
  const b1=new THREE.Mesh(new THREE.BoxGeometry(0.52,0.36,0.42), bm);
  b1.position.set(x,0.18,z); b1.rotation.y=ry; b1.castShadow=true; G.scene.add(b1);
  const b2=new THREE.Mesh(new THREE.BoxGeometry(0.44,0.30,0.36), bm);
  b2.position.set(x+0.08,0.51,z-0.04); b2.rotation.y=ry+0.5; b2.castShadow=true; G.scene.add(b2);
  addCollider(x-0.4,z-0.4,x+0.4,z+0.4,0.7);
}
function addStreetProps(){
  // урны: у автоматов, на площади, у переулка лавки, на Ясукуни
  makeBin(17.0,61.2,0.4); makeBin(-16.8,151.0,1.2); makeBin(12.0,-159.0,0.2);
  makeBin(25.6,-172.4,0.7); makeBin(-60.4,-38.4,0.1);
  // газета: забыта на скамейке и у входа станции; банка мимо урны
  makeNewspaper(16.35,0.65,-124.0,1.1);
  makeNewspaper(-16.55,0.47,20.2,2.0);
  makeNewspaper(2.6,0.07,-176.6,0.4);
  makeCan(-16.35,150.4); makeCan(16.9,62.1); makeCan(25.2,-171.2);
  // коробки в переулке у лавки (тёплое место кота)
  makeCardboard(24.5,-170.6,0.5);
}

// ---------- сборка оживления ----------
function buildLiveliness(){
  makeTraffic();
  addCrowdSpecs();
  addCarolers();
  addCats();
  addPigeons();
  addCrows();
  addSteam();
  addStreetProps();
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
  buildLiveliness();
  loadPersonas(()=>{
    // люди добавляются после загрузки моделей
    peopleSpecs.forEach(s=>makePerson(s.k,s.n,s.path,s.spd,s.dlg,s.v));
  });
  animate();
  window.CITY_STATS=G.stats;
})();
