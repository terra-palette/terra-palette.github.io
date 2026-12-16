'use strict'
// Rendering happens only after this exact artwork is decoded. A broken asset must
// not silently produce a card carrying a different skin or an empty space.
async function poster(multi){
  const r=results[selected],op=multi?goal:r.op
  const artSource=artUrl(op),signature=attribution(op),illustrated=LOCAL_MODE&&op.hasArt
  const photo=current, collage=pairs.slice(),caption=multi?(albumTitle||'五色合辑'):(photo.title||'我的照片')
  const name='TerraPalette-'+op.n+'-'+op.title+(multi?'-五色寻访':'')+'.png'
  modal('保存明信片','<p id="loading">正在合成配色和照片…</p><img class="post" id="poster" alt="生成的配色明信片" hidden><div id="postControls" hidden><p class="smallprint">手机可长按图片保存。上排取自照片，下排为目标配色。</p><div class="actions"><a class="btn primary" id="download">下载 PNG</a><button class="btn light" id="share" hidden>分享图片</button></div></div>')
  const preview=$('poster')
  try {
    const [art,mark]=await Promise.all([imageFrom(artSource),imageFrom('logo.svg')])
    if($('poster')!==preview)return
    const W=1200,margin=48,iw=W-2*margin,ih=multi?696:Math.round(Math.max(470,Math.min(1530,iw*photo.h/photo.w)))
    const sans='Arial, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'
    const measure=canvas(1,1),lines=[]
    measure.font='500 22px '+sans
    let line=''
    for(const char of signature){
      if(line&&measure.measureText(line+char).width>460){lines.push(line);line=''}
      line+=char
    }
    lines.push(line)
    const extra=(lines.length-1)*32,bottom=118+ih,band=bottom+116,H=band+620+extra
    const ctx=canvas(W,H)
    ctx.imageSmoothingQuality='high'
    const block=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
    const ink='#10161d',white='#f1f7fb',blue='#5bd7ff',muted='#afbfca'
    function text(s,x,y,size,weight=500,color=white,max=1100,align='left',mono=false){
      ctx.fillStyle=color;ctx.textAlign=align
      ctx.font=(Math.round(weight/100)*100)+' '+size+'px '+(mono?'Consolas, "DejaVu Sans Mono", monospace':sans)
      ctx.fillText(s,x,y,max)
    }
    function draw(pic,x,y,w,h,cover=false,focus={x:.5,y:.5}){
      const k=(cover?Math.max:Math.min)(w/pic.naturalWidth,h/pic.naturalHeight),dw=pic.naturalWidth*k,dh=pic.naturalHeight*k
      ctx.save();ctx.beginPath();ctx.rect(x,y,w,h);ctx.clip()
      ctx.drawImage(pic,x+(w-dw)*focus.x,y+(h-dh)*focus.y,dw,dh)
      ctx.restore()
    }
    block(ink,0,0,W,H)
    ctx.drawImage(mark,margin,28,62,62)
    text('Terra Palette',126,75,41,750)
    text(multi?'五色寻访    /    COLOR WALK':'拾色相遇    /    COLOR ENCOUNTER',1152,72,25,650,muted,615,'right')
    if(multi){
      collage.forEach(({img,v},i)=>draw(img.pic,48+221.6*i,118,217.6,ih,true,v))
    }else{
      block('#1a222b',48,118,iw,ih)
      draw(photo.pic,48,118,iw,ih)
    }
    const topColors=multi?collage.map(c=>c.v):photo.p
    const underColors=multi?op.p:r.colors.concat(op.p.filter(t=>!r.colors.includes(t)))
    for(const [i,p]of [topColors,underColors].entries()){
      const w=(iw+4)/p.length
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
    text(caption,48,H-66,28,600,white,710)
    text(edition+'  /  非官方同人作品',1152,H-66,22,450,muted,380,'right')
    text(illustrated?'明日方舟  /  ARKNIGHTS':'原创图形  /  TERRA PALETTE',48,H-27,22,600,blue,388)
    text(illustrated?'© 上海鹰角网络科技有限公司及相关权利人':'五色纸鹤由 Terra Palette 绘制',1152,H-27,22,500,muted,690,'right')
    const blob=await new Promise(resolve=>ctx.canvas.toBlob(resolve,'image/png'))
    if($('poster')!==preview)return
    if(!blob)throw Error('PNG')
    posterUrl=URL.createObjectURL(blob);preview.src=posterUrl;preview.hidden=false
    $('download').href=posterUrl;$('download').download=name
    $('loading').hidden=true;$('postControls').hidden=false
    if(navigator.canShare&&navigator.share){
      const files=[new File([blob],name,{type:'image/png'})]
      if(navigator.canShare({files})){
        $('share').hidden=false;$('share').onclick=async()=>{try{await navigator.share({files})}catch(e){if(e.name!=='AbortError')say('请长按图片保存')}}
      }
    }
  }catch(e){
    if($('poster')!==preview||!preview.hidden)return
    $('loading').innerHTML='图片加载或生成失败。请检查网络连接后重试。<br><button id="retry" class="btn light">重新生成</button>'
    $('retry').onclick=()=>poster(multi)
  }
}
