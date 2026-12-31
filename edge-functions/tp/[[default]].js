// Auto-generated from cloud/pages/worker.mjs by cloud/pages/build.cjs --refresh-edgeone.
// Cloudflare Pages advanced mode. Only /tp/* enters this function.
const MAX = 2097152
const apiHeaders = {
  'Cache-Control': 'private, no-store',
  'Content-Type': 'application/json; charset=utf-8',
  'Cross-Origin-Resource-Policy': 'same-origin',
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

// Fixed routes only. All upstream sessions remain in the same Neon Auth branch.
const AUTH = 'https://identity.example.invalid/neondb/auth'
// Do not send the browser Cookie to the database. Only a short-lived verified token
// is forwarded to the fixed RPCs on the same branch as AUTH.
const BOOK_RPC = 'https://data.example.invalid/neondb/rest/v1/rpc/tp19_book'
const ERASE_RPC = 'https://data.example.invalid/neondb/rest/v1/rpc/tp25_erase'
const MGMT_BASE = 'https://console.neon.tech/api/v2/projects/'
function resolveEndpoints(env){
  if(AUTH.startsWith('https://ep-'))return {auth:AUTH,book:BOOK_RPC,erase:ERASE_RPC}
  const o=env?.TP_AUTH_ORIGIN
  if(typeof o==='string'&&o.length<=255&&/^https:\/\/ep-[a-z0-9-]+\.neonauth\.[a-z0-9-]+(?:\.[a-z0-9-]+)*\.neon\.tech$/.test(o)){
    const d=o.replace('.neonauth.','.apirest.')
    return {auth:o+'/neondb/auth',book:d+'/neondb/rest/v1/rpc/tp19_book',erase:d+'/neondb/rest/v1/rpc/tp25_erase'}
  }
  return {auth:AUTH,book:BOOK_RPC,erase:ERASE_RPC}
}
const HOST = 'https://terra-palette.pages.dev'
const CUSTOM_HOST = 'https://terra-palette.top'
const HOSTS = new Set([CUSTOM_HOST, HOST])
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
  const t0=Date.now(),op=url.pathname.slice('/tp/v2/'.length),ep=resolveEndpoints(env)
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
      if((endpoint!==ep.book&&endpoint!==ep.erase)||!signed(authz))raise(503,'progress')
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
    const {r,data}=await upstream(ep.auth+'/'+path,payload,'auth')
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
      const erased=await upstream(ep.erase,{},'progress',ticket)
      const ed=Array.isArray(erased.data)&&erased.data.length===1?erased.data[0]:erased.data
      if(!erased.r.ok||ed?.failure||typeof ed?.uid!=='string'||!/^[0-9a-f]{64}$/.test(ed.uid)){
        if(erased.r.status===429)raise(429,'busy')
        if(['PGRST202','PGRST301','42501','42883','PGRST303'].includes(ed?.code))diagnostic='DB-'+ed.code
        raise(503,'progress')
      }
      // Path A: zero-secret Better Auth self-deletion endpoint.
      let deleted=false
      try{
        const del=await upstream(ep.auth+'/delete-user',{password:b.password},'auth')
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
      try{ await upstream(ep.erase,{},'progress',ticket) }catch{}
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
    const {r,data:result}=await upstream(ep.book,{p_delta:op==='sync'?b:null},'progress',ticket)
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
const hdKeys = new Set(["char_002_amiya_1","char_002_amiya_1plus","char_002_amiya_2","char_002_amiya_epoque-4","char_002_amiya_sale-21","char_002_amiya_test-1","char_002_amiya_winter-1","char_003_kalts_1","char_003_kalts_2","char_003_kalts_boc-6","char_003_kalts_sale-14","char_003_kalts_sale-14_sp","char_009_12fce_1","char_010_chen_1","char_010_chen_2","char_010_chen_nian-2","char_010_chen_sale-10","char_017_huang_1","char_017_huang_2","char_017_huang_as-1","char_017_huang_witch-5","char_1001_amiya2_2","char_1001_amiya2_casc-1","char_1001_amiya2_sale-16","char_1001_amiya2_sale-16_sp","char_1011_lava2_1","char_1011_lava2_2","char_1011_lava2_nian-6","char_1011_lava2_whirlwind-9","char_1012_skadi2_1","char_1012_skadi2_2","char_1012_skadi2_boc-4","char_1012_skadi2_iteration-2","char_1013_chen2_1","char_1013_chen2_2","char_1013_chen2_boc-6","char_1013_chen2_summer-20","char_1014_nearl2_1","char_1014_nearl2_2","char_1014_nearl2_epoque-17","char_1015_aglna2_1","char_1015_aglna2_2","char_1016_agoat2_1","char_1016_agoat2_2","char_1016_agoat2_epoque-34","char_1016_agoat2_epoque-57","char_1019_siege2_1","char_1019_siege2_2","char_1019_siege2_epoque-50","char_101_sora_1","char_101_sora_2","char_101_sora_epoque-17","char_101_sora_summer-1","char_1020_reed2_1","char_1020_reed2_2","char_1020_reed2_epoque-30","char_1020_reed2_snow-8","char_1020_reed2_summer-17","char_1021_kroos2_1","char_1021_kroos2_2","char_1021_kroos2_game-3","char_1021_kroos2_nian-8","char_1022_flwr2_1","char_1022_flwr2_2","char_1023_ghost2_1","char_1023_ghost2_2","char_1023_ghost2_boc-6","char_1024_hbisc2_1","char_1024_hbisc2_2","char_1024_hbisc2_unveiling-2","char_1026_gvial2_1","char_1026_gvial2_2","char_1026_gvial2_summer-12","char_1027_greyy2_1","char_1027_greyy2_2","char_1027_greyy2_breaker-1","char_1027_greyy2_snow-5","char_1027_greyy2_wild-12","char_1028_texas2_1","char_1028_texas2_2","char_1028_texas2_epoque-36","char_1028_texas2_iteration-1","char_1029_yato2_1","char_1029_yato2_2","char_102_texas_1","char_102_texas_2","char_102_texas_epoque-7","char_102_texas_winter-1","char_1030_noirc2_1","char_1030_noirc2_2","char_1031_slent2_1","char_1031_slent2_2","char_1031_slent2_epoque-32","char_1032_excu2_1","char_1032_excu2_2","char_1032_excu2_sale-12","char_1032_excu2_sanrio-2","char_1033_swire2_1","char_1033_swire2_2","char_1033_swire2_ambienceSynesthesia-4","char_1033_swire2_nlc-1","char_1034_jesca2_1","char_1034_jesca2_2","char_1034_jesca2_cfa-1","char_1035_wisdel_1","char_1035_wisdel_2","char_1035_wisdel_game-9","char_1035_wisdel_sale-14","char_1036_fang2_1","char_1036_fang2_2","char_1036_fang2_snow-8","char_1037_amiya3_2","char_1037_amiya3_sale-13","char_1038_whitw2_1","char_1038_whitw2_2","char_1038_whitw2_sale-15","char_1039_thorn2_1","char_1039_thorn2_2","char_1039_thorn2_marthe-9","char_103_angel_1","char_103_angel_2","char_103_angel_kfc-1","char_103_angel_sale-8","char_103_angel_wild-1","char_1040_blaze2_1","char_1040_blaze2_2","char_1040_blaze2_nlc-1","char_1040_blaze2_winter-5","char_1041_angel2_1","char_1041_angel2_2","char_1041_angel2_iteration-6","char_1041_angel2_iteration-6_sp","char_1042_phatm2_1","char_1042_phatm2_2","char_1042_phatm2_sightseer-4","char_1043_leizi2_1","char_1043_leizi2_2","char_1043_leizi2_game-8","char_1044_hsgma2_1","char_1044_hsgma2_2","char_1044_hsgma2_whirlwind-11","char_1045_svash2_1","char_1045_svash2_2","char_1045_svash2_sale-20","char_1045_svash2_sale-20_sp","char_1046_sbell2_1","char_1046_sbell2_2","char_1046_sbell2_ambienceSynesthesia-8","char_1047_halo2_1","char_1047_halo2_2","char_1047_halo2_striker-4","char_1048_orchd2_1","char_1048_orchd2_2","char_1049_catap2_1","char_1049_catap2_2","char_1050_chen3_1","char_1050_chen3_2","char_1051_headb2_1","char_1051_headb2_2","char_1052_kalts2_1","char_1052_kalts2_2","char_106_franka_1","char_106_franka_2","char_106_franka_ncg-1","char_107_liskam_1","char_107_liskam_2","char_107_liskam_nian-2","char_107_liskam_striker-1","char_108_silent_1","char_108_silent_2","char_108_silent_sweep-1","char_108_silent_winter-2","char_109_fmout_1","char_109_fmout_2","char_109_fmout_epoque-2","char_110_deepcl_1","char_110_deepcl_2","char_110_deepcl_winter-3","char_112_siege_1","char_112_siege_2","char_112_siege_striker-2","char_112_siege_wild-2","char_113_cqbw_1","char_113_cqbw_2","char_113_cqbw_epoque-7","char_115_headbr_1","char_115_headbr_2","char_115_headbr_it-1","char_115_headbr_marthe-2","char_117_myrrh_1","char_117_myrrh_2","char_117_myrrh_wild-1","char_118_yuki_1","char_118_yuki_2","char_118_yuki_boc-2","char_120_hibisc_1","char_120_hibisc_nian-1","char_121_lava_1","char_121_lava_sale-9","char_122_beagle_1","char_122_beagle_boc-1","char_123_fang_1","char_123_fang_winter-1","char_124_kroos_1","char_124_kroos_sale-14","char_124_kroos_sale-14_sp","char_124_kroos_witch-1","char_126_shotst_1","char_126_shotst_2","char_126_shotst_epoque-10","char_126_shotst_epoque-28","char_127_estell_1","char_127_estell_2","char_127_estell_epoque-50","char_128_plosis_1","char_128_plosis_2","char_128_plosis_epoque-3","char_128_plosis_yun-4","char_129_bluep_1","char_129_bluep_2","char_129_bluep_iteration-2","char_129_bluep_marthe-3","char_130_doberm_1","char_130_doberm_2","char_130_doberm_epoque-7","char_131_flameb_1","char_131_flameb_2","char_131_flameb_summer-8","char_131_flameb_whirlwind-6","char_133_mm_1","char_133_mm_2","char_133_mm_summer-20","char_134_ifrit_1","char_134_ifrit_2","char_134_ifrit_kfc-1","char_134_ifrit_rilakkuma-1","char_134_ifrit_summer-1","char_135_halo_1","char_135_halo_2","char_135_halo_epoque-25","char_136_hsguma_1","char_136_hsguma_2","char_136_hsguma_nian-3","char_136_hsguma_summer-16","char_137_brownb_1","char_137_brownb_2","char_137_brownb_kitchen-1","char_140_whitew_1","char_140_whitew_2","char_140_whitew_boc-1","char_141_nights_1","char_141_nights_2","char_141_nights_breaker-1","char_143_ghost_1","char_143_ghost_2","char_143_ghost_winter-1","char_144_red_1","char_144_red_2","char_144_red_summer-6","char_145_prove_1","char_145_prove_2","char_145_prove_summer-3","char_145_prove_wild-5","char_147_shining_1","char_147_shining_2","char_147_shining_summer-1","char_148_nearl_1","char_148_nearl_2","char_148_nearl_summer-2","char_149_scave_1","char_149_scave_2","char_149_scave_striker-2","char_1502_crosly_1","char_1502_crosly_2","char_1502_crosly_iteration-5","char_150_snakek_1","char_150_snakek_2","char_150_snakek_wild-1","char_150_snakek_yun-7","char_151_myrtle_1","char_151_myrtle_2","char_151_myrtle_epoque-12","char_151_myrtle_summer-12","char_151_myrtle_taiko-1","char_154_morgan_1","char_154_morgan_2","char_154_morgan_epoque-47","char_155_tiger_1","char_155_tiger_2","char_155_tiger_striker-2","char_157_dagda_1","char_157_dagda_2","char_158_milu_1","char_158_milu_2","char_158_milu_snow-2","char_158_milu_wild-2","char_159_peacok_1","char_159_peacok_2","char_159_peacok_game-1","char_163_hpsts_1","char_163_hpsts_2","char_163_hpsts_boc-10","char_164_nightm_1","char_164_nightm_2","char_164_nightm_epoque-5","char_164_nightm_unveiling-2","char_166_skfire_1","char_166_skfire_2","char_166_skfire_summer-1","char_171_bldsk_1","char_171_bldsk_2","char_171_bldsk_summer-7","char_171_bldsk_witch-1","char_172_svrash_1","char_172_svrash_2","char_172_svrash_ambienceSynesthesia-4","char_172_svrash_snow-1","char_172_svrash_summer-4","char_173_slchan_1","char_173_slchan_2","char_173_slchan_wild-1","char_173_slchan_wwf-1","char_174_slbell_1","char_174_slbell_2","char_174_slbell_snow-1","char_179_cgbird_1","char_179_cgbird_2","char_179_cgbird_sightseer-1","char_179_cgbird_witch-1","char_180_amgoat_1","char_180_amgoat_2","char_180_amgoat_sanrio-2","char_180_amgoat_summer-5","char_181_flower_1","char_181_flower_2","char_181_flower_daily-1","char_181_flower_epoque-9","char_183_skgoat_1","char_183_skgoat_2","char_183_skgoat_epoque-30","char_185_frncat_1","char_185_frncat_2","char_185_frncat_marthe-12","char_185_frncat_wild-7","char_187_ccheal_1","char_187_ccheal_2","char_187_ccheal_epoque-2","char_188_helage_1","char_188_helage_2","char_188_helage_boc-2","char_188_helage_snow-9","char_190_clour_1","char_190_clour_2","char_190_clour_epoque-43","char_192_falco_1","char_192_falco_marthe-6","char_193_frostl_1","char_193_frostl_2","char_193_frostl_boc-4","char_194_leto_1","char_194_leto_2","char_194_leto_sightseer-4","char_195_glassb_1","char_195_glassb_2","char_195_glassb_kitchen-1","char_196_sunbr_1","char_196_sunbr_2","char_196_sunbr_summer-1","char_197_poca_1","char_197_poca_2","char_197_poca_epoque-12","char_197_poca_rilakkuma-1","char_198_blackd_1","char_198_blackd_2","char_198_blackd_as-1","char_198_blackd_winter-1","char_199_yak_1","char_199_yak_2","char_199_yak_summer-1","char_2012_typhon_1","char_2012_typhon_2","char_2012_typhon_summer-17","char_2012_typhon_wild-9","char_2013_cerber_1","char_2013_cerber_2","char_2013_cerber_summer-4","char_2013_cerber_whirlwind-2","char_2014_nian_1","char_2014_nian_2","char_2014_nian_cfa-1","char_2014_nian_nian-4","char_2015_dusk_1","char_2015_dusk_2","char_2015_dusk_nian-12","char_2015_dusk_nian-7","char_201_moeshd_1","char_201_moeshd_2","char_201_moeshd_kfc-1","char_201_moeshd_summer-4","char_2023_ling_1","char_2023_ling_2","char_2023_ling_ncg-1","char_2023_ling_nian-12","char_2023_ling_nian-9","char_2024_chyue_1","char_2024_chyue_2","char_2024_chyue_cfa-1","char_2024_chyue_nian-10","char_2025_shu_1","char_2025_shu_2","char_2025_shu_nian-11","char_2025_shu_nlc-1","char_2026_yu_1","char_2026_yu_2","char_2026_yu_nian-12","char_2027_wang_1","char_2027_wang_2","char_202_demkni_1","char_202_demkni_2","char_202_demkni_ambienceSynesthesia-7","char_202_demkni_boc-1","char_202_demkni_test-1","char_204_platnm_1","char_204_platnm_2","char_204_platnm_summer-3","char_206_gnosis_1","char_206_gnosis_2","char_206_gnosis_boc-4","char_208_melan_1","char_208_melan_epoque-1","char_209_ardign_1","char_209_ardign_epoque-26","char_209_ardign_snow-1","char_210_stward_1","char_210_stward_sale-6","char_211_adnach_1","char_211_adnach_sale-5","char_212_ansel_1","char_212_ansel_epoque-29","char_212_ansel_summer-1","char_213_mostma_1","char_213_mostma_2","char_213_mostma_ambienceSynesthesia-6","char_213_mostma_epoque-5","char_214_kafka_1","char_214_kafka_2","char_214_kafka_snow-3","char_215_mantic_1","char_215_mantic_2","char_215_mantic_epoque-19","char_215_mantic_epoque-4","char_218_cuttle_1","char_218_cuttle_2","char_218_cuttle_epoque-12","char_219_meteo_1","char_219_meteo_2","char_219_meteo_summer-22","char_219_meteo_sweep-1","char_220_grani_1","char_220_grani_2","char_220_grani_epoque-6","char_222_bpipe_1","char_222_bpipe_2","char_222_bpipe_epoque-28","char_222_bpipe_epoque-40","char_222_bpipe_race-1","char_225_haak_1","char_225_haak_2","char_225_haak_nian-4","char_225_haak_nian-5","char_226_hmau_1","char_226_hmau_2","char_226_hmau_nian-4","char_230_savage_1","char_230_savage_2","char_230_savage_boc-8","char_230_savage_kitchen-3","char_230_savage_sale-17","char_235_jesica_1","char_235_jesica_2","char_235_jesica_nian-2","char_235_jesica_sweep-1","char_235_jesica_wild-2","char_236_rope_1","char_236_rope_2","char_236_rope_summer-2","char_236_rope_witch-1","char_237_gravel_1","char_237_gravel_2","char_237_gravel_winter-2","char_240_wyvern_1","char_240_wyvern_game-4","char_241_panda_1","char_241_panda_2","char_241_panda_marthe-1","char_241_panda_nian-7","char_242_otter_1","char_242_otter_2","char_242_otter_ghost-1","char_243_waaifu_1","char_243_waaifu_2","char_243_waaifu_whirlwind-2","char_245_cello_1","char_245_cello_2","char_245_cello_sale-12","char_248_mgllan_1","char_248_mgllan_2","char_248_mgllan_epoque-60","char_248_mgllan_kitchen-1","char_249_mlyss_1","char_249_mlyss_2","char_249_mlyss_ambienceSynesthesia-6","char_249_mlyss_boc-8","char_250_phatom_1","char_250_phatom_2","char_250_phatom_ghost-1","char_250_phatom_sale-4","char_252_bibeak_1","char_252_bibeak_2","char_252_bibeak_winter-2","char_253_greyy_1","char_253_greyy_2","char_253_greyy_epoque-515","char_253_greyy_epoque-8","char_254_vodfox_1","char_254_vodfox_2","char_254_vodfox_witch-2","char_254_vodfox_yun-8","char_258_podego_1","char_258_podego_2","char_258_podego_epoque-9","char_260_durnar_1","char_260_durnar_2","char_260_durnar_epoque-42","char_261_sddrag_1","char_261_sddrag_2","char_261_sddrag_ambienceSynesthesia-2","char_263_skadi_1","char_263_skadi_2","char_263_skadi_marthe-5","char_263_skadi_summer-3","char_264_f12yin_1","char_264_f12yin_2","char_264_f12yin_boc-3","char_264_f12yin_epoque-15","char_264_f12yin_marthe-13","char_265_sophia_1","char_265_sophia_2","char_265_sophia_epoque-11","char_271_spikes_1","char_271_spikes_2","char_271_spikes_unveiling-1","char_271_spikes_winter-2","char_272_strong_1","char_272_strong_2","char_272_strong_summer-6","char_274_astesi_1","char_274_astesi_2","char_274_astesi_epoque-23","char_274_astesi_epoque-5","char_274_astesi_shining-1","char_275_breeze_1","char_275_breeze_2","char_275_breeze_unveiling-4","char_277_sqrrel_1","char_277_sqrrel_2","char_277_sqrrel_ghost-1","char_278_orchid_1","char_278_orchid_boc-6","char_279_excu_1","char_279_excu_2","char_279_excu_boc-1","char_281_popka_1","char_281_popka_sale-18","char_281_popka_witch-5","char_282_catap_1","char_282_catap_summer-17","char_283_midn_1","char_283_midn_boc-1","char_284_spot_1","char_284_spot_boc-3","char_285_medic2_1","char_285_medic2_boc-4","char_286_cast3_1","char_286_cast3_summer-1","char_289_gyuki_1","char_289_gyuki_2","char_289_gyuki_epoque-40","char_290_vigna_1","char_290_vigna_2","char_290_vigna_as-1","char_290_vigna_summer-1","char_291_aglina_1","char_291_aglina_2","char_291_aglina_boc-1","char_291_aglina_summer-5","char_293_thorns_1","char_293_thorns_2","char_293_thorns_boc-8","char_293_thorns_it-1","char_294_ayer_1","char_294_ayer_2","char_294_ayer_boc-3","char_297_hamoni_1","char_297_hamoni_2","char_297_hamoni_epoque-24","char_297_hamoni_unveiling-1","char_298_susuro_1","char_298_susuro_2","char_298_susuro_summer-6","char_298_susuro_winter-4","char_300_phenxi_1","char_300_phenxi_2","char_300_phenxi_boc-9","char_300_phenxi_witch-4","char_301_cutter_1","char_301_cutter_2","char_301_cutter_marthe-8","char_302_glaze_1","char_302_glaze_2","char_302_glaze_summer-11","char_304_zebra_1","char_304_zebra_2","char_304_zebra_wild-6","char_306_leizi_1","char_306_leizi_2","char_306_leizi_game-3","char_308_swire_1","char_308_swire_2","char_308_swire_nian-2","char_311_mudrok_1","char_311_mudrok_2","char_311_mudrok_ambienceSynesthesia-2","char_311_mudrok_summer-6","char_311_mudrok_wild-10","char_322_lmlee_1","char_322_lmlee_2","char_322_lmlee_sanrio-1","char_322_lmlee_whirlwind-10","char_322_lmlee_witch-3","char_325_bison_1","char_325_bison_2","char_325_bison_yun-7","char_326_glacus_1","char_326_glacus_2","char_326_glacus_ghost-1","char_328_cammou_1","char_328_cammou_2","char_328_cammou_summer-22","char_328_cammou_witch-2","char_332_archet_1","char_332_archet_2","char_332_archet_sale-14","char_332_archet_shining-1","char_333_sidero_1","char_333_sidero_2","char_333_sidero_summer-6","char_336_folivo_1","char_336_folivo_2","char_336_folivo_epoque-22","char_336_folivo_wild-11","char_337_utage_1","char_337_utage_2","char_337_utage_epoque-15","char_337_utage_summer-4","char_338_iris_1","char_338_iris_2","char_338_iris_witch-3","char_340_shwaz_1","char_340_shwaz_2","char_340_shwaz_snow-1","char_340_shwaz_striker-1","char_341_sntlla_1","char_341_sntlla_2","char_341_sntlla_summer-15","char_343_tknogi_1","char_343_tknogi_2","char_343_tknogi_epoque-9","char_343_tknogi_snow-6","char_344_beewax_1","char_344_beewax_2","char_344_beewax_epoque-9","char_344_beewax_summer-11","char_345_folnic_1","char_345_folnic_2","char_345_folnic_wild-4","char_346_aosta_1","char_346_aosta_2","char_346_aosta_game-2","char_347_jaksel_1","char_347_jaksel_2","char_347_jaksel_whirlwind-2","char_348_ceylon_1","char_348_ceylon_2","char_348_ceylon_summer-13","char_349_chiave_1","char_349_chiave_2","char_349_chiave_race-2","char_350_surtr_1","char_350_surtr_2","char_350_surtr_ambienceSynesthesia-6","char_350_surtr_it-1","char_350_surtr_summer-9","char_355_ethan_1","char_355_ethan_2","char_355_ethan_epoque-7","char_356_broca_1","char_356_broca_2","char_356_broca_marthe-4","char_358_lisa_1","char_358_lisa_2","char_358_lisa_epoque-22","char_358_lisa_lxh-1","char_358_lisa_wild-3","char_362_saga_1","char_362_saga_2","char_362_saga_sale-9","char_363_toddi_1","char_363_toddi_2","char_365_aprl_1","char_365_aprl_2","char_365_aprl_wild-3","char_366_acdrop_1","char_366_acdrop_2","char_366_acdrop_summer-21","char_366_acdrop_whirlwind-4","char_367_swllow_1","char_367_swllow_2","char_367_swllow_boc-1","char_369_bena_1","char_369_bena_2","char_369_bena_epoque-38","char_373_lionhd_1","char_373_lionhd_2","char_373_lionhd_snow-3","char_373_lionhd_wild-3","char_376_therex_1","char_376_therex_marthe-7","char_377_gdglow_1","char_377_gdglow_2","char_377_gdglow_sanrio-1","char_377_gdglow_snow-5","char_377_gdglow_summer-12","char_378_asbest_1","char_378_asbest_2","char_378_asbest_whirlwind-3","char_379_sesa_1","char_379_sesa_2","char_379_sesa_game-5","char_381_bubble_1","char_381_bubble_2","char_381_bubble_marthe-11","char_383_snsant_1","char_383_snsant_2","char_383_snsant_witch-2","char_385_finlpp_1","char_385_finlpp_2","char_385_finlpp_nian-11","char_388_mint_1","char_388_mint_2","char_388_mint_epoque-22","char_388_mint_epoque-30","char_391_rosmon_1","char_391_rosmon_2","char_391_rosmon_epoque-17","char_391_rosmon_sale-16","char_393_toledo_1","char_393_toledo_2","char_394_hadiya_1","char_394_hadiya_2","char_4000_jnight_1","char_4000_jnight_boc-7","char_4004_pudd_1","char_4004_pudd_2","char_4004_pudd_snow-5","char_4006_melnte_1","char_4006_melnte_2","char_4006_melnte_epoque-33","char_4009_irene_1","char_4009_irene_2","char_4009_irene_ambienceSynesthesia-3","char_4009_irene_game-3","char_400_weedy_1","char_400_weedy_2","char_400_weedy_sightseer-1","char_400_weedy_snow-2","char_4010_etlchi_1","char_4010_etlchi_2","char_4010_etlchi_winter-5","char_4011_lessng_1","char_4011_lessng_2","char_4011_lessng_whirlwind-7","char_4013_kjera_1","char_4013_kjera_2","char_4013_kjera_epoque-18","char_4014_lunacu_1","char_4014_lunacu_2","char_4014_lunacu_yun-1","char_4015_spuria_1","char_4015_spuria_2","char_4015_spuria_epoque-58","char_4016_kazema_1","char_4016_kazema_2","char_4016_kazema_witch-3","char_4017_puzzle_1","char_4017_puzzle_2","char_4017_puzzle_epoque-29","char_4017_puzzle_shining-3","char_4019_ncdeer_1","char_4019_ncdeer_2","char_4019_ncdeer_ncdeer-1","char_401_elysm_1","char_401_elysm_2","char_401_elysm_snow-2","char_401_elysm_summer-9","char_4023_rfalcn_1","char_4023_rfalcn_2","char_4023_rfalcn_epoque-52","char_4025_aprot2_1","char_4025_aprot2_2","char_4025_aprot2_whirlwind-5","char_4026_vulpis_1","char_4026_vulpis_2","char_4026_vulpis_epoque-55","char_4027_heyak_1","char_4027_heyak_2","char_4027_heyak_ambienceSynesthesia-4","char_4027_heyak_epoque-50","char_402_tuye_1","char_402_tuye_2","char_402_tuye_epoque-14","char_4031_liesel_1","char_4031_liesel_2","char_4032_provs_1","char_4032_provs_2","char_4032_provs_summer-17","char_4032_provs_wild-7","char_4036_forcer_1","char_4036_forcer_2","char_4036_forcer_epoque-20","char_4037_demetr_1","char_4037_demetr_2","char_4039_horn_1","char_4039_horn_2","char_4039_horn_epoque-24","char_4039_horn_epoque-59","char_4040_rockr_1","char_4040_rockr_2","char_4040_rockr_lxh-1","char_4041_chnut_1","char_4041_chnut_2","char_4041_chnut_summer-12","char_4042_lumen_1","char_4042_lumen_2","char_4042_lumen_ambienceSynesthesia-3","char_4042_lumen_sanrio-2","char_4043_erato_1","char_4043_erato_2","char_4043_erato_snow-5","char_4045_heidi_1","char_4045_heidi_2","char_4045_heidi_epoque-24","char_4046_ebnhlz_1","char_4046_ebnhlz_2","char_4046_ebnhlz_boc-6","char_4047_pianst_1","char_4047_pianst_2","char_4047_pianst_wild-8","char_4048_doroth_1","char_4048_doroth_2","char_4048_doroth_witch-4","char_4051_akkord_1","char_4051_akkord_2","char_4051_akkord_summer-23","char_4052_surfer_1","char_4052_surfer_2","char_4052_surfer_nian-12","char_4054_malist_1","char_4054_malist_2","char_4054_malist_summer-14","char_4055_bgsnow_1","char_4055_bgsnow_2","char_4055_bgsnow_wild-7","char_4055_bgsnow_yun-7","char_4056_titi_1","char_4056_titi_2","char_4058_pepe_1","char_4058_pepe_2","char_4058_pepe_sightseer-2","char_405_absin_1","char_405_absin_2","char_405_absin_epoque-28","char_4062_totter_1","char_4062_totter_2","char_4062_totter_summer-17","char_4063_quartz_1","char_4063_quartz_2","char_4063_quartz_epoque-39","char_4064_mlynar_1","char_4064_mlynar_2","char_4064_mlynar_epoque-28","char_4064_mlynar_iteration-3","char_4065_judge_1","char_4065_judge_2","char_4065_judge_epoque-33","char_4065_judge_snow-6","char_4066_highmo_1","char_4066_highmo_2","char_4066_highmo_epoque-45","char_4066_highmo_nian-10","char_4067_lolxh_1","char_4067_lolxh_2","char_4071_peper_1","char_4071_peper_2","char_4071_peper_whirlwind-5","char_4072_ironmn_1","char_4072_ironmn_2","char_4072_ironmn_ambienceSynesthesia-5","char_4072_ironmn_summer-11","char_4077_palico_1","char_4077_palico_mh-1","char_4078_bdhkgt_1","char_4078_bdhkgt_2","char_4078_bdhkgt_yun-2","char_4079_haini_1","char_4079_haini_2","char_4079_haini_epoque-45","char_4080_lin_1","char_4080_lin_2","char_4080_lin_littlePony-1","char_4080_lin_nian-10","char_4080_lin_summer-19","char_4081_warmy_1","char_4081_warmy_2","char_4081_warmy_winter-4","char_4082_qiubai_1","char_4082_qiubai_2","char_4082_qiubai_epoque-31","char_4082_qiubai_ncg-1","char_4083_chimes_1","char_4083_chimes_2","char_4083_chimes_yun-5","char_4087_ines_1","char_4087_ines_2","char_4087_ines_ambienceSynesthesia-5","char_4087_ines_boc-8","char_4088_hodrer_1","char_4088_hodrer_2","char_4088_hodrer_sightseer-1","char_4091_ulika_1","char_4091_ulika_sanrio-1","char_4093_frston_1","char_4098_vvana_1","char_4098_vvana_2","char_4098_vvana_epoque-40","char_4098_vvana_epoque-59","char_4100_caper_1","char_4100_caper_2","char_4100_caper_summer-18","char_4102_threye_1","char_4102_threye_2","char_4102_threye_epoque-42","char_4104_coldst_1","char_4104_coldst_2","char_4104_coldst_striker-3","char_4105_almond_1","char_4105_almond_2","char_4105_almond_epoque-38","char_4106_bryota_1","char_4106_bryota_2","char_4106_bryota_epoque-34","char_4107_vrdant_1","char_4107_vrdant_2","char_4107_vrdant_unveiling-3","char_4109_baslin_1","char_4109_baslin_2","char_4109_baslin_witch-5","char_4110_delphn_1","char_4110_delphn_2","char_4114_harold_1","char_4114_harold_2","char_4114_harold_snow-7","char_4116_blkkgt_1","char_4116_blkkgt_2","char_4116_blkkgt_witch-5","char_4117_ray_1","char_4117_ray_2","char_4117_ray_shining-2","char_4117_ray_summer-22","char_4119_wanqin_1","char_4119_wanqin_2","char_4119_wanqin_epoque-41","char_411_tomimi_1","char_411_tomimi_2","char_411_tomimi_summer-5","char_4121_zuole_1","char_4121_zuole_2","char_4121_zuole_nian-11","char_4121_zuole_sale-16","char_4122_grabds_1","char_4122_grabds_2","char_4122_grabds_yun-3","char_4123_ela_1","char_4123_ela_2","char_4123_ela_rainbow6-2","char_4124_iana_1","char_4124_iana_2","char_4124_iana_rainbow6-2","char_4125_rdoc_1","char_4125_rdoc_2","char_4125_rdoc_rainbow6-2","char_4126_fuze_1","char_4126_fuze_2","char_4130_luton_1","char_4130_luton_2","char_4130_luton_yun-6","char_4131_odda_1","char_4131_odda_2","char_4131_odda_whirlwind-8","char_4132_ascln_1","char_4132_ascln_2","char_4132_ascln_iteration-4","char_4132_ascln_sale-21","char_4133_logos_1","char_4133_logos_2","char_4133_logos_ambienceSynesthesia-6","char_4133_logos_sale-21","char_4134_cetsyr_1","char_4134_cetsyr_2","char_4134_cetsyr_epoque-50","char_4136_phonor_1","char_4136_phonor_boc-9","char_4137_udflow_1","char_4137_udflow_2","char_4137_udflow_epoque-46","char_4138_narant_1","char_4138_narant_2","char_4138_narant_breaker-1","char_4138_narant_littlePony-1","char_4139_papyrs_1","char_4139_papyrs_2","char_4139_papyrs_game-8","char_4140_lasher_1","char_4140_lasher_2","char_4140_lasher_sightseer-3","char_4141_marcil_1","char_4141_marcil_2","char_4141_marcil_dungeon-1","char_4142_laios_1","char_4142_laios_2","char_4143_sensi_1","char_4143_sensi_2","char_4144_chilc_1","char_4144_chilc_2","char_4145_ulpia_1","char_4145_ulpia_2","char_4145_ulpia_epoque-48","char_4146_nymph_1","char_4146_nymph_2","char_4146_nymph_ambienceSynesthesia-6","char_4146_nymph_epoque-42","char_4147_mitm_1","char_4147_mitm_2","char_4147_mitm_breaker-1","char_4148_philae_1","char_4148_philae_2","char_4148_philae_nian-12","char_4151_tinman_1","char_4151_tinman_2","char_4151_tinman_sale-11","char_4152_morphs_1","char_4152_morphs_2","char_4155_talr_1","char_4155_talr_2","char_4155_talr_yun-9","char_415_flint_1","char_415_flint_2","char_415_flint_boc-3","char_4162_cathy_1","char_4162_cathy_2","char_4162_cathy_kitchen-5","char_4163_rosesa_1","char_4163_rosesa_2","char_4163_rosesa_game-7","char_4164_tecno_1","char_4164_tecno_2","char_4165_ctrail_1","char_4165_ctrail_2","char_4165_ctrail_yun-11","char_4166_varkis_1","char_4166_varkis_2","char_4169_caledo_1","char_4169_caledo_2","char_416_zumama_1","char_416_zumama_2","char_416_zumama_boc-3","char_4170_hdbell_1","char_4170_hdbell_2","char_4171_wulfen_1","char_4171_wulfen_2","char_4171_wulfen_marthe-14","char_4172_xingzh_1","char_4172_xingzh_2","char_4172_xingzh_epoque-51","char_4173_nowell_1","char_4173_nowell_2","char_4173_nowell_iteration-6","char_4177_brigid_1","char_4177_brigid_2","char_4177_brigid_epoque-53","char_4178_alanna_1","char_4178_alanna_2","char_4178_alanna_race-3","char_4179_monstr_1","char_4179_monstr_2","char_4179_monstr_boc-11","char_4182_oblvns_1","char_4182_oblvns_2","char_4182_oblvns_avemujica-1","char_4183_mortis_1","char_4183_mortis_2","char_4183_mortis_avemujica-1","char_4184_dolris_1","char_4184_dolris_2","char_4184_dolris_avemujica-1","char_4185_amoris_1","char_4185_amoris_2","char_4185_amoris_avemujica-1","char_4186_tmoris_1","char_4186_tmoris_2","char_4186_tmoris_avemujica-1","char_4187_graceb_1","char_4187_graceb_2","char_4187_graceb_boc-11","char_4188_confes_1","char_4191_tippi_1","char_4191_tippi_2","char_4191_tippi_epoque-57","char_4193_lemuen_1","char_4193_lemuen_2","char_4193_lemuen_ambienceSynesthesia-7","char_4194_rmixer_1","char_4194_rmixer_2","char_4194_rmixer_boc-12","char_4195_radian_1","char_4195_radian_2","char_4195_radian_game-8","char_4196_reckpr_1","char_4196_reckpr_2","char_4196_reckpr_yun-12","char_4198_christ_1","char_4198_christ_2","char_4198_christ_epoque-56","char_4199_makiri_1","char_4199_makiri_2","char_4199_makiri_sale-19","char_4202_haruka_1","char_4202_haruka_2","char_4202_haruka_iteration-6","char_4203_kichi_1","char_4203_kichi_2","char_4203_kichi_epoque-61","char_4204_mantra_1","char_4204_mantra_2","char_4204_mantra_sightseer-4","char_4207_branch_1","char_4207_branch_2","char_4207_branch_yun-10","char_4208_wintim_1","char_4208_wintim_2","char_420_flamtl_1","char_420_flamtl_2","char_420_flamtl_game-2","char_4211_snhunt_1","char_4211_snhunt_2","char_4212_nasti_1","char_4212_nasti_2","char_4213_skybx_1","char_4213_skybx_2","char_4213_skybx_epoque-62","char_4214_cairn_1","char_4214_cairn_2","char_4215_buddy_1","char_4215_buddy_mh-2","char_4217_makoto_1","char_4217_makoto_2","char_4217_makoto_p3r-1","char_4218_aigis_1","char_4218_aigis_2","char_4218_aigis_p3r-1","char_4219_yukari_1","char_4219_yukari_2","char_4219_yukari_p3r-1","char_421_crow_1","char_421_crow_2","char_421_crow_summer-9","char_4220_kormr_1","char_4220_kormr_p3r-1","char_4221_ju_1","char_4221_ju_2","char_4222_taraxa_1","char_4222_taraxa_2","char_4223_botany_1","char_4223_botany_2","char_4224_turdus_1","char_4224_turdus_2","char_4225_tanya_1","char_4225_tanya_2","char_4226_veen_1","char_4226_veen_2","char_4227_gallus_1","char_4228_closur_1","char_4228_closur_2","char_4229_aphris_1","char_4229_aphris_2","char_422_aurora_1","char_422_aurora_2","char_422_aurora_boc-4","char_4230_mcnist_1","char_4230_mcnist_2","char_4231_clemnt_1","char_4231_clemnt_2","char_4232_hbound_1","char_4232_hbound_2","char_4234_pedro_1","char_4234_pedro_2","char_4235_thumpy_1","char_4235_thumpy_2","char_4236_tmslot_1","char_4236_tmslot_2","char_4237_jcinta_1","char_4237_jcinta_2","char_423_blemsh_1","char_423_blemsh_2","char_423_blemsh_littlePony-1","char_423_blemsh_witch-2","char_4240_roland_1","char_4240_roland_2","char_4241_renatu_1","char_4241_renatu_2","char_4244_tocka_1","char_4244_tocka_2","char_4245_alga_1","char_4245_alga_2","char_4246_dminon_1","char_4246_dminon_2","char_4247_oxi_1","char_4247_oxi_2","char_426_billro_1","char_426_billro_2","char_426_billro_snow-3","char_426_billro_summer-8","char_427_vigil_1","char_427_vigil_2","char_427_vigil_epoque-27","char_430_fartth_1","char_430_fartth_2","char_430_fartth_whirlwind-5","char_431_ashlok_1","char_431_ashlok_2","char_431_ashlok_epoque-28","char_433_windft_1","char_433_windft_2","char_436_whispr_1","char_436_whispr_2","char_436_whispr_nian-4","char_436_whispr_witch-4","char_437_mizuki_1","char_437_mizuki_2","char_437_mizuki_game-6","char_437_mizuki_sale-7","char_440_pinecn_1","char_440_pinecn_2","char_440_pinecn_epoque-31","char_440_pinecn_shining-1","char_445_wscoot_1","char_445_wscoot_2","char_445_wscoot_epoque-49","char_446_aroma_1","char_446_aroma_2","char_446_aroma_epoque-54","char_449_glider_1","char_449_glider_2","char_449_glider_epoque-17","char_449_glider_nian-10","char_450_necras_1","char_450_necras_2","char_450_necras_ambienceSynesthesia-7","char_450_necras_summer-20","char_451_robin_1","char_451_robin_2","char_451_robin_epoque-13","char_452_bstalk_1","char_452_bstalk_2","char_452_bstalk_snow-4","char_452_bstalk_unveiling-4","char_455_nothin_1","char_455_nothin_2","char_455_nothin_nian-7","char_456_ash_1","char_456_ash_2","char_456_ash_rainbow6-1","char_457_blitz_1","char_457_blitz_2","char_458_rfrost_1","char_458_rfrost_2","char_459_tachak_1","char_459_tachak_2","char_459_tachak_rainbow6-1","char_464_cement_1","char_464_cement_2","char_464_cement_epoque-31","char_466_qanik_1","char_466_qanik_2","char_466_qanik_snow-6","char_469_indigo_1","char_469_indigo_2","char_469_indigo_nian-7","char_472_pasngr_1","char_472_pasngr_2","char_472_pasngr_epoque-17","char_473_mberry_1","char_473_mberry_2","char_473_mberry_epoque-14","char_473_mberry_nian-9","char_474_glady_1","char_474_glady_2","char_474_glady_boc-5","char_474_glady_epoque-33","char_475_akafyu_1","char_475_akafyu_2","char_475_akafyu_epoque-15","char_476_blkngt_1","char_476_blkngt_2","char_476_blkngt_nian-8","char_476_blkngt_summer-8","char_478_kirara_1","char_478_kirara_2","char_478_kirara_epoque-57","char_478_kirara_game-2","char_479_sleach_1","char_479_sleach_2","char_479_sleach_epoque-14","char_479_sleach_summer-11","char_484_robrta_1","char_484_robrta_2","char_484_robrta_ambienceSynesthesia-3","char_484_robrta_summer-10","char_485_pallas_1","char_485_pallas_2","char_485_pallas_epoque-12","char_485_pallas_epoque-19","char_486_takila_1","char_486_takila_2","char_486_takila_ambienceSynesthesia-2","char_486_takila_shining-2","char_487_bobb_1","char_487_bobb_2","char_487_bobb_kitchen-4","char_488_buildr_1","char_488_buildr_2","char_488_buildr_epoque-34","char_489_serum_1","char_489_serum_2","char_489_serum_epoque-31","char_491_humus_1","char_491_humus_2","char_491_humus_marthe-10","char_492_quercu_1","char_492_quercu_2","char_492_quercu_epoque-17","char_492_quercu_witch-4","char_493_firwhl_1","char_493_firwhl_2","char_494_vendla_1","char_494_vendla_2","char_494_vendla_game-10","char_496_wildmn_1","char_496_wildmn_2","char_496_wildmn_epoque-16","char_497_ctable_1","char_497_ctable_2","char_497_ctable_epoque-44","char_497_ctable_nian-9","char_498_inside_1","char_498_inside_2","char_498_inside_kitchen-2","char_498_inside_summer-22","char_499_kaitou_1","char_499_kaitou_2","char_499_kaitou_epoque-37","char_500_noirc_1","char_501_durin_1","char_502_nblade_1","char_503_rang_1"])
const hdRevision = 'c4da6dc25f41158f05d0163a23526b82de092c50'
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
const worker = {
 async fetch(req,env,ctx){
   const url=new URL(req.url)
   if(!url.pathname.startsWith('/tp/'))return env.ASSETS.fetch(req)
   if(!HOSTS.has(url.origin))return fail(403)
   if(url.pathname.startsWith('/tp/art/'))return illustration(req,url,ctx)
   if(url.pathname==='/tp/ready'&&req.method==='GET'&&!url.search)
     return new Response('19G.1',{headers:{'Content-Type':'text/plain','Cache-Control':'no-store',
       'Access-Control-Allow-Origin':'https://terra-palette.github.io','X-Robots-Tag':'noindex'}})
   if(url.pathname.startsWith('/tp/v2/'))return access(req,url,url.origin,env)
   return fail(404)
 }
}

export async function onRequest(context){
  return worker.fetch(context.request, context.env||{}, context)
}
export default onRequest
