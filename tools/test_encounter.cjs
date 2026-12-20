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
  assert.equal(grade(three,7).grade,'high')
  assert.equal(grade(three,10).grade,'met')
  assert.equal(grade(three,10.0001).grade,'far')
  assert.equal(grade(three,0,[color(23),...three.slice(1)]).grade,'few')
  for(const first of [color(10,.0299),color(10,.03,.49),color(24)]){
    assert.equal(grade([first,...three.slice(1)]).grade,'sparse')
  }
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
  console.log('Encounter gates, samples, thresholds, deduplication, alternative swatches and assignments OK')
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
  const layout=vm.runInNewContext(fs.readFileSync('docs/poster.js','utf8')+'\nphotoLayout')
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
  console.log('Full frames, aspect ratios, margins, target order and non-overlap OK:',count)
}
postcardTests()
