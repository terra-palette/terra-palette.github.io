![Terra Palette](guide/banner.svg)

[简体中文](README.md) · [Asset format](guide/ASSETS.md) · [Changelog](CHANGELOG.md)

# Terra Palette

Local candidate **v0.2.0-beta.1**

Which palette best matches a photo you took on the way home? Or pick a palette first, go for a walk and photograph its five colours.

Terra Palette is an unofficial fan project inspired by Arknights. The interface is in Simplified Chinese. The static demo includes eight fictional entries, two variants per entry and five original vector landscapes. Folded birds visualise the colours when no illustration is supplied. The repository contains no game portraits or full game catalog.

## Run locally

With Python 3 installed, double-click `Start-Windows.cmd` on Windows. To force demo mode, run the command below from the project root. On macOS or Linux, substitute `python3` for `py -3`.

```powershell
py -3 tools/preview.py --demo
```

The server uses a free port on the loopback interface and opens the default browser. Stop it with Ctrl+C. Preview requires only the Python standard library.

- **照片匹配 · Match** extracts up to five colours via K-means in OKLab. It compares the photo to each variant and shows the three closest distinct entries.
- **干员色库 · Catalog** lets you filter, search and switch variants. Try searching for `Tidelight`.
- **五色寻访 · Colour walk** assigns five distinct photos to the five target colours by minimising the total colour distance across up to 20 inputs.
- **生成明信片 · Postcard** exports a PNG with the selected palette and your photo or collage.

Photo processing runs in your browser. Exported postcards include the photos and caption. Save your work before refreshing.

## Optional local updates

Double-click `Update-Assets.cmd` to check upstream metadata (1), update from `asset-import/` (2), import your own authorised local files (3), repair missing images (4), rebuild palettes (5), verify the collection (6) or restore the last backup (7). Startup checks (8) are off by default and limited to one attempt per 24 hours when enabled. The tool never downloads game artwork automatically.

The updater uses Python 3.11+, Pillow in a project-local virtual environment and Node.js 24 for extraction. Confirm the preview with `YES` to write changes. Keep the catalog, images, source packages, logs, backups and personal photographs out of Git. See the [Chinese update guide](guide/UPDATES.md).

## Development

`docs/` is the deployable static site. `tools/preview.py` can serve a locally supplied catalog in memory. Keep private inputs outside `docs/`. Run `python3 tools/check_repo.py` in an indexed Git checkout, `python3 tools/test_preview.py` for server tests and `node tools/check.cjs` for palette tests. In a virtual environment, run `python -m pip install -r requirements.txt` and `python tools/test_updates.py` for offline update and rollback tests. CI uses Node.js 24 and read-only repository access. It does not publish a site.

## Credits and usage

The selected illustration supplies the artist credit in matches, colour walks, detail views and both PNG formats. Demo and missing images use the project's original paper birds. Game data, game artwork and user photographs belong to their respective rights holders. Credits do not grant permission to distribute them. See [attribution notes in Chinese](guide/ATTRIBUTION.md).

This non-commercial project is unaffiliated with the game publisher. No open-source license has been selected for the code.
