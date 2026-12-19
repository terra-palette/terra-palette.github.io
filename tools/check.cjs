const vm = require("node:vm")
const assert = require('node:assert/strict')
const fs=require('node:fs'), P=require('../docs/colors.js')
const raw=fs.readFileSync('docs/catalog.js','utf8')
assert(raw.includes('const LOCAL_MODE = false'))
const catalog=JSON.parse(raw.split('const OPERATORS = ')[1])
assert(catalog.length>=3 && catalog.every(o=>/^demo_[0-9]+$/.test(o.id)))
assert.equal(catalog.length,new Set(catalog.map(o=>o.id)).size)
const emblem = vm.runInNewContext(fs.readFileSync("docs/emblems.js","utf8") + "\nemblem")
const ops=catalog.flatMap(o=>o.skins.map(s=>({...s,n:o.n})))
assert.equal(ops.length,new Set(ops.map(s=>s.key)).size)
for(const o of catalog){
  assert(o.skins.length&&o.skins[0].type==='初始')
  assert(o.skins.length >= 2 && !o.hasFace)
}
console.log('Operators',catalog.length,'Illustrations',ops.length,'Distinct palettes',new Set(ops.map(o=>o.p.map(t=>t[0]).join())).size)
for(const op of ops){
  assert(!op.hasArt && /^demo_[0-9]+_[0-9]+$/.test(op.key))
  assert(op.p.every(([hex, w])=>/^#[A-F0-9]{6}$/.test(hex)&&w>=0&&w<=1))
  assert.equal(op.p.length,5)
  assert(Math.abs(1-op.p.reduce((s,t)=>s+t[1],0))<.001)
  op.p=op.p.map(([hex,w])=>({hex,w,l:P.fromHex(hex)}))
  const uri=emblem(op)
  assert.match(uri,/^data:image\/svg\+xml;charset=utf-8,/)
  const svg=decodeURIComponent(uri.split(",")[1])
  assert(!svg.includes("undefined") && op.p.every(c=>svg.includes(c.hex)))
  const r=P.match(op.p,op)
  assert(r.cost<1e-6)
  assert.equal(new Set(r.colors).size,5)
}
console.log('Palettes, weight sums, identity and 1:1 pairing OK:',ops.length)
const one=P.extract(Uint8Array.of(200,123,1,255,200,123,1,255,255,0,0,0),3,1)
assert.equal(one.length,1)
assert.equal(one[0].hex,'#C87B01')
assert(ops.every(o=>Number.isFinite(P.match(one,o).cost)))
assert.equal(P.extract(new Uint8Array(400),10,10).length,0)
assert.equal(P.assign([[2,3],[3,100]]).cost,6)
const op=ops[0]
let pool=[],last=Infinity
for(let i=0;i<=20;i++){
  const picked=P.collect(pool,op).filter(Boolean)
  assert.equal(picked.length,Math.min(5,i))
  assert.equal(picked.length,new Set(picked.map(t=>t.img)).size)
  if(i>=5){
    let sum=picked.reduce((s,c)=>s+c.d,0)
    assert(sum<=last+1e-7)
    last=sum
  }
  // Different photos can have identical palettes; each input has a distinct identity.
  pool.push({id: i, p: ops[(i*13)%ops.length].p})
}
console.log('Monochrome, transparency, greedy trap, 0–20 photos, no repeats and non-increasing cost OK')

const build=require('./build_palettes.cjs')
for(const rgb of [[0,0,0],[255,255,255],[134,135,134],[90,8,234]]){
  const sample={width:2,height:1,rgba:Buffer.from([...rgb,255,255,0,0,0]).toString('base64')}
  const generated=build(sample)
  assert.deepEqual(generated,build(sample))
  assert.equal(generated.count,1)
  assert.equal(generated.p.length,5)
  assert(generated.p.every(([hex,w])=>hex==='#'+Buffer.from(rgb).toString('hex').toUpperCase()&&w>0))
  assert.equal(generated.p.reduce((sum,t)=>sum+t[1],0),1)
}
assert.throws(()=>build({width:1,height:1,rgba:'AAAAAA=='}),/No visible pixels/)
console.log('Portrait extraction, extreme luminance, low chroma, deterministic padding and alpha OK')

require('./test_photo.cjs')(ops)
require('./test_encounter.cjs')(ops)
require('./test_progress.cjs')
