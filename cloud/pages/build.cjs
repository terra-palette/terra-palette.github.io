'use strict'
// One application build. GitHub Pages serves only the hand-written entry point.
const fs=require('node:fs'),crypto=require('node:crypto'),z=require('node:zlib')
const path=require('node:path'),assert=require('node:assert/strict')
const {transformSync}=require('esbuild')
const root=path.resolve(__dirname,'../..'),docs=path.join(root,'docs')
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n')
const save=(p,x)=>fs.writeFileSync(p,x)
const args=process.argv.slice(2), config=args.find(x=>x.startsWith('--target='))
const production=args.includes('--production')
const refresh=args.length===1&&args[0]==='--refresh-preview'
if(!refresh && ((production&&config)||new Set(args).size!==args.length||
   args.some(a=>a!=='--check'&&a!=='--production'&&a!==config)))
 throw Error('Use --check with optional --target=<path> or --production, or use --refresh-preview alone.')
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
const overrides=new Set(['_headers','_routes.json','robots.txt','worker.mjs','account.js'])
const ogMeta=[
  '<meta name="description" content="Match your photo\'s 5-colour OKLab palette to Arknights operators, go on a Color Walk, and craft custom postcards — 100% local in your browser.">',
  '<meta property="og:type" content="website">',
  '<meta property="og:site_name" content="Terra Palette · 泰拉拾色">',
  '<meta property="og:title" content="Terra Palette · 泰拉拾色">',
  '<meta property="og:description" content="Match any photo\'s 5-colour palette to Arknights operators, collect real-world colours on a Color Walk, and create postcards locally in your browser.">',
  '<meta property="og:url" content="https://terra-palette.pages.dev/">',
  '<meta property="og:image" content="https://terra-palette.pages.dev/og-card.jpg">',
  '<meta property="og:image:type" content="image/jpeg">',
  '<meta property="og:image:width" content="1200">',
  '<meta property="og:image:height" content="630">',
  '<meta property="og:image:alt" content="Terra Palette · 泰拉拾色 — 5-colour OKLab photo matching & postcard studio">',
  '<meta name="twitter:card" content="summary_large_image">',
  '<meta name="twitter:title" content="Terra Palette · 泰拉拾色">',
  '<meta name="twitter:description" content="Match any photo\'s 5-colour palette to Arknights operators, walk with swatches, and craft custom postcards locally.">',
  '<meta name="twitter:image" content="https://terra-palette.pages.dev/og-card.jpg">'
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
const catalog=src('catalog.js')
assert(catalog.includes('const LOCAL_MODE = false')&&!catalog.includes('char_'))
const rows=JSON.parse(catalog.split('const OPERATORS = ')[1])
assert(rows.length>0&&rows.every(x=>/^demo_\d+$/.test(x.id)&&!x.hasFace&&x.skins.every(s=>/^demo_\d+_\d+$/.test(s.key)&&!s.hasArt)))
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
function splice(s,a,b,replace){
 const i=s.indexOf(a),j=s.indexOf(b,i+a.length)
 if(i<0||j<i)throw Error(a+' or '+b)
 return s.slice(0,i)+replace+'\n'+s.slice(j)
}
const css=transformSync(src('style.css')+'\n'+src('account.css')+'\n'+src('reveal.css')+'\n#profilePanel .passport{overflow-wrap:anywhere}dialog:not([open]){display:none}dialog[open].fallback{display:block;position:fixed;inset:5vh 0 auto;margin:auto;z-index:1500;overflow:auto;box-shadow:0 0 0 100vw #070b12c0}',{loader:'css',charset:'utf8',minify:true,target:'chrome89'}).code
const shim=String.raw`for(const panel of document.querySelectorAll('dialog'))if(!panel.showModal){
 panel.classList.add('fallback')
 panel.showModal=()=>{panel.open=true;panel.setAttribute('open','')}
 panel.close=()=>{panel.open=false;panel.removeAttribute('open');panel.dispatchEvent(new Event('close'))}
}
`
function page(illustrated){
 const gallery=require('./gallery.cjs')
 const app=src('app.js').replace("'examples/'+id+'.svg'",'('+JSON.stringify(samples)+')[id]')
   .replace("new ResizeObserver(pinBounds).observe($('scene'))","if(window.ResizeObserver)new ResizeObserver(pinBounds).observe($('scene'));else window.addEventListener('resize',pinBounds)")
 let js=[shim,...['i18n','colors','encounter','catalog','emblems','progress','drafts','camera'].map(k=>illustrated&&k==='catalog'?gallery.catalog():src(k+'.js')),app,src('reveal.js'),src('account.js'),src('poster.js').replaceAll("'logo.svg'",JSON.stringify(pic)),src('studio.js')].join('\n;\n')
 let code='{(function(){\n'+js+'\n})()}'
 code=transformSync(code,{minify:true,charset:'utf8',legalComments:'none',target:'es2019',define:{fileDemoImages:'undefined'}}).code.trim()
 if(/<\/script/i.test(code))throw Error('unsanitized')
 const hash=crypto.createHash('sha256').update(code).digest('base64')
 const csp="default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; script-src 'sha256-"+hash+"'"+"; connect-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'"
 let html=src('index.html')
 html=splice(html,'<link rel="icon"','</head>', ogMeta+'<meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><link rel="icon" href="'+pic+'"><style id="inlined">'+css+'</style>')
 html=html.replace('src="logo.svg"','src="'+pic+'"').replace('</body>',()=>'<script>'+code+'</script></body>')
 html=html.replace('<html ', '<html data-build="1.0.0" ')
 assert(html.includes('data-accounts="cloud"')&&html.includes('/tp/v2/'))
 assert(!html.includes("location.hostname === 'terra-palette.github.io'"))
 const dir=path.join(base,target?'cloudflare':illustrated?'offline-gallery':'offline-worker')
 fs.mkdirSync(dir,{recursive:true})
 const expected=['_headers','_routes.json','_worker.js','index.html','og-card.jpg','robots.txt']
 const folders=illustrated?gallery.allFolders:[]
 if(!fs.lstatSync(dir).isDirectory()||fs.readdirSync(dir).some(f=>folders.includes(f)?
     !fs.lstatSync(path.join(dir,f)).isDirectory():!expected.includes(f)||!fs.lstatSync(path.join(dir,f)).isFile()))
   throw Error('Unexpected output entry. Use a clean build folder.')
 save(dir+'/index.html',html)
 console.log(dir,Buffer.byteLength(html),'gzip',z.gzipSync(html).length)
 save(dir+'/_headers',src('_headers').replace('no-cache','public, max-age=180, stale-while-revalidate=300').replace(/Content-Security-Policy:.*/,'Content-Security-Policy: '+csp+"; frame-ancestors 'none'").replace('strict-origin-when-cross-origin','no-referrer'))
 for(const k of ['_routes.json','robots.txt'])save(dir+'/'+k,src(k))
 fs.copyFileSync(path.join(__dirname,'og-card.jpg'),path.join(dir,'og-card.jpg'))
 const worker=src('worker.mjs')
 assert(worker.includes('/*HD_KEYS*/[]'))
 save(dir+'/_worker.js',worker.replace('/*HD_KEYS*/[]',JSON.stringify(illustrated?gallery.hdKeys():[])))
 if(illustrated){gallery.copyTo(dir);gallery.copyI18n(dir)}
 assert.deepEqual(fs.readdirSync(dir).sort(),expected.concat(folders).sort())
 if(target){
  const hashes=Object.fromEntries(expected.map(k=>[k,crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,k))).digest('hex')]))
  console.log('Cloudflare build SHA-256',hashes)
 }else console.log('Offline worker only. No live endpoint configuration loaded.')
}
// Keep synthetic fixtures for regression tests. Only the illustrated build is published.
if(!target)page(false)
page(true)
