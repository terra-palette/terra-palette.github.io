'use strict'
// Photos are never cropped. "slot" is the target index even when a different
// image leads the composition. The colour strip travels with that exact image.
const layouts={auto:'自适应拼图',hero:'突出主图',long:'大图长卡'}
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

async function poster(multi){
  const r=results[selected],op=multi?goal:r.op
  const photo=current,collage=pairs.slice(),status=walkStatus
  const photos=multi?collage.map(c=>c.img):[photo]
  const caption=multi?(albumTitle||'五色合辑'):(photo.title||'我的照片')
  const count=collage.filter(p=>p&&!p.reason).length
  const rank=tops.indexOf(r)
  const label=multi?'五色寻访　/　'+status:rank<0?'指定时装':rank?'相近干员 · 第 '+(rank+1)+' 位':'最佳匹配'
  let mode='auto',generation=0,layout
  let hero=photos.reduce((best,p,i)=>p.w/p.h>photos[best].w/photos[best].h?i:best,0)
  modal('保存明信片',`<div class="row postHeading"><span>${label}</span>${multi?'<button id="layoutToggle" aria-controls="layoutList" aria-expanded="false">'+icon('layers')+'排版 ›</button>':''}</div>
    ${multi?`<div id="layoutList" hidden><div id="modes">${Object.entries(layouts).map(([key,title])=>`<button data-layout="${key}">${title}</button>`).join('')}</div>
      <div id="heroList" hidden>${photos.map((p,i)=>`<button data-hero="${i}" style="--bar:${op.p[i].hex}" aria-label="将第 ${i+1} 张设为主图"><img alt="" src="${p.url}"></button>`).join('')}</div></div>`:''}
    <div id="loading" role="status">正在合成配色和照片…</div>
    <div id="postFrame" hidden><img class="post" id="poster" alt="生成的配色明信片" tabindex="0" role="button" aria-label="放大明信片"></div>
    <div id="postControls" hidden>
      <div class="row"><b>${esc(op.n)} · ${esc(op.title)}</b><button id="zoomCard">放大查看</button></div>
      <p class="smallprint" id="postNote"></p>
      ${drawsArt&&op.hasArt?`<p class="postRights">《明日方舟》 · ${esc(attribution(op))}<br>游戏美术 © 上海鹰角网络科技有限公司及相关权利人。仅供个人非商业交流，分享前请确认使用权限。</p>`:''}
      <div class="actions"><a class="btn primary" id="download">下载 PNG</a><button class="btn light" id="share" hidden>分享图片</button></div>
      <button class="full soft" data-back>返回${multi?'寻访':'匹配结果'}</button>
    </div>`)
  $('dialog').classList.add('postcard')
  const preview=$('poster'),frame=$('postFrame')
  function zoom(on){
    frame.classList.toggle('zoomed',on)
    $('zoomCard').textContent=on?'查看全卡':'放大查看'
    preview.setAttribute('aria-label',on?'查看全卡':'放大明信片')
    frame.scrollTop=0
    frame.scrollLeft=0
  }
  $('zoomCard').onclick=()=>zoom(!frame.classList.contains('zoomed'))
  preview.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('zoomCard').click()}}
  preview.onclick=e=>{
    const rect=preview.getBoundingClientRect()
    const x=(e.clientX-rect.left)*preview.naturalWidth/rect.width
    const y=(e.clientY-rect.top)*preview.naturalHeight/rect.height
    if(mode==='hero'&&!frame.classList.contains('zoomed')){
      const hit=layout.boxes.find(b=>x>=b.x&&x<=b.x+b.w&&y>=b.y&&y<=b.y+b.h)
      if(hit&&hero!==hit.slot){hero=hit.slot;render();return}
    }
    $('zoomCard').click()
  }
  if(multi){
    $('layoutToggle').onclick=()=>{
      const list=$('layoutList')
      list.hidden=!list.hidden
      $('layoutToggle').setAttribute('aria-expanded',String(!list.hidden))
      $('modalTitle').textContent=list.hidden?'保存明信片':'明信片排版'
    }
    $('modes').onclick=e=>{
      const b=e.target.closest('[data-layout]')
      if(b&&mode!==b.dataset.layout){mode=b.dataset.layout;render()}
    }
    $('heroList').onclick=e=>{
      const b=e.target.closest('[data-hero]')
      if(b&&hero!==+b.dataset.hero){hero=+b.dataset.hero;render()}
    }
  }
  // A closed dialog or a newer layout must win over any pending decode or PNG.
  async function render(){
    const id=++generation
    const active=()=>$('dialog').open&&$('poster')===preview&&id===generation
    const name='TerraPalette-'+op.n+'-'+op.title+(multi?'-五色寻访-'+layouts[mode]+(mode==='hero'?'-'+(hero+1):''):'')+'.png'
    if(multi){
      $('postFrame').classList.toggle('hero',mode==='hero')
      for(const b of $('modes').children)b.setAttribute('aria-pressed',String(mode===b.dataset.layout))
      $('heroList').hidden=mode!=='hero'
      for(const b of $('heroList').children)b.setAttribute('aria-pressed',String(hero===+b.dataset.hero))
    }
    zoom(false)
    if(posterUrl){URL.revokeObjectURL(posterUrl);posterUrl=null}
    preview.removeAttribute('src')
    $('download').removeAttribute('href')
    $('share').onclick=null
    $('share').hidden=frame.hidden=$('postControls').hidden=true
    $('loading').hidden=false
    $('loading').textContent='正在合成配色和照片…'
    try{
      const signature=attribution(op),illustrated=drawsArt&&op.hasArt
      const [art,mark]=await Promise.all([imageFrom(artUrl(op)),imageFrom('logo.svg')])
      if(!active())return
      layout=photoLayout(photos,mode,hero)
      const blob=await paint(art,mark,signature,illustrated)
      if(!active())return
      if(!blob)throw Error('PNG')
      posterUrl=URL.createObjectURL(blob);preview.src=posterUrl
      await preview.decode()
      if(!active())return
      $('download').href=posterUrl;$('download').download=name
      $('loading').hidden=true;frame.hidden=$('postControls').hidden=false
      $('postNote').textContent=!multi?'上排是照片色，下排是目标色。长按可保存。':
        mode==='hero'?'点选照片设为主图，色条随照片移动。':mode==='long'?'轻点放大，滑动查看长卡。':'五张完整显示，轻点放大。'
      if(navigator.canShare&&navigator.share){
        try{
          const files=[new File([blob],name,{type:'image/png'})]
          if(navigator.canShare({files})){
            $('share').hidden=false
            $('share').onclick=async()=>{try{await navigator.share({files})}catch(e){if(e.name!=='AbortError')say('请长按图片保存')}}
          }
        }catch{/* Download remains available when file sharing is restricted. */}
      }
    }catch{
      if(!active())return
      $('loading').innerHTML='生成失败，请检查图片后重试。<button id="retry" class="btn light">重新生成</button>'
      $('retry').onclick=render
    }
  }
  await render()
  async function paint(art,mark,signature,illustrated){
    const W=1200,margin=48,iw=W-2*margin
    const sans='Arial, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
    const measure=canvas(1,1),lines=[]
    measure.font='500 22px '+sans
    let line=''
    for(const char of signature){
      if(line&&measure.measureText(line+char).width>460){lines.push(line);line=''}
      line+=char
    }
    lines.push(line)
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
    text(multi?'五色寻访    /    COLOR WALK':'拾色相遇    /    COLOR ENCOUNTER',1152,72,25,650,muted,615,'right')
    for(const {slot,x,y,w,h} of layout.boxes){
      draw(photos[slot].pic,x,y,w,h)
      if(multi)block(op.p[slot].hex,x,y+h,w,layout.strip)
    }
    if(multi){
      text(caption,48,bottom-25,39,700,white,675)
      text(status+'   /   '+count+' 色达标',1152,bottom-27,29,600,blue,395,'right')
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
    text(op.job+'   /   '+op.no,82,84+band,26,650,blue,420)
    text(op.n,78,band+184,84,800,white,470)
    text(op.en,82,band+230,31,500,muted,465,'left',true)
    text(op.title,82,band+310,38,700,white,470)
    text(op.line,82,band+353,25,550,muted,470)
    const w=87
    op.p.forEach((t,j)=>block(t.hex,82+j*w,band+389,w,32))
    lines.forEach((s,i)=>text(s,82,band+465+32*i,22,500,muted,460))
    draw(art,558,band+23,581,471)
    text(multi?op.n+" · "+op.title:caption,48,H-66,28,600,white,710)
    text(illustrated?'非官方同人作品  /  非商业':'演示图形  /  非官方同人作品',1152,H-66,22,450,muted,380,'right')
    text(illustrated?'明日方舟  /  ARKNIGHTS':'原创图形  /  TERRA PALETTE',48,H-27,22,600,blue,388)
    text(illustrated?'游戏美术 © 上海鹰角网络科技有限公司及相关权利人':'五色纸鹤由 Terra Palette 绘制',1152,H-27,22,500,muted,690,'right')
    try{
      return await new Promise(resolve=>ctx.canvas.toBlob(resolve,'image/png'))
    }finally{
      ctx.canvas.width=ctx.canvas.height=1
    }
  }
}
