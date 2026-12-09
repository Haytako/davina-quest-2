#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Сборка DAVINA QUEST 2 v36 — РОЖДЕСТВЕНСКАЯ ИСТОРИЯ, M1.
Инлайнит three.min.js, GLTFLoader, base64 GLB-персонажей и модули (core/city)
в один самодостаточный HTML, работающий с file:// без сети.
v33: модель Давины davina_v2.glb — сборка пользователя из Blender без сжатия
(текстуры в оригинале, Body заскинён, одежда doubleSided) + ретаргет 4 клипов.
v34: геометрические оси рук, махи/локти в фазе своего маха.
v35: веса одежды на стыках (подол худи / штанины) правятся в памяти при
загрузке (dpFixClothWeights); все NPC — аниме-варианты модели Давины
(перекраска материалов + рост по возрасту + без ушек/хвоста), старые
GLB lu/bento/ines/multidao из сборки убраны.
v36: правила весов v2 (завязки худи → грудь; пояс штанов → таз; v35 правил
не те меши — Onepiece оказался завязками); «атака клонов» снята: у каждого
из 12 NPC свой пресет — мужской силуэт (плоская грудь, широкие плечи,
короткая стрижка без HairBack), сутулость старика, чиби-головы детей,
свой цвет волос/глаз/одежды; розовое — только у Давины."""
import base64, json, os, sys

BASE = "/home/z/my-project/scripts/v32"
PEOPLE = "/home/z/my-project/scripts/assets/people"
TREES = "/home/z/my-project/scripts/v32/assets_trees"
OUT = "/home/z/my-project/download/void-rift/dist/void-rift-v36.html"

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

if __name__ == "__main__":
    main()
