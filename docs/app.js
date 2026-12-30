'use strict'
const $=id=>document.getElementById(id)
const P=Palette, rules=Encounter.rules
const T=(k,v)=>I18n.t(k,v)
const opLabel=o=>I18n.opName(o), opSubLabel=o=>I18n.opSub(o), skinLabel=v=>I18n.skinTitle(v), lineLabel=v=>I18n.skinLine(v), jobLabel=j=>I18n.job(j)
const paths={
  globe:'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10Z',
  reset:'M3 4v6h6M3 10a9 9 0 1 1 1.5 7',
  settings:'M3 6h4m4 0h10M3 12h11m4 0h3M3 18h4m4 0h10M11 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0M18 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0M11 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6',
  zoom:'M3 9V3h6M15 3h6v6M3 15v6h6M15 21h6v-6M9 12h6M12 9v6',
  book:'M3 4h5v16H3z M11 4h3v16h-3z M17 5l4 14',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 0 1 6 .2c0 2-3 2.5-3 4.2M12 17h.01',
  add:'M4 12h16M12 4v16',
  pin:'M19.5 10C19.5 15 12 22 12 22S4.5 15 4.5 10a7.5 7.5 0 0 1 15 0M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0',
  edit:'M15 5l4 4M4 20l4-1L21 6l-3-3L5 16z',
  focus:'M3 8V4h5 M16 4h5v4M3 16v4h5M16 20h5v-4M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',
  close:'M6 6l12 12M6 18L18 6',
  card:'M2 4h20v16H2zM15 8h4v4h-4zM5 10h6M5 14h4',
  sun:'M12 2v20M2 12h20M5 5l14 14M5 19L19 5',
  compare:'M5 3h14v18H5zM12 3v18M8.5 6v12',
  share:'M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13',
  camera:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0'
}
function icon(n){return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[n]}"/></svg>`}
document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i))
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const data=OPERATORS,variants=[]
const activeOps=()=>data.filter(o=>!I18n.isOpHidden(o.id))
const activeVariants=()=>variants.filter(v=>!I18n.isSkinHidden(v))
const activeSkinsOf=o=>o.skins.filter(s=>!I18n.isSkinHidden(s))
function rebuildIndex(){
  for(const o of data){
    const parts=[o.n,o.en,opLabel(o),o.no]
    for(const v of activeSkinsOf(o)){parts.push(v.title);const lt=skinLabel(v);if(lt!==v.title)parts.push(lt)}
    o.index=parts.join(' ').toLowerCase()
  }
}
for(const o of data){
  for(const v of o.skins){
    const form=v.job||o.job
    Object.assign(v,{owner:o,n:o.n,en:o.en,no:o.no,job:form})
    v.p=v.p.map(([hex,w],i)=>({hex,w,l:P.fromHex(hex),accent:v.accents?.includes(i)}))
    const chroma=t=>Math.hypot(t.l[1],t.l[2])
    v.tint=v.p.reduce((a,b)=>chroma(a)>chroma(b)?a:b).hex
    variants.push(v)
  }
}
const sampleIds=['dusk','bloom','bay','metro','forest']
const samples=sampleIds.map(id=>({id,get title(){return I18n.sampleTitle(id)},url:'examples/'+id+'.svg'}))
const bundledArt = ARCHIVE_INFO.collection === 'arknights'
const drawsArt = bundledArt || LOCAL_MODE
const editionLabel=()=>bundledArt?T('archive.editionGallery'):LOCAL_MODE?T('archive.editionLocal'):T('archive.editionDemo')
const edition = bundledArt ? '干员色库' : LOCAL_MODE ? '本地色库' : '演示色库'
let current,results=[],tops=[],lineup=[],selected=0,hunt=false,goal=(data.find(o=>o.n===FEATURED[0])||data[0]).skins[0],collection=[],pairs=[],isDemo=false,busy=false,seq=0,timer
let outcome=null,challengeTarget=null,activeChallengeModal=null
const resonantGoals=new Set()
function say(t){clearTimeout(timer);$('toast').textContent=t;$('toast').classList.add('show');timer=setTimeout(()=>$('toast').classList.remove('show'),2400)}
function modal(title,content){
  stopArtView?.()
  closeFinder()
  stopStudio?.();stopStudio=null
  $('dialog').classList.remove('postcard','challengeLanding','studioDialog')
  $('dialog').classList.toggle('big',content.includes('class="enlarged"'))
  $('modalTitle').textContent=title;$('body').innerHTML=content
  if(!$('dialog').open)$('dialog').showModal()
  $('dialog').scrollTop=0;$('dialog').append($('toast'))
}
$('close').onclick=()=>{closeFinder();$('dialog').close()}
let posterUrl,stopFinder=null,stopStudio=null
function closeFinder(){stopFinder?.();stopFinder=null}
function clearChallengeHash(){
  if(location.hash.startsWith('#challenge/')){
    history.replaceState(history.state,'','#encounter')
    routedHash=location.hash
  }
}
$('dialog').onclose=()=>{
  if($('dialog').open)return
  const wasChallenge=$('dialog').classList.contains('challengeLanding')
  $('dialog').classList.remove('challengeLanding','studioDialog')
  activeChallengeModal=null
  stopArtView?.()
  stopStudio?.();stopStudio=null
  closeFinder()
  highlightPair()
  if(wasChallenge)clearChallengeHash()
  if(posterUrl){let last=posterUrl;posterUrl=null;setTimeout(()=>URL.revokeObjectURL(last),30000)}
  document.body.append($('toast'));$('body').innerHTML=''}
$('dialog').onclick=e=>{if(e.target===$('dialog')){let r=e.target.getBoundingClientRect();if(e.clientY<r.top||e.clientX<r.left||e.clientX>r.right||e.clientY>r.bottom){closeFinder();e.target.close()}}}
async function copy(hex){
  try{await navigator.clipboard.writeText(hex);say(T('photo.copied',{hex}))}
  catch{let e=document.createElement('input');e.value=hex;($('dialog').open?$('dialog'):document.body).append(e);e.select();let ok=false;try{ok=document.execCommand('copy')}catch{}e.remove();if(ok)say(T('photo.copied',{hex}));else window.prompt(T('photo.copyPrompt'),hex)}
}
document.addEventListener('click',e=>{let x=e.target.closest('[data-hex]');if(x)copy(x.dataset.hex)})
function swatch(t,cl=''){return `<button class="${cl}" style="--c:${t.hex};--ink:${P.ink(t.hex)}" data-hex="${t.hex}" title="${esc(T('photo.copyHexTitle',{hex:t.hex}))}">${t.hex}</button>`}
function mini(p){return `<span class="mini" aria-hidden="true">${p.map(t=>`<i style="background:${t.hex}"></i>`).join('')}</span>`}
function imageFrom(url){
  if(typeof fileDemoImages!=='undefined' && fileDemoImages?.[url])url=fileDemoImages[url]
  return new Promise((resolve,reject)=>{
    let img=new Image()
    img.onload=()=>resolve(img)
    img.onerror=()=>reject(Error(T('photo.readError')))
    img.src=url
  })
}
function canvas(w,h){
  let c=document.createElement('canvas');c.width=w;c.height=h
  return c.getContext('2d')
}
function fit(w,h,limit){let k=Math.min(1,limit/Math.max(w,h));return [Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))]}
async function read(info,multi=hunt){
  if(info.p)return info
  let file=info instanceof File,url=file?URL.createObjectURL(info):info.url
  let pic;try{pic=await imageFrom(url)}finally{if(file)URL.revokeObjectURL(url)}
  let w=pic.naturalWidth,h=pic.naturalHeight
  if(file){
    let ctx=canvas(...fit(w,h,multi?1050:2000))
    w=ctx.canvas.width;h=ctx.canvas.height
    ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(pic,0,0,w,h)
    url=ctx.canvas.toDataURL('image/jpeg',.92)
  }
  let [x,y]=fit(w,h,144),ctx=canvas(x,y)
  ctx.fillStyle='#fff';ctx.fillRect(0,0,x,y);ctx.drawImage(pic,0,0,x,y)
  let p=P.extract(ctx.getImageData(0,0,x,y).data,x,y)
  const id=file?url:info.id
  let img={url,w,h,p,id,userPhoto:file,pixels:x*y,title:file?'':info.title,sampleId:file?'':info.id,pic:file?await imageFrom(url):pic}
  if(!file)Object.assign(info,{url,w,h,p,id,userPhoto:false,pixels:x*y,sampleId:info.id,pic})
  return img
}
function renderThumbs(){
  $('thumbs').innerHTML=samples.map((s,i)=>`<button title="${esc(s.title)}" data-s="${i}"><img src="${s.url}" alt="${esc(s.title)}"></button>`).join('')
  for(const b of $('thumbs').children)b.onclick=()=>show(samples[b.dataset.s])
  if(current)Array.from($('thumbs').children).forEach((b,i)=>b.setAttribute('aria-pressed',current.id===samples[i].id))
}
function pinBounds(){
  if(!current||hunt)return
  let f=$('scene'),k=Math.min(f.clientWidth/current.w,f.clientHeight/current.h)
  Object.assign($('pins').style,{width:current.w*k+'px',height:current.h*k+'px',left:(f.clientWidth-current.w*k)/2+'px',top:(f.clientHeight-current.h*k)/2+'px'})
}
new ResizeObserver(pinBounds).observe($('scene'))
renderThumbs()
function ratioLabel(w,h){
  const ratio=[[16,9],[4,3],[3,2],[1,1],[2,3],[3,4],[9,16]].find(([x,y])=>Math.abs(w*y/(h*x)-1)<.003)
  return ratio?ratio.join(':'):w+'×'+h
}
function placePicker(){
  const replace=current?.userPhoto
  $(hunt?'walkActions':replace?'replacePhoto':'choosePhoto').prepend($('open'))
  $('openText').textContent=hunt?(busy?T('photo.readingShort'):T('photo.add')):replace?T('photo.replace'):T('photo.choose')
  $('open').className=hunt?'btn '+($('exportHunt').disabled?'primary':'light'):replace?'soft':'btn primary full'
  $('open').querySelector('i').innerHTML=icon(hunt?'add':'camera')
  $('intro').classList.toggle('compact',!!replace||hunt)
}
const currentTitle=()=>!current?'':current.customTitle?current.title:current.sampleId?I18n.sampleTitle(current.sampleId):current.title
function syncPhotoLabels(){
  if(!current)return
  const title=currentTitle()
  $('cap').textContent=title||T('photo.myPhoto')
  $('sampleTitle').textContent=title||T('caption.addTitle')
  $('picked').innerHTML=current.p.map((t,i)=>pairButton(t,i)).join('')
  $('pins').innerHTML=current.p.map((t,i)=>`<button class="pin" data-pair="${i}" aria-label="${esc(T('photo.viewColorAria',{hex:t.hex}))}" title="${t.hex}" style="--c:${t.hex};left:${100*t.x}%;top:${100*t.y}%"></button>`).join('')
  pinBounds()
}
function computeMatch(im,keepKey=''){
  const pool=activeVariants()
  if(challengeTarget&&!pool.includes(challengeTarget))pool.push(challengeTarget)
  results=(pool.length?pool:variants).map(op=>P.match(im.p,op)).sort((a,b)=>a.cost-b.cost||(a.op.key<b.op.key?-1:1))
  results.forEach((r,i)=>{r.rank=i})
  outcome=Encounter.multi(im,results)
  lineup=[]
  const listed=new Set()
  for(const [i,m] of outcome.members.entries()){
    lineup.push({r:m.r,kind:i?'co':'best',grade:m.grade})
    listed.add(m.r.op.owner.id)
  }
  for(const r of results){
    if(lineup.length>=3)break
    if(listed.has(r.op.owner.id))continue
    listed.add(r.op.owner.id)
    lineup.push({r,kind:lineup.length?'near':'best'})
  }
  tops=lineup.map(x=>x.r)
  const kept=keepKey?results.findIndex(x=>x.op.key===keepKey):-1
  selected=kept>=0?kept:0
}
async function show(info){
  const n=++seq,startedAs=info instanceof File?Profile.owner:null
  $('reading').hidden=!(info instanceof File)
  try{
    let im=await read(info,false);if(seq!==n)return
    if(page==='single'&&$('dialog').open&&(info instanceof File||!$('dialog').classList.contains('challengeLanding')))$('dialog').close()
    current=im;selected=0
    $('single').classList.toggle('example',!im.userPhoto)
    $('single').classList.toggle('tall',im.w/im.h<1.45)
    $('scene').style.aspectRatio=im.w+' / '+im.h
    $('photo').src=im.url
    $('photo').alt=T('photo.alt')
    $('ratio').textContent=ratioLabel(im.w,im.h)
    placePicker()
    syncPhotoLabels()
    Array.from($('thumbs').children).forEach((b,i)=>b.setAttribute('aria-pressed',im.id===samples[i].id))
    computeMatch(im)
    if(im.userPhoto&&page==='single')window.scrollTo(0,0)
    if(outcome.earned){
      outcome.saved=outcome.members.length>=2
        ?Reveal.earnMulti(outcome.members,startedAs)
        :Reveal.earn(results[0].op,outcome.grade==='high'?'high':'single',startedAs)
    }
    display()
  }catch(e){say(e.message||T('photo.readErrorGeneric'))}
  finally{if(seq===n)$('reading').hidden=true}
}
$('jumpResult').onclick=()=>$('matches').scrollIntoView({block:'start'})
function viewPhoto(img){
  const t=img===current?currentTitle():(img.sampleId?I18n.sampleTitle(img.sampleId):img.title)
  modal((t||T('photo.myPhoto'))+' · '+ratioLabel(img.w,img.h),
    `<div class="enlarged"><img alt="${esc(T('photo.fullAlt'))}" src="${img.url}"></div><button class="btn light full" data-back>${esc(T('single.backResult'))}</button>`)
}
$('picture').onclick=()=>{if(current)viewPhoto(current)}
function idTag(o){return `<span class="idTag">${esc(jobLabel(o.job))}<b> / </b>${esc(o.no)}</span>`}
// This viewer only handles operator art. Photos and postcard exports keep their own sources.
let stopArtView
function mountArtView(v){
  const box=$('body').querySelector('.enlarged')
  const preview=box.querySelector('img')
  const tools=document.createElement('div')
  tools.className='artTools'
  tools.innerHTML=`<span role="status">${esc(T('art.preview'))}</span><button type="button" class="loadArt" hidden>${esc(T('art.loadHd'))}</button>`+
    `<div role="group" aria-label="${esc(T('art.zoomAria'))}">`+[1,2,3].map(n=>'<button type="button" aria-pressed="'+(n===1)+'" data-zoom="'+n+'">'+(n===1?esc(T('art.zoomFull')):n+'×')+'</button>').join('')+'</div>'
  box.before(tools)
  box.classList.add('artView')
  const status=tools.querySelector('span'),load=tools.querySelector('.loadArt')
  let scale=1,x=0,y=0,drag,active=preview,pending,timer
  function paint(){
    const w=box.clientWidth,h=box.clientHeight
    const fit=Math.min(w/(active.naturalWidth||w),h/(active.naturalHeight||h))
    const limit=(size,side)=>Math.max(0,((size||side)*fit*scale-side)/2)
    const dx=limit(active.naturalWidth,w),dy=limit(active.naturalHeight,h)
    x=Math.max(-dx,Math.min(x,dx))
    y=Math.max(-dy,Math.min(y,dy))
    active.style.transform='translate('+x+'px,'+y+'px) scale('+scale+')'
  }
  tools.querySelectorAll('[data-zoom]').forEach(button=>button.onclick=()=>{
    const next=Number(button.dataset.zoom)
    x*=next/scale;y*=next/scale;scale=next;drag=null
    tools.querySelectorAll('[data-zoom]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)))
    box.classList.toggle('magnified',scale>1)
    paint()
  })
  box.onpointerdown=e=>{
    if(scale===1||!e.isPrimary||e.button!==0)return
    drag={id:e.pointerId,x:e.clientX-x,y:e.clientY-y}
    box.setPointerCapture(e.pointerId)
  }
  box.onpointermove=e=>{
    if(drag?.id!==e.pointerId)return
    x=e.clientX-drag.x;y=e.clientY-drag.y;paint()
  }
  box.onlostpointercapture=()=>{drag=null}
  box.ondragstart=()=>false
  const observer=window.ResizeObserver?new ResizeObserver(paint):null
  observer?.observe(box)
  function cancel(){
    clearTimeout(timer)
    if(pending){pending.removeAttribute('src');pending=null}
  }
  stopArtView=()=>{cancel();observer?.disconnect();stopArtView=null}
  if(!bundledArt||LOCAL_MODE||!v.hasArt||!ARCHIVE_INFO.hd)return
  function failed(){
    cancel()
    status.textContent=T('art.hdUnavailable')
    load.textContent=T('art.retry')
    load.hidden=false
  }
  load.onclick=async()=>{
    cancel()
    load.hidden=true
    status.textContent=T('art.loadingHd')
    const full=pending=new Image()
    full.alt=preview.alt
    full.decoding='async'
    full.src='/tp/art/v1/'+v.key+'.png'
    timer=setTimeout(failed,25000)
    try{
      await full.decode()
      if(pending!==full||!box.isConnected||!$('dialog').open)return
      if(Math.max(full.naturalWidth,full.naturalHeight)<=720)return failed()
      clearTimeout(timer)
      pending=null
      active=full
      paint()
      preview.replaceWith(full)
      status.textContent=T('art.hdLoaded',{w:full.naturalWidth,h:full.naturalHeight})
      const board=$('detail').querySelector('[data-enlarge="'+v.key+'"] img')
      if(board && !$('detail').hidden)board.src=full.src
    }catch{if(pending===full)failed()}
  }
  if(navigator.connection?.saveData)load.hidden=false
  else load.onclick()
}
const artUrl=v=>v.hasArt?'art/'+v.key+'.webp':emblem(v)
const face=o=>o.hasFace?'faces/'+o.id+'.webp':emblem(o.skins[0])
const byKey=new Map(variants.map(v=>[v.key,v]))
const byId=new Map(data.map(o=>[o.id,o]))
// Compute upper-body visual center (fx, fy) on a tiny 64px canvas (cached per skin key).
// Works automatically on official gallery art and user-supplied local art with zero catalog changes.
const PortraitFocus=(()=>{
  const cache=new Map()
  function measure(img,isInit,key){
    const nw=img?.naturalWidth||0,nh=img?.naturalHeight||0
    if(key&&cache.has(key))return cache.get(key)
    const fallback={fx:.5,fy:isInit?.16:.30,nw:nw||1,nh:nh||1}
    if(!nw||!nh||typeof document.createElement!=='function')return fallback
    try{
      const sc=Math.min(1,64/Math.max(nw,nh))
      const w=Math.max(4,Math.round(nw*sc)),h=Math.max(4,Math.round(nh*sc))
      const c=document.createElement('canvas');c.width=w;c.height=h
      const g=c.getContext('2d',{willReadFrequently:true})
      if(!g)return fallback
      g.drawImage(img,0,0,w,h)
      const d=g.getImageData(0,0,w,h).data
      const y0=Math.floor(h*(isInit?.04:.10)),y1=Math.max(y0+1,Math.floor(h*(isInit?.52:.62)))
      const colA=new Float32Array(w),colE=new Float32Array(w),rowE=new Float32Array(h)
      const lum=i=>(.299*d[i]+.587*d[i+1]+.114*d[i+2])/255
      for(let y=y0;y<y1;y++){
        for(let x=0;x<w;x++){
          const i=(y*w+x)*4
          if(d[i+3]<140)continue
          const l=lum(i)
          const lx=x+1<w&&d[i+7]>=140?Math.abs(l-lum(i+4)):0
          const ly=y+1<h&&d[i+w*4+3]>=140?Math.abs(l-lum(i+w*4)):0
          const edge=Math.min(1,(lx+ly)*2.4)
          const ew=.2+(.35+.65*l)*(.3+1.4*edge)
          colA[x]+=1;colE[x]+=ew;rowE[y]+=ew
        }
      }
      const cxOf=arr=>{
        let num=0,den=0
        for(let x=0;x<w;x++){const v=arr[x]*arr[x];num+=((x+.5)/w)*v;den+=v}
        return den?num/den:.5
      }
      let fx=isInit?(.7*cxOf(colA)+.3*cxOf(colE)):(.45*cxOf(colA)+.55*cxOf(colE))
      fx=isInit?Math.max(.24,Math.min(.76,fx)):Math.max(.42,Math.min(.62,fx))
      let fy=isInit?.16:.30
      if(!isInit){
        const rw=Math.max(2,Math.round(h*.24))
        let by=.30,bv=-1
        for(let ry=y0;ry<=y1-rw;ry++){
          let s=0;for(let k=0;k<rw;k++)s+=rowE[ry+k]
          if(s>bv){bv=s;by=(ry+rw*.42)/h}
        }
        fy=Math.max(.16,Math.min(.42,by))
      }
      const res={fx,fy,nw,nh}
      if(key)cache.set(key,res)
      return res
    }catch{return fallback}
  }
  function centerSingle(img,v,onBox){
    if(!img||!v?.hasArt)return
    const isInit=v.type==='初始'
    if(isInit)img.classList.add('is-init')
    const apply=()=>{
      if(!img.isConnected||!img.naturalWidth)return
      const f=measure(img,isInit,v.key)
      const bw=onBox?onBox.clientWidth:img.clientWidth,bh=onBox?onBox.clientHeight:img.clientHeight
      if(!bw||!bh)return
      const k=Math.min(bw/f.nw,bh/f.nh),dw=f.nw*k
      const slack=Math.max(0,(bw-dw)/2)
      const shift=Math.max(-slack,Math.min(slack,(.5-f.fx)*dw))
      img.style.setProperty('--fx-shift',Math.round(shift)+'px')
    }
    if(img.complete&&img.naturalWidth)apply()
    else img.addEventListener('load',apply,{once:true})
  }
  function layoutCell(cell,img,v,isStrip){
    if(!cell||!img||!v?.hasArt)return
    const isInit=v.type==='初始'
    const art=img.parentElement
    const apply=()=>{
      if(!img.isConnected||!img.naturalWidth||!art)return
      const cw=art.clientWidth,ch=art.clientHeight
      if(!cw||!ch)return
      const f=measure(img,isInit,v.key)
      const ar=f.nw/f.nh
      const bleed=isStrip?Math.ceil(ch*.09):0
      const base=Math.max((cw+bleed*2)/f.nw,ch/f.nh)
      const zoom=isInit?1:(isStrip?(ar>=1.1?1.06:1.03):(ar>=1.1?1.26:ar>=.92?1.18:1.08))
      let dw=f.nw*base*zoom,dh=f.nh*base*zoom,left,top
      if(isInit){
        dh=ch*(isStrip?.78:.84);dw=dh*ar
        left=cw*.5-f.fx*dw;top=ch*(isStrip?.08:.05)
      }else{
        const targetY=.36
        left=cw*.5-f.fx*dw;top=ch*targetY-f.fy*dh
        left=Math.max(cw-dw-cw*.08,Math.min(cw*.08,left))
        top=Math.max(ch-dh,Math.min(ch*.04,top))
      }
      img.style.width=Math.round(dw)+'px'
      img.style.height=Math.round(dh)+'px'
      img.style.left=Math.round(left)+'px'
      img.style.top=Math.round(top)+'px'
    }
    if(img.complete&&img.naturalWidth)apply()
    else img.addEventListener('load',apply,{once:true})
    return apply
  }
  return {measure,centerSingle,layoutCell}
})()
function attribution(v){
  if(!drawsArt||!v.hasArt)return T('art.craneCredit')
  return 'ILLUST.  '+(v.by?.trim()||T('art.artistUnknown'))
}
const credit=v=>`<small data-credit="${v.key}">${esc(attribution(v))}</small>`
const versionInfo=v=>{
  const st=skinLabel(v)
  return [I18n.skinType(v.type),lineLabel(v)].filter(t=>t&&t!==st).map(esc).join(' · ')
}
const sourcesBtn=()=>`<button class="sources" data-sources>${esc(T('art.sources'))}</button>`
// A file may be damaged or removed after the preview server started.
document.addEventListener('error',e=>{
  if(!(e.target instanceof HTMLImageElement))return
  const src=e.target.getAttribute('src')
  const m=/^(art|faces)\/([\w-]+)\.webp$/.exec(src)
  if(!m)return
  const op=byId.get(m[2]),v=m[1]==='art'?byKey.get(m[2]):op?.skins[0]
  if(!v)return
  if(m[1]==='faces')op.hasFace=false
  else {
    v.hasArt=false
    document.querySelectorAll(`[data-credit="${v.key}"]`).forEach(el=>el.textContent=attribution(v))
  }
  e.target.src=emblem(v)
},true)
function artButton(v,priority=false){
  const nm=opLabel(v),st=skinLabel(v)
  return `<button class="artOpen" data-enlarge="${v.key}" aria-label="${esc(T('single.enlargeAria',{name:nm,title:st}))}"><img src="${artUrl(v)}"${priority?' fetchpriority="high"':''} decoding="async" alt="${esc(T('single.artAlt',{name:nm,title:st}))}"><span class="square">${icon('zoom')}</span></button>`
}
function plate(v,label,picker=true){
  const [night,far,sky,horizon,light]=v.p.slice().sort((a,b)=>a.l[0]-b.l[0]).map(t=>t.hex)
  const nm=opLabel(v),sub=opSubLabel(v)||v.no,st=skinLabel(v)
  const sizeClass=I18n.nameScale(nm)
  const skinCount=activeSkinsOf(v.owner).length||v.owner.skins.length
  return `<div class="stage" style="--glow:${v.tint};--night:${night};--far:${far};--sky:${sky};--horizon:${horizon};--sun:${light}">
   <div class="sunset" aria-hidden="true"></div>${artButton(v,true)}
   <div class="overline">${label}</div>
   <div class="opname"><h2 class="${sizeClass}">${I18n.nameHtml(nm,esc)}</h2><div class="eng">${esc(sub)}</div><b>${esc(st)}</b></div>
   ${credit(v)}${picker?`<button class="outfit" data-outfit="${v.key}">${esc(skinCount>1?T('single.switchOutfit'):T('single.viewOutfit'))} ›</button>`:''}
   </div>`
}
// Always use match().colors for the photo correspondence. Some pictures have
// fewer than five colours. Keep the remaining targets available for copying.
function pairedTargets(r){
  return r.colors.concat(r.op.p.filter(t=>!r.colors.includes(t)))
}
function pairButton(t,i){
  return `<button style="--c:${t.hex};--ink:${P.ink(t.hex)}" data-pair="${i}" aria-label="${esc(T('photo.viewPairAria',{hex:t.hex}))}">${t.hex}</button>`
}
const hintHexes=['#171A23','#685C7D','#545965','#99A4AF','#F8F5EC','#FABE74','#FFC27B','#FFF2C2','#F8CD43','#B86B43','#572F25','#E46448','#BA293C','#79394E','#F8ADBC','#9C67AB','#302234','#4B459F','#192941','#316BAD','#8DC9F5','#75E5E5','#219B9D','#16483A','#4EA64A','#B8D978']
const colourHints=hintHexes.map((hex,i)=>({l:P.fromHex(hex),i}))
const hintFor=t=>I18n.hintAt(colourHints.reduce((a,b)=>P.distance(t.l,b.l)<P.distance(t.l,a.l)?b:a).i)
const areaText=t=>t.area<.01?T('color.under1'):Math.floor(t.area*1000)/10+'%'
function highlightPair(index){
  for(const b of $('single').querySelectorAll('[data-pair]'))b.classList.toggle('on',b.dataset.pair===index)
}
for(const type of ['pointerover','focusin'])$('single').addEventListener(type,e=>{
  const b=e.target.closest('[data-pair]')
  if(b)highlightPair(b.dataset.pair)
})
for(const type of ['pointerout','focusout'])$('single').addEventListener(type,()=>{
  if(!$('dialog').open)highlightPair()
})
function colourDetail(i){
  const r=results[selected],t=current.p[i],target=pairedTargets(r)[i]
  if(!target)return
  highlightPair(String(i))
  const cell=(x,name)=>`<button style="background:${x.hex};color:${P.ink(x.hex)}" data-hex="${x.hex}">${esc(name)} · ${esc(hintFor(x).name)}<strong>${x.hex}</strong>${esc(T('color.copyLabel',{label:name}))}</button>`
  modal(T('color.detailTitle'),`<p>${esc(opLabel(r.op))} · ${esc(skinLabel(r.op))}</p>
    <div class="colourDetail">${t?cell(t,T('color.photo')):`<p>${esc(T('color.noPair'))}</p>`}${cell(target,T('color.target'))}</div>
    <p>${t?esc(T('color.areaDiff',{area:areaText(t),diff:metric(P.distance(t.l,target.l),rules.singleDistance)})):''}</p>
    <p class="smallprint">${esc(T('color.approxNote'))}</p>
    <div class="actions"><button class="btn light" data-back>${esc(T('single.backResult'))}</button><button id="fullCompare" class="btn primary">${esc(T('color.compareAll'))}</button></div>`)
  $('fullCompare').onclick=()=>compare(i)
}
$('single').addEventListener('click',e=>{
  const b=e.target.closest('[data-pair]')
  if(b)colourDetail(+b.dataset.pair)
})
// Keep a near miss from looking as though it passed after rounding.
function metric(value,limit,places=1){
  const shown=value.toFixed(places)
  return value>limit && Number(shown)<=limit?'>'+limit:shown
}
function compare(index){
  const r=results[selected],v=r.op
  modal(T('color.compareTitle'),`<p>${esc(opLabel(v))} · ${esc(skinLabel(v))}</p>
    <div class="pair"><span>${esc(T('color.colPhoto'))}</span><span>${esc(T('color.colArt'))}</span><span>${esc(T('color.colDiff'))}</span></div>${current.p.map((t,i)=>`<div class="pair ${index===i?'chosen':''}">${swatch(t,'sampleColor')}${swatch(r.colors[i],'sampleColor')}<b>${metric(P.distance(t.l,r.colors[i].l),rules.singleDistance)}</b></div>`).join('')}
    <div class="note"><b>${esc(T('color.costRank',{cost:metric(r.cost,rules.limit,2),rank:selected+1}))}</b>${esc(T('color.costNote'))}</div>
    <details><summary>${esc(T('color.ruleSummary'))}</summary><p>${!current.userPhoto?T('color.ruleSample'):!(outcome?.earned&&outcome.members.some(m=>m.r===r))?T('color.ruleManual'):T('color.rulePassed',{n:outcome.members.find(m=>m.r===r)?.count??outcome.count})}${singleRule()}</p></details>
    <button class="btn primary full" data-back>${esc(T('single.backResult'))}</button>`)
}
function display(){
  if(!results.length)return
  const r=results[selected],v=r.op,best=selected===0
  const matched=outcome?.earned?outcome.members.find(m=>m.r===r):null
  const met=Boolean(matched),isMulti=outcome?.earned&&outcome.members.length>=2
  const tier=isMulti?Encounter.tier(outcome.members.length):null
  const label=!met&&!best?T('single.labelCompare'):!current.userPhoto?T('single.labelSample'):met?(matched.grade==='high'?T('single.labelHigh'):T('single.labelMet')):T('single.labelNotMet')
  const tips={sparse:T('single.tipSparse'),few:T('single.tipFew',{n:outcome.count}),hue:T('single.tipHue'),far:T('single.tipFar',{cost:metric(r.cost,rules.limit,2),limit:rules.limit})}
  $('response').hidden=false
  $('response').classList.toggle('met',met)
  const metTitle=isMulti?T('single.metMulti',{tier:tier.title,n:outcome.members.length}):T('single.metSingle')
  $('response').innerHTML=met&&!outcome.saved?esc(T('single.saveFailed')):met?`<strong>${esc(metTitle)}</strong><button class="recordLink" data-details="${v.key}">${esc(T('single.viewRecord'))}</button>`:
    !best?esc(T('single.compareOnly')):current.userPhoto?`<strong>${esc(T('single.labelNotMet'))}</strong>${esc(tips[outcome.grade])}`:esc(T('single.sampleHint'))
  $('result').innerHTML=plate(v,label)+
    `<div class="colors" aria-label="${esc(T('single.opColorsAria'))}">${pairedTargets(r).map(pairButton).join('')}</div>`
  PortraitFocus.centerSingle($('result').querySelector('.artOpen img'),v)
  $('sampleResult').textContent=T('single.sampleMatch',{name:opLabel(tops[0].op),title:skinLabel(tops[0].op)})
  const scroll=lineup.length>3
  $('ranking').innerHTML=(scroll?`<div class="rankHead"><span>${esc(T('single.rankMultiHead',{tier:tier.title,n:outcome.members.length}))}</span><div class="rankArrows"><button type="button" id="rankPrev" aria-label="${esc(T('single.rankPrevAria'))}">‹</button><button type="button" id="rankNext" aria-label="${esc(T('single.rankNextAria'))}">›</button></div></div>`:'')+
    `<div class="ranks${scroll?' scrollable':''}">${lineup.map((item,i)=>{
      const x=item.r,q=x.op,qName=opLabel(q),qTitle=skinLabel(q)
      const tag=item.kind==='best'?T('single.tagBest'):item.kind==='co'?T('single.tagCo'):T('single.tagNear',{n:i+1})
      const sc=I18n.nameScale(qName)
      return `<button class="rank${item.kind==='co'?' coMatch':''}" data-r="${x.rank}" aria-pressed="${r===x}" title="${esc(qName+' · '+qTitle)}"><img decoding="async" src="${q.owner.hasFace?face(q.owner):emblem(q)}" alt=""><span class="rankName"><small>${esc(tag)}</small><b class="${sc}">${I18n.nameHtml(qName,esc)}</b></span></button>`
    }).join('')}</div>`
  const listEl=$('ranking').querySelector('.ranks')
  if(scroll){
    const step=()=>Math.max(160,Math.round(listEl.clientWidth*.7))
    $('rankPrev').onclick=()=>listEl.scrollBy?.({left:-step(),behavior:'smooth'})
    $('rankNext').onclick=()=>listEl.scrollBy?.({left:step(),behavior:'smooth'})
    const curBtn=listEl.querySelector('[aria-pressed=true]')
    if(curBtn&&curBtn.scrollIntoView)curBtn.scrollIntoView({block:'nearest',inline:'nearest'})
  }
  $('ranking').querySelectorAll('[data-r]').forEach(b=>b.onclick=()=>{
    selected=+b.dataset.r;display()
    $('ranking').querySelector('[aria-pressed=true]')?.focus({preventScroll:true})
  })
  $('seek').onclick=()=>{goal=v;go('walk')}
  $('compare').onclick=()=>compare()
  if($('singleChallenge'))$('singleChallenge').onclick=()=>challengeCard(v)
  $('singleActions').hidden=false
  $('save').disabled=false
  $('save').onclick=()=>poster(false)
  renderChallengeBanner()
}
function chooseOutfit(v){
  const vis=activeSkinsOf(v.owner),skins=vis.includes(v)?vis:vis.length?vis.concat(v):v.owner.skins
  modal(T('single.chooseOutfitTitle',{name:opLabel(v)}),plate(v,T('single.currentPreview'),false)+
    `<div class="colors">${v.p.map(t=>swatch(t)).join('')}</div>
     <div class="choices">${skins.map(s=>`<button data-choice="${s.key}" aria-pressed="${s===v}"><img loading="lazy" decoding="async" src="${artUrl(s)}" alt=""><b>${esc(skinLabel(s))}</b><small>${esc(seen.has(s.key)?T('archive.filterMet'):T('archive.filterNew'))}</small></button>`).join('')}</div>
     <p class="smallprint">${esc(T('single.chooseOutfitNote'))}</p>
     <div class="actions"><button class="btn light" id="useMatch">${esc(T('single.useMatch'))}</button><button class="btn primary" id="useWalk">${esc(T('single.useWalk'))}</button></div>`)
  for(const b of $('body').querySelectorAll('[data-choice]'))b.onclick=()=>chooseOutfit(byKey.get(b.dataset.choice))
  const active=$('body').querySelector('[aria-pressed=true]')
  active.parentElement.scrollLeft=active.offsetLeft-(active.parentElement.clientWidth-active.offsetWidth)/2
  active.focus({preventScroll:true})
  $('useMatch').onclick=()=>{
    const i=results.findIndex(x=>x.op===v)
    if(i<0){say(T('photo.selectFirst'));return}
    $('dialog').close();selected=i;display();go('single');$('matches').scrollIntoView({block:'nearest'})
  }
  $('useWalk').onclick=()=>{$('dialog').close();goal=v;go('walk')}
}
document.addEventListener('click',e=>{
  if(e.target.closest('[data-back]')){closeFinder();$('dialog').close()}
  if(e.target.closest('[data-sources]'))modal(T('modal.sourcesTitle'),buildSourceInfo())
  const d=e.target.closest('[data-details]'),a=e.target.closest('[data-enlarge]'),s=e.target.closest('[data-outfit]')
  if(s)chooseOutfit(byKey.get(s.dataset.outfit))
  if(d)openDetail(byKey.get(d.dataset.details))
  if(a){
    const v=byKey.get(a.dataset.enlarge),fromPicker=!!a.closest('#body'),nm=opLabel(v),st=skinLabel(v)
    modal(nm+' · '+st,`<div class="enlarged"><img alt="${esc(T('single.artBigAlt',{name:nm,title:st}))}" src="${artUrl(v)}"></div><p class="byline">${versionInfo(v)} ${credit(v)} ${sourcesBtn()}</p>
      <div class="colors">${v.p.map(t=>swatch(t)).join('')}</div>
      <div class="actions">${fromPicker?'':'<button class="btn light" data-outfit="'+v.key+'">'+esc(T('single.switchOutfit'))+'</button>'}<button class="btn primary" ${fromPicker?'data-outfit="'+v.key+'"':'data-back'}>${esc(fromPicker?T('single.backOutfit'):T('single.backResult'))}</button></div>`)
    mountArtView(v)
  }
})
$('hide').onclick=()=>Profile.toggle('pins')
let albumTitle='',mediaEpoch=0,draftTimer=null,draftSavedCount=0,draftRestoredPending=0,draftQuotaWarn=false
const draftLib=()=>LOCAL_MODE?'local':'demo'
const draftOwner=()=>typeof Profile!=='undefined'&&Profile.owner?Profile.owner:'guest'
const hasDrafts=()=>typeof WalkDrafts!=='undefined'&&WalkDrafts.supported()
function renderDraftStatus(){
  const el=$('draftStatus')
  if(!el)return
  if(isDemo||!collection.length||!hasDrafts()){el.hidden=true;el.textContent='';return}
  el.hidden=false
  el.dataset.tone=draftQuotaWarn?'warn':'ok'
  el.textContent=draftQuotaWarn?T('walk.draftQuota'):T('walk.draftSaved',{n:draftSavedCount||collection.length})
}
function persistWalkDraft(immediate=false){
  clearTimeout(draftTimer)
  if(!hasDrafts())return
  if(isDemo||!collection.length){
    draftSavedCount=0;draftQuotaWarn=false;renderDraftStatus()
    WalkDrafts.clear(draftLib(),draftOwner())
    return
  }
  const owner=draftOwner(),lib=draftLib(),epoch=mediaEpoch
  const run=async()=>{
    if(epoch!==mediaEpoch||isDemo||!collection.length)return
    const res=await WalkDrafts.save(lib,owner,goal?.key||'',albumTitle,collection)
    if(epoch!==mediaEpoch)return
    draftQuotaWarn=res.reason==='quota'
    draftSavedCount=res.ok?res.count:0
    renderDraftStatus()
  }
  if(immediate)run()
  else draftTimer=setTimeout(run,250)
}
async function restoreWalkDraft(){
  if(!hasDrafts()||busy||isDemo||collection.length)return
  const epoch=mediaEpoch,owner=draftOwner(),lib=draftLib()
  const rec=await WalkDrafts.load(lib,owner)
  if(!rec||epoch!==mediaEpoch||busy||isDemo||collection.length)return
  const decoded=[]
  for(const item of rec.photos){
    try{
      const pic=await imageFrom(item.url)
      if(epoch!==mediaEpoch)return
      const p=item.p.map(t=>({...t,l:t.l||P.fromHex(t.hex)}))
      decoded.push({id:item.id,url:item.url,w:item.w,h:item.h,pixels:item.pixels,p,userPhoto:true,title:'',sampleId:'',pic})
    }catch{}
  }
  if(!decoded.length||epoch!==mediaEpoch||collection.length)return
  const savedGoal=rec.goalKey?byKey.get(rec.goalKey):null
  if(savedGoal&&!I18n.isSkinHidden(savedGoal))goal=savedGoal
  albumTitle=rec.title||''
  if($('albumName'))$('albumName').textContent=albumTitle||T('caption.addTitle')
  collection=decoded;isDemo=false;draftSavedCount=decoded.length;draftQuotaWarn=false
  drawHunt([],undefined)
  if(hunt)say(T('walk.draftRestored',{n:decoded.length}))
  else draftRestoredPending=decoded.length
}
// Photos and drafts belong to the current page identity, never to a merged book.
function resetProfileMedia(opts={}){
  if($('reveal').open)Reveal.clear()
  closeFinder()
  clearTimeout(draftTimer)
  mediaEpoch++
  if(opts&&opts.clearOwner&&hasDrafts())WalkDrafts.clear(draftLib(),opts.clearOwner)
  if($('dialog').open)$('dialog').close()
  current=null;results=[];tops=[];lineup=[];selected=0;outcome=null;challengeTarget=null;activeChallengeModal=null
  $('photo').removeAttribute('src')
  for(const id of ['cap','picked','pins','result','response','ranking'])$(id).textContent=''
  $('response').hidden=true
  show(samples[0]) // also invalidates any single photo that is still decoding
  albumTitle='';$('albumName').textContent=T('caption.addTitle')
  collection=[];isDemo=false;resonantGoals.clear();draftSavedCount=0;draftRestoredPending=0;draftQuotaWarn=false
  $('sampleTitle').textContent=$('sampleResult').textContent=''
  $('singleActions').hidden=true
  $('save').disabled=true
  drawHunt()
  Promise.resolve().then(()=>restoreWalkDraft())
}
function editTitle(multi){
  if(!multi&&!current)return
  modal(multi?T('caption.walkTitle'):T('caption.photoTitle'),`<p>${esc(T('caption.hint'))}</p><form id="captionForm"><input id="entry" aria-label="${esc(T('caption.aria'))}" maxlength="18" placeholder="${esc(T('caption.placeholder'))}"><button class="btn black full">${esc(T('caption.done'))}</button></form>`)
  $('entry').value=multi?albumTitle:currentTitle()
  $('entry').focus()
  $('captionForm').onsubmit=e=>{
    e.preventDefault()
    const text=$('entry').value.trim()
    if(multi){albumTitle=text;persistWalkDraft(true)}
    else current={...current,title:text,customTitle:Boolean(text)} // never edit a shared, cached example
    if(!multi&&!current.userPhoto)$('sampleTitle').textContent=text||T('caption.addTitle')
    $(multi?'albumName':'cap').textContent=text||(multi?T('caption.addTitle'):T('photo.myPhoto'))
    $('dialog').close()
  }
}
$('editSample').onclick=$('caption').onclick=()=>editTitle(false)
$('huntCaption').onclick=()=>editTitle(true)
let routedHash, page='single',detailFrom='archive',archiveY=0,job='全部',lastVariant=new Map(),activeVariant,hasRendered=false
const order=FEATURED
const orderRank=new Map(order.map((n,i)=>[n,i]))
const ordered=[...data]
let archiveDirty=true
function sortOrdered(){
  const loc=I18n.META[I18n.lang].dateLocale
  const cmp=typeof Intl!=='undefined'&&Intl.Collator?new Intl.Collator(loc).compare:(a,b)=>a.localeCompare(b,loc)
  ordered.sort((a,b)=>{
    const ra=orderRank.get(a.n)??100,rb=orderRank.get(b.n)??100
    return ra-rb||cmp(opLabel(a),opLabel(b))
  })
}
function ensureArchiveIndex(){
  if(!archiveDirty)return
  archiveDirty=false
  rebuildIndex()
  sortOrdered()
}
// A view of the active save only. Never infer an encounter from a visited card.
let historyFilter='all',archiveOwner,seen=new Map(),multiEvents=[]
const hasResonance=v=>Boolean(seen.get(v.key)?.[4]&4)
const hasMulti=v=>Boolean(seen.get(v.key)?.[4]&8)
function updateArchive(rows,owner,events=[]){
  const switched=archiveOwner!==undefined&&archiveOwner!==owner
  archiveOwner=owner
  const next=new Map()
  for(const r of rows)if(byKey.get(r[1])?.owner.id===r[0])next.set(r[1],r)
  const eventsChanged=JSON.stringify(events)!==JSON.stringify(multiEvents)
  if(!switched&&!eventsChanged&&next.size===seen.size&&[...next].every(([key,r])=>{
    const old=seen.get(key)
    return old&&r[2]===old[2]&&r[3]===old[3]&&r[4]===old[4]
  }))return
  seen=next
  multiEvents=Array.isArray(events)?events.map(e=>[e[0],e[1],e[2].slice()]):[]
  hasRendered=false
  if(switched){
    job='全部';historyFilter='all';$('search').value='';archiveY=0
    lastVariant.clear()
  }
  if(page==='archive'){
    const active=document.activeElement?.dataset?.details
    setJob(job)
    if(active){
      const buttons=[...$('oplist').querySelectorAll('[data-details]')]
      const match=buttons.find(b=>byKey.get(b.dataset.details)?.owner===byKey.get(active)?.owner)
      ;(match||$('search')).focus({preventScroll:true})
    }
  }else if(page==='detail'&&activeVariant)refreshDetail(activeVariant)
}
function archiveStats(){
  const visRows=[...seen.values()].filter(r=>{const v=byKey.get(r[1]);return v&&v.owner.id===r[0]&&!I18n.isSkinHidden(v)})
  const stats=Progress.stats(visRows)
  const opsN=activeOps().length,skinsN=activeVariants().length
  const groups=[[T('archive.statOps'),stats.people,opsN],[T('archive.statSkins'),stats.versions,skinsN],[T('archive.statWalk'),stats.walk,skinsN]]
  $('archiveStats').innerHTML=groups.map(([name,n,total])=>
    `<div><span>${esc(name)}</span><strong>${n}<small> / ${total}</small></strong><div aria-hidden="true"><b style="width:${100*n/Math.max(total,1)}%"></b></div></div>`).join('')
}
function resetArchive(){
  historyFilter='all';$('search').value='';setJob('全部')
  $('search').focus({preventScroll:true})
}
function list(){
  ensureArchiveIndex()
  const q=$('search').value.trim().toLowerCase()
  const cards=[]
  let total=0
  for(const o of ordered){
    if(I18n.isOpHidden(o.id))continue
    if(!o.index.includes(q))continue
    const visSkins=activeSkinsOf(o)
    if(!visSkins.length)continue
    const options=job==='全部'?visSkins:visSkins.filter(v=>v.job===job)
    if(!options.length)continue
    const count=visSkins.filter(s=>seen.has(s.key)).length
    const full=count===visSkins.length,walk=visSkins.some(hasResonance),multi=visSkins.some(hasMulti)
    if((historyFilter==='met'&&!count)||(historyFilter==='new'&&count)||
      (historyFilter==='full'&&!full)||(historyFilter==='walk'&&!walk)||
      (historyFilter==='multi'&&!multi))continue
    total+=visSkins.length
    const remembered=lastVariant.get(o.id)
    const preferred=s=>historyFilter==='walk'?hasResonance(s):historyFilter==='multi'?hasMulti(s):seen.has(s.key)
    const v=(q&&options.find(s=>s.title.toLowerCase().includes(q)||skinLabel(s).toLowerCase().includes(q)))||
      (options.includes(remembered)&&(historyFilter==='all'||preferred(remembered))&&remembered)||
      options.find(preferred)||options[0]
    const state=full?'full':count?'met':'new'
    const label=full?T('archive.filterFull'):count?T('archive.filterMet'):T('archive.filterNew')
    const oName=opLabel(o),sc=I18n.nameScale(oName)
    cards.push(`<button class="archiveCard" data-state="${state}" data-details="${v.key}" title="${esc(T('archive.cardTitle',{name:oName}))}">
      <span class="portrait"><img loading="lazy" decoding="async" src="${o.hasFace?face(o):emblem(v)}" alt="">${walk?`<span class="resonance">${esc(T('archive.filterWalk'))}</span>`:''}${multi?`<span class="multiBadge">${esc(T('archive.badgeMulti'))}</span>`:''}</span>
      <span class="cardName"><b class="${sc}">${I18n.nameHtml(oName,esc)}</b><small>${esc(jobLabel(v.job))}</small></span>
      <span class="cardStatus"><span>${esc(label)}</span><b aria-label="${esc(T('archive.cardAria',{count,total:visSkins.length}))}">${count} / ${visSkins.length}</b></span>${mini(v.p)}
    </button>`)
  }
  $('archiveCount').textContent=T('archive.countLine',{edition:editionLabel(),ops:cards.length,skins:total})
  $('oplist').classList.toggle('compactDemo',!LOCAL_MODE&&data.length===8)
  $('oplist').innerHTML=cards.join('')||`<div class="nothing">${esc(T('archive.empty'))}<button id="resetList">${esc(T('archive.clearFilters'))}</button></div>`
  if($('resetList'))$('resetList').onclick=resetArchive
  for(const b of $('encounterFilters').querySelectorAll('[data-status]'))b.setAttribute('aria-pressed',b.dataset.status===historyFilter)
  $('clearFilters').disabled=job==='全部'&&historyFilter==='all'&&!$('search').value
  hasRendered=true
}
function renderJobFilters(){
  $('filters').innerHTML=['全部','先锋','近卫','重装','狙击','术师','医疗','辅助','特种'].map(t=>`<button data-job="${t}">${esc(t==='全部'?T('archive.allJobs'):jobLabel(t))}</button>`).join('')
}
function setJob(next){
  job=next
  if(!$('filters').children.length)renderJobFilters()
  for(const b of $('filters').querySelectorAll('[data-job]'))b.setAttribute('aria-pressed',b.dataset.job===job)
  if(job==='全部')$('filters').scrollLeft=0
  archiveStats()
  list()
}
$('filters').onclick=e=>{const b=e.target.closest('[data-job]');if(b)setJob(b.dataset.job)}
$('encounterFilters').onclick=e=>{
  const b=e.target.closest('[data-status]')
  if(b){historyFilter=b.dataset.status;list()}
}
$('clearFilters').onclick=resetArchive
$('search').oninput=list
function detailSkinsOf(v){
  const vis=activeSkinsOf(v.owner)
  if(!vis.length)return [v]
  return vis.includes(v)?vis:vis.concat(v)
}
function refreshDetail(v){
  const skins=detailSkinsOf(v)
  $('skinTotal').textContent=T('detail.skinTotal',{count:skins.filter(s=>seen.has(s.key)).length,total:skins.length})
  for(const b of $('versions').querySelectorAll('[data-skin]')){
    const r=seen.get(b.dataset.skin)
    b.dataset.found=r?'yes':'no'
    b.querySelector('small').textContent=!r?T('archive.filterNew'):r[4]&4?T('archive.filterWalk'):r[4]&8?T('archive.filterMulti'):T('archive.filterMet')
  }
  const r=seen.get(v.key),el=$('versionRecord'),mh=$('multiHistory')
  el.dataset.found=r?'yes':'no'
  if(!r){
    el.textContent=T('detail.notMetYet')
    if(mh){mh.hidden=true;mh.innerHTML=''}
    return
  }
  const date=t=>I18n.date(t,true)
  const tags=[T('archive.filterMet'),r[4]&2?T('single.labelHigh'):'',r[4]&4?T('archive.filterWalk'):'',r[4]&8?T('archive.filterMulti'):''].filter(Boolean)
  el.innerHTML=tags.map(t=>`<b>${esc(t)}</b>`).join('')+`<span>${esc(T('detail.first'))} ${date(r[2])}</span><span>${esc(T('detail.recent'))} ${date(r[3])}</span>`
  if(mh){
    const related=multiEvents.filter(e=>e[2].includes(v.key))
    mh.hidden=!related.length
    mh.innerHTML=related.length?`<div class="multiLogHead">${esc(T('detail.multiLogHead',{n:related.length}))}</div>`+
      related.map(([at,total,keys])=>{
        const t=Encounter.tier(total),others=keys.filter(k=>k!==v.key)
        const links=others.map(k=>{
          const m=byKey.get(k)
          return m?`<button type="button" class="companionLink" data-details="${m.key}">${esc(opLabel(m))} · ${esc(skinLabel(m))}</button>`:''
        }).filter(Boolean)
        const extra=Math.max(0,total-1-links.length)
        return `<div class="multiLogRow"><span class="multiLogMeta">${date(at)} · <b>${esc(t.title)}</b>${total>=4?esc(T('detail.multiTotal',{n:total})):''}</span><div class="multiLogPeers"><span>${esc(T('detail.peers'))}</span>${links.join('')}${extra?`<small>${esc(T('detail.morePeers',{n:extra}))}</small>`:''}</div></div>`
      }).join(''):''
  }
}
function openDetail(v){
  if(page==='archive')archiveY=scrollY
  detailFrom=page
  go('op/'+v.key)
}
function colorWeight(t){
  const label=t.accent===undefined?'':`<small>${esc(t.accent?T('detail.accent'):T('detail.main'))}</small>`
  const pct=t.w<.02?(t.w*100).toFixed(1):Math.round(t.w*100)
  return `<span>${label}${pct}%</span>`
}
function drawDetail(v){
  const o=v.owner,oName=opLabel(o),sub=opSubLabel(o),st=skinLabel(v),skins=detailSkinsOf(v)
  activeVariant=v;lastVariant.set(o.id,v);hasRendered=false
  const previous=$('versions')?.scrollLeft||0
  const expanded=$('versions')?.classList.contains('expanded') && $('versions')?.dataset.owner===o.id
  const fromName=({single:T('nav.one'),walk:T('nav.many'),archive:T('nav.library')})[detailFrom]
  $('detail').innerHTML=`<div class="detailHead"><button id="return" class="soft">${icon('close')}${esc(T('detail.returnTo',{page:fromName}))}</button><span>OPERATOR FILE　/　${esc(o.no)}</span></div>
    <div class="fileGrid">
      <div class="artBoard" style="--glow:${v.tint}"><div class="typeBg" aria-hidden="true">${esc(o.no)}</div>${artButton(v)}<span class="artIndex">${skins.indexOf(v)+1} / ${skins.length}</span></div>
      <div class="sheet">
        <div>${idTag(v)}<h1 class="${I18n.nameScale(oName)}">${I18n.nameHtml(oName,esc)}</h1>${sub?`<div class="eng">${esc(sub)}</div>`:''}</div>
        <div class="versionBlock"><div class="row"><h3>${esc(T('single.switchOutfit'))}<small id="skinTotal"></small></h3>${skins.length>4?'<button id="expandList" aria-expanded="'+Boolean(expanded)+'">'+esc((expanded?T('detail.collapse'):T('detail.expand'))+' · '+T('detail.skinsUnit',{n:skins.length}))+'</button>':''}</div>
          <div id="versions" data-owner="${o.id}" class="${expanded?'expanded':''}">${skins.map(s=>`<button data-skin="${s.key}" aria-pressed="${s===v}" title="${esc(skinLabel(s))}"><img loading="lazy" decoding="async" src="${artUrl(s)}" alt=""><span>${esc(skinLabel(s))}</span><small></small></button>`).join('')}</div>
        </div>
        <div><h2>${esc(st)}</h2><p class="credit">${versionInfo(v)} ${credit(v)} ${sourcesBtn()}</p><div id="versionRecord"></div><div id="multiHistory" hidden></div></div>
        <div class="colorsBlock"><div class="row"><h3>${esc(T('detail.paletteTitle'))}</h3><small>${esc(T('detail.clickCopyHex'))}</small></div>
          <div class="colors">${v.p.map(t=>swatch(t)).join('')}</div><div class="weights">${v.p.map(colorWeight).join('')}</div></div>
        <div class="actions"><button id="pickMatch" class="btn light">${icon('compare')}${esc(T('detail.comparePhoto'))}</button><button id="pickPocket" class="btn light">${icon('card')}${esc(T('detail.pocketCard'))}</button><button id="pickChallenge" class="btn light">${icon('share')}${esc(T('challenge.btn'))}</button><button id="pickWalk" class="btn primary">${icon('focus')}${esc(T('detail.walkWith'))}</button></div>
      </div>
    </div>`
  refreshDetail(v)
  PortraitFocus.centerSingle($('detail').querySelector('.artBoard .artOpen img'),v)
  const box=$('versions'),focus=box.querySelector('[aria-pressed=true]')
  if($('expandList'))$('expandList').onclick=()=>{
    const open=box.classList.toggle('expanded')
    $('expandList').setAttribute('aria-expanded',open)
    $('expandList').textContent=(open?T('detail.collapse'):T('detail.expand'))+' · '+T('detail.skinsUnit',{n:skins.length})
    if(!open)box.scrollLeft=focus.offsetLeft-box.clientWidth/2+focus.clientWidth/2
  }
  if(expanded)box.scrollTop=Math.max(0,focus.offsetTop+focus.offsetHeight-box.clientHeight+5)
  box.scrollLeft=previous
  if(focus.offsetLeft<box.scrollLeft||focus.offsetLeft+focus.clientWidth>box.scrollLeft+box.clientWidth)box.scrollLeft=focus.offsetLeft-box.clientWidth/2+focus.clientWidth/2
  box.onclick=e=>{
    const b=e.target.closest('[data-skin]')
    if(!b)return
    const s=byKey.get(b.dataset.skin)
    history.replaceState(history.state,'','#op/'+s.key)
    routedHash=location.hash
    drawDetail(s)
    $('versions').querySelector('[aria-pressed=true]').focus({preventScroll:true})
  }
  $('return').onclick=()=>go(detailFrom)
  $('pickPocket').onclick=()=>pocketCard(v)
  if($('pickChallenge'))$('pickChallenge').onclick=()=>challengeCard(v)
  $('pickWalk').onclick=()=>{goal=v;if(!isDemo&&collection.length)persistWalkDraft();go('walk')}
  $('pickMatch').onclick=()=>{
    const i=results.findIndex(r=>r.op===v)
    if(i===-1){say(T('photo.selectFirst'));return}
    selected=i;display();go('single')
    if(innerWidth<825)$('result').scrollIntoView({block:'nearest'})
  }
}
function renderChallengeBanner(){
  const el=$('challengeBanner')
  if(!el)return
  if(!challengeTarget||page!=='single'){el.hidden=true;el.innerHTML='';return}
  const v=challengeTarget,nm=opLabel(v),st=skinLabel(v)
  const hit=Boolean(current?.userPhoto&&outcome?.earned&&outcome.members.some(m=>m.r.op.key===v.key))
  const rIdx=current?.userPhoto?results.findIndex(x=>x.op.key===v.key):-1
  const rankRes=rIdx>=0?results[rIdx]:null
  const statusLine=hit?T('challenge.bannerWon',{name:nm,title:st}):
    rankRes?T('challenge.bannerTry',{cost:metric(rankRes.cost,rules.limit,2),rank:rIdx+1}):
    T('challenge.bannerReady',{name:nm,title:st})
  el.hidden=false
  el.classList.toggle('won',hit)
  el.innerHTML=`<img src="${v.owner.hasFace?face(v.owner):emblem(v)}" alt="">
    <div class="cbInfo">
      <div class="cbHead"><b>${esc(T('challenge.bannerTag'))}</b><span>${esc(nm)} · ${esc(st)}</span>${mini(v.p)}</div>
      <p>${esc(statusLine)}</p>
    </div>
    <div class="cbBtns">
      ${rankRes&&!hit?`<button type="button" id="challengeCompare" class="btn light">${esc(T('challenge.bannerCompare'))}</button>`:''}
      <button type="button" id="challengePickPhoto" class="btn primary">${icon('camera')}${esc(T('challenge.bannerPick'))}</button>
      <button type="button" id="challengeDismiss" class="soft" aria-label="${esc(T('modal.closeAria'))}">${icon('close')}</button>
    </div>`
  $('challengePickPhoto').onclick=()=>$('file').click()
  $('challengeDismiss').onclick=()=>{challengeTarget=null;renderChallengeBanner()}
  if($('challengeCompare'))$('challengeCompare').onclick=()=>{selected=rIdx;display();compare()}
}
function openChallengeLanding(v){
  activeChallengeModal=v
  const nm=opLabel(v),st=skinLabel(v),hiddenInServer=I18n.isSkinHidden(v)
  modal(T('challenge.landingTitle'),`<div class="challengeLandingBody">
    <p class="challengeEyebrow">// ${esc(T('challenge.canvasHead'))}</p>
    ${plate(v,T('challenge.targetTag'),false)}
    <p class="challengeLead">${esc(T('challenge.landingLead',{name:nm,title:st}))}</p>
    <div class="colors">${v.p.map(t=>swatch(t)).join('')}</div>
    <div class="challengeCues">${v.p.map(t=>`<span><i style="background:${t.hex}"></i>${esc(hintFor(t).name)}</span>`).join('')}</div>
    ${hiddenInServer?`<p class="note challengeServerNote">${esc(T('challenge.unreleasedNotice'))}</p>`:''}
    <div class="challengeActions">
      <button type="button" id="acceptChallengeSingle" class="btn primary full">${icon('camera')}${esc(T('challenge.acceptSingle'))}</button>
      <div class="actions">
        <button type="button" id="acceptChallengeWalk" class="btn light">${icon('layers')}${esc(T('challenge.acceptWalk'))}</button>
        <button type="button" id="acceptChallengeDetail" class="btn light">${icon('book')}${esc(T('challenge.acceptDetail'))}</button>
      </div>
    </div>
  </div>`)
  $('dialog').classList.add('challengeLanding')
  PortraitFocus.centerSingle($('body').querySelector('.artOpen img'),v)
  $('acceptChallengeSingle').onclick=()=>{
    challengeTarget=v
    clearChallengeHash()
    $('dialog').close()
    renderChallengeBanner()
  }
  $('acceptChallengeWalk').onclick=()=>{
    challengeTarget=null
    goal=v
    if(!isDemo&&collection.length)persistWalkDraft(true)
    $('dialog').classList.remove('challengeLanding')
    $('dialog').close()
    go('walk')
  }
  $('acceptChallengeDetail').onclick=()=>{
    $('dialog').classList.remove('challengeLanding')
    $('dialog').close()
    openDetail(v)
  }
}
function go(key,viaHistory=false){
  if(busy&&!viaHistory){say(T('photo.busyWait'));return}
  if($('reveal').open)Reveal.clear()
  if(key==='encounter')key='single'
  if(viaHistory&&location.hash==='#single')history.replaceState(history.state,'','#encounter')
  const challengeRaw=key.startsWith('challenge/')?key.slice(10):''
  const challengeOp=/^(?:demo_[0-9]{1,8}_[0-9]{1,8}|char_[0-9]{1,6}_[A-Za-z0-9_-]{1,80})$/.test(challengeRaw)?byKey.get(challengeRaw):null
  const variant=!challengeOp&&key.startsWith('op/')?byKey.get(key.slice(3)):null
  if(!variant&&!challengeOp&&!['single','walk','archive'].includes(key))key='single'
  const prior=page
  page=variant?'detail':challengeOp?'single':key;hunt=page==='walk'
  const hash=challengeOp?'#challenge/'+challengeOp.key:key==='single'?'#encounter':'#'+key
  if(!viaHistory&&location.hash!==hash)history.pushState({},'',hash)
  routedHash=location.hash
  for(const id of ['single','archive','detail','hunt'])$(id).hidden=id!==(hunt?'hunt':page)
  const active=variant?'archive':page
  for(const [id,mode]of Object.entries({one:'single',many:'walk',library:'archive'}))$(id).setAttribute('aria-pressed',active===mode)
  $('intro').hidden=!hunt&&page!=='single';$('file').multiple=hunt
  placePicker()
  if($('dialog').open)$('dialog').close()
  if(variant)drawDetail(variant)
  if(page==='archive'&&!hasRendered)setJob(job)
  if(hunt){
    drawHunt()
    if(draftRestoredPending){say(T('walk.draftRestored',{n:draftRestoredPending}));draftRestoredPending=0}
  }
  if(page==='single'){pinBounds();renderChallengeBanner()}
  if(challengeOp)openChallengeLanding(challengeOp)
  window.scrollTo(0,page==='archive'&&prior==='detail'&&detailFrom==='archive'?archiveY:0)
}
$('switch').onclick=$('library').onclick=()=>go('archive')
$('home').onclick=$('one').onclick=()=>go('single')
$('many').onclick=()=>go('walk')
function syncRoute(){
  if(location.hash!==routedHash)go(location.hash.slice(1)||'single',true)
}
window.addEventListener('popstate',syncRoute)
window.addEventListener('hashchange',syncRoute)

function offerDemo(node){
  node.insertAdjacentHTML('beforeend',`<button class="btn light full" id="tryWalk">${esc(T('walk.tryDemo'))}</button>`)
  $('tryWalk').disabled=busy
  $('tryWalk').onclick=loadDemo
}
async function loadDemo(){
  if(busy)return
  isDemo=true;resonantGoals.clear()
  $('summary').textContent=T('walk.loadingDemo')
  $('guidance').textContent=T('walk.canAddOwn')
  try{
    let imgs=await Promise.all(samples.map(s=>read(s,true)))
    if(isDemo){collection=imgs;drawHunt()}
  }catch{if(isDemo){isDemo=false;collection=[];drawHunt();say(T('walk.demoError'))}}
}
let lastGoal,walkStatus=''
function explainSlot(i){
  const t=goal.p[i],p=pairs[i],hint=hintFor(t),node=$('guidance')
  for(const b of $('tiles').children)b.setAttribute('aria-pressed',Number(b.dataset.slot)===i)
  const reason={flat:T('walk.reasonFlat'),distance:T('walk.reasonDistance'),area:p&&p.v.area<rules.walkArea?T('walk.reasonArea'):T('walk.reasonScattered'),sample:T('walk.reasonSample'), '':T('walk.reasonOk')}
  const tip={flat:T('walk.tipFlat'),area:T('walk.tipArea',{pct:rules.walkArea*100}),
    distance:T('walk.tipDistance',{limit:rules.walkDistance,subject:hint.subject}),sample:T('walk.tipSample'),'':T('walk.tipOk')}
  node.dataset.tone=p?(p.reason?'retry':'ok'):''
  node.innerHTML=`<div class="row"><b>${esc(hint.name)}　${t.hex}</b><span>${esc(p?reason[p.reason]:T('walk.pending'))}</span></div>
    ${p?`<div class="slotInfo"><button id="inspectPhoto" aria-label="${esc(T('walk.viewPhotoAria'))}"><img src="${p.img.url}" alt="${esc(T('walk.slotAlt',{n:i+1}))}"></button>
    <div>${esc(T('color.photo'))} ${swatch(p.v)}${esc(T('color.target'))} ${swatch(t)}</div></div>
    <div>${esc(T('color.areaDiff',{area:areaText(p.v),diff:metric(p.d,rules.walkDistance)}))}　·　${esc(tip[p.reason])}</div>`:
      `<div class="suggestion">${swatch(t)}<span>${esc(T('walk.needMore',{n:5-pairs.filter(Boolean).length}))}<br>${esc(T('walk.tryShoot',{subject:hint.subject}))}</span></div>`}`
  if(p)$('inspectPhoto').onclick=()=>viewPhoto(p.img)
  if(!collection.length)offerDemo(node)
}
function drawHunt(added=[],startedAs){
  const walk=Encounter.walk(collection,goal),previous=pairs
  const changed=i=>lastGoal===goal&&added.length&&previous[i]&&previous[i].img!==pairs[i]?.img
  pairs=walk.pairs
  // Repainting the album or trying a different target cannot award a new encounter.
  let failed=false
  if(!isDemo && walk.earned && pairs.some(p=>added.includes(p.img))){
    if(Reveal.earn(goal,'walk',startedAs))resonantGoals.add(goal.key)
    else failed=true
  }
  const resonant=!isDemo && walk.earned && resonantGoals.has(goal.key)
  const n=pairs.filter(Boolean).length
  walkStatus=isDemo?T('walk.statusDemo'):resonant?T('walk.statusResonant'):T('walk.statusRecord')
  $('target').innerHTML=plate(goal,resonant?T('walk.statusResonant'):T('walk.goalPlate'))
  PortraitFocus.centerSingle($('target').querySelector('.artOpen img'),goal)
  $('tiles').innerHTML=pairs.map((p,i)=>{
    const t=goal.p[i]
    const tag=changed(i)?T('walk.tagUpdated'):isDemo?T('walk.tagDemo'):p?.reason?T('walk.tagRetry'):'✓'
    return `<button class="tile" data-slot="${i}" aria-label="${esc(T('walk.tileAria',{n:i+1,hex:t.hex,tag:p?tag:T('walk.pending')}))}">
      <span class="tilephoto">${p?`<img src="${p.img.url}" style="object-position:${p.v.x*100}% ${p.v.y*100}%" alt=""><span class="signal ${changed(i)?'updated':p.reason?'retry':'passed'}">${esc(tag)}</span>`:icon('add')}</span>
      <span class="sampleColor" style="--c:${t.hex};--ink:${P.ink(t.hex)}">${t.hex}</span></button>`
  }).join('')
  lastGoal=goal
  $('summary').classList.toggle('met',resonant)
  $('summary').innerHTML=`<span>${esc(isDemo?T('walk.summaryDemo'):T('walk.summaryPaired'))} <b>${n}</b> / 5</span><span>${resonant?esc(T('walk.statusResonant'))+' · ':''}${esc(T('walk.summaryQualified'))} <b>${walk.count}</b> / 5</span>`
  const hint=$('guidance')
  hint.dataset.tone=resonant?'ok':''
  if(!n){
    hint.innerHTML=`<b>${esc(T('walk.startTitle'))}</b><p>${esc(T('walk.startBody'))}</p>`
    offerDemo(hint)
  }else if(isDemo){
    hint.innerHTML=`<b>${esc(T('walk.demoTitle'))}</b><p>${esc(T('walk.demoBody'))}</p>`
  }else if(failed){
    hint.textContent=T('single.saveFailed')
  }else if(resonant){
    hint.innerHTML=`<b>${esc(T('walk.statusResonant'))}</b><p>${esc(T('walk.resonantBody',{name:opLabel(goal),title:skinLabel(goal)}))}</p><button class="recordLink" data-details="${goal.key}">${esc(T('single.viewRecord'))}</button>`
  }else if(walk.earned){
    hint.textContent=T('walk.previewOnly')
  }else explainSlot(n<5?pairs.findIndex(p=>!p):pairs.findIndex(p=>p.reason))
  $('exportHunt').disabled=n!==5||busy
  $('exportHunt').className='btn '+(n===5?'primary':'light')
  $('traytitle').textContent=(isDemo?T('walk.trayDemo'):T('walk.trayOwn'))+'　'+collection.length+' / 20'
  $('clear').textContent=T('walk.clearPhotos')
  $('roll').closest('.tray').hidden=!collection.length
  $('roll').innerHTML=collection.map((p,i)=>`<button data-no="${i}" title="${esc(T('walk.removePhotoTitle',{n:i+1}))}"><img src="${p.url}" alt="${esc(T('walk.photoAlt',{n:i+1}))}"><i>${icon('close')}</i></button>`).join('')
  renderDraftStatus()
  if(hunt)placePicker()
}
$('tiles').onclick=e=>{
  const b=e.target.closest('[data-slot]')
  if(!b||busy)return
  explainSlot(+b.dataset.slot)
}
$('roll').onclick=e=>{let b=e.target.closest('[data-no]');if(!b||busy)return;collection.splice(+b.dataset.no,1);if(!collection.length){isDemo=false;resonantGoals.clear()}drawHunt();persistWalkDraft(true)}
$('clear').onclick=()=>{if(!busy){collection=[];isDemo=false;resonantGoals.clear();drawHunt();persistWalkDraft(true)}}
$('exportHunt').onclick=()=>poster(true)
if($('walkPocket'))$('walkPocket').onclick=()=>pocketCard(goal)
if($('walkChallenge'))$('walkChallenge').onclick=()=>challengeCard(goal)
function openColorFinder(){
  let stream=null,tick=null,lockedSlot=-1,closed=false
  const off=document.createElement('canvas'),offCtx=off.getContext('2d',{willReadFrequently:true})
  modal(T('finder.modalTitle'),`<div class="finderBox">
    <p class="smallprint finderPrivacy">${icon('lock')}<span>${esc(T('finder.privacy'))}</span></p>
    <div class="finderStage" id="finderStage">
      <video id="finderVideo" playsinline muted autoplay></video>
      <div class="reticle" id="finderReticle" aria-hidden="true"><span></span></div>
      <div class="finderOverlay" id="finderMsg">${esc(T('finder.starting'))}</div>
    </div>
    <div class="finderHud">
      <div class="finderLive">
        <span class="finderDot" id="finderSwatch"></span>
        <div><strong id="finderHex">--</strong><small id="finderHint">${esc(T('finder.liveSample'))}</small></div>
        <span class="finderBadge" id="finderDelta">--</span>
      </div>
      <div class="finderSlotNote" id="finderSlotNote">${esc(T('finder.targetHint'))}</div>
      <div class="finderTargets" id="finderTargets">${goal.p.map((t,i)=>`<button type="button" data-fslot="${i}" style="--c:${t.hex};--ink:${P.ink(t.hex)}" aria-pressed="false"><b>${t.hex}</b><small>${pairs[i]&&!pairs[i].reason?'✓':''}</small></button>`).join('')}</div>
    </div>
    <div class="actions">
      <button type="button" class="btn primary" id="finderSnap" disabled>${icon('camera')}${esc(T('finder.snap'))}</button>
      <button type="button" class="btn light" id="finderSysCam">${esc(T('finder.systemCam'))}</button>
    </div>
    <button type="button" class="full soft" id="finderDone" data-back>${esc(T('finder.done'))}</button>
  </div>`)
  const video=$('finderVideo'),msg=$('finderMsg'),snap=$('finderSnap'),reticle=$('finderReticle')
  function cleanup(){
    closed=true
    clearInterval(tick);tick=null
    if(stream){for(const tr of stream.getTracks())try{tr.stop()}catch{}stream=null}
    if(video)video.srcObject=null
  }
  stopFinder=cleanup
  function refreshTargetChecks(){
    const el=$('finderTargets')
    if(!el)return
    for(const b of el.children){
      const i=+b.dataset.fslot
      b.querySelector('small').textContent=pairs[i]&&!pairs[i].reason?'✓':''
    }
  }
  $('finderTargets').onclick=e=>{
    const b=e.target.closest('[data-fslot]')
    if(!b)return
    const idx=+b.dataset.fslot
    lockedSlot=lockedSlot===idx?-1:idx
    for(const btn of $('finderTargets').children)btn.setAttribute('aria-pressed',String(+btn.dataset.fslot===lockedSlot))
    if(lockedSlot>=0)$('finderSlotNote').textContent=T('finder.lockedSlot',{n:lockedSlot+1,hex:goal.p[lockedSlot].hex})
    else $('finderSlotNote').textContent=T('finder.targetHint')
  }
  $('finderSysCam').onclick=()=>{$('cameraFile').click()}
  snap.onclick=async()=>{
    if(!video||!video.videoWidth||busy)return
    if(!isDemo&&collection.length>=20){say(T('finder.full'));return}
    snap.disabled=true
    try{
      const [cw,ch]=fit(video.videoWidth,video.videoHeight,1050)
      const c=document.createElement('canvas');c.width=cw;c.height=ch
      c.getContext('2d').drawImage(video,0,0,cw,ch)
      const blob=await new Promise(res=>c.toBlob(res,'image/jpeg',.92))
      c.width=c.height=1
      if(!blob||closed)return
      const file=new File([blob],'terra-walk-'+Date.now()+'.jpg',{type:'image/jpeg'})
      await add([file])
      if(!closed){
        refreshTargetChecks()
        say(T('finder.added',{n:collection.length}))
      }
    }finally{if(!closed)snap.disabled=false}
  }
  function sampleTick(){
    if(closed||!video||video.readyState<2||!video.videoWidth)return
    const sw=160,sh=Math.max(90,Math.round(sw*video.videoHeight/video.videoWidth))
    if(off.width!==sw||off.height!==sh){off.width=sw;off.height=sh}
    offCtx.drawImage(video,0,0,sw,sh)
    const rgb=ColorFinder.sampleCenter(offCtx,sw,sh,.18)
    const ev=ColorFinder.evaluate(rgb,goal.p,rules.walkDistance,P)
    if(!ev)return
    const idx=lockedSlot>=0?lockedSlot:ev.bestIndex
    const d=ev.distances[idx]
    const qual=d<=rules.walkDistance?'hit':d<=rules.walkDistance*1.75?'close':'far'
    $('finderSwatch').style.background=ev.hex
    $('finderHex').textContent=ev.hex
    $('finderHint').textContent=hintFor({l:ev.lab}).name
    const badge=$('finderDelta')
    badge.dataset.qual=qual
    badge.textContent=qual==='hit'?T('finder.matchHit',{d:d.toFixed(1)}):qual==='close'?T('finder.matchClose',{d:d.toFixed(1)}):T('finder.matchFar',{d:d.toFixed(1)})
    reticle.dataset.qual=qual
    $('finderSlotNote').textContent=lockedSlot>=0
      ?T('finder.lockedSlot',{n:idx+1,hex:goal.p[idx].hex})
      :T('finder.autoSlot',{n:idx+1,hex:goal.p[idx].hex})
    for(const btn of $('finderTargets').children)btn.classList.toggle('closest',+btn.dataset.fslot===idx)
  }
  if(!ColorFinder.supported()){
    msg.textContent=T('finder.denied')
    return
  }
  navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false}).then(s=>{
    if(closed){for(const tr of s.getTracks())try{tr.stop()}catch{}return}
    stream=s
    video.srcObject=s
    msg.hidden=true
    snap.disabled=false
    video.play?.().catch(()=>{})
    tick=setInterval(sampleTick,160)
  }).catch(()=>{
    if(!closed)msg.textContent=T('finder.denied')
  })
}
if($('walkCamera'))$('walkCamera').onclick=()=>{if(!busy)openColorFinder()}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&stopFinder){closeFinder();$('dialog').close()}})
window.addEventListener('pagehide',()=>closeFinder())
if($('cameraFile'))$('cameraFile').onchange=async e=>{
  const files=[...e.target.files];e.target.value=''
  if(!files.length)return
  if($('dialog').open&&stopFinder)$('dialog').close()
  await add(files)
}
$('open').onclick=()=>$('file').click()
$('file').onchange=e=>{const files=[...e.target.files];e.target.value='';add(files)}
async function add(files){
  if(busy||!files.length||$('reveal').open)return
  if(!hunt){await show(files[0]);return}
  const targetAtInput=goal,added=[],startedAs=Profile.owner,epoch=mediaEpoch
  busy=true;$('open').disabled=true;$('exportHunt').disabled=true;let ignored=0
  // The album is filled incrementally. A demo must never replace a partial batch.
  if($('tryWalk'))$('tryWalk').disabled=true
  try{
    for(let f of files){
      if(!isDemo&&collection.length>=20){ignored++;continue}
      $('openText').textContent=T('photo.readingShort')
      try{
        let img=await read(f,true)
        if(epoch!==mediaEpoch)return
        if(isDemo){collection=[];isDemo=false}
        if(collection.some(p=>p.id===img.id)){ignored++;continue}
        collection.push(img);added.push(img)
      }catch{if(epoch!==mediaEpoch)return;ignored++}
    }
    if(ignored)say(T('photo.skipped',{n:ignored}))
  }finally{
    busy=false
    drawHunt(epoch===mediaEpoch&&targetAtInput===goal?added:[],startedAs)
    if(epoch===mediaEpoch&&added.length&&!isDemo)persistWalkDraft(true)
    $('open').disabled=false
    placePicker()
  }
}
window.addEventListener('paste',e=>{if(!$('dialog').open&&!$('profilePanel').open&&!$('reveal').open&&!$('intro').hidden)add([...e.clipboardData.files])})
window.addEventListener('dragover',e=>{e.preventDefault();if(!$('dialog').open&&!$('profilePanel').open&&!$('reveal').open&&!$('intro').hidden)$('drop').hidden=false})
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true})
window.addEventListener('drop',e=>{e.preventDefault();$('drop').hidden=true;if(!$('dialog').open&&!$('profilePanel').open&&!$('reveal').open&&!$('intro').hidden)add([...e.dataTransfer.files])})
const collectionURL='https://github.com/terra-palette/terra-palette.github.io'
function buildSourceInfo(){
  const origin=bundledArt?T('sources.gallery'):LOCAL_MODE?T('sources.local'):T('sources.demo')
  return `<div class="rights">
<p>${T('sources.p1')}</p>
<p>${esc(T('sources.p2'))}</p>
<h3>${esc(T('sources.h1'))}</h3>
<p>${esc(origin)}</p>
<p>${esc(T('sources.p3'))}</p>
<h3>${esc(T('sources.h2'))}</h3>
<p>${esc(T('sources.p4'))}</p>
<p class="references"><a href="https://ak.hypergryph.com/" target="_blank" rel="noopener noreferrer">${esc(T('sources.linkSite'))}</a>
<a href="https://user.hypergryph.com/protocol/plain/ak/service" target="_blank" rel="noopener noreferrer">${esc(T('sources.linkTos'))}</a>
<a href="https://github.com/yuanyan3060/ArknightsGameResource" target="_blank" rel="noopener noreferrer">${esc(T('sources.linkArt'))}</a>
<a href="https://github.com/Kengxxiao/ArknightsGameData" target="_blank" rel="noopener noreferrer">${esc(T('sources.linkData'))}</a>
<a href="${collectionURL}/blob/main/gallery/ILLUSTRATORS.md" target="_blank" rel="noopener noreferrer">${esc(T('sources.linkCredits'))}</a>
<a href="${collectionURL}/issues" target="_blank" rel="noopener noreferrer">${esc(T('sources.linkIssues'))}</a></p></div>`
}
function archiveInfo(){
  const ops=activeOps(),vars=activeVariants()
  const missing=ops.filter(o=>!o.hasFace).length+vars.filter(v=>!v.hasArt).length
  const status=!drawsArt?T('about.statusDemo'):missing?T('about.statusMissing',{n:missing}):T('about.statusOk')
  const info=[[T('about.ops'),ops.length.toLocaleString('en-US')],[T('about.skins'),vars.length.toLocaleString('en-US')],
    [T('about.status'),status],[T('about.version'),ARCHIVE_INFO.version||T('about.unrecorded')],[T('about.updated'),ARCHIVE_INFO.updatedAt||T('about.unrecorded')]]
  return `<h3>DATA ARCHIVE</h3><dl class="archiveInfo">${info.map(([k,v])=>`<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`
}
function singleRule(){
  return T('about.singleRule',{limit:rules.limit,need:rules.need,area:rules.area*100,dist:rules.singleDistance,hueMin:rules.hueMinColors,hueNeed:rules.hueNeed,high:rules.high,margin:rules.multiMargin})
}
$('about').onclick=$('method').onclick=()=>modal(T('modal.aboutTitle'),`
${archiveInfo()}
<h3>${esc(T('nav.one'))}</h3>
<p>${esc(T('about.s1'))}</p>
<p>${esc(singleRule())} ${esc(T('about.s2'))}</p>
<h3>${esc(T('nav.library'))}</h3>
<p>${esc(T('about.arch'))}</p>
<h3>${esc(T('nav.many'))}</h3>
<p>${esc(T('about.walk1',{walkArea:rules.walkArea*100,walkDist:rules.walkDistance}))}</p>
<p>${esc(T('about.walk2',{sep:rules.separation,px:rules.pixels}))}</p>
<h3>${esc(T('about.algoTitle'))}</h3>
<p>${esc(T('about.algo1'))}</p>
${drawsArt?`<p>${esc(T('about.algo2'))}</p>`:''}
<p>${esc(T('about.algo3'))}</p>
<p>${esc(T('about.algo4'))}</p>
<p>${esc(T('about.algo5',{edition:editionLabel(),ops:activeOps().length,skins:activeVariants().length,tail:bundledArt?T('about.algoTailGallery'):LOCAL_MODE?T('about.algoTailLocal'):T('about.algoTailDemo')}))}</p>
<h3>${esc(T('about.privacyTitle'))}</h3>
<p>${esc(T('about.privacyBody'))}</p>
${buildSourceInfo()}`)

// Top-bar language switcher + live UI re-render on language change or lazy name-table arrival.
function renderLangMenu(){
  const menu=$('langMenu')
  if(!menu)return
  menu.innerHTML=I18n.LANGS.map(code=>{
    const m=I18n.META[code]
    return `<button type="button" role="option" data-lang="${code}" aria-selected="${code===I18n.lang}"><span>${esc(m.label)}</span><small>${esc(m.code)}</small></button>`
  }).join('')
}
function closeLangMenu(){
  if($('langMenu'))$('langMenu').hidden=true
  if($('langBtn'))$('langBtn').setAttribute('aria-expanded','false')
}
if($('langBtn')){
  $('langBtn').onclick=e=>{
    e.stopPropagation?.()
    const open=$('langMenu').hidden
    if(open)renderLangMenu()
    $('langMenu').hidden=!open
    $('langBtn').setAttribute('aria-expanded',String(open))
  }
}
if($('langMenu')){
  $('langMenu').onclick=e=>{
    const b=e.target.closest('[data-lang]')
    if(!b)return
    closeLangMenu()
    I18n.setLang(b.dataset.lang)
  }
}
document.addEventListener('click',e=>{if(!$('langBtn')?.closest('.langWrap')?.contains?.(e.target))closeLangMenu()})
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('langMenu')&&!$('langMenu').hidden)closeLangMenu()})
I18n.onChange(()=>{
  archiveDirty=true
  renderLangMenu()
  renderThumbs()
  renderJobFilters()
  if(!albumTitle&&$('albumName'))$('albumName').textContent=T('caption.addTitle')
  if(goal&&I18n.isSkinHidden(goal)){
    const vis=activeSkinsOf(goal.owner)
    goal=vis[0]||activeVariants()[0]||goal
  }
  if(current){
    const prevKey=results[selected]?.op?.key||''
    const prevSaved=outcome?.saved
    computeMatch(current,prevKey)
    if(outcome&&prevSaved!==undefined)outcome.saved=prevSaved
    syncPhotoLabels();display()
  }
  placePicker()
  renderChallengeBanner()
  if(activeChallengeModal&&$('dialog').open&&$('dialog').classList.contains('challengeLanding'))openChallengeLanding(activeChallengeModal)
  if(page==='archive')setJob(job)
  else if(page==='detail'&&activeVariant){
    if(I18n.isSkinHidden(activeVariant)){
      const vis=activeSkinsOf(activeVariant.owner)
      if(vis.length){
        activeVariant=vis[0]
        history.replaceState(history.state,'','#op/'+activeVariant.key)
        routedHash=location.hash
      }
    }
    drawDetail(activeVariant)
  }else if(hunt)drawHunt()
  if(typeof Profile!=='undefined'&&Profile.refreshLang)Profile.refreshLang()
})

if('scrollRestoration' in history)history.scrollRestoration='manual'
I18n.ready()
go(location.hash.slice(1)||'single',true)
show(samples[0])
Promise.resolve().then(()=>restoreWalkDraft())
