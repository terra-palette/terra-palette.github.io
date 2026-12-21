'use strict'
// One bounded batch of downsampled RGBA images per invocation.
const assert = require('node:assert/strict')
const Palette = require('../docs/colors.js')

function build({width, height, rgba}) {
  for (const n of [width,height]) assert(Number.isInteger(n) && n>0 && n<=144)
  const bytes = Buffer.from(rgba, 'base64')
  assert.equal(bytes.length,width*height*4)
  const colors = Palette.portrait(bytes,width,height).map(({hex,w,accent})=>[hex,w,accent])
  const count = colors.length
  if (!count) throw Error('No visible pixels')
  // Split the heaviest area without inventing hues or changing its total weight.
  while (colors.length < 5) {
    const largest = colors.reduce((a,b)=>a[1]>=b[1]?a:b)
    largest[1] /= 2
    colors.splice(colors.indexOf(largest),0,[...largest])
  }
  return {count,accents:colors.flatMap((c,i)=>c[2]?[i]:[]),p:colors.map(([hex,w])=>[hex,Number(w.toFixed(7))])}
}

module.exports = build
if (require.main === module) {
  const input = JSON.parse(require('node:fs').readFileSync(0,'utf8'))
  process.stdout.write(JSON.stringify(input.map(build)))
}
