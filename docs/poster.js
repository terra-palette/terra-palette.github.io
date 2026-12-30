'use strict'
// Photos are never cropped. "slot" is the target index even when a different
// image leads the composition. The colour strip travels with that exact image.
const logoUrl='logo.svg'
const layoutNames=()=>({auto:T('poster.layoutAuto'),hero:T('poster.layoutHero'),long:T('poster.layoutLong')})
const multiLayoutNames=()=>({row:T('poster.multiRow'),hero:T('poster.multiHero'),grid:T('poster.multiGrid')})
const postThemeNames=()=>({dark:T('poster.themeDark'),gallery:T('poster.themeGallery'),film:T('poster.themeFilm')})
const POSTER_THEME_KEY='terra.poster.theme.v1'
function readDefaultPostcardTheme(storage=typeof localStorage!=='undefined'?localStorage:null){
  try{
    const saved=storage?.getItem?.(POSTER_THEME_KEY)
    return saved==='gallery'||saved==='film'?saved:'dark'
  }catch{return 'dark'}
}
function saveDefaultPostcardTheme(theme,storage=typeof localStorage!=='undefined'?localStorage:null){
  const next=theme==='gallery'||theme==='film'?theme:'dark'
  try{storage?.setItem?.(POSTER_THEME_KEY,next)}catch{}
  return next
}
// Session-only postcard customization state (date/note/HEX stay in session; default theme reads localStorage).
const postStyle={theme:readDefaultPostcardTheme(),date:'',note:'',showHex:true}

function postcardThemeSpec(theme='dark'){
  if(theme==='gallery'){
    return {
      id:'gallery',light:true,darkCard:false,logoBadge:true,
      bg:'#F4EFE6',paperBorder:'#D8CFC0',photoBorder:'#D6CEC0',
      cardBg:'#FBF8F2',cardGrad0:'#F7F3EA',cardBorder:'#CFC5B4',
      ink:'#171E26',accent:'#1B6E8C',muted:'#586472',
      cardInk:'#171E26',cardAccent:'#1B6E8C',cardMuted:'#586472',
      gridLine:'#171E260D',glow0:'#E6DFD2',glow1:'#FBF8F2',
      swatchH:52,swatchMultiH:50,swatchGap:4
    }
  }
  if(theme==='film'){
    return {
      id:'film',light:true,darkCard:true,logoBadge:true,
      bg:'#FAF9F5',paperBorder:'#D9D5CC',photoBorder:'#161B2229',
      cardBg:'#141B23',cardGrad0:'#17212B',cardBorder:'#2B3745',
      ink:'#161B22',accent:'#1F6280',muted:'#616C77',
      cardInk:'#F1F7FB',cardAccent:'#5BD7FF',cardMuted:'#AFBFCA',
      gridLine:'#FFFFFF0B',glow0:'#53606C',glow1:'#141C24',
      swatchH:40,swatchMultiH:38,swatchGap:6
    }
  }
  return {
    id:'dark',light:false,darkCard:true,logoBadge:false,
    bg:'#10161d',paperBorder:null,photoBorder:null,
    cardBg:'#151e27',cardGrad0:'#17212b',cardBorder:'#ffffff26',
    ink:'#f1f7fb',accent:'#5bd7ff',muted:'#afbfca',
    cardInk:'#f1f7fb',cardAccent:'#5bd7ff',cardMuted:'#afbfca',
    gridLine:'#ffffff0b',glow0:'#5c6974',glow1:'#141c24',
    swatchH:52,swatchMultiH:50,swatchGap:4
  }
}

function formatPostcardMeta(date='',note=''){
  const d=String(date||'').trim().slice(0,16)
  const n=String(note||'').trim().slice(0,24)
  return [d,n].filter(Boolean).join('   ·   ')
}

function todayStamp(){
  const d=new Date()
  return d.getFullYear()+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+String(d.getDate()).padStart(2,'0')
}

function parseChallengeKey(raw){
  if(typeof raw!=='string')return ''
  const s=raw.trim()
  return /^(?:demo_[0-9]{1,8}_[0-9]{1,8}|char_[0-9]{1,6}_[A-Za-z0-9_-]{1,80})$/.test(s)?s:''
}

function challengeUrl(op,loc=typeof location!=='undefined'?location:null){
  const key=parseChallengeKey(op?.key||'')
  if(!key)return 'https://terra-palette.pages.dev/'
  const hash='#challenge/'+key
  if(!loc||loc.protocol==='file:'||!loc.origin||loc.origin==='null')return 'https://terra-palette.pages.dev/'+hash
  const path=loc.pathname&&loc.pathname!=='/index.html'?loc.pathname:'/'
  return loc.origin+path+hash
}

function photoLayout(images,mode,hero=0){
  const width=1104,gap=10,strip=images.length>1?14:0
  const items=images.map((img,slot)=>({slot,aspect:img.w/img.h}))
  const ratio=row=>row.reduce((s,a)=>s+a.aspect,0)
  const rows=[]
  if(items.length===1)rows.push(items)
  else if(mode==='hero'){
    const others=items.filter(i=>i.slot!==hero)
    rows.push([items[hero]],others)
  }else if(mode==='long'){
    for(const item of items){
      const last=rows[rows.length-1]
      if(item.aspect<=1&&last?.length===1&&last[0].aspect<=1)last.push(item)
      else rows.push([item])
    }
  }else{
    // Balance row heights in target order, favouring a readable narrow tile.
    const score=cut=>{
      const sums=[items.slice(0,cut),items.slice(cut)].map(ratio)
      return Math.abs(Math.log(sums[0]/sums[1]))
    }
    const cut=score(3)<=score(2)?3:2
    rows.push(items.slice(0,cut),items.slice(cut))
  }
  const heights=rows.map(row=>Math.min(1530,(width-gap*(row.length-1))/ratio(row)))
  // Bound the backing canvas even for five extremely tall originals.
  const scale=Math.min(1,4800/heights.reduce((a,b)=>a+b,0))
  const boxes=[]
  let y=118
  rows.forEach((row,i)=>{
    const h=heights[i]*scale
    let x=48+(width-h*ratio(row)-gap*(row.length-1))/2
    for(const {slot,aspect} of row){
      const w=h*aspect
      boxes.push({slot,x,y,w,h})
      x+=w+gap
    }
    y+=h+strip+gap
  })
  return {boxes,bottom:Math.ceil(y-gap),strip}
}

// Pure layout for 2–6 operator cards on a 1200px multi-encounter postcard.
function multiArtLayout(count,mode='row',hero=0,top=0){
  const left=48,width=1104,gap=14
  const boxes=[]
  const lead=Math.max(0,Math.min(count-1,hero))
  let y=top
  if(mode==='hero'){
    const leadH=430
    boxes.push({slot:lead,x:left,y,w:width,h:leadH,lead:true})
    y+=leadH+gap
    const rest=Array.from({length:count},(_,i)=>i).filter(i=>i!==lead)
    const subH=rest.length<=3?296:266
    const w=(width-gap*(rest.length-1))/rest.length
    rest.forEach((slot,i)=>boxes.push({slot,x:left+i*(w+gap),y,w,h:subH,lead:false}))
    y+=subH
  }else if(mode==='grid'){
    const cols=count===2||count===4?2:3
    const rows=[]
    for(let i=0;i<count;i+=cols)rows.push(Array.from({length:Math.min(cols,count-i)},(_,j)=>i+j))
    const cardH=cols===2?420:356
    rows.forEach((row,ri)=>{
      const w=(width-gap*(cols-1))/cols
      const rowW=row.length*w+gap*(row.length-1)
      const startX=left+(width-rowW)/2
      row.forEach((slot,ci)=>boxes.push({slot,x:startX+ci*(w+gap),y,w,h:cardH,lead:false}))
      y+=cardH+(ri<rows.length-1?gap:0)
    })
  }else{
    // 'row': all selected operators side-by-side in one band.
    const h=count<=3?460:370
    const w=(width-gap*(count-1))/count
    for(let i=0;i<count;i++)boxes.push({slot:i,x:left+i*(w+gap),y,w,h,lead:false})
    y+=h
  }
  return {boxes,bottom:Math.ceil(y)}
}

function drawLogoMark(ctx,mark,x,y,size,useBadge){
  if(!useBadge){ctx.drawImage(mark,x,y,size,size);return}
  ctx.fillStyle='#141C25'
  ctx.fillRect(x,y,size,size)
  const pad=Math.round(size*.12)
  ctx.drawImage(mark,x+pad,y+pad,size-pad*2,size-pad*2)
}

async function poster(multi,opts={}){
  const r=results[selected],op=multi?goal:r.op
  const photo=current,collage=pairs.slice(),status=walkStatus
  const photos=multi?collage.map(c=>c.img):[photo]
  const caption=multi?(albumTitle||T('poster.defaultAlbum')):(currentTitle()||T('photo.myPhoto'))
  const count=collage.filter(p=>p&&!p.reason).length
  const coMembers=!multi&&outcome?.earned&&outcome.members.length>=2?outcome.members.slice():[]
  const canGroup=coMembers.length>=2
  let cardScope=canGroup&&opts.multi?'multi':'single'
  let pickedIdx=coMembers.slice(0,6).map((_,i)=>i)
  let groupMode=pickedIdx.length<=3?'row':'grid'
  let groupHero=0
  const rank=tops.indexOf(r)
  const liveTier=canGroup?Encounter.tier(coMembers.length):null
  const label=multi?T('poster.headingWalk',{status}):canGroup?T('poster.headingMulti',{tier:liveTier.title,n:coMembers.length}):
    rank<0?T('poster.headingPicked'):rank?T('poster.headingRank',{n:rank+1}):T('poster.headingBest')
  const layouts=layoutNames(),multiLayouts=multiLayoutNames(),themes=postThemeNames()
  // Start each postcard from the user's saved Settings default; switching inside the dialog overrides only this card.
  postStyle.theme=readDefaultPostcardTheme()
  let mode='auto',generation=0,layout,artLayout,metaDebounce=null
  let hero=photos.reduce((best,p,i)=>p.w/p.h>photos[best].w/photos[best].h?i:best,0)
  const showLayoutToggle=multi||canGroup
  const hasStudio=typeof PostcardStudio!=='undefined'
  modal(T('poster.modalTitle'),`${hasStudio?`<div id="postModeTabs" class="postScope postModeTabs" role="group" aria-label="${esc(T('studio.modeAria'))}">
      <button type="button" data-pmode="standard" aria-pressed="true">${esc(T('studio.modeStandard'))}</button>
      <button type="button" data-pmode="studio" aria-pressed="false">${esc(T('studio.modeFreeform'))}</button>
    </div>`:''}
    <div id="standardPostPane">
    <div class="row postHeading"><span id="postHeadingLabel">${esc(label)}</span><div class="postHeadBtns"><button type="button" id="postMetaToggle" aria-controls="postMetaPanel" aria-expanded="false">${icon('edit')}${esc(T('poster.metaBtn'))}</button>${showLayoutToggle?'<button type="button" id="layoutToggle" aria-controls="layoutList" aria-expanded="false">'+icon('layers')+esc(T('poster.layoutBtn'))+'</button>':''}</div></div>
    <div id="postThemeBar" class="postScope postThemes" role="group" aria-label="${esc(T('poster.themeAria'))}">
      ${Object.entries(themes).map(([k,v])=>`<button type="button" data-ptheme="${k}" aria-pressed="${postStyle.theme===k}">${esc(v)}</button>`).join('')}
    </div>
    <div id="postMetaPanel" class="postMetaPanel" hidden>
      <div class="postMetaRow">
        <label class="postMetaField"><span>${esc(T('poster.dateLabel'))}</span><div class="postDateWrap"><input id="postDate" type="text" maxlength="16" value="${esc(postStyle.date)}" placeholder="${esc(T('poster.datePh'))}"><button type="button" id="postToday" class="soft">${esc(T('poster.todayBtn'))}</button></div></label>
        <label class="postMetaField"><span>${esc(T('poster.memoLabel'))}</span><input id="postMemo" type="text" maxlength="24" value="${esc(postStyle.note)}" placeholder="${esc(T('poster.memoPh'))}"></label>
      </div>
      <div class="postMetaFoot">
        <label class="postHexCheck"><input id="postHexToggle" type="checkbox" ${postStyle.showHex?'checked':''}><span>${esc(T('poster.showHex'))}</span></label>
        <button type="button" id="postClearMeta" class="soft">${esc(T('poster.clearMeta'))}</button>
      </div>
    </div>
    ${canGroup?`<div id="postScope" class="postScope" role="group" aria-label="${esc(T('poster.scopeAria'))}">
      <button type="button" data-scope="single" aria-pressed="${cardScope==='single'}">${esc(T('poster.scopeSingle'))}</button>
      <button type="button" data-scope="multi" aria-pressed="${cardScope==='multi'}">${esc(T('poster.scopeMulti'))}</button>
    </div>
    <div id="memberPicker" ${cardScope==='multi'?'':'hidden'}>
      <div class="memberHint" id="memberHint">${esc(T('poster.memberHint',{cur:pickedIdx.length,max:Math.min(6,coMembers.length)}))}</div>
      <div class="memberList" id="memberList">${coMembers.map((m,i)=>`<button type="button" data-member="${i}" aria-pressed="${pickedIdx.includes(i)}">${esc(opLabel(m.r.op))}</button>`).join('')}</div>
    </div>`:''}
    ${multi?`<div id="layoutList" hidden><div id="modes">${Object.entries(layouts).map(([key,title])=>`<button data-layout="${key}">${esc(title)}</button>`).join('')}</div>
      <div id="heroList" hidden>${photos.map((p,i)=>`<button data-hero="${i}" style="--bar:${op.p[i].hex}" aria-label="${esc(T('poster.setHeroPhotoAria',{n:i+1}))}"><img alt="" src="${p.url}"></button>`).join('')}</div></div>`:''}
    ${canGroup?`<div id="layoutList" hidden><div id="modes">${Object.entries(multiLayouts).map(([key,title])=>`<button data-layout="${key}">${esc(title)}</button>`).join('')}</div>
      <div id="heroList" hidden></div></div>`:''}
    <div id="loading" role="status">${esc(T('poster.loading'))}</div>
    <div id="postFrame" hidden><img class="post" id="poster" alt="${esc(T('poster.alt'))}" tabindex="0" role="button" aria-label="${esc(T('poster.zoomInAria'))}"></div>
    <div id="postControls" hidden>
      <div class="row"><b id="postTitle">${esc(opLabel(op))} · ${esc(skinLabel(op))}</b><button id="zoomCard">${esc(T('poster.zoomIn'))}</button></div>
      <p id="postNote"></p>
      <p class="postRights" id="postRights" hidden></p>
      <div class="actions"><a class="btn primary" id="download">${esc(T('poster.download'))}</a><button class="btn light" id="share" hidden>${esc(T('poster.share'))}</button></div>
      <button class="full soft" data-back>${esc(multi?T('poster.backWalk'):T('poster.backMatch'))}</button>
    </div>
    </div>
    ${hasStudio?'<div id="studioPostPane" hidden></div>':''}`)
  $('dialog').classList.add('postcard')
  let studioHandle=null,studioOpening=false
  if(hasStudio){
    $('postModeTabs').onclick=async e=>{
      const b=e.target.closest('[data-pmode]')
      if(!b)return
      const isStudio=b.dataset.pmode==='studio'
      for(const btn of $('postModeTabs').children)btn.setAttribute('aria-pressed',String(btn.dataset.pmode===b.dataset.pmode))
      $('standardPostPane').hidden=isStudio
      $('studioPostPane').hidden=!isStudio
      $('dialog').classList.toggle('studioDialog',isStudio)
      $('modalTitle').textContent=isStudio?T('studio.modalTitle'):T('poster.modalTitle')
      if(isStudio&&!studioHandle&&!studioOpening){
        studioOpening=true
        try{
          const studioOps=canGroup?coMembers.slice(0,6).map(m=>m.r.op):[op]
          const studioPhotoColors=multi?collage.map(c=>c.v):(photo?.p||[])
          const summary=canGroup?liveTier.title+' · '+T('reveal.totalCount',{n:coMembers.length}):
            opLabel(op)+' · '+skinLabel(op)+(multi?'  /  '+status:'')
          studioHandle=await PostcardStudio.mount($('studioPostPane'),{
            ops:studioOps,photos,photoColors:studioPhotoColors,caption,matchSummary:summary,
            walkStatus:multi?status:'',
            initialOps:canGroup&&cardScope==='multi'?Math.min(pickedIdx.length,studioOps.length):1,
            backLabel:multi?T('poster.backWalk'):T('poster.backMatch')
          })
          stopStudio=()=>{studioHandle?.destroy?.();studioHandle=null}
        }finally{studioOpening=false}
      }
    }
  }
  const preview=$('poster'),frame=$('postFrame')
  function zoom(on){
    frame.classList.toggle('zoomed',on)
    $('zoomCard').textContent=on?T('poster.zoomOut'):T('poster.zoomIn')
    preview.setAttribute('aria-label',on?T('poster.zoomOut'):T('poster.zoomInAria'))
    frame.scrollTop=0
    frame.scrollLeft=0
  }
  $('zoomCard').onclick=()=>zoom(!frame.classList.contains('zoomed'))
  preview.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('zoomCard').click()}}
  preview.onclick=e=>{
    const rect=preview.getBoundingClientRect()
    const x=(e.clientX-rect.left)*preview.naturalWidth/rect.width
    const y=(e.clientY-rect.top)*preview.naturalHeight/rect.height
    if(multi&&mode==='hero'&&!frame.classList.contains('zoomed')){
      const hit=layout.boxes.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)
      if(hit&&hero!==hit.slot){hero=hit.slot;render();return}
    }
    if(cardScope==='multi'&&groupMode==='hero'&&artLayout&&!frame.classList.contains('zoomed')){
      const hit=artLayout.boxes.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)
      if(hit&&groupHero!==hit.slot){groupHero=hit.slot;render();return}
    }
    $('zoomCard').click()
  }
  $('postThemeBar').onclick=e=>{
    const b=e.target.closest('[data-ptheme]')
    if(!b||postStyle.theme===b.dataset.ptheme)return
    postStyle.theme=b.dataset.ptheme
    for(const btn of $('postThemeBar').children)btn.setAttribute('aria-pressed',String(btn.dataset.ptheme===postStyle.theme))
    render()
  }
  $('postMetaToggle').onclick=()=>{
    const panel=$('postMetaPanel')
    panel.hidden=!panel.hidden
    $('postMetaToggle').setAttribute('aria-expanded',String(!panel.hidden))
  }
  const scheduleMetaRender=()=>{
    clearTimeout(metaDebounce)
    metaDebounce=setTimeout(()=>render(),220)
  }
  $('postDate').oninput=e=>{postStyle.date=e.target.value.slice(0,16);scheduleMetaRender()}
  $('postMemo').oninput=e=>{postStyle.note=e.target.value.slice(0,24);scheduleMetaRender()}
  $('postToday').onclick=()=>{
    postStyle.date=todayStamp()
    $('postDate').value=postStyle.date
    clearTimeout(metaDebounce)
    render()
  }
  $('postHexToggle').onchange=e=>{
    postStyle.showHex=e.target.checked
    clearTimeout(metaDebounce)
    render()
  }
  $('postClearMeta').onclick=()=>{
    postStyle.date='';postStyle.note='';postStyle.showHex=true
    $('postDate').value='';$('postMemo').value='';$('postHexToggle').checked=true
    clearTimeout(metaDebounce)
    render()
  }
  if(showLayoutToggle){
    $('layoutToggle').onclick=()=>{
      const list=$('layoutList')
      list.hidden=!list.hidden
      $('layoutToggle').setAttribute('aria-expanded',String(!list.hidden))
      $('modalTitle').textContent=list.hidden?T('poster.modalTitle'):T('poster.layoutTitle')
    }
    $('modes').onclick=e=>{
      const b=e.target.closest('[data-layout]')
      if(!b)return
      if(multi&&mode!==b.dataset.layout){mode=b.dataset.layout;render()}
      else if(cardScope==='multi'&&groupMode!==b.dataset.layout){groupMode=b.dataset.layout;render()}
    }
    $('heroList').onclick=e=>{
      const b=e.target.closest('[data-hero]')
      if(!b)return
      if(multi&&hero!==+b.dataset.hero){hero=+b.dataset.hero;render()}
      else if(cardScope==='multi'&&groupHero!==+b.dataset.hero){groupHero=+b.dataset.hero;render()}
    }
  }
  if(canGroup){
    $('postScope').onclick=e=>{
      const b=e.target.closest('[data-scope]')
      if(!b||cardScope===b.dataset.scope)return
      cardScope=b.dataset.scope
      for(const btn of $('postScope').children)btn.setAttribute('aria-pressed',String(btn.dataset.scope===cardScope))
      $('memberPicker').hidden=cardScope!=='multi'
      if(cardScope==='single'){$('layoutList').hidden=true;$('layoutToggle').setAttribute('aria-expanded','false')}
      $('layoutToggle').hidden=cardScope!=='multi'
      render()
    }
    $('memberList').onclick=e=>{
      const b=e.target.closest('[data-member]')
      if(!b)return
      const idx=+b.dataset.member
      if(pickedIdx.includes(idx)){
        if(pickedIdx.length<=2){say(T('poster.minTwo'));return}
        pickedIdx=pickedIdx.filter(i=>i!==idx)
      }else{
        if(pickedIdx.length>=6){say(T('poster.maxSix'));return}
        pickedIdx=pickedIdx.concat(idx).sort((a,b)=>a-b)
      }
      if(groupHero>=pickedIdx.length)groupHero=0
      for(const btn of $('memberList').children)btn.setAttribute('aria-pressed',String(pickedIdx.includes(+btn.dataset.member)))
      $('memberHint').textContent=T('poster.memberHint',{cur:pickedIdx.length,max:Math.min(6,coMembers.length)})
      render()
    }
  }
  function updateRights(opsList){
    const illustratedOps=opsList.filter(o=>drawsArt&&o.hasArt)
    const el=$('postRights')
    if(!illustratedOps.length){el.hidden=true;el.textContent='';return}
    const credits=[...new Set(illustratedOps.map(o=>o.by?.trim()||T('art.artistUnknown')))]
    el.hidden=false
    el.innerHTML=T('poster.rightsHtml',{credits:esc('ILLUST.  '+credits.join(' / '))})
  }
  const safeFile=s=>s.replace(/[\\/:*?"<>|]/g,'_')
  // A closed dialog or a newer layout must win over any pending decode or PNG.
  async function render(){
    const id=++generation
    const active=()=>$('dialog').open&&$('poster')===preview&&id===generation
    const isGroup=!multi&&cardScope==='multi'
    const picked=isGroup?pickedIdx.map(i=>coMembers[i].r):[]
    const pickedOps=isGroup?picked.map(x=>x.op):[op]
    const tier=isGroup?Encounter.tier(coMembers.length):null
    const themeSuffix=postStyle.theme==='dark'?'':'-'+themes[postStyle.theme]
    const name=safeFile(isGroup
      ?'TerraPalette-'+tier.title+'-'+pickedOps.map(opLabel).join('-')+'-'+multiLayouts[groupMode]+themeSuffix+'.png'
      :'TerraPalette-'+opLabel(op)+'-'+skinLabel(op)+(multi?'-'+T('poster.fileWalk')+'-'+layouts[mode]+(mode==='hero'?'-'+(hero+1):''):'')+themeSuffix+'.png')
    if(canGroup)$('layoutToggle').hidden=!isGroup
    if(multi){
      $('postFrame').classList.toggle('hero',mode==='hero')
      for(const b of $('modes').children)b.setAttribute('aria-pressed',String(mode===b.dataset.layout))
      $('heroList').hidden=mode!=='hero'
      for(const b of $('heroList').children)b.setAttribute('aria-pressed',String(hero===+b.dataset.hero))
    }else if(isGroup){
      $('postFrame').classList.toggle('hero',groupMode==='hero')
      for(const b of $('modes').children)b.setAttribute('aria-pressed',String(groupMode===b.dataset.layout))
      $('heroList').hidden=groupMode!=='hero'
      if(groupMode==='hero'){
        $('heroList').innerHTML=pickedOps.map((o,i)=>`<button data-hero="${i}" style="--bar:${o.tint}" aria-pressed="${groupHero===i}" aria-label="${esc(T('poster.setHeroOpAria',{name:opLabel(o)}))}">${esc(opLabel(o))}</button>`).join('')
      }
    }
    zoom(false)
    if(posterUrl){URL.revokeObjectURL(posterUrl);posterUrl=null}
    preview.removeAttribute('src')
    $('download').removeAttribute('href')
    $('share').onclick=null
    $('share').hidden=frame.hidden=$('postControls').hidden=true
    $('loading').hidden=false
    $('loading').textContent=T('poster.loading')
    try{
      const mark=await imageFrom(logoUrl)
      let blob
      if(isGroup){
        const arts=await Promise.all(pickedOps.map(o=>imageFrom(artUrl(o))))
        if(!active())return
        layout=photoLayout([photo],'auto',0)
        blob=await paintMulti(pickedOps,arts,mark,tier)
      }else{
        const signature=attribution(op),illustrated=drawsArt&&op.hasArt
        const art=await imageFrom(artUrl(op))
        if(!active())return
        layout=photoLayout(photos,mode,hero)
        blob=await paint(art,mark,signature,illustrated)
      }
      if(!active())return
      if(!blob)throw Error('PNG')
      posterUrl=URL.createObjectURL(blob);preview.src=posterUrl
      await preview.decode()
      if(!active())return
      $('download').href=posterUrl;$('download').download=name
      $('postTitle').textContent=isGroup?tier.title+' · '+pickedOps.map(opLabel).join(' / '):opLabel(op)+' · '+skinLabel(op)
      updateRights(pickedOps)
      $('loading').hidden=true;frame.hidden=$('postControls').hidden=false
      $('postNote').textContent=isGroup?(groupMode==='hero'?T('poster.noteMultiHero'):T('poster.noteMulti',{n:pickedOps.length})):
        !multi?T('poster.noteSingle'):
        mode==='hero'?T('poster.noteWalkHero'):mode==='long'?T('poster.noteWalkLong'):T('poster.noteWalkAuto')
      if(navigator.canShare&&navigator.share){
        try{
          const files=[new File([blob],name,{type:'image/png'})]
          if(navigator.canShare({files})){
            $('share').hidden=false
            $('share').onclick=async()=>{try{await navigator.share({files})}catch(e){if(e.name!=='AbortError')say(T('poster.shareFallback'))}}
          }
        }catch{/* Download remains available when file sharing is restricted. */}
      }
    }catch{
      if(!active())return
      $('loading').innerHTML=`${esc(T('poster.fail'))}<button id="retry" class="btn light">${esc(T('poster.retry'))}</button>`
      $('retry').onclick=render
    }
  }
  await render()
  function wrapLines(textStr,maxWidth,font){
    const m=canvas(1,1),out=[]
    m.font=font
    let cur=''
    for(const ch of textStr){
      if(cur&&m.measureText(cur+ch).width>maxWidth){out.push(cur);cur=''}
      cur+=ch
    }
    if(cur)out.push(cur)
    return out
  }
  async function paintMulti(opsList,arts,mark,tier){
    const th=postcardThemeSpec(postStyle.theme)
    const metaLine=formatPostcardMeta(postStyle.date,postStyle.note)
    const metaExtra=metaLine?38:0
    const W=1200,margin=48,iw=W-2*margin
    const sans=I18n.fontSans()
    const illustrated=opsList.some(o=>drawsArt&&o.hasArt)
    const credits=[...new Set(opsList.map(o=>drawsArt&&o.hasArt?(o.by?.trim()||T('art.artistUnknown')):T('art.craneCredit')))]
    const creditLine=(illustrated?'ILLUST.  ':'')+credits.join(' / ')
    const creditLines=wrapLines(creditLine,iw,'500 21px '+sans)
    const bottom=layout.bottom
    const swatchY=bottom+8
    const artTop=swatchY+th.swatchMultiH+24
    artLayout=multiArtLayout(opsList.length,groupMode,groupHero,artTop)
    const footTop=artLayout.bottom+24
    const creditH=creditLines.length*28
    const H=footTop+creditH+metaExtra+112
    const ctx=canvas(W,H)
    ctx.imageSmoothingQuality='high'
    const block=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
    function text(s,x,y,size,weight=500,color=th.ink,max=1100,align='left',mono=false){
      ctx.fillStyle=color;ctx.textAlign=align
      ctx.font=(Math.round(weight/100)*100)+' '+size+'px '+(mono?'Consolas, "DejaVu Sans Mono", monospace':sans)
      ctx.fillText(s,x,y,max)
    }
    function draw(pic,x,y,w,h,softShadow=false){
      const k=Math.min(w/pic.naturalWidth,h/pic.naturalHeight),dw=pic.naturalWidth*k,dh=pic.naturalHeight*k
      ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip()
      if(softShadow){ctx.shadowColor='rgba(18,26,36,0.16)';ctx.shadowBlur=16;ctx.shadowOffsetY=6}
      ctx.drawImage(pic,x+(w-dw)/2,y+(h-dh)/2,dw,dh)
      ctx.restore()
    }
    block(th.bg,0,0,W,H)
    if(th.paperBorder){ctx.strokeStyle=th.paperBorder;ctx.lineWidth=2;ctx.strokeRect(18,18,W-36,H-36)}
    drawLogoMark(ctx,mark,margin,28,62,th.logoBadge)
    text('Terra Palette',126,75,41,750,th.ink)
    const tierHeader=I18n.lang==='en'?tier.en:tier.title+'    /    '+tier.en
    text(tierHeader,1152,72,24,650,th.accent,615,'right')
    for(const {slot,x,y,w,h} of layout.boxes){
      draw(photos[slot].pic,x,y,w,h)
      if(th.photoBorder){ctx.strokeStyle=th.photoBorder;ctx.lineWidth=1.5;ctx.strokeRect(x+.75,y+.75,w-1.5,h-1.5)}
    }
    // Photo extracted swatches bar
    const swW=(iw+th.swatchGap)/Math.max(1,photo.p.length)
    photo.p.forEach((t,j)=>{
      const x=margin+swW*j
      block(t.hex,x,swatchY,swW-th.swatchGap,th.swatchMultiH)
      if(th.light){ctx.strokeStyle='#171E261A';ctx.lineWidth=1;ctx.strokeRect(x+.5,swatchY+.5,swW-th.swatchGap-1,th.swatchMultiH-1)}
      if(postStyle.showHex)text(t.hex,x+(swW-th.swatchGap)/2,swatchY+Math.round(th.swatchMultiH*.66),th.swatchMultiH<44?19:22,650,P.ink(t.hex),180,'center',true)
    })
    // Operator cards
    for(const box of artLayout.boxes){
      const o=opsList[box.slot],art=arts[box.slot]
      const oName=opLabel(o),oSub=opSubLabel(o),oTitle=skinLabel(o)
      const g=ctx.createLinearGradient(box.x,box.y,box.x+box.w,box.y+box.h)
      g.addColorStop(0,th.cardGrad0);g.addColorStop(1,o.tint+(th.darkCard?'38':'24'))
      block(g,box.x,box.y,box.w,box.h)
      ctx.strokeStyle=th.cardBorder;ctx.lineWidth=1.2;ctx.strokeRect(box.x+.6,box.y+.6,box.w-1.2,box.h-1.2)
      if(box.lead){
        block(th.cardAccent,box.x,box.y+34,6,26)
        text(jobLabel(o.job)+'  /  '+o.no,box.x+24,box.y+56,22,650,th.cardAccent,420)
        text(oName,box.x+22,box.y+146,oName.length>12?52:66,800,th.cardInk,440)
        text(oSub,box.x+24,box.y+186,24,500,th.cardMuted,430,'left',true)
        text(oTitle,box.x+24,box.y+250,32,700,th.cardInk,440)
        const bw=78
        o.p.forEach((t,j)=>block(t.hex,box.x+24+j*bw,box.y+308,bw,28))
        draw(art,box.x+500,box.y+12,box.w-518,box.h-24,!th.darkCard)
      }else{
        const pad=12,barH=18,infoH=76
        const artH=Math.max(100,box.h-infoH-barH-pad*2)
        draw(art,box.x+pad,box.y+pad,box.w-pad*2,artH,!th.darkCard)
        const baseY=box.y+pad+artH+28
        text(oName,box.x+pad,baseY,box.w<230?24:30,750,th.cardInk,box.w-pad*2)
        text(oTitle,box.x+pad,baseY+28,box.w<230?17:20,500,th.cardMuted,box.w-pad*2)
        const sw=(box.w-pad*2)/5
        o.p.forEach((t,j)=>block(t.hex,box.x+pad+j*sw,box.y+box.h-pad-barH,sw,barH))
      }
    }
    creditLines.forEach((s,i)=>text(s,margin,footTop+22+i*28,21,500,th.muted,iw))
    if(metaLine){
      block(th.accent,margin,H-122,4,22)
      text(metaLine,margin+16,H-103,22,600,th.ink,iw-20,'left',true)
    }
    text(T('poster.canvasMultiCount',{caption,n:coMembers.length}),margin,H-64,26,600,th.ink,710)
    text(illustrated?T('poster.canvasFan'):T('poster.canvasDemo'),1152,H-64,22,450,th.muted,380,'right')
    text(illustrated?T('poster.canvasGame'):T('poster.canvasOrig'),margin,H-26,22,600,th.accent,388)
    text(illustrated?T('poster.canvasCopy'):T('poster.canvasCrane'),1152,H-26,22,500,th.muted,690,'right')
    try{
      return await new Promise(resolve=>ctx.canvas.toBlob(resolve,'image/png'))
    }finally{
      ctx.canvas.width=ctx.canvas.height=1
    }
  }
  async function paint(art,mark,signature,illustrated){
    const th=postcardThemeSpec(postStyle.theme)
    const metaLine=formatPostcardMeta(postStyle.date,postStyle.note)
    const metaExtra=metaLine?38:0
    const W=1200,margin=48,iw=W-2*margin
    const sans=I18n.fontSans()
    const lines=wrapLines(signature,460,'500 22px '+sans)
    const extra=(lines.length-1)*32
    const swatchBandH=th.swatchH*2+12
    const bottom=layout.bottom+(multi?82:0),band=bottom+swatchBandH,H=band+620+extra+metaExtra
    const ctx=canvas(W,H)
    ctx.imageSmoothingQuality='high'
    const block=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
    function text(s,x,y,size,weight=500,color=th.ink,max=1100,align='left',mono=false){
      ctx.fillStyle=color;ctx.textAlign=align
      ctx.font=(Math.round(weight/100)*100)+' '+size+'px '+(mono?'Consolas, "DejaVu Sans Mono", monospace':sans)
      ctx.fillText(s,x,y,max)
    }
    function draw(pic,x,y,w,h,softShadow=false){
      const k=Math.min(w/pic.naturalWidth,h/pic.naturalHeight),dw=pic.naturalWidth*k,dh=pic.naturalHeight*k
      ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip()
      if(softShadow){ctx.shadowColor='rgba(18,26,36,0.16)';ctx.shadowBlur=18;ctx.shadowOffsetY=7}
      ctx.drawImage(pic,x+(w-dw)/2,y+(h-dh)/2,dw,dh)
      ctx.restore()
    }
    block(th.bg,0,0,W,H)
    if(th.paperBorder){ctx.strokeStyle=th.paperBorder;ctx.lineWidth=2;ctx.strokeRect(18,18,W-36,H-36)}
    drawLogoMark(ctx,mark,margin,28,62,th.logoBadge)
    text('Terra Palette',126,75,41,750,th.ink)
    text(multi?T('poster.canvasWalkHead'):T('poster.canvasSingleHead'),1152,72,25,650,th.muted,615,'right')
    for(const {slot,x,y,w,h} of layout.boxes){
      draw(photos[slot].pic,x,y,w,h)
      if(multi)block(op.p[slot].hex,x,y+h,w,layout.strip)
      if(th.photoBorder){ctx.strokeStyle=th.photoBorder;ctx.lineWidth=1.5;ctx.strokeRect(x+.75,y+.75,w-1.5,h+(multi?layout.strip:0)-1.5)}
    }
    if(multi){
      text(caption,48,bottom-25,39,700,th.ink,675)
      text(T('poster.canvasWalkQual',{status,n:count}),1152,bottom-27,29,600,th.accent,395,'right')
    }
    const topColors=multi?collage.map(c=>c.v):photo.p
    const underColors=multi?op.p:pairedTargets(r)
    for(const [i,p]of [topColors,underColors].entries()){
      const w=(iw+th.swatchGap)/5
      p.forEach((t,j)=>{
        const x=48+w*j,y=bottom+4+i*(th.swatchH+4)
        block(t.hex,x,y,w-th.swatchGap,th.swatchH)
        if(th.light){ctx.strokeStyle='#171E261A';ctx.lineWidth=1;ctx.strokeRect(x+.5,y+.5,w-th.swatchGap-1,th.swatchH-1)}
        if(postStyle.showHex)text(t.hex,x+(w-th.swatchGap)/2,y+Math.round(th.swatchH*.67),th.swatchH<44?20:24,650,P.ink(t.hex),180,'center',true)
      })
    }
    const glow=ctx.createRadialGradient(875,band+238,0,875,band+238,550)
    glow.addColorStop(0,th.glow0);glow.addColorStop(1,th.glow1)
    block(glow,48,band+18,iw,480+extra)
    const tint=ctx.createLinearGradient(380,0,1050,0)
    tint.addColorStop(0,th.cardBg);tint.addColorStop(1,op.tint+(th.darkCard?'33':'22'))
    block(tint,48,band+18,iw,480+extra)
    if(th.cardBorder&&!th.darkCard){ctx.strokeStyle=th.cardBorder;ctx.lineWidth=1.5;ctx.strokeRect(48.75,band+18.75,iw-1.5,480+extra-1.5)}
    for(let i=0;i<18;i++)block(th.gridLine,506+36*i,band+18,1,480)
    for(let i=0;i<13;i++)block(th.gridLine,506,band+34+36*i,646,1)
    block(th.cardAccent,48,band+59,7,29)
    const oName=opLabel(op),oSub=opSubLabel(op),oTitle=skinLabel(op),oLine=lineLabel(op)
    text(jobLabel(op.job)+'   /   '+op.no,82,84+band,26,650,th.cardAccent,420)
    text(oName,78,band+184,oName.length>12?64:84,800,th.cardInk,470)
    text(oSub,82,band+230,31,500,th.cardMuted,465,'left',true)
    text(oTitle,82,band+310,38,700,th.cardInk,470)
    text(oLine,82,band+353,25,550,th.cardMuted,470)
    const w=87
    op.p.forEach((t,j)=>{
      block(t.hex,82+j*w,band+389,w,32)
      if(!th.darkCard){ctx.strokeStyle='#171E261E';ctx.lineWidth=1;ctx.strokeRect(82+j*w+.5,band+389.5,w-1,31)}
    })
    lines.forEach((s,i)=>text(s,82,band+465+32*i,22,500,th.cardMuted,460))
    draw(art,558,band+23,581,471,!th.darkCard)
    if(metaLine){
      block(th.accent,48,H-124,4,22)
      text(metaLine,64,H-105,22,600,th.ink,iw-20,'left',true)
    }
    text(multi?oName+' · '+oTitle:caption,48,H-66,28,600,th.ink,710)
    text(illustrated?T('poster.canvasFan'):T('poster.canvasDemo'),1152,H-66,22,450,th.muted,380,'right')
    text(illustrated?T('poster.canvasGame'):T('poster.canvasOrig'),48,H-27,22,600,th.accent,388)
    text(illustrated?T('poster.canvasCopy'):T('poster.canvasCrane'),1152,H-27,22,500,th.muted,690,'right')
    try{
      return await new Promise(resolve=>ctx.canvas.toBlob(resolve,'image/png'))
    }finally{
      ctx.canvas.width=ctx.canvas.height=1
    }
  }
}

// Pure layout for 9:16 (1080x1920) portable pocket swatch cards with top lock-screen clock clearance.
function pocketCardLayout(style='art'){
  const W=1080,H=1920,margin=56,iw=W-margin*2
  if(style==='minimal'){
    const top=240,foot=168,bandH=Math.floor((H-top-foot)/5)
    const bands=Array.from({length:5},(_,i)=>({slot:i,x:0,y:top+i*bandH,w:W,h:i===4?H-foot-(top+i*bandH):bandH}))
    return {W,H,margin,iw,top,footY:H-foot,bands,artBox:null}
  }
  const headY=150,artTop=244,artH=640,bandTop=924,gap=16,cardH=144
  const bands=Array.from({length:5},(_,i)=>({slot:i,x:margin,y:bandTop+i*(cardH+gap),w:iw,h:cardH}))
  return {W,H,margin,iw,headY,artBox:{x:margin,y:artTop,w:iw,h:artH},bands,footY:bandTop+5*(cardH+gap)+28}
}

async function pocketCard(op){
  if(!op)return
  let style='art',generation=0
  modal(T('pocket.modalTitle'),`
    <div id="pocketStyle" class="postScope" role="group" aria-label="${esc(T('pocket.styleAria'))}">
      <button type="button" data-pstyle="art" aria-pressed="true">${esc(T('pocket.styleArt'))}</button>
      <button type="button" data-pstyle="minimal" aria-pressed="false">${esc(T('pocket.styleMinimal'))}</button>
    </div>
    <div id="loading" role="status">${esc(T('poster.loading'))}</div>
    <div id="postFrame" hidden><img class="post pocketPost" id="poster" alt="${esc(T('pocket.modalTitle'))}" tabindex="0" role="button" aria-label="${esc(T('poster.zoomInAria'))}"></div>
    <div id="postControls" hidden>
      <div class="row"><b id="postTitle">${esc(opLabel(op))} · ${esc(skinLabel(op))}</b><button id="zoomCard">${esc(T('poster.zoomIn'))}</button></div>
      <p id="postNote"></p>
      <p class="postRights" id="postRights" hidden></p>
      <div class="actions"><a class="btn primary" id="download">${esc(T('pocket.download'))}</a><button class="btn light" id="share" hidden>${esc(T('poster.share'))}</button></div>
      <button class="full soft" data-back>${esc(T('pocket.back'))}</button>
    </div>`)
  $('dialog').classList.add('postcard')
  const preview=$('poster'),frame=$('postFrame')
  function zoom(on){
    frame.classList.toggle('zoomed',on)
    $('zoomCard').textContent=on?T('poster.zoomOut'):T('poster.zoomIn')
    preview.setAttribute('aria-label',on?T('poster.zoomOut'):T('poster.zoomInAria'))
    frame.scrollTop=0;frame.scrollLeft=0
  }
  $('zoomCard').onclick=()=>zoom(!frame.classList.contains('zoomed'))
  preview.onclick=()=>$('zoomCard').click()
  preview.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('zoomCard').click()}}
  $('pocketStyle').onclick=e=>{
    const b=e.target.closest('[data-pstyle]')
    if(!b||style===b.dataset.pstyle)return
    style=b.dataset.pstyle
    for(const btn of $('pocketStyle').children)btn.setAttribute('aria-pressed',String(btn.dataset.pstyle===style))
    render()
  }
  const safeFile=s=>s.replace(/[\\/:*?"<>|]/g,'_')
  async function paintPocket(art,mark,illustrated){
    const lay=pocketCardLayout(style)
    const {W,H,margin,iw}=lay
    const ctx=canvas(W,H)
    ctx.imageSmoothingQuality='high'
    const sans=I18n.fontSans()
    const mono='Consolas, "DejaVu Sans Mono", monospace'
    const block=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
    const text=(s,x,y,size,weight=500,color='#f1f7fb',max=960,align='left',isMono=false)=>{
      ctx.fillStyle=color;ctx.textAlign=align
      ctx.font=(Math.round(weight/100)*100)+' '+size+'px '+(isMono?mono:sans)
      ctx.fillText(s,x,y,max)
    }
    const oName=opLabel(op),oSub=opSubLabel(op)||op.no,oTitle=skinLabel(op)
    const sig=attribution(op)
    const pctText=t=>(t.w<.02?(t.w*100).toFixed(1):Math.round(t.w*100))+'%'

    block('#0e141b',0,0,W,H)
    if(style==='minimal'){
      // Minimalist 5-band full-bleed phone wallpaper with top clock safe zone
      ctx.drawImage(mark,margin,88,52,52)
      text('Terra Palette',margin+68,124,32,750,'#eaf3fa',480)
      text(T('pocket.canvasHead'),W-margin,122,22,600,'#7dd7fa',460,'right')
      text(oName+' · '+oTitle,margin,196,34,750,'#ffffff',iw)
      for(const b of lay.bands){
        const t=op.p[b.slot],ink=P.ink(t.hex),hint=hintFor(t)
        const softInk=/^#[def]/i.test(ink)?'#ffffffd8':'#11161dc8'
        block(t.hex,b.x,b.y,b.w,b.h)
        text(t.hex,margin,b.y+96,52,750,ink,340,'left',true)
        const tag=t.accent?T('detail.accent'):T('detail.main')
        text(tag+'  ·  '+pctText(t),margin,b.y+148,26,600,softInk,340)
        text(hint.name,W-margin,b.y+96,42,750,ink,520,'right')
        text(T('pocket.canvasCue',{subject:hint.subject}),W-margin,b.y+148,25,500,softInk,560,'right')
      }
      text(oName+'  ·  '+oTitle+'  /  '+jobLabel(op.job)+'  ·  '+op.no,margin,lay.footY+62,25,650,'#e5eff7',iw)
      text(illustrated?T('poster.canvasGame')+'  ·  '+T('poster.canvasFan'):T('poster.canvasOrig'),margin,lay.footY+108,21,550,'#7dd7fa',iw)
      text(illustrated?T('poster.canvasCopy'):T('poster.canvasCrane'),margin,lay.footY+142,19,450,'#9ab0c0',iw)
    }else{
      // Illustrated 9:16 pocket palette card
      const bg=ctx.createLinearGradient(0,0,W,H)
      bg.addColorStop(0,'#0e151e');bg.addColorStop(.45,'#15202c');bg.addColorStop(1,'#0d131a')
      block(bg,0,0,W,H)
      // Top header below lock-screen clock safe area
      ctx.drawImage(mark,margin,lay.headY-12,56,56)
      text('Terra Palette',margin+74,lay.headY+28,36,750,'#f2f8fc',460)
      text(T('pocket.canvasHead'),W-margin,lay.headY+26,23,650,'#5bd7ff',480,'right')

      // Operator art hero stage
      const box=lay.artBox
      const [,,sky,horizon]=op.p.slice().sort((a,b)=>a.l[0]-b.l[0]).map(t=>t.hex)
      const sg=ctx.createLinearGradient(box.x,box.y,box.x+box.w,box.y+box.h)
      sg.addColorStop(0,'#131c26');sg.addColorStop(.55,sky+'55');sg.addColorStop(1,horizon+'40')
      block(sg,box.x,box.y,box.w,box.h)
      const fade=ctx.createLinearGradient(box.x,box.y,box.x+box.w*.62,box.y)
      fade.addColorStop(0,'#0f161fe8');fade.addColorStop(.72,'#0f161f99');fade.addColorStop(1,'#0f161f00')
      block(fade,box.x,box.y,box.w,box.h)
      // Draw artwork cleanly on right side
      const aw=box.w*.60,ah=box.h-24,ax=box.x+box.w-aw-12,ay=box.y+12
      const k=Math.min(aw/art.naturalWidth,ah/art.naturalHeight),dw=art.naturalWidth*k,dh=art.naturalHeight*k
      ctx.save();ctx.beginPath();ctx.rect(box.x,box.y,box.w,box.h);ctx.clip()
      ctx.drawImage(art,ax+(aw-dw)/2,ay+(ah-dh)/2,dw,dh)
      ctx.restore()
      ctx.strokeStyle='#ffffff24';ctx.lineWidth=2;ctx.strokeRect(box.x+1,box.y+1,box.w-2,box.h-2)
      // Left-side operator identity plate
      block('#5bd7ff',box.x+28,box.y+46,7,32)
      text(jobLabel(op.job)+'  /  '+op.no,box.x+50,box.y+72,25,650,'#7dd7fa',380)
      text(oName,box.x+28,box.y+210,oName.length>10?54:72,800,'#ffffff',440)
      text(oSub,box.x+30,box.y+258,25,500,'#b5c8d8',430,'left',true)
      text(oTitle,box.x+28,box.y+342,36,700,'#f0f6fb',430)
      text(lineLabel(op),box.x+28,box.y+388,24,500,'#9bb0c2',430)
      // Mini 5-color strip inside card
      const mw=64
      op.p.forEach((t,j)=>block(t.hex,box.x+28+j*mw,box.y+444,mw-4,22))
      text(sig,box.x+28,box.y+box.h-34,21,500,'#9ab0c0',440)

      // 5 generous horizontal outdoor swatch cue cards
      for(const b of lay.bands){
        const t=op.p[b.slot],ink=P.ink(t.hex),hint=hintFor(t)
        block('#16202b',b.x,b.y,b.w,b.h)
        ctx.strokeStyle='#ffffff1c';ctx.lineWidth=1.5;ctx.strokeRect(b.x+.75,b.y+.75,b.w-1.5,b.h-1.5)
        const swW=296
        block(t.hex,b.x,b.y,swW,b.h)
        text(t.hex,b.x+swW/2,b.y+82,36,750,ink,swW-24,'center',true)
        const tag=t.accent?T('detail.accent'):T('detail.main')
        const subInk=/^#[def]/i.test(ink)?'#ffffffd8':'#11161dc8'
        text(tag+' · '+pctText(t),b.x+swW/2,b.y+120,22,600,subInk,swW-24,'center')
        // Right side outdoor shooting cue
        const rx=b.x+swW+32,rmax=b.w-swW-56
        text(hint.name,rx,b.y+64,34,750,'#f2f8fc',rmax)
        text(T('pocket.canvasCue',{subject:hint.subject}),rx,b.y+112,25,500,'#b6c8d7',rmax)
        text('0'+(b.slot+1),b.x+b.w-26,b.y+54,24,700,'#5bd7ff66',60,'right',true)
      }

      // Clean bottom copyright footer
      text(illustrated?T('poster.canvasGame')+'  ·  '+T('poster.canvasFan'):T('poster.canvasOrig'),margin,lay.footY+44,22,600,'#5bd7ff',iw)
      text(illustrated?T('poster.canvasCopy'):T('poster.canvasCrane'),margin,lay.footY+84,20,450,'#9ab0c0',iw)
    }
    try{
      return await new Promise(resolve=>ctx.canvas.toBlob(resolve,'image/png'))
    }finally{
      ctx.canvas.width=ctx.canvas.height=1
    }
  }
  async function render(){
    const id=++generation
    const active=()=>$('dialog').open&&$('poster')===preview&&id===generation
    const styleLabel=style==='minimal'?T('pocket.styleMinimal'):T('pocket.styleArt')
    const name=safeFile('TerraPalette-'+T('pocket.fileTag')+'-'+opLabel(op)+'-'+skinLabel(op)+'-'+styleLabel+'.png')
    zoom(false)
    if(posterUrl){URL.revokeObjectURL(posterUrl);posterUrl=null}
    preview.removeAttribute('src')
    $('download').removeAttribute('href')
    $('share').onclick=null
    $('share').hidden=frame.hidden=$('postControls').hidden=true
    $('loading').hidden=false
    $('loading').textContent=T('poster.loading')
    try{
      const illustrated=drawsArt&&op.hasArt
      const [mark,art]=await Promise.all([imageFrom(logoUrl),style==='art'?imageFrom(artUrl(op)):Promise.resolve(null)])
      if(!active())return
      const blob=await paintPocket(art,mark,illustrated)
      if(!active())return
      if(!blob)throw Error('PNG')
      posterUrl=URL.createObjectURL(blob);preview.src=posterUrl
      await preview.decode()
      if(!active())return
      $('download').href=posterUrl;$('download').download=name
      $('postNote').textContent=style==='minimal'?T('pocket.noteMinimal'):T('pocket.noteArt')
      const el=$('postRights')
      if(illustrated&&style==='art'){
        el.hidden=false
        el.innerHTML=T('poster.rightsHtml',{credits:esc('ILLUST.  '+(op.by?.trim()||T('art.artistUnknown')))})
      }else{el.hidden=true;el.textContent=''}
      $('loading').hidden=true;frame.hidden=$('postControls').hidden=false
      if(navigator.canShare&&navigator.share){
        try{
          const files=[new File([blob],name,{type:'image/png'})]
          if(navigator.canShare({files})){
            $('share').hidden=false
            $('share').onclick=async()=>{try{await navigator.share({files})}catch(e){if(e.name!=='AbortError')say(T('poster.shareFallback'))}}
          }
        }catch{}
      }
    }catch{
      if(!active())return
      $('loading').innerHTML=`${esc(T('poster.fail'))}<button id="retry" class="btn light">${esc(T('poster.retry'))}</button>`
      $('retry').onclick=render
    }
  }
  await render()
}

// Pure layout for 4:5 (1080x1350) static Color Challenge invitation card.
function challengeCardLayout(){
  const W=1080,H=1350,margin=52,iw=W-margin*2
  const heroBox={x:margin,y:122,w:iw,h:476}
  const bandTop=622,gap=10,rowH=90
  const bands=Array.from({length:5},(_,i)=>({slot:i,x:margin,y:bandTop+i*(rowH+gap),w:iw,h:rowH}))
  const ctaBox={x:margin,y:bandTop+5*(rowH+gap)+10,w:iw,h:100}
  const footY=ctaBox.y+ctaBox.h+34
  return {W,H,margin,iw,heroBox,bands,ctaBox,footY}
}

async function challengeCard(op){
  if(!op)return
  const shareUrl=challengeUrl(op)
  let theme=readDefaultPostcardTheme()==='gallery'?'gallery':'dark',generation=0
  modal(T('challenge.shareTitle'),`
    <div class="challengeLinkCard">
      <div class="challengeLinkLabel">${esc(T('challenge.linkLabel'))}</div>
      <div class="challengeLinkRow">
        <input id="challengeUrlInput" type="text" readonly value="${esc(shareUrl)}" aria-label="${esc(T('challenge.linkLabel'))}">
        <button type="button" id="copyChallengeUrl" class="btn primary">${esc(T('challenge.copyLink'))}</button>
        <button type="button" id="shareChallengeUrl" class="btn light" hidden>${esc(T('challenge.shareLink'))}</button>
      </div>
    </div>
    <div id="challengeTheme" class="postScope" role="group" aria-label="${esc(T('poster.themeAria'))}">
      <button type="button" data-ctheme="dark" aria-pressed="${theme==='dark'}">${esc(T('poster.themeDark'))}</button>
      <button type="button" data-ctheme="gallery" aria-pressed="${theme==='gallery'}">${esc(T('poster.themeGallery'))}</button>
    </div>
    <div id="loading" role="status">${esc(T('poster.loading'))}</div>
    <div id="postFrame" hidden><img class="post challengePost" id="poster" alt="${esc(T('challenge.cardAlt'))}" tabindex="0" role="button" aria-label="${esc(T('poster.zoomInAria'))}"></div>
    <div id="postControls" hidden>
      <div class="row"><b id="postTitle">${esc(opLabel(op))} · ${esc(skinLabel(op))}</b><button id="zoomCard">${esc(T('poster.zoomIn'))}</button></div>
      <p id="postNote">${esc(T('challenge.shareNote'))}</p>
      <p class="postRights" id="postRights" hidden></p>
      <div class="actions"><a class="btn primary" id="download">${esc(T('challenge.downloadCard'))}</a><button class="btn light" id="share" hidden>${esc(T('poster.share'))}</button></div>
      <button class="full soft" data-back>${esc(T('pocket.back'))}</button>
    </div>`)
  $('dialog').classList.add('postcard')
  const preview=$('poster'),frame=$('postFrame')
  function zoom(on){
    frame.classList.toggle('zoomed',on)
    $('zoomCard').textContent=on?T('poster.zoomOut'):T('poster.zoomIn')
    preview.setAttribute('aria-label',on?T('poster.zoomOut'):T('poster.zoomInAria'))
    frame.scrollTop=0;frame.scrollLeft=0
  }
  $('zoomCard').onclick=()=>zoom(!frame.classList.contains('zoomed'))
  preview.onclick=()=>$('zoomCard').click()
  preview.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('zoomCard').click()}}
  $('challengeUrlInput').onclick=e=>e.target.select()
  $('copyChallengeUrl').onclick=async()=>{
    try{
      await navigator.clipboard.writeText(shareUrl)
      say(T('challenge.copied'))
    }catch{
      $('challengeUrlInput').select()
      let ok=false
      try{ok=document.execCommand('copy')}catch{}
      if(ok)say(T('challenge.copied'))
      else window.prompt(T('challenge.copyPrompt'),shareUrl)
    }
  }
  if(navigator.share){
    $('shareChallengeUrl').hidden=false
    $('shareChallengeUrl').onclick=async()=>{
      try{
        await navigator.share({
          title:T('challenge.shareWebTitle',{name:opLabel(op),title:skinLabel(op)}),
          text:T('challenge.shareWebText',{name:opLabel(op),title:skinLabel(op)}),
          url:shareUrl
        })
      }catch(e){if(e.name!=='AbortError')say(T('challenge.copied'))}
    }
  }
  $('challengeTheme').onclick=e=>{
    const b=e.target.closest('[data-ctheme]')
    if(!b||theme===b.dataset.ctheme)return
    theme=b.dataset.ctheme
    for(const btn of $('challengeTheme').children)btn.setAttribute('aria-pressed',String(btn.dataset.ctheme===theme))
    render()
  }
  const safeFile=s=>s.replace(/[\\/:*?"<>|]/g,'_')
  async function paintChallenge(art,mark,illustrated){
    const lay=challengeCardLayout(),th=postcardThemeSpec(theme)
    const {W,H,margin,iw,heroBox,bands,ctaBox,footY}=lay
    const ctx=canvas(W,H)
    ctx.imageSmoothingQuality='high'
    const sans=I18n.fontSans()
    const mono='Consolas, "DejaVu Sans Mono", monospace'
    const block=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
    const text=(s,x,y,size,weight=500,color=th.ink,max=960,align='left',isMono=false)=>{
      ctx.fillStyle=color;ctx.textAlign=align
      ctx.font=(Math.round(weight/100)*100)+' '+size+'px '+(isMono?mono:sans)
      ctx.fillText(s,x,y,max)
    }
    const oName=opLabel(op),oSub=opSubLabel(op)||op.no,oTitle=skinLabel(op)
    const sig=attribution(op)
    const pctText=t=>(t.w<.02?(t.w*100).toFixed(1):Math.round(t.w*100))+'%'

    // Background & optional museum frame
    block(th.bg,0,0,W,H)
    if(th.paperBorder){ctx.strokeStyle=th.paperBorder;ctx.lineWidth=2;ctx.strokeRect(18,18,W-36,H-36)}
    drawLogoMark(ctx,mark,margin,38,54,th.logoBadge)
    text('Terra Palette',margin+70,76,34,750,th.ink,420)
    text(T('challenge.canvasHead'),W-margin,74,23,650,th.accent,480,'right')

    // Hero operator panel
    const [,,sky,horizon]=op.p.slice().sort((a,b)=>a.l[0]-b.l[0]).map(t=>t.hex)
    const sg=ctx.createLinearGradient(heroBox.x,heroBox.y,heroBox.x+heroBox.w,heroBox.y+heroBox.h)
    if(th.light){
      sg.addColorStop(0,'#FBF8F2');sg.addColorStop(.62,sky+'24');sg.addColorStop(1,horizon+'20')
    }else{
      sg.addColorStop(0,'#131D28');sg.addColorStop(.55,sky+'52');sg.addColorStop(1,horizon+'3A')
    }
    block(sg,heroBox.x,heroBox.y,heroBox.w,heroBox.h)
    const fade=ctx.createLinearGradient(heroBox.x,heroBox.y,heroBox.x+heroBox.w*.62,heroBox.y)
    if(th.light){fade.addColorStop(0,'#FBF8F2F2');fade.addColorStop(.72,'#FBF8F2AA');fade.addColorStop(1,'#FBF8F200')}
    else{fade.addColorStop(0,'#0F1720EB');fade.addColorStop(.72,'#0F172099');fade.addColorStop(1,'#0F172000')}
    block(fade,heroBox.x,heroBox.y,heroBox.w,heroBox.h)
    const aw=heroBox.w*.56,ah=heroBox.h-20,ax=heroBox.x+heroBox.w-aw-12,ay=heroBox.y+10
    const k=Math.min(aw/art.naturalWidth,ah/art.naturalHeight),dw=art.naturalWidth*k,dh=art.naturalHeight*k
    ctx.save();ctx.beginPath();ctx.rect(heroBox.x,heroBox.y,heroBox.w,heroBox.h);ctx.clip()
    if(th.light){ctx.shadowColor='rgba(18,26,36,0.16)';ctx.shadowBlur=18;ctx.shadowOffsetY=7}
    ctx.drawImage(art,ax+(aw-dw)/2,ay+(ah-dh)/2,dw,dh)
    ctx.restore()
    ctx.strokeStyle=th.cardBorder;ctx.lineWidth=1.5;ctx.strokeRect(heroBox.x+.75,heroBox.y+.75,heroBox.w-1.5,heroBox.h-1.5)
    // Left identity text inside hero box
    block(th.cardAccent,heroBox.x+26,heroBox.y+38,7,30)
    text(jobLabel(op.job)+'  /  '+op.no,heroBox.x+46,heroBox.y+63,23,650,th.cardAccent,380)
    text(oName,heroBox.x+26,heroBox.y+172,oName.length>10?50:66,800,th.cardInk,430)
    text(oSub,heroBox.x+28,heroBox.y+214,23,500,th.cardMuted,420,'left',true)
    text(oTitle,heroBox.x+26,heroBox.y+282,34,700,th.cardInk,420)
    text(lineLabel(op),heroBox.x+26,heroBox.y+324,22,500,th.cardMuted,420)
    const mw=64
    op.p.forEach((t,j)=>{
      block(t.hex,heroBox.x+26+j*mw,heroBox.y+368,mw-4,20)
      if(th.light){ctx.strokeStyle='#171E2622';ctx.lineWidth=1;ctx.strokeRect(heroBox.x+26+j*mw+.5,heroBox.y+368.5,mw-5,19)}
    })
    text(sig,heroBox.x+26,heroBox.y+heroBox.h-28,20,500,th.cardMuted,430)

    // 5 target swatch rows
    for(const b of bands){
      const t=op.p[b.slot],ink=P.ink(t.hex),hint=hintFor(t)
      const subInk=/^#[def]/i.test(ink)?'#ffffffd8':'#11161dc8'
      block(th.light?'#FBF8F2':'#16202B',b.x,b.y,b.w,b.h)
      ctx.strokeStyle=th.cardBorder;ctx.lineWidth=1.2;ctx.strokeRect(b.x+.6,b.y+.6,b.w-1.2,b.h-1.2)
      const swW=256
      block(t.hex,b.x,b.y,swW,b.h)
      if(th.light){ctx.strokeStyle='#171E261E';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(b.x+swW+.5,b.y);ctx.lineTo(b.x+swW+.5,b.y+b.h);ctx.stroke()}
      text(t.hex,b.x+swW/2,b.y+48,31,750,ink,swW-20,'center',true)
      const tag=t.accent?T('detail.accent'):T('detail.main')
      text(tag+' · '+pctText(t),b.x+swW/2,b.y+75,18,600,subInk,swW-20,'center')
      const rx=b.x+swW+26,rmax=b.w-swW-94
      text(hint.name,rx,b.y+40,28,750,th.ink,rmax)
      text(T('pocket.canvasCue',{subject:hint.subject}),rx,b.y+71,21,500,th.muted,rmax)
      text('0'+(b.slot+1),b.x+b.w-22,b.y+54,22,700,th.light?'#1B6E8C55':'#5BD7FF66',50,'right',true)
    }

    // Call-to-action banner
    block(th.light?'#EAE3D5':'#152534',ctaBox.x,ctaBox.y,ctaBox.w,ctaBox.h)
    block(th.accent,ctaBox.x,ctaBox.y,7,ctaBox.h)
    text(T('challenge.canvasCta'),ctaBox.x+28,ctaBox.y+43,25,700,th.ink,ctaBox.w-48)
    const shortLink=shareUrl.replace(/^https?:\/\//,'')
    text(shortLink,ctaBox.x+28,ctaBox.y+79,20,600,th.accent,ctaBox.w-48,'left',true)

    // Bottom copyright lines (stacked cleanly so long EN/JA attributions never collide)
    text(illustrated?T('poster.canvasGame')+'  ·  '+T('poster.canvasFan'):T('poster.canvasOrig'),margin,footY,21,600,th.accent,iw)
    text(illustrated?T('poster.canvasCopy'):T('poster.canvasCrane'),margin,footY+34,19,450,th.muted,iw)

    try{
      return await new Promise(resolve=>ctx.canvas.toBlob(resolve,'image/png'))
    }finally{
      ctx.canvas.width=ctx.canvas.height=1
    }
  }
  async function render(){
    const id=++generation
    const active=()=>$('dialog').open&&$('poster')===preview&&id===generation
    const name=safeFile('TerraPalette-'+T('challenge.fileTag')+'-'+opLabel(op)+'-'+skinLabel(op)+(theme==='gallery'?'-'+T('poster.themeGallery'):'')+'.png')
    zoom(false)
    if(posterUrl){URL.revokeObjectURL(posterUrl);posterUrl=null}
    preview.removeAttribute('src')
    $('download').removeAttribute('href')
    $('share').onclick=null
    $('share').hidden=frame.hidden=$('postControls').hidden=true
    $('loading').hidden=false
    $('loading').textContent=T('poster.loading')
    try{
      const illustrated=drawsArt&&op.hasArt
      const [mark,art]=await Promise.all([imageFrom(logoUrl),imageFrom(artUrl(op))])
      if(!active())return
      const blob=await paintChallenge(art,mark,illustrated)
      if(!active())return
      if(!blob)throw Error('PNG')
      posterUrl=URL.createObjectURL(blob);preview.src=posterUrl
      await preview.decode()
      if(!active())return
      $('download').href=posterUrl;$('download').download=name
      const el=$('postRights')
      if(illustrated){
        el.hidden=false
        el.innerHTML=T('poster.rightsHtml',{credits:esc('ILLUST.  '+(op.by?.trim()||T('art.artistUnknown')))})
      }else{el.hidden=true;el.textContent=''}
      $('loading').hidden=true;frame.hidden=$('postControls').hidden=false
      if(navigator.canShare&&navigator.share){
        try{
          const files=[new File([blob],name,{type:'image/png'})]
          if(navigator.canShare({files})){
            $('share').hidden=false
            $('share').onclick=async()=>{try{await navigator.share({files})}catch(e){if(e.name!=='AbortError')say(T('poster.shareFallback'))}}
          }
        }catch{}
      }
    }catch{
      if(!active())return
      $('loading').innerHTML=`${esc(T('poster.fail'))}<button id="retry" class="btn light">${esc(T('poster.retry'))}</button>`
      $('retry').onclick=render
    }
  }
  await render()
}
