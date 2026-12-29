// Cloudflare Pages advanced mode. Only /tp/* enters this function.
// Preserve legacy requests from previously opened tabs.
const SERVICE = 'https://legacy.example.invalid'
const MAX = 2097152
const apiHeaders = {
  'Cache-Control': 'private, no-store',
  'Content-Type': 'application/json; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow, noarchive',
  'Referrer-Policy': 'no-referrer'
}
const fail = status => new Response('{}', {status,headers: apiHeaders})
async function parseBody(req,limit=MAX) {
  if (!req.body || Number(req.headers.get('content-length')) > limit) throw Error('size')
  const reader = req.body.getReader(), parts = []
  let bytes = 0
  while (true) {
    const {done, value} = await reader.read()
    if (done) break
    bytes += value.byteLength
    if (bytes > limit) { void reader.cancel().catch(()=>{}); throw Error('size') }
    parts.push(value)
  }
  const data = new Uint8Array(bytes)
  let pos = 0
  for (const p of parts) { data.set(p,pos); pos += p.byteLength }
  return JSON.parse(new TextDecoder().decode(data))
}
const legacy = {
  async fetch(req, env) {
    const url = new URL(req.url)
    if (!url.pathname.startsWith('/tp/')) return env.ASSETS.fetch(req)
    if (!['/tp/session','/tp/sync'].includes(url.pathname) || url.search) return fail(404)
    if (req.method !== 'POST' || req.headers.get('origin') !== url.origin) return fail(403)
    const context = req.headers.get('sec-fetch-site')
    if (context && context !== 'same-origin') return fail(403)
    if (req.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return fail(415)
    const jwt = req.headers.get('authorization')
    // Allow an anonymous empty session check so readiness can verify upstream's 401.
    if (jwt && (jwt.length > 16384 || !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(jwt))) return fail(401)
    if (!jwt && url.pathname !== '/tp/session') return fail(401)
    let data
    try { data = await parseBody(req) } catch (e) { return fail(e.message === 'size' ? 413 : 400) }
    if (!data || Array.isArray(data) || typeof data !== 'object') return fail(400)
    if (url.pathname === '/tp/session' ? Object.keys(data).length !== 0 :
       Object.keys(data).sort().join() !== 'library,records,rev,settings,uid' || data.library !== 'demo') return fail(400)
    const headers = {'Content-Type':'application/json','Origin':SERVICE,'Accept':'application/json'}
    if (jwt) headers.Authorization = jwt
    const abort = new AbortController()
    const timer = setTimeout(()=>abort.abort(),12500)
    try {
      // Older Pages compatibility dates reject redirect: "error" before sending.
    // Manual mode never forwards the bearer token to a redirect target.
    const upstream = await fetch(SERVICE+url.pathname, {
        method: 'POST',headers, body:JSON.stringify(data),redirect:'manual', signal:abort.signal
      })
      if (upstream.status >= 300 && upstream.status < 400) return fail(502)
    if (!upstream.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return fail(502)
      if (![200,400,401,403,409,413,415,429,503].includes(upstream.status))return fail(502)
      if (!jwt && upstream.status !== 401) return fail(502)
      if (!upstream.ok) return fail(upstream.status)
      return new Response(upstream.body,{status:200,headers:apiHeaders})
    } catch { return fail(502) }
    finally {clearTimeout(timer)}
  }
}

// Fixed routes only. All upstream sessions remain in the same Neon Auth branch.
// SERVICE, parseBody, apiHeaders and the legacy handler are taken from Fix1.
const AUTH = 'https://identity.example.invalid/neondb/auth'
// Do not send the browser Cookie to the database. Only a short-lived verified token
// is forwarded to the fixed RPCs on the same branch as AUTH.
const BOOK_RPC = 'https://data.example.invalid/neondb/rest/v1/rpc/tp19_book'
const ERASE_RPC = 'https://data.example.invalid/neondb/rest/v1/rpc/tp25_erase'
const MGMT_BASE = 'https://console.neon.tech/api/v2/projects/'
const HOST = 'https://terra-palette.pages.dev'
const COOKIE = '__Host-tp2'
const NEON = '__Secure-neon-auth.session_token'
const signed = s => typeof s==='string' && /^[a-zA-Z0-9_\-]+\.[a-zA-Z0-9_\-]+\.[a-zA-Z0-9_\-]+$/.test(s) && s.length<=16377
const validCookie = v => typeof v==='string' && /^[a-zA-Z0-9._%+\/~=:-]{8,3750}$/.test(v)
function raise(status,reason) {throw Object.assign(new Error(reason), {status,reason})}
function matchCookie(value,key) {
  if(!value)return ''
  const entries=value.split(';').map(x=>x.trim()).filter(x=>x.startsWith(key+'='))
  const val=entries.length===1?entries[0].slice(key.length+1):''
  return validCookie(val)?val:''
}
function getCookieLines(headers){
  if(typeof headers.getSetCookie==='function')return headers.getSetCookie()
  if(typeof headers.getAll==='function')return headers.getAll('Set-Cookie')
  return (headers.get('Set-Cookie')||'').split(/,\s*(?=[^;,\s]+=)/)
}
function authCookie(headers) {
  for(const line of getCookieLines(headers)){
    const pair=line.split(';')[0].trim()
    if(!pair.startsWith(NEON+'='))continue
    const val=matchCookie(pair,NEON)
    let life=Number(/;\s*Max-Age=(-?\d+)/i.exec(line)?.[1]??NaN)
    if(!Number.isFinite(life)){
      const exp=Date.parse(/;\s*Expires=([^;]+)/i.exec(line)?.[1]||'')
      if(Number.isFinite(exp))life=Math.floor((exp-Date.now())/1000)
    }
    if(!val||life<=0)return {val:'',life:0}
    return {val,life:Number.isFinite(life)?Math.min(604800,life):null}
  }
  return null
}
function mask(mail){
  return typeof mail==='string'&&mail.includes('@') ? mail.slice(0,1)+'***@'+mail.split('@').pop().slice(0,100) : '已登录'
}
const ops=['login','register','verify','resend','forgot','reset','logout','session','sync','erase']
function form(path,b) {
  const {email,password,otp}=b
  if(!email||typeof email!=='string'||email.length>254||!/^[^@\s]+@[^@\s]+$/.test(email))raise(400,'input')
  if(['login','register','reset'].includes(path)&&(!password||typeof password!=='string'||password.length>256||
    (path!=='login'&&([...password].length<15||[...password].length>128))))raise(400,'input')
  if(['verify','reset'].includes(path)&&(typeof otp!=='string'||!/^\d{4,12}$/.test(otp)))raise(400,'otp')
  return {
    login:['sign-in/email',{email,password}],
    register:['sign-up/email',{email,password,name:'Terra Palette'}],
    verify:['email-otp/verify-email',{email,otp}],
    resend:['email-otp/send-verification-otp',{email,type:'email-verification'}],
    forgot:['email-otp/request-password-reset',{email}],
    reset:['email-otp/reset-password',{email,otp,password}]
  }[path]
}
async function access(req,url,origin,env) {
  const t0=Date.now(),op=url.pathname.slice('/tp/v2/'.length)
  const headers=new Headers(apiHeaders)
  headers.set('X-Terra-Build','19G.1')
  const reply=(data,status=200)=>new Response(JSON.stringify(data),{status,headers})
  if(url.search||!ops.includes(op))return reply({},404)
  if(req.method!=='POST'||req.headers.get('origin')!==origin||
    (req.headers.get('sec-fetch-site')&&req.headers.get('sec-fetch-site')!=='same-origin'))return reply({},403)
  if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')return reply({},415)
  let token=matchCookie(req.headers.get('cookie'),COOKIE)
  let marker='input', verifiedLogin=false, diagnostic=''
  const setCookie=({val,life})=>{
    token=val
    headers.set('Set-Cookie',COOKIE+'='+val+'; Path=/; Secure; HttpOnly; SameSite=Lax'+(life===null?'':'; Max-Age='+life))
  }
  const clear=()=>setCookie({val:'',life:0})
  const abort=new AbortController()
  const timeout=setTimeout(()=>abort.abort(),op==='erase'?18000:op==='session'||op==='sync'?8500:10300)
  let count=0
  async function upstream(endpoint,body,kind,authz=''){
    marker=kind
    diagnostic=kind==='progress'?'DB-NET':'AUTH-NET'
    const h={'Accept':'application/json'}
    if(kind==='progress'){
      if((endpoint!==BOOK_RPC&&endpoint!==ERASE_RPC)||!signed(authz))raise(503,'progress')
      h.Authorization='Bearer '+authz
    }else{
      h.Origin=origin;h['X-Neon-Auth-Middleware']='true'
      if(token)h.Cookie=NEON+'='+token
    }
    if(body)h['Content-Type']='application/json'
    const start=Date.now()
    const r=await fetch(endpoint,{headers:h,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
      redirect:'manual',signal:abort.signal})
    diagnostic=(kind==='progress'?'DB-':'AUTH-')+r.status
    if(r.status>=300&&r.status<400)raise(502,kind)
    if(r.status===429)raise(429,'busy')
    if(r.status>=500)raise(503,kind)
    const raw=await r.text()
    headers.append('Server-Timing',kind+(++count)+';dur='+Math.max(0,Date.now()-start))
    let data=null
    if(raw){
      if(!r.headers.get('content-type')?.toLowerCase().includes('application/json'))raise(502,kind)
      try{data=JSON.parse(raw)}catch{raise(502,kind)}
    }
    if(kind==='progress'&&r.ok)diagnostic='DB-FORMAT'
    return {r,data}
  }
  async function auth(path,payload){
    const {r,data}=await upstream(AUTH+'/'+path,payload,'auth')
    if(!r.ok){
      if(op==='forgot'&&r.status===404&&data?.code==='USER_NOT_FOUND')return {data:null}
      if(data?.code==='EMAIL_NOT_VERIFIED')raise(403,'verify')
      if(['verify','reset'].includes(op)&&[400,401].includes(r.status))raise(400,'otp')
      if((op==='login'||(op==='erase'&&path==='sign-in/email'))&&[400,401].includes(r.status))raise(401,'login')
      if([401,403].includes(r.status)&&['get-session','token','sign-out'].includes(path)){
        if(r.status===403)raise(503,'auth')
        clear();raise(401,'expired')
      }
      raise(400,'input')
    }
    const cookie=authCookie(r.headers)
    if(cookie)setCookie(cookie)
    return {data,jwt:r.headers.get('set-auth-jwt')}
  }
  try{
    const b=await parseBody(req,op==='sync'?MAX:4096)
    if(!b||Array.isArray(b)||typeof b!=='object')raise(400,'input')
    let ticket,who
    if(op==='logout'){
      if(token)await auth('sign-out',{})
      clear();return reply({ok:true})
    }
    if(op==='erase'){
      if(Object.keys(b).join()!=='password'||typeof b.password!=='string'||!b.password||b.password.length>256)raise(400,'input')
      if(!token)return reply({error:'expired'},401)
      const cur=await auth('get-session')
      if(!cur.data?.session||!cur.data?.user?.emailVerified||
        typeof cur.data?.user?.email!=='string'||typeof cur.data?.user?.id!=='string'){clear();raise(401,'expired')}
      const userEmail=cur.data.user.email, userId=cur.data.user.id
      // Re-verify password BEFORE deleting any progress row; keep the existing cookie if password is wrong.
      const prevToken=token; token=''
      let fresh
      try{ fresh=await auth('sign-in/email',{email:userEmail,password:b.password}) }
      catch(e){ token=prevToken; throw e }
      if(!token)raise(502,'cookie')
      if(fresh.data?.user?.id&&fresh.data.user.id!==userId)raise(503,'auth')
      ticket=fresh.jwt
      if(!signed(ticket)) ticket=(await auth('token')).data?.token
      if(!signed(ticket))raise(503,'auth')
      const erased=await upstream(ERASE_RPC,{},'progress',ticket)
      const ed=Array.isArray(erased.data)&&erased.data.length===1?erased.data[0]:erased.data
      if(!erased.r.ok||ed?.failure||typeof ed?.uid!=='string'||!/^[0-9a-f]{64}$/.test(ed.uid)){
        if(erased.r.status===429)raise(429,'busy')
        if(['PGRST202','PGRST301','42501','42883','PGRST303'].includes(ed?.code))diagnostic='DB-'+ed.code
        raise(503,'progress')
      }
      // Path A: zero-secret Better Auth self-deletion endpoint.
      let deleted=false
      try{
        const del=await upstream(AUTH+'/delete-user',{password:b.password},'auth')
        if(del.r.ok&&del.data?.success===true&&del.data?.message==='User deleted'){
          deleted=true
        }else if(del.r.status===400&&del.data?.code==='INVALID_PASSWORD'){
          raise(401,'login')
        }else if(del.r.status!==404&&!(del.r.ok&&del.data?.message==='Verification email sent')){
          if(del.r.status===429)raise(429,'busy')
          raise(503,'erase-partial')
        }
      }catch(e){
        if(['login','busy','erase-partial'].includes(e.reason))throw e
        raise(503,'erase-partial')
      }
      // Path B fallback: Neon Management API if Path A is disabled on the hosted branch.
      if(!deleted){
        const key=env?.NEON_API_KEY,proj=env?.NEON_PROJECT_ID,branch=env?.NEON_BRANCH_ID
        if(!key||!proj||!branch||!/^[a-z0-9-]{4,64}$/.test(proj)||
          !/^br-[a-z0-9-]{4,64}$/.test(branch)||!/^[A-Za-z0-9_-]{8,128}$/.test(userId)){
          diagnostic='AUTH-DELOFF';raise(503,'erase-partial')
        }
        let sub=''
        try{
          const seg=ticket.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')
          sub=JSON.parse(atob(seg.padEnd(seg.length+(4-seg.length%4)%4,'='))).sub||''
        }catch{}
        if(sub!==userId){diagnostic='AUTH-SUB';raise(503,'erase-partial')}
        marker='auth';diagnostic='MGMT-NET'
        const start=Date.now()
        const mr=await fetch(MGMT_BASE+proj+'/branches/'+branch+'/auth/users/'+encodeURIComponent(userId),{
          method:'DELETE',headers:{'Authorization':'Bearer '+key,'Accept':'application/json'},
          redirect:'manual',signal:abort.signal
        })
        headers.append('Server-Timing','mgmt;dur='+Math.max(0,Date.now()-start))
        diagnostic='MGMT-'+mr.status
        if(mr.status===429)raise(429,'busy')
        if(![200,204,404].includes(mr.status))raise(503,'erase-partial')
      }
      // Best-effort second erase to clean up any concurrent sync from another tab.
      try{ await upstream(ERASE_RPC,{},'progress',ticket) }catch{}
      clear()
      headers.append('Server-Timing','total;dur='+(Date.now()-t0))
      return reply({ok:true})
    }
    if(op==='session'||op==='sync'){
      const sk=Object.keys(b).sort().join()
      if(op==='sync'&&((sk!=='library,records,rev,settings,uid'&&sk!=='library,multi,records,rev,settings,uid')||b.library!=='demo'))raise(400,'input')
      if(op==='session'&&Object.keys(b).length)raise(400,'input')
      if(!token)return op==='session'?reply({uid:null}):reply({error:'expired'},401)
      if(op==='session'){
        const x=await auth('get-session')
        if(!x.data?.session||!x.data?.user?.emailVerified){clear();return reply({uid:null})}
        ticket=x.jwt;who=x.data.user.email
      }
    }else{
      token='' // a prior user's cookie must never be inherited by a new sign-in
      const [path,payload]=form(op,b)
      if(op==='reset')await auth('email-otp/check-verification-otp',{email:b.email,otp:b.otp,type:'forget-password'})
      const x=await auth(path,payload)
      if(op!=='login'&&op!=='verify')return reply({ok:true})
      if(op==='verify'&&!token)return reply({uid:null})
      if(!token)raise(502,'cookie')
      if(x.data?.user?.emailVerified===false){clear();raise(403,'verify')}
      verifiedLogin=true
      ticket=x.jwt;who=x.data?.user?.email||b.email
    }
    if(!signed(ticket)) ticket=(await auth('token')).data?.token
    if(!signed(ticket))raise(503,'auth')
    const {r,data:result}=await upstream(BOOK_RPC,{p_delta:op==='sync'?b:null},'progress',ticket)
    const data=Array.isArray(result)&&result.length===1 ? result[0] : result
    if(!r.ok){
      // A database gateway rejection is not proof of an expired account cookie.
      if(r.status===413)raise(413,'large')
      if(r.status===429)raise(429,'busy')
      if(['PGRST202','PGRST301','42501','42883','PGRST303'].includes(data?.code))diagnostic='DB-'+data.code
      raise(503,'progress')
    }
    if(data?.failure){
      if(data.failure==='conflict'&&op==='sync') raise(409,'conflict')
      if(data.failure==='large'&&op==='sync') raise(413,'large')
      if(data.failure==='input'&&op==='sync') raise(400,'input')
      diagnostic=data.failure==='identity'?'DB-ID':'DB-CHECK'
      raise(503,'progress')
    }
    if(data?.book?.format!=='terra-progress-1'||data.book.library!=='demo'||
      !Array.isArray(data.book.records)||(data.book.multi!==undefined&&!Array.isArray(data.book.multi))||
      typeof data.book.settings?.effects!=='boolean'||
      typeof data.book.settings?.pins!=='boolean'||typeof data.uid!=='string'||
      !(/^[0-9a-f]{64}$/).test(data.uid)||!Number.isSafeInteger(data.rev)||data.rev<0||
      (op==='sync'&&data.uid!==b.uid))raise(502,'progress')
    headers.append('Server-Timing','total;dur='+(Date.now()-t0))
    return reply({uid:data.uid,rev:data.rev,book:data.book,conflicts:data.conflicts,name:mask(who)})
  }catch(err){
    if(err.message==='size')return reply({error:'large'},413)
    if(op==='logout'&&err.reason==='expired')return reply({ok:true})
    const status=err.status|| (marker==='input'?400:abort.signal.aborted?504:503)
    const pending=verifiedLogin&&!!token&&status>=500
    if(abort.signal.aborted)diagnostic=marker==='progress'?'DB-TIME':'AUTH-TIME'
    const code=status>=500&&diagnostic?diagnostic:undefined
    return reply({error:err.reason||marker,pending,code},status)
  }finally{clearTimeout(timeout)}
}
// Only the illustrated Pages build injects keys from the verified inventory.
const hdKeys = new Set(/*HD_KEYS*/[])
const hdRevision = '99e3e9bd32ba0d0080b343e36ff7004aaa63c7ef'
async function illustration(req, url, ctx) {
  if (req.method !== 'GET' || url.search) return fail(400)
  const key = url.pathname.match(/^\/tp\/art\/v1\/(char_[A-Za-z0-9_-]+)\.png$/)?.[1]
  if (!key || !hdKeys.has(key)) return fail(404)
  if (req.headers.get('Sec-Fetch-Site') === 'cross-site') return fail(403)
  const cache = globalThis.caches?.default
  const cacheKey = new Request(url.href)
  if (cache) {
    try {
      const hit = await cache.match(cacheKey)
      if (hit) return hit
    } catch { /* Cache misses and cache failures use the same upstream. */ }
  }
  const stem = key.replaceAll('-', '#').replace(/_1plus$/, '_1+')
  const src = 'https://raw.githubusercontent.com/yuanyan3060/ArknightsGameResource/' +
    hdRevision + '/skin/' + encodeURIComponent(stem) + 'b.png'
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 18000)
  try {
    // Never pass the visitor's cookies, URL parameters or authorization upstream.
    // Older Pages compatibility dates reject 'error' before sending the request.
    // Return the first response and reject every non-200 status below, including redirects.
    const r = await fetch(src, {redirect:'manual', signal:abort.signal})
    const bytes = Number(r.headers.get('Content-Length'))
    if (r.status !== 200 || !r.body || r.headers.get('Content-Type')?.split(';')[0] !== 'image/png' ||
        bytes > 12 * 1024 * 1024) {
      if (r.body) await r.body.cancel()
      return fail(502)
    }
    const result = new Response(r.body, {headers:{
      'Content-Type':'image/png', 'Cache-Control':'public, max-age=604800',
      'Cross-Origin-Resource-Policy':'same-origin', 'X-Content-Type-Options':'nosniff',
      'X-Robots-Tag':'noindex, noarchive'
    }})
    if (cache && ctx?.waitUntil) ctx.waitUntil(cache.put(cacheKey, result.clone()).catch(()=>{}))
    return result
  } catch { return fail(502) }
  finally { clearTimeout(timer) }
}
export default {
 async fetch(req,env,ctx){
   const url=new URL(req.url)
   if(!url.pathname.startsWith('/tp/'))return env.ASSETS.fetch(req)
   if(url.origin!==HOST)return fail(403)
   if(url.pathname.startsWith('/tp/art/'))return illustration(req,url,ctx)
   if(url.pathname==='/tp/ready'&&req.method==='GET'&&!url.search)
     return new Response('19G.1',{headers:{'Content-Type':'text/plain','Cache-Control':'no-store',
       'Access-Control-Allow-Origin':'https://terra-palette.github.io','X-Robots-Tag':'noindex'}})
   if(url.pathname.startsWith('/tp/v2/'))return access(req,url,HOST,env)
   return legacy.fetch(req,env)
 }
}
