"""Sync pinned Arknights EN / JA / zh-TW operator and outfit names for on-demand loading.

Reads gallery/catalog.json and aligns official operator names, outfit titles, and
outfit brand lines from a pinned commit of ArknightsAssets/ArknightsGamedata
(en, jp, tw servers). Unreleased operators or outfits on a server are omitted so
the browser cleanly falls back to catalog.json (op.en / Chinese title).

Usage:
  python3 tools/sync_i18n_names.py          # fetch pinned upstream tables and write gallery/i18n/*.json
  python3 tools/sync_i18n_names.py --check  # offline validation for CI (no network)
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


def build_lang(catalog: dict, lang: str, server: str) -> tuple[dict, dict]:
    chars = fetch_json(server, "character_table.json")
    skins_raw = fetch_json(server, "skin_table.json").get("charSkins", {})

    # Map normalized skin key -> (skinName, skinGroupName)
    skin_lookup: dict[str, tuple[str, str]] = {}
    for skin in skins_raw.values():
        portrait = skin.get("portraitId") or ""
        display = skin.get("displaySkin") or {}
        name = (display.get("skinName") or "").strip()
        group = (display.get("skinGroupName") or "").strip()
        if not portrait or not name:
            continue
        skin_lookup[normalize_key(portrait, False)] = (name, group)
        if skin.get("spIllustId"):
            skin_lookup[normalize_key(portrait, True)] = (name, group)

    ops_out: dict[str, str] = {}
    skins_out: dict[str, list[str]] = {}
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
        if entry and isinstance(entry.get("name"), str) and entry["name"].strip():
            stats["ops_matched"] += 1
            loc_name = entry["name"].strip()
            # Keep compact: omit only when identical to runtime fallback (op.en for EN, op.n for zh-TW).
            fallback = op["en"] if lang == "en" else (op["n"] if lang == "zh-TW" else "")
            if loc_name != fallback:
                ops_out[oid] = loc_name
                stats["ops_stored"] += 1

        for skin in op["skins"]:
            if skin.get("type") != "时装":
                continue
            stats["outfits_total"] += 1
            key = skin["key"]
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
            # For zh-TW, omit only when both title and line are byte-identical to CN.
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
    }
    return payload, stats


def check_files(catalog: dict) -> None:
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
        if set(data.keys()) != {"lang", "source", "ops", "skins"}:
            problems.append(f"Unexpected keys in {path.name}: {sorted(data.keys())}")
            continue
        if data["lang"] != lang:
            problems.append(f"Language mismatch in {path.name}: {data['lang']}")
        if not isinstance(data["source"], str) or not data["source"].strip():
            problems.append(f"Missing source tag in {path.name}")
        ops = data["ops"]
        skins = data["skins"]
        if not isinstance(ops, dict) or not isinstance(skins, dict):
            problems.append(f"Invalid ops/skins containers in {path.name}")
            continue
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
        print(
            f"OK {path.relative_to(ROOT).as_posix()} | {len(raw):,} B | "
            f"ops stored: {len(ops)}/{len(op_ids)} | outfits stored: {len(skins)}/{len(outfit_keys)}"
        )

    if problems:
        raise ValueError("\n".join(problems))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="Validate committed gallery/i18n/*.json offline")
    args = parser.parse_args()

    catalog = json.loads(CATALOG.read_text(encoding="utf-8"))
    if args.check:
        check_files(catalog)
        return

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for lang, server in SERVER_MAP.items():
        print(f"Fetching {lang} ({server}) from {SOURCE_TAG}...", flush=True)
        payload, st = build_lang(catalog, lang, server)
        encoded = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8") + b"\n"
        out = OUT_DIR / f"{lang}.json"
        out.write_bytes(encoded)
        print(
            f"Wrote {out.relative_to(ROOT).as_posix()} ({len(encoded):,} B) | "
            f"ops matched {st['ops_matched']}/{st['ops_total']} (stored {st['ops_stored']}) | "
            f"outfits matched {st['outfits_matched']}/{st['outfits_total']} (stored {st['outfits_stored']})"
        )
    check_files(catalog)


if __name__ == "__main__":
    try:
        main()
    except Exception as exc:
        sys.exit(f"STOP | {exc}")
