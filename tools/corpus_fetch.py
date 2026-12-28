"""Download public everyday photo datasets into git-ignored private/corpus/ for offline encounter experiments.
Uses only the Python standard library. Never writes into tracked repository directories.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import csv
import io
from pathlib import Path
import random
import sys
import urllib.request
import zipfile

ROOT = Path(__file__).resolve().parents[1]
CORPUS = ROOT / "private" / "corpus"
MANIFEST = CORPUS / "manifest.csv"
USER_AGENT = "TerraPalette-Research/0.1 (non-commercial color statistics)"

COCO_VAL2017_URL = "http://images.cocodataset.org/zips/val2017.zip"
UNSPLASH_LITE_URL = "https://unsplash-datasets.s3.amazonaws.com/lite/latest/unsplash-research-dataset-lite-latest.zip"


def download_file(url: str, dest: Path, label: str = ""):
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 1024:
        print(f"[skip] {label or dest.name} already exists ({dest.stat().st_size // 1048576} MB)", flush=True)
        return
    tmp = dest.with_suffix(dest.suffix + ".part")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    print(f"[download] {label or url} -> {dest}", flush=True)
    with urllib.request.urlopen(req, timeout=60) as resp, open(tmp, "wb") as out:
        total = int(resp.headers.get("Content-Length") or 0)
        got = 0
        last_pct = -1
        while True:
            chunk = resp.read(256 * 1024)
            if not chunk:
                break
            out.write(chunk)
            got += len(chunk)
            if total:
                pct = int(got * 100 / total)
                if pct >= last_pct + 10:
                    last_pct = pct
                    print(f"  {pct}% ({got // 1048576}/{total // 1048576} MB)", flush=True)
    tmp.replace(dest)


def fetch_coco(limit: int, seed: int):
    coco_dir = CORPUS / "coco"
    coco_dir.mkdir(parents=True, exist_ok=True)
    archive = CORPUS / "coco_val2017.zip"
    existing = sorted(coco_dir.glob("*.jpg"))
    if len(existing) < limit:
        download_file(COCO_VAL2017_URL, archive, "COCO val2017.zip")
        print("[extract] COCO val2017 images...", flush=True)
        with zipfile.ZipFile(archive) as zf:
            names = sorted(n for n in zf.namelist() if n.endswith(".jpg") and "/" in n)
            if limit < len(names):
                rng = random.Random(seed)
                names = sorted(rng.sample(names, limit))
            extracted = 0
            for name in names:
                base = Path(name).name
                target = coco_dir / base
                if not target.exists():
                    target.write_bytes(zf.read(name))
                    extracted += 1
        print(f"[coco] ready: {len(list(coco_dir.glob('*.jpg')))} images (newly extracted: {extracted})", flush=True)
    else:
        print(f"[coco] already have {len(existing)} images", flush=True)
    rows = []
    for p in sorted(coco_dir.glob("*.jpg"))[:limit]:
        rows.append({
            "source": "coco_val2017",
            "id": p.stem,
            "path": p.relative_to(CORPUS).as_posix(),
            "url": f"http://images.cocodataset.org/val2017/{p.name}",
            "license": "Flickr CC (COCO val2017 internal research statistics only)",
        })
    return rows


def _download_one_unsplash(item, out_dir: Path):
    photo_id, base_url = item
    dest = out_dir / f"{photo_id}.jpg"
    if dest.exists() and dest.stat().st_size > 2048:
        return (photo_id, base_url, dest, "cached")
    url = base_url + ("&" if "?" in base_url else "?") + "w=1080&q=80&fm=jpg"
    tmp = dest.with_suffix(".part")
    try:
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        with urllib.request.urlopen(req, timeout=25) as resp:
            data = resp.read()
        if len(data) < 2048 or not data.startswith(b"\xff\xd8"):
            return (photo_id, base_url, None, "invalid")
        tmp.write_bytes(data)
        tmp.replace(dest)
        return (photo_id, base_url, dest, "ok")
    except Exception as exc:
        if tmp.exists():
            tmp.unlink(missing_ok=True)
        return (photo_id, base_url, None, f"err:{type(exc).__name__}")


def fetch_unsplash(limit: int, seed: int, workers: int):
    out_dir = CORPUS / "unsplash"
    out_dir.mkdir(parents=True, exist_ok=True)
    archive = CORPUS / "unsplash-lite.zip"
    tsv_path = CORPUS / "unsplash_photos.tsv"
    if not tsv_path.exists():
        download_file(UNSPLASH_LITE_URL, archive, "Unsplash Lite metadata zip")
        with zipfile.ZipFile(archive) as zf:
            candidates = [n for n in zf.namelist() if "photos.tsv" in n]
            if not candidates:
                raise RuntimeError("photos.tsv not found in Unsplash Lite zip")
            tsv_path.write_bytes(zf.read(candidates[0]))
    pool = []
    with open(tsv_path, "r", encoding="utf-8", errors="replace") as f:
        reader = csv.DictReader(f, delimiter="\t")
        for row in reader:
            pid = (row.get("photo_id") or "").strip()
            url = (row.get("photo_image_url") or "").strip()
            if pid and url.startswith("https://images.unsplash.com/"):
                pool.append((pid, url))
    rng = random.Random(seed)
    # Oversample slightly in case a small fraction of old URLs 404.
    sample_n = min(len(pool), int(limit * 1.15) + 30)
    chosen = rng.sample(pool, sample_n)
    print(f"[unsplash] fetching up to {limit} photos from {len(pool)} Lite entries (workers={workers})...", flush=True)
    ok_rows = []
    done = 0
    failed = 0
    with ThreadPoolExecutor(max_workers=workers) as ex:
        futures = [ex.submit(_download_one_unsplash, item, out_dir) for item in chosen]
        for fut in as_completed(futures):
            pid, base_url, dest, status = fut.result()
            done += 1
            if dest is not None:
                ok_rows.append({
                    "source": "unsplash_lite",
                    "id": pid,
                    "path": dest.relative_to(CORPUS).as_posix(),
                    "url": base_url,
                    "license": "Unsplash Lite Dataset (commercial & non-commercial research)",
                })
            else:
                failed += 1
            if done % 200 == 0 or len(ok_rows) >= limit:
                print(f"  [unsplash] {len(ok_rows)}/{limit} ok ({failed} failed, {done} checked)", flush=True)
            if len(ok_rows) >= limit:
                for pending in futures:
                    pending.cancel()
                break
    ok_rows.sort(key=lambda r: r["id"])
    return ok_rows[:limit]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--coco", type=int, default=0, help="Number of COCO val2017 images (max 5000)")
    parser.add_argument("--unsplash", type=int, default=0, help="Number of Unsplash Lite images (e.g. 1500)")
    parser.add_argument("--seed", type=int, default=20261229)
    parser.add_argument("--workers", type=int, default=16)
    args = parser.parse_args()
    if args.coco <= 0 and args.unsplash <= 0:
        parser.error("Specify --coco N and/or --unsplash N")
    CORPUS.mkdir(parents=True, exist_ok=True)
    rows = []
    if args.unsplash > 0:
        rows.extend(fetch_unsplash(args.unsplash, args.seed, args.workers))
    if args.coco > 0:
        rows.extend(fetch_coco(args.coco, args.seed))
    with open(MANIFEST, "w", encoding="utf-8", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=["source", "id", "path", "url", "license"])
        writer.writeheader()
        writer.writerows(rows)
    print(f"DONE | wrote {len(rows)} entries to {MANIFEST}", flush=True)


if __name__ == "__main__":
    main()
