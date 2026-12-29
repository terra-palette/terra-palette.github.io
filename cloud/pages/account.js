'use strict'
// Static hosts never collect passwords. The same-origin service injects data-accounts.
const Profile=(()=>{
  const mode=document.documentElement?.dataset.accounts,cloud=mode==='cloud'
  const enabled=cloud||mode==='on'
  const inspect=cloud&&new URLSearchParams(location.search).get('check')==='19G1'
  const library=LOCAL_MODE?'local':'demo',panel=$('profilePanel'),view=$('profileView')
  const store=(()=>{try{return window.localStorage}catch{return null}})()
  let lastRead=0,account=null,phase='home',note='',lastSync='',syncing=false,waiting=false
  let draft=null,version=0,syncTimer,hintTimer,passiveTimer
  let retry=0,retryTimer,email='',cooldown=0,restoring=false,checking=false
  const PASSIVE=5*60*1000
  const local=Progress.open(library,store,renderStatus)
  const btn=(id,text,primary=false)=>'<button type="button" class="btn '+(primary?'primary':'light')+'" id="'+id+'">'+text+'</button>'
  const dangerBtn=(id,text,disabled=false)=>'<button type="button" class="btn danger" id="'+id+'"'+(disabled?' disabled':'')+'>'+text+'</button>'
  const choice=(id,text)=>'<label><input type="checkbox" id="'+id+'">'+text+'</label>'
  const stamp=t=>new Date(t).toLocaleDateString('zh-CN')
  const find=r=>{const v=byKey.get(r[1]);return v?.owner.id===r[0]?v:null}
  const alive=()=>!!account&&account.uid===local.uid
  function tell(text){
    $('profileMessage').textContent=text
    $('profileMessage').hidden=!text
    if(text&&panel.open)panel.scrollTop=0
  }
  function pins(){
    const on=local.book.settings.pins
    $('pins').hidden=!on
    $('hide').setAttribute('aria-label',on?'隐藏取色点':'显示取色点')
    $('hide').style.opacity=on?1:.68
  }
  function explicitRetryText(){return checking?'正在读取…':'重新检查登录状态'}
  function renderStatus(){
    updateArchive(local.book.records,local.uid,local.book.multi||[])
    pins()
    const warning=local.error||(checking?'':note)
    $('syncDot').hidden=!warning&&!local.pending
    $('settings').title=warning||'设置与账号'
    if(!panel.open)return
    const current=local.book.records.filter(find),s=Progress.stats(current)
    $('libraryLabel').textContent=edition+({cloud:' · 云端账号',unconfigured:' · 云端未配置',on:' · 本机账号'}[mode]||'')
    $('profileName').textContent=alive()?account.name:(restoring?'等待恢复账号':'本机访客')
    $('stats').innerHTML=[['相遇干员',s.people,data.length],['相遇时装',s.versions,variants.length],['五色共鸣',s.walk,variants.length]]
      .map(([title,n,total])=>'<span><strong>'+n+'<small> / '+total+'</small></strong>'+title+'</span>').join('')
    $('progressTrack').innerHTML='<span style="width:'+(100*s.versions/variants.length)+'%"></span>'
    const guest=inspect?'请用原账号登录，登录后自动检查云端存档。':enabled?'本机保存 · 登录后可同步到其他设备':'保存在此浏览器 · 当前站点未接入账号服务'
    const user=syncing?'正在同步…':local.pending?'本机已保存 · 等待同步':(inspect?'云端已确认 · 存档读取正常 ':cloud?'云端已确认 ':'上次同步 ')+lastSync
    $('accountStatus').textContent=warning||(alive()?user:checking?'正在恢复账号，仍可使用本机功能…':guest)
    if(phase==='home'){
      if($('retrySession'))$('retrySession').textContent=explicitRetryText()
      if($('retrySession')){$('retrySession').hidden=!restoring;$('retrySession').disabled=checking}
      for(const k of ['effects','pins'])$('pref-'+k)?.setAttribute('aria-checked',String(local.book.settings[k]))
      const node=$('recentEncounters')
      if(node)node.innerHTML=current.sort((a,b)=>b[3]-a[3]).slice(0,3).map(r=>{
        const v=find(r),labels=[r[4]&2?'高度契合':'',r[4]&4?'五色共鸣':'',r[4]&8?'多重相遇':''].filter(Boolean)
        return '<div class="recentRow"><span>'+esc(v.n)+' · '+esc(v.title)+'<small>首次 '+stamp(r[2])+' · 最近 '+stamp(r[3])+'</small></span><b>'+ (labels.join('<br>')||'已相遇')+'</b></div>'
      }).join('')||'<p>用自己的照片完成一次相遇，这里就会留下记录。</p>'
    }
  }
  function preference(key,label,help){
    return '<div class="prefRow"><span>'+label+'<small>'+help+'</small></span><button type="button" id="pref-'+key+'" role="switch" aria-label="'+label+'" aria-checked="'+local.book.settings[key]+'"></button></div>'
  }
  function page(next='home',text=''){
    phase=next;tell(text)
    if(next!=='import')draft=null
    $('profileTitle').textContent=({home:inspect?'云端检查 · 19G.1':'设置与账号',login:'登录',register:'注册',import:'确认合并',logout:'退出登录',
      erase:'注销账号（1 / 2）',eraseConfirm:'确认注销（2 / 2）',
      forgot:'忘记密码',reset:'重置密码',verify:'验证邮箱'})[next]
    const actions=$('identityActions')
    actions.innerHTML=next!=='home'||!enabled?'':alive()?
      btn('syncNow','立即同步',true)+btn('signOut','退出登录'):btn('login','登录',true)+btn('register','注册')
    if(next==='home'){
      const canMerge=alive()&&guestAvailable()
      view.innerHTML=(enabled&&!alive()?'<button class="textLink" id="retrySession" hidden>重新检查登录状态</button>':'')+
        (canMerge?'<button class="textLink" id="mergeGuest">合并本机游客进度</button>':'')+
        '<h3>相遇偏好</h3>'+preference('pins','显示照片取色点','控制拾色相遇照片上的取色标记。')+
        preference('effects','相遇演出','每套立绘首次相遇时展示。关闭后只显示轻提示，照常记录进度。')+
        '<h3>进度备份</h3><p>保存当前色库的相遇记录和设置。备份不含照片、标题或登录信息，请妥善保管。</p>'+
        '<div class="profileButtons">'+btn('exportProgress','导出备份')+btn('importProgress','导入备份')+'</div>'+
        '<input id="jsonFile" type="file" accept=".json,application/json" aria-label="选择进度备份" hidden>'+
        '<h3>最近相遇</h3><div id="recentEncounters"></div>'+
        (alive()?'<h3>账号管理</h3><p>如需停用此账号，可永久删除云端进度与登录账号。本机游客存档不受影响。</p>'+
          '<button type="button" class="textLink dangerLink" id="startErase">注销账号</button>':'')
    }else if(cloud&&['login','register','verify','forgot','reset'].includes(next)){
      cloudForm(next)

    }else if(next==='logout'){
      view.innerHTML='<h3>退出当前账号？</h3><p>退出会清空当前页面的照片并返回独立的游客档案。请先保存明信片。</p>'+
        (local.pending?'<p>还有进度未同步。建议返回同步或导出备份后再退出。</p>':'')+
        '<div class="profileButtons">'+btn('cancel','取消')+btn('confirmExit','确认退出',true)+'</div>'
    }else if(next==='erase'){
      view.innerHTML='<div class="eraseWarn"><b>此操作立即生效且无法恢复</b>'+
        '<p>将永久删除：云端相遇进度、多重相遇记录、偏好设置以及账号 '+esc(account.name)+'。</p>'+
        '<p>不受影响：本机游客存档，以及已下载保存的明信片 PNG。</p></div>'+
        (local.pending?'<p class="eraseNote">检测到还有未同步的改动，注销后这些记录将一并清除。建议先导出备份。</p>':'')+
        '<p>如需保留记录，请先导出 JSON 备份。此步骤仅作确认，尚未删除任何内容。</p>'+
        '<div class="profileButtons">'+btn('exportProgress','导出备份')+'</div>'+
        '<div class="profileButtons">'+btn('cancel','取消')+dangerBtn('continueErase','继续注销')+'</div>'
    }else if(next==='eraseConfirm'){
      view.innerHTML='<form id="eraseForm" method="post">'+
        '<div class="eraseWarn"><b>最后一步确认</b><p>请输入当前账号密码以永久注销账号 '+esc(account.name)+'。忘记密码时，请先退出并重置密码后再注销。</p></div>'+
        '<label>当前密码<input id="erasePass" type="password" required maxlength="256" autocomplete="current-password" placeholder="输入账号密码以确认"></label>'+
        '<div class="profileButtons">'+btn('backErase','返回上一步')+'<button class="btn danger" id="confirmErase" disabled>永久注销</button></div></form>'
      const input=$('erasePass'),submit=$('confirmErase')
      input.oninput=()=>{submit.disabled=!input.value}
      $('eraseForm').onsubmit=e=>{e.preventDefault();return eraseAccount()}
      input.focus()
    }else if(next==='import'){
      const count=Progress.stats(draft.records),n=Progress.union(local.book.records,draft.records).length-local.book.records.length
      const unavailable=draft.records.filter(r=>!find(r)).length
      view.innerHTML='<h3>合并到'+(alive()?'账号 '+esc(account.name):'本机游客')+'</h3><p>共 '+count.people+' 位干员、'+count.versions+' 套时装。新增 '+n+' 套时装，重复记录自动合并。现有进度会保留。</p>'+
        (unavailable?'<p>有 '+unavailable+' 套时装暂不在当前色库内，将保留记录。</p>':'')+
        (alive()?'<p>确认后，这些记录将同步到当前账号。</p>':'')+
        choice('restorePrefs','同时采用这份存档的偏好设置')+
        '<div class="profileButtons">'+btn('cancel','取消')+btn('confirmImport','确认合并',true)+'</div>'
    }
    renderStatus();panel.scrollTop=0
  }
  function cloudForm(action){
    const code=action==='verify'||action==='reset',newPass=action==='register'||action==='reset'
    const submit={login:'登录',register:'注册',verify:'验证邮箱',forgot:'发送重置码',reset:'重置密码'}[action]
    view.innerHTML='<form id="identity" method="post">'+
      '<label>邮箱<input id="email" type="email" required maxlength="254" autocomplete="email" '+(code?'readonly':'')+'></label>'+
      (code?'<label>邮箱验证码<input id="otp" inputmode="numeric" autocomplete="one-time-code" required maxlength="12"></label>'+
        '<button id="resend" type="button" class="textLink">重新发送验证码</button>':'')+
      (newPass||action==='login'?'<label>'+(newPass?'新密码（至少 15 个字符）':'密码')+
        '<input id="pass" type="password" required maxlength="128" autocomplete="'+(newPass?'new-password':'current-password')+'"></label>':'')+
      (newPass?'<label>确认密码<input id="confirmPass" type="password" autocomplete="new-password" required></label>':'')+
      (action==='login'?'<button id="forgot" type="button" class="textLink">忘记密码</button>':'')+
      '<p>账号由本站转交 Neon Auth 验证，进度保存在新加坡测试库。照片留在本机，切换账号前请先保存明信片。</p>'+
      '<div class="profileButtons">'+btn('cancel','返回')+'<button class="btn primary" id="authSubmit">'+submit+'</button></div></form>'
    $('email').value=email
    $('identity').onsubmit=e=>{e.preventDefault();cloudAuth(action)}
  }
  async function cloudAuth(action){
    if(waiting||account||!$('identity'))return
    const ticket=version+1,form=$('identity'),resend=action==='resend'
    email=$('email').value.trim()
    const password=$('pass')?.value,otp=$('otp')?.value.trim()
    if(action==='register'||action==='reset'){
      if([...password].length<15){tell('请使用至少 15 个字符的密码。');return}
      if(password!==$('confirmPass').value){tell('两次输入的密码不一致。');return}
    }
    if(resend&&Date.now()<cooldown){tell('请等待 '+Math.ceil((cooldown-Date.now())/1000)+' 秒后重发，或检查垃圾邮件。');return}
    version++;waiting=true
    for(const b of form.querySelectorAll('button'))b.disabled=true
    tell('正在连接，最多等待 12 秒…')
    try{
      const op=resend&&phase==='reset'?'forgot':action
      const res=await api(op,{email,password,otp})
      if(ticket!==version)return
      if(resend||action==='register'||action==='forgot'){
        cooldown=Date.now()+60000
        if(panel.open)page(op==='forgot'?'reset':'verify','请查看邮箱，邮件可能延迟。请使用最新验证码。')
        return
      }
      if(action==='reset'){page('login','密码已重置，请重新登录。');return}

      if(!res.uid){
        page('login',action==='verify'?'验证完成，请登录。':'会话未建立，请检查浏览器的站点 Cookie 限制。')
        return
      }
      connect(res);signal()
      if(panel.open)page('home',guestAvailable()?'已登录。可以选择合并游客进度。':'')
    }catch(e){
      if(ticket!==version)return
      if(e.pending){restoring=true;note='身份已验证。'+e.message;if(panel.open)page('home');later();return}
      if(e.status===403&&action==='login')page('verify',e.message)
      else tell(e.message)
    }finally{
      waiting=false
      for(const b of form.querySelectorAll('button'))b.disabled=false
    }
  }
  function guestAvailable(){
    try{const g=local.guest();return !!g.records.length||!g.settings.effects||!g.settings.pins}catch{return false}
  }
  function hideHint(){clearTimeout(hintTimer);$('guestHint').hidden=true}
  // Collapsing the mobile hint on pointerdown could move the tapped button before click.
  document.addEventListener('click',e=>{if(!$('guestHint').contains(e.target))hideHint()})
  function hint(){
    if(panel.open||!enabled||account)return
    $('guestHint').hidden=false;hintTimer=setTimeout(hideHint,5400)
  }
  function open(next='home'){
    hideHint()
    if(!panel.open)panel.showModal()
    page(next)
  }
  const hintKey='terra.cloud.v2'
  function markActive(on){try{if(on)store?.setItem(hintKey,'1');else store?.removeItem(hintKey)}catch{}}
  function needsCheck(){try{return !store||store.getItem(hintKey)==='1'}catch{return true}}
  async function api(path,body={}){
    const ctr=new AbortController()
    const timed=setTimeout(()=>ctr.abort(),path==='erase'?20000:path==='session'||path==='sync'?10000:12000)
    const events={input:'请检查输入内容，稍后重试。',otp:'验证码错误或已失效，请使用最新验证码。',verify:'邮箱还未验证，请使用验证码。',
      login:'邮箱或密码错误。',expired:'会话已失效，请重新登录。',busy:'操作过于频繁，请稍后再试。',cookie:'未能建立会话，请稍后再试。',
      auth:'暂时无法连接账号服务，请稍后重试。',progress:'暂时无法读取云端存档，请稍后重试。',large:'存档过大，请先导出备份。',
      conflict:'存档信息发生变化，请刷新后重新登录。',
      'erase-partial':'云端进度已删除，但账号注销未完成，请直接点击「永久注销」重试。'}
    try{
      const r=await fetch('/tp/v2/'+path,{method:'POST',credentials:'same-origin',signal:ctr.signal,cache:'no-store',
        headers:{'Content-Type':'application/json'},redirect:'error',body:JSON.stringify(body)})
      if(!r.headers.get('content-type')?.includes('application/json'))throw Error()
      const data=await r.json()
      if(!r.ok){
        if(data.pending)markActive(true)
        const label=/^(?:DB|AUTH|MGMT)-[A-Z0-9]{1,10}$/.test(data.code||'')?'（'+data.code+'）':''
        throw Object.assign(Error((events[data.error]||'连接未完成，请稍后再试。')+label),{status:r.status,pending:!!data.pending,reason:data.error})
      }
      if(path==='logout'||path==='erase'||path==='session'&&!data.uid)markActive(false)
      if(data.uid)markActive(true)
      return data
    }catch(e){
      if(e.status)throw e
      throw Object.assign(Error(ctr.signal.aborted?'连接超时，可稍后重试。':'当前网络无法连接账号服务，可继续本机使用。'),{status:503})
    }finally{clearTimeout(timed)}
  }

  function schedule(){
    if(!alive())return
    clearTimeout(syncTimer);syncTimer=setTimeout(sync,800)
  }
  function change(work){
    try{work();schedule();if(local.error&&!panel.open)say('未能保存，请在设置中导出备份')}
    catch(e){note=e.message;renderStatus();if(panel.open)tell(note);else say('未能写入进度，请查看设置');return false}
    return true
  }
  function toggle(k){change(()=>local.apply([],{[k]:!local.book.settings[k]}))}
  function record(v,method,startedAs=local.uid){
    if(startedAs!==local.uid){say('账号已更换，请重新选图');return null}
    let fresh=false
    if(!change(()=>{fresh=local.record(v,method)})||local.error)return null
    return fresh
  }
  function recordBatch(items,multiEvent=null,startedAs=local.uid){
    if(startedAs!==local.uid){say('账号已更换，请重新选图');return null}
    let fresh=null
    if(!change(()=>{fresh=local.recordBatch(items,multiEvent)})||local.error)return null
    return fresh
  }
  function resetIdentity(info){
    version++;clearTimeout(syncTimer);account=null;syncing=false
    clearTimeout(retryTimer);retry=0;email='';restoring=false
    resetProfileMedia()
    local.switchTo('guest');note=info;lastSync=''
    if(panel.open)page()
    renderStatus()
  }
  function later(){
    clearTimeout(retryTimer)
    if(retry<6)retryTimer=setTimeout(resume,Math.min(60000,2000*2**retry++))
  }
  function resume(passive=false){
    if(restoring)return restoreSession()
    if(passive){
      if(document.hidden)return
      if(!local.pending&&Date.now()-lastRead<PASSIVE)return
    }
    return sync()
  }
  function passiveResume(){
    if(document.hidden)return
    clearTimeout(passiveTimer)
    passiveTimer=setTimeout(()=>resume(true),300)
  }
  async function sync(){
    if(!alive()||syncing||waiting)return
    const ticket=version
    clearTimeout(retryTimer);syncing=true;note='';renderStatus()
    try{
      local.absorb()
      const sent=local.pack()
      const res=await api(local.pending?'sync':'session',local.pending?sent:{})
      if(ticket!==version)return
      if(res.uid!==sent.uid){resetIdentity('登录状态已改变，请刷新。');return}
      if(!local.accept(sent,res))throw Error('响应版本已过期，请重试。')
      retry=0
      if(res.conflicts?.length){
        const message='同一偏好已在另一端修改，已保留云端值'
        if(panel.open)tell(message)
        else say(message)
      }
      lastRead=Date.now();lastSync=new Date().toLocaleTimeString('zh-CN')
      if(local.pending)schedule()
    }catch(e){
      if(ticket!==version)return
      if(e.status===401||e.status===409){markActive(false);resetIdentity('登录状态已改变，请重新登录。');return}
      note=(local.pending?'有改动待同步。':'同步暂缓。')+e.message
      if(!e.status||e.status>=500||e.status===429)later()
    }finally{if(ticket===version){syncing=false;renderStatus()}}
  }
  function connect(res){
    if(!res.uid)return
    Progress.validate(res.book,library)
    version++;retry=0;clearTimeout(retryTimer);restoring=false;email=''
    resetProfileMedia()
    account={uid:res.uid,name:res.name}
    local.switchTo(res.uid)
    // A pending edit must retain its original revision until the server resolves it.
    const accepted=cloud&&local.pending?false:local.accept({uid:res.uid,settings:{}},res)
    lastRead=Date.now();lastSync=accepted?new Date().toLocaleTimeString('zh-CN'):''
    note=accepted||local.pending?'':'服务器版本较旧，已保留本机进度，请先导出备份。'
    hideHint();renderStatus()
    if(local.pending)schedule()
  }

  function signal(){try{store?.setItem('terra.identity.change',String(Date.now()))}catch{}}
  async function logout(){
    if(!alive()||waiting)return
    waiting=true
    try{
      await api('logout',{uid:account.uid})
      if(!local.pending&&!local.error)try{store.removeItem(local.storageKey)}catch{}
      resetIdentity('');signal();location.reload()
    }catch(e){tell('尚未退出。'+e.message)}
    finally{waiting=false}
  }
  async function eraseAccount(){
    if(!alive()||waiting||phase!=='eraseConfirm')return
    const input=$('erasePass'),form=$('eraseForm'),password=input?.value
    if(!password){tell('请输入当前账号密码。');return}
    waiting=true
    for(const b of form.querySelectorAll('button'))b.disabled=true
    tell('正在核验密码并注销账号，最多等待 20 秒…')
    try{
      await api('erase',{password})
      try{store?.removeItem(local.storageKey)}catch{}
      markActive(false)
      try{window.sessionStorage?.setItem('terra.erased','1')}catch{}
      resetIdentity('');signal();location.reload()
    }catch(e){
      if(e.status===401&&e.reason==='expired'){
        markActive(false);resetIdentity('会话已失效，请重新登录。');return
      }
      tell(e.status===401&&e.reason==='login'?'密码错误，账号与进度均未变动，请重新输入。':e.message)
    }finally{
      waiting=false
      if($('eraseForm')){
        for(const b of $('eraseForm').querySelectorAll('button'))b.disabled=b.id==='confirmErase'&&!$('erasePass')?.value
      }
    }
  }
  function exportBook(){
    local.absorb()
    const data=JSON.stringify(local.book)
    const url=URL.createObjectURL(new Blob([data],{type:'application/json'}))
    const link=document.createElement('a')
    link.href=url;link.download='Terra-Progress-'+library+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json'
    panel.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)
  }
  function preview(book){draft=Progress.validate(book,library);page('import')}
  panel.addEventListener('change',async e=>{
    if(e.target.id!=='jsonFile'||!e.target.files.length)return
    const ticket=version,file=e.target.files[0];e.target.value=''
    if(file.size>2*1024*1024){tell('备份不能超过 2 MB。');return}
    try{
      const raw=await file.text()
      if(ticket===version&&panel.open&&phase==='home')preview(JSON.parse(raw))
    }catch(e){tell(e instanceof SyntaxError?'无法解析 JSON，原进度未变。':e.message)}
  })
  panel.addEventListener('click',e=>{
    const target=e.target.closest('button')
    if(!target||waiting&&target.id!=='exportProgress')return
    try{switch(target.id){
      case 'retrySession':restoreSession(true);break
      case 'login':case 'register':page(target.id);break
      case 'forgot':email=$('email').value.trim();page('forgot');break
      case 'resend':cloudAuth('resend');break
      case 'syncNow':sync();break
      case 'signOut':page('logout');break
      case 'confirmExit':logout();break
      case 'startErase':if(alive())page('erase');break
      case 'continueErase':if(alive())page('eraseConfirm');break
      case 'backErase':if(alive())page('erase');break
      case 'cancel':email='';page();break
      case 'mergeGuest':preview(local.guest());break
      case 'confirmImport':
        if(change(()=>local.restore(draft,$('restorePrefs').checked)))page('home','合并完成。')
        break
      case 'importProgress':$('jsonFile').click();break
      case 'exportProgress':exportBook();break
      case 'pref-effects':toggle('effects');break
      case 'pref-pins':toggle('pins');break
    }}catch(error){tell(error.message)}
  })
  $('settings').onclick=()=>open()
  $('profileClose').onclick=()=>panel.close()
  panel.onclose=()=>{view.textContent='';draft=null;phase='home';email=''}
  $('closeTip').onclick=hideHint
  $('joinTip').onclick=()=>open('login')
  window.addEventListener('storage',e=>{
    if(e.key==='terra.identity.change'&&enabled){resetIdentity('其他标签页已切换账号，请刷新。');location.reload();return}
    if(e.key===local.storageKey){local.absorb();renderStatus();if(local.pending)schedule()}
  })
  renderStatus()
  async function restoreSession(explicit=false){
    if(waiting||checking||account||phase!=='home')return
    const ticket=version
    checking=true;if(panel.open)tell('');renderStatus()
    try{
      const res=await api('session')
      if(ticket!==version||waiting||phase!=='home')return
      if(!explicit&&res.uid&&(current?.userPhoto||collection.some(im=>im.userPhoto)||busy)){restoring=true;note='你正在处理照片。保存明信片后，点重新检查登录状态。';renderStatus();return}
      retry=0;restoring=false;note=''
      if(res.uid){connect(res);if(panel.open)page()}
      else {if(panel.open)tell('');renderStatus();hint()}
    }catch(e){
      if(ticket!==version||waiting||phase!=='home')return
      if(e.status===401||e.status===409){markActive(false);restoring=false;note=e.message;renderStatus();return}
      note=e.message;restoring=true;renderStatus()
      if(!e.status||e.status>=500||e.status===429)later()
    }finally{checking=false;renderStatus()}
  }
  if(enabled){
    try{
      if(window.sessionStorage?.getItem('terra.erased')==='1'){
        window.sessionStorage.removeItem('terra.erased')
        say('账号已注销，当前为本机游客模式')
      }
    }catch{}
    if(inspect)open()
    if(inspect||needsCheck())restoreSession();else hint()
    window.addEventListener('online',()=>resume(false))
    window.addEventListener('focus',passiveResume)
    document.addEventListener('visibilitychange',passiveResume)
  }
  return {toggle,record,recordBatch,get effects(){return local.book.settings.effects},get owner(){return local.uid}}
})()
