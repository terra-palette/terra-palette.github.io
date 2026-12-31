'use strict'
// One application build. GitHub Pages serves only the hand-written entry point.
const fs=require('node:fs'),crypto=require('node:crypto'),vm=require('node:vm'),z=require('node:zlib')
const path=require('node:path'),assert=require('node:assert/strict')
const {transformSync}=require('esbuild')
const root=path.resolve(__dirname,'../..'),docs=path.join(root,'docs')
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n')
const save=(p,x)=>fs.writeFileSync(p,x)
const shortHash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex').slice(0,16)
const args=process.argv.slice(2), config=args.find(x=>x.startsWith('--target='))
const production=args.includes('--production')
const edgeone=args.length===1&&args[0]==='--edgeone'
const refreshEdgeone=args.length===1&&args[0]==='--refresh-edgeone'
const refresh=args.length===1&&args[0]==='--refresh-preview'
if(!refresh && !edgeone && !refreshEdgeone && ((production&&config)||new Set(args).size!==args.length||
   args.some(a=>a!=='--check'&&a!=='--production'&&a!==config)))
 throw Error('Use --check with optional --target=<path> or --production, --edgeone, --refresh-edgeone, or --refresh-preview alone.')
const raw=config?read(path.resolve(config.slice(9))).replace(/^\uFEFF/,''):null
const target=production?{authOrigin:process.env.TP_AUTH_ORIGIN}:raw===null?null:JSON.parse(raw)
if(config&&!target)throw Error('Missing target')
if(target){
  const region='[a-z0-9-]+(?:\\.[a-z0-9-]+)*'
  const matches=(value,pattern)=>typeof value==='string'&&value.length<=255&&
    new RegExp('^https://'+pattern+'\\.'+region+'\\.neon\\.tech$').test(value)
  const keys=Object.keys(target).sort().join()
  if((keys!=='authOrigin'&&keys!=='authOrigin,service')||
     !matches(target.authOrigin,'ep-[a-z0-9-]+\\.neonauth'))
    throw Error('Expected a valid Neon Auth HTTPS origin without credentials, paths or trailing slashes.')
}
const render=text=>!target?text:text
  .replaceAll('https://identity.example.invalid',target.authOrigin)
  .replaceAll('https://data.example.invalid',target.authOrigin.replace('.neonauth.','.apirest.'))
const overrides=new Set(['_headers','_routes.json','robots.txt','worker.mjs','account.js','sw.js'])
const ogMeta=[
  '<meta name="description" content="Match your photo\'s 5-colour OKLab palette to Arknights operators, go on a Color Walk, and craft custom postcards — 100% local in your browser.">',
  '<meta property="og:type" content="website">',
  '<meta property="og:site_name" content="Terra Palette · 泰拉拾色">',
  '<meta property="og:title" content="Terra Palette · 泰拉拾色">',
  '<meta property="og:description" content="Match any photo\'s 5-colour palette to Arknights operators, collect real-world colours on a Color Walk, and create postcards locally in your browser.">',
  '<meta property="og:url" content="https://terra-palette.top/">',
  '<meta property="og:image" content="https://terra-palette.top/og-card.jpg">',
  '<meta property="og:image:type" content="image/jpeg">',
  '<meta property="og:image:width" content="1200">',
  '<meta property="og:image:height" content="630">',
  '<meta property="og:image:alt" content="Terra Palette · 泰拉拾色 — 5-colour OKLab photo matching & postcard studio">',
  '<meta name="twitter:card" content="summary_large_image">',
  '<meta name="twitter:title" content="Terra Palette · 泰拉拾色">',
  '<meta name="twitter:description" content="Match any photo\'s 5-colour palette to Arknights operators, walk with swatches, and craft custom postcards locally.">',
  '<meta name="twitter:image" content="https://terra-palette.top/og-card.jpg">'
].join('')
function src(file){
 if(file==='index.html'){
   const html=read(path.join(docs,'preview.html'))
   assert(html.includes('<html lang=')&&html.includes('<head>'))
   return html.replace('<html lang=','<html data-accounts="cloud" lang=').replace('<head>','<head><meta name="robots" content="noindex,nofollow,noarchive">')
 }
 if(overrides.has(file))return render(read(path.join(__dirname,file)))
 return read(path.join(docs,file))
}
const demoCatalogSrc=src('catalog.js')
assert(demoCatalogSrc.includes('const LOCAL_MODE = false')&&!demoCatalogSrc.includes('char_'))
const demoCtx={}
vm.runInNewContext(demoCatalogSrc+'\nthis._out={info:ARCHIVE_INFO,featured:FEATURED,operators:OPERATORS}',demoCtx)
const demoData=demoCtx._out
assert(demoData.operators.length>0&&demoData.operators.every(x=>/^demo_\d+$/.test(x.id)&&!x.hasFace&&x.skins.every(s=>/^demo_\d+_\d+$/.test(s.key)&&!s.hasArt)))
const base=path.join(root,'dist','pages')

const svg=f=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(src(f)).replace(/'/g,'%27')
const pic=svg('logo.svg')
const samples=Object.fromEntries(['dusk','bloom','bay','metro','forest'].map(id=>[id,svg('examples/'+id+'.svg')]))
// Only the original demo artwork may be embedded in the file:// preview.
const fileImages={'logo.svg':pic}
for(const [id,url] of Object.entries(samples))fileImages['examples/'+id+'.svg']=url
const preview=path.join(docs,'preview.html')
const original=read(preview)
const updated=splice(original,'/* demo-svg:start */','/* demo-svg:end */',
  '/* demo-svg:start */\n'+JSON.stringify(fileImages,null,2))
if(refresh){
  if(updated!==original)save(preview,updated)
  return
}
if(updated!==original)throw Error('Stale demo artwork. Run node cloud/pages/build.cjs --refresh-preview')
function buildEdgeOneFunction(){
  const gallery=require('./gallery.cjs')
  const rawWorker=read(path.join(__dirname,'worker.mjs'))
  assert(rawWorker.includes('/*HD_KEYS*/[]')&&rawWorker.includes('export default {'))
  const body=rawWorker
    .replace('/*HD_KEYS*/[]',JSON.stringify(gallery.hdKeys()))
    .replace('export default {','const worker = {')
  return '// Auto-generated from cloud/pages/worker.mjs by cloud/pages/build.cjs --refresh-edgeone.\n'+
    body+'\nexport async function onRequest(context){\n  return worker.fetch(context.request, context.env||{}, context)\n}\nexport default onRequest\n'
}
const edgeFnFile=path.join(root,'edge-functions','tp','[[default]].js')
if(refreshEdgeone){
  fs.mkdirSync(path.dirname(edgeFnFile),{recursive:true})
  const nextFn=buildEdgeOneFunction()
  if(!fs.existsSync(edgeFnFile)||read(edgeFnFile)!==nextFn)save(edgeFnFile,nextFn)
  console.log('Updated',edgeFnFile,Buffer.byteLength(nextFn),'bytes')
  return
}
if(args.includes('--check')||edgeone){
  if(!fs.existsSync(edgeFnFile)||read(edgeFnFile)!==buildEdgeOneFunction())
    throw Error('Stale EdgeOne function. Run node cloud/pages/build.cjs --refresh-edgeone')
}
function splice(s,a,b,replace){
 const i=s.indexOf(a),j=s.indexOf(b,i+a.length)
 if(i<0||j<i)throw Error(a+' or '+b)
 return s.slice(0,i)+replace+'\n'+s.slice(j)
}

const minCss=code=>transformSync(code,{loader:'css',charset:'utf8',minify:true,target:'chrome89'}).code.trim()
const minJs=code=>transformSync(code,{minify:true,charset:'utf8',legalComments:'none',target:'es2019',define:{fileDemoImages:'undefined'}}).code.trim()

// Base CSS stays inlined inside the tiny index.html shell so first paint happens on RTT 1 with zero FOUC.
// reveal.css is split out and loaded on demand with reveal.js only when an encounter card opens.
const baseCss=minCss(src('style.css')+'\n'+src('account.css')+'\n#profilePanel .passport{overflow-wrap:anywhere}dialog:not([open]){display:none}dialog[open].fallback{display:block;position:fixed;inset:5vh 0 auto;margin:auto;z-index:1500;overflow:auto;box-shadow:0 0 0 100vw #070b12c0}')
const revealCss=minCss(src('reveal.css'))

const shim=String.raw`for(const panel of document.querySelectorAll('dialog'))if(!panel.showModal){
 panel.classList.add('fallback')
 panel.showModal=()=>{panel.open=true;panel.setAttribute('open','')}
 panel.close=()=>{panel.open=false;panel.removeAttribute('open');panel.dispatchEvent(new Event('close'))}
}
`

// Lossless dictionary-encoded compact catalog unpacked with fast V8 JSON.parse().
// Build-time round-trip assertion guarantees bit-identical operators compared to catalog.json.
function buildCompactCatalog(info,featured,operators){
  const jobs=[],types=[],lines=[],bys=[]
  const idxOf=(arr,map,val)=>{
    const k=val??''
    let i=map.get(k)
    if(i===undefined){i=arr.length;arr.push(k);map.set(k,i)}
    return i
  }
  const jm=new Map(),tm=new Map(),lm=new Map(),bm=new Map()
  const allFace=operators.every(o=>Boolean(o.hasFace))
  const noFace=operators.every(o=>!o.hasFace)
  assert(allFace||noFace,'Expected uniform hasFace flag across catalog')
  const allArt=operators.every(o=>o.skins.every(s=>Boolean(s.hasArt)))
  const noArt=operators.every(o=>o.skins.every(s=>!s.hasArt))
  assert(allArt||noArt,'Expected uniform hasArt flag across catalog')
  const packedOps=operators.map(o=>[
    o.id,o.n,o.en,o.no,idxOf(jobs,jm,o.job),
    o.skins.map(s=>{
      const keyPart=s.key.startsWith(o.id+'_')?s.key.slice(o.id.length+1):'='+s.key
      const pal=s.p.map(([hex,w])=>{
        assert(/^#[0-9A-Fa-f]{6}$/.test(hex),'Invalid palette hex: '+hex)
        const scaled=Math.round(w*1e7)
        assert(Math.abs(scaled/1e7-w)<1e-12,'Weight precision loss: '+w)
        return hex.slice(1)+scaled.toString(36)
      }).join(',')
      let acc=-1
      if(Array.isArray(s.accents)){
        acc=0
        for(const i of s.accents){assert(Number.isInteger(i)&&i>=0&&i<5);acc|=1<<i}
      }
      const row=[keyPart,s.title,idxOf(types,tm,s.type),idxOf(lines,lm,s.line),idxOf(bys,bm,s.by),pal,acc]
      if(s.job!==undefined)row.push(idxOf(jobs,jm,s.job))
      return row
    })
  ])
  const payload={m:info,f:featured,hf:allFace?1:0,ha:allArt?1:0,j:jobs,t:types,l:lines,b:bys,o:packedOps}
  const encoded=JSON.stringify(payload)
  const sq="'"+encoded.replace(/\\/g,'\\\\').replace(/'/g,"\\'").replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029')+"'"
  const code=minJs(`const LOCAL_MODE=false
const __tpCat=JSON.parse(${sq})
const ARCHIVE_INFO=__tpCat.m
const FEATURED=__tpCat.f
const OPERATORS=__tpCat.o.map(r=>{
  const id=r[0],hf=__tpCat.hf,ha=__tpCat.ha
  const o={id,n:r[1],en:r[2],no:r[3],job:__tpCat.j[r[4]],skins:r[5].map(u=>{
    const key=u[0][0]==='='?u[0].slice(1):id+'_'+u[0]
    const s={key,title:u[1],line:__tpCat.l[u[3]],by:__tpCat.b[u[4]],type:__tpCat.t[u[2]],
      p:u[5].split(',').map(x=>['#'+x.slice(0,6),parseInt(x.slice(6),36)/1e7])}
    if(ha)s.hasArt=true
    if(u[6]>=0){const a=[];for(let i=0;i<5;i++)if(u[6]&(1<<i))a.push(i);s.accents=a}
    if(u.length>7)s.job=__tpCat.j[u[7]]
    return s
  })}
  if(hf)o.hasFace=true
  return o
})`)
  // Prove 100% lossless round-trip at build time (normalize cross-realm VM prototypes via JSON).
  const checkCtx={}
  vm.runInNewContext(code+'\nthis._out=JSON.stringify({local:LOCAL_MODE,info:ARCHIVE_INFO,featured:FEATURED,operators:OPERATORS})',checkCtx)
  const decoded=JSON.parse(checkCtx._out)
  assert.equal(decoded.local,false)
  assert.deepEqual(decoded.info,JSON.parse(JSON.stringify(info)))
  assert.deepEqual(decoded.featured,JSON.parse(JSON.stringify(featured)))
  assert.deepEqual(decoded.operators,JSON.parse(JSON.stringify(operators)))
  return code
}

function buildLazyLoader(chunks){
  return String.raw`
const logoUrl=${JSON.stringify(pic)}
const __tpFiles=${JSON.stringify(chunks)}
const __tpMods=Object.create(null),__tpPending=Object.create(null),__tpCssDone=Object.create(null)
function __tpReg(name,factory){__tpMods[name]=factory()}
function __tpLoadCss(href){
  if(__tpCssDone[href])return __tpCssDone[href]
  return __tpCssDone[href]=new Promise((resolve,reject)=>{
    const link=document.createElement('link')
    link.rel='stylesheet';link.href=href
    link.onload=()=>resolve()
    link.onerror=()=>{delete __tpCssDone[href];link.remove();reject(Error('css'))}
    document.head.appendChild(link)
  })
}
function __tpLoadJs(src){
  return new Promise((resolve,reject)=>{
    const s=document.createElement('script')
    s.src=src;s.async=false
    s.onload=()=>resolve()
    s.onerror=()=>{s.remove();reject(Error('js'))}
    document.head.appendChild(s)
  })
}
function __tpLoad(name){
  if(__tpMods[name])return Promise.resolve(__tpMods[name])
  if(__tpPending[name])return __tpPending[name]
  const spec=__tpFiles[name]
  if(!spec)return Promise.reject(Error('chunk'))
  const jobs=[]
  if(spec.css)jobs.push(__tpLoadCss(spec.css))
  jobs.push(__tpLoadJs(spec.js))
  return __tpPending[name]=Promise.all(jobs).then(()=>{
    const mod=__tpMods[name]
    if(!mod)throw Error('missing '+name)
    return mod
  }).catch(err=>{delete __tpPending[name];throw err})
}
let __tpRevealSeq=0
const Reveal={
  clear(){__tpRevealSeq++;if(__tpMods.reveal)__tpMods.reveal.clear()},
  earn(v,method,owner){
    if(__tpMods.reveal)return __tpMods.reveal.earn(v,method,owner)
    const fresh=Profile.record(v,method,owner)
    if(fresh==null)return false
    const multi=method==='walk'
    const mode=Profile.revealMode||(Profile.effects?'first':'off')
    const shouldShow=mode==='always'||(mode==='first'&&fresh)
    if(shouldShow&&page===(multi?'walk':'single')&&!$('dialog').open&&!$('profilePanel').open){
      const seq=++__tpRevealSeq
      __tpLoad('reveal').then(m=>{
        if(seq!==__tpRevealSeq||page!==(multi?'walk':'single')||$('dialog').open||$('profilePanel').open)return
        try{m.show(v,method,fresh)}catch{m.clear()}
      }).catch(()=>{
        if(seq===__tpRevealSeq)say(multi?T('reveal.toastWalk'):fresh?T('reveal.toastNew'):T('reveal.toastUpdated'))
      })
      return true
    }
    say(multi?T('reveal.toastWalk'):fresh?T('reveal.toastNew'):T('reveal.toastUpdated'))
    return true
  },
  earnMulti(members,owner){
    if(__tpMods.reveal)return __tpMods.reveal.earnMulti(members,owner)
    const at=Date.now()
    const items=members.map(m=>({v:m.r.op,method:m.grade==='high'?'highMulti':'multi'}))
    const multiEvent=[at,members.length,members.slice(0,12).map(m=>m.r.op.key)]
    const fresh=Profile.recordBatch(items,multiEvent,owner)
    if(fresh==null)return false
    const tier=Encounter.tier(members.length)
    const hasNew=fresh.some(Boolean)
    const mode=Profile.revealMode||(Profile.effects?'first':'off')
    const shouldShow=mode==='always'||(mode==='first'&&hasNew)
    if(shouldShow&&page==='single'&&!$('dialog').open&&!$('profilePanel').open){
      const seq=++__tpRevealSeq
      __tpLoad('reveal').then(m=>{
        if(seq!==__tpRevealSeq||page!=='single'||$('dialog').open||$('profilePanel').open)return
        try{m.showMulti(members,fresh,tier)}catch{m.clear()}
      }).catch(()=>{
        if(seq===__tpRevealSeq)say(hasNew?T('reveal.toastMultiNew',{tier:tier.title}):T('reveal.toastMultiUpdated',{tier:tier.title}))
      })
      return true
    }
    say(hasNew?T('reveal.toastMultiNew',{tier:tier.title}):T('reveal.toastMultiUpdated',{tier:tier.title}))
    return true
  }
}
async function poster(...args){
  try{return (await __tpLoad('poster')).poster(...args)}
  catch{say(T('poster.fail'))}
}
async function pocketCard(...args){
  try{return (await __tpLoad('poster')).pocketCard(...args)}
  catch{say(T('poster.fail'))}
}
async function challengeCard(...args){
  try{return (await __tpLoad('poster')).challengeCard(...args)}
  catch{say(T('poster.fail'))}
}
const PostcardStudio={
  async mount(el,opts){
    if(el)el.innerHTML='<div id="loading" role="status">'+esc(T('poster.loading'))+'</div>'
    try{
      const m=await __tpLoad('studio')
      if(!el||!el.isConnected)return null
      return m.mount(el,opts)
    }catch{
      if(el&&el.isConnected)el.innerHTML='<div id="loading" role="status">'+esc(T('poster.fail'))+'</div>'
      return null
    }
  }
}
if('serviceWorker' in navigator&&(location.protocol==='https:'||location.hostname==='127.0.0.1'||location.hostname==='localhost')){
  window.addEventListener('load',()=>{navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{})},{once:true})
}
`
}

function page(illustrated){
 const gallery=require('./gallery.cjs')
 const catData=illustrated?gallery.catalogData():demoData
 const catalogCode=buildCompactCatalog(catData.info,catData.featured,catData.operators)

 // Lazy-loaded feature chunks (0 bytes downloaded or parsed during first paint).
 const revealJs=minJs("__tpReg('reveal',function(){\n"+src('reveal.js')+"\nreturn Reveal\n})")
 const posterJs=minJs("__tpReg('poster',function(){\n"+src('poster.js').replaceAll("'logo.svg'",JSON.stringify(pic))+"\nreturn {poster,pocketCard,challengeCard}\n})")
 const studioJs=minJs("__tpReg('studio',function(){\n"+src('studio.js')+"\nreturn PostcardStudio\n})")

 const assetFiles={}
 const addAsset=(baseName,ext,content)=>{
   const name=baseName+'.'+shortHash(content)+'.'+ext
   assetFiles[name]=content
   return 'assets/'+name
 }
 const catalogPath=addAsset('catalog','js',catalogCode)
 const revealCssPath=addAsset('reveal','css',revealCss)
 const revealJsPath=addAsset('reveal','js',revealJs)
 const posterJsPath=addAsset('poster','js',posterJs)
 const studioJsPath=addAsset('studio','js',studioJs)

 const app=src('app.js').replace("'examples/'+id+'.svg'",'('+JSON.stringify(samples)+')[id]')
   .replace("new ResizeObserver(pinBounds).observe($('scene'))","if(window.ResizeObserver)new ResizeObserver(pinBounds).observe($('scene'));else window.addEventListener('resize',pinBounds)")
 const loader=buildLazyLoader({
   reveal:{js:revealJsPath,css:revealCssPath},
   poster:{js:posterJsPath},
   studio:{js:studioJsPath}
 })
 const coreParts=[shim,...['i18n','colors','encounter','emblems','progress','drafts','camera'].map(k=>src(k+'.js')),app,src('account.js'),loader]
 const coreCode=minJs(coreParts.join('\n;\n'))
 assert(coreCode.includes('/tp/v2/')&&!coreCode.includes('neon.tech'))
 const corePath=addAsset('core','js',coreCode)

 const csp="default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; script-src 'self'; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; worker-src 'self'"
 let html=src('index.html')
 const headTags=[
   ogMeta,
   '<meta name="referrer" content="no-referrer">',
   '<meta http-equiv="Content-Security-Policy" content="'+csp+'">',
   '<link rel="icon" href="'+pic+'">',
   '<link rel="preload" as="script" href="'+catalogPath+'">',
   '<link rel="preload" as="script" href="'+corePath+'">',
   '<style id="inlined">'+baseCss+'</style>',
   '<script defer src="'+catalogPath+'"></script>',
   '<script defer src="'+corePath+'"></script>'
 ].join('')
 html=splice(html,'<link rel="icon"','</head>',headTags)
 html=html.replace('src="logo.svg"','src="'+pic+'"')
 html=html.replace('<html ', '<html data-build="1.0.0" ')
 assert(html.includes('data-accounts="cloud"')&&!html.includes("location.hostname === 'terra-palette.github.io'"))
 assert(!/<script(?![^>]*\bsrc=)/i.test(html),'Expected zero inline scripts in index.html')

 // Build deterministic Service Worker precaching the shell and core chunks (lazy chunks best-effort).
 const coreSwAssets=['/'+catalogPath,'/'+corePath]
 const lazySwAssets=Object.keys(assetFiles).sort().map(n=>'/assets/'+n).filter(p=>!coreSwAssets.includes(p))
 const buildDigest=shortHash(html+'\n'+coreSwAssets.concat(lazySwAssets).join('\n'))
 const swSrc=src('sw.js')
 assert(swSrc.includes("'__TP_BUILD__'")&&swSrc.includes('/*__TP_CORE__*/[]')&&swSrc.includes('/*__TP_LAZY__*/[]'))
 const swCode=minJs(swSrc
   .replace("'__TP_BUILD__'",JSON.stringify(buildDigest))
   .replace('/*__TP_CORE__*/[]',JSON.stringify(coreSwAssets))
   .replace('/*__TP_LAZY__*/[]',JSON.stringify(lazySwAssets)))

 const dir=path.join(base,edgeone?'edgeone':target?'cloudflare':illustrated?'offline-gallery':'offline-worker')
 fs.mkdirSync(dir,{recursive:true})
 const expected=edgeone
   ?['index.html','og-card.jpg','robots.txt','sw.js']
   :['_headers','_routes.json','_worker.js','index.html','og-card.jpg','robots.txt','sw.js']
 const folders=['assets',...(illustrated?gallery.allFolders:[])]
 if(!fs.lstatSync(dir).isDirectory()||fs.readdirSync(dir).some(f=>folders.includes(f)?
     !fs.lstatSync(path.join(dir,f)).isDirectory():!expected.includes(f)||!fs.lstatSync(path.join(dir,f)).isFile()))
   throw Error('Unexpected output entry. Use a clean build folder.')

 const assetsDir=path.join(dir,'assets')
 fs.rmSync(assetsDir,{recursive:true,force:true})
 fs.mkdirSync(assetsDir,{recursive:true})
 for(const [name,content] of Object.entries(assetFiles))save(path.join(assetsDir,name),content)

 save(path.join(dir,'index.html'),html)
 save(path.join(dir,'sw.js'),swCode)
 save(path.join(dir,'robots.txt'),src('robots.txt'))
 fs.copyFileSync(path.join(__dirname,'og-card.jpg'),path.join(dir,'og-card.jpg'))
 if(!edgeone){
   save(path.join(dir,'_headers'),src('_headers')
     .replaceAll('no-cache','public, max-age=180, stale-while-revalidate=300')
     .replace(/Content-Security-Policy:.*/,'Content-Security-Policy: '+csp+"; frame-ancestors 'none'")
     .replace('strict-origin-when-cross-origin','no-referrer'))
   save(path.join(dir,'_routes.json'),src('_routes.json'))
   const worker=src('worker.mjs')
   assert(worker.includes('/*HD_KEYS*/[]'))
   save(path.join(dir,'_worker.js'),worker.replace('/*HD_KEYS*/[]',JSON.stringify(illustrated?gallery.hdKeys():[])))
 }
 if(illustrated){gallery.copyTo(dir);gallery.copyI18n(dir)}
 assert.deepEqual(fs.readdirSync(dir).sort(),expected.concat(folders).sort())

 const br=s=>z.brotliCompressSync(Buffer.from(s)).length
 console.log(dir,'html',Buffer.byteLength(html),'br',br(html),'core',Buffer.byteLength(coreCode),'br',br(coreCode),'catalog',Buffer.byteLength(catalogCode),'br',br(catalogCode))
 if(edgeone){
  console.log('EdgeOne static output ready. Edge function at edge-functions/tp/[[default]].js')
 }else if(target){
  const hashes=Object.fromEntries(expected.map(k=>[k,crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,k))).digest('hex')]))
  console.log('Cloudflare build SHA-256',hashes)
 }else console.log('Offline worker only. No live endpoint configuration loaded.')
}
// Keep synthetic fixtures for regression tests. Only the illustrated build is published.
if(!target&&!edgeone)page(false)
page(true)
