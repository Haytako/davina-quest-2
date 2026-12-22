// ============================================================
// DAVINA PROC v32.8 — процедурная скелетная анимация Давины
// (VRM/VRoid скелет J_Bip_*). Замена mixer-клипов целиком.
//
// ЖЁСТКИЕ ПРАВИЛА (по спецификации):
// 1) Rest Pose: исходные локальные кватернионы кэшируются из файла
//    (restQuat = node.rotation на момент загрузки). ЗАПРЕЩЕНА запись
//    node.rotation напрямую: каждый кадр каждая управляемая кость получает
//        finalQuat = quatMultiply(restQuat, deltaQuat)
//    (три.js: quaternion.copy(rest).multiply(delta)).
// 2) Оси самокалибруются: пробная дельта показывает, куда в МИРЕ идёт
//    дочерний сустав (вперёд/назад/вверх) — знаки не зависят от конвенции
//    бинда VRoid.
// 3) Волосы/ушки: пружина с запаздыванием от вертикальной скорости таза,
//    зажим ±4°, без рывков.
// 4) Одежда: polygonOffset на пальто/брюках/ботинках — внутренний меш
//    тела не просвечивает на стыках при сгибании (gl.POLYGON_OFFSET_FILL
//    включается three.js по флагам материала).
// ============================================================
'use strict';
let DP = null;   // «активный» инстанс: dpSet/dpProbe работают с ним;
                 // makeProcAnim и DP.update переключают его на себя
const DP_AX = { x:new THREE.Vector3(1,0,0), y:new THREE.Vector3(0,1,0), z:new THREE.Vector3(0,0,1) };
const DP_D = Math.PI/180;
const _axv = new THREE.Vector3();
// скретч кадра кисти (без аллокаций в цикле)
const _dpQ1=new THREE.Quaternion(), _dpQ2=new THREE.Quaternion(), _dpQ3=new THREE.Quaternion(),
      _dpV1=new THREE.Vector3(), _dpV2=new THREE.Vector3(), _dpV3=new THREE.Vector3(),
      _dpV4=new THREE.Vector3(), _dpV5=new THREE.Vector3(), _dpV6=new THREE.Vector3(),
      _dpV7=new THREE.Vector3(), _dpV8=new THREE.Vector3(), _dpV9=new THREE.Vector3();
function dpLerp(a,b,t){ return a+(b-a)*t; }

// --- v35: хирургия весов одежды НА СТЫКАХ (файл модели не меняется!) ---
// Правится только буфер skinWeight/skinIndex в памяти при загрузке. Причина:
// у пользовательской раскраски весов подол худи держит ~11% веса на костях ног
// (мачья нога тянет подол от брюк — чёрная щель на бёдрах), а низ штанин — 13%
// на стопах (воротник ботинка следует за стопой — щель у ботинок).
// Правило: в полосе стыка выбрасываем «чужие» кости и перераспределяем их вес
// пропорционально оставшимся; если ВСЕ 4 веса попали под правило — фолбэк на
// указанную кость той же стороны. Геометрия/текстуры/UV не трогаются.
function dpFixClothWeights(root){
  // v36: на одном меше может работать НЕСКОЛЬКО правил; pin — перебить ВСЕ
  // веса вершины на одну кость (завязки). mats — подстрока, re — регулярка.
  const RULES=[
    // подол худи ВЫШЕ 0.80: корпус, никаких ног (как раньше)
    { mats:['Tops_01_CLOTH'], yMin:0.80, yMax:0.99,
      drop:/UpperLeg|LowerLeg/, fbSide:'Hips' },
    // v41 подол НИЖЕ 0.80: мягкий градиент. Раньше тут было Hips-100% —
    // одежда стояла трубой. Мост «левая+правая нога» всё равно убит (он и
    // был причиной разрывов), остаётся кость ТОЙ ЖЕ стороны с затуханием
    // кверху: подол чуть следует бедру — ткань живая, швы при этом сшиты
    // dpSewSeams, разойтись не может.
    { mats:['Tops_01_CLOTH'], yMin:0.55, yMax:0.80, soften:true },
    // v39: правило-пин лент Onepiece_01/02 к груди УДАЛЕНО. Разбор GLB показал:
    // это шнурки худи (банты на груди весятся на Bust — корректно), а их кончики
    // в файле держатся 46% на ЛЕВОЙ и 46% на ПРАВОЙ голени ОДНОВРЕМЕННО — при
    // шаге такие ленты разрывало («белые ленты между ног» на скриншотах), а пин
    // к груди замораживал их в воздухе. Теперь кончики перекрашиваются на
    // жёсткая перекраска на свою ногу в dpFixStraps (v40).
    // пояс штанов: корпус — подол худи и пояс ходят вместе, щели между ними нет
    { mats:['Bottoms_01_CLOTH'], yMin:0.70, yMax:0.85,
      drop:/UpperLeg|LowerLeg/, fbSide:'Hips' },
    // низ штанин: только голень, без стоп (воротник ботинка и так на голени)
    { mats:['Bottoms_01_CLOTH'], yMin:0.08, yMax:0.42,
      drop:/Foot|ToeBase/, fbSide:'LowerLeg' },
    // верхняя половина ботинка: голень вместо стопы (носок/подошва остаются на стопе).
    // v38: re вместо mats — переживёт появление Shoes_02/03; суффиксы _01/_02
    // ловились и подстрокой (mats — indexOf). Полоса Y не зависит от роста NPC:
    // дети-чиби масштабируются obj.scale, Y вершин в общей геометрии одинаковый.
    { re:/Shoes_.*_CLOTH/, yMin:0.055, yMax:0.135,
      drop:/Foot|ToeBase/, fbSide:'LowerLeg' },
  ];
  const fixed=[];
  root.traverse(o=>{
    if(!o.isSkinnedMesh || !o.geometry || !o.skeleton) return;
    if(o.geometry._dpWeightsFixed) return;  // v38: уже исправлена — метка на самой геометрии
    const mats=Array.isArray(o.material)?o.material:[o.material];
    const mname=(mats.map(m=>m.name||'').join(',')+' '+(o.name||''));
    const rules=RULES.filter(r=> r.re ? r.re.test(mname)
                                       : r.mats.some(s=>mname.indexOf(s)>=0));
    if(!rules.length) return;
    const g=o.geometry, pos=g.attributes.position,
          si=g.attributes.skinIndex, sw=g.attributes.skinWeight;
    if(!si||!sw) return;
    const bn=o.skeleton.bones.map(b=>b.name||'');
    // индекс кости фолбэка «той же стороны» (L/R) ищем по маске J_Bip_[LR]_<fbSide>
    const fbIdx=(rule, side)=>{
      for(const [k,nm] of bn.entries()){
        const m=nm.match(/^J_Bip_([LR])_(.+)$/);
        if(m && m[1]===side && m[2].indexOf(rule.fbSide)>=0) return k;
      }
      return undefined;
    };
    let touched=0;
    for(let vi=0; vi<pos.count; vi++){
      const y=pos.getY(vi);
      const w=[sw.getX(vi),sw.getY(vi),sw.getZ(vi),sw.getW(vi)];
      const ix=[si.getX(vi),si.getY(vi),si.getZ(vi),si.getW(vi)];
      let ch=false;
      for(const rule of rules){
        if(rule.yMin!==undefined && y<rule.yMin) continue;   // границы независимы:
        if(rule.yMax!==undefined && y>rule.yMax) continue;   // можно задать только одну
        if(rule.soften){
          // односторонние ноги с затуханием кверху, остальное — в Hips
          if(rule._lPlus===undefined){
            root.updateMatrixWorld(true);
            const b2=o.skeleton.bones;
            const iL=b2.findIndex(b=>b.name==='J_Bip_L_LowerLeg'),
                  iR=b2.findIndex(b=>b.name==='J_Bip_R_LowerLeg');
            const wx=n=>new THREE.Vector3().setFromMatrixPosition(b2[n].matrixWorld).x;
            rule._lPlus=(iL>=0&&iR>=0)? wx(iL)>wx(iR) : true;
          }
          const keep=Math.max(0, Math.min(1, (0.80-y)/0.10))*0.45;
          let legL=0, legR=0;
          for(let k=0;k<4;k++){ const nm=bn[ix[k]]||'';
            if(/UpperLeg|LowerLeg|Foot|ToeBase/.test(nm)){
              if(nm.indexOf('J_Bip_L_')===0) legL+=w[k];
              else if(nm.indexOf('J_Bip_R_')===0) legR+=w[k]; } }
          const legSum=legL+legR;
          if(legSum>0.01){
            const sameSide=(pos.getX(vi)>0)===rule._lPlus;
            const sideLeg=sameSide?legL:legR, oppLeg=legSum-sideLeg;
            const toHips=oppLeg+sideLeg*(1-keep);
            const out={};
            for(let k=0;k<4;k++){ const nm=bn[ix[k]]||'';
              const isLeg=/UpperLeg|LowerLeg|Foot|ToeBase/.test(nm);
              const isSame=isLeg && ((nm.indexOf('J_Bip_L_')===0)===rule._lPlus)
                                 && nm.indexOf('J_Bip_')===0;
              if(isLeg && !isSame) continue;          // чужая сторона — в Hips
              out[nm]=(out[nm]||0)+(isSame? w[k]*keep : w[k]);
            }
            if(bn.indexOf('J_Bip_C_Hips')>=0)
              out['J_Bip_C_Hips']=(out['J_Bip_C_Hips']||0)+toHips;
            let sum=0; for(const k2 in out) sum+=out[k2];
            const ent=Object.keys(out).map(k2=>[k2,out[k2]/sum])
              .sort((a,b)=>b[1]-a[1]).slice(0,4);
            let sum2=0; ent.forEach(e=>sum2+=e[1]);
            const iw=ent.map(e=>bn.indexOf(e[0]));
            for(let k=0;k<4;k++){
              if(k<ent.length){ ix[k]=iw[k]; w[k]=ent[k][1]/sum2; }
              else { ix[k]=0; w[k]=0; } }
            ch=true;
          }
          continue;
        }
        if(rule.pin){
          const pi=bn.indexOf(rule.pin);
          if(pi>=0){ ix[0]=pi; ix[1]=ix[2]=ix[3]=0; w[0]=1; w[1]=w[2]=w[3]=0; ch=true; }
          continue;
        }
        let dropW=0, keepSum=0, allDrop=true;
        for(let k=0;k<4;k++){ const nm=bn[ix[k]]||'';
          if(rule.drop.test(nm) && w[k]>0){ dropW+=w[k]; w[k]=0; }
          else { keepSum+=w[k]; if(w[k]>0) allDrop=false; } }
        if(dropW<=0) continue;
        if(allDrop){
          // все веса «чужие» — фолбэк: кость той же стороны, сторона по первому
          // выброшенному имени (L/R из маски J_Bip_[LR]_)
          let sd=null;
          for(let k=0;k<4;k++){ const nm=bn[ix[k]]||'';
            const m=nm.match(/^J_Bip_([LR])_/); if(m && rule.drop.test(nm)){ sd=m[1]; break; } }
          const fb=fbIdx(rule, sd||'L');
          if(fb!==undefined){
            ix[0]=fb; ix[1]=ix[2]=ix[3]=0;
            w[0]=1; w[1]=w[2]=w[3]=0;
            ch=true;
          }
          continue;
        }
        const norm=keepSum>0?1/keepSum:1;
        for(let k=0;k<4;k++) w[k]*=norm;
        ch=true;
      }
      if(!ch) continue;
      si.setXYZW(vi,ix[0],ix[1],ix[2],ix[3]);
      sw.setXYZW(vi,w[0],w[1],w[2],w[3]);
      touched++;
    }
    if(touched){
      sw.needsUpdate=true; si.needsUpdate=true;
      o.geometry._dpWeightsFixed=true;      // v38: идемпотентность при повторном init
      fixed.push(o.name||mname.slice(0,40));
    }
  });
  if(fixed.length) console.log('dpFixClothWeights:', fixed.join(', '));
}

// --- v36: подол худи удлиняется вниз на 2.5 см (геометрия в ПАМЯТИ, файл
// модели не меняется). Постоянное перекрытие со штанами закрывает щель на
// бёдрах при любом махе. Вызывать ПОСЛЕ dpFixClothWeights (правила весов
// работают по исходным y-полосам). Геометрия общая с NPC-клонами — чинит всех.
function dpExtendHem(root){
  const EXT=0.025, Y0=0.624;            // нижняя кромка подола (перечень мешей)
  root.traverse(o=>{
    if(!o.isSkinnedMesh || !o.geometry) return;
    const mats=Array.isArray(o.material)?o.material:[o.material];
    const mname=(mats.map(m=>m.name||'').join(',')+' '+(o.name||''));
    if(mname.indexOf('Tops_01_CLOTH')<0) return;
    if(o.geometry._dpHemExtended) return;   // v38: подол уже удлинён (метка на геометрии)
    const p=o.geometry.attributes.position;
    let n=0;
    for(let i=0;i<p.count;i++){
      const y=p.getY(i);
      if(y<Y0){ p.setY(i, y-EXT); n++; }
      else if(y<Y0+0.02){ p.setY(i, y-EXT*(1-(y-Y0)/0.02)); n++; }  // затухание за 2 см
    }
    if(n){
      p.needsUpdate=true;
      o.geometry.computeVertexNormals();
      console.log('dpExtendHem: вершин', n);
    }
    // v38: метка ставится даже при n=0 — иначе повторный вызов удлинит подол ещё раз
    o.geometry._dpHemExtended=true;
  });
}

// --- единственная точка записи ротации: rest ⊗ delta ---
function dpSet(name){
  const node=DP.bones[name]; if(!node) return null;
  const r=DP.rest[name];
  node.quaternion.copy(r.q);
  return node;
}
function dpMul(node, ax, ang){
  if(ang) node.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(DP_AX[ax], ang));
  return node;
}

// --- проба: смещение дочернего сустава в мире от пробной дельты ---
const _pv0=new THREE.Vector3(), _pv1=new THREE.Vector3();
function dpProbe(name, ax, ang, pre){
  const node=DP.bones[name]; if(!node) return new THREE.Vector3();
  const r=DP.rest[name];
  const child = node.children.find(c=>c.isBone) || node;
  node.updateMatrixWorld(true);
  child.getWorldPosition(_pv0);
  node.quaternion.copy(r.q);
  if(pre) for(const p of pre) dpMul(node, p[0], p[1]);
  dpMul(node, ax, ang);
  node.updateMatrixWorld(true);
  child.getWorldPosition(_pv1);
  node.quaternion.copy(r.q);
  node.updateMatrixWorld(true);
  return _pv1.clone().sub(_pv0);
}

// --- ось скрутки кости: локальная ось, дающая МИНИМАЛЬНОЕ смещение кончика
// (вращение вдоль продольной оси кости почти не уносит кончик) ---
function dpTwistAxis(node, tipName){
  if(!node || !DP.rest[node.name]) return 'y';
  const tip=DP.bones[tipName]; if(!tip) return 'y';
  const r=DP.rest[node.name].q;
  const p0=new THREE.Vector3(), p1=new THREE.Vector3();
  node.updateMatrixWorld(true); tip.getWorldPosition(p0);
  let best='y', bestD=1e9;
  for(const ax of ['x','y','z']){
    node.quaternion.copy(r); dpMul(node, ax, 0.6);
    node.updateMatrixWorld(true); tip.getWorldPosition(p1);
    node.quaternion.copy(r); node.updateMatrixWorld(true);
    const d=p1.distanceTo(p0);
    if(d<bestD){ bestD=d; best=ax; }
  }
  return best;
}

// ================= v40: ЛЕНТЫ-УКРАШЕНИЯ ДЕРЖАТСЯ ЗА СВОЮ НОГУ =================
// ПРИНЦИП (от игрока, 2026-12-11): одежда ЕДИНАЯ деталь — не дробить её на
// части и не делать «юбку» из подола. Эксперимент v39 (пружинные цепи на
// подоле и шнурках) снят: в игре он давал растяжения полигонов на десятки
// метров и болтающиеся между ног ленты. Физика одежды больше не трогается;
// подол худи ведёт себя как цельная одежда (правила весов v35/v38).
// Осталась только ЛЕНТА-УКРАШЕНИЕ (Onepiece_01/02 — по разбору это ремешки на
// задней стороне голеней: 138/144 вершин в полосе Y 0.0-0.2, X ±0.09, Z сзади;
// узелок на груди Y>0.69 весится на Bust — не трогаем). В файле ремешок
// весится 46% на ЛЕВОЙ и 46% на ПРАВОЙ голени сразу — при шаге разрывался
// («болтается между ног»). Перекрашиваем вершины на СВОЮ сторону (знак X
// против стороны кости), по высоте: <0.45 голень, 0.45-0.69 бедро. Жёстко,
// без физики — ремешок сидит на коже ноги.
function dpFixStraps(root){
  root.traverse(o=>{
    if(!o.isSkinnedMesh || !o.geometry || o.geometry._dpStrapSide) return;
    const ms=Array.isArray(o.material)?o.material:[o.material];
    const nm=ms.map(m=>m.name||'').join(',');
    const mo=nm.match(/Onepiece_00_CLOTH_0[12]/);
    if(!mo || !o.skeleton) return;
    const bn=o.skeleton.bones;
    const iL=bn.findIndex(b=>b.name==='J_Bip_L_LowerLeg'),
          iR=bn.findIndex(b=>b.name==='J_Bip_R_LowerLeg'),
          uL=bn.findIndex(b=>b.name==='J_Bip_L_UpperLeg'),
          uR=bn.findIndex(b=>b.name==='J_Bip_R_UpperLeg');
    if(iL<0||iR<0||uL<0||uR<0) return;
    root.updateMatrixWorld(true);
    // какая мировая сторона левая — по rest-позиции голеней (не по конвенции)
    const wx=n=>new THREE.Vector3().setFromMatrixPosition(bn[n].matrixWorld).x;
    const lPlus = wx(iL)>wx(iR);
    const g=o.geometry; g._dpStrapSide=true;    // идемпотентность на геометрии
    const p=g.attributes.position, si=g.attributes.skinIndex, sw=g.attributes.skinWeight;
    let n=0;
    for(let i=0;i<p.count;i++){
      const y=p.getY(i); if(y>=0.69) continue;   // узелок на груди остаётся на Bust
      const L=(p.getX(i)>0)===lPlus;
      const idx = y<0.45 ? (L?iL:iR) : (L?uL:uR);
      si.setXYZW(i,idx,0,0,0); sw.setXYZW(i,1,0,0,0); n++;
    }
    si.needsUpdate=true; sw.needsUpdate=true;
    console.log('dpStraps: перекрашено на свою ногу, вершин', n, mo[0]);
  });
}

// ================= v41: СШИВКА ШВОВ (dpSewSeams) =================
// «Подгонка одежды», как просил игрок: разрыв — это совпадающие вершины
// (расстояние <= 6 мм) разных кусков одежды или разных зон одного куска,
// у которых РАЗНЫЕ веса костей; при шаге половинки шва расходятся и видна
// щель. Лечение — сшить: всем вершинам кластера назначается ОДИН
// усреднённый вес (объединение по всем вершинам кластера). После этого шов
// физически не может разойтись — обе его стороны двигаются как одна.
// Скан файла нашёл 50 таких кластеров: воротник и плечи худи (Y 1.05-1.09),
// стык хвоста с худи и штанами на спине (Y 0.75-0.82), база ушек (1.37-1.41),
// пояс штанов (0.63-0.65), кончики ремешков (0.12).
// Защита: если в объединении встретились ЛЕВАЯ и ПРАВАЯ кости с одним именем
// (бедро+бедро) — обе заменяются на родителя (Hips), иначе получится
// растяжка «между ног» как с лентами. Идемпотентно по геометрии.
function dpSewSeams(root){
  const parts=[];
  root.traverse(o=>{
    if(!o.isSkinnedMesh || !o.geometry || !o.skeleton || o.geometry._dpSewed) return;
    const ms=Array.isArray(o.material)?o.material:[o.material];
    if(ms.map(m=>m.name||'').join(',').indexOf('CLOTH')<0) return;
    parts.push({g:o.geometry, bn:o.skeleton.bones.map(b=>b.name||''),
                pn:o.skeleton.bones.map(b=>(b.parent&&b.parent.name)||'')});
  });
  if(!parts.length) return;
  const bn=parts[0].bn, pn=parts[0].pn;   // скин один на всё тело — порядок общий
  const touched=new Set();
  // 1) все вершины одежды в сетку 8 мм
  const CELL=0.008, EPS=0.006, grid=new Map(), all=[];
  const gk=(x,y,z)=>x+'_'+y+'_'+z;
  parts.forEach((p,pi)=>{
    const pos=p.g.attributes.position;
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i), y=pos.getY(i), z=pos.getZ(i);
      all.push({pi,i,x,y,z});
      const k=gk(Math.round(x/CELL),Math.round(y/CELL),Math.round(z/CELL));
      const l=grid.get(k); if(l) l.push(all.length-1); else grid.set(k,[all.length-1]);
    }
  });
  const sigAt=(pi,i)=>{ const g=parts[pi].g, si=g.attributes.skinIndex, sw=g.attributes.skinWeight;
    const d={};
    for(let k=0;k<4;k++){ const w=sw.array[i*4+k], nm=bn[si.array[i*4+k]];
      if(w>0.02 && nm) d[nm]=(d[nm]||0)+w; }
    return d; };
  const collapseLR=d=>{   // мост «L+R одноимённые кости» -> общий родитель
    for(const nm of Object.keys(d)){
      const m=nm.match(/^J_Bip_([LR])_(.+)$/); if(!m) continue;
      const o2='J_Bip_'+(m[1]==='L'?'R':'L')+'_'+m[2];
      if(d[o2]!==undefined){
        const ki=bn.indexOf(nm), pk=(ki>=0&&pn[ki])||'J_Bip_C_Hips';
        if(bn.indexOf(pk)>=0){ d[pk]=(d[pk]||0)+d[nm]+d[o2]; delete d[nm]; delete d[o2]; }
      }
    }
  };
  const assign=(pi,i,d)=>{ const p=parts[pi];
    let sum=0; for(const k in d) sum+=d[k];
    const ent=Object.keys(d).map(k=>[k,d[k]/sum]).sort((a,b)=>b[1]-a[1]).slice(0,4);
    let s2=0; ent.forEach(e=>s2+=e[1]);
    const si=p.g.attributes.skinIndex, sw=p.g.attributes.skinWeight;
    const ix=ent.map(e=>bn.indexOf(e[0])), wv=ent.map(e=>e[1]/s2);
    si.setXYZW(i, ix[0]||0, ix[1]||0, ix[2]||0, ix[3]||0);
    sw.setXYZW(i, wv[0]||0, wv[1]||0, wv[2]||0, wv[3]||0);
    touched.add(pi);
  };
  // 2) ПЕРВЫМИ добиваем вершины-мосты (L+R на одной вершине — пах штанов):
  //    соседние мосты кластером не ловятся, а менять их после сварки —
  //    значит расходить уже сшитый кластер. Поэтому порядок: мост -> швы.
  let bridges=0;
  for(const p of parts){
    const pi=parts.indexOf(p), si=p.g.attributes.skinIndex, sw=p.g.attributes.skinWeight;
    for(let i=0;i<si.count;i++){
      const d=sigAt(pi,i); let L=0, R=0;
      for(const k in d){ if(k.indexOf('J_Bip_L_')===0) L+=d[k];
        else if(k.indexOf('J_Bip_R_')===0) R+=d[k]; }
      if(!(L>0.1 && R>0.1)) continue;
      collapseLR(d); assign(pi,i,d); bridges++;
    }
  }
  // 3) кластеры совпадающих вершин (eps 6 мм, 27 соседних ячеек)
  const par=new Int32Array(all.length).map((_,i)=>i);
  const find=i=>{ while(par[i]!==i){ par[i]=par[par[i]]; i=par[i]; } return i; };
  const uni=(a,b)=>{ a=find(a); b=find(b); if(a!==b) par[a]=b; };
  for(let vi=0;vi<all.length;vi++){ const v=all[vi];
    const cx=Math.round(v.x/CELL), cy=Math.round(v.y/CELL), cz=Math.round(v.z/CELL);
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
      const l=grid.get(gk(cx+dx,cy+dy,cz+dz)); if(!l) continue;
      for(const id of l){ if(id<=vi) continue; const u=all[id];
        const d2=(u.x-v.x)*(u.x-v.x)+(u.y-v.y)*(u.y-v.y)+(u.z-v.z)*(u.z-v.z);
        if(d2<EPS*EPS) uni(vi,id); } } }
  const cl=new Map();
  for(let i=0;i<all.length;i++){ const r=find(i);
    const l=cl.get(r); if(l) l.push(all[i]); else cl.set(r,[all[i]]); }
  // 4) сварить кластеры с расходящимися весами (веса читаем СВЕЖИЕ, после мостов)
  let seams=0;
  for(const members of cl.values()){
    if(members.length<2) continue;
    const d0=sigAt(members[0].pi, members[0].i);
    let mism=false;
    for(let j=1;j<members.length && !mism;j++){
      const dj=sigAt(members[j].pi, members[j].i);
      for(const k in d0) if(Math.abs((dj[k]||0)-d0[k])>0.15){ mism=true; break; }
      if(!mism) for(const k in dj) if(Math.abs((d0[k]||0)-dj[k])>0.15){ mism=true; break; }
    }
    if(!mism) continue;
    const u={};
    members.forEach(m=>{ const d=sigAt(m.pi,m.i);
      for(const k in d) u[k]=(u[k]||0)+d[k]/members.length; });
    collapseLR(u);
    for(const m of members) assign(m.pi, m.i, u);
    seams++;
  }
  parts.forEach(p=>{ p.g._dpSewed=true; });
  touched.forEach(pi=>{ parts[pi].g.attributes.skinIndex.needsUpdate=true;
    parts[pi].g.attributes.skinWeight.needsUpdate=true; });
  console.log('dpSewSeams: сварено швов', seams, '| мостов убито', bridges);
}

// ---------- v39: ФАБРИКА ПРОЦЕДУРНОЙ АНИМАЦИИ ----------
// Один контроллер для Давины и всех NPC: у каждого инстанса СВОИ кости, rest-кэш,
// фазы походки и физика одежды. Причина v39: NPC ходили mixer-клипом 'andar'
// (замер по GLB: стопа до 85°, бедро 45°) — на пользовательской раскраске весов
// это рвало обувь и штанины; шаг Давины задушен (v34) и цел. Теперь все ходят
// одной процедурой с одними амплитудами. DP — ссылка на «активный» инстанс
// для хелперов dpSet/dpProbe; каждый update/init переключает её на себя.
// v58: защита юкаты Давины (шимп между ног):
// 1) кости J_Sec_*_Skirt* — масштаб принудительно 1 (сбитый масштаб тянет
//    подол в землю), позиция/поводок НЕ трогаются (rest из файла);
// 2) вершины подола с нулевой суммой весов ИЛИ ниже щиколоток (Y<0.08)
//    перепривязываются к ближайшей кости бедра/голени и поднимаются до
//    нижнего края подола (Y=0.14) — острый «шип» исчезает.
function dpFixYukata(root){
  root.traverse(o=>{
    if(!o.isSkinnedMesh || !o.geometry || !o.skeleton) return;
    if(o.geometry._dpYukataFixed) return;
    o.geometry._dpYukataFixed=true;
    // v60: правило действует ТОЛЬКО на юкату (Tops_01_CLOTH_*). Прежний
    // «слепой» подъём Y<0.08 затягивал в подол ступни (Body_00_SKIN, Y от
    // 0.010) и гэту (Shoes_01_CLOTH, Y 0.000..0.067) — ноги оставались
    // босыми, обувь исчезала. Теперь обувь и кожа не трогаются вовсе,
    // а подол юкаты (CLOTH_01, кромка 0.112) чинится как в v58 — «шип»
    // между ног остаётся вылеченным.
    const matsY=Array.isArray(o.material)?o.material:[o.material];
    if(!matsY.some(m=>/Tops_01_CLOTH/.test((m&&m.name)||''))) return;
    const g=o.geometry, p=g.attributes.position,
          si=g.attributes.skinIndex, sw=g.attributes.skinWeight;
    if(!si||!sw) return;
    const bn=o.skeleton.bones.map(b=>b.name||'');
    const iUL=bn.indexOf('J_Bip_L_UpperLeg'), iLL=bn.indexOf('J_Bip_L_LowerLeg'),
          iUR=bn.indexOf('J_Bip_R_UpperLeg'), iLR=bn.indexOf('J_Bip_R_LowerLeg'),
          iH=bn.indexOf('J_Bip_C_Hips');
    if(iUL<0||iLL<0) return;
    let nfix=0;
    for(let i=0;i<p.count;i++){
      const ws=sw.array[i*4]+sw.array[i*4+1]+sw.array[i*4+2]+sw.array[i*4+3];
      const y=p.getY(i);
      if(ws<0.01 || y<0.08){
        const x=p.getX(i);
        let bi=iH;                                   // центр — бедро
        if(x> 0.02) bi=(y>0.30||iLL<0)?iUL:iLL;      // левая половина
        if(x<-0.02) bi=(y>0.30||iLR<0)?iUR:iLR;      // правая половина
        si.array[i*4]=bi; si.array[i*4+1]=si.array[i*4+2]=si.array[i*4+3]=0;
        sw.array[i*4]=1;  sw.array[i*4+1]=sw.array[i*4+2]=sw.array[i*4+3]=0;
        if(y<0.14) p.setY(i, 0.14);
        nfix++;
      }
    }
    if(nfix){
      p.needsUpdate=true; si.needsUpdate=true; sw.needsUpdate=true;
      console.log('dpFixYukata: вершин перепривязано/поднято:', nfix);
    }
  });
}

function makeProcAnim(root, anims){
  const inst={
    on:false, bones:{}, rest:{}, t:0, phase:0, moveBlend:0, runBlend:0, airBlend:0,
    swingL:0, swingR:0, kneeL:0, kneeR:0,
    C:null, hair:[], ears:[], sAng:0, sVel:0, eAngL:0, eVelL:0, eAngR:0, eVelR:0,
    root:null, cloth:null, colliders:null, clothScale:1,
  };
  DP=inst;
  DP.root=root;
  // v38: без глобального флага DP._wfix — идемпотентность на метках геометрии
  // (_dpWeightsFixed/_dpHemExtended). Геометрия у клонов NPC общая с Давиной
  // (clone(true) не копирует BufferGeometry), так что фикс по-прежнему чинит всех.
  // v42: веса и швы ЗАПЕЧЕНЫ прямо в GLB (asset.extras.dpBake=42/43, ставится
  // при загрузке). Рантайм-фиксы весов пропускаем — иначе soften масштабировал
  // бы подол второй раз. v43: dpExtendHem тоже запечён в геометрию файла —
  // тоже под флагом (старые GLB без маркера по-прежнему удлиняются кодом).
  // v51: пер-модельный маркер (root.userData.dpBaked/dpFactory) вместо
  // глобального DPBAKED — рантайм-хирургия больше не зависит от порядка
  // загрузки моделей; фабричные GLB уже несут правильные веса в файле
  const DP_BAKED = (root.userData && (root.userData.dpBaked || root.userData.dpFactory)) || window.DPBAKED;
  if(!DP_BAKED){
    dpFixClothWeights(root);   // v41: правила весов (подол — мягкий градиент)
    dpFixStraps(root);         // v40: ремешки на свою ногу
    dpSewSeams(root);          // v41: СШИВКА разошедшихся швов
    dpExtendHem(root);         // подол вниз 2.5см (после шва: веса уже единые)
  }
  const B=DP.bones;
  B._list=[];
  root.traverse(o=>{ if(o.isBone){ B[o.name]=o; B._list.push(o); } });
  // 1) кеш rest-кватернионов и rest-позиций из ФАЙЛА + сброс к ним
  DP.rest={};
  for(const b of B._list){
    DP.rest[b.name]={ q:b.quaternion.clone(), p:b.position.clone() };
    b.quaternion.copy(DP.rest[b.name].q);
    b.position.copy(DP.rest[b.name].p);
  }
  // v58: кости юбки юкаты — масштаб=1, rest из файла; привязка стороны к
  // своему бедру (UpperLeg) для плавного покадрового ведения
  DP.skirt=[];
  for(const b of B._list){
    if(!/J_Sec_.*Skirt/.test(b.name||'')) continue;
    if(Math.abs(b.scale.x-1)>1e-4||Math.abs(b.scale.y-1)>1e-4||Math.abs(b.scale.z-1)>1e-4){
      console.warn('dpFixYukata: scale сбит -> 1:', b.name, b.scale.x.toFixed(3));
      b.scale.set(1,1,1);
    }
    DP.skirt.push({n:b.name, node:b,
      ul:(DP.rest[b.name].p.x>=0)?'J_Bip_L_UpperLeg':'J_Bip_R_UpperLeg'});
  }
  dpFixYukata(root);
  // 2) пальцы: статический расслабленный курс запекается В rest (кисти в
  //    перчатках торчат из рукавов — T-поза с растопыренными пальцами недопустима).
  //    ПОВЕРХ курса — мягкий дожим Index/Middle/Ring/Little ~13°/13°/10° вдоль
  //    ОСИ самого запечённого курса (ось и знак берём из дельты
  //    track ⊗ fileRest⁻¹): ладонь не выглядит плоской растопыренной лопаткой.
  let curl=0;
  const fileRest={};
  for(const n2 in DP.rest) fileRest[n2]=DP.rest[n2].q.clone();
  const clip=(anims||[]).find(a=>a.name==='parado')||anims[0];
  if(clip){
    for(const tr of clip.tracks){
      const m=tr.name.match(/^(J_Bip_[LR]_(?:Thumb|Index|Middle|Ring|Little)[123])\.quaternion$/);
      if(!m || !DP.rest[m[1]]) continue;
      const v=tr.values;
      // трек константный (курл одинаков во всех ключах) — берём значение
      const q=new THREE.Quaternion(v[0],v[1],v[2],v[3]).normalize();
      DP.rest[m[1]].q.copy(q); curl++;
    }
  }
  const CURL_ADD={'1':9,'2':9,'3':7};   // v34: мягче — «клешня-спазм» уходила
  const _dq=new THREE.Quaternion();
  for(const n2 in DP.rest){
    if(!/(Index|Middle|Ring|Little)[123]$/.test(n2) || !fileRest[n2]) continue;
    // дельта запечённого курса: Δ = fileRest⁻¹ ⊗ track (final = rest ⊗ Δ)
    _dq.copy(fileRest[n2]).invert().multiply(DP.rest[n2].q);
    const w=Math.max(-1,Math.min(1,_dq.w));
    const ang=2*Math.acos(w);
    if(ang<0.02) continue;                       // нет курса — нечего усиливать
    const s2=Math.sqrt(Math.max(1e-9,1-w*w));
    _axv.set(_dq.x/s2,_dq.y/s2,_dq.z/s2);
    const axs=[['x',Math.abs(_axv.x)],['y',Math.abs(_axv.y)],['z',Math.abs(_axv.z)]]
      .sort((a,b)=>b[1]-a[1]);
    const ax=axs[0][0], sg=(Math.sign(_axv[ax])||1);
    const add=(CURL_ADD[n2.slice(-1)]||10)*DP_D;
    DP.rest[n2].q.multiply(new THREE.Quaternion().setFromAxisAngle(DP_AX[ax], sg*add));
    curl++;
  }
  for(const b of B._list){ b.quaternion.copy(DP.rest[b.name].q); }
  root.updateMatrixWorld(true);

  // 3) калибровка осей по мировым направлениям
  const rq=new THREE.Quaternion(); root.getWorldQuaternion(rq);
  const fwd=new THREE.Vector3(0,0,1).applyQuaternion(rq).normalize();
  const up=new THREE.Vector3(0,1,0);
  const sideL=new THREE.Vector3(1,0,0).applyQuaternion(rq).normalize();
  const sideR=sideL.clone().negate();
  const C=DP.C={ fwd, up, sideL, sideR };
  // КАЛИБРОВКА ПЕРСИДНО: у VRM правая сторона зеркальна — знак оси для
  // правой руки/ноги пробируется отдельно (у левой probe: рука вверх вместо вниз)
  for(const side of ['L','R']){
    const ul='J_Bip_'+side+'_UpperLeg', ll='J_Bip_'+side+'_LowerLeg', ft='J_Bip_'+side+'_Foot';
    const ua='J_Bip_'+side+'_UpperArm', la='J_Bip_'+side+'_LowerArm';
    let d;
    d=dpProbe(ul,'x',0.35);
    C['hipSwing'+side]={ax:'x', s:(d.dot(fwd)>=0?1:-1)};   // +угол = мах вперёд
    d=dpProbe(ll,'x',0.35);
    C['knee'+side]={ax:'x', s:(d.dot(fwd)<=0?1:-1)};       // колено только НАЗАД
    d=dpProbe(ft,'x',0.30);
    C['footPitch'+side]={ax:'x', s:(d.dot(up)>=0?1:-1)};   // +угол = носок вверх
    d=dpProbe(ft,'y',0.25);
    C['footYaw'+side]={ax:'y', s:(d.dot(side==='L'?sideL:sideR)>=0?1:-1)}; // наружу
    // рука: ось опускания (max |вниз|) — пробой (этот выбор устойчив)
    const pax=dpProbe(ua,'x',0.5), paz=dpProbe(ua,'z',0.5);
    const hangC=(Math.abs(pax.dot(up))>=Math.abs(paz.dot(up)))
      ? {ax:'x', s:(pax.dot(up)<=0?1:-1)}
      : {ax:'z', s:(paz.dot(up)<=0?1:-1)};
    C['armHang'+side]=hangC;
    C['armSwing'+side]={ax:'x', s:1};   // fallback — переопределяется геометрией
    C['elbow'+side]={ax:'x', s:1};
    // —— мах/локоть/отведение: ГЕОМЕТРИЧЕСКИЕ ОСИ. Пробой «по displaced кончику»
    // у этой модели выбирал ось, близкую к ПРОДОЛЬНОЙ оси кости: ±18° маха
    // уходили в твист (кисть вертится — «спазм»), маха в мире не видно.
    // Вращение dpMul(node,ax,ang) право-мультипликативно: мировая ось = W_rest⊗ax,
    // где W_rest — мировая ориентация узла в rest. Поэтому ось = W_rest⁻¹⊗w_world,
    // раскладывается по доминирующей локальной компоненте + валидация пробой.
    const wp2=(b)=>{ const v=new THREE.Vector3(); b.getWorldPosition(v); return v; };
    const shN=DP.bones[ua], laN2=DP.bones[la], hdN2=DP.bones['J_Bip_'+side+'_Hand'];
    const hangPre=()=>{ shN.quaternion.copy(DP.rest[ua].q);
      dpMul(shN,hangC.ax,hangC.s*72*DP_D);
      laN2.quaternion.copy(DP.rest[la].q); hdN2.quaternion.copy(DP.rest['J_Bip_'+side+'_Hand'].q);
      shN.updateMatrixWorld(true); };
    const geoAxis=(node, wW, out)=>{
      const Wr=node.getWorldQuaternion(new THREE.Quaternion()).invert();
      const wL=wW.clone().applyQuaternion(Wr);
      const axs=[['x',Math.abs(wL.x),Math.sign(wL.x)||1],
                 ['y',Math.abs(wL.y),Math.sign(wL.y)||1],
                 ['z',Math.abs(wL.z),Math.sign(wL.z)||1]].sort((a,b)=>b[1]-a[1]);
      if(axs[0][1]>0.5) out.ax=axs[0][0], out.s=axs[0][2];
      return out;
    };
    // (a) мах: кончик (локоть) должен идти по fwd ⇒ мировая ось w=d×f (w×d=f)
    hangPre();
    const dArmW=wp2(laN2).sub(wp2(shN)).normalize();
    const fA=fwd.clone().addScaledVector(dArmW,-dArmW.dot(fwd));
    if(fA.lengthSq()>1e-6){
      fA.normalize();
      const wW=new THREE.Vector3().crossVectors(dArmW,fA).normalize();
      C['armSwing'+side]=geoAxis(shN,wW,{ax:C['armSwing'+side].ax,s:C['armSwing'+side].s});
    }
    // (b) локоть: кисть идёт по fwd ⇒ ось = (предплечье × fwd⊥)
    const d2W=wp2(hdN2).sub(wp2(laN2)).normalize();
    const fB=fwd.clone().addScaledVector(d2W,-d2W.dot(fwd));
    if(fB.lengthSq()>1e-6){
      fB.normalize();
      const w2W=new THREE.Vector3().crossVectors(d2W,fB).normalize();
      C['elbow'+side]=geoAxis(laN2,w2W,{ax:C['elbow'+side].ax,s:C['elbow'+side].s});
    }
    // (c) отведение: кончик от корпуса к side — мах виден с камеры за спиной
    const sd3=C['side'+side].clone().addScaledVector(dArmW,-dArmW.dot(C['side'+side]));
    if(sd3.lengthSq()>1e-6){
      sd3.normalize();
      const w3W=new THREE.Vector3().crossVectors(dArmW,sd3).normalize();
      C['armAbd'+side]=geoAxis(shN,w3W,{ax:'x',s:1});
    }
    // (d) валидация пробой: целевое смещение кончика должно быть ПОЛОЖИТЕЛЬНЫМ
    const validate=(node,cal,tip,dir,withHang)=>{
      if(!node||!cal) return 0;
      const t0=wp2(tip);
      node.quaternion.copy(DP.rest[node.name].q);
      if(withHang) dpMul(node,hangC.ax,hangC.s*72*DP_D);
      dpMul(node,cal.ax,cal.s*0.5);
      node.updateMatrixWorld(true);
      const dd=wp2(tip).sub(t0).dot(dir);
      node.quaternion.copy(DP.rest[node.name].q); node.updateMatrixWorld(true);
      return dd;
    };
    let vv;
    if(C['armSwing'+side]&&(vv=validate(shN,C['armSwing'+side],laN2,fwd,true))<0)
      C['armSwing'+side].s*=-1;
    if(C['elbow'+side]&&(vv=validate(laN2,C['elbow'+side],hdN2,fwd,false))<0)
      C['elbow'+side].s*=-1;
    if(C['armAbd'+side]&&(vv=validate(shN,C['armAbd'+side],laN2,C['side'+side],true))<0)
      C['armAbd'+side].s*=-1;
    // rest обратно (кадр всё равно перезаписывает)
    shN.quaternion.copy(DP.rest[ua].q);
    laN2.quaternion.copy(DP.rest[la].q);
    hdN2.quaternion.copy(DP.rest['J_Bip_'+side+'_Hand'].q);
    shN.updateMatrixWorld(true);
  }
  // --- кисти/предплечья: ладонь внутрь (к бедру), без скручивания запястья ---
  // Маркер ладони: нормаль плоскости кисти cross(ось предплечья, spread пальцев).
  // Знак — по направлению запечённого курса пальцев (кончики идут к ладони;
  // сам большой палец в этой модели лежит вдоль ладони и маркером быть не может).
  // Разворот: roll вокруг продольной оси — 30% номинала на LowerArm (знак пробой
  // по маркеру ладони), остаток — ТОЧНЫЙ добор на кисти каждый кадр в
  // updateDavinaProc, чтобы махи/бег не выворачивали ладонь наружу.
  const NOM_ROLL=90*DP_D;
  const _tp=new THREE.Vector3(), _fp=new THREE.Vector3();
  for(const side of ['L','R']){
    const ua='J_Bip_'+side+'_UpperArm', la='J_Bip_'+side+'_LowerArm', hd='J_Bip_'+side+'_Hand';
    const uaN=DP.bones[ua], laN=DP.bones[la], hdN=DP.bones[hd];
    const i1=DP.bones['J_Bip_'+side+'_Index1'], i2=DP.bones['J_Bip_'+side+'_Index2'],
          l1=DP.bones['J_Bip_'+side+'_Little1'];
    if(!uaN||!laN||!hdN||!i1||!i2||!l1) continue;
    const wp=(b)=>{ const v=new THREE.Vector3(); b.getWorldPosition(v); return v; };
    // (a) маркер ладони в локальных координатах кисти (в rest)
    i1.updateMatrixWorld(true);
    const faW=wp(hdN).sub(wp(laN)).normalize();          // ось предплечья
    const spW=wp(i1).sub(wp(l1)).normalize();            // к указательному краю
    const nW=new THREE.Vector3().crossVectors(faW,spW).normalize();
    const palmW=nW.clone();
    // VRM T-pose: ОБЕ ладони смотрят вниз (−Y). Кандидат нормали смотрит
    // вверх — это тыльная сторона, разворачиваем. (Тест «куда идёт курс
    // пальцев» ненадёжен: курс запечён от вырожденного референса.)
    if(palmW.y > 0) palmW.negate();
    hdN.updateMatrixWorld(true);
    const qh=hdN.getWorldQuaternion(new THREE.Quaternion());
    const palmLocal=palmW.applyQuaternion(qh.clone().invert()).normalize();
    const axHand=dpTwistAxis(hdN,'J_Bip_'+side+'_Middle3');
    const axLow =dpTwistAxis(laN,'J_Bip_'+side+'_Middle3');
    C['palm'+side]={dir:palmLocal, ax:axHand};
    C['lowRoll'+side]={ax:axLow, ang:0};
    // (b) знак roll предплечья — пробой по маркеру ладони (цель: внутрь к бедру)
    const hangC=C['armHang'+side], elbC=C['elbow'+side];
    const inward=_tp.copy(C['side'+side]).multiplyScalar(-1);
    const palmScore=()=>{
      uaN.updateMatrixWorld(true);
      hdN.getWorldQuaternion(_dpQ1);
      return _fp.copy(palmLocal).applyQuaternion(_dpQ1).normalize().dot(inward);
    };
    const setLow=(sg)=>{
      uaN.quaternion.copy(DP.rest[ua].q); dpMul(uaN,hangC.ax,hangC.s*72*DP_D);
      laN.quaternion.copy(DP.rest[la].q); dpMul(laN,elbC.ax,elbC.s*12*DP_D);
      dpMul(laN,axLow, sg*NOM_ROLL*0.30);
      hdN.quaternion.copy(DP.rest[hd].q);
    };
    setLow(1);  const s1=palmScore();
    setLow(-1); const s2=palmScore();
    C['lowRoll'+side].ang=((s1>=s2)?1:-1)*NOM_ROLL*0.30;
    // rest обратно (кадр всё равно перезаписывает)
    uaN.quaternion.copy(DP.rest[ua].q);
    laN.quaternion.copy(DP.rest[la].q);
    hdN.quaternion.copy(DP.rest[hd].q);
    uaN.updateMatrixWorld(true);
  }
  let d;
  d=dpProbe('J_Bip_C_Spine','x',0.30);
  C.lean={ax:'x', s:(d.dot(fwd)>=0?1:-1)};            // +угол = наклон вперёд
  // волосы/ушки: ось, дающая взмах кончика, — ПЕРСИДНО (пряди зеркальны)
  const hRoot=Object.keys(B).filter(n=>/^J_Sec_Hair1_\d+$/.test(n)).sort();
  DP.hair = hRoot.map(n=>{
    const d1=dpProbe(n,'x',0.3), d2=dpProbe(n,'z',0.3);
    const axC=(Math.abs(d1.dot(fwd))>=Math.abs(d2.dot(fwd)))
      ? {ax:'x', s:(d1.dot(up)>=0?1:-1)}
      : {ax:'z', s:(d2.dot(up)>=0?1:-1)};
    return { chain:[n,
        n.replace(/^J_Sec_Hair1_/,'J_Sec_Hair2_'),
        n.replace(/^J_Sec_Hair1_/,'J_Sec_Hair3_')],
      axC, w:0.75+Math.random()*0.5, ang:0, vel:0 };
  });
  const earRoots=Object.keys(B).filter(n=>/^J_Opt_[LR]_RabbitEar1_01$/.test(n)).sort();
  DP.ears = earRoots.map(n=>{
    const d1=dpProbe(n,'x',0.3), d2=dpProbe(n,'z',0.3);
    const axC=(Math.abs(d1.dot(fwd))>=Math.abs(d2.dot(fwd)))
      ? {ax:'x', s:(d1.dot(up)>=0?1:-1)}
      : {ax:'z', s:(d2.dot(up)>=0?1:-1)};
    return {
      side:n.includes('_L_')?'L':'R',
      chain:[n, n.replace('RabbitEar1_01','RabbitEar2_01'),
               n.replace('RabbitEar1_01','RabbitEar2_end_01')],
      axC, ang:0, vel:0 };
  });
  // 4) polygonOffset -3/-3 + DoubleSide: одежда выигрывает глубину у внутреннего
  //    меша (чёрные полосы не просвечивают), стенки рукавов и подол отрисовываются
  //    изнутри — нет «дыр» на кистях и подоле. Подстроки покрывают оба наряда:
  //    v32 (Tops_01_CLOTH_01/02) и v33 (Tops_01_CLOTH, Onepiece_00_CLOTH_01..03)
  const OFF=['Tops_01_CLOTH','Onepiece_00_CLOTH','Bottoms_01_CLOTH',
             'Shoes_01_CLOTH_01','Shoes_01_CLOTH_02'];
  root.traverse(o=>{
    if(o.isMesh && o.material){
      const mats=Array.isArray(o.material)?o.material:[o.material];
      for(const m of mats){
        if(OFF.some(s=>(m.name||'').indexOf(s)>=0)){
          m.polygonOffset=true; m.polygonOffsetFactor=-3.0; m.polygonOffsetUnits=-3.0;
          m.side=THREE.DoubleSide;
          m.needsUpdate=true;
        }
        if((m.name||'').indexOf('Body_00_SKIN')>=0){
          // внутренний торс — глубже ткани
          m.polygonOffset=true; m.polygonOffsetFactor=2.0; m.polygonOffsetUnits=2.0;
          m.needsUpdate=true;
        }
      }
    }
  });
  DP.on=true;
  DP.t=0; DP.phase=0;

  // ---------- кадр позы: метод инстанса ----------
  // st: moving, run, onGround, vy, spd (темп шага под скорость NPC)
  DP.update=function(dt, st){
    DP=this;                // хелперы dpSet/dpProbe работают с активным инстансом
  if(!DP.on || !DP.bones._list) return;
  DP.t+=dt;
  const C=DP.C;
  // сглаживание состояний
  const wantMove=st.moving?1:0, wantRun=(st.moving&&st.run)?1:0;
  DP.moveBlend+=(wantMove-DP.moveBlend)*Math.min(1,dt*9);
  DP.runBlend+=(wantRun-DP.runBlend)*Math.min(1,dt*7);
  const wantAir=st.onGround?0:1;
  DP.airBlend+=(wantAir-DP.airBlend)*Math.min(1,dt*8);
  const mv=DP.moveBlend, rn=DP.runBlend, air=DP.airBlend;
  if(st.moving && st.onGround) DP.phase += dpLerp(7.2,10.6,rn)*dt;
  const ph=DP.phase, sL=Math.sin(ph), sR=Math.sin(ph+Math.PI);
  const tuck=Math.max(-1,Math.min(1,(st.vy||0)/7.2));
  const gait=mv*(1-air);        // шаговая поза гасится в покое и в воздухе

  // --- 2/3. ноги ---
  // v34: амплитуды снижены против v33 — у пользовательской раскраски весов
  // экстремальные махи открывали щели у бёдер (подол худи) и ботинок
  const hipAmp=dpLerp(19,31,rn)*DP_D*gait;
  DP.swingL=sL*hipAmp; DP.swingR=sR*hipAmp;
  const kneeBase=dpLerp(0,5,rn)*DP_D*gait;
  const kneeAmp=dpLerp(32,50,rn)*DP_D*gait;
  DP.kneeL=kneeBase+kneeAmp*Math.max(0,Math.sin(ph-0.1*Math.PI));
  DP.kneeR=kneeBase+kneeAmp*Math.max(0,Math.sin(ph+Math.PI-0.1*Math.PI));
  const airKnee=dpLerp(15,45,(tuck+1)/2)*DP_D*air;      // в прыжке поджатие
  const airHip=dpLerp(8,22,(tuck+1)/2)*DP_D*air;        // вперёд в поджатии
  const footAmp=dpLerp(9,10,rn)*DP_D*gait;
  const footL=-footAmp*Math.cos(ph) + air*(-8*DP_D*Math.max(0,-tuck));
  const footR=-footAmp*Math.cos(ph+Math.PI) + air*(-8*DP_D*Math.max(0,-tuck));
  const footOut=2.5*DP_D;

  // --- 3. таз, корпус, голова ---
  const bobAmp=dpLerp(0.018,0.032,rn)*(1-air)+0.006*(1-mv);
  const bobHz=air?0:(-bobAmp*Math.cos(2*ph)*mv + 0.006*Math.sin(DP.t*1.4)*(1-mv));
  const bobVel=air?0:(2*bobAmp*Math.sin(2*ph)*dpLerp(7.2,10.6,rn)*mv
                      +0.006*1.4*Math.cos(DP.t*1.4)*(1-mv));
  const hipYaw=3*DP_D*sL*mv*(1-air);
  const lean=mv*dpLerp(3,10,rn)*DP_D + air*(-4*DP_D*tuck*0.5+3*DP_D*Math.max(0,-tuck));
  const twist=-3*DP_D*sL*mv*(1-air);
  const breath=1.5*DP_D*Math.sin(2*Math.PI*DP.t/3.5)*(1-0.5*mv);

  // --- 4. руки ---
  // v34: мах виден с камеры за спиной (отведение 4-6°), локоть сгибается в фазе
  // СВОЕГО маха вперёд (в v33 обе руки сгибались по фазе ПРАВОЙ ноги — правая
  // ломалась в противофазе), лёгкий sway симметричен
  const hang=72*DP_D;
  const armAmp=dpLerp(20,34,rn)*DP_D*gait;
  const abd=dpLerp(4,6,rn)*DP_D;
  const swingL=armAmp*sR + air*(-12*DP_D*tuck+10*DP_D*Math.max(0,-tuck));
  const swingR=armAmp*sL + air*(-12*DP_D*tuck+10*DP_D*Math.max(0,-tuck));
  const idleSway=2.5*DP_D*Math.sin(DP.t*1.1)*(1-mv);
  const elbBase=dpLerp(10,16,rn)*DP_D*(1-air);
  const elbAdd=dpLerp(14,24,rn)*DP_D*gait;
  const elbowL=elbBase+elbAdd*Math.max(0,sR);   // L рука машет вперёд при sR>0
  const elbowR=elbBase+elbAdd*Math.max(0,sL);   // R рука — при sL>0

  // --- запись: rest ⊗ delta ---
  const N=DP.bones;
  let n;
  // таз: позиция = rest + боб; ротация = rest ⊗ yaw
  const hips=dpSet('J_Bip_C_Hips');
  if(hips){ hips.position.copy(DP.rest['J_Bip_C_Hips'].p); hips.position.y+=bobHz;
            dpMul(hips,'y',hipYaw); }
  // ноги (противофаза: L phase, R phase+π) — калибровка персидная
  for(const [side,sw,kn,ft] of [['L',DP.swingL,DP.kneeL,footL],
                                ['R',DP.swingR,DP.kneeR,footR]]){
    n=dpSet('J_Bip_'+side+'_UpperLeg');
    if(n) dpMul(n,C['hipSwing'+side].ax,C['hipSwing'+side].s*(sw+airHip));
    n=dpSet('J_Bip_'+side+'_LowerLeg');
    if(n) dpMul(n,C['knee'+side].ax,C['knee'+side].s*(Math.max(0,kn)+airKnee));
    n=dpSet('J_Bip_'+side+'_Foot');
    if(n){ dpMul(n,C['footPitch'+side].ax,C['footPitch'+side].s*ft);
           dpMul(n,C['footYaw'+side].ax,C['footYaw'+side].s*footOut); }
  }
  // корпус: сплит наклона/скрутки/дыхания — сумма коэффициентов = 1.0
  n=dpSet('J_Bip_C_Spine'); if(n){ dpMul(n,C.lean.ax,C.lean.s*lean*0.40); dpMul(n,'y',twist*0.5); }
  n=dpSet('J_Bip_C_Chest'); if(n){ dpMul(n,C.lean.ax,C.lean.s*lean*0.30); dpMul(n,'y',twist*0.25);
                                   dpMul(n,C.lean.ax,-C.lean.s*breath*0.5); }
  n=dpSet('J_Bip_C_UpperChest'); if(n){ dpMul(n,C.lean.ax,C.lean.s*lean*0.30); dpMul(n,'y',twist*0.25);
                                        dpMul(n,C.lean.ax,-C.lean.s*breath*0.5); }
  // шея/голова: компенсация наклона и скрутки — взгляд вперёд по курсу
  n=dpSet('J_Bip_C_Neck'); if(n){ dpMul(n,C.lean.ax,-C.lean.s*lean*0.45); dpMul(n,'y',-twist*0.7); }
  n=dpSet('J_Bip_C_Head'); if(n){ dpMul(n,C.lean.ax,-C.lean.s*lean*0.55); dpMul(n,'y',-twist*0.5);
                                  dpMul(n,'y',2*DP_D*Math.sin(DP.t*0.53)*(1-mv)); }
  // руки: hang 72° + мах в противофазе ногам (L рука ↔ R нога) + отведение —
  // все оси геометрические, персидная калибровка
  for(const [side,sw,eb] of [['L',swingL,elbowL],['R',swingR,elbowR]]){
    n=dpSet('J_Bip_'+side+'_UpperArm');
    if(n){ dpMul(n,C['armHang'+side].ax,C['armHang'+side].s*hang);
           dpMul(n,C['armSwing'+side].ax,C['armSwing'+side].s*sw);
           if(C['armAbd'+side]) dpMul(n,C['armAbd'+side].ax,C['armAbd'+side].s*abd); }
    n=dpSet('J_Bip_'+side+'_LowerArm');
    if(n){ dpMul(n,C['elbow'+side].ax,C['elbow'+side].s*eb);
           if(C['lowRoll'+side]) dpMul(n,C['lowRoll'+side].ax,C['lowRoll'+side].ang);
           dpMul(n,C['armSwing'+side].ax,C['armSwing'+side].s*idleSway); }
    // кисть: ТОЧНЫЙ разворот ладони внутрь каждый кадр — мах/бег не выворачивают
    n=dpSet('J_Bip_'+side+'_Hand');
    if(n&&C['palm'+side]){
      const P=C['palm'+side];
      const hdN=DP.bones['J_Bip_'+side+'_Hand'];
      const uaN=DP.bones['J_Bip_'+side+'_UpperArm'];
      uaN.updateMatrixWorld(true);
      hdN.getWorldQuaternion(_dpQ1);
      const pw=_dpV1.copy(P.dir).applyQuaternion(_dpQ1).normalize();     // ладонь (мир)
      if(DP.root) DP.root.getWorldQuaternion(_dpQ2);
      _dpQ3.copy(_dpQ2).invert();                                        // мир → root-local
      const pl=_dpV2.copy(pw).applyQuaternion(_dpQ3).normalize();
      const laN2=DP.bones['J_Bip_'+side+'_LowerArm'];
      // ось вращения = мировое направление ЛОКАЛЬНОЙ оси кисти (P.ax):
      // локальная ось может быть направлена встречно оси предплечья —
      // знак угла обязан совпадать с направлением dpMul(P.ax, ang)
      const fa=_dpV5.copy(DP_AX[P.ax]).applyQuaternion(_dpQ1).normalize().applyQuaternion(_dpQ3);
      const tgt=_dpV6.copy(C['side'+side]).multiplyScalar(-1);           // внутрь к бедру
      _dpV7.copy(pl).addScaledVector(fa,-pl.dot(fa));
      _dpV8.copy(tgt).addScaledVector(fa,-tgt.dot(fa));
      const l1=_dpV7.length(), l2=_dpV8.length();
      if(l1>1e-6&&l2>1e-6){
        _dpV7.divideScalar(l1); _dpV8.divideScalar(l2);
        let ang=Math.acos(Math.max(-1,Math.min(1,_dpV7.dot(_dpV8))));
        _dpV9.crossVectors(_dpV7,_dpV8);
        if(_dpV9.dot(fa)<0) ang=-ang;
        dpMul(n,P.ax,ang);
      }
    }
  }
  // плечевые кости (Shoulder) — статичны (rest), плащ держит форму

  // --- 5. вторичная физика: волосы и уши ---
  // цель = запаздывание от вертикальной скорости таза, зажим ±4°
  const tgt=Math.max(-4*DP_D,Math.min(4*DP_D,-bobVel*0.28));
  const hs={ang:DP.sAng, vel:DP.sVel};
  hs.vel+=((tgt-hs.ang)*40 - hs.vel*8)*dt; hs.ang+=hs.vel*dt;
  DP.sAng=hs.ang; DP.sVel=hs.vel;
  for(const h of DP.hair){
    const a=hs.ang*h.w;
    for(let i=0;i<h.chain.length;i++){
      const nm=h.chain[i]; if(!DP.rest[nm]) continue;
      n=dpSet(nm); if(n) dpMul(n,h.axC.ax,h.axC.s*a*(1.0-i*0.35));
    }
  }
  const tgtE=Math.max(-4*DP_D,Math.min(4*DP_D,-bobVel*0.38));
  for(const e of DP.ears){
    e.vel+=((tgtE-e.ang)*44 - e.vel*8)*dt; e.ang+=e.vel*dt;
    for(let i=0;i<e.chain.length;i++){
      const nm=e.chain[i]; if(!DP.rest[nm]) continue;
      n=dpSet(nm); if(n) dpMul(n,e.axC.ax,e.axC.s*e.ang*(1.0-i*0.3));
    }
  }
  // v58: юбка юкаты — плавная привязка к бёдрам: rest ⊗ 25% дельты UpperLeg.
  // Кость юбки больше НИКОГДА не уходит в самостоятельный поворот к земле.
  if(DP.skirt && DP.skirt.length){
    const idq=new THREE.Quaternion();
    for(const s of DP.skirt){
      const ulN=DP.bones[s.ul], rul=DP.rest[s.ul], rs=DP.rest[s.n];
      if(!ulN||!rul||!rs) continue;
      const delta=ulN.quaternion.clone().multiply(rul.q.clone().invert());
      const q=rs.q.clone().multiply(idq.clone().slerp(delta, 0.25));
      s.node.quaternion.copy(q);
    }
  }
  };
  return DP;
}

// ---------- совместимость со старыми точками вызова ----------
// core.js: initDavinaProc при сборке Давины + updateDavinaProc каждый кадр.
// city.js: makeProcAnim прямо на клоне NPC — своя походка и своя физика одежды.
// ВАЖНО: у игрока СВОЯ ссылка (DP_PLAYER), иначе после NPC-инстансов глобальный
// DP оставался на последнем NPC и игрок пропускал обновление (нашли бисекцией).
let DP_PLAYER=null;
function initDavinaProc(root, anims){ DP_PLAYER=makeProcAnim(root, anims); DP=DP_PLAYER; return DP_PLAYER; }
function updateDavinaProc(dt, st){ if(DP_PLAYER && DP_PLAYER.update) DP_PLAYER.update(dt, st); }
