import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { extname } from 'node:path'

const types={'.html':'text/html','.css':'text/css','.js':'text/javascript','.svg':'image/svg+xml'}
const files=new Set(('index.html style.css logo.svg i18n.js catalog.js colors.js encounter.js emblems.js '+
  'progress.js drafts.js camera.js account.js account.css reveal.css reveal.js app.js poster.js studio.js').split(' '))
for(const name of ['bay','bloom','dusk','forest','metro'])files.add('examples/'+name+'.svg')

export async function application({origin,authURL,db,keys}){
  const site=new URL(origin)
  let sdk,authenticate,exchange
  if(authURL){
    const {build}=await import('esbuild')
    const books=await import('./books.js')
    authenticate=books.identity(new URL(authURL).origin,keys)
    exchange=books.exchange
    sdk=(await build({entryPoints:[fileURLToPath(new URL('client.js',import.meta.url))],
      bundle:true,write:false,format:'esm',minify:true,legalComments:'inline',
      define:{AUTH_ENDPOINT:JSON.stringify(authURL)}})).outputFiles[0].contents
  }
  return createServer({requestTimeout:20000,headersTimeout:10000},async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; "+
      "img-src 'self' data: blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; connect-src 'self' "+
      (authURL?new URL(authURL).origin:''))
    const fail=status=>{res.writeHead(status,{'Content-Type':'application/json'});res.end('{}')}
    try{
      if(req.headers.host!==site.host)return fail(403)
      const name=new URL(req.url,origin).pathname.slice(1)||'index.html'
      if(sdk&&['tp/session','tp/sync'].includes(name)){
        if(req.method!=='POST'||req.headers.origin!==origin)return fail(403)
        if(req.headers['content-type']?.split(';')[0]!=='application/json')return fail(415)
        const uid=await authenticate(req.headers.authorization)
        const chunks=[]
        let size=0
        for await(const chunk of req){
          size+=chunk.length
          if(size>2097152)return fail(413)
          chunks.push(chunk)
        }
        let data
        try{data=JSON.parse(Buffer.concat(chunks).toString())}catch{return fail(400)}
        if(!data||typeof data!=='object'||Array.isArray(data))return fail(400)
        if(name==='tp/session'&&Object.keys(data).length)return fail(400)
        const result=await exchange(db,uid,'demo',name==='tp/session'?null:data)
        res.setHeader('Content-Type','application/json')
        res.end(JSON.stringify(result))
        return
      }
      if(!['GET','HEAD'].includes(req.method))return fail(405)
      let content
      if(sdk&&name==='cloud.js')content=sdk
      else if(files.has(name))content=await readFile(new URL('../docs/'+(name==='index.html'?'preview.html':name),import.meta.url))
      else return fail(404)
      if(name==='index.html'){
        const mode=authURL?'cloud':'unconfigured'
        content=content.toString().replace('<html lang=', '<html data-accounts="'+mode+'" lang=')
      }
      res.setHeader('Content-Type',types[extname(name)]+'; charset=utf-8')
      res.end(content)
    }catch(e){fail([400,401,409,413].includes(e.status)?e.status:503)}
  })
}

async function start(){
  const {TP_AUTH_URL:authURL,TP_JWKS_URL:jwks,TP_DATABASE_URL:database,TP_ORIGIN:origin='http://localhost:8754'}=process.env
  if(origin!=='http://localhost:8754'&&(!origin.startsWith('https://')||new URL(origin).origin!==origin))
    throw Error()
  let db,keys
  if(authURL||jwks||database){
    if(!authURL?.startsWith('https://')||!jwks?.startsWith('https://')||!database)throw Error()
    for(const url of [new URL(authURL),new URL(jwks)])
      if(url.username||url.password||url.search||url.hash)throw Error()
    const {createRemoteJWKSet}=await import('jose')
    const {Pool}=await import('pg')
    keys=createRemoteJWKSet(new URL(jwks),{timeoutDuration:5000})
    const connection=new URL(database)
    if(connection.protocol!=='postgresql:'||!connection.hostname.endsWith('.neon.tech'))throw Error()
    connection.search=''
    db=new Pool({connectionString:connection.href,ssl:{rejectUnauthorized:true},max:5,
      connectionTimeoutMillis:6000,statement_timeout:8000,query_timeout:10000})
    db.on('error',()=>console.error('数据库暂时无法连接'))
  }
  const server=await application({origin,authURL,keys,db})
  server.on('error',()=>{console.error('启动失败，请检查端口占用。');process.exitCode=1})
  server.listen(8754,'127.0.0.1',()=>{
    console.log(authURL?'云端账号 · DEMO':'未配置云端 · 仅游客 DEMO')
    console.log(origin+'/   Ctrl+C 停止')
    if(process.argv.includes('--open')&&origin==='http://localhost:8754'){
      import('node:child_process').then(({spawn})=>
        spawn('explorer.exe',[origin+'/'],{windowsHide:true,stdio:'ignore'}).on('error',()=>{}))
    }
  })
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  start().catch(()=>{console.error('启动失败，请核对环境配置和锁定依赖。详见 guide/CLOUD.md');process.exitCode=1})
