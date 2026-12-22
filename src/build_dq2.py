#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Сборка DAVINA QUEST 2 — РОЖДЕСТВЕНСКАЯ ИСТОРИЯ, M1.
v42 — АРХИТЕКТУРА: ТЯЖЁЛЫЕ АССЕТЫ — ОТДЕЛЬНЫМИ ФАЙЛАМИ (просьба игрока:
«модель получилась тяжёлой поэтому она осталась отдельно; зачем опять
делать всё одним файлом — это только лагов добавляет»):
  - НИКАКИХ base64 в HTML: модель Давины и все деревья лежат файлами в
    assets/ рядом с index.html; игра грузит их по HTTP (dpLoadGLB в core.js).
  - HTML = только код (three + GLTFLoader + модули), ~3 MB вместо 13.7 MB:
    браузер не держит в памяти гигантскую строку и не декодирует её atob-ом.
  - Модель davina_v2.glb — ИСПРАВЛЕННАЯ (веса сшиты прямо в файле скриптом
    bake_model_v42.py, маркер asset.extras.dpBake=42; рантайм-фиксы весов
    в davina_proc.js пропускаются). Тот же файл лежит в репо — «модель на
    гитхабе» исправлена сама по себе.
  - Будущие разные NPC: положить GLB в assets/ + добавить строку в
    DQ_ASSETS (сборка) и PERSONA_KEYS (core.js) — код сам подхватит.
  - Запуск: через launcher.py / start.bat (локальный HTTP-сервер);
    открытие index.html двойным кликом (file://) больше не работает —
    браузер блокирует подгрузку файлов с file://.

История: v33 модель из Blender; v34 оси рук; v35 веса одежды; v36 правила v2,
NPC-варианты; v37 разные люди; v38 proc-фабрика; v39 физика (снята); v40
«одежда едина» + ленты на свою ногу; v41 сшивка швов dpSewSeams + мягкий
градиент подола; v41 — всё это теперь ЗАПЕЧЕНО в GLB (v42)."""
import hashlib, json, os, shutil, sys

BASE = "/home/z/my-project/scripts/game"
TREES = f"{BASE}/assets_trees"
DAVINA = f"{BASE}/assets_people/davina_v4.glb"   # v56: VRoid v4 КАК ЕСТЬ — цельное кимоно/юката, без redress (имя файла = версия: сброс кэша браузера)

# куда кладём сборку: снапшот версии, корень «гитхаб»-репо, локальная папка игры
LOCS = [
    "/home/z/my-project/download/void-rift/dist/davina-quest-2-v43",
    "/home/z/my-project/download/github-upload",
    "/home/z/my-project/download/void-rift/game",
]

# манифест ассетов: имя -> файл-источник; в HTML попадает как assets/...
ASSETS = {
    "davina": DAVINA,  # игрок (NPC на своих моделях), веса сшиты в файле
    # v45: фабрика персонажей — процедурные модели на скелете Давины
    "npc_tatsumi": "/home/z/my-project/scripts/charfactory_out/npc_tatsumi.glb",
    "npc_gaku": "/home/z/my-project/scripts/charfactory_out/npc_gaku.glb",
    "npc_saori": "/home/z/my-project/scripts/charfactory_out/npc_saori.glb",
    # v46: призрак Маруямы, клерк Томо, Мина, Дзюн, дети Цуба/Мио —
    # NPC больше не клоны Давины, у каждого своё тело/причёска/одежда
    "npc_maruyama": "/home/z/my-project/scripts/charfactory_out/npc_maruyama.glb",
    "npc_tomo": "/home/z/my-project/scripts/charfactory_out/npc_tomo.glb",
    "npc_mina": "/home/z/my-project/scripts/charfactory_out/npc_mina.glb",
    "npc_jun": "/home/z/my-project/scripts/charfactory_out/npc_jun.glb",
    "npc_tsuba": "/home/z/my-project/scripts/charfactory_out/npc_tsuba.glb",
    "npc_mio": "/home/z/my-project/scripts/charfactory_out/npc_mio.glb",
    # v57: дюжина жителей — Кэнджи (пальто 0.52), Рэй (пальто 0.65), Дайти (куртка 0.78)
    "npc_kenji": "/home/z/my-project/scripts/charfactory_out/npc_kenji.glb",
    "npc_rei": "/home/z/my-project/scripts/charfactory_out/npc_rei.glb",
    "npc_daichi": "/home/z/my-project/scripts/charfactory_out/npc_daichi.glb",
}
for _t in ("PineTree_Snow_1", "PineTree_Snow_2", "PineTree_Snow_3",
           "CommonTree_Snow_1", "BirchTree_Snow_1",
           "PineTree_1", "PineTree_2", "PineTree_3",
           "country_1", "country_2", "country_3", "country_4"):
    ASSETS[_t] = f"{TREES}/{_t}.glb"

# v63: аниме-плакаты лавки Маруямы (city.js грузит их TextureLoader'ом) —
# копируются рядом с GLB в assets/posters/ каждой сборки
POSTERS = [f"{BASE}/assets/posters/{n}" for n in
           ("poster_1.jpg", "poster_2.png", "poster_3.png",
            "poster_4.png", "poster_5.jpg", "poster_6.png")]

def asset_rel(name):
    # davina и фабричные NPC — в корне assets/, деревья — в nature/
    if name == "davina":
        return "assets/davina_v4.glb"
    if name.startswith("npc_"):
        return f"assets/{name}.glb"
    return f"assets/nature/{name}.glb"

def read(p):
    with open(p, "r", encoding="utf-8") as f: return f.read()

def md5(p):
    with open(p, "rb") as f: return hashlib.md5(f.read()).hexdigest()

def main():
    tpl = read(f"{BASE}/akihabara_source.html")
    manifest = {k: asset_rel(k) for k in ASSETS}

    out = (tpl
        .replace("/*__THREE_MIN__*/", read(f"{BASE}/three.min.js"))
        .replace("/*__GLTF_LOADER__*/", read(f"{BASE}/GLTFLoader.js"))
        .replace("/*__DAVINA_PROC__*/", read(f"{BASE}/davina_proc.js"))
        .replace("/*__ASSETS__*/", "const DQ_ASSETS=" + json.dumps(manifest, indent=1) + ";")
        .replace("/*__CORE__*/", read(f"{BASE}/core.js"))
        .replace("/*__CITY__*/", read(f"{BASE}/city.js")))

    for ph in ("__THREE_MIN__", "__GLTF_LOADER__", "__DAVINA_PROC__", "__ASSETS__", "__CORE__", "__CITY__"):
        if ph in out:
            print(f"FAIL: placeholder {ph} не заменён"); sys.exit(1)
    if "ASSET_B64" in out or "base64," in out.split("</script>")[0]:
        print("ВНИМАНИЕ: в HTML остался base64-ассет")

    html_md5 = hashlib.md5(out.encode("utf-8")).hexdigest()
    for loc in LOCS:
        os.makedirs(loc, exist_ok=True)
        with open(f"{loc}/index.html", "w", encoding="utf-8") as f: f.write(out)
        for name, src in ASSETS.items():
            dst = os.path.join(loc, asset_rel(name))
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            shutil.copyfile(src, dst)
        for ps in POSTERS:
            pdst = os.path.join(loc, "assets/posters", os.path.basename(ps))
            os.makedirs(os.path.dirname(pdst), exist_ok=True)
            shutil.copyfile(ps, pdst)
        print(f"{loc}: index.html {len(out)/1e6:.2f} MB (md5 {html_md5[:10]}), "
              f"ассетов {len(ASSETS)}+плакатов {len(POSTERS)}, davina md5 {md5(os.path.join(loc, asset_rel('davina')))[:10]}")

    total = os.path.getsize(DAVINA) + sum(os.path.getsize(v) for k, v in ASSETS.items() if k != "davina")
    print(f"модели файлами: {total/1e6:.1f} MB (в HTML их больше нет)")
    print("OK: v43 собрана — index.html + assets/ в 3 местах")

if __name__ == "__main__":
    main()
