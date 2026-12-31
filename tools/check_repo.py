"""Check the Git index (what the next commit would contain) before pushing."""
from hashlib import sha256
from pathlib import Path
import json
import re
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]
# README screenshots are checked separately from the fixed gallery inventory.
README_SCREENSHOTS = {
    "guide/screens/gallery-match.jpg": "fb8f2bd43393035c1eaa6fd1930594d940566870aec73065ddae88bd74f70e48",
    "guide/screens/gallery-studio.jpg": "93889f6c175cf5fa1955cda58b6a67d80782c54ebe244ee337870d73397d3558",
    "guide/screens/gallery-multi.jpg": "2256be57a39c6ad94843ca9b9daa7d2f3fc49c5cff330b45a0d34d0e058220b8",
    "guide/screens/gallery-palette.jpg": "237f1a0fb4242ecdf8549a24ac3f0c6eeb3cb50d0092dd93a100bee4e84bf8e2",
    "guide/screens/gallery-pocket.jpg": "e45aeda560362f358697a7e6bdcffd352ac39d1f2624d47f45539cb16274106f",
    "guide/screens/gallery-challenge.jpg": "2c5d0839b4562ea69be6927e4482a255bd470d3b24467012794bb1f723557bec",
    "guide/screens/gallery-walk.jpg": "3304ecab8ce5a1116dc50630e996800814bc22363befa8894400f3e3c324003c",
    "guide/screens/en/gallery-match.jpg": "1857b98df0c7d24d473fc7fc7ec22ce1a7918517878fabf706ee887705462f64",
    "guide/screens/en/gallery-studio.jpg": "37cb376e125009e9032f01ab422bcf67d535f8fe8307c29a40d5294c77e5e820",
    "guide/screens/en/gallery-multi.jpg": "0506999fd4f9337fecf15711602433f7c52e9027ff8568ccad3fb31539540f2d",
    "guide/screens/en/gallery-palette.jpg": "109ac252bbef26535e757c85082c141d8c8847e483a7a1e477c50abcb843f05e",
    "guide/screens/en/gallery-pocket.jpg": "ddcb9d985950c7e3ffb918ada2badaea16bea1bf081499fbf1358e8a5b574afe",
    "guide/screens/en/gallery-challenge.jpg": "67c8da80c83c7cdd6ac8adb66a38222b97b9745bf4cddbca00de0d519fc18d3b",
    "guide/screens/en/gallery-walk.jpg": "63b7ca5bfaed0e6a749b5e5fc2f6c2b905db552e94ecf0e267c311d65ed0b3cc",
    "cloud/pages/og-card.jpg": "7961a493bf5a1384c79c15a4ec04a79f1c9d574cc39c425c684e2df26ea3d2b2",
}
GALLERY_SHA = "a6ee35f36bd8de06fd29e81675ddc07cf1eef3e7fcdbd743398de36e108eb7f4"
CORE = {
    "gallery/README.md", "gallery/i18n/en.json", "gallery/i18n/ja.json", "gallery/i18n/zh-TW.json",
    "cloud/pages/gallery.cjs", "cloud/pages/test-gallery.mjs",
    "docs/preview.html", "docs/reveal.js", "docs/reveal.css", "guide/PAGES.md",
    "cloud/pages/_headers", "cloud/pages/_routes.json", "cloud/pages/robots.txt",
    "cloud/pages/account.js", "cloud/pages/build.cjs", "cloud/pages/sw.js",
    "cloud/pages/release.mjs", "cloud/pages/test-release.mjs", "cloud/pages/test-perf.mjs", "cloud/pages/test-edgeone.mjs",
    "edgeone.json", "edge-functions/tp/[[default]].js",
    "cloud/pages/test-site.mjs", "cloud/pages/test-entry.mjs",
    "PRIVACY.md", "SECURITY.md",
    "cloud/pages/exchange.sql", "cloud/pages/migrate-25.sql", "cloud/maintenance/orphans.sql",
    "cloud/pages/worker.mjs",
    "cloud/pages/test-db.mjs", "cloud/pages/test-guest.mjs", "cloud/pages/test-reveal.mjs",
    "cloud/pages/test-archive.mjs", "cloud/pages/test-erase.mjs", "cloud/pages/test-quota.mjs",
    "cloud/pages/test-multi.mjs", "cloud/pages/test-i18n.mjs", "cloud/pages/test-outdoor.mjs", "cloud/pages/test-step28.mjs", "cloud/pages/test-studio.mjs",
    "Start-Cloud.cmd", "guide/CLOUD.md", "cloud/package.json", "cloud/pnpm-lock.yaml",
    "cloud/books.js", "cloud/server.js", "cloud/client.js", "cloud/migrate.sql",
    "cloud/test.js", "cloud/browser.js",
    *README_SCREENSHOTS,
    "Update-Assets.cmd", "requirements.txt", "guide/UPDATES.md",
    "tools/update_assets.py", "tools/asset_sources.py", "tools/asset_store.py",
    "tools/build_palettes.cjs", "tools/test_updates.py",
    ".gitattributes", ".gitignore", ".github/workflows/check.yml", "README.md",
    "README.zh-CN.md", "CHANGELOG.md", "Start-Windows.cmd", "docs/.nojekyll",
    "docs/index.html", "docs/style.css", "docs/logo.svg", "docs/i18n.js", "docs/colors.js", "docs/encounter.js",
    "tools/test_encounter.cjs", "docs/progress.js", "docs/drafts.js", "docs/camera.js", "docs/account.js", "docs/account.css",
    "Start-Account.cmd", "tools/accounts.py", "tools/test_accounts.py", "tools/test_progress.cjs",
    "tools/test_sync.cjs", "guide/ACCOUNTS.md",
    "docs/catalog.js", "docs/app.js", "docs/emblems.js", "docs/poster.js", "docs/studio.js",
    "tools/check_repo.py", "tools/check.cjs", "tools/test_i18n.cjs", "tools/test_outdoor.cjs", "tools/test_step28.cjs", "tools/test_studio.cjs", "tools/test_photo.cjs", "tools/preview.py", "tools/test_preview.py",
    "tools/corpus_fetch.py", "tools/simulate_encounters.mjs", "tools/sync_i18n_names.py", "tools/i18n_ui.json", "tools/capture_readme_screens.mjs",
    "guide/banner.svg", "guide/ASSETS.md", "guide/WINDOWS.md", "guide/LICENSE.md", "guide/ATTRIBUTION.md",
    *{"docs/examples/" + name + ".svg" for name in ("bay", "bloom", "dusk", "forest", "metro")}
}
EXTRA = {"LICENSE", "LICENSE.md", ".github/ISSUE_TEMPLATE/bug.yml", ".github/ISSUE_TEMPLATE/rights.yml", "CONTRIBUTING.md"}
PRIVATE = ("target.json", "cloud/target.json", ".wrangler/cache", ".dev.vars.local",
           "TP_AUTH_ORIGIN.txt", "TP_SERVICE_ORIGIN.txt", "CLOUDFLARE_API_TOKEN.txt",
           "cloud/.env.local", "cloud/node_modules/ignore-probe.cjs", "cloud/test.dump",
           "profiles.sqlite3", "database.sqlite3-wal", "Terra-Progress-demo-example.json",
           "guide/screens/other.jpg", "guide/screens/demo-match.png",
           "guide/screens/demo-walk.webp", "photos/demo-match.jpg",
           "Terra-Palette-local.json", "local-assets/art/test.webp", ".env",
           "local-assets/faces/test.webp", ".terra-updates/backups/manifest.json",
           ".terra-updates/state.json", "asset-import/character_table.json", ".venv/pyvenv.cfg",
           "private/qa/test.json", "tools/__pycache__/preview.pyc",
           "photos/example.jpg", ".openai/hosting.json", "dist/palettes.js",
           "STEP7_STEP8_REPORT.md", "STEP12_PUBLIC_AUDIT.md", "STEP12_5_RELEASE_PREPARATION.md",
           "reports/dev.md", "Terra-Palette-Reports/notes.md", "Terra-Palette-Backups/SHA256SUMS.txt",
           "backups/catalog.json", "character_table.json", "skin_table.json",
           "zh_CN/gamedata/excel/char_patch_table.json", "data_version.txt",
           "id_rsa", "id_ed25519", "test.crt", "test.cer", "test.der", "test.key",
           "photo.heif", "photo.tiff", "photo.bmp", "recording.mp4", "test.webm", "test.mov")


def git(*args, input_data=None):
    return subprocess.check_output(["git", *args], cwd=ROOT, input=input_data)


def check():
    if Path(git("rev-parse", "--show-toplevel").decode().strip()).resolve() != ROOT:
        raise ValueError("Open the project root, not a parent repository.")
    paths = set(git("ls-files", "-z").decode().strip("\0").split("\0")) - {""}
    if not paths:
        raise ValueError("Empty index. Run git add on the project first.")
    problems = []
    for name in sorted(CORE - paths):
        problems.append("Missing required file: " + name)
    raw = git("show", ":gallery/files.json")
    if sha256(raw).hexdigest() != GALLERY_SHA:
        raise ValueError("Unexpected asset inventory")
    listed = json.loads(raw)
    staged = {line.split("\t", 1)[1]: line.split()[1]
              for line in git("ls-files", "--stage", "-z").decode().split("\0") if line}
    gallery = {"gallery/files.json"}
    for rel, entry in listed.items():
        path = "gallery/" + rel
        gallery.add(path)
        if staged.get(path) != entry["git"]:
            problems.append("Missing or modified gallery file: " + path)
    for name in sorted(paths - CORE - EXTRA - gallery):
        problems.append("Unreviewed path: " + name)
    for entry in git("ls-files", "--stage", "-z").decode().split("\0"):
        if entry and not entry.startswith(("100644 ", "100755 ")):
            problems.append("Not a regular file: " + entry.split("\t")[-1])
    for name in sorted(paths & (CORE | EXTRA)):
        raw = git("show", ":" + name)
        if name in README_SCREENSHOTS:
            if len(raw) > 256 * 1024 or sha256(raw).hexdigest() != README_SCREENSHOTS[name]:
                problems.append("Unreviewed or oversized README screenshot: " + name)
            continue
        if len(raw) > 256 * 1024 or b"\0" in raw:
            problems.append("Unexpected binary or large file: " + name)
            continue
        data = raw.decode("utf-8-sig")
        if re.search(r"(?:gh[pousr]_[a-zA-Z0-9]{32,}|github_pat_[a-zA-Z0-9_]{38,}|"
                     r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|"
                     r"https://[^/\s]+@github\.com/)", data):
            problems.append("Possible credential: " + name)
        if re.search(r"postgres(?:ql)?://[^\s]+|eyJ[\w-]{15,}\.[\w-]{15,}\.[\w-]{20,}", data):
            problems.append("Possible database URL or token: " + name)
        if name.startswith("docs/") and re.search(r"char_[0-9]+_|data:image/[^,]+;base64,[A-Za-z0-9/+]{100}", data):
            problems.append("Possible private catalog or image: " + name)
        if name == "docs/catalog.js":
            rows = json.loads(data.split("const OPERATORS = ", 1)[-1])
            if "const LOCAL_MODE = false" not in data or not all(
                re.fullmatch(r"demo_\d+", x["id"]) for x in rows
            ):
                problems.append("Only demo profiles should be in docs/catalog.js.")
    # Also check tracked paths as if untracked, so broad rules cannot hide public files.
    probes = "\0".join([*PRIVATE, *sorted(paths)]) + "\0"
    matches = git("check-ignore", "--no-index", "--stdin", "-z", input_data=probes.encode())
    ignored = set(matches.decode().split("\0"))
    for name in sorted(set(PRIVATE) - ignored):
        problems.append("Not ignored by Git: " + name)
    for name in sorted(paths & ignored):
        problems.append("Tracked file covered by ignore rules: " + name)
    if problems:
        raise ValueError("\n".join(problems))
    assets = sum(1 for rel in listed if rel.startswith(("art/", "faces/")))
    print(f"PASS | {len(paths)} indexed files | {assets:,} illustrated assets + demo fixture | ignore rules OK")
    print("Review git diff --cached --stat too. This check does not inspect past commits.")


if __name__ == "__main__":
    try:
        check()
    except (OSError, subprocess.CalledProcessError, ValueError, TypeError, KeyError) as exc:
        sys.exit(f"STOP | Check the project folder and staged files.\n{exc}")
