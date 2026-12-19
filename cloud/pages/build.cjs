'use strict'
// Shared DEMO inputs for GitHub Pages and the separate Cloudflare build.
const fs=require('node:fs'),crypto=require('node:crypto'),z=require('node:zlib')
const path=require('node:path'),assert=require('node:assert/strict')
const {transformSync}=require('esbuild')
const root=path.resolve(__dirname,'../..'),docs=path.join(root,'docs')
const read=f=>fs.readFileSync(f,'utf8').replace(/\r\n/g,'\n')
const save=(p,x)=>fs.writeFileSync(p,x)
const args=process.argv.slice(2), config=args.find(x=>x.startsWith('--target='))
if(args.some(a=>!['--write-guest','--check'].includes(a)&&a!==config)||
   args.includes('--write-guest')&&args.includes('--check'))throw Error('Use --check OR --write-guest and optionally --target=<path>')
const target=config?JSON.parse(read(path.resolve(config.slice(9)))):null
if(target){
  assert.deepEqual(Object.keys(target).sort(),['authOrigin','service'])
  assert.match(target.service,/^https:\/\/[a-z0-9-]+\.compute\.[a-z0-9.-]+\.neon\.tech$/)
  assert.match(target.authOrigin,/^https:\/\/ep-[a-z0-9-]+\.neonauth\.[a-z0-9.-]+\.neon\.tech$/)
}
const render=text=>!target?text:text
  .replaceAll('https://legacy.example.invalid',target.service)
  .replaceAll('https://identity.example.invalid',target.authOrigin)
  .replaceAll('https://data.example.invalid',target.authOrigin.replace('.neonauth.','.apirest.'))
const overrides=new Set(['_headers','_routes.json','robots.txt','worker.mjs','guest.js','account.js'])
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
function splice(s,a,b,replace){
 const i=s.indexOf(a),j=s.indexOf(b,i+a.length)
 if(i<0||j<i)throw Error(a+' or '+b)
 return s.slice(0,i)+replace+'\n'+s.slice(j)
}
const css=transformSync(src('style.css')+'\n'+src('account.css')+'\n'+src('reveal.css')+'\n.cloudGo{display:inline-flex;align-items:center;min-height:42px;font-weight:650;text-underline-offset:4px} #profilePanel .passport{overflow-wrap:anywhere}dialog:not([open]){display:none}dialog[open].fallback{display:block;position:fixed;inset:5vh 0 auto;margin:auto;z-index:1500;overflow:auto;box-shadow:0 0 0 100vw #070b12c0}',{loader:'css',charset:'utf8',minify:true,target:'chrome89'}).code
const shim=String.raw`for(const panel of document.querySelectorAll('dialog'))if(!panel.showModal){
 panel.classList.add('fallback')
 panel.showModal=()=>{panel.open=true;panel.setAttribute('open','')}
 panel.close=()=>{panel.open=false;panel.removeAttribute('open');panel.dispatchEvent(new Event('close'))}
}
`
function page(cloud){
 const app=src('app.js').replace("'examples/'+id+'.svg'",'('+JSON.stringify(samples)+')[id]')
   .replace("new ResizeObserver(pinBounds).observe($('scene'))","if(window.ResizeObserver)new ResizeObserver(pinBounds).observe($('scene'));else window.addEventListener('resize',pinBounds)")
 let js=[shim,...['colors','encounter','catalog','emblems','progress'].map(k=>src(k+'.js')),app,src('reveal.js'),cloud?src('account.js'):src('guest.js'),src('poster.js').replace("'logo.svg'",JSON.stringify(pic))].join('\n;\n')
 let code='{(function(){\n'+js+'\n})()}'
 code=transformSync(code,{minify:true,charset:'utf8',legalComments:'none',target:'es2019'}).code.trim()
 if(/<\/script/i.test(code))throw Error('unsanitized')
 const hash=crypto.createHash('sha256').update(code).digest('base64')
 const csp="default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; script-src 'sha256-"+hash+"'"+"; connect-src "+(cloud?"'self'":"https://terra-palette.pages.dev")+"; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'"
 let html=src('index.html')
 html=splice(html,'<link rel="icon"','</head>', '<meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><link rel="icon" href="'+pic+'"><style id="inlined">'+css+'</style>')
 html=html.replace('src="logo.svg"','src="'+pic+'"').replace('</body>',()=>'<script>'+code+'</script></body>')
 html=html.replace('<html ', '<html data-build="20AB" ')
 if(!cloud){
   html=html.replace('data-accounts="cloud" ','').replace(/<aside id="guestHint".*?<\/aside>/,'').replace('设置与账号','设置与进度')
   if(/type=["']password|\/sign-in\/email|\/tp\/v2\/|neon\.tech/.test(html))throw Error('not static')
 }
 const dir=path.join(base,cloud?(target?'cloudflare':'offline-worker'):'github')
 fs.mkdirSync(dir,{recursive:true})
 if(!cloud){
  const index=path.join(docs,'index.html')
  if(args.includes('--check')&&read(index)!==html)throw Error('Generated guest entry is stale. Review input changes and run --write-guest.')
  if(args.includes('--write-guest'))save(index,html)
 }
 save(dir+'/index.html',html)
 console.log(dir,Buffer.byteLength(html),'gzip',z.gzipSync(html).length)
 if(cloud){
  save(dir+'/_headers',src('_headers').replace('no-cache','public, max-age=180, stale-while-revalidate=300').replace(/Content-Security-Policy:.*/,'Content-Security-Policy: '+csp+"; frame-ancestors 'none'").replace('strict-origin-when-cross-origin','no-referrer'))
  for(const k of ['_routes.json','robots.txt'])save(dir+'/'+k,src(k))
  save(dir+'/_worker.js',src('worker.mjs'))
  const expected=['_headers','_routes.json','_worker.js','index.html','robots.txt']
  assert.deepEqual(fs.readdirSync(dir).sort(),expected)
  if(target){
   const hashes=Object.fromEntries(expected.map(k=>[k,crypto.createHash('sha256').update(fs.readFileSync(path.join(dir,k))).digest('hex')]))
   console.log('Cloudflare build SHA-256',hashes)
  }else console.log('Offline worker only. No live endpoint configuration loaded.')
 }
}
page(true);page(false)
