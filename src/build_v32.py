#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Сборка DAVINA QUEST 2 v39 — РОЖДЕСТВЕНСКАЯ ИСТОРИЯ, M1.
Два режима вывода:
  1) dist/davina-quest-2-v39.html — самодостаточный билд (three.js, GLTFLoader,
     base64 GLB персонажей и модули зашиты внутрь; работает офлайн с file://);
  2) index.html (корень репозитория) — Pages-режим: ТОНКИЙ вход (~5 КБ),
     который грузит three.min.js/GLTFLoader/core.js/city.js/davina_proc.js
     из src/ и модели (assets/davina_v2.glb, src/assets_trees/*.glb) прямо из
     репозитория — файлы там уже есть и сверены побайтово с локальными по
     git blob SHA. Это позволяет обновлять игру на GitHub Pages маленькими
     коммитами через API (13 МБ билд через contents API не положить).
v39 — «чистая переработка анимации людей» (разбор GLB скриптами
scripts/dq2_analyze_glb.py и scripts/dq2_analyze_anims.py):
1) Причина «взрыва обуви у NPC» найдена: NPC ходили mixer-клипом 'andar'
   (стопа до 85°, бедро 45°) — на пользовательской раскраске весов это рвало
   обувь/штанины. У Давины шаг задушен (v34). Теперь ВСЕ ходят процедурой:
   davina_proc.js переписан на фабрику makeProcAnim — у каждого NPC свой
   инстанс (кости/rest/фазы), mixer у NPC снят совсем.
2) Причина «лент между ног» найдена: правило v36/v38 пинило Onepiece_01/02
   к груди, а это ПОДВЯЗКИ на ногах + бантики на груди — их исходные веса
   корректны. Правило удалено, веса файла не трогаются.
3) Алиасы старых GLB (lu/bento/ines/multidao) убраны — все 12 NPC k:'davina'.
v37: NPC читаются как РАЗНЫЕ люди — точный цвет волос/бровей, мужчины/старик
без платья, вязаные шапки с помпоном, трость старика; dist — davina-quest-2."""
import base64, json, os, sys

BASE = "/home/z/my-project/scripts/v32"
PEOPLE = "/home/z/my-project/scripts/assets/people"
TREES = "/home/z/my-project/scripts/v32/assets_trees"
OUT = "/home/z/my-project/download/void-rift/dist/davina-quest-2-v39.html"
OUT_PAGES = "/home/z/my-project/download/github-upload/index.html"  # Pages-режим: тонкий вход репозитория

ASSETS = {
    # v35: единственная модель человека — Давина; NPC — её перекрашенные клоны
    "davina":       f"{BASE}/assets_people/davina_v2.glb",   # модель игрока (Blender-сборка пользователя, без сжатия)
}
# зимние уличные деревья + зелёные пайны для ёлок (Quaternius Ultimate Nature, CC0)
for _t in ("PineTree_Snow_1", "PineTree_Snow_2", "PineTree_Snow_3",
           "CommonTree_Snow_1", "BirchTree_Snow_1",
           "PineTree_1", "PineTree_2", "PineTree_3"):
    ASSETS[_t] = f"{TREES}/{_t}.glb"
# загородные деревья: одномеши с вершинными цветами (merge_country_trees.py)
for _t in ("country_1", "country_2", "country_3", "country_4"):
    ASSETS[_t] = f"{TREES}/{_t}.glb"

def read(p):
    with open(p, "r", encoding="utf-8") as f: return f.read()

def b64(p):
    with open(p, "rb") as f: return base64.b64encode(f.read()).decode()

def main():
    tpl = read(f"{BASE}/akihabara_source.html")
    assets = {k: "data:model/gltf-binary;base64," + b64(v) for k, v in ASSETS.items()}
    size_mb = sum(len(v) for v in assets.values()) / 1e6
    print(f"assets: {size_mb:.1f} MB base64")

    out = (tpl
        .replace("/*__THREE_MIN__*/", read(f"{BASE}/three.min.js"))
        .replace("/*__GLTF_LOADER__*/", read(f"{BASE}/GLTFLoader.js"))
        .replace("/*__DAVINA_PROC__*/", read(f"{BASE}/davina_proc.js"))
        .replace("/*__ASSETS__*/", "const ASSET_B64=" + json.dumps(assets) + ";")
        .replace("/*__CORE__*/", read(f"{BASE}/core.js"))
        .replace("/*__CITY__*/", read(f"{BASE}/city.js")))

    # проверка: все плейсхолдеры заменены
    for ph in ("__THREE_MIN__", "__GLTF_LOADER__", "__DAVINA_PROC__", "__ASSETS__", "__CORE__", "__CITY__"):
        if ph in out:
            print(f"FAIL: placeholder {ph} не заменён"); sys.exit(1)

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f: f.write(out)
    print(f"OK -> {OUT}  ({os.path.getsize(OUT)/1e6:.1f} MB)")

    # ---------- Pages-режим (v39): тонкий корневой index.html ----------
    # Модели НЕ зашиты: index.html грузит их прямо из репозитория —
    #   assets/davina_v2.glb и src/assets_trees/*.glb (файлы там уже есть,
    #   побайтово сверены с локальными по git blob SHA). Это позволяет
    #   обновлять игру на GitHub Pages маленькими коммитами через API.
    urls = {"davina": "assets/davina_v2.glb"}
    for _t in ASSETS:
        if _t != "davina":
            urls[_t] = f"src/assets_trees/{_t}.glb"
    pages = (tpl
        .replace('<script>/*__THREE_MIN__*/</script>',  '<script src="src/three.min.js"></script>')
        .replace('<script>/*__GLTF_LOADER__*/</script>','<script src="src/GLTFLoader.js"></script>')
        .replace('<script>/*__ASSETS__*/</script>',     '<script>const ASSET_URLS=' + json.dumps(urls) + ';</script>')
        .replace('<script>/*__CORE__*/</script>',       '<script src="src/core.js"></script>')
        .replace('<script>/*__DAVINA_PROC__*/</script>','<script src="src/davina_proc.js"></script>')
        .replace('<script>/*__CITY__*/</script>',       '<script src="src/city.js"></script>'))
    for ph in ("__THREE_MIN__", "__GLTF_LOADER__", "__DAVINA_PROC__", "__ASSETS__", "__CORE__", "__CITY__"):
        if ph in pages:
            print(f"FAIL: pages placeholder {ph} не заменён"); sys.exit(1)
    os.makedirs(os.path.dirname(OUT_PAGES), exist_ok=True)
    with open(OUT_PAGES, "w", encoding="utf-8") as f: f.write(pages)
    print(f"OK -> {OUT_PAGES}  ({os.path.getsize(OUT_PAGES)/1e3:.1f} KB, Pages-режим)")

if __name__ == "__main__":
    main()
