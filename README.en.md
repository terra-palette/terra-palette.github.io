![Terra Palette](guide/banner.svg)

[简体中文](README.md) · [Windows guide](guide/WINDOWS.md) · [Local catalog](guide/ASSETS.md) · [Updates and recovery](guide/UPDATES.md) · [Changelog](CHANGELOG.md)

# Terra Palette

**[Guest site](https://terra-palette.github.io/)** · **[Cloud accounts and sync · Beta](https://terra-palette.pages.dev/)** · `v0.3.0-beta.4`

Which palette matches a coastal train at sunset? Or start with five colours you like and see if you can find each one on a walk.

Terra Palette is an unofficial photography and colour tool inspired by Arknights. Both sites let you make postcards in your browser with **eight fictional characters, 16 hand-picked palettes and five original landscapes**. Each paper crane shows the colours of one palette. The demo and repository contain no game illustrations, avatars or full game catalog. The interface and detailed guides are in Simplified Chinese.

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
| Try it without signing in | On the guest site, try a sample or choose your own photo. Progress and preferences stay in this browser. Clearing site data or closing a private session may remove them. |
| Continue on another device | On the account site, open Settings (设置与账号), select Register (注册), verify your email and sign in. Use the same account on your other devices. |
| Bring your guest progress across | Export a JSON backup (导出备份) on the guest site. Sign in on the account site and select Import backup (导入备份). Check the account, collection and new records before confirming. Applying preferences is optional. |

The two sites have separate guest saves. If you used the account site as a guest, sign in there and choose **合并本机游客进度** to merge that progress. To return to the guest site, export a JSON backup and import it into the same collection there.

If you see **本机已保存 · 等待同步** (saved locally, waiting to sync), keep your browser data. Reconnect and choose **立即同步** (Sync now). Wait for **云端已确认** (Cloud confirmed) before switching devices. Speed can vary by network. The guest site works independently of the account service.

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

GitHub Pages [logs visitor IP addresses for security](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) when you visit the guest site. Optional online checks in the local updater read public metadata without downloading game artwork. Daily checks are off by default.

## Maintenance and publishing

GitHub Pages serves DEMO from `/docs` on `main`, starting at the generated [index.html](docs/index.html). The local Python and Node servers use [preview.html](docs/preview.html). After changing shared sources, [rebuild and check the guest site](guide/PAGES.md). The account site is maintained separately. The web app and local updater share the [colour algorithms](docs/colors.js). The [preview server](tools/preview.py) listens on loopback and serves the local catalog from memory.

Maintainers can find the Git and test checklist in the [Windows guide](guide/WINDOWS.md). [Project checks](.github/workflows/check.yml) use read-only access and do not deploy the site. Keep private assets, photos, backups and personal postcards out of Git and `docs/`.

## Credits and usage

This non-commercial fan project is unaffiliated with the game publisher. No open-source license has been selected for the code. Game data, artwork and user photographs belong to their respective rights holders. Permission to publish game assets remains unconfirmed. Credits do not grant distribution rights. See [attribution](guide/ATTRIBUTION.md) and [licensing](guide/LICENSE.md).
