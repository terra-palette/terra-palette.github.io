![Terra Palette](guide/banner.svg)

**English** · [简体中文](README.zh-CN.md) · [Windows Guide](guide/WINDOWS.md) · [Local Catalog](guide/ASSETS.md) · [Updates & Recovery](guide/UPDATES.md) · [Changelog](CHANGELOG.md)

# Terra Palette

**[Open Terra Palette](https://terra-palette.top/)** · Photos stay on your device · Optional email sync · `v1.0.0`

Which operator's palette matches a coastal train at sunset? Or take five colours you love on a walk and capture each one in real life.

Terra Palette is a non-commercial *Arknights* fan photography colour-matching app that runs entirely in your browser. This edition covers **441 operators, 1,395 illustrations and 441 avatars**, and supports **Simplified Chinese, Traditional Chinese, English, and Japanese** (auto-detected on first visit and switchable anytime from the top bar or Settings; EN / JA / zh-TW packs load on demand and follow each server's live roster by default, with an optional Settings toggle to include unreleased CN outfits). Detailed repository maintenance guides remain in Simplified Chinese.

> Unofficial, non-commercial fan project. *Arknights* artwork © Hypergryph and the respective rights holders. [Sources & Rights](gallery/README.md) · [Artist Credits](gallery/ILLUSTRATORS.md)

## Contents

- [Features at a Glance](#features-at-a-glance)
- [Core Modes](#core-modes)
  - [Color Encounter & Multi-Encounter](#color-encounter--multi-encounter)
  - [Operator Archive & HD Viewer](#operator-archive--hd-viewer)
  - [Color Walk, Live Finder & Local Drafts](#color-walk-live-finder--local-drafts)
- [Creative & Sharing Tools](#creative--sharing-tools)
  - [Postcard Themes & Freeform Studio](#postcard-themes--freeform-studio)
  - [Portable 9:16 Pocket Swatch Cards](#portable-916-pocket-swatch-cards)
  - [Zero-Backend Color Challenge](#zero-backend-color-challenge)
- [How Matching Works](#how-matching-works)
- [Save Progress & Switch Devices](#save-progress--switch-devices)
- [Run Locally](#run-locally)
- [Photos & Privacy](#photos--privacy)
- [Maintenance & Publishing](#maintenance--publishing)
- [Credits & Usage](#credits--usage)

---

## Features at a Glance

![Colour encounter compares the sunset train scene with Mint in Tsukiyoi](guide/screens/en/gallery-match.jpg)

*The coastal train at sunset paired with Mint's **Tsukiyoi** outfit (illustration by ヌードル). All colour extraction and rendering happen locally in your browser.*

| Feature | What you can do |
| --- | --- |
| **Color Encounter & Multi-Encounter** | Drop, paste, or pick any photo to extract 5 OKLab colours and match against 1,395 outfits; closely matched operators within `Δ 0.10` join Double / Triple / Multiple Encounters. |
| **Color Walk + Live Finder + Drafts** | Pick a favourite palette, collect 5 matching real-world photos, use the local rear-camera Live Color Finder, and keep progress safe across reloads in local IndexedDB. |
| **Postcard Themes & Freeform Studio** | Export Standard postcards (**Darkroom / Gallery Paper / Film Border** + date & note) or switch into **Freeform Studio** (4 ratios × 4 frames, drag/scale/rotate portraits, swatches, text, stickers & local PNG overlays). |
| **9:16 Pocket Swatch Cards** | Export phone-sized 1080×1920 lock-screen/gallery reference cards (**Illustrated** & **Minimal Swatches**) with HEX, weights, and outdoor shooting cues. |
| **Zero-Backend Color Challenge** | Copy a static `#challenge/<skinKey>` link + export a 4:5 (1080×1350) invitation card so friends or viewers can try matching that exact palette—no sign-in required. |
| **4-Language UI & Optional Cloud Sync** | Instant **EN / JA / zh-CN / zh-TW** switching, cross-language search, guest-first offline play, JSON backups, and optional email sync with self-service account deletion. |

---

## Core Modes

### Color Encounter & Multi-Encounter

1. In **Encounter**, try the built-in samples or pick your own photo. Select any candidate portrait to preview its closest outfit, tap any photo or target swatch to inspect its exact pairing and copy HEX values, or open **Compare** for the full breakdown.
2. Select **Outfits** to preview another outfit and **Compare Photo** against the same shot. Manual choices never unlock an encounter, though you can always export a postcard.
3. When multiple operators' best illustrations pass all colour gates within `0.10` of the top result, Terra Palette triggers a **Double / Triple / Multiple Encounter** with a swipeable gallery carousel (slanted or grid panels) and a scrollable match lineup.

![Four-operator Multiple Encounters swipeable overview with Pinecone, Mint, Ifrit, and Surtr](guide/screens/en/gallery-multi.jpg)

*Swipeable **Multiple Encounters** reveal (Pinecone, Mint, Ifrit, and Surtr). Tap any panel or swipe left to inspect individual encounter cards, or create a group postcard directly.*

### Operator Archive & HD Viewer

Search **Archive** across English, Simplified Chinese, localized names, operator IDs, and outfit titles, and combine class filters with **Met / Unmet / Complete / Resonant / Multi** progress filters.

Open any outfit and tap the magnifier to inspect it in HD: the online viewer shows the 720 px preview first, then fetches the full PNG on demand with **2× / 3×** zoom and drag-to-pan (Data Saver mode waits until you tap **Load HD**).

### Color Walk, Live Finder & Local Drafts

1. From **Archive**, choose any outfit (such as Guard Amiya · Elite 2) and select **Color Walk**. Start from an empty album or tap **Try Sample Set**. Tap any slot for its target colour and real-world shooting suggestions.
2. **Paired** counts filled slots and **Passed** counts qualifying matches. With 5 different photos (up to 20 in total to keep improving), add a title and export a postcard.
3. **Local IndexedDB Drafts**: Color Walk photos, target outfit, and album title persist automatically in your browser's local IndexedDB (strictly isolated per account, never uploaded, never included in JSON backups, cleared on sign-out/erasure), so switching apps or refreshing outdoors never wipes your album.
4. **Outdoor Live Color Finder**: Tap **Live Finder** in Color Walk to open a local-only rear-camera viewfinder that samples center-reticle OKLab deltas in real time, highlights hits (`Δ ≤ 8`), lets you lock a single target slot, and snaps straight into your walk—with a graceful fallback to the native system camera when permissions are unavailable.

| Operator Archive · Guard Amiya (Elite 2) | Color Walk · Five Sample Scenes |
| --- | --- |
| ![Guard Amiya at Elite 2, illustrated by 唯@W, with outfits, colour weights, Pocket Card, and Challenge actions](guide/screens/en/gallery-palette.jpg) | ![Amiya alongside five sample scenes, with slot colour difference, Pocket Card, Challenge, and Live Finder actions](guide/screens/en/gallery-walk.jpg) |

---

## Creative & Sharing Tools

### Postcard Themes & Freeform Studio

Every postcard dialog (**Single**, **Multi-Encounter**, and **Color Walk**) offers two seamlessly switchable modes:

- **Standard Mode**: Choose between **Darkroom**, **Gallery Paper**, and **Film Border** themes (set your preferred default in **Settings → Display & Effects**, and switch freely per card). Open **Date & Note** for an optional date stamp (with one-click Today fill), short place/note caption (≤ 24 chars), and swatch HEX toggle. Color Walk adds **Auto Grid**, **Spotlight**, and **Tall Strip** layouts while keeping every frame uncropped.
- **Freeform Studio**: Uses your photo directly as the canvas backdrop across **4 aspect ratios** (`3:4`, `4:3`, `1:1`, `9:16`) and **4 frame templates** (**Editorial**, **Polaroid**, **Cinema**, **Gallery**), expanding to a full-screen touch workbench on mobile (`≤ 860 px`). Drag, resize, rotate, flip, reorder, or hide operator art (Multi-Encounter auto-populates up to 6 co-matched operators), comparison swatches (row / column / circular dots), nameplate, custom horizontal/vertical text (coloured from the operator's palette), 6 built-in photography vector stickers, and up to 3 local transparent PNG overlays—while the anchored bottom bar automatically reflects **only the operator portraits currently visible on the canvas** along with their deduplicated artist credits and copyright notice.

![Freeform Postcard Studio desktop workbench showing a 3:4 Polaroid frame with Mint, custom text, washi tape, circular swatches, and layer controls](guide/screens/en/gallery-studio.jpg)

*The **Freeform Postcard Studio** workbench: drag elements or pull the corner handle directly on the canvas, switch frames/ratios anytime, and export crisp full-resolution PNGs locally.*

### Portable 9:16 Pocket Swatch Cards

Tap **Pocket Card** on any Operator Detail or Color Walk page to export a **1080×1920 (9:16)** PNG designed for phone lock screens and photo galleries:

- **Illustrated**: Reserves top clearance for mobile lock-screen clocks, showcases the operator's portrait, and lists all 5 swatches with HEX, weights, accent tags, outdoor shooting cues, and artist credits.
- **Minimal Swatches**: Full-bleed proportional 5-colour bands with adaptive high-contrast ink for fast real-world colour checks outdoors.

![Side-by-side 9:16 Illustrated and Minimal Swatches Pocket Cards for Guard Amiya Elite 2](guide/screens/en/gallery-pocket.jpg)

*Left: **Illustrated** 9:16 lock-screen card. Right: **Minimal Swatches** full-bleed palette wallpaper (Guard Amiya · Elite 2, illustration by 唯@W).*

### Zero-Backend Color Challenge

Tap **Challenge** on any match result, Color Walk target, or Operator Detail page to copy a clean static link (`https://terra-palette.top/#challenge/<skinKey>`) and export a **1080×1350 (4:5)** invitation card (Darkroom or Gallery Paper style) ready for social posts or video comments.

Anyone opening the link sees a welcome card—no sign-in required—and can jump straight into a **single-photo match challenge** (with a live challenge banner & clear celebration, even temporarily allowing an unreleased CN outfit on EN/JA/zh-TW servers) or start a **Color Walk** with that palette.

![4:5 Color Challenge invitation card beside the mobile Color Challenge welcome modal for Guard Amiya Elite 2](guide/screens/en/gallery-challenge.jpg)

*Left: exported 4:5 **Color Challenge** invitation card. Right: what invitees see on mobile when opening the static `#challenge/...` link.*

---

## How Matching Works

**Color Encounter** extracts up to five colours in OKLab from a downscaled thumbnail. It filters clusters below 0.5% visible area and checks spatial support for accents below 5%. Ranking combines perceptual distance, area, chroma, hue consistency, and coverage of all five targets; each operator appears once under their closest outfit.

- **Single Encounter**: Overall cost must be `≤ 10.8`, factoring in chroma and hue consistency so colourful photos favour genuinely same-hue palettes rather than neutral greyscale ramps (monochrome photos remain unaffected). At least three distinct colours must each cover `≥ 3%` of the photo and lie within `12` units of their targets; colourful photos (at least two chromatic swatches) also require at least one same-hue chromatic match. Qualifying matches with cost `≤ 7.4` earn **High Resonance**.
- **Multi-Encounter**: Any additional operator whose best illustration also passes all colour gates within `0.10` of the top result joins a shared encounter (Double / Triple / Multiple Encounters, unlimited simultaneous operators, deterministic in the same browser and catalog). Old `#single` bookmarks redirect to `#encounter`.
- **Five-Colour Resonance (Color Walk)**: Requires five different photos, one per target. Each photo needs at least two distinct colours; each matched colour must cover `≥ 4%` and lie within `8` units of its target. Switching targets previews the pairing; at least one newly added photo must be selected to earn resonance for a new target.
- **Encounter Reveal**: Configurable in Settings to **Off / First / Always** (default **First**). In **First** mode, repeat encounters show a lightweight toast; **Always** opens the reveal card on every qualifying match (labelled **Record Updated** on repeats); **Off** keeps toasts only while still saving progress.

---

## Save Progress & Switch Devices

| Goal | Steps |
| --- | --- |
| **Try immediately** | Open the site and pick a sample or your own photo. Guest progress and preferences stay in this browser (clearing site data or ending a private session removes them). |
| **Sync across devices** | Open **Settings & Account**, register and verify your email (or sign in), and optionally **Merge local guest progress**. Sign in with the same account on your other device. |
| **Manual JSON backup** | Select **Export Backup** to save JSON, or **Import Backup** in the same catalog after reviewing account, catalog, and new record counts. |
| **Delete account** | While signed in, open **Settings → Account Management → Delete Account**, confirm twice, and enter your password to permanently erase cloud progress and your account immediately. Local guest saves and downloaded postcards stay intact. |

Old GitHub Pages bookmarks redirect cleanly to `terra-palette.top` (mirror: `terra-palette.pages.dev`) while retaining supported routes (`#encounter`, `#walk`, `#archive`, `#op/...`, `#challenge/...`). When you see **Saved locally · Pending sync**, keep browser data until you reconnect and tap **Sync Now**.

[Windows Preview](guide/WINDOWS.md) · [Local Accounts](guide/ACCOUNTS.md) · [Site Builds](guide/PAGES.md) · [Local Node Preview](guide/CLOUD.md)

---

## Run Locally

To use your own catalog or preview offline, download the [repository](https://github.com/terra-palette/terra-palette.github.io) and install Python 3.11 or later. The preview server uses only the Python standard library.

On Windows, double-click `Start-Windows.cmd`, or run in the project root:

```powershell
py -3 tools/preview.py --gallery
```

On macOS or Linux, run `python3 tools/preview.py --gallery`. Your browser opens a loopback address; press `Ctrl+C` in the terminal to stop.

| Mode | Content | How to start |
| --- | --- | --- |
| **GALLERY** | Bundled operators, illustrations, and avatars | Production build or local preview with `--gallery` |
| **DEMO** | Original landscapes, fictional characters, and paper cranes | Run locally with `--demo` |
| **LOCAL** | Your `Terra-Palette-local.json` and optional `local-assets/` WebP files (paper cranes fill missing images) | Place files in the project root and restart without `--demo` |

To maintain files you have permission to use, see the [asset format](guide/ASSETS.md) and [updates and recovery](guide/UPDATES.md) guides (`Update-Assets.cmd` uses Pillow in `.venv` and recommends Node.js 24 for palette extraction).

---

## Photos & Privacy

Your browser resizes photos, samples colours, runs Live Color Finder, and renders postcards/studio composites locally. Photos, Color Walk IndexedDB drafts, and custom Freeform Studio overlays never leave your device.

Cloudflare and Neon handle optional email verification, sign-in, and cloud sync (storing only operator/outfit IDs, timestamps, encounter flags, recent multi-encounter history, and settings). JSON backups exclude photos, titles, drafts, and login credentials. Check exported PNGs before sharing them publicly.

[Privacy Policy](PRIVACY.md) · [Security Policy](SECURITY.md)

---

## Maintenance & Publishing

The [deployment guide](guide/PAGES.md) documents builds, verification, and rollback. GitHub Pages serves the [entry redirect](docs/index.html) from `/docs` on `main`; Cloudflare Pages hosts the single online app; local Python and Node servers serve [preview.html](docs/preview.html).

[Project checks](.github/workflows/check.yml) verify every push and pull request across Python checks, palette/encounter/progress/i18n/outdoor/studio unit suites, offline release gate checks, and 13 real Chrome E2E suites. Verified `main` commits deploy automatically to Cloudflare Pages and verify one live HD PNG after publishing.

---

## Credits & Usage

Terra Palette is an independent, non-commercial fan project with no affiliation with or endorsement from Hypergryph. *Arknights* artwork, characters, names, and marks © Hypergryph and their respective rights holders. Crossover content and user photographs remain the property of their respective rights holders.

- Operator illustrations and avatars come from the third-party [ArknightsGameResource](https://github.com/yuanyan3060/ArknightsGameResource) collection. Bundled WebP previews have a long edge of 720 px for illustrations and 128 px for avatars. The online viewer fetches individual PNGs on demand from a [pinned revision](https://github.com/yuanyan3060/ArknightsGameResource/tree/c4da6dc25f41158f05d0163a23526b82de092c50/skin). See [artist credits](gallery/ILLUSTRATORS.md) and the [file inventory](gallery/files.json).
- Names, classes, outfits, and artist metadata reference [ArknightsGameData](https://github.com/Kengxxiao/ArknightsGameData), with on-demand EN / JA / zh-TW localized names synced from a pinned revision of [ArknightsGamedata](https://github.com/ArknightsAssets/ArknightsGamedata). Terra Palette computes the swatches and weights from each illustration. See [sources and processing](gallery/README.md).
- Public availability and attribution confer no rights to game assets. No open-source license has been selected for the code, and any future code license excludes third-party materials. Please check permissions and retain artist credits and copyright notices when sharing postcards.

[Official Game Site](https://ak.hypergryph.com/) · [Attribution](guide/ATTRIBUTION.md) · [Licensing](guide/LICENSE.md) · [Rights & Corrections](https://github.com/terra-palette/terra-palette.github.io/issues)

If you notice a credit error or have a rights request, please open an issue identifying the page, outfit, or file path (without posting personal contact details or IDs) and we will review and update or remove it promptly.
