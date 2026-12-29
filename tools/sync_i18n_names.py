"""Sync pinned Arknights EN / JA / zh-TW operator names, server availability, and UI packs.

Reads gallery/catalog.json and tools/i18n_ui.json, then aligns official operator names,
outfit titles, outfit brand lines, and unreleased operator/skin lists from a pinned commit
of ArknightsAssets/ArknightsGamedata (en, jp, tw servers).

Each generated gallery/i18n/<lang>.json bundles:
  - ui: localized interface strings, 26 color hints, sample titles, classes, stages, skin types
  - ops / skins: official localized operator and outfit names
  - unreleasedOps / unreleasedSkins: catalog IDs/keys not yet live on that server

Usage:
  python3 tools/sync_i18n_names.py             # fetch pinned upstream tables and write gallery/i18n/*.json
  python3 tools/sync_i18n_names.py --rebuild-ui # update ui section from tools/i18n_ui.json offline
  python3 tools/sync_i18n_names.py --check     # offline validation for CI (no network)
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path
import sys
import time
from urllib.request import Request, urlopen

ROOT = Path(__file__).resolve().parents[1]
CATALOG = ROOT / "gallery" / "catalog.json"
UI_SRC = ROOT / "tools" / "i18n_ui.json"
OUT_DIR = ROOT / "gallery" / "i18n"

REPO = "ArknightsAssets/ArknightsGamedata"
COMMIT = "e8da5de2b4534c13faa4f69a8785fc62ad2dfda9"
SOURCE_TAG = f"{REPO}@{COMMIT[:12]}"
SERVER_MAP = {
    "en": "en",
    "ja": "jp",
    "zh-TW": "tw",
}
JOBS_I18N = {
    "en": {
        "先锋": "Vanguard",
        "近卫": "Guard",
        "重装": "Defender",
        "狙击": "Sniper",
        "术师": "Caster",
        "医疗": "Medic",
        "辅助": "Supporter",
        "特种": "Specialist",
    },
    "ja": {
        "先锋": "先鋒",
        "近卫": "前衛",
        "重装": "重装",
        "狙击": "狙撃",
        "术师": "術師",
        "医疗": "医療",
        "辅助": "補助",
        "特种": "特殊",
    },
    "zh-TW": {
        "先锋": "先鋒",
        "近卫": "近衛",
        "重装": "重裝",
        "狙击": "狙擊",
        "术师": "術師",
        "医疗": "醫療",
        "辅助": "輔助",
        "特种": "特種",
    },
}
SPECIAL_SUFFIX = {
    "en": " · Special",
    "ja": " · 特別版",
    "zh-TW": " · 特別版",
}
MAX_BYTES = 256 * 1024
REQUIRED_TOP_KEYS = {"lang", "source", "ops", "skins", "unreleasedOps", "unreleasedSkins", "ui"}
REQUIRED_UI_KEYS = {"str", "hints", "samples", "jobs", "stages", "types"}


def fetch_json(server: str, filename: str) -> dict:
    url = f"https://raw.githubusercontent.com/{REPO}/{COMMIT}/{server}/gamedata/excel/{filename}"
    for attempt in range(3):
        try:
            req = Request(url, headers={"User-Agent": "Terra-Palette-i18n-sync"})
            with urlopen(req, timeout=30) as resp:
                raw = resp.read(64 * 1024 * 1024)
            return json.loads(raw.decode("utf-8-sig"))
        except Exception:
            if attempt == 2:
                raise
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch {url}")


def normalize_key(portrait_id: str, special: bool = False) -> str:
    stem = portrait_id + ("_sp" if special else "")
    return stem.replace("#", "-").replace("+", "plus")


def build_lang(catalog: dict, ui_pack: dict, lang: str, server: str) -> tuple[dict, dict]:
    chars = fetch_json(server, "character_table.json")
    skins_raw = fetch_json(server, "skin_table.json").get("charSkins", {})

    # Track ALL present skin keys on this server (base, elite, and outfits) + outfit names.
    present_skins: set[str] = set()
    skin_lookup: dict[str, tuple[str, str]] = {}
    for skin in skins_raw.values():
        portrait = skin.get("portraitId") or ""
        if not portrait:
            continue
        k_norm = normalize_key(portrait, False)
        present_skins.add(k_norm)
        has_sp = bool(skin.get("spIllustId"))
        if has_sp:
            present_skins.add(normalize_key(portrait, True))
        display = skin.get("displaySkin") or {}
        name = (display.get("skinName") or "").strip()
        group = (display.get("skinGroupName") or "").strip()
        if name:
            skin_lookup[k_norm] = (name, group)
            if has_sp:
                skin_lookup[normalize_key(portrait, True)] = (name, group)

    ops_out: dict[str, str] = {}
    skins_out: dict[str, list[str]] = {}
    unreleased_ops: list[str] = []
    unreleased_skins: list[str] = []
    stats = {
        "ops_total": 0,
        "ops_matched": 0,
        "ops_stored": 0,
        "outfits_total": 0,
        "outfits_matched": 0,
        "outfits_stored": 0,
    }

    job_map = JOBS_I18N[lang]
    sp_suffix = SPECIAL_SUFFIX[lang]

    for op in catalog["operators"]:
        stats["ops_total"] += 1
        oid = op["id"]
        entry = chars.get(oid)
        op_live = bool(entry and not entry.get("isNotObtainable") and isinstance(entry.get("name"), str) and entry["name"].strip())
        if not op_live:
            unreleased_ops.append(oid)
            continue

        stats["ops_matched"] += 1
        loc_name = entry["name"].strip()
        fallback = op["en"] if lang == "en" else (op["n"] if lang == "zh-TW" else "")
        if loc_name != fallback:
            ops_out[oid] = loc_name
            stats["ops_stored"] += 1

        for skin in op["skins"]:
            key = skin["key"]
            if key not in present_skins:
                unreleased_skins.append(key)
                continue
            if skin.get("type") != "时装":
                continue
            stats["outfits_total"] += 1
            hit = skin_lookup.get(key)
            if not hit:
                continue
            stats["outfits_matched"] += 1
            title, line = hit
            job = skin.get("job")
            if job and job in job_map:
                title = f"{job_map[job]} · {title}"
            if key.endswith("_sp"):
                title = title + sp_suffix
            if lang == "zh-TW" and title == skin["title"] and (not line or line == skin["line"]):
                continue
            row = [title, line] if line else [title]
            skins_out[key] = row
            stats["outfits_stored"] += 1

    payload = {
        "lang": lang,
        "source": SOURCE_TAG,
        "ops": dict(sorted(ops_out.items())),
        "skins": dict(sorted(skins_out.items())),
        "unreleasedOps": sorted(unreleased_ops),
        "unreleasedSkins": sorted(unreleased_skins),
        "ui": ui_pack,
    }
    return payload, stats


def check_files(catalog: dict, ui_all: dict) -> None:
    op_ids = {op["id"] for op in catalog["operators"]}
    outfit_keys = {s["key"] for op in catalog["operators"] for s in op["skins"] if s.get("type") == "时装"}
    all_keys = {s["key"] for op in catalog["operators"] for s in op["skins"]}
    problems: list[str] = []

    for lang in SERVER_MAP:
        path = OUT_DIR / f"{lang}.json"
        if not path.is_file():
            problems.append(f"Missing translation file: {path.relative_to(ROOT).as_posix()}")
            continue
        raw = path.read_bytes()
        if len(raw) > MAX_BYTES:
            problems.append(f"Oversized translation file ({len(raw)} bytes): {path.name}")
            continue
        data = json.loads(raw.decode("utf-8"))
        if set(data.keys()) != REQUIRED_TOP_KEYS:
            problems.append(f"Unexpected keys in {path.name}: {sorted(data.keys())}")
            continue
        if data["lang"] != lang:
            problems.append(f"Language mismatch in {path.name}: {data['lang']}")
        if not isinstance(data["source"], str) or not data["source"].strip():
            problems.append(f"Missing source tag in {path.name}")
        ops = data["ops"]
        skins = data["skins"]
        u_ops = data["unreleasedOps"]
        u_skins = data["unreleasedSkins"]
        ui = data["ui"]
        if not (isinstance(ops, dict) and isinstance(skins, dict) and isinstance(u_ops, list) and isinstance(u_skins, list) and isinstance(ui, dict)):
            problems.append(f"Invalid container types in {path.name}")
            continue
        if set(ui.keys()) != REQUIRED_UI_KEYS:
            problems.append(f"Invalid ui keys in {path.name}: {sorted(ui.keys())}")
        if ui != ui_all.get(lang):
            problems.append(f"Stale ui bundle in {path.name}; run tools/sync_i18n_names.py --rebuild-ui")
        for oid, name in ops.items():
            if oid not in op_ids:
                problems.append(f"Unknown operator id {oid} in {path.name}")
            if not isinstance(name, str) or not name.strip():
                problems.append(f"Empty operator name for {oid} in {path.name}")
        for skey, val in skins.items():
            if skey not in all_keys:
                problems.append(f"Unknown skin key {skey} in {path.name}")
            if not isinstance(val, list) or not (1 <= len(val) <= 2):
                problems.append(f"Invalid skin tuple for {skey} in {path.name}")
                continue
            if not isinstance(val[0], str) or not val[0].strip():
                problems.append(f"Empty skin title for {skey} in {path.name}")
            if len(val) == 2 and (not isinstance(val[1], str) or not val[1].strip()):
                problems.append(f"Empty skin line for {skey} in {path.name}")
        for oid in u_ops:
            if oid not in op_ids:
                problems.append(f"Unknown unreleased op {oid} in {path.name}")
        for skey in u_skins:
            if skey not in all_keys:
                problems.append(f"Unknown unreleased skin {skey} in {path.name}")
        if len(u_ops) != len(set(u_ops)) or len(u_skins) != len(set(u_skins)):
            problems.append(f"Duplicate entries in unreleased lists of {path.name}")
        print(
            f"OK {path.relative_to(ROOT).as_posix()} | {len(raw):,} B | "
            f"ops: {len(op_ids)-len(u_ops)}/{len(op_ids)} (unreleased {len(u_ops)}) | "
            f"unreleased skins (live ops): {len(u_skins)} | outfits stored: {len(skins)}/{len(outfit_keys)}"
        )

    if problems:
        raise ValueError("\n".join(problems))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--check", action="store_true", help="Validate committed gallery/i18n/*.json offline")
    mode.add_argument("--rebuild-ui", action="store_true", help="Refresh embedded UI strings from tools/i18n_ui.json offline")
    args = parser.parse_args()

    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    ui_all = json.loads(UI_SRC.read_text(encoding="utf-8"))
    if args.check:
        check_files(catalog, ui_all)
        return

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if args.rebuild_ui:
        for lang in SERVER_MAP:
            out = OUT_DIR / f"{lang}.json"
            data = json.loads(out.read_text(encoding="utf-8"))
            data["ui"] = ui_all[lang]
            encoded = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8") + b"\n"
            out.write_bytes(encoded)
        check_files(catalog, ui_all)
        return

    for lang, server in SERVER_MAP.items():
        print(f"Fetching {lang} ({server}) from {SOURCE_TAG}...", flush=True)
        payload, st = build_lang(catalog, ui_all[lang], lang, server)
        encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8") + b"\n"
        out = OUT_DIR / f"{lang}.json"
        out.write_bytes(encoded)
        print(
            f"Wrote {out.relative_to(ROOT).as_posix()} ({len(encoded):,} B) | "
            f"live ops {st['ops_matched']}/{st['ops_total']} (unreleased {len(payload['unreleasedOps'])}) | "
            f"unreleased skins {len(payload['unreleasedSkins'])}"
        )
    check_files(catalog, ui_all)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        sys.exit(f"STOP | {exc}")
