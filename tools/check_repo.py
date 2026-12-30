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
    "guide/screens/gallery-match.jpg": "9d5d2dd865915d20a48e605ac7673e91b33091ecf98f3a060ea3ed5f0eb398d5",
    "guide/screens/gallery-palette.jpg": "5ec7560227226979b0e10fa000024befefa72a54fdb70d5f8d44167c50c4833b",
    "guide/screens/gallery-walk.jpg": "2142492df13f96f6a448c647aef93b1da6b65a037800c27ae5308c6da2653c0b",
    "guide/screens/en/gallery-match.jpg": "b3d20787aee44551644c64c0b1960629c033d2eb17a8342fd1828136a667932e",
    "guide/screens/en/gallery-palette.jpg": "6ceb52bbe725222666931d71c99fdaf63e9558c62a7539801e97312ec9da357f",
    "guide/screens/en/gallery-walk.jpg": "86817b01344d708372b57095589d49d102144e4345bde7d804517c24a2f15bc6",
}
GALLERY_SHA = "a6ee35f36bd8de06fd29e81675ddc07cf1eef3e7fcdbd743398de36e108eb7f4"
CORE = {
    "gallery/README.md", "gallery/i18n/en.json", "gallery/i18n/ja.json", "gallery/i18n/zh-TW.json",
    "cloud/pages/gallery.cjs", "cloud/pages/test-gallery.mjs",
    "docs/preview.html", "docs/reveal.js", "docs/reveal.css", "guide/PAGES.md",
    "cloud/pages/_headers", "cloud/pages/_routes.json", "cloud/pages/robots.txt",
    "cloud/pages/account.js", "cloud/pages/build.cjs",
    "cloud/pages/release.mjs", "cloud/pages/test-release.mjs",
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
    "README.en.md", "CHANGELOG.md", "Start-Windows.cmd", "docs/.nojekyll",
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
