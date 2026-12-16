![Terra Palette](guide/banner.svg)

[简体中文](README.md) · [Windows guide](guide/WINDOWS.md) · [Local catalog](guide/ASSETS.md) · [Updates and recovery](guide/UPDATES.md) · [Changelog](CHANGELOG.md)

# Terra Palette

Which palette best matches a photo you took on the way home? Or pick a palette first, go for a walk and photograph its five colours.

Terra Palette is an unofficial photography and colour tool inspired by Arknights. It extracts colours from your photos, finds similar palettes and turns your selections into postcards. The interface and detailed guides are in Simplified Chinese.

**v0.2.0-beta.2 local candidate** · [Repository](https://github.com/terra-palette/terra-palette.github.io) · Planned site `https://terra-palette.github.io/` (not live yet)

## Try it locally

On Windows, install Python 3.11 or later, extract the project and double-click `Start-Windows.cmd`. Preview uses only the Python standard library. To ignore any local catalog and try the built-in demo, run the following command in the project root.

```powershell
py -3 tools/preview.py --demo
```

On macOS or Linux, run `python3 tools/preview.py --demo`. Your browser opens a loopback address. Press Ctrl+C in the terminal to stop the server.

1. **照片匹配 · Match** picks up to five representative colours in OKLab from an example or your own photo. The three closest distinct entries are ranked by colour distance, area and saturation. Choose 对比色差 to compare swatches.
2. **干员色库 · Catalog** lets you search for `Tidelight` and switch between variants. Each variant has its own palette and credit.
3. **五色寻访 · Colour walk** assigns five different photos to five target colours, minimising total colour distance. Use the sample album or select 5–20 of your own photos.
4. **明信片 · Postcard** exports a single photo or a five-photo collage with a title, palette and credit as a PNG. Save your work before refreshing.

## DEMO and LOCAL

| Mode | Content | How to start |
| --- | --- | --- |
| **DEMO** | Eight fictional entries, 16 hand-picked palettes, five original SVG landscapes and paper birds | Run a fresh copy or use `--demo` to force the built-in examples |
| **LOCAL** | Your `Terra-Palette-local.json` and optional WebP files in `local-assets/`. Paper birds stand in for missing images. | Place both in the project root and restart preview without `--demo` |

The repository includes no game illustrations, avatars or full game catalog. To maintain files you have permission to use, see the [asset format](guide/ASSETS.md) and run `Update-Assets.cmd`. Choose **3** to preview an import, then type `YES` to apply it. Choose **6** to verify files or **7** to restore the last backup. The updater installs Pillow in a project virtual environment. Node.js 24 is recommended for palette extraction. See [updates and recovery](guide/UPDATES.md).

## Photos and privacy

The browser reads local file objects and uses Canvas to resize images, sample colours and draw postcards. The app has no photo upload endpoint or third-party analytics. Exported PNGs include your photos and title. Check the image before sharing it or attaching it to an issue.

Optional online update checks read public metadata without downloading game artwork. Daily checks are off by default. Once the demo is hosted on GitHub Pages, GitHub will [log visitor IP addresses for security](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages).

## Maintenance and publishing

The static site starts at [docs/index.html](docs/index.html). The web app and local updater share the [colour algorithms](docs/colors.js). The [preview server](tools/preview.py) listens on loopback and serves the local catalog from memory. Static hosting serves DEMO only.

Maintainers can find the Git and test checklist in the [Windows guide](guide/WINDOWS.md). [CI](.github/workflows/check.yml) uses read-only access and does not deploy a site. Keep private assets, photos, backups and personal postcards out of Git and `docs/`.

## Credits and usage

This non-commercial fan project is unaffiliated with the game publisher. No open-source license has been selected for the code. Game data, artwork and user photographs belong to their respective rights holders. Permission to publish game assets remains unconfirmed. Credits do not grant distribution rights. See [attribution](guide/ATTRIBUTION.md) and [licensing](guide/LICENSE.md).
