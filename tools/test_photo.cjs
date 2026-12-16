'use strict'
// Run with node tools/check.cjs. All pixels are synthetic, at analysis resolution.
const assert=require('node:assert/strict')
const P=require('../docs/colors.js')

function testPhotos(ops){
  const target=ops.find(o=>o.key==='demo_01_1')
  const red=target.p[2].hex
  const gray='#808080'
  const quad=['#19172A','#41485C','#FABE74','#FFF2C2']
  const rgb=hex=>Buffer.from(hex.slice(1),'hex')
  const pixel=(hex,w=1)=>({hex,w,l:P.fromHex(hex)})
  function frame(n,tiles=[gray],scatter=false){
    const bytes=Buffer.alloc(40000,255)
    const fill=tiles.map(rgb)
    for(let i=0;i<10000;i++){
      const quadrant=Number(i%100>=50)+2*Number(i>=5000)
      bytes.set(fill[quadrant%tiles.length],i*4)
    }
    for(let i=0;i<n;i++){
      const at=scatter?(1315+3719*i)%10000:1315+100*Math.floor(i/25)+i%25
      bytes.set(rgb(red),4*at)
    }
    return bytes
  }
  const sample=(...args)=>P.extract(frame(...args),100,100)
  const best=p=>ops.map(op=>P.match(p,op)).sort((a,b)=>a.cost-b.cost)[0].op.key
  function stable(a,b){
    assert.equal(best(a),best(b))
    for(const op of ops)assert(Math.abs(P.match(a,op).cost-P.match(b,op).cost)<.02)
  }
  // A fifth, one-pixel colour used to switch this example's winner and
  // discard coverage penalties for all 16 variants.
  stable(sample(0,quad),sample(1,quad))
  stable(sample(49,quad),sample(50,quad))
  stable(sample(499,quad),sample(500,quad))
  assert.equal(sample(1).length,1)
  assert.equal(sample(49).length,1)
  assert.equal(sample(100,[gray],true).length,1)
  assert.equal(sample(100).length,2)
  let previous=-1
  for(const n of [50,51,100,199,200,201,300,499,500,501]){
    const p=sample(n), point=p.find(c=>c.hex===red)
    assert.equal(point.area,n/10000)
    assert(point.support>=previous && point.support<=1)
    previous=point.support
    assert(Math.abs(p.reduce((sum,c)=>sum+c.w,0)-1)<1e-10)
    assert.deepEqual(p,sample(n))
    for(const c of p){
      const k=Math.floor(c.y*100)*100+Math.floor(c.x*100)
      assert.deepEqual(frame(n).subarray(k*4,k*4+3),rgb(c.hex))
    }
    for(const op of ops){
      const r=P.match(p,op)
      assert(Number.isFinite(r.cost))
      assert.equal(new Set(r.colors).size,p.length)
    }
  }
  assert.equal(previous,1)
  // No photo suppression in the transparent illustration pipeline.
  assert.deepEqual(P.extract(frame(1),100,100,true).map(t=>[t.hex,t.w]).sort(),
                   [[gray,.9999],[red,.0001]].sort())
  const mixed=Buffer.alloc(40000,255)
  for(let i=0;i<10000;i++)mixed.set(rgb(target.p[Math.floor(i/2000)].hex),4*i)
  mixed.set(rgb('#00FF00'),4*1315)
  assert.deepEqual(P.extract(mixed,100,100).map(c=>c.hex).sort(),target.p.map(c=>c.hex).sort())
  const tiny=P.extract(Buffer.from([1,2,3,255]),1,1)
  assert.equal(tiny[0].w,1)
  assert.equal(P.match([],target).cost,Infinity)
  assert(P.collect([{p:[]}],target).every(x=>x===null))

  const shots=n=>target.p.map((v,i)=>({id:i,p:i===2?sample(n):[pixel(v.hex)]}))
  const pick=n=>P.collect(shots(n),target)[2]
  assert.equal(pick(1).v.hex,gray)
  assert.equal(pick(1).d,pick(0).d)
  assert.equal(pick(200).d,0)
  assert(pick(200).cost>pick(200).d)
  assert.equal(pick(500).cost,0)
  assert(Math.abs(pick(499).cost-pick(500).cost)<.01)
  // A full area near-match beats an exact but very small spot. The UI
  // continues to show the real distance, independent of the selection cost.
  const album=shots(200)
  album.push({id:5,p:[pixel('#E4694C')]})
  assert.equal(P.collect(album,target)[2].img.id,5)
  let last=Infinity
  for(let i=album.length;i<=20;i++){
    const selected=P.collect(album,target)
    assert.equal(new Set(selected.map(x=>x.img)).size,5)
    let total=0
    selected.forEach((x,j)=>{
      assert.equal(x.d,P.distance(x.v.l,target.p[j].l))
      assert(x.cost>=x.d)
      total+=x.cost
    })
    assert(total<=last+1e-7)
    last=total
    album.push({id:i,p:sample(50+i*21)})
  }
  console.log('Photo noise, coverage, area boundaries, pins, portraits and walk costs OK')
}
module.exports=testPhotos
