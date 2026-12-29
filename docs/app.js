'use strict'
const $=id=>document.getElementById(id)
const P=Palette, rules=Encounter.rules
const paths={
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
  camera:'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0'
}
function icon(n){return `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[n]}"/></svg>`}
document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i))
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const data=OPERATORS,variants=[]
for(const o of data){
  o.index=[o.n,o.en,o.no,...o.skins.map(v=>v.title)].join(' ').toLowerCase()
  for(const v of o.skins){
    const form=v.job||o.job
    Object.assign(v,{owner:o,n:o.n,en:o.en,no:o.no,job:form})
    v.p=v.p.map(([hex,w],i)=>({hex,w,l:P.fromHex(hex),accent:v.accents?.includes(i)}))
    const chroma=t=>Math.hypot(t.l[1],t.l[2])
    v.tint=v.p.reduce((a,b)=>chroma(a)>chroma(b)?a:b).hex
    variants.push(v)
  }
}
const samples=[['dusk','落日 · 沿海列车'],['bloom','花期 · 远山'],['bay','碧湾 · 灯塔'],['metro','夜行 · 天际线'],['forest','林间 · 晨光']]
  .map(([id,title])=>({id,title,url:'examples/'+id+'.svg'}))
const bundledArt = ARCHIVE_INFO.collection === 'arknights'
const drawsArt = bundledArt || LOCAL_MODE
const edition = bundledArt ? '干员色库' : LOCAL_MODE ? '本地色库' : '演示色库'
let current,results=[],tops=[],lineup=[],selected=0,hunt=false,goal=(data.find(o=>o.n===FEATURED[0])||data[0]).skins[0],collection=[],pairs=[],isDemo=false,busy=false,seq=0,timer
let outcome=null
const resonantGoals=new Set()
function say(t){clearTimeout(timer);$('toast').textContent=t;$('toast').classList.add('show');timer=setTimeout(()=>$('toast').classList.remove('show'),2400)}
function modal(title,content){
  stopArtView?.()
  $('dialog').classList.remove('postcard')
  $('dialog').classList.toggle('big',content.includes('class="enlarged"'))
  $('modalTitle').textContent=title;$('body').innerHTML=content
  if(!$('dialog').open)$('dialog').showModal()
  $('dialog').scrollTop=0;$('dialog').append($('toast'))
}
$('close').onclick=()=>$('dialog').close()
let posterUrl
$('dialog').onclose=()=>{
  if($('dialog').open)return
  stopArtView?.()
  highlightPair()
  if(posterUrl){let last=posterUrl;posterUrl=null;setTimeout(()=>URL.revokeObjectURL(last),30000)}
  document.body.append($('toast'));$('body').innerHTML=''}
$('dialog').onclick=e=>{if(e.target===$('dialog')){let r=e.target.getBoundingClientRect();if(e.clientY<r.top||e.clientX<r.left||e.clientX>r.right||e.clientY>r.bottom)e.target.close()}}
async function copy(hex){
  try{await navigator.clipboard.writeText(hex);say('已复制 '+hex)}
  catch{let e=document.createElement('input');e.value=hex;($('dialog').open?$('dialog'):document.body).append(e);e.select();let ok=false;try{ok=document.execCommand('copy')}catch{}e.remove();if(ok)say('已复制 '+hex);else window.prompt('复制色值',hex)}
}
document.addEventListener('click',e=>{let x=e.target.closest('[data-hex]');if(x)copy(x.dataset.hex)})
function swatch(t,cl=''){return `<button class="${cl}" style="--c:${t.hex};--ink:${P.ink(t.hex)}" data-hex="${t.hex}" title="复制 ${t.hex}">${t.hex}</button>`}
function mini(p){return `<span class="mini" aria-hidden="true">${p.map(t=>`<i style="background:${t.hex}"></i>`).join('')}</span>`}
function imageFrom(url){
  if(typeof fileDemoImages!=='undefined' && fileDemoImages?.[url])url=fileDemoImages[url]
  return new Promise((resolve,reject)=>{
    let img=new Image()
    img.onload=()=>resolve(img)
    img.onerror=()=>reject(Error('照片无法读取，请尝试 JPG 或 PNG'))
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
  let img={url,w,h,p,id,userPhoto:file,pixels:x*y,title:file?'':info.title,pic:file?await imageFrom(url):pic}
  if(!file)Object.assign(info,img)
  return img
}
function pinBounds(){
  if(!current||hunt)return
  let f=$('scene'),k=Math.min(f.clientWidth/current.w,f.clientHeight/current.h)
  Object.assign($('pins').style,{width:current.w*k+'px',height:current.h*k+'px',left:(f.clientWidth-current.w*k)/2+'px',top:(f.clientHeight-current.h*k)/2+'px'})
}
new ResizeObserver(pinBounds).observe($('scene'))
$('thumbs').innerHTML=samples.map((s,i)=>`<button title="${s.title}" data-s="${i}"><img src="${s.url}" alt="${s.title}"></button>`).join('')
for(const b of $('thumbs').children)b.onclick=()=>show(samples[b.dataset.s])
function ratioLabel(w,h){
  const ratio=[[16,9],[4,3],[3,2],[1,1],[2,3],[3,4],[9,16]].find(([x,y])=>Math.abs(w*y/(h*x)-1)<.003)
  return ratio?ratio.join(':'):w+'×'+h
}
function placePicker(){
  const replace=current?.userPhoto
  $(hunt?'walkActions':replace?'replacePhoto':'choosePhoto').prepend($('open'))
  $('openText').textContent=hunt?(busy?'读取中…':'添加照片'):replace?'换张照片':'选择照片'
  $('open').className=hunt?'btn '+($('exportHunt').disabled?'primary':'light'):replace?'soft':'btn primary full'
  $('open').querySelector('i').innerHTML=icon(hunt?'add':'camera')
  $('intro').classList.toggle('compact',!!replace||hunt)
}
async function show(info){
  const n=++seq,startedAs=info instanceof File?Profile.owner:null
  $('reading').hidden=!(info instanceof File)
  try{
    let im=await read(info,false);if(seq!==n)return
    if(page==='single'&&$('dialog').open)$('dialog').close()
    current=im;selected=0
    $('single').classList.toggle('example',!im.userPhoto)
    $('single').classList.toggle('tall',im.w/im.h<1.45)
    $('scene').style.aspectRatio=im.w+' / '+im.h
    $('photo').src=im.url;$('cap').textContent=im.title||'我的照片'
    $('ratio').textContent=ratioLabel(im.w,im.h)
    $('sampleTitle').textContent=im.title
    placePicker()
    $('picked').innerHTML=im.p.map((t,i)=>pairButton(t,i)).join('')
    $('pins').innerHTML=im.p.map((t,i)=>`<button class="pin" data-pair="${i}" aria-label="查看照片色 ${t.hex}" title="${t.hex}" style="--c:${t.hex};left:${100*t.x}%;top:${100*t.y}%"></button>`).join('')
    pinBounds()
    Array.from($('thumbs').children).forEach((b,i)=>b.setAttribute('aria-pressed',im.id===samples[i].id))
    results=variants.map(op=>P.match(im.p,op)).sort((a,b)=>a.cost-b.cost||(a.op.key<b.op.key?-1:1))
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
    if(im.userPhoto&&page==='single')window.scrollTo(0,0)
    if(outcome.earned){
      outcome.saved=outcome.members.length>=2
        ?Reveal.earnMulti(outcome.members,startedAs)
        :Reveal.earn(results[0].op,outcome.grade==='high'?'high':'single',startedAs)
    }
    display()
  }catch(e){say(e.message||'无法读取这张照片')}
  finally{if(seq===n)$('reading').hidden=true}
}
$('jumpResult').onclick=()=>$('matches').scrollIntoView({block:'start'})
function viewPhoto(img){
  modal((img.title||'我的照片')+' · '+ratioLabel(img.w,img.h),
    `<div class="enlarged"><img alt="整张照片" src="${img.url}"></div><button class="btn light full" data-back>返回结果</button>`)
}
$('picture').onclick=()=>{if(current)viewPhoto(current)}
function idTag(o){return `<span class="idTag">${esc(o.job)}<b> / </b>${esc(o.no)}</span>`}
// This viewer only handles operator art. Photos and postcard exports keep their own sources.
let stopArtView
function mountArtView(v){
  const box=$('body').querySelector('.enlarged')
  const preview=box.querySelector('img')
  const tools=document.createElement('div')
  tools.className='artTools'
  tools.innerHTML='<span role="status">预览</span><button type="button" class="loadArt" hidden>加载高清</button>'+
    '<div role="group" aria-label="立绘缩放">'+[1,2,3].map(n=>'<button type="button" aria-pressed="'+(n===1)+'" data-zoom="'+n+'">'+(n===1?'全图':n+'×')+'</button>').join('')+'</div>'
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
    status.textContent='预览 · 高清暂不可用'
    load.textContent='重试'
    load.hidden=false
  }
  load.onclick=async()=>{
    cancel()
    load.hidden=true
    status.textContent='正在加载高清…'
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
      status.textContent='高清 · '+full.naturalWidth+' × '+full.naturalHeight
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
      if(isInit&&ar<(cw/ch)*.82){
        dh=ch*1.15;dw=dh*ar
        left=cw*.5-f.fx*dw;top=-ch*.01
      }else if(isInit&&isStrip){
        dh=ch*.78;dw=dh*ar
        left=cw*.5-f.fx*dw;top=ch*.08
      }else{
        const targetY=isInit?.20:.36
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
  if(!drawsArt||!v.hasArt)return '五色纸鹤 · Terra Palette'
  return 'ILLUST.  '+(v.by?.trim()||'画师未标注')
}
const credit=v=>`<small data-credit="${v.key}">${esc(attribution(v))}</small>`
const versionInfo=v=>[v.type,v.line].filter(t=>t&&t!==v.title).map(esc).join(' · ')
const sources='<button class="sources" data-sources>素材来源</button>'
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
function artButton(v,label){return `<button class="artOpen" data-enlarge="${v.key}" aria-label="放大${esc(v.n)}的${esc(v.title)}图像"><img src="${artUrl(v)}" alt="${esc(v.n+' · '+v.title)}图像"><span class="square">${icon('zoom')}</span></button>`}
function plate(v,label,picker=true){
  const [night,far,sky,horizon,light]=v.p.slice().sort((a,b)=>a.l[0]-b.l[0]).map(t=>t.hex)
  return `<div class="stage" style="--glow:${v.tint};--night:${night};--far:${far};--sky:${sky};--horizon:${horizon};--sun:${light}">
   <div class="sunset" aria-hidden="true"></div>${artButton(v)}
   <div class="overline">${label}</div>
   <div class="opname"><h2 class="${v.n.length>5?'long':''}">${esc(v.n)}</h2><div class="eng">${esc(v.en)}</div><b>${esc(v.title)}</b></div>
   ${credit(v)}${picker?`<button class="outfit" data-outfit="${v.key}">${v.owner.skins.length>1?'切换时装':'查看时装'} ›</button>`:''}
   </div>`
}
// Always use match().colors for the photo correspondence. Some pictures have
// fewer than five colours. Keep the remaining targets available for copying.
function pairedTargets(r){
  return r.colors.concat(r.op.p.filter(t=>!r.colors.includes(t)))
}
function pairButton(t,i){
  return `<button style="--c:${t.hex};--ink:${P.ink(t.hex)}" data-pair="${i}" aria-label="查看配色 ${t.hex}">${t.hex}</button>`
}
const colourHints=[
  ['#171A23','墨黑','背光的屋檐'],['#685C7D','灰紫','阴影里的紫花'],['#545965','岩灰','阴影中的石墙'],['#99A4AF','雾灰','阴天的路面'],
  ['#F8F5EC','米白','窗边的白纸'],['#FABE74','杏黄','暖色的灯笼'],['#FFC27B','暖杏','夕阳照亮的墙面'],
  ['#FFF2C2','淡黄','浅色的窗帘'],['#F8CD43','金黄','向日葵花瓣'],['#B86B43','赤陶','陶土花盆'],
  ['#572F25','棕褐','深色木门'],['#E46448','橘红','夕阳下的红瓦'],['#BA293C','朱红','红色招牌'],
  ['#79394E','酒红','暗红色的砖墙'],['#F8ADBC','樱粉','浅粉色的花瓣'],['#9C67AB','藤紫','紫色花丛'],
  ['#302234','暗紫','暮色里的屋顶'],['#4B459F','蓝紫','入夜的天空'],['#192941','藏蓝','傍晚的水面'],
  ['#316BAD','海蓝','晴天的湖面'],['#8DC9F5','天蓝','晴朗的天空'],['#75E5E5','浅青','透光的玻璃'],
  ['#219B9D','湖绿','水中的倒影'],['#16483A','松绿','树荫里的叶片'],['#4EA64A','草绿','阳光下的草地'],
  ['#B8D978','嫩绿','透光的新叶']
].map(([hex,name,subject])=>({l:P.fromHex(hex),name,subject}))
const hintFor=t=>colourHints.reduce((a,b)=>P.distance(t.l,b.l)<P.distance(t.l,a.l)?b:a)
const areaText=t=>t.area<.01?'不足 1%':Math.floor(t.area*1000)/10+'%'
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
  const cell=(x,name)=>`<button style="background:${x.hex};color:${P.ink(x.hex)}" data-hex="${x.hex}">${name} · ${hintFor(x).name}<strong>${x.hex}</strong>复制${name}色</button>`
  modal('颜色详情',`<p>${esc(r.op.n)} · ${esc(r.op.title)}</p>
    <div class="colourDetail">${t?cell(t,'照片'):'<p>这张照片没有与该目标配对的主色。</p>'}${cell(target,'目标')}</div>
    <p>${t?'照片占比 '+areaText(t)+'　色差 '+metric(P.distance(t.l,target.l),rules.singleDistance):''}</p>
    <p class="smallprint">色名为近似描述，复制时使用 HEX 色值。</p>
    <div class="actions"><button class="btn light" data-back>返回结果</button><button id="fullCompare" class="btn primary">对比全部色差</button></div>`)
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
  modal('色差对比',`<p>${esc(v.n)} · ${esc(v.title)}</p>
    <div class="pair"><span>照片取色</span><span>立绘配色</span><span>色差</span></div>${current.p.map((t,i)=>`<div class="pair ${index===i?'chosen':''}">${swatch(t,'sampleColor')}${swatch(r.colors[i],'sampleColor')}<b>${metric(P.distance(t.l,r.colors[i].l),rules.singleDistance)}</b></div>`).join('')}
    <div class="note"><b>综合差值　${metric(r.cost,rules.limit,2)}　 /　 第 ${selected+1} 名</b>单项色差越小，颜色越接近。综合差值还考虑了面积、鲜艳程度和目标色覆盖情况。</div>
    <details><summary>查看相遇条件</summary><p>${!current.userPhoto?'示例图仅用于预览。':!(outcome?.earned&&outcome.members.some(m=>m.r===r))?'手动对比不参与相遇。':'有 '+(outcome.members.find(m=>m.r===r)?.count??outcome.count)+' 种主色达标。'}${singleRule()}</p></details>
    <button class="btn primary full" data-back>返回结果</button>`)
}
function display(){
  if(!results.length)return
  const r=results[selected],v=r.op,best=selected===0
  const matched=outcome?.earned?outcome.members.find(m=>m.r===r):null
  const met=Boolean(matched),isMulti=outcome?.earned&&outcome.members.length>=2
  const label=!met&&!best?'仅对比':!current.userPhoto?'示例匹配':met?(matched.grade==='high'?'高度契合':'配色契合'):'尚未相遇'
  const tips={sparse:'试试拍进三种清晰可辨的主色。',few:'有 '+outcome.count+' 种主色接近，再换个角度试试。',hue:'主要颜色的色系未对应，再换个角度试试。',far:'综合差值 '+metric(r.cost,rules.limit,2)+'，需不超过 '+rules.limit+'。'}
  $('response').hidden=false
  $('response').classList.toggle('met',met)
  const metTitle=isMulti?`${outcome.tier.title}已记录（共 ${outcome.members.length} 位）`:'相遇已记录'
  $('response').innerHTML=met&&!outcome.saved?'配色达标，进度未能保存，请查看设置。':met?`<strong>${metTitle}</strong><button class="recordLink" data-details="${v.key}">查看相遇档案 ›</button>`:
    !best?'仅供对比，可保存这套时装的明信片。':current.userPhoto?'<strong>尚未相遇</strong>'+tips[outcome.grade]:'示例仅供体验，可生成明信片。'
  $('result').innerHTML=plate(v,label)+
    `<div class="colors" aria-label="干员特征色">${pairedTargets(r).map(pairButton).join('')}</div>`
  PortraitFocus.centerSingle($('result').querySelector('.artOpen img'),v)
  $('sampleResult').textContent='示例匹配　'+tops[0].op.n+' · '+tops[0].op.title
  const scroll=lineup.length>3
  $('ranking').innerHTML=(scroll?`<div class="rankHead"><span>${outcome.tier.title} · 共 ${outcome.members.length} 位回应</span><div class="rankArrows"><button type="button" id="rankPrev" aria-label="向左滚动干员">‹</button><button type="button" id="rankNext" aria-label="向右滚动干员">›</button></div></div>`:'')+
    `<div class="ranks${scroll?' scrollable':''}">${lineup.map((item,i)=>{
      const x=item.r,q=x.op
      const tag=item.kind==='best'?'最佳匹配':item.kind==='co'?'共同相遇':'相近 · '+(i+1)
      return `<button class="rank${item.kind==='co'?' coMatch':''}" data-r="${x.rank}" aria-pressed="${r===x}" title="${esc(q.n+' · '+q.title)}"><img src="${q.owner.hasFace?face(q.owner):emblem(q)}" alt=""><span class="rankName"><small>${tag}</small><b>${esc(q.n)}</b></span></button>`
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
  $('singleActions').hidden=false
  $('save').disabled=false
  $('save').onclick=()=>poster(false)
}
function chooseOutfit(v){
  modal(v.n+' · 选择时装',plate(v,'当前预览',false)+
    `<div class="colors">${v.p.map(t=>swatch(t)).join('')}</div>
     <div class="choices">${v.owner.skins.map(s=>`<button data-choice="${s.key}" aria-pressed="${s===v}"><img src="${artUrl(s)}" alt=""><b>${esc(s.title)}</b><small>${seen.has(s.key)?'已相遇':'未相遇'}</small></button>`).join('')}</div>
     <p class="smallprint">手动切换不记录相遇。点色块可复制色值。</p>
     <div class="actions"><button class="btn light" id="useMatch">用这套对比</button><button class="btn primary" id="useWalk">用这套寻色</button></div>`)
  for(const b of $('body').querySelectorAll('[data-choice]'))b.onclick=()=>chooseOutfit(byKey.get(b.dataset.choice))
  const active=$('body').querySelector('[aria-pressed=true]')
  active.parentElement.scrollLeft=active.offsetLeft-(active.parentElement.clientWidth-active.offsetWidth)/2
  active.focus({preventScroll:true})
  $('useMatch').onclick=()=>{
    const i=results.findIndex(x=>x.op===v)
    if(i<0){say('请先选择一张照片');return}
    $('dialog').close();selected=i;display();go('single');$('matches').scrollIntoView({block:'nearest'})
  }
  $('useWalk').onclick=()=>{$('dialog').close();goal=v;go('walk')}
}
document.addEventListener('click',e=>{
  if(e.target.closest('[data-back]'))$('dialog').close()
  if(e.target.closest('[data-sources]'))modal('素材来源与版权声明',sourceInfo)
  const d=e.target.closest('[data-details]'),a=e.target.closest('[data-enlarge]'),s=e.target.closest('[data-outfit]')
  if(s)chooseOutfit(byKey.get(s.dataset.outfit))
  if(d)openDetail(byKey.get(d.dataset.details))
  if(a){
    const v=byKey.get(a.dataset.enlarge),fromPicker=!!a.closest('#body')
    modal(v.n+' · '+v.title,`<div class="enlarged"><img alt="${esc(v.n+' '+v.title)}大图" src="${artUrl(v)}"></div><p class="byline">${versionInfo(v)} ${credit(v)} ${sources}</p>
      <div class="colors">${v.p.map(t=>swatch(t)).join('')}</div>
      <div class="actions">${fromPicker?'':'<button class="btn light" data-outfit="'+v.key+'">切换时装</button>'}<button class="btn primary" ${fromPicker?'data-outfit="'+v.key+'"':'data-back'}>返回${fromPicker?'时装':'结果'}</button></div>`)
    mountArtView(v)
  }
})
$('hide').onclick=()=>Profile.toggle('pins')
let albumTitle='',mediaEpoch=0
// Photos and drafts belong to the current page identity, never to a merged book.
function resetProfileMedia(){
  if($('reveal').open)Reveal.clear()
  mediaEpoch++
  if($('dialog').open)$('dialog').close()
  current=null;results=[];tops=[];lineup=[];selected=0;outcome=null
  $('photo').removeAttribute('src')
  for(const id of ['cap','picked','pins','result','response','ranking'])$(id).textContent=''
  $('response').hidden=true
  show(samples[0]) // also invalidates any single photo that is still decoding
  albumTitle='';$('albumName').textContent='添加标题'
  collection=[];isDemo=false;resonantGoals.clear()
  $('sampleTitle').textContent=$('sampleResult').textContent=''
  $('singleActions').hidden=true
  $('save').disabled=true
  drawHunt()
}
function editTitle(multi){
  if(!multi&&!current)return
  modal(multi?'五色合辑标题':'照片标题','<p>写下拍摄地点或一句短笺，留在明信片上。</p><form id="captionForm"><input id="entry" aria-label="明信片标题" maxlength="18" placeholder="例如 大阪 · 回酒店的路上"><button class="btn black full">完成</button></form>')
  $('entry').value=multi?albumTitle:current.title
  $('entry').focus()
  $('captionForm').onsubmit=e=>{
    e.preventDefault()
    const text=$('entry').value.trim()
    if(multi)albumTitle=text
    else current={...current,title:text} // never edit a shared, cached example
    if(!multi&&!current.userPhoto)$('sampleTitle').textContent=text||'添加标题'
    $(multi?'albumName':'cap').textContent=text||(multi?'添加标题':'我的照片')
    $('dialog').close()
  }
}
$('editSample').onclick=$('caption').onclick=()=>editTitle(false)
$('huntCaption').onclick=()=>editTitle(true)
let routedHash, page='single',detailFrom='archive',archiveY=0,job='全部',lastVariant=new Map(),activeVariant,hasRendered=false
const order=FEATURED
const ordered=[...data].sort((a,b)=>{
  const rank=x=>order.indexOf(x.n)<0?100:order.indexOf(x.n)
  return rank(a)-rank(b)||a.n.localeCompare(b.n,'zh-CN')
})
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
  const stats=Progress.stats([...seen.values()])
  const groups=[['相遇干员',stats.people,data.length],['相遇时装',stats.versions,variants.length],['五色共鸣',stats.walk,variants.length]]
  $('archiveStats').innerHTML=groups.map(([name,n,total])=>
    `<div><span>${name}</span><strong>${n}<small> / ${total}</small></strong><div aria-hidden="true"><b style="width:${100*n/Math.max(total,1)}%"></b></div></div>`).join('')
}
function resetArchive(){
  historyFilter='all';$('search').value='';setJob('全部')
  $('search').focus({preventScroll:true})
}
function list(){
  const q=$('search').value.trim().toLowerCase()
  const cards=[]
  let total=0
  for(const o of ordered){
    if(!o.index.includes(q))continue
    const options=job==='全部'?o.skins:o.skins.filter(v=>v.job===job)
    if(!options.length)continue
    const count=o.skins.filter(s=>seen.has(s.key)).length
    const full=count===o.skins.length,walk=o.skins.some(hasResonance),multi=o.skins.some(hasMulti)
    if((historyFilter==='met'&&!count)||(historyFilter==='new'&&count)||
      (historyFilter==='full'&&!full)||(historyFilter==='walk'&&!walk)||
      (historyFilter==='multi'&&!multi))continue
    total+=o.skins.length
    const remembered=lastVariant.get(o.id)
    const preferred=s=>historyFilter==='walk'?hasResonance(s):historyFilter==='multi'?hasMulti(s):seen.has(s.key)
    const v=(q&&options.find(s=>s.title.toLowerCase().includes(q)))||
      (options.includes(remembered)&&(historyFilter==='all'||preferred(remembered))&&remembered)||
      options.find(preferred)||options[0]
    const state=full?'full':count?'met':'new'
    const label=full?'已集齐':count?'已相遇':'未相遇'
    cards.push(`<button class="archiveCard" data-state="${state}" data-details="${v.key}" title="查看${esc(o.n)}的全部时装">
      <span class="portrait"><img loading="lazy" decoding="async" src="${o.hasFace?face(o):emblem(v)}" alt="">${walk?'<span class="resonance">五色共鸣</span>':''}${multi?'<span class="multiBadge">多重</span>':''}</span>
      <span class="cardName"><b>${esc(o.n)}</b><small>${esc(v.job)}</small></span>
      <span class="cardStatus"><span>${label}</span><b aria-label="已相遇 ${count} 套，共 ${o.skins.length} 套">${count} / ${o.skins.length}</b></span>${mini(v.p)}
    </button>`)
  }
  $('archiveCount').textContent=edition+' · '+cards.length+' 位干员 · '+total+' 套配色'
  $('oplist').classList.toggle('compactDemo',!LOCAL_MODE&&data.length===8)
  $('oplist').innerHTML=cards.join('')||'<div class="nothing">没有符合条件的干员。<button id="resetList">清除筛选</button></div>'
  if($('resetList'))$('resetList').onclick=resetArchive
  for(const b of $('encounterFilters').querySelectorAll('[data-status]'))b.setAttribute('aria-pressed',b.dataset.status===historyFilter)
  $('clearFilters').disabled=job==='全部'&&historyFilter==='all'&&!$('search').value
  hasRendered=true
}
function setJob(next){
  job=next
  if(!$('filters').children.length)$('filters').innerHTML=['全部','先锋','近卫','重装','狙击','术师','医疗','辅助','特种'].map(t=>`<button data-job="${t}">${t==='全部'?'全部职业':t}</button>`).join('')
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
function refreshDetail(v){
  const skins=v.owner.skins
  $('skinTotal').textContent='已相遇 '+skins.filter(s=>seen.has(s.key)).length+' / '+skins.length
  for(const b of $('versions').querySelectorAll('[data-skin]')){
    const r=seen.get(b.dataset.skin)
    b.dataset.found=r?'yes':'no'
    b.querySelector('small').textContent=!r?'未相遇':r[4]&4?'五色共鸣':r[4]&8?'多重相遇':'已相遇'
  }
  const r=seen.get(v.key),el=$('versionRecord'),mh=$('multiHistory')
  el.dataset.found=r?'yes':'no'
  if(!r){
    el.textContent='尚未与这套时装相遇'
    if(mh){mh.hidden=true;mh.innerHTML=''}
    return
  }
  const date=t=>new Date(t).toLocaleDateString('zh-CN',{year:'numeric',month:'2-digit',day:'2-digit'})
  const tags=['已相遇',r[4]&2?'高度契合':'',r[4]&4?'五色共鸣':'',r[4]&8?'多重相遇':''].filter(Boolean)
  el.innerHTML=tags.map(t=>`<b>${t}</b>`).join('')+`<span>首次 ${date(r[2])}</span><span>最近 ${date(r[3])}</span>`
  if(mh){
    const related=multiEvents.filter(e=>e[2].includes(v.key))
    mh.hidden=!related.length
    mh.innerHTML=related.length?`<div class="multiLogHead">多重相遇记录（${related.length} 次）</div>`+
      related.map(([at,total,keys])=>{
        const t=Encounter.tier(total),others=keys.filter(k=>k!==v.key)
        const links=others.map(k=>{
          const m=byKey.get(k)
          return m?`<button type="button" class="companionLink" data-details="${m.key}">${esc(m.n)} · ${esc(m.title)}</button>`:''
        }).filter(Boolean)
        const extra=Math.max(0,total-1-links.length)
        return `<div class="multiLogRow"><span class="multiLogMeta">${date(at)} · <b>${t.title}</b>${total>=4?'（共 '+total+' 位）':''}</span><div class="multiLogPeers"><span>同行：</span>${links.join('')}${extra?`<small>另有 ${extra} 位</small>`:''}</div></div>`
      }).join(''):''
  }
}
function openDetail(v){
  if(page==='archive')archiveY=scrollY
  detailFrom=page
  go('op/'+v.key)
}
function colorWeight(t){
  const label=t.accent===undefined?'':`<small>${t.accent?'点缀':'主色'}</small>`
  const pct=t.w<.02?(t.w*100).toFixed(1):Math.round(t.w*100)
  return `<span>${label}${pct}%</span>`
}
function drawDetail(v){
  const o=v.owner
  activeVariant=v;lastVariant.set(o.id,v);hasRendered=false
  const previous=$('versions')?.scrollLeft||0
  const expanded=$('versions')?.classList.contains('expanded') && $('versions')?.dataset.owner===o.id
  $('detail').innerHTML=`<div class="detailHead"><button id="return" class="soft">${icon('close')}返回${({single:'拾色相遇',walk:'五色寻访',archive:'干员色库'})[detailFrom]}</button><span>OPERATOR FILE　/　${esc(o.no)}</span></div>
    <div class="fileGrid">
      <div class="artBoard" style="--glow:${v.tint}"><div class="typeBg" aria-hidden="true">${esc(o.no)}</div>${artButton(v)}<span class="artIndex">${o.skins.indexOf(v)+1} / ${o.skins.length}</span></div>
      <div class="sheet">
        <div>${idTag(v)}<h1>${esc(o.n)}</h1><div class="eng">${esc(o.en)}</div></div>
        <div class="versionBlock"><div class="row"><h3>切换时装<small id="skinTotal"></small></h3>${o.skins.length>4?'<button id="expandList" aria-expanded="'+Boolean(expanded)+'">'+(expanded?'收起':'展开全部')+' · '+o.skins.length+' 套</button>':''}</div>
          <div id="versions" data-owner="${o.id}" class="${expanded?'expanded':''}">${o.skins.map(s=>`<button data-skin="${s.key}" aria-pressed="${s===v}" title="${esc(s.title)}"><img src="${artUrl(s)}" alt=""><span>${esc(s.title)}</span><small></small></button>`).join('')}</div>
        </div>
        <div><h2>${esc(v.title)}</h2><p class="credit">${versionInfo(v)} ${credit(v)} ${sources}</p><div id="versionRecord"></div><div id="multiHistory" hidden></div></div>
        <div class="colorsBlock"><div class="row"><h3>时装特征色</h3><small>点击复制 HEX</small></div>
          <div class="colors">${v.p.map(t=>swatch(t)).join('')}</div><div class="weights">${v.p.map(colorWeight).join('')}</div></div>
        <div class="actions"><button id="pickMatch" class="btn light">${icon('compare')}与照片对比</button><button id="pickWalk" class="btn primary">${icon('focus')}用这套寻色</button></div>
      </div>
    </div>`
  refreshDetail(v)
  PortraitFocus.centerSingle($('detail').querySelector('.artBoard .artOpen img'),v)
  const box=$('versions'),focus=box.querySelector('[aria-pressed=true]')
  if($('expandList'))$('expandList').onclick=()=>{
    const open=box.classList.toggle('expanded')
    $('expandList').setAttribute('aria-expanded',open)
    $('expandList').textContent=(open?'收起':'展开全部')+' · '+o.skins.length+' 套'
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
  $('pickWalk').onclick=()=>{goal=v;go('walk')}
  $('pickMatch').onclick=()=>{
    const i=results.findIndex(r=>r.op===v)
    if(i===-1){say('请先选择一张照片');return}
    selected=i;display();go('single')
    if(innerWidth<825)$('result').scrollIntoView({block:'nearest'})
  }
}
function go(key,viaHistory=false){
  if(busy&&!viaHistory){say('照片处理中，请稍候');return}
  if($('reveal').open)Reveal.clear()
  if(key==='encounter')key='single'
  if(viaHistory&&location.hash==='#single')history.replaceState(history.state,'','#encounter')
  const variant=key.startsWith('op/')?byKey.get(key.slice(3)):null
  if(!variant&&!['single','walk','archive'].includes(key))key='single'
  const prior=page
  page=variant?'detail':key;hunt=page==='walk'
  const hash=key==='single'?'#encounter':'#'+key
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
  if(hunt)drawHunt()
  if(page==='single')pinBounds()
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
  node.insertAdjacentHTML('beforeend','<button class="btn light full" id="tryWalk">先用示例试试</button>')
  $('tryWalk').disabled=busy
  $('tryWalk').onclick=loadDemo
}
async function loadDemo(){
  if(busy)return
  isDemo=true;resonantGoals.clear()
  $('summary').textContent='正在载入示例图…'
  $('guidance').textContent='也可以直接选择自己的照片。'
  try{
    let imgs=await Promise.all(samples.map(s=>read(s,true)))
    if(isDemo){collection=imgs;drawHunt()}
  }catch{if(isDemo){isDemo=false;collection=[];drawHunt();say('无法读取示例，请添加自己的照片')}}
}
let lastGoal,walkStatus=''
function explainSlot(i){
  const t=goal.p[i],p=pairs[i],hint=hintFor(t),node=$('guidance')
  for(const b of $('tiles').children)b.setAttribute('aria-pressed',Number(b.dataset.slot)===i)
  const reason={flat:'颜色偏少',distance:'色差偏大',area:p&&p.v.area<rules.walkArea?'面积偏小':'色块分散',sample:'示例', '':'已达标'}
  const tip={flat:'再拍进一种明显不同的背景色。',area:'靠近一点，让目标色连成一片，至少占 '+rules.walkArea*100+'%。',
    distance:'色差需要不超过 '+rules.walkDistance+'，试试拍'+hint.subject+'。',sample:'可用自己的照片替换示例。','':'这一色已找到。'}
  node.dataset.tone=p?(p.reason?'retry':'ok'):''
  node.innerHTML=`<div class="row"><b>${hint.name}　${t.hex}</b><span>${p?reason[p.reason]:'待添加'}</span></div>
    ${p?`<div class="slotInfo"><button id="inspectPhoto" aria-label="查看完整照片"><img src="${p.img.url}" alt="第 ${i+1} 格配图"></button>
    <div>照片 ${swatch(p.v)}目标 ${swatch(t)}</div></div>
    <div>照片占比 ${areaText(p.v)}　色差 ${metric(p.d,rules.walkDistance)}　·　${tip[p.reason]}</div>`:
      `<div class="suggestion">${swatch(t)}<span>还缺 ${5-pairs.filter(Boolean).length} 张照片。<br>试试拍${hint.subject}。</span></div>`}`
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
  walkStatus=isDemo?'示例预览':resonant?'五色共鸣':'寻访记录'
  $('target').innerHTML=plate(goal,resonant?'五色共鸣':'目标时装')
  PortraitFocus.centerSingle($('target').querySelector('.artOpen img'),goal)
  $('tiles').innerHTML=pairs.map((p,i)=>{
    const t=goal.p[i]
    const tag=changed(i)?'已更新':isDemo?'示例':p?.reason?'待补':'✓'
    return `<button class="tile" data-slot="${i}" aria-label="第 ${i+1} 格 ${t.hex} ${p?tag:'待添加'}">
      <span class="tilephoto">${p?`<img src="${p.img.url}" style="object-position:${p.v.x*100}% ${p.v.y*100}%" alt=""><span class="signal ${changed(i)?'updated':p.reason?'retry':'passed'}">${tag}</span>`:icon('add')}</span>
      <span class="sampleColor" style="--c:${t.hex};--ink:${P.ink(t.hex)}">${t.hex}</span></button>`
  }).join('')
  lastGoal=goal
  $('summary').classList.toggle('met',resonant)
  $('summary').innerHTML=`<span>${isDemo?'示例图 · 已配对':'已配图'} <b>${n}</b> / 5</span><span>${resonant?'五色共鸣 · ':''}达标 <b>${walk.count}</b> / 5</span>`
  const hint=$('guidance')
  hint.dataset.tone=resonant?'ok':''
  if(!n){
    hint.innerHTML='<b>从任意一种颜色开始</b><p>每张照片负责一种颜色。点上方色块，看看可以拍什么。</p>'
    offerDemo(hint)
  }else if(isDemo){
    hint.innerHTML='<b>示例预览</b><p>点选上方照片看全图与色差。添加自己的照片后，示例会自动移除。</p>'
  }else if(failed){
    hint.textContent='配色达标，进度未能保存，请查看设置。'
  }else if(resonant){
    hint.innerHTML=`<b>五色共鸣</b><p>${esc(goal.n)} · ${esc(goal.title)}　五种颜色全部达标。</p><button class="recordLink" data-details="${goal.key}">查看相遇档案 ›</button>`
  }else if(walk.earned){
    hint.textContent='当前为配对预览。为这套时装再添加一张能入选的照片，才会记录共鸣。'
  }else explainSlot(n<5?pairs.findIndex(p=>!p):pairs.findIndex(p=>p.reason))
  $('exportHunt').disabled=n!==5||busy
  $('exportHunt').className='btn '+(n===5?'primary':'light')
  $('traytitle').textContent=(isDemo?'示例相册':'本次照片')+'　'+collection.length+' / 20'
  $('clear').textContent='清空照片'
  $('roll').closest('.tray').hidden=!collection.length
  $('roll').innerHTML=collection.map((p,i)=>`<button data-no="${i}" title="移除第 ${i+1} 张照片"><img src="${p.url}" alt="照片 ${i+1}"><i>${icon('close')}</i></button>`).join('')
  if(hunt)placePicker()
}
$('tiles').onclick=e=>{
  const b=e.target.closest('[data-slot]')
  if(!b||busy)return
  explainSlot(+b.dataset.slot)
}
$('roll').onclick=e=>{let b=e.target.closest('[data-no]');if(!b||busy)return;collection.splice(+b.dataset.no,1);if(!collection.length){isDemo=false;resonantGoals.clear()}drawHunt()}
$('clear').onclick=()=>{if(!busy){collection=[];isDemo=false;resonantGoals.clear();drawHunt()}}
$('exportHunt').onclick=()=>poster(true)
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
      $('openText').textContent='读取中…'
      try{
        let img=await read(f,true)
        if(epoch!==mediaEpoch)return
        if(isDemo){collection=[];isDemo=false}
        if(collection.some(p=>p.id===img.id)){ignored++;continue}
        collection.push(img);added.push(img)
      }catch{if(epoch!==mediaEpoch)return;ignored++}
    }
    if(ignored)say(ignored+' 张重复、超限或无法读取的照片已跳过')
  }finally{
    busy=false
    drawHunt(epoch===mediaEpoch&&targetAtInput===goal?added:[],startedAs)
    $('open').disabled=false
    placePicker()
  }
}
window.addEventListener('paste',e=>{if(!$('dialog').open&&!$('profilePanel').open&&!$('reveal').open&&!$('intro').hidden)add([...e.clipboardData.files])})
window.addEventListener('dragover',e=>{e.preventDefault();if(!$('dialog').open&&!$('profilePanel').open&&!$('reveal').open&&!$('intro').hidden)$('drop').hidden=false})
window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true})
window.addEventListener('drop',e=>{e.preventDefault();$('drop').hidden=true;if(!$('dialog').open&&!$('profilePanel').open&&!$('reveal').open&&!$('intro').hidden)add([...e.dataTransfer.files])})
const collectionURL='https://github.com/terra-palette/terra-palette.github.io'
const sourceInfo=`
<div class="rights">
<p><b>泰拉拾色 · Terra Palette</b> 是玩家制作的免费、非商业同人配色工具，与《明日方舟》官方无隶属或合作关系。</p>
<p>《明日方舟》相关角色、名称、立绘、头像及其他游戏素材的著作权、商标权等归上海鹰角网络科技有限公司及相应权利人所有。联动内容的权利归各自权利人所有。</p>
<h3>图片与配色</h3>
<p>${bundledArt?'本站立绘和头像来自第三方整理的 ArknightsGameResource。预览立绘最长边 720 像素，头像最长边 128 像素。在线版点开大图后按需请求同款高清 PNG，加载失败时保留预览。干员、时装及画师资料参考 ArknightsGameData。配色由本项目从立绘中计算，画师按当前版本标注。':LOCAL_MODE?'本机色库和图像由使用者提供，请核实具体来源及使用范围。':'此处展示的是虚构示例和手调色卡。'}</p>
<p>示例风景和五色纸鹤由本项目绘制。照片权利归拍摄者或相应权利人。明信片仅供个人非商业交流，分享前请确认图片使用权限及照片隐私。</p>
<h3>版权与反馈</h3>
<p>署名、来源链接、公开仓库和程序许可均不授予游戏素材使用权。请勿商用或未经许可提取、打包、再分发。权利人如有异议，请提供具体页面或文件名，我们将核实并及时更正、限制展示或移除。</p>
<p class="references"><a href="https://ak.hypergryph.com/" target="_blank" rel="noopener noreferrer">原作官网</a>
<a href="https://user.hypergryph.com/protocol/plain/ak/service" target="_blank" rel="noopener noreferrer">用户协议</a>
<a href="https://github.com/yuanyan3060/ArknightsGameResource" target="_blank" rel="noopener noreferrer">美术资源</a>
<a href="https://github.com/Kengxxiao/ArknightsGameData" target="_blank" rel="noopener noreferrer">游戏资料</a>
<a href="${collectionURL}/blob/main/gallery/ILLUSTRATORS.md" target="_blank" rel="noopener noreferrer">逐图署名</a>
<a href="${collectionURL}/issues" target="_blank" rel="noopener noreferrer">版权反馈</a></p></div>`
function archiveInfo(){
  const missing=data.filter(o=>!o.hasFace).length+variants.filter(v=>!v.hasArt).length
  const status=!drawsArt?'内置演示图形':missing?'缺少 '+missing+' 张图片':'文件齐全'
  const info=[['干员数量',data.length.toLocaleString('en-US')],['立绘配色',variants.length.toLocaleString('en-US')],
    ['素材状态',status],['数据版本',ARCHIVE_INFO.version||'未记录'],['最近更新',ARCHIVE_INFO.updatedAt||'未记录']]
  return `<h3>DATA ARCHIVE</h3><dl class="archiveInfo">${info.map(([k,v])=>`<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`
}
function singleRule(){
  return `相遇需要自动匹配的第一名满足这些条件：综合差值不超过 ${rules.limit}，至少 ${rules.need} 种明显不同的主色各占 ${rules.area*100}% 以上且与目标色差不超过 ${rules.singleDistance}；若照片包含明显彩色（至少 ${rules.hueMinColors} 种彩色主色），还需至少有 ${rules.hueNeed} 种彩色主色与干员特征色属于同一色系。综合差值不超过 ${rules.high} 时显示「高度契合」。若其他干员的最优立绘也满足上述全部颜色条件，且与第一名的综合差值相差不超过 ${rules.multiMargin}，将触发共同相遇（2 人双重相遇、3 人三重相遇、4 人及以上多重相遇，不限人数，同一浏览器与色库版本下可稳定复现）。`
}
$('about').onclick=$('method').onclick=()=>modal('关于泰拉拾色',`
${archiveInfo()}
<h3>拾色相遇</h3>
<p>选择、拖入或粘贴照片，点取色点或色块查看和复制 HEX 色值。点照片上方的标题可以编辑。每套配色独立参加匹配，按每位干员的最优结果选前三位。明信片会使用当前选择。</p>
<p>${singleRule()} 手动对比和示例图不触发相遇。不论结果如何，都可以保存明信片。相遇进度会保存在此浏览器中，可在设置中备份。照片和本次配对画面会随刷新清空。</p>
<h3>干员色库</h3>
<p>相遇进度按时装分别记录。遇到任一套时装就算「已相遇」，遇到当前全部时装即「已集齐」。任一套时装达成五色共鸣后，干员卡片上会出现金色标记。打开档案可以查看各套时装的记录。</p>
<h3>五色寻访</h3>
<p>在色库选定干员后，从相册选取 5 至 20 张照片。每张照片最多占一格。每张照片需要至少两种明显不同的主色。每格目标色占比至少 ${rules.walkArea*100}%，原始色差不超过 ${rules.walkDistance}。系统优先让更多格达标，再比较色差与面积。五格全部达标即可相遇并达成「五色共鸣」。换目标仅预览，需要为新目标添加照片，且至少一张新照片入选。配齐五张即可生成明信片，点「排版」可换构图。</p>
<p>两种模式都检查颜色是否成片出现。主色之间的色差要达到 ${rules.separation}，每种有效色在缩略图中至少有 ${rules.pixels} 个像素。</p>
<h3>颜色怎样计算</h3>
<p>将照片缩小，在 OKLab 色彩空间用 K-means 聚类提取至多五种主色。圆点标记缩小后的取样位置，边缘圆点会稍向画面内侧移动。</p>
${drawsArt?'<p>新版立绘色卡固定五格。根据色块的连片程度、鲜明程度和色差，保留零到两种点缀色，其余留给主色。百分比是各色组在有效取样中的近似占比。旧本地色卡重新取色后可查看标记。</p>':''}
<p>照片面积按相近颜色在缩略图中占的比例计算。忽略不足 0.5% 的色组。0.5% 到 5% 之间会参考相邻像素，连续的点缀色比零散杂点更容易保留。达到 5% 后按正常权重计算。</p>
<p>单张照片综合考虑色差、面积、鲜艳程度、色系一致性（彩色照片对纯黑白灰或跨色系配对会有额外扣分）和五种目标色的覆盖情况。五色寻访会比较不同照片组合，每张照片最多使用一次。</p>
<p>结果只看色彩。光线和构图都会影响排名。当前使用${edition}，共 ${data.length} 位干员、${variants.length} 套配色。${bundledArt?'色值取自对应版本的立绘。':LOCAL_MODE?'颜色来自本地文件。未提供原图的条目显示五色图形。':'演示条目采用虚构代号、手工设定的颜色和权重。'}</p>
<h3>隐私与来源</h3>
<p>选择的照片只在当前页面内处理，不上传，也不会在刷新后保留。请及时保存明信片。登录后只同步相遇的干员与时装编号、时间、达标记录和偏好。</p>
${sourceInfo}`)
if('scrollRestoration' in history)history.scrollRestoration='manual'
go(location.hash.slice(1)||'single',true)
show(samples[0])
