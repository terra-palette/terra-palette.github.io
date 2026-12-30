![Terra Palette](guide/banner.svg)

[简体中文](README.md) · [Windows guide](guide/WINDOWS.md) · [Local catalog](guide/ASSETS.md) · [Updates and recovery](guide/UPDATES.md) · [Changelog](CHANGELOG.md)

# Terra Palette

**[Open Terra Palette](https://terra-palette.pages.dev/)** · Try it as a guest or sign in with email to sync devices · `v0.3.0-beta.5`

Which palette matches a coastal train at sunset? Or start with five colours you like and see if you can find each one on a walk.

Terra Palette matches your photos to Arknights colour palettes and makes postcards in your browser. This edition covers **441 operators, 1,395 illustrations and 441 avatars**. The web app supports **Simplified Chinese, Traditional Chinese, English, and Japanese** (auto-detected on first visit and switchable anytime from the top bar or Settings; EN / JA / zh-TW language packs load on demand and follow each server's live roster by default, with an optional Settings toggle to include unreleased CN operators and outfits). Detailed repository guides remain in Simplified Chinese.

> Unofficial, non-commercial fan project. Arknights artwork © Hypergryph and the respective rights holders. [Sources and rights](gallery/README.md) · [Artist credits](gallery/ILLUSTRATORS.md)

![Colour encounter compares the sunset train scene with Mint in Tsukiyoi](guide/screens/en/gallery-match.jpg)

*The coastal train at sunset paired with Mint’s Tsukiyoi outfit. Illustration by ヌードル.*

## Make a postcard with the sample images

1. In **Encounter**, choose the sunset sample. Select any of the three portraits to preview that character's closest outfit. Tap a photo swatch or a target colour to see the actual pair, copy either HEX value, or compare all pairs with **Compare**. Colour names are approximate.
2. Select **Outfits** to preview another outfit and **Compare Photo** to compare it with the same photo. **Postcard** makes one PNG for the current selection. Switch portraits to save another card. Manual choices never unlock an encounter.
3. Search **Archive** for Amiya (cross-language search matches EN, CN, and localized names), choose Guard · Elite 2 and select **Color Walk**. Start with an empty album or try **Try Sample Set**. Tap a slot for its target and shooting hints. Tap its detail image to view the complete frame.
4. **Paired** counts filled slots and **Passed** counts qualifying matches. With five different pictures, add a title and select **Postcard** even if the colours do not all qualify. Add more photos to improve the match, up to 20 in total.

**Themes, Layout & Freeform Studio**: Every postcard dialog offers both **Standard** and **Freeform Studio** modes. Standard mode provides three themes (**Darkroom / Gallery Paper / Film Border**, with a configurable default in Settings and instant per-card switching) plus optional date stamp, place/note caption, and swatch HEX toggle. **Freeform Studio** uses your photo directly as the canvas backdrop across four aspect ratios (`3:4`, `4:3`, `1:1`, `9:16`) and four frame templates (**Editorial / Polaroid / Cinema / Gallery**), letting you toggle, drag, resize, rotate, and layer operator artwork (including multiple co-matched operators), comparison swatches, nameplate, custom horizontal/vertical text, built-in vector stickers, and local transparent PNG overlays—while keeping a compact match and copyright footer anchored at the bottom. Color Walk **Layout** offers three compositions (**Auto Grid**, **Spotlight**, **Tall Strip**) that keep every frame at its original aspect ratio.

**Color Challenge (Zero-Backend Static Sharing)**: Tap **Challenge** on any match result, Color Walk target, or operator detail page to copy a clean `#challenge/<skinKey>` link and export a **4:5 (1080×1350) Challenge Invitation Card PNG** ready for social posts or video comments. Anyone who opens the link can immediately try matching that palette with a single photo or start a Color Walk—no sign-in required.

| Operator archive · Amiya, Guard Elite 2 | Color Walk · Five sample scenes |
| --- | --- |
| ![Guard Amiya at Elite 2, illustrated by 唯@W, with her outfits and colour weights](guide/screens/en/gallery-palette.jpg) | ![Amiya alongside five sample scenes, with the difference between the train scene and the third target colour](guide/screens/en/gallery-walk.jpg) |

### Inspect an illustration in HD

Choose an outfit in the [operator archive](https://terra-palette.pages.dev/#archive) and tap the magnifier. The online viewer shows the preview first and then requests that outfit’s PNG. Once **HD** and its pixel dimensions appear, select **2×** or **3×** and drag to pan. Select **Fit** to reset.

- A single PNG can be several MB. If your browser reports Data Saver, tap **Load HD** to request it. If loading fails, the preview stays visible and **Retry** retries the request.
- Try Kichisei · Fantastical Reverie to compare the 622 × 720 preview with the 1845 × 2135 image. Dimensions vary by outfit.
- HD affects viewing only. Palettes, encounters and postcards use the existing data and assets. The local preview can zoom without fetching external art.

## How matching works

Colour encounter extracts up to five colours in OKLab from a thumbnail. It filters out clusters below 0.5% of the visible area and checks spatial support for accents below 5%. Distance, area, saturation and coverage of all five targets determine the ranking. Each of the top three characters appears once, with the closest matching outfit.

**Colour encounter** evaluates the automatic top result for a photo you choose. The overall cost must be at most 10.8, factoring in chroma and hue consistency so colourful photos favour genuinely same-hue palettes instead of neutral greyscale ramps (monochrome photos remain unaffected). At least three distinct colours must each cover 3% or more of the photo and be within 12 units of their respective targets, and colourful photos (at least two chromatic swatches) require at least one chromatic match in the same hue family. Qualifying matches with a cost of 7.4 or less receive the highest grade. Any other operator whose best illustration also passes all colour gates within `0.10` of the top result joins a shared encounter (Double / Triple / Multiple Encounters, unlimited simultaneous operators, deterministic in the same browser and catalog). Old `#single` bookmarks now open `#encounter`.

**Five-colour resonance** requires five different photos, one for each target. Each photo needs at least two distinct colours. The matching colour must cover at least 4% of that photo and be within 8 units of its target. The app maximises the number of qualifying slots before comparing area-adjusted distances. Switching targets previews the pairing. At least one newly added photo must be selected to earn resonance for a new target.

Both modes check the spatial support of small accents. Each qualifying swatch needs at least four pixels in the analysis thumbnail. Distinct colours must be at least five units apart. Built-in samples and manual comparisons do not trigger encounters. You can still export a single or complete five-photo card with any result.

**Pocket Swatch Cards, Live Finder & Local Drafts**: Export a **9:16 Pocket Swatch Card** (Illustrated or Minimal Swatches, with lock-screen clock clearance and real-world shooting cues) from any operator detail or Color Walk page. Color Walk photos and captions automatically persist in **local IndexedDB** (isolated per account, never uploaded, cleared on sign-out/erasure) so refreshing or switching apps outdoors never wipes your album, and an optional **Outdoor Live Color Finder** samples real-time OKLab deltas locally from your rear camera (with a system-camera fallback when camera permissions are unavailable).

**Encounter Reveal** can be set in Settings to **Off / First / Always** (defaults to **First**). On your first encounter, the app displays the artwork and five colours in a centred dialog — or a swipeable carousel starting with a group overview (Double / Triple / Multiple Encounters) followed by individual cards — where you can create a multi-operator (up to 6 operators, 3 layouts) or single postcard. In **First** mode, repeat matches only show a brief notification; **Always** opens the encounter card on every qualifying match (labelled **Record Updated** on repeats); **Off** keeps only the brief notification while still saving progress.

**Operator archive** tracks encounters per outfit. Operators with at least one recorded outfit appear under **Met**. Those with every outfit recorded also appear under **Complete**. **Resonant** and **Multi** filter for five-colour resonance and multi-encounter records. Combine these filters with class and search. The totals always cover the entire library. Open an outfit to see its first and latest encounter dates, high matches, resonance, and multi-encounter companion logs.

## Save progress and switch devices

| Goal | Steps |
| --- | --- |
| Try it immediately | Pick a sample or a photo on your device. Guest progress and preferences stay in this browser. Clearing site data or closing a private session can remove them. |
| Continue on another device | In **Settings & Account**, register and verify your email or sign in. Choose **Merge local guest progress** to merge guest progress if desired. Sign in with the same account on the other device. |
| Make a backup | Select **Export Backup** to save JSON. Choose **Import Backup** in the same catalog. Check the account, catalog and new records before merging. You can opt into restoring preferences separately. |
| Delete account | While signed in, open **Settings → Account Management → Delete Account**, confirm twice and enter your password to permanently erase cloud progress and your account immediately. Local guest saves and downloaded postcards stay intact. |

Old GitHub Pages bookmarks open the same app and retain supported modes and illustration links. Guest saves from the old origin stay there. Existing JSON backups can still be imported. Synced email accounts keep their progress.

If you see **Saved locally · Pending sync**, keep your browser data. Reconnect and select **Sync Now**. Wait for **Cloud synced** before switching devices. Guest mode is available once the app loads. Network conditions vary. Keep a JSON copy of important progress.

[Windows preview](guide/WINDOWS.md) · [Local accounts](guide/ACCOUNTS.md) · [Site builds](guide/PAGES.md) · [Local Node preview](guide/CLOUD.md)

## Run locally

To use your own catalog or preview offline, download and extract the [repository](https://github.com/terra-palette/terra-palette.github.io) and install Python 3.11 or later. Preview uses only the Python standard library.

On Windows, double-click `Start-Windows.cmd`. To ignore any local catalog, run the following command in the project root.

```powershell
py -3 tools/preview.py --gallery
```

On macOS or Linux, run `python3 tools/preview.py --gallery`. Your browser opens a loopback address. Press Ctrl+C in the terminal to stop the server.

| Mode | Content | How to start |
| --- | --- | --- |
| **GALLERY** | Bundled operators, illustrations and avatars | Production build or local preview with `--gallery` |
| **DEMO** | Original landscapes, fictional characters and paper cranes | Run locally with `--demo` |
| **LOCAL** | Your `Terra-Palette-local.json` and optional WebP files in `local-assets/`. Paper cranes stand in for missing images. | Place the files in the project root and restart the preview without `--demo` |

To maintain files you have permission to use, see the [asset format](guide/ASSETS.md) and run `Update-Assets.cmd`. Choose **3** to preview an import, then type `YES` to apply it. Choose **6** to verify files or **7** to restore the last backup. The updater installs Pillow in a project virtual environment. Node.js 24 is recommended for palette extraction. See [updates and recovery](guide/UPDATES.md).

## Photos and privacy

Your browser resizes photos, samples colours and draws postcards locally. Photos stay on your device. Cloudflare and Neon handle email verification, sign-in and cloud saves. Encounter records, timestamps and preferences can sync. JSON backups exclude photos, captions and login credentials. Save postcards before switching accounts. Exported PNGs include your photos and title. Check the image before sharing it or attaching it to an issue.

[Privacy](PRIVACY.md) · [Report a security issue](SECURITY.md). Optional online checks in the local updater read public metadata. Daily checks are off by default.

## Maintenance and publishing

The [deployment guide](guide/PAGES.md) covers builds, verification and rollback. GitHub Pages serves a [redirect](docs/index.html) from `/docs` on `main`. Cloudflare Pages hosts the only online app. The Python and Node preview servers use [preview.html](docs/preview.html).

[Project checks](.github/workflows/check.yml) verify pushes and pull requests. Once maintainers verify the first manual deployment and enable automatic publishing, the latest verified `main` commit deploys to Cloudflare. After deployment, the workflow requests one HD illustration from the live site and verifies the PNG format, file size and dimensions. Pull requests and feature branches only run checks. Review staged files with the [Windows checklist](guide/WINDOWS.md). Keep private configuration, local assets, photos, backups and personal postcards outside Git.

## Credits and usage

Terra Palette is an independent, non-commercial fan project. It has no affiliation with or endorsement from Hypergryph. Arknights artwork, characters, names and marks © Hypergryph and their respective rights holders. Crossover content and photographs remain the property of their respective rights holders.

- Operator illustrations and avatars come from the third-party [ArknightsGameResource](https://github.com/yuanyan3060/ArknightsGameResource) collection. Bundled WebP previews have a long edge of 720 px for illustrations and 128 px for avatars. The online viewer fetches individual PNGs on demand from a [pinned revision](https://github.com/yuanyan3060/ArknightsGameResource/tree/c4da6dc25f41158f05d0163a23526b82de092c50/skin). See [artist credits](gallery/ILLUSTRATORS.md) and the [file inventory](gallery/files.json).
- Names, classes, outfits and artist metadata reference [ArknightsGameData](https://github.com/Kengxxiao/ArknightsGameData), with on-demand EN / JA / zh-TW localized names synced from a pinned revision of [ArknightsGamedata](https://github.com/ArknightsAssets/ArknightsGamedata). Terra Palette computes the swatches and weights from each illustration. See [sources and processing](gallery/README.md).
- Public availability and attribution confer no rights to game assets. No open-source license has been selected for the code. Any future code license excludes third-party materials. Please check permissions and retain credits when sharing postcards.

[Official game site](https://ak.hypergryph.com/) · [Attribution](guide/ATTRIBUTION.md) · [Licensing](guide/LICENSE.md) · [Rights and corrections](https://github.com/terra-palette/terra-palette.github.io/issues)

Please identify the page, outfit or file in question. We will review reports promptly and correct, restrict or remove the content as appropriate. Please leave personal information out of public reports.
