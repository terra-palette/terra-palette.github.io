'use strict'
// Photos are never cropped. "slot" is the target index even when a different
// image leads the composition. The colour strip travels with that exact image.
const logoUrl='logo.svg'
const layoutNames=()=>({auto:T('poster.layoutAuto'),hero:T('poster.layoutHero'),long:T('poster.layoutLong')})
const multiLayoutNames=()=>({row:T('poster.multiRow'),hero:T('poster.multiHero'),grid:T('poster.multiGrid')})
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
  const layouts=layoutNames(),multiLayouts=multiLayoutNames()
  let mode='auto',generation=0,layout,artLayout
  let hero=photos.reduce((best,p,i)=>p.w/p.h>photos[best].w/photos[best].h?i:best,0)
  const showLayoutToggle=multi||canGroup
  modal(T('poster.modalTitle'),`<div class="row postHeading"><span id="postHeadingLabel">${esc(label)}</span>${showLayoutToggle?'<button id="layoutToggle" aria-controls="layoutList" aria-expanded="false">'+icon('layers')+esc(T('poster.layoutBtn'))+'</button>':''}</div>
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
    </div>`)
  $('dialog').classList.add('postcard')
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
    const name=safeFile(isGroup
      ?'TerraPalette-'+tier.title+'-'+pickedOps.map(opLabel).join('-')+'-'+multiLayouts[groupMode]+'.png'
      :'TerraPalette-'+opLabel(op)+'-'+skinLabel(op)+(multi?'-'+T('poster.fileWalk')+'-'+layouts[mode]+(mode==='hero'?'-'+(hero+1):''):'')+'.png')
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
    const W=1200,margin=48,iw=W-2*margin
    const sans=I18n.fontSans()
    const illustrated=opsList.some(o=>drawsArt&&o.hasArt)
    const credits=[...new Set(opsList.map(o=>drawsArt&&o.hasArt?(o.by?.trim()||T('art.artistUnknown')):T('art.craneCredit')))]
    const creditLine=(illustrated?'ILLUST.  ':'')+credits.join(' / ')
    const creditLines=wrapLines(creditLine,iw,'500 21px '+sans)
    const bottom=layout.bottom
    const swatchY=bottom+8
    const artTop=swatchY+74
    artLayout=multiArtLayout(opsList.length,groupMode,groupHero,artTop)
    const footTop=artLayout.bottom+24
    const creditH=creditLines.length*28
    const H=footTop+creditH+112
    const ctx=canvas(W,H)
    ctx.imageSmoothingQuality='high'
    const block=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
    const ink='#10161d',white='#f1f7fb',blue='#5bd7ff',muted='#afbfca'
    function text(s,x,y,size,weight=500,color=white,max=1100,align='left',mono=false){
      ctx.fillStyle=color;ctx.textAlign=align
      ctx.font=(Math.round(weight/100)*100)+' '+size+'px '+(mono?'Consolas, "DejaVu Sans Mono", monospace':sans)
      ctx.fillText(s,x,y,max)
    }
    function draw(pic,x,y,w,h){
      const k=Math.min(w/pic.naturalWidth,h/pic.naturalHeight),dw=pic.naturalWidth*k,dh=pic.naturalHeight*k
      ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip()
      ctx.drawImage(pic,x+(w-dw)/2,y+(h-dh)/2,dw,dh)
      ctx.restore()
    }
    block(ink,0,0,W,H)
    ctx.drawImage(mark,margin,28,62,62)
    text('Terra Palette',126,75,41,750)
    const tierHeader=I18n.lang==='en'?tier.en:tier.title+'    /    '+tier.en
    text(tierHeader,1152,72,24,650,blue,615,'right')
    for(const {slot,x,y,w,h} of layout.boxes)draw(photos[slot].pic,x,y,w,h)
    // Photo extracted swatches bar
    const swW=(iw+4)/Math.max(1,photo.p.length)
    photo.p.forEach((t,j)=>{
      const x=margin+swW*j
      block(t.hex,x,swatchY,swW-4,50)
      text(t.hex,x+(swW-4)/2,swatchY+33,22,650,P.ink(t.hex),180,'center',true)
    })
    // Operator cards
    for(const box of artLayout.boxes){
      const o=opsList[box.slot],art=arts[box.slot]
      const oName=opLabel(o),oSub=opSubLabel(o),oTitle=skinLabel(o)
      const g=ctx.createLinearGradient(box.x,box.y,box.x+box.w,box.y+box.h)
      g.addColorStop(0,'#17212b');g.addColorStop(1,o.tint+'38')
      block(g,box.x,box.y,box.w,box.h)
      ctx.strokeStyle='#ffffff26';ctx.lineWidth=1;ctx.strokeRect(box.x+.5,box.y+.5,box.w-1,box.h-1)
      if(box.lead){
        block(blue,box.x,box.y+34,6,26)
        text(jobLabel(o.job)+'  /  '+o.no,box.x+24,box.y+56,22,650,blue,420)
        text(oName,box.x+22,box.y+146,oName.length>12?52:66,800,white,440)
        text(oSub,box.x+24,box.y+186,24,500,muted,430,'left',true)
        text(oTitle,box.x+24,box.y+250,32,700,white,440)
        const bw=78
        o.p.forEach((t,j)=>block(t.hex,box.x+24+j*bw,box.y+308,bw,28))
        draw(art,box.x+500,box.y+12,box.w-518,box.h-24)
      }else{
        const pad=12,barH=18,infoH=76
        const artH=Math.max(100,box.h-infoH-barH-pad*2)
        draw(art,box.x+pad,box.y+pad,box.w-pad*2,artH)
        const baseY=box.y+pad+artH+28
        text(oName,box.x+pad,baseY,box.w<230?24:30,750,white,box.w-pad*2)
        text(oTitle,box.x+pad,baseY+28,box.w<230?17:20,500,muted,box.w-pad*2)
        const sw=(box.w-pad*2)/5
        o.p.forEach((t,j)=>block(t.hex,box.x+pad+j*sw,box.y+box.h-pad-barH,sw,barH))
      }
    }
    creditLines.forEach((s,i)=>text(s,margin,footTop+22+i*28,21,500,muted,iw))
    text(T('poster.canvasMultiCount',{caption,n:coMembers.length}),margin,H-64,26,600,white,710)
    text(illustrated?T('poster.canvasFan'):T('poster.canvasDemo'),1152,H-64,22,450,muted,380,'right')
    text(illustrated?T('poster.canvasGame'):T('poster.canvasOrig'),margin,H-26,22,600,blue,388)
    text(illustrated?T('poster.canvasCopy'):T('poster.canvasCrane'),1152,H-26,22,500,muted,690,'right')
    try{
      return await new Promise(resolve=>ctx.canvas.toBlob(resolve,'image/png'))
    }finally{
      ctx.canvas.width=ctx.canvas.height=1
    }
  }
  async function paint(art,mark,signature,illustrated){
    const W=1200,margin=48,iw=W-2*margin
    const sans=I18n.fontSans()
    const lines=wrapLines(signature,460,'500 22px '+sans)
    const extra=(lines.length-1)*32,bottom=layout.bottom+(multi?82:0),band=bottom+116,H=band+620+extra
    const ctx=canvas(W,H)
    ctx.imageSmoothingQuality='high'
    const block=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
    const ink='#10161d',white='#f1f7fb',blue='#5bd7ff',muted='#afbfca'
    function text(s,x,y,size,weight=500,color=white,max=1100,align='left',mono=false){
      ctx.fillStyle=color;ctx.textAlign=align
      ctx.font=(Math.round(weight/100)*100)+' '+size+'px '+(mono?'Consolas, "DejaVu Sans Mono", monospace':sans)
      ctx.fillText(s,x,y,max)
    }
    function draw(pic,x,y,w,h){
      const k=Math.min(w/pic.naturalWidth,h/pic.naturalHeight),dw=pic.naturalWidth*k,dh=pic.naturalHeight*k
      ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip()
      ctx.drawImage(pic,x+(w-dw)/2,y+(h-dh)/2,dw,dh)
      ctx.restore()
    }
    block(ink,0,0,W,H)
    ctx.drawImage(mark,margin,28,62,62)
    text('Terra Palette',126,75,41,750)
    text(multi?T('poster.canvasWalkHead'):T('poster.canvasSingleHead'),1152,72,25,650,muted,615,'right')
    for(const {slot,x,y,w,h} of layout.boxes){
      draw(photos[slot].pic,x,y,w,h)
      if(multi)block(op.p[slot].hex,x,y+h,w,layout.strip)
    }
    if(multi){
      text(caption,48,bottom-25,39,700,white,675)
      text(T('poster.canvasWalkQual',{status,n:count}),1152,bottom-27,29,600,blue,395,'right')
    }
    const topColors=multi?collage.map(c=>c.v):photo.p
    const underColors=multi?op.p:pairedTargets(r)
    for(const [i,p]of [topColors,underColors].entries()){
      const w=(iw+4)/5
      p.forEach((t,j)=>{
        const x=48+w*j,y=bottom+4+i*56
        block(t.hex,x,y,w-4,52)
        text(t.hex,x+(w-4)/2,y+35,24,650,P.ink(t.hex),180,'center',true)
      })
    }
    const glow=ctx.createRadialGradient(875,band+238,0,875,band+238,550)
    glow.addColorStop(0,'#5c6974');glow.addColorStop(1,'#141c24')
    block(glow,48,band+18,iw,480+extra)
    const tint=ctx.createLinearGradient(380,0,1050,0)
    tint.addColorStop(0,'#151e27');tint.addColorStop(1,op.tint+'33')
    block(tint,48,band+18,iw,480+extra)
    for(let i=0;i<18;i++)block('#ffffff0b',506+36*i,band+18,1,480)
    for(let i=0;i<13;i++)block('#ffffff0b',506,band+34+36*i,646,1)
    block(blue,48,band+59,7,29)
    const oName=opLabel(op),oSub=opSubLabel(op),oTitle=skinLabel(op),oLine=lineLabel(op)
    text(jobLabel(op.job)+'   /   '+op.no,82,84+band,26,650,blue,420)
    text(oName,78,band+184,oName.length>12?64:84,800,white,470)
    text(oSub,82,band+230,31,500,muted,465,'left',true)
    text(oTitle,82,band+310,38,700,white,470)
    text(oLine,82,band+353,25,550,muted,470)
    const w=87
    op.p.forEach((t,j)=>block(t.hex,82+j*w,band+389,w,32))
    lines.forEach((s,i)=>text(s,82,band+465+32*i,22,500,muted,460))
    draw(art,558,band+23,581,471)
    text(multi?oName+' · '+oTitle:caption,48,H-66,28,600,white,710)
    text(illustrated?T('poster.canvasFan'):T('poster.canvasDemo'),1152,H-66,22,450,muted,380,'right')
    text(illustrated?T('poster.canvasGame'):T('poster.canvasOrig'),48,H-27,22,600,blue,388)
    text(illustrated?T('poster.canvasCopy'):T('poster.canvasCrane'),1152,H-27,22,500,muted,690,'right')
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
      const [night,,sky,horizon]=op.p.slice().sort((a,b)=>a.l[0]-b.l[0]).map(t=>t.hex)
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
