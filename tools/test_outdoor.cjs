'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const P=require('../docs/colors.js')
const WalkDrafts=require('../docs/drafts.js')
const ColorFinder=require('../docs/camera.js')

// 1. WalkDrafts: key isolation, serialization, quota cap, and validation
assert.notEqual(WalkDrafts.keyOf('demo','guest'),WalkDrafts.keyOf('demo','userA'))
assert.notEqual(WalkDrafts.keyOf('demo','guest'),WalkDrafts.keyOf('local','guest'))

const samplePhoto=(id,len=200)=>({
  id,userPhoto:true,url:'data:image/jpeg;base64,'+'A'.repeat(len),w:800,h:600,pixels:10000,
  p:[{hex:'#335577',area:.4,x:.5,y:.5,px:4000,l:P.fromHex('#335577')}]
})
assert.equal(WalkDrafts.serialize('demo_01_0','',[{...samplePhoto('x'),userPhoto:false}]),null,'demo photos are never persisted')
const ser=WalkDrafts.serialize('demo_01_0','A'.repeat(40),[samplePhoto('p1'),samplePhoto('p2')])
assert.equal(ser.v,1)
assert.equal(ser.goalKey,'demo_01_0')
assert.equal(ser.title.length,24,'title capped')
assert.equal(ser.photos.length,2)
const validated=WalkDrafts.validateRecord(ser)
assert.equal(validated.photos.length,2)
assert.equal(validated.photos[0].userPhoto,true)
assert.equal(WalkDrafts.validateRecord({v:2,photos:ser.photos}),null,'reject unknown version')
assert.equal(WalkDrafts.validateRecord({v:1,photos:[{url:'https://evil.invalid/a.jpg',w:10,h:10,p:[{hex:'#112233'}]}]}),null,'reject non-data url')

// Enforce 20-photo cap and 18MB quota guard
const many=Array.from({length:25},(_,i)=>samplePhoto('p'+i,100))
assert.equal(WalkDrafts.serialize('demo_01_0','',many).photos.length,20)
const huge=Array.from({length:10},(_,i)=>samplePhoto('h'+i,2*1024*1024))
assert.deepEqual(WalkDrafts.serialize('demo_01_0','',huge),{oversized:true})

// 2. ColorFinder: RGB->HEX, OKLab evaluation, and center sampling
assert.equal(ColorFinder.toHex(255,0,15),'#FF000F')
assert.equal(ColorFinder.toHex(-5,300,127.6),'#00FF80')
const targets=['#1D2B3A','#C84B31','#4E9F3D','#E8C547','#EAE6DF'].map(hex=>({hex,l:P.fromHex(hex)}))
const hit=ColorFinder.evaluate([0x4E,0x9F,0x3D],targets,8,P)
assert.equal(hit.bestIndex,2)
assert.equal(hit.matched,true)
assert.equal(hit.quality,'hit')
assert(hit.bestDistance<1e-6)
const far=ColorFinder.evaluate([255,0,255],targets,8,P)
assert.equal(far.matched,false)
assert.equal(far.quality,'far')

const fakeCtx={
  getImageData(x,y,w,h){
    const data=new Uint8ClampedArray(w*h*4)
    for(let i=0;i<data.length;i+=4){data[i]=100;data[i+1]=150;data[i+2]=200;data[i+3]=255}
    return {data}
  }
}
assert.deepEqual(ColorFinder.sampleCenter(fakeCtx,100,100,.2),[100,150,200])

// 3. pocketCardLayout: 1080x1920 geometry, top lock-screen clearance, and non-overlap
const pocketLayout=vm.runInNewContext(fs.readFileSync('docs/poster.js','utf8')+'\npocketCardLayout')
for(const style of ['art','minimal']){
  const lay=pocketLayout(style)
  assert.equal(lay.W,1080,style+' width')
  assert.equal(lay.H,1920,style+' height')
  assert.equal(lay.bands.length,5,style+' 5 bands')
  if(style==='art'){
    assert(lay.headY>=140,'clock safe clearance')
    assert(lay.artBox.y+lay.artBox.h<lay.bands[0].y,'art clears bands')
  }else{
    assert(lay.bands[0].y>=220,'minimal clock safe clearance')
  }
  for(let i=0;i<lay.bands.length;i++){
    const b=lay.bands[i]
    assert(b.x>=0&&b.x+b.w<=lay.W&&b.h>=120,'band bounds '+style+' '+i)
    if(i>0)assert(b.y>=lay.bands[i-1].y+lay.bands[i-1].h,'no overlap '+style+' '+i)
  }
  const last=lay.bands[4]
  assert(last.y+last.h<=lay.footY&&lay.footY<lay.H-80,'footer inside frame '+style)
}
console.log('WalkDrafts, ColorFinder OKLab sampling, and 9:16 pocketCardLayout (art + minimal) OK')
