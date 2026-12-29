'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const P=require('../docs/colors.js'),E=require('../docs/encounter.js')

module.exports=ops=>{
  const shot=(id,p)=>({id,p,pixels:10000,userPhoto:true})
  const color=(value,area=.2,support=1)=>({l:[value/78,0,0],area,w:area,support})
  const exact=op=>shot(op.key,op.p.map(v=>({...v,area:v.w,support:1})))
  for(const op of ops){
    const photo=exact(op),match=P.match(photo.p,op)
    assert.equal(E.single(photo,match).grade,'high')
    assert.equal(E.single({...photo,userPhoto:false},match).earned,false)
    assert.equal(E.single(photo,{...match,rank:1}).earned,false)
    assert.deepEqual(E.single(photo,match),E.single(photo,match))
  }
  function grade(p,cost=0,colors=p,pixels=10000){
    return E.single({...shot('photo',p),pixels},{cost,colors,rank:0})
  }
  const three=[color(10,.03,.5),color(25),color(50)]
  assert.equal(grade(three,7.4).grade,'high')
  assert.equal(grade(three,10.8).grade,'met')
  assert.equal(grade(three,10.8001).grade,'far')
  assert.equal(grade(three,0,[color(23),...three.slice(1)]).grade,'few')
  for(const first of [color(10,.0299),color(10,.03,.49),color(24)]){
    assert.equal(grade([first,...three.slice(1)]).grade,'sparse')
  }
  // Option 2B hue-consistency gate & chroma/hue matchDistance penalties.
  const sw=(hex,area=.2)=>({hex,l:P.fromHex(hex),area,w:area,support:1})
  const greenPhoto=[sw('#102B1B'),sw('#435D53'),sw('#7B825E'),sw('#A7909C'),sw('#D0D2E9')]
  const grayTargets=[sw('#272023'),sw('#5D575C'),sw('#8E775B'),sw('#9F999F'),sw('#D7D1D2')]
  const greenTargets=[sw('#2A2D36'),sw('#5D5E6B'),sw('#8AA267'),sw('#9B9EB3'),sw('#D5DAEC')]
  assert.equal(grade(greenPhoto,9.5,grayTargets).grade,'hue')
  assert.equal(grade(greenPhoto,9.5,grayTargets).earned,false)
  assert.equal(grade(greenPhoto,9.5,greenTargets).earned,true)
  assert(P.matchDistance(sw('#7B825E'),sw('#8E775B'))>P.distance(P.fromHex('#7B825E'),P.fromHex('#8E775B')))
  assert(P.matchDistance(sw('#102B1B'),sw('#24282B'))>P.distance(P.fromHex('#102B1B'),P.fromHex('#24282B')))
  assert.equal(P.matchDistance(sw('#7B825E'),sw('#8AA267')),P.distance(P.fromHex('#7B825E'),P.fromHex('#8AA267')))
  assert.equal(P.matchDistance(sw('#4A4E55'),sw('#52555A')),P.distance(P.fromHex('#4A4E55'),P.fromHex('#52555A')))
  // Monochrome photos rank neutral-grey targets ahead of noticeably chromatic targets.
  assert(P.matchDistance(sw('#747474'),sw('#5A604C'),true)>P.distance(P.fromHex('#747474'),P.fromHex('#5A604C')))
  assert.equal(P.matchDistance(sw('#747474'),sw('#666666'),true),P.distance(P.fromHex('#747474'),P.fromHex('#666666')))
  assert.equal(grade(three,0,three,60).earned,false)
  assert.equal(grade([color(14),color(10),color(18),color(40)]).count,3)
  assert.equal(grade([color(8),color(9),color(10)]).earned,false)
  const op={p:[10,25,40,55,70].map(v=>color(v))}
  const shots=[10,25,40,55,70].map((v,i)=>shot(i,[color(v,.4),color(0,.6)]))
  const first=(p)=>E.walk([shot(0,p),...shots.slice(1)],op)
  const trial=E.walk(shots,op)
  assert.equal(trial.earned,true)
  assert.equal(E.walk(shots.map(t=>({...t,userPhoto:false})),op).count,0)
  assert.equal(E.walk(shots.map(t=>({...t,id:0})),op).count,1)
  assert.equal(first([color(10,1)]).pairs[0].reason,'flat')
  assert.equal(first([color(10,.04,.75),color(0,.96)]).count,5)
  assert.equal(first([color(10,.0399),color(0,.9601)]).count,4)
  assert.equal(first([color(10,.04,.749),color(0,.96)]).pairs[0].reason,'area')
  assert.equal(first([color(18.01),color(0,.8)]).count,4)
  assert.equal(first([color(17.99),color(0,.8)]).count,5)
  // A small exact accent must not displace a slightly less exact qualifying swatch.
  const cover=first([color(10,.039),color(16,.4),color(0,.561)])
  assert.equal(cover.pairs[0].v.area,.4)
  assert.equal(cover.earned,true)
  // Row A fits either target. Row B fits only 10. Cost alone would choose A->10.
  const trap=[shot(0,[color(10),color(18),color(0,.6)]),
    shot(1,[color(16),color(0,.8)]),...shots.slice(2)]
  assert(P.collect(trap,op).some(p=>p.d>8))
  const fixed=E.walk(trap,op)
  assert.equal(fixed.earned,true)
  assert.deepEqual(fixed.pairs.map(p=>p.img.id),[1,0,2,3,4])
  const pool=[]
  let last=0
  for(let i=0;i<=20;i++){
    const result=E.walk(pool,op),used=result.pairs.filter(Boolean)
    assert.equal(used.length,Math.min(i,5))
    assert.equal(new Set(used.map(p=>p.img.id)).size,used.length)
    assert(result.count>=last)
    last=result.count
    pool.push({...trap[i%5],id:i})
  }
  assert.equal(last,5)
  // Multi-encounter tier naming, deduplication, margin boundary and unlimited count.
  assert.equal(E.tier(1),null)
  assert.deepEqual(E.tier(2),{title:'双重相遇',en:'DOUBLE ENCOUNTER'})
  assert.deepEqual(E.tier(3),{title:'三重相遇',en:'TRIPLE ENCOUNTER'})
  assert.deepEqual(E.tier(4),{title:'多重相遇',en:'MULTIPLE ENCOUNTERS'})
  assert.deepEqual(E.tier(9),{title:'多重相遇',en:'MULTIPLE ENCOUNTERS'})
  const basePhoto=shot('m',three)
  const cand=(id,key,cost,colors=three)=>({op:{owner:{id},key},cost,colors,rank:0})
  // #1 fails gate -> empty multi members even if #2 passes.
  assert.equal(E.multi(basePhoto,[cand('o1','k1',11.5),cand('o2','k2',5)]).earned,false)
  // Same operator deduplicated, margin boundary (<= 0.1 + 1e-6), failed color gate excluded.
  const mix=[
    cand('o1','k1_a',6.0),
    cand('o1','k1_b',6.01), // duplicate operator -> skipped
    cand('o2','k2_a',6.05), // within 0.1 -> included
    cand('o3','k3_a',6.08,[color(99),color(98),color(97)]), // fails color gate -> skipped
    cand('o4','k4_a',6.1000005), // within eps -> included
    cand('o5','k5_a',6.10002) // outside margin -> stops
  ]
  const mres=E.multi(basePhoto,mix)
  assert.equal(mres.earned,true)
  assert.deepEqual(mres.members.map(m=>m.r.op.key),['k1_a','k2_a','k4_a'])
  assert.equal(mres.tier.title,'三重相遇')
  // Unlimited simultaneous operators (e.g. 7).
  const seven=Array.from({length:7},(_,i)=>cand('op'+i,'sk'+i,8+i*.01))
  const m7=E.multi(basePhoto,seven)
  assert.equal(m7.members.length,7)
  assert.equal(m7.tier.title,'多重相遇')
  console.log('Encounter gates, multi-encounter rules/tiers, samples, thresholds, deduplication, alternative swatches and assignments OK')
  routeTests()
}

// Drive real navigation and handlers with a minimal DOM. Browser layout is tested separately.
function routeTests(){
  const src=name=>fs.readFileSync('docs/'+name,'utf8')
  const scripts=[...src('preview.html').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1])
  for(const start of ['','#single','#encounter','#walk','#archive','#op/demo_01_1']){
    const noop=()=>{},listeners={},nodes={},writes=[]
    const element=()=>({style:{},children:[],dataset:{},value:'',scrollLeft:0,
      classList:{add:noop,remove:noop,contains:()=>false,toggle:noop},setAttribute:noop,
      closest:element,prepend:noop,insertAdjacentHTML:noop,querySelectorAll:()=>[],querySelector:element,addEventListener:noop,focus:noop})
    const location=new URL('https://example.invalid/?keep=1'+start)
    const history={state:{a:1},pushState(_,title,url){writes.push('push');location.hash=url},
      replaceState(state,title,url){assert.equal(state,this.state);writes.push('replace');location.hash=url}}
    const context=vm.createContext({URL,location,history,innerWidth:1080,scrollY:0,
      document:{querySelectorAll:()=>[],getElementById:id=>nodes[id]??=element(),addEventListener:noop},
      window:{addEventListener:(k,f)=>listeners[k]=f,scrollTo:noop},
      Image:class{},ResizeObserver:class{observe(){}},File:class{},setTimeout:noop,clearTimeout:noop})
    const run=s=>vm.runInContext(s,context)
    for(const script of scripts)run(src(script))
    assert.equal(location.hash,start==='#single'?'#encounter':start)
    assert.deepEqual(writes,start==='#single'?['replace']:[])
    assert.equal(run('page'),({'#walk':'walk','#archive':'archive','#op/demo_01_1':'detail'})[start]||'single')
    assert.equal(location.search,'?keep=1')
    nodes.library.onclick();nodes.many.onclick();nodes.one.onclick()
    assert.equal(location.hash,'#encounter')
    const n=writes.length
    nodes.home.onclick()
    assert.equal(writes.length,n)
    for(const hash of ['#walk','#archive','#encounter']){
      location.hash=hash;listeners.popstate()
      assert.equal(run('page'),hash==='#encounter'?'single':hash.slice(1))
      assert.equal(writes.length,n)
    }
    location.hash='#single';listeners.popstate()
    assert.equal(location.hash,'#encounter')
    assert.equal(writes.at(-1),'replace')
    const previous=writes.length
    listeners.hashchange()
    assert.equal(writes.length,previous)
    location.hash='#walk';listeners.hashchange()
    assert.equal(run('page'),'walk')
    assert.equal(nodes.tryWalk.disabled,false)
    run('busy=true;drawHunt()')
    assert.equal(nodes.tryWalk.disabled,true)
    run('busy=false;drawHunt()')
    assert.equal(nodes.tryWalk.disabled,false)
    location.hash='#single';listeners.hashchange()
    assert.equal(run('page'),'single')
    assert.equal(location.hash,'#encounter')
    assert.equal(writes.length,previous+1)
    assert.equal(run('metric(8.00001,8)'),'>8')
    assert.equal(run('metric(8,8)'),'8.0')
  }
  console.log('Root, #single replacement, #encounter, other deep links and history navigation OK')
}

// The same layout function drives canvas rendering and the hero hit test.
function postcardTests(){
  const {photoLayout:layout,multiArtLayout}=vm.runInNewContext(fs.readFileSync('docs/poster.js','utf8')+'\n({photoLayout,multiArtLayout})')
  const sizes=[[16,9],[4,3],[1,1],[3,4],[9,16]].map(([w,h])=>({w,h}))
  let count=0
  function check(images,mode,hero=0){
    const {boxes,bottom,strip}=layout(images,mode,hero)
    assert.equal(boxes.length,images.length)
    assert.equal(new Set(boxes.map(b=>b.slot)).size,images.length)
    assert(bottom<=5040)
    boxes.forEach(({slot,x,y,w,h},i)=>{
      const img=images[slot]
      assert(w>0&&h>0&&x>=48-1e-6&&x+w<=1152+1e-6&&y>=118&&y+h+strip<=bottom+1e-6)
      assert(Math.abs(w/h-img.w/img.h)<1e-6)
      if(mode!=='hero')assert.equal(slot,i)
      else if(i===0)assert.equal(slot,hero)
      if(mode==='long'&&img.w>img.h)assert.equal(boxes.filter(b=>b.y===y).length,1)
      for(const b of boxes.slice(0,i))assert(b.x+b.w<=x||b.y+b.h+strip<=y)
    })
    count++
  }
  for(let i=0;i<5**5;i++){
    const frames=Array.from({length:5},(_,j)=>sizes[Math.floor(i/5**j)%5])
    check(frames,'auto');check(frames,'long')
    for(let j=0;j<5;j++)check(frames,'hero',j)
  }
  for(const s of sizes)check([s],'auto')
  check(Array(5).fill({w:1,h:100}),'long')
  check(Array(5).fill({w:100,h:1}),'auto')
  let multiCount=0
  for(let n=2;n<=6;n++){
    for(const mode of ['row','hero','grid']){
      for(let h=0;h<(mode==='hero'?n:1);h++){
        const res=multiArtLayout(n,mode,h,200)
        assert.equal(res.boxes.length,n)
        assert.equal(new Set(res.boxes.map(b=>b.slot)).size,n)
        if(mode==='hero')assert.equal(res.boxes[0].slot,h)
        res.boxes.forEach((b,i)=>{
          assert(b.w>0&&b.h>0&&b.x>=48-1e-6&&b.x+b.w<=1152+1e-6&&b.y>=200&&b.y+b.h<=res.bottom+1e-6)
          for(const o of res.boxes.slice(0,i))assert(o.x+o.w<=b.x+1e-6||o.y+o.h<=b.y+1e-6)
        })
        multiCount++
      }
    }
  }
  console.log('Full frames, aspect ratios, margins, target order, multi-art layouts and non-overlap OK:',count,multiCount)
}
postcardTests()
