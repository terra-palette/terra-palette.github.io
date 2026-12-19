![Terra Palette](guide/banner.svg)

[简体中文](README.md) · [Windows guide](guide/WINDOWS.md) · [Local catalog](guide/ASSETS.md) · [Updates and recovery](guide/UPDATES.md) · [Changelog](CHANGELOG.md)

# Terra Palette

**[Open Terra Palette](https://terra-palette.pages.dev/)** · Try it as a guest or sign in with email to sync devices · `v0.3.0-beta.4`

Which palette matches a coastal train at sunset? Or start with five colours you like and see if you can find each one on a walk.

Terra Palette is an unofficial photography and colour tool inspired by Arknights. The web app lets you make postcards in your browser with **eight fictional characters, 16 hand-picked palettes and five original landscapes**. Each paper crane shows the colours of one palette. The demo and repository contain no game illustrations, avatars or full game catalog. The interface and detailed guides are in Simplified Chinese.

![Photo match with a coastal train at sunset on the left and Stonewing’s Terracotta paper crane and swatches on the right](guide/screens/demo-match.jpg)

*Screenshots show an earlier demo. Photo match is now called Colour encounter (拾色相遇). Swatches and matches may differ.*

## Make a postcard with the sample images

1. Open **Colour encounter** (拾色相遇) and select the train at sunset (落日 · 沿海列车). Choose **对比色差** to compare the colours. Select any swatch to copy its HEX value or **生成明信片** to make a single-photo card.
2. In **干员色库**, search for `Tidelight`. Switch from 蓝港 to 日落码头. Watch the crane and its five swatches change.
3. Choose **用这套寻色** to start a colour walk. Each sample image appears once. The dots show where the colours came from in each image. The bars show the target colours.
4. Choose **添加标题** to add a title, then **生成五色明信片** to create the collage. Download the PNG before refreshing. To replace the samples, select 5–20 of your own photos.

| Tidelight · 日落码头 | Colour walk · Five matches |
| --- | --- |
| ![Tidelight’s two variants and the five colour weights for the sunset palette](guide/screens/demo-palette.jpg) | ![Five landscapes paired with the target colours and their colour distances](guide/screens/demo-walk.jpg) |

## How matching works

Colour encounter extracts up to five colours in OKLab from a thumbnail. It filters out clusters below 0.5% of the visible area and checks spatial support for accents below 5%. Distance, area, saturation and coverage of all five targets determine the ranking. Each of the top three characters appears once, with the closest matching variant.

**Colour encounter** evaluates only the top automatic result for a photo you choose. The overall cost must be at most 10. At least three distinct colours must each cover 3% or more of the photo and be within 12 units of their respective targets. Qualifying matches with a cost of 7 or less receive the highest grade. Old `#single` bookmarks now open `#encounter`.

**Five-colour resonance** (五色共鸣) requires five different photos, one for each target. Each photo needs at least two distinct colours. The matching colour must cover at least 4% of that photo and be within 8 units of its target. The app maximises the number of qualifying slots before comparing area-adjusted distances. Switching targets previews the pairing. At least one newly added photo must be selected to earn resonance for a new target.

Both modes check the spatial support of small accents. Each qualifying swatch needs at least four pixels in the analysis thumbnail. Distinct colours must be at least five units apart. Built-in samples and manual comparisons do not trigger encounters. You can still export a single or complete five-photo card with any result. Refreshing clears photos.

**First encounters** show the artwork and five colours in a centred dialog. Create a postcard there or return to the result. Each artwork version appears once. Repeat matches only show a brief notification. Turning off 相遇演出 in Settings keeps the brief notification and saves progress without opening the dialog, even on your first encounter.

**Operator archive** tracks encounters per illustration. Operators with at least one recorded version appear under 已相遇. Those with every version recorded also appear under 已集齐. 五色共鸣 finds operators with a five-colour resonance on any version. Combine these filters with class and search. The totals always cover the entire library. Open a version to see its first and latest encounter dates, high matches, and resonance.

## Save progress and switch devices

| Goal | Steps |
| --- | --- |
| Try it immediately | Pick a sample or a photo on your device. Guest progress and preferences stay in this browser. Clearing site data or closing a private session can remove them. |
| Continue on another device | In Settings (设置与账号), register and verify your email or sign in. Choose **合并本机游客进度** to merge guest progress if desired. Sign in with the same account on the other device. |
| Make a backup | Select Export (导出备份) to save JSON. Choose Import (导入备份) in the same catalog. Check the account, catalog and new records before merging. You can opt into restoring preferences separately. |

Old GitHub Pages bookmarks open the same app and retain supported modes and illustration links. Guest saves from the old origin stay there. Existing JSON backups can still be imported. Synced email accounts keep their progress.

If you see **本机已保存 · 等待同步** (saved locally, waiting to sync), keep your browser data. Reconnect and select **立即同步** (Sync now). Wait for **云端已确认** (Cloud confirmed) before switching devices. Guest mode is available once the app loads. Network conditions vary. Keep a JSON copy of important progress.

[Windows preview](guide/WINDOWS.md) · [Local accounts](guide/ACCOUNTS.md) · [Site builds](guide/PAGES.md) · [Local Node preview](guide/CLOUD.md)

## Run locally

To use your own catalog or preview offline, download and extract the [repository](https://github.com/terra-palette/terra-palette.github.io) and install Python 3.11 or later. Preview uses only the Python standard library.

On Windows, double-click `Start-Windows.cmd`. To ignore any local catalog, run the following command in the project root.

```powershell
py -3 tools/preview.py --demo
```

On macOS or Linux, run `python3 tools/preview.py --demo`. Your browser opens a loopback address. Press Ctrl+C in the terminal to stop the server.

| Mode | Content | How to start |
| --- | --- | --- |
| **DEMO** | Original landscapes, fictional characters and paper cranes | Open the live demo or run locally with `--demo` |
| **LOCAL** | Your `Terra-Palette-local.json` and optional WebP files in `local-assets/`. Paper cranes stand in for missing images. | Place the files in the project root and restart the preview without `--demo` |

To maintain files you have permission to use, see the [asset format](guide/ASSETS.md) and run `Update-Assets.cmd`. Choose **3** to preview an import, then type `YES` to apply it. Choose **6** to verify files or **7** to restore the last backup. The updater installs Pillow in a project virtual environment. Node.js 24 is recommended for palette extraction. See [updates and recovery](guide/UPDATES.md).

## Photos and privacy

Your browser resizes photos, samples colours and draws postcards locally. Photos stay on your device. Cloudflare and Neon handle email verification, sign-in and cloud saves. Encounter records, timestamps and preferences can sync. JSON backups exclude photos, captions and login credentials. Save postcards before switching accounts. Exported PNGs include your photos and title. Check the image before sharing it or attaching it to an issue.

[Privacy](PRIVACY.md) · [Report a security issue](SECURITY.md). Optional online checks in the local updater read public metadata. Daily checks are off by default.

## Maintenance and publishing

The [deployment guide](guide/PAGES.md) covers builds, verification and rollback. GitHub Pages serves a [redirect](docs/index.html) from `/docs` on `main`. Cloudflare Pages hosts the only online app. The Python and Node preview servers use [preview.html](docs/preview.html).

[Project checks](.github/workflows/check.yml) verify pushes and pull requests. Once maintainers verify the first manual deployment and enable automatic publishing, the latest verified `main` commit deploys to Cloudflare. Pull requests and feature branches only run checks. Review staged files with the [Windows checklist](guide/WINDOWS.md). Keep private configuration, local assets, photos, backups and personal postcards outside Git.

## Credits and usage

This non-commercial fan project is unaffiliated with the game publisher. No open-source license has been selected for the code. Game data, artwork and user photographs belong to their respective rights holders. Permission to publish game assets remains unconfirmed. Credits do not grant distribution rights. See [attribution](guide/ATTRIBUTION.md) and [licensing](guide/LICENSE.md).
