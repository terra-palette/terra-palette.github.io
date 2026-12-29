"""Preview the static demo, optionally overlaying a local catalog in memory."""
import argparse
import json
import math
import re
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from asset_store import JOURNAL, KEY, PRIVATE, locked, read, recover, require

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "docs"
ASSETS = ROOT / "local-assets"
CATALOG = ROOT / "Terra-Palette-local.json"
COLOR = re.compile(r"#[0-9A-Fa-f]{6}")


def validate_catalog(data, *, metadata_only=False):
    """Check identifiers and color invariants before using a catalog or merging an import."""
    require(data.get("format") == "terra-palette-1", "Unknown palette format")
    entries = data["operators"]
    require(isinstance(entries, list) and entries, "Empty catalog")
    featured = data.get("featured", [])
    require(isinstance(featured, list) and all(isinstance(x, str) for x in featured), "Bad featured list")
    ids, keys = set(), set()

    def register(group, key, seen):
        require(KEY.fullmatch(key) and key.lower() not in seen and
                not re.fullmatch(r"(?i:con|prn|aux|nul|com[0-9]|lpt[0-9])", key),
                f"Bad or repeated key in {group}: {key}")
        seen.add(key.lower())

    for op in entries:
        require(all(isinstance(op[k], str) for k in ("n", "en", "no", "job")), "Invalid operator")
        register("faces", op["id"], ids)
        require(isinstance(op["skins"], list) and op["skins"], "No variants")
        for skin in op["skins"]:
            require(all(isinstance(skin[k], str) for k in ("title", "line")), "Invalid variant")
            require(all(isinstance(skin.get(k, ""), str) for k in ("by","type")), "Invalid credits")
            require(isinstance(skin.get("job", ""), str), "Invalid job")
            register("art", skin["key"], keys)
            if metadata_only and "p" not in skin:
                continue
            accents = skin.get("accents", [])
            require(isinstance(accents, list) and len(accents) <= 2 and
                    all(type(i) is int and 0 <= i < 5 for i in accents) and
                    len(set(accents)) == len(accents), "Invalid accent positions")
            colors = skin["p"]
            require(len(colors) == 5, "Expect five colors per variant")
            for color, weight in colors:
                require(COLOR.fullmatch(color), "Bad hex color")
                require(type(weight) in (int, float) and math.isfinite(weight) and 0 <= weight <= 1,
                        "Invalid color weight")
            require(abs(sum(w for _, w in colors) - 1) < .001, "Color weights must add up to 1")
    return len(keys)


def load_catalog(path):
    bundled = path == ROOT / "gallery/catalog.json"
    assets = path.parent if bundled else ASSETS
    data = read(path)
    count = validate_catalog(data)
    images = {}

    def register(group, key):
        rel = f"{group}/{key}.webp"
        image = assets / rel
        if image.is_file() and image.resolve() == assets.absolute() / rel:
            images["/" + rel] = image
            return True
        return False

    entries = data["operators"]
    for op in entries:
        op["hasFace"] = register("faces", op["id"])
        for skin in op["skins"]:
            skin["hasArt"] = register("art", skin["key"])
    info = {k: data[k] for k in ("version", "updatedAt") if isinstance(data.get(k), str)}
    if bundled:
        info.setdefault("version", "2026.12.14")
        info.setdefault("updatedAt", "2026-12-14")
        info["collection"] = "arknights"
    script = "const LOCAL_MODE = true\nconst FEATURED = " + json.dumps(data.get("featured", []))
    script += "\nconst ARCHIVE_INFO = " + json.dumps(info)
    script += "\nconst OPERATORS = " + json.dumps(entries, separators=(",", ":")) + "\n"
    return script.encode(), images, len(entries), count


def make_server(port, path=None):
    catalog, images, count, versions = load_catalog(path) if path else (None, {}, 0, 0)
    files = {"/" + f.relative_to(WEB).as_posix(): f for f in WEB.rglob("*")
             if f.is_file() and f.suffix in {".svg", ".js", ".css", ".html"}
             and WEB in f.resolve().parents}
    files["/"] = files["/index.html"] = files.pop("/preview.html")
    files.update(images)
    i18n_dir = ROOT / "gallery/i18n"
    if path is not None and i18n_dir.is_dir():
        for lang in ("en", "ja", "zh-TW"):
            f = i18n_dir / f"{lang}.json"
            if f.is_file() and f.resolve() == i18n_dir.resolve() / f"{lang}.json":
                files[f"/i18n/{lang}.json"] = f

    class Handler(SimpleHTTPRequestHandler):
        def send_head(self):
            # Permit the loopback server name only. Never serve an arbitrary path.
            if self.headers.get("Host") not in {f"127.0.0.1:{self.server.server_port}",
                                               f"localhost:{self.server.server_port}"}:
                self.send_error(400)
                return
            name = urlsplit(self.path).path
            if name == "/catalog.js" and catalog is not None:
                from io import BytesIO
                stream, size, mime = BytesIO(catalog), len(catalog), "text/javascript"
            elif name in files:
                item = files[name]
                try:
                    size, stream = item.stat().st_size, item.open("rb")
                except OSError:
                    self.send_error(404)
                    return
                mime = {".js": "text/javascript", ".svg": "image/svg+xml",
                        ".webp": "image/webp", ".css": "text/css",
                        ".json": "application/json; charset=utf-8",
                        ".html": "text/html; charset=utf-8"}[item.suffix]
            else:
                self.send_error(404)
                return
            self.send_response(200)
            self.send_header("Content-Type", mime)
            self.send_header("Content-Length", str(size))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            return stream

    server = ThreadingHTTPServer(("127.0.0.1", port), partial(Handler, directory=str(WEB)))
    server.mode = (f"LOCAL | {count} entries / {versions} palettes / {len(images)} images"
                   if path else "DEMO | built-in examples")
    if path == ROOT / "gallery/catalog.json":
        server.mode = server.mode.replace("LOCAL", "GALLERY")
    return server


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--demo", action="store_true", help="Use original fictional examples")
    mode.add_argument("--gallery", action="store_true", help="Use the bundled illustrated catalog")
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--port", type=int, default=8741, help="Use 0 for a temporary port")
    args = parser.parse_args()
    try:
        if not (args.demo or args.gallery) and (ROOT / JOURNAL).exists() and "pending" in read(ROOT / JOURNAL):
            with locked(ROOT):
                recover(ROOT)
        path = CATALOG if not args.demo and CATALOG.is_file() else None
        if args.gallery or (not args.demo and path is None):
            path = ROOT / "gallery/catalog.json"
        server = make_server(args.port, path)
    except (ValueError, OSError, TypeError, KeyError, AttributeError, OverflowError, RuntimeError) as error:
        raise SystemExit(f"Could not start preview: {error}. Check files or try --demo.")
    with server:
        address = f"http://127.0.0.1:{server.server_port}/"
        print("Terra Palette | " + server.mode, flush=True)
        print(address + "   Press Ctrl+C to stop.", flush=True)
        if not args.no_browser:
            webbrowser.open(address)
        if not (args.demo or args.gallery) and (ROOT / PRIVATE / "auto").is_file():
            from asset_sources import auto_check
            from threading import Thread
            Thread(target=auto_check, args=(ROOT,), daemon=True).start()
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()
