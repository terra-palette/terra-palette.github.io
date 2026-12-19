// Static edition only. No login form or credential requests on GitHub Pages.
const Profile=(()=>{
 const panel=$('profilePanel'),view=$('profileView')
 const store=(()=>{try{return window.localStorage}catch{return null}})()
 const local=Progress.open(LOCAL_MODE?'local':'demo',store,render)
 const btn=(id,title,main=false)=>'<button id="'+id+'" class="btn '+(main?'primary':'light')+'" type="button">'+title+'</button>'
 const pref=(key,name)=>'<div class="prefRow"><span>'+name+'</span><button id="pref-'+key+'" role="switch" aria-label="'+name+'" aria-checked="'+local.book.settings[key]+'"></button></div>'
 const targets=[['账号版','https://terra-palette.pages.dev']]
 let draft=null,seq=0
 function tell(message){
  $('profileMessage').textContent=message||'';$('profileMessage').hidden=!message
  if(message)panel.scrollTop=0
 }
 function render(){
  updateArchive(local.book.records,local.uid)
  $('pins').hidden=!local.book.settings.pins
  $('hide').setAttribute('aria-label',local.book.settings.pins?'隐藏取色点':'显示取色点')
  $('hide').style.opacity=local.book.settings.pins?1:.68
  $('syncDot').hidden=!local.error
  if(!panel.open)return
  const rec=local.book.records.filter(r=>byKey.get(r[1])?.owner.id===r[0])
  const s=Progress.stats(rec)
  $('profileName').textContent='本机访客'
  $('libraryLabel').textContent=edition+' · 本机版'
  $('accountStatus').textContent=local.error||'进度保存在当前浏览器，可导出备份。'
  $('stats').innerHTML=[['相遇干员',s.people,data.length],['相遇版本',s.versions,variants.length],['五色共鸣',s.walk,variants.length]]
    .map(([n,v,total])=>'<span><strong>'+v+'<small> / '+total+'</small></strong>'+n+'</span>').join('')
  $('progressTrack').innerHTML='<span style="width:'+100*s.versions/variants.length+'%"></span>'
  for(const k of ['effects','pins'])$('pref-'+k)?.setAttribute('aria-checked',String(local.book.settings[k]))
  const recent=$('recentEncounters')
  if(recent)recent.innerHTML=rec.sort((a,b)=>b[3]-a[3]).slice(0,3).map(r=>{const v=byKey.get(r[1])
   return '<div class="recentRow"><span>'+esc(v.n)+' · '+esc(v.title)+'</span><b>'+(r[4]&4?'五色共鸣':'已相遇')+'</b></div>'}).join('')||'<p>用自己的照片完成一次相遇，这里就会留下记录。</p>'
 }
 function home(message=''){
  draft=null;seq++;tell(message);$('profileTitle').textContent='设置与进度'
  $('identityActions').innerHTML=LOCAL_MODE?'':btn('cloudCheck','检查账号版连接',true)
  view.innerHTML=(LOCAL_MODE?'':'<div id="cloudRoutes"><p>登录和跨设备同步在账号版完成。要带上本机进度，请先导出备份，在账号版登录后导入。</p>'+
     targets.map(([n,u],i)=>'<a class="cloudGo" id="go'+i+'" target="_blank" rel="noopener noreferrer" href="'+u+'/">打开'+n+' ↗</a>').join(' ')+'</div>')+
   '<h3>相遇偏好</h3>'+pref('pins','显示照片取色点')+pref('effects','相遇演出')+
   '<h3>进度备份</h3><p>备份只含进度与偏好，不含照片和标题。</p><div class="profileButtons">'+btn('exportProgress','导出备份')+btn('importProgress','导入备份')+
   '</div><input id="jsonFile" type="file" accept=".json,application/json" hidden><h3>最近相遇</h3><div id="recentEncounters"></div>'
  render()
 }
 async function check(){
  const ticket=++seq;const btn=$('cloudCheck');btn.disabled=true;tell('正在检查连接…')
  const results=await Promise.all(targets.map(async([name,url],i)=>{
    const ctl=new AbortController(),t=setTimeout(()=>ctl.abort(),3000)
    try{
      const r=await fetch(url+'/tp/ready',{signal:ctl.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error'})
      return r.ok&&['19G.1','19F.2'].includes((await r.text()).trim())?i:-1
    }catch{return -1}finally{clearTimeout(t)}
  }))
  if(seq!==ticket||!panel.open)return
  btn.disabled=false
  const good=results.filter(n=>n>=0)
  tell(good.length?good.map(i=>targets[i][0]).join('、')+'入口可达，可在新标签页打开。':'账号版暂时连不上，仍可在这里选图、制作明信片和导出备份。')
 }
 function change(fn){
  try{fn();if(local.error)say('请在设置中导出备份')}catch(e){if(panel.open)tell(e.message);else say(e.message);return false}return true
 }
 function toggle(k){change(()=>local.apply([],{[k]:!local.book.settings[k]}))}
 function record(v,m){
  let fresh=false
  if(!change(()=>{fresh=local.record(v,m)})||local.error)return null
  return fresh
 }
 $('settings').onclick=()=>{if(!panel.open)panel.showModal();home()}
 $('profileClose').onclick=()=>panel.close()
 panel.onclose=()=>{seq++;draft=null;view.textContent=''}
 panel.addEventListener('click',e=>{
  switch(e.target.closest('button')?.id){
   case 'cloudCheck':check();break
   case 'pref-pins':toggle('pins');break
   case 'pref-effects':toggle('effects');break
   case 'importProgress':$('jsonFile').click();break
   case 'exportProgress':{
    local.absorb()
    const a=document.createElement('a')
    a.href=URL.createObjectURL(new Blob([JSON.stringify(local.book)],{type:'application/json'}))
    a.download='Terra-Progress-'+local.book.library+'-'+Date.now()+'.json';panel.append(a);a.click();a.remove()
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);break
   }
   case 'cancel':home();break
   case 'confirmImport':if(draft&&change(()=>local.restore(draft,$('restorePrefs').checked)))home('合并完成。');break
  }
 })
 panel.addEventListener('change',async e=>{
  if(e.target.id!=='jsonFile'||!e.target.files?.length)return
  const f=e.target.files[0];e.target.value='';const t=++seq
  try{
   if(f.size>2097152)throw Error()
   const data=Progress.validate(JSON.parse(await f.text()),local.book.library)
   if(!panel.open||t!==seq)return
   draft=data;tell('');$('identityActions').textContent=''
   const n=Progress.union(local.book.records,draft.records).length-local.book.records.length
   view.innerHTML='<h3>确认合并</h3><p>新增 '+n+' 个相遇版本，已有记录保留。</p><label><input type="checkbox" id="restorePrefs">同时采用备份中的偏好</label><div class="profileButtons">'+btn('cancel','取消')+btn('confirmImport','确认合并',true)+'</div>'
  }catch{if(t===seq)tell('无法导入，请检查备份格式和色库。')}
 })
 window.addEventListener('storage',e=>{if(e.key===local.storageKey){local.absorb();render()}})
 render()
 return {toggle,record,get effects(){return local.book.settings.effects},get owner(){return local.uid}}
})()
