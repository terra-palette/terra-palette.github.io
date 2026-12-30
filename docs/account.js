'use strict'
// Static hosts never collect passwords. The same-origin service injects data-accounts.
const Profile=(()=>{
  const mode=document.documentElement?.dataset.accounts,cloud=mode==='cloud'
  const enabled=cloud||mode==='on'
  const library=LOCAL_MODE?'local':'demo',panel=$('profilePanel'),view=$('profileView')
  const store=(()=>{try{return window.localStorage}catch{return null}})()
  let account=null,phase='home',note='',lastSync='',syncing=false,waiting=false
  let draft=null,version=0,syncTimer,hintTimer
  let retry=0,retryTimer,email='',cooldown=0,restoring=false,checking=false
  const local=Progress.open(library,store,renderStatus)
  const tr=(k,v)=>I18n.t(k,v)
  const REVEAL_MODE_KEY='terra.reveal.mode.v1'
  const POSTER_THEME_KEY='terra.poster.theme.v1'
  const edName=()=>typeof editionLabel==='function'?editionLabel():edition
  const opOf=v=>typeof opLabel==='function'?opLabel(v):v.n
  const skOf=v=>typeof skinLabel==='function'?skinLabel(v):v.title
  const visOps=()=>typeof activeOps==='function'?activeOps():data
  const visVars=()=>typeof activeVariants==='function'?activeVariants():variants
  const isHidden=v=>typeof I18n.isSkinHidden==='function'&&I18n.isSkinHidden(v)
  const getRevealMode=()=>{
    if(!local.book.settings.effects)return 'off'
    try{return store?.getItem(REVEAL_MODE_KEY)==='always'?'always':'first'}catch{return 'first'}
  }
  function setRevealMode(next){
    if(!['off','first','always'].includes(next))return
    if(next==='off'){
      if(local.book.settings.effects)change(()=>local.apply([],{effects:false}))
      else renderStatus()
      return
    }
    try{store?.setItem(REVEAL_MODE_KEY,next)}catch{}
    if(!local.book.settings.effects)change(()=>local.apply([],{effects:true}))
    else renderStatus()
  }
  const btn=(id,text,primary=false)=>'<button type="button" class="btn '+(primary?'primary':'light')+'" id="'+id+'">'+text+'</button>'
  const dangerBtn=(id,text,disabled=false)=>'<button type="button" class="btn danger" id="'+id+'"'+(disabled?' disabled':'')+'>'+text+'</button>'
  const choice=(id,text)=>'<label><input type="checkbox" id="'+id+'">'+text+'</label>'
  const stamp=t=>I18n.date(t)
  const find=r=>{const v=byKey.get(r[1]);return v?.owner.id===r[0]&&!isHidden(v)?v:null}
  const findAny=r=>{const v=byKey.get(r[1]);return v?.owner.id===r[0]?v:null}
  const alive=()=>!!account&&account.uid===local.uid
  function tell(text){
    $('profileMessage').textContent=text
    $('profileMessage').hidden=!text
    if(text&&panel.open)panel.scrollTop=0
  }
  function pins(){
    const on=local.book.settings.pins
    $('pins').hidden=!on
    $('hide').setAttribute('aria-label',on?tr('photo.hidePins'):tr('photo.showPins'))
    $('hide').style.opacity=on?1:.68
  }
  function renderStatus(){
    updateArchive(local.book.records,local.uid,local.book.multi||[])
    pins()
    const warning=local.error||note
    $('syncDot').hidden=!warning&&!local.pending
    $('settings').title=warning||tr('acct.title')
    if(!panel.open)return
    const current=local.book.records.filter(find),s=Progress.stats(current)
    const totalOps=visOps().length,totalVars=visVars().length
    $('libraryLabel').textContent=edName()+({cloud:tr('acct.modeCloud'),unconfigured:tr('acct.modeUnconf'),on:tr('acct.modeLocal')}[mode]||'')
    $('profileName').textContent=alive()?account.name:tr('acct.guestName')
    $('stats').innerHTML=[[tr('archive.statOps'),s.people,totalOps],[tr('archive.statSkins'),s.versions,totalVars],[tr('archive.statWalk'),s.walk,totalVars]]
      .map(([title,n,total])=>'<span><strong>'+n+'<small> / '+total+'</small></strong>'+esc(title)+'</span>').join('')
    $('progressTrack').innerHTML='<span style="width:'+(100*s.versions/Math.max(totalVars,1))+'%"></span>'
    const guest=enabled?tr('acct.statusGuest'):tr('acct.statusNoService')
    const user=syncing?tr('acct.statusSyncing'):local.pending?tr('acct.statusPending'):(cloud?tr('acct.statusCloudOk'):tr('acct.statusLocalOk'))+lastSync
    $('accountStatus').textContent=warning||(alive()?user:checking?tr('acct.statusChecking'):guest)
    if(phase==='home'){
      if($('retrySession'))$('retrySession').hidden=!restoring||checking
      $('pref-pins')?.setAttribute('aria-checked',String(local.book.settings.pins))
      $('pref-show-all')?.setAttribute('aria-checked',String(I18n.showAllContent))
      const rMode=getRevealMode()
      for(const b of view.querySelectorAll?.('[data-reveal-mode]')||[])b.setAttribute('aria-pressed',String(b.dataset.revealMode===rMode))
      const pTheme=getPosterTheme()
      for(const b of view.querySelectorAll?.('[data-poster-theme]')||[])b.setAttribute('aria-pressed',String(b.dataset.posterTheme===pTheme))
      const node=$('recentEncounters')
      if(node)node.innerHTML=current.sort((a,b)=>b[3]-a[3]).slice(0,3).map(r=>{
        const v=find(r),labels=[r[4]&2?tr('single.labelHigh'):'',r[4]&4?tr('archive.filterWalk'):'',r[4]&8?tr('archive.filterMulti'):''].filter(Boolean)
        return '<div class="recentRow"><span>'+esc(opOf(v))+' · '+esc(skOf(v))+'<small>'+esc(tr('detail.first'))+' '+stamp(r[2])+' · '+esc(tr('detail.recent'))+' '+stamp(r[3])+'</small></span><b>'+ (labels.map(esc).join('<br>')||esc(tr('archive.filterMet')))+'</b></div>'
      }).join('')||'<p>'+esc(tr('acct.recentEmpty'))+'</p>'
    }
  }
  function preference(key,label,help,checked=local.book.settings[key]){
    return '<div class="prefRow"><span>'+esc(label)+'<small>'+esc(help)+'</small></span><button type="button" id="pref-'+key+'" role="switch" aria-label="'+esc(label)+'" aria-checked="'+checked+'"></button></div>'
  }
  function getPosterTheme(){
    try{
      const saved=localStorage.getItem(POSTER_THEME_KEY)
      return saved==='gallery'||saved==='film'?saved:'dark'
    }catch{return 'dark'}
  }
  function setPosterTheme(val){
    const next=val==='gallery'||val==='film'?val:'dark'
    try{localStorage.setItem(POSTER_THEME_KEY,next)}catch{}
    renderStatus()
  }
  function posterThemeSelector(){
    const cur=getPosterTheme()
    const opts=[['dark',tr('poster.themeDark')],['gallery',tr('poster.themeGallery')],['film',tr('poster.themeFilm')]]
    return '<div class="prefRow prefStack"><span>'+esc(tr('acct.prefPosterTheme'))+'<small>'+esc(tr('acct.prefPosterThemeHelp'))+'</small></span>'+
      '<div class="seg3 wide" id="posterThemeMode" role="group" aria-label="'+esc(tr('acct.prefPosterTheme'))+'">'+
      opts.map(([val,label])=>'<button type="button" data-poster-theme="'+val+'" aria-pressed="'+(cur===val)+'">'+esc(label)+'</button>').join('')+
      '</div></div>'
  }
  function revealSelector(){
    const cur=getRevealMode()
    const opts=[['off',tr('acct.revealOff')],['first',tr('acct.revealFirst')],['always',tr('acct.revealAlways')]]
    return '<div class="prefRow"><span>'+esc(tr('acct.prefEffects'))+'<small>'+esc(tr('acct.prefEffectsHelp'))+'</small></span>'+
      '<div class="seg3" id="revealMode" role="group" aria-label="'+esc(tr('acct.prefEffects'))+'">'+
      opts.map(([val,label])=>'<button type="button" data-reveal-mode="'+val+'" aria-pressed="'+(cur===val)+'">'+esc(label)+'</button>').join('')+
      '</div></div>'
  }
  function langPicker(){
    return '<h3>'+esc(tr('acct.langHeading'))+'</h3><div class="langGrid" role="group" aria-label="'+esc(tr('nav.langMenuAria'))+'">'+
      I18n.LANGS.map(code=>'<button type="button" data-set-lang="'+code+'" aria-pressed="'+(code===I18n.lang)+'">'+esc(I18n.META[code].label)+'</button>').join('')+
      '</div><p class="smallprint">'+esc(tr('acct.langHint'))+'</p>'
  }
  function page(next='home',text=''){
    phase=next;tell(text)
    if(next!=='import')draft=null
    $('profileTitle').textContent=({home:tr('acct.title'),login:tr('acct.titleLogin'),register:tr('acct.titleRegister'),import:tr('acct.titleImport'),logout:tr('acct.titleLogout'),
      erase:tr('acct.titleErase1'),eraseConfirm:tr('acct.titleErase2'),
      forgot:tr('acct.titleForgot'),reset:tr('acct.titleReset'),verify:tr('acct.titleVerify')})[next]
    const actions=$('identityActions')
    actions.innerHTML=next!=='home'||!enabled?'':alive()?
      btn('syncNow',esc(tr('acct.syncNow')),true)+btn('signOut',esc(tr('acct.signOut'))):btn('login',esc(tr('acct.titleLogin')),true)+btn('register',esc(tr('acct.titleRegister')))
    if(next==='home'){
      const canMerge=alive()&&guestAvailable()
      view.innerHTML=(enabled&&!alive()?'<button class="textLink" id="retrySession" hidden>'+esc(tr('acct.retrySession'))+'</button>':'')+
        (canMerge?'<button class="textLink" id="mergeGuest">'+esc(tr('acct.mergeGuest'))+'</button>':'')+
        langPicker()+
        '<h3>'+esc(tr('acct.prefHeading'))+'</h3>'+preference('pins',tr('acct.prefPins'),tr('acct.prefPinsHelp'))+
        revealSelector()+posterThemeSelector()+
        (I18n.hasServerFilter?.()?preference('show-all',tr('acct.prefShowAll'),tr('acct.prefShowAllHelp'),I18n.showAllContent):'')+
        '<h3>'+esc(tr('acct.backupHeading'))+'</h3><p>'+esc(tr('acct.backupDesc'))+'</p>'+
        '<div class="profileButtons">'+btn('exportProgress',esc(tr('acct.exportBackup')))+btn('importProgress',esc(tr('acct.importBackup')))+'</div>'+
        '<input id="jsonFile" type="file" accept=".json,application/json" aria-label="'+esc(tr('acct.pickBackupAria'))+'" hidden>'+
        '<h3>'+esc(tr('acct.recentHeading'))+'</h3><div id="recentEncounters"></div>'+
        (alive()&&!cloud?'<h3>'+esc(tr('acct.manageHeading'))+'</h3><p>'+esc(tr('acct.manageLocalDesc'))+'</p>'+
          '<button type="button" class="textLink dangerLink" id="startErase">'+esc(tr('acct.startErase'))+'</button>':'')
    }else if(cloud&&['login','register','verify','forgot','reset'].includes(next)){
      cloudForm(next)
    }else if(next==='login'||next==='register'){
      const reg=next==='register'
      view.innerHTML='<form id="identity" method="post" autocomplete="on">'+
        '<label>'+esc(tr('acct.username'))+'<input required autocomplete="username" id="username" maxlength="24" pattern="[A-Za-z0-9_\\-]{3,24}" autocapitalize="none" spellcheck="false" placeholder="'+esc(tr('acct.usernamePh'))+'"></label>'+
        '<label>'+esc(tr('acct.password'))+'<input required type="password" id="pass" minlength="15" maxlength="256" placeholder="'+esc(tr('acct.passPh'))+'" autocomplete="'+(reg?'new-password':'current-password')+'"></label>'+
        (reg?'<label>'+esc(tr('acct.confirmPass'))+'<input required type="password" autocomplete="new-password" id="confirmPass"></label><p>'+esc(tr('acct.noRecovery'))+'</p>':'')+
        '<p>'+esc(tr('acct.localSyncNote'))+'</p>'+
        (location.hostname==='127.0.0.1'?'<p>'+esc(tr('acct.localTestNote'))+'</p>':'')+
        '<div class="profileButtons">'+btn('cancel',esc(tr('acct.back')))+'<button class="btn primary" id="authSubmit">'+esc(reg?tr('acct.regSubmit'):tr('acct.titleLogin'))+'</button></div></form>'
      $('identity').onsubmit=authenticate
    }else if(next==='logout'){
      view.innerHTML='<h3>'+esc(tr('acct.logoutHeading'))+'</h3><p>'+esc(tr('acct.logoutDesc'))+'</p>'+
        (local.pending?'<p>'+esc(tr('acct.logoutPending'))+'</p>':'')+
        '<div class="profileButtons">'+btn('cancel',esc(tr('acct.cancel')))+btn('confirmExit',esc(tr('acct.confirmExit')),true)+'</div>'
    }else if(next==='erase'){
      view.innerHTML='<div class="eraseWarn"><b>'+esc(tr('acct.eraseWarnTitle'))+'</b>'+
        '<p>'+esc(tr('acct.eraseLocalBody',{name:account.name}))+'</p>'+
        '<p>'+esc(tr('acct.eraseKeep'))+'</p></div>'+
        (local.pending?'<p class="eraseNote">'+esc(tr('acct.erasePending'))+'</p>':'')+
        '<p>'+esc(tr('acct.eraseStep1Note'))+'</p>'+
        '<div class="profileButtons">'+btn('exportProgress',esc(tr('acct.exportBackup')))+'</div>'+
        '<div class="profileButtons">'+btn('cancel',esc(tr('acct.cancel')))+dangerBtn('continueErase',esc(tr('acct.continueErase')))+'</div>'
    }else if(next==='eraseConfirm'){
      view.innerHTML='<form id="eraseForm" method="post">'+
        '<div class="eraseWarn"><b>'+esc(tr('acct.eraseFinalTitle'))+'</b><p>'+esc(tr('acct.eraseLocalConfirm',{name:account.name}))+'</p></div>'+
        '<label>'+esc(tr('acct.currentPass'))+'<input id="erasePass" type="password" required maxlength="256" autocomplete="current-password" placeholder="'+esc(tr('acct.currentPassPh'))+'"></label>'+
        '<div class="profileButtons">'+btn('backErase',esc(tr('acct.backErase')))+'<button class="btn danger" id="confirmErase" disabled>'+esc(tr('acct.confirmErase'))+'</button></div></form>'
      const input=$('erasePass'),submit=$('confirmErase')
      input.oninput=()=>{submit.disabled=!input.value}
      $('eraseForm').onsubmit=e=>{e.preventDefault();return eraseAccount()}
      input.focus?.()
    }else if(next==='import'){
      const count=Progress.stats(draft.records),n=Progress.union(local.book.records,draft.records).length-local.book.records.length
      const unavailable=draft.records.filter(r=>!findAny(r)).length
      view.innerHTML='<h3>'+esc(alive()?tr('acct.importHeadingAcct',{name:account.name}):tr('acct.importHeadingGuest'))+'</h3><p>'+esc(tr('acct.importSummary',{ops:count.people,skins:count.versions,added:n}))+'</p>'+
        (unavailable?'<p>'+esc(tr('acct.importUnavailable',{n:unavailable}))+'</p>':'')+
        (alive()?'<p>'+esc(tr('acct.importCloudNote'))+'</p>':'')+
        choice('restorePrefs',esc(tr('acct.restorePrefs')))+
        '<div class="profileButtons">'+btn('cancel',esc(tr('acct.cancel')))+btn('confirmImport',esc(tr('acct.confirmImport')),true)+'</div>'
    }
    renderStatus();panel.scrollTop=0
  }
  function cloudForm(action){
    const code=action==='verify'||action==='reset',newPass=action==='register'||action==='reset'
    const submit={login:tr('acct.titleLogin'),register:tr('acct.titleRegister'),verify:tr('acct.titleVerify'),forgot:tr('acct.sendReset'),reset:tr('acct.titleReset')}[action]
    view.innerHTML='<form id="identity" method="post">'+
      '<label>'+esc(tr('acct.email'))+'<input id="email" type="email" required maxlength="254" autocomplete="email" '+(code?'readonly':'')+'></label>'+
      (code?'<label>'+esc(tr('acct.otp'))+'<input id="otp" inputmode="numeric" autocomplete="one-time-code" required maxlength="12"></label>'+
        '<button id="resend" type="button" class="textLink">'+esc(tr('acct.resend'))+'</button>':'')+
      (newPass||action==='login'?'<label>'+esc(newPass?tr('acct.newPassLabel'):tr('acct.password'))+
        '<input id="pass" type="password" required maxlength="128" autocomplete="'+(newPass?'new-password':'current-password')+'"></label>':'')+
      (newPass?'<label>'+esc(tr('acct.confirmPass'))+'<input id="confirmPass" type="password" autocomplete="new-password" required></label>':'')+
      (action==='login'?'<button id="forgot" type="button" class="textLink">'+esc(tr('acct.forgot'))+'</button>':'')+
      '<p>'+esc(tr('acct.cloudLocalNote'))+'</p>'+
      '<div class="profileButtons">'+btn('cancel',esc(tr('acct.back')))+'<button class="btn primary" id="authSubmit">'+esc(submit)+'</button></div></form>'
    $('email').value=email
    $('identity').onsubmit=e=>{e.preventDefault();cloudAuth(action)}
  }
  async function cloudAuth(action){
    if(waiting||account||!$('identity'))return
    const ticket=version,form=$('identity'),resend=action==='resend'
    email=$('email').value.trim()
    const password=$('pass')?.value,otp=$('otp')?.value.trim()
    if(action==='register'||action==='reset'){
      if([...password].length<15){tell(tr('acct.errPassMin'));return}
      if(password!==$('confirmPass').value){tell(tr('acct.errPassMatch'));return}
    }
    if(resend&&Date.now()<cooldown){tell(tr('acct.errCooldown',{s:Math.ceil((cooldown-Date.now())/1000)}));return}
    waiting=true
    for(const b of form.querySelectorAll('button'))b.disabled=true
    tell(tr('acct.connecting'))
    try{
      const op=resend&&phase==='reset'?'forgot':action
      await api(op,{email,password,otp})
      if(ticket!==version)return
      if(resend||action==='register'||action==='forgot'){
        cooldown=Date.now()+60000
        if(panel.open)page(op==='forgot'?'reset':'verify',tr('acct.checkEmail'))
        return
      }
      if(action==='reset'){page('login',tr('acct.resetDone'));return}
      let res
      try{res=await api('session')}
      catch(e){
        if(ticket!==version)return
        restoring=true;note=e.message
        if(panel.open)page('home',tr('acct.unconfirmed'))
        later();return
      }
      if(ticket!==version)return
      if(!res.uid){
        page('login',action==='verify'?tr('acct.verifyDone'):tr('acct.noSession'))
        return
      }
      connect(res);signal()
      if(panel.open)page('home',guestAvailable()?tr('acct.loggedInMerge'):'')
    }catch(e){
      if(ticket!==version)return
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
  async function api(path,body={}){
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),15000)
    try{
      if(cloud){
        const client=await import('/cloud.js')
        return await client.api(path,body,controller.signal)
      }
      const response=await fetch('/tp/'+path,{method:'POST',credentials:'same-origin',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal,redirect:'error'})
      const data=await response.json()
      if(!response.ok)throw Object.assign(Error(data.error||tr('acct.errOpFail')),{status:response.status})
      return data
    }catch(e){
      if(e.status&&e instanceof Error)throw e
      throw Error(tr('acct.errServiceDown'))
    }finally{clearTimeout(timeout)}
  }
  function schedule(){
    if(!alive())return
    clearTimeout(syncTimer);syncTimer=setTimeout(sync,800)
  }
  function change(work){
    try{work();schedule();if(local.error&&!panel.open)say(tr('acct.toastSaveFail'))}
    catch(e){note=e.message;renderStatus();if(panel.open)tell(note);else say(tr('acct.toastWriteFail'));return false}
    return true
  }
  function toggle(k){change(()=>local.apply([],{[k]:!local.book.settings[k]}))}
  function record(v,method,startedAs=local.uid){
    if(startedAs!==local.uid){say(tr('acct.toastSwitched'));return null}
    let fresh=false
    if(!change(()=>{fresh=local.record(v,method)})||local.error)return null
    return fresh
  }
  function recordBatch(items,multiEvent=null,startedAs=local.uid){
    if(startedAs!==local.uid){say(tr('acct.toastSwitched'));return null}
    let fresh=null
    if(!change(()=>{fresh=local.recordBatch(items,multiEvent)})||local.error)return null
    return fresh
  }
  function resetIdentity(info){
    const prevUid=local.uid
    version++;clearTimeout(syncTimer);account=null;syncing=false
    clearTimeout(retryTimer);retry=0;email='';restoring=false
    local.switchTo('guest');note=info;lastSync=''
    resetProfileMedia({clearOwner:prevUid!=='guest'?prevUid:null})
    if(panel.open)page()
    renderStatus()
  }
  function later(){
    clearTimeout(retryTimer)
    if(retry<6)retryTimer=setTimeout(resume,Math.min(60000,2000*2**retry++))
  }
  function resume(){
    if(restoring)return restoreSession()
    return sync()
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
      if(res.uid!==sent.uid){resetIdentity(tr('acct.statusChangedRefresh'));return}
      if(!local.accept(sent,res))throw Error(tr('acct.staleReply'))
      retry=0
      if(res.conflicts?.length){
        const message=tr('acct.prefConflict')
        if(panel.open)tell(message)
        else say(message)
      }
      lastSync=I18n.time(Date.now())
      if(local.pending)schedule()
    }catch(e){
      if(ticket!==version)return
      if(e.status===401||e.status===409){resetIdentity(tr('acct.statusChangedRelogin'));return}
      note=(local.pending?tr('acct.syncPendingPrefix'):tr('acct.syncDeferredPrefix'))+e.message
      if(!e.status||e.status>=500||e.status===429)later()
    }finally{if(ticket===version){syncing=false;renderStatus()}}
  }
  function connect(res){
    if(!res.uid)return
    Progress.validate(res.book,library)
    version++;retry=0;clearTimeout(retryTimer);restoring=false;email=''
    account={uid:res.uid,name:res.name}
    local.switchTo(res.uid)
    resetProfileMedia({clearOwner:null})
    // A pending edit must retain its original revision until the server resolves it.
    const accepted=cloud&&local.pending?false:local.accept({uid:res.uid,settings:{}},res)
    lastSync=accepted?I18n.time(Date.now()):''
    note=accepted||local.pending?'':tr('acct.serverOlder')
    hideHint();renderStatus()
    if(local.pending)schedule()
  }
  async function authenticate(event){
    event.preventDefault()
    if(waiting||account)return
    const name=$('username').value.trim(),password=$('pass').value,action=phase
    if(!['register','login'].includes(action))return
    if([...password].length<15||[...password].length>128){tell(tr('acct.errPassRange'));return}
    if(action==='register'&&password!==$('confirmPass').value){tell(tr('acct.errPassMatch'));return}
    waiting=true;$('authSubmit').disabled=true
    try{
      const result=await api(action,{name,password})
      const verified=await api('session')
      if(!verified.uid||verified.uid!==result.uid)throw Error(tr('acct.noCookie'))
      connect(verified)
      if(panel.open)page('home',guestAvailable()?tr('acct.loggedInMerge'):'')
      else say(tr('acct.loggedInToast'))
      signal()
    }catch(e){
      if(panel.open)tell(e.message);else say(tr('acct.loginIncomplete'))
    }finally{waiting=false;if($('authSubmit'))$('authSubmit').disabled=false}
  }
  function signal(){try{store?.setItem('terra.identity.change',String(Date.now()))}catch{}}
  async function logout(){
    if(!alive()||waiting)return
    waiting=true
    try{
      await api('logout',{uid:account.uid})
      if(!local.pending&&!local.error)try{store.removeItem(local.storageKey)}catch{}
      resetIdentity('');signal();location.reload()
    }catch(e){tell(tr('acct.logoutFail')+e.message)}
    finally{waiting=false}
  }
  async function eraseAccount(){
    if(!alive()||waiting||cloud||phase!=='eraseConfirm')return
    const password=$('erasePass')?.value
    if(!password){tell(tr('acct.enterPass'));return}
    waiting=true
    try{
      await api('erase',{uid:account.uid,password})
      try{store?.removeItem(local.storageKey)}catch{}
      try{window.sessionStorage?.setItem('terra.erased','1')}catch{}
      resetIdentity('');signal();location.reload()
    }catch(e){
      if(e.status===409){resetIdentity(tr('acct.statusChangedRelogin'));return}
      tell(e.message)
    }finally{waiting=false}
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
    if(file.size>2*1024*1024){tell(tr('acct.backupMax'));return}
    try{
      const raw=await file.text()
      if(ticket===version&&panel.open&&phase==='home')preview(JSON.parse(raw))
    }catch(e){tell(e instanceof SyntaxError?tr('acct.badJson'):e.message)}
  })
  panel.addEventListener('click',e=>{
    const target=e.target.closest('button')
    if(!target||waiting&&target.id!=='exportProgress')return
    if(target.dataset?.setLang){I18n.setLang(target.dataset.setLang);return}
    if(target.dataset?.revealMode){setRevealMode(target.dataset.revealMode);return}
    if(target.dataset?.posterTheme){setPosterTheme(target.dataset.posterTheme);return}
    try{switch(target.id){
      case 'retrySession':restoreSession();break
      case 'login':case 'register':page(target.id);break
      case 'forgot':email=$('email').value.trim();page('forgot');break
      case 'resend':cloudAuth('resend');break
      case 'syncNow':sync();break
      case 'signOut':page('logout');break
      case 'confirmExit':logout();break
      case 'startErase':if(alive()&&!cloud)page('erase');break
      case 'continueErase':if(alive()&&!cloud)page('eraseConfirm');break
      case 'backErase':if(alive()&&!cloud)page('erase');break
      case 'cancel':email='';page();break
      case 'mergeGuest':preview(local.guest());break
      case 'confirmImport':
        if(change(()=>local.restore(draft,$('restorePrefs').checked)))page('home',tr('acct.mergeDone'))
        break
      case 'importProgress':$('jsonFile').click();break
      case 'exportProgress':exportBook();break
      case 'pref-effects':toggle('effects');break
      case 'pref-pins':toggle('pins');break
      case 'pref-show-all':I18n.setShowAllContent(!I18n.showAllContent);break
    }}catch(error){tell(error.message)}
  })
  $('settings').onclick=()=>open()
  $('profileClose').onclick=()=>panel.close()
  panel.onclose=()=>{view.textContent='';draft=null;phase='home';email=''}
  $('closeTip').onclick=hideHint
  $('joinTip').onclick=()=>open('login')
  window.addEventListener('storage',e=>{
    if(e.key==='terra.identity.change'&&enabled){resetIdentity(tr('acct.otherTabSwitch'));location.reload();return}
    if(e.key===local.storageKey){local.absorb();renderStatus();if(local.pending)schedule()}
  })
  renderStatus()
  async function restoreSession(){
    if(waiting||checking||account||phase!=='home')return
    const ticket=version
    checking=true;renderStatus()
    try{
      const res=await api('session')
      if(ticket!==version||waiting||phase!=='home')return
      retry=0;restoring=false;note=''
      if(res.uid){connect(res);if(panel.open)page()}
      else {renderStatus();hint()}
    }catch(e){
      if(ticket!==version||waiting||phase!=='home')return
      note=e.message;renderStatus()
      restoring=true
      if(!e.status||e.status>=500||e.status===429)later()
    }finally{checking=false;renderStatus()}
  }
  if(enabled){
    try{
      if(window.sessionStorage?.getItem('terra.erased')==='1'){
        window.sessionStorage.removeItem('terra.erased')
        say(tr('acct.erasedToast'))
      }
    }catch{}
    restoreSession()
    window.addEventListener('online',resume)
    window.addEventListener('focus',resume)
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)resume()})
  }
  function refreshLang(){
    if(panel.open){const y=panel.scrollTop;page(phase);panel.scrollTop=y}
    else renderStatus()
  }
  return {toggle,record,recordBatch,refreshLang,setRevealMode,get revealMode(){return getRevealMode()},get effects(){return local.book.settings.effects},get owner(){return local.uid}}
})()
