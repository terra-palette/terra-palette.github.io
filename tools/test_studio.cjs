'use strict'
// Unit tests for Step 28B Freeform Postcard Studio geometry, layer limits, z-order, hit testing, and credit aggregation.
const assert = require('node:assert/strict')
const Studio = require('../docs/studio.js')

// 1. All 4 ratios x 4 templates produce clean non-overlapping stage & fixed copyright footer
for (const ratioId of Object.keys(Studio.RATIOS)) {
  for (const tplId of Studio.TEMPLATES) {
    const lay = Studio.frameLayout(ratioId, tplId)
    const spec = Studio.RATIOS[ratioId]
    assert.equal(lay.W, spec.w)
    assert.equal(lay.H, spec.h)
    assert(lay.stage.x >= 0 && lay.stage.y >= 0)
    assert(lay.stage.w > 400 && lay.stage.h > 400)
    assert(lay.stage.x + lay.stage.w <= lay.W)
    assert(lay.stage.y + lay.stage.h <= lay.footer.y + 1)
    assert(lay.footer.h >= 100 && lay.footer.y + lay.footer.h <= lay.H)
  }
}

// 2. State initialization, layer caps, clamping, z-order, and deletion safety
const st = Studio.createState({ defaultTheme: 'gallery', hasPhotoColors: true })
assert.equal(st.template, 'gallery')
assert.equal(st.layers.length, 3)
assert.equal(st.layers.every(l => l.core), true)
assert.equal(Studio.removeLayer(st, 'art-0'), false, 'core layers cannot be deleted')

// Text cap (max 3) and 40-char trim
const t1 = Studio.addTextLayer(st, '  ' + 'A'.repeat(60), '#FFFFFF')
assert.equal(t1.text.length, 40)
assert(Studio.addTextLayer(st, 'Second', '#5BD7FF'))
assert(Studio.addTextLayer(st, 'Third', '#FFD28A'))
assert.equal(Studio.addTextLayer(st, 'Fourth', '#FFFFFF'), null, 'enforces max 3 texts')

// Sticker cap (max 5)
for (let i = 0; i < 5; i++) assert(Studio.addStickerLayer(st, Studio.STICKERS[i], '#FFFFFF'))
assert.equal(Studio.addStickerLayer(st, 'spark', '#FFFFFF'), null, 'enforces max 5 stickers')

// Custom image cap (max 3)
for (let i = 0; i < 3; i++) assert(Studio.addImageLayer(st, { id: 'img' + i, w: 300, h: 200, name: 'pic' + i }))
assert.equal(Studio.addImageLayer(st, { id: 'img3', w: 100, h: 100 }), null, 'enforces max 3 custom images')

// Multi-operator art layer deduplication & cap (up to 6)
assert.equal(Studio.addOperatorLayer(st, 0, 7), null, 'dedupes existing opIdx 0')
for (let i = 1; i < 6; i++) assert(Studio.addOperatorLayer(st, i, 7))
assert.equal(Studio.addOperatorLayer(st, 6, 7), null, 'enforces max 6 operator layers')
const multiInit = Studio.createState({ initialOps: 4 })
assert.equal(multiInit.layers.filter(l => l.type === 'art').length, 4, 'auto-populates 4 co-matched operators')

// Z-order move & delete custom layer
const topId = st.layers[st.layers.length - 1].id
assert.equal(Studio.moveLayerOrder(st, topId, 1), false, 'cannot move past top')
assert.equal(Studio.moveLayerOrder(st, topId, -1), true)
assert.equal(Studio.removeLayer(st, t1.id), true)

// Clamping
const clamped = Studio.clampLayer({ x: 9, y: -9, scale: 99, rot: 400, opacity: -1 })
assert(clamped.x <= 1.08 && clamped.y >= -0.08 && clamped.scale <= 2 && clamped.rot <= 180 && clamped.opacity >= 0.15)

// 3. Hit testing (topmost wins; empty falls back to 'bg')
const boxes = [
  { id: 'art-0', x: 100, y: 100, w: 300, h: 300 },
  { id: 'txt-1', x: 150, y: 150, w: 100, h: 50 }
]
assert.equal(Studio.hitTest(boxes, 180, 170), 'txt-1')
assert.equal(Studio.hitTest(boxes, 110, 110), 'art-0')
assert.equal(Studio.hitTest(boxes, 10, 10), 'bg')

// 4. Credit aggregation strictly tracks ONLY visible operators on canvas
const fakeOps = [
  { hasArt: true, by: '温泉瓜' },
  { hasArt: true, by: '唯@W' },
  { hasArt: true, by: '温泉瓜' },
  { hasArt: true, by: '唯@W' },
  { hasArt: true, by: '温泉瓜' },
  { hasArt: true, by: '唯@W' },
  { hasArt: false, by: '' }
]
const cr1 = Studio.activeCredits(st, fakeOps, true, k => k)
assert.equal(cr1.illustrated, true)
assert.equal(cr1.hasVisibleArt, true)
assert.equal(cr1.line, 'ILLUST.  温泉瓜 / 唯@W')
// Hide all layers with 唯@W (opIdx 1, 3, 5) -> only 温泉瓜 remains credited!
for (const l of st.layers) if (l.type === 'art' && (l.opIdx === 1 || l.opIdx === 3 || l.opIdx === 5)) l.visible = false
const crPartial = Studio.activeCredits(st, fakeOps, true, k => k)
assert.equal(crPartial.line, 'ILLUST.  温泉瓜', 'only visible operators credited')
// Hide all operator art -> no artist credit shown
for (const l of st.layers) if (l.type === 'art') l.visible = false
const crHidden = Studio.activeCredits(st, fakeOps, true, k => k)
assert.equal(crHidden.hasVisibleArt, false)
assert.equal(crHidden.line, '', 'no artist credit when all portraits hidden')
const crDemo = Studio.activeCredits(Studio.createState(), [fakeOps[6]], false, k => k === 'art.craneCredit' ? '五色纸鹤' : k)
assert.equal(crDemo.illustrated, false)
assert.equal(crDemo.line, '五色纸鹤')

console.log('PostcardStudio 4x4 frameLayouts, layer limits/order/hitTest, and copyright credits OK')
