'use strict'
// Static hosts never collect passwords. The same-origin service injects data-accounts.
const Profile=(()=>{
  const enabled=document.documentElement?.dataset.accounts==='on'
  const library=LOCAL_MODE?'local':'demo',panel=$('profilePanel'),view=$('profileView')
  const store=(()=>{try{return window.localStorage}catch{return null}})()
  let account=null,phase='home',note='',lastSync='',syncing=false,waiting=false
  let draft=null,version=0,syncTimer,hintTimer
  const local=Progress.open(library,store,renderStatus)
  const btn=(id,text,primary=false)=>'<button type="button" class="btn '+(primary?'primary':'light')+'" id="'+id+'">'+text+'</button>'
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
  function renderStatus(){
    pins()
    const warning=local.error||note
    $('syncDot').hidden=!warning&&!local.pending
    $('settings').title=warning||'设置与账号'
    if(!panel.open)return
    const current=local.book.records.filter(find),s=Progress.stats(current)
    $('libraryLabel').textContent=edition
    $('profileName').textContent=alive()?account.name:'本机访客'
    $('stats').innerHTML=[['相遇干员',s.people,data.length],['相遇版本',s.versions,variants.length],['五色共鸣',s.walk,variants.length]]
      .map(([title,n,total])=>'<span><strong>'+n+'<small> / '+total+'</small></strong>'+title+'</span>').join('')
    $('progressTrack').innerHTML='<span style="width:'+(100*s.versions/variants.length)+'%"></span>'
    const guest=enabled?'本机保存 · 登录后可同步到其他设备':'保存在此浏览器 · 当前站点未接入账号服务'
    const user=syncing?'正在同步…':local.pending?'有本机改动等待同步':'上次同步 '+lastSync
    $('accountStatus').textContent=warning||(alive()?user:guest)
    if(phase==='home'){
      for(const k of ['effects','pins'])$('pref-'+k)?.setAttribute('aria-checked',String(local.book.settings[k]))
      const node=$('recentEncounters')
      if(node)node.innerHTML=current.sort((a,b)=>b[3]-a[3]).slice(0,3).map(r=>{
        const v=find(r),labels=[r[4]&2?'高度契合':'',r[4]&4?'五色共鸣':''].filter(Boolean)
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
    $('profileTitle').textContent=({home:'设置与账号',login:'登录',register:'注册',import:'确认合并',logout:'退出登录'})[next]
    const actions=$('identityActions')
    actions.innerHTML=next!=='home'||!enabled?'':alive()?
      btn('syncNow','立即同步',true)+btn('signOut','退出登录'):btn('login','登录',true)+btn('register','注册')
    if(next==='home'){
      const canMerge=alive()&&guestAvailable()
      view.innerHTML=(canMerge?'<button class="textLink" id="mergeGuest">合并本机游客进度</button>':'')+
        '<h3>相遇偏好</h3>'+preference('pins','显示照片取色点','控制拾色相遇照片上的取色标记。')+
        preference('effects','相遇演出','提前保存偏好。演出上线后，关闭将跳过首次演出。')+
        '<h3>进度备份</h3><p>保存当前色库的相遇记录和设置。备份不含照片、标题或登录信息，请妥善保管。</p>'+
        '<div class="profileButtons">'+btn('exportProgress','导出备份')+btn('importProgress','导入备份')+'</div>'+
        '<input id="jsonFile" type="file" accept=".json,application/json" aria-label="选择进度备份" hidden>'+
        '<h3>最近相遇</h3><div id="recentEncounters"></div>'
    }else if(next==='login'||next==='register'){
      const reg=next==='register'
      view.innerHTML='<form id="identity" method="post" autocomplete="on">'+
        '<label>用户名<input required autocomplete="username" id="username" maxlength="24" pattern="[A-Za-z0-9_\\-]{3,24}" autocapitalize="none" spellcheck="false" placeholder="3–24 位字母、数字、短横线或下划线"></label>'+
        '<label>密码<input required type="password" id="pass" minlength="15" maxlength="256" placeholder="15–128 个字符，可用长短语" autocomplete="'+(reg?'new-password':'current-password')+'"></label>'+
        (reg?'<label>确认密码<input required type="password" autocomplete="new-password" id="confirmPass"></label><p>请妥善保存密码。当前没有邮箱找回功能。</p>':'')+
        '<p>仅向本站同步干员与版本编号、相遇时间、达标记录和设置。游客记录需单独确认合并。登录后会清空页面中的照片和标题，请先保存明信片。</p>'+
        (location.hostname==='127.0.0.1'?'<p>正在本机测试，请使用专用测试密码。</p>':'')+
        '<div class="profileButtons">'+btn('cancel','返回')+'<button class="btn primary" id="authSubmit">'+(reg?'注册并登录':'登录')+'</button></div></form>'
      $('identity').onsubmit=authenticate
    }else if(next==='logout'){
      view.innerHTML='<h3>退出当前账号？</h3><p>退出会清空当前页面的照片并返回独立的游客档案。请先保存明信片。</p>'+
        (local.pending?'<p>还有进度未同步。建议返回同步或导出备份后再退出。</p>':'')+
        '<div class="profileButtons">'+btn('cancel','取消')+btn('confirmExit','确认退出',true)+'</div>'
    }else if(next==='import'){
      const count=Progress.stats(draft.records),n=Progress.union(local.book.records,draft.records).length-local.book.records.length
      const unavailable=draft.records.filter(r=>!find(r)).length
      view.innerHTML='<h3>合并到'+(alive()?'账号 '+esc(account.name):'本机游客')+'</h3><p>共 '+count.people+' 位干员、'+count.versions+' 个版本。新增 '+n+' 个版本，重复记录自动合并。现有进度会保留。</p>'+
        (unavailable?'<p>有 '+unavailable+' 个版本暂不在当前色库内，将保留记录。</p>':'')+
        (alive()?'<p>确认后，这些记录将同步到当前账号。</p>':'')+
        choice('restorePrefs','同时采用这份存档的偏好设置')+
        '<div class="profileButtons">'+btn('cancel','取消')+btn('confirmImport','确认合并',true)+'</div>'
    }
    renderStatus();panel.scrollTop=0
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
      const response=await fetch('/tp/'+path,{method:'POST',credentials:'same-origin',cache:'no-store',
        headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:controller.signal,redirect:'error'})
      const data=await response.json()
      if(!response.ok)throw Object.assign(Error(data.error||'操作失败'),{status:response.status})
      return data
    }catch(e){
      if(e.status)throw e
      throw Error('账号服务暂时不可用，请检查连接后重试。')
    }finally{clearTimeout(timeout)}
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
    if(startedAs!==local.uid){say('账号已更换，请重新选图');return false}
    let fresh=false
    change(()=>{fresh=local.record(v,method)})
    return fresh
  }
  function resetIdentity(info){
    version++;clearTimeout(syncTimer);account=null;syncing=false
    resetProfileMedia()
    local.switchTo('guest');note=info;lastSync=''
    if(panel.open)page()
    renderStatus()
  }
  async function sync(){
    if(!alive()||syncing||waiting)return
    const ticket=version
    syncing=true;note='';renderStatus()
    try{
      local.absorb()
      const sent=local.pack()
      const res=await api(local.pending?'sync':'session',local.pending?sent:{})
      if(ticket!==version)return
      if(res.uid!==sent.uid){resetIdentity('登录状态已改变，请刷新。');return}
      local.accept(sent,res)
      lastSync=new Date().toLocaleTimeString('zh-CN')
      if(local.pending)schedule()
    }catch(e){
      if(ticket!==version)return
      if(e.status===401||e.status===409){resetIdentity('登录状态已改变，请重新登录。');return}
      note=(local.pending?'有改动待同步。':'同步暂缓。')+e.message
    }finally{if(ticket===version){syncing=false;renderStatus()}}
  }
  function connect(res){
    if(!res.uid)return
    Progress.validate(res.book,library)
    version++
    resetProfileMedia()
    account={uid:res.uid,name:res.name}
    local.switchTo(res.uid)
    local.accept({uid:res.uid,settings:{}},res)
    lastSync=new Date().toLocaleTimeString('zh-CN')
    note='';hideHint();renderStatus()
    if(local.pending)schedule()
  }
  async function authenticate(event){
    event.preventDefault()
    if(waiting||account)return
    const name=$('username').value.trim(),password=$('pass').value,action=phase
    if(!['register','login'].includes(action))return
    if([...password].length<15||[...password].length>128){tell('请使用 15–128 个字符的密码。');return}
    if(action==='register'&&password!==$('confirmPass').value){tell('两次输入的密码不一致。');return}
    waiting=true;$('authSubmit').disabled=true
    try{
      const result=await api(action,{name,password})
      const verified=await api('session')
      if(!verified.uid||verified.uid!==result.uid)throw Error('未能保持登录，请允许本站 Cookie 后重试。')
      connect(verified)
      if(panel.open)page('home',guestAvailable()?'已登录。可以选择合并游客进度。':'')
      else say('已登录')
      signal()
    }catch(e){
      if(panel.open)tell(e.message);else say('登录未完成，请检查设置')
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
    }catch(e){tell('尚未退出。'+e.message)}
    finally{waiting=false}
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
    if(!target||waiting)return
    try{switch(target.id){
      case 'login':case 'register':page(target.id);break
      case 'syncNow':sync();break
      case 'signOut':page('logout');break
      case 'confirmExit':logout();break
      case 'cancel':page();break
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
  panel.onclose=()=>{view.textContent='';draft=null;phase='home'}
  $('closeTip').onclick=hideHint
  $('joinTip').onclick=()=>open('login')
  window.addEventListener('storage',e=>{
    if(e.key==='terra.identity.change'&&enabled){resetIdentity('其他标签页已切换账号，请刷新。');location.reload();return}
    if(e.key===local.storageKey){local.absorb();renderStatus();if(local.pending)schedule()}
  })
  renderStatus()
  if(enabled){
    waiting=true
    api('session').then(res=>{
      if(res.uid){connect(res);if(panel.open)page()}
      else hint()
    }).catch(e=>{note=e.message;renderStatus()}).finally(()=>{waiting=false})
    window.addEventListener('online',sync)
    window.addEventListener('focus',sync)
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()})
    setInterval(()=>{if(!document.hidden)sync()},45000)
  }
  return {toggle,record,get owner(){return local.uid}}
})()
