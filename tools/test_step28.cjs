'use strict'
// Unit tests for Step 28: postcard themes, optional metadata formatting,
// static Color Challenge URL/key sanitization, and 4:5 invitation card layout.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')

const posterSrc = fs.readFileSync('docs/poster.js', 'utf8')
const api = vm.runInNewContext(
  posterSrc + '\n({postcardThemeSpec,readDefaultPostcardTheme,saveDefaultPostcardTheme,formatPostcardMeta,todayStamp,parseChallengeKey,challengeUrl,challengeCardLayout})'
)

// 1. Postcard theme specs (dark, gallery, film, fallback)
for (const id of ['dark', 'gallery', 'film']) {
  const th = api.postcardThemeSpec(id)
  assert.equal(th.id, id)
  assert.match(th.bg, /^#[0-9A-Fa-f]{6}$/)
  assert.match(th.ink, /^#[0-9A-Fa-f]{6}$/)
  assert.match(th.accent, /^#[0-9A-Fa-f]{6}$/)
  assert.match(th.muted, /^#[0-9A-Fa-f]{6}$/)
  assert(th.swatchH >= 36 && th.swatchH <= 60)
  assert(th.swatchMultiH >= 34 && th.swatchMultiH <= 56)
}
assert.equal(api.postcardThemeSpec('unknown').id, 'dark')
assert.equal(api.postcardThemeSpec('dark').light, false)
assert.equal(api.postcardThemeSpec('dark').logoBadge, false)
assert.equal(api.postcardThemeSpec('gallery').light, true)
assert.equal(api.postcardThemeSpec('gallery').darkCard, false)
assert.equal(api.postcardThemeSpec('gallery').logoBadge, true)
assert.equal(api.postcardThemeSpec('film').light, true)
assert.equal(api.postcardThemeSpec('film').darkCard, true)
assert.equal(api.postcardThemeSpec('film').logoBadge, true)

// 1b. Default postcard theme persistence helper
const memStore = (() => {
  const m = new Map()
  return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }
})()
assert.equal(api.readDefaultPostcardTheme(memStore), 'dark')
assert.equal(api.saveDefaultPostcardTheme('gallery', memStore), 'gallery')
assert.equal(api.readDefaultPostcardTheme(memStore), 'gallery')
assert.equal(api.saveDefaultPostcardTheme('film', memStore), 'film')
assert.equal(api.readDefaultPostcardTheme(memStore), 'film')
assert.equal(api.saveDefaultPostcardTheme('invalid', memStore), 'dark')
assert.equal(api.readDefaultPostcardTheme(memStore), 'dark')

// 2. Metadata formatting & length caps
assert.equal(api.formatPostcardMeta('', ''), '')
assert.equal(api.formatPostcardMeta(' 2026.12.30 ', ''), '2026.12.30')
assert.equal(api.formatPostcardMeta('', '  湘南海岸  '), '湘南海岸')
assert.equal(api.formatPostcardMeta('2026.12.30', '傍晚 · 湘南海岸'), '2026.12.30   ·   傍晚 · 湘南海岸')
assert.equal(api.formatPostcardMeta('12345678901234567890', 'a'.repeat(40)), '1234567890123456   ·   ' + 'a'.repeat(24))
assert.match(api.todayStamp(), /^\d{4}\.\d{2}\.\d{2}$/)

// 3. Challenge key sanitization & URL generation
for (const good of ['demo_01_1', 'char_002_amiya_1', 'char_002_amiya_sale-21', 'char_1001_amiya2_sale-16_sp']) {
  assert.equal(api.parseChallengeKey(good), good)
}
for (const bad of ['', '   ', '../etc', 'char_002_amiya_1?x=1', 'char_002_amiya_1#a', '<script>', 'op/demo_01_1', 'char_002_' + 'a'.repeat(90)]) {
  assert.equal(api.parseChallengeKey(bad), '', 'rejects ' + bad)
}
assert.equal(
  api.challengeUrl({ key: 'char_002_amiya_sale-21' }, { protocol: 'https:', origin: 'https://terra-palette.pages.dev', pathname: '/' }),
  'https://terra-palette.pages.dev/#challenge/char_002_amiya_sale-21'
)
assert.equal(
  api.challengeUrl({ key: 'demo_01_1' }, { protocol: 'https:', origin: 'https://example.invalid', pathname: '/index.html' }),
  'https://example.invalid/#challenge/demo_01_1'
)
assert.equal(
  api.challengeUrl({ key: 'demo_01_1' }, { protocol: 'file:', origin: 'null', pathname: '/D:/app/preview.html' }),
  'https://terra-palette.pages.dev/#challenge/demo_01_1'
)
assert.equal(api.challengeUrl({ key: 'bad?key=1' }, { protocol: 'https:', origin: 'https://example.invalid', pathname: '/' }), 'https://terra-palette.pages.dev/')

// 4. 4:5 (1080x1350) Challenge invitation card non-overlapping geometry
const lay = api.challengeCardLayout()
assert.equal(lay.W, 1080)
assert.equal(lay.H, 1350)
assert.equal(lay.bands.length, 5)
assert(lay.heroBox.y >= 110 && lay.heroBox.y + lay.heroBox.h < lay.bands[0].y)
for (let i = 0; i < 5; i++) {
  const b = lay.bands[i]
  assert.equal(b.slot, i)
  assert(b.x >= lay.margin && b.x + b.w <= lay.W - lay.margin)
  if (i > 0) assert(b.y > lay.bands[i - 1].y + lay.bands[i - 1].h)
}
const lastBand = lay.bands[4]
assert(lay.ctaBox.y > lastBand.y + lastBand.h)
assert(lay.footY > lay.ctaBox.y + lay.ctaBox.h)
assert(lay.footY + 34 < lay.H - 12, 'stacked 2-line copyright footer fits cleanly inside 1350px')

console.log('Postcard themes (dark/gallery/film), metadata formatting, challenge links, and 4:5 card layout OK')
