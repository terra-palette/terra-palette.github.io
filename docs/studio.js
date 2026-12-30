'use strict'
// Freeform Postcard Studio (Step 28B):
// Local-only interactive Canvas composer using the user's photo as backdrop,
// with draggable/scalable/toggleable operator art, color comparison swatches,
// nameplate, custom text, built-in vector stickers, and local image/sticker overlays.
// Always preserves a compact bottom match & copyright bar. Zero cloud uploads.
const PostcardStudio=(()=>{
  const RATIOS={
    portrait:{id:'portrait',label:'3:4',w:1080,h:1440},
    landscape:{id:'landscape',label:'4:3',w:1440,h:1080},
    square:{id:'square',label:'1:1',w:1200,h:1200},
    story:{id:'story',label:'9:16',w:1080,h:1920}
  }
  const TEMPLATES=['editorial','polaroid','cinema','gallery']
  const STICKERS=['frame','brand','stamp','rhombus','tape','spark']
  const LIMITS={maxTexts:3,maxStickers:5,maxImages:3,maxOps:6,maxTextLen:40,maxImageEdge:1000}

  const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,Number.isFinite(v)?v:lo))

  function frameLayout(ratioId='portrait',templateId='editorial'){
    const r=RATIOS[ratioId]||RATIOS.portrait
    const tpl=TEMPLATES.includes(templateId)?templateId:'editorial'
    const W=r.w,H=r.h,minSide=Math.min(W,H)
    if(tpl==='polaroid'){
      const pad=Math.round(minSide*.045)
      const footH=Math.max(132,Math.round(H*.135))
      return {
        W,H,tpl,lightFooter:true,frameBg:'#F7F4EE',frameBorder:'#DFD9CD',
        stage:{x:pad,y:pad,w:W-pad*2,h:H-pad-footH},
        stageBorder:'#171E261A',scrim:false,
        footer:{x:pad,y:H-footH,w:W-pad*2,h:footH}
      }
    }
    if(tpl==='gallery'){
      const pad=Math.round(minSide*.052)
      const footH=Math.max(122,Math.round(H*.12))
      return {
        W,H,tpl,lightFooter:true,frameBg:'#F3EDE2',frameBorder:'#CFC5B4',
        stage:{x:pad,y:pad,w:W-pad*2,h:H-pad-footH},
        stageBorder:'#B9AE9A',scrim:false,doubleMat:true,
        footer:{x:pad,y:H-footH,w:W-pad*2,h:footH}
      }
    }
    if(tpl==='cinema'){
      const topBar=Math.max(54,Math.round(H*.052))
      const side=Math.round(minSide*.026)
      const footH=Math.max(114,Math.round(H*.105))
      return {
        W,H,tpl,lightFooter:false,frameBg:'#0B0F15',frameBorder:'#2A3644',
        stage:{x:side,y:topBar,w:W-side*2,h:H-topBar-footH},
        stageBorder:'#5BD7FF38',scrim:true,
        footer:{x:side+8,y:H-footH,w:W-(side+8)*2,h:footH}
      }
    }
    // 'editorial': full-bleed photo with crisp frosted dark bottom strip
    const footH=Math.max(108,Math.round(H*.095))
    return {
      W,H,tpl:'editorial',lightFooter:false,frameBg:'#0E141C',frameBorder:null,
      stage:{x:0,y:0,w:W,h:H-footH},
      stageBorder:null,scrim:true,
      footer:{x:36,y:H-footH,w:W-72,h:footH}
    }
  }

  function clampLayer(layer){
    if(!layer)return layer
    layer.x=clamp(layer.x,-.08,1.08)
    layer.y=clamp(layer.y,-.08,1.08)
    layer.scale=clamp(layer.scale,.25,2)
    layer.rot=clamp(layer.rot,-180,180)
    layer.opacity=clamp(layer.opacity,.15,1)
    return layer
  }

  function createState(opts={}){
    const defTpl=opts.defaultTheme==='gallery'?'gallery':opts.defaultTheme==='film'?'polaroid':'editorial'
    const tpl=TEMPLATES.includes(opts.template)?opts.template:defTpl
    const ratio=RATIOS[opts.ratio]?opts.ratio:(opts.landscape?'landscape':'portrait')
    const hasPhotoColors=Boolean(opts.hasPhotoColors)
    const initOps=Math.max(1,Math.min(LIMITS.maxOps,Number(opts.initialOps)||1))
    const artLayers=[]
    if(initOps===1){
      artLayers.push({id:'art-0',type:'art',core:true,opIdx:0,visible:true,x:.67,y:.55,scale:.88,rot:0,opacity:1,flipX:false,shadow:true})
    }else{
      // Spread multiple co-matched operators cleanly across the scene with gentle stagger!
      const sc=initOps===2?.76:initOps===3?.64:initOps===4?.54:.48
      for(let i=0;i<initOps;i++){
        const x=initOps===1?.5:(.14+(i/(initOps-1))*.72)
        const y=initOps<=3?.56:(i%2===0?.44:.60)
        artLayers.push({id:i===0?'art-0':'art-init-'+i,type:'art',core:i===0,opIdx:i,visible:true,x,y,scale:sc,rot:0,opacity:1,flipX:false,shadow:true})
      }
    }
    const layers=[
      ...artLayers,
      {id:'name-0',type:'nameplate',core:true,opIdx:0,visible:true,x:.25,y:.15,scale:1,rot:0,opacity:1,style:tpl==='polaroid'||tpl==='gallery'?'paper':'glass'},
      {id:'sw-0',type:'swatches',core:true,visible:true,x:.28,y:.87,scale:1,rot:0,opacity:1,layout:'row',source:hasPhotoColors?'pair':'op',showHex:true}
    ]
    return {
      ratio,template:tpl,selected:'art-0',nextId:initOps,
      bg:{photoIdx:0,x:.5,y:.5,zoom:1,dim:.14,blur:0},
      layers
    }
  }

  function addTextLayer(state,text='',color='#FFFFFF'){
    if(state.layers.filter(l=>l.type==='text').length>=LIMITS.maxTexts)return null
    const clean=String(text||'').trim().slice(0,LIMITS.maxTextLen)||'Terra Palette'
    const layer=clampLayer({
      id:'txt-'+(state.nextId++),type:'text',visible:true,
      x:.26,y:.36+state.layers.filter(l=>l.type==='text').length*.1,
      scale:1,rot:0,opacity:1,text:clean,color,dir:'h',backdrop:'glass'
    })
    state.layers.push(layer)
    state.selected=layer.id
    return layer
  }

  function addStickerLayer(state,kind='stamp',color='#FFFFFF'){
    if(state.layers.filter(l=>l.type==='sticker').length>=LIMITS.maxStickers)return null
    const k=STICKERS.includes(kind)?kind:'stamp'
    const layer=clampLayer({
      id:'stk-'+(state.nextId++),type:'sticker',visible:true,
      x:k==='frame'?.5:.78,y:k==='frame'?.5:.14+state.layers.filter(l=>l.type==='sticker').length*.08,
      scale:k==='frame'?1:.9,rot:k==='tape'?-12:0,opacity:k==='tape'?.84:.95,kind:k,color
    })
    state.layers.push(layer)
    state.selected=layer.id
    return layer
  }

  function addImageLayer(state,meta){
    if(!meta||!meta.id||state.layers.filter(l=>l.type==='image').length>=LIMITS.maxImages)return null
    const layer=clampLayer({
      id:'img-'+(state.nextId++),type:'image',visible:true,
      x:.28,y:.56,scale:.85,rot:0,opacity:1,flipX:false,framed:false,
      assetId:meta.id,w:meta.w||200,h:meta.h||200,name:String(meta.name||'').slice(0,24)
    })
    state.layers.push(layer)
    state.selected=layer.id
    return layer
  }

  function addOperatorLayer(state,opIdx,totalOps){
    if(!Number.isInteger(opIdx)||opIdx<0||opIdx>=totalOps)return null
    const artLayers=state.layers.filter(l=>l.type==='art')
    if(artLayers.length>=LIMITS.maxOps)return null
    if(artLayers.some(l=>l.opIdx===opIdx))return null
    const layer=clampLayer({
      id:'art-'+(state.nextId++),type:'art',visible:true,opIdx,
      x:Math.max(.22,.67-artLayers.length*.2),y:.56,scale:.82,rot:0,opacity:1,flipX:false,shadow:true
    })
    state.layers.push(layer)
    state.selected=layer.id
    return layer
  }

  function moveLayerOrder(state,id,delta){
    const idx=state.layers.findIndex(l=>l.id===id)
    if(idx<0)return false
    const next=idx+(delta>0?1:-1)
    if(next<0||next>=state.layers.length)return false
    const [item]=state.layers.splice(idx,1)
    state.layers.splice(next,0,item)
    return true
  }

  function removeLayer(state,id){
    const idx=state.layers.findIndex(l=>l.id===id)
    if(idx<0||state.layers[idx].core)return false
    state.layers.splice(idx,1)
    if(state.selected===id)state.selected=state.layers[state.layers.length-1]?.id||'bg'
    return true
  }

  function hitTest(boxes,px,py){
    for(let i=boxes.length-1;i>=0;i--){
      const b=boxes[i]
      if(px>=b.x&&px<=b.x+b.w&&py>=b.y&&py<=b.y+b.h)return b.id
    }
    return 'bg'
  }

  function activeCredits(state,ops,drawsArt,tFn){
    const seenIdx=new Set(),used=[]
    for(const l of state.layers){
      if(l.type==='art'&&l.visible&&!seenIdx.has(l.opIdx)&&ops[l.opIdx]){
        seenIdx.add(l.opIdx);used.push(ops[l.opIdx])
      }
    }
    if(!used.length)return {illustrated:false,hasVisibleArt:false,line:'',used:[]}
    const illustrated=used.some(o=>drawsArt&&o.hasArt)
    const names=[...new Set(used.map(o=>drawsArt&&o.hasArt?(o.by?.trim()||tFn('art.artistUnknown')):tFn('art.craneCredit')))]
    return {illustrated,hasVisibleArt:true,line:(illustrated?'ILLUST.  ':'')+names.join(' / '),used}
  }

  function paint(ctx,state,assets,opts={}){
    const lay=frameLayout(state.ratio,state.template)
    const {W,H,stage,footer,lightFooter,frameBg,frameBorder,stageBorder,scrim,doubleMat}=lay
    const interactive=Boolean(opts.interactive)
    const sans=I18n.fontSans()
    const mono='Consolas, "DejaVu Sans Mono", monospace'
    const ops=assets.ops||[],op0=ops[0]
    const photos=assets.photos||[],photo=photos[state.bg.photoIdx]||photos[0]
    const photoColors=assets.photoColors||[]
    const boxes=[]

    const block=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h)}
    const text=(s,x,y,size,weight=500,color='#fff',max=W-80,align='left',isMono=false)=>{
      ctx.fillStyle=color;ctx.textAlign=align
      ctx.font=(Math.round(weight/100)*100)+' '+size+'px '+(isMono?mono:sans)
      ctx.fillText(s,x,y,max)
    }

    // 1. Outer frame / paper mat
    block(frameBg,0,0,W,H)
    if(frameBorder){
      ctx.strokeStyle=frameBorder;ctx.lineWidth=2
      ctx.strokeRect(14,14,W-28,H-28)
    }
    if(doubleMat){
      ctx.strokeStyle='#DED6C6';ctx.lineWidth=1.5
      ctx.strokeRect(stage.x-10,stage.y-10,stage.w+20,stage.h+20)
    }

    // 2. Clipped photo stage + freeform layers
    ctx.save()
    ctx.beginPath();ctx.rect(stage.x,stage.y,stage.w,stage.h);ctx.clip()
    block('#101720',stage.x,stage.y,stage.w,stage.h)

    // Background photo (cover-fit with pan, zoom, optional blur & dim)
    if(photo&&photo.pic&&photo.pic.naturalWidth){
      const pic=photo.pic
      const baseScale=Math.max(stage.w/pic.naturalWidth,stage.h/pic.naturalHeight)
      const sc=baseScale*clamp(state.bg.zoom,1,2.2)
      const dw=pic.naturalWidth*sc,dh=pic.naturalHeight*sc
      const dx=stage.x+(stage.w-dw)*clamp(state.bg.x,0,1)
      const dy=stage.y+(stage.h-dh)*clamp(state.bg.y,0,1)
      ctx.save()
      if(state.bg.blur>0&&'filter' in ctx)ctx.filter='blur('+Math.round(state.bg.blur)+'px)'
      ctx.drawImage(pic,dx,dy,dw,dh)
      ctx.restore()
    }
    if(state.bg.dim>0){
      block('rgba(10,15,22,'+clamp(state.bg.dim,0,.68).toFixed(2)+')',stage.x,stage.y,stage.w,stage.h)
    }
    if(scrim){
      const g=ctx.createLinearGradient(0,stage.y+stage.h*.62,0,stage.y+stage.h)
      g.addColorStop(0,'rgba(10,15,22,0)');g.addColorStop(1,'rgba(10,15,22,0.52)')
      block(g,stage.x,stage.y+stage.h*.62,stage.w,stage.h*.38)
    }

    // Draw each visible layer back-to-front
    const minS=Math.min(stage.w,stage.h)
    for(const layer of state.layers){
      if(!layer.visible)continue
      const cx=stage.x+stage.w*layer.x
      const cy=stage.y+stage.h*layer.y
      const sc=clamp(layer.scale,.25,2)
      const rad=(layer.rot||0)*Math.PI/180
      let bw=200,bh=120

      ctx.save()
      ctx.globalAlpha=clamp(layer.opacity,.15,1)
      ctx.translate(cx,cy)
      ctx.rotate(rad)

      if(layer.type==='art'){
        const art=assets.arts?.[layer.opIdx]||assets.arts?.[0]
        if(art&&art.naturalWidth){
          const targetH=minS*.84*sc
          const k=targetH/Math.max(art.naturalWidth,art.naturalHeight)
          bw=art.naturalWidth*k;bh=art.naturalHeight*k
          ctx.save()
          if(layer.flipX)ctx.scale(-1,1)
          if(layer.shadow){ctx.shadowColor='rgba(8,14,22,0.38)';ctx.shadowBlur=28;ctx.shadowOffsetY=12}
          ctx.drawImage(art,-bw/2,-bh/2,bw,bh)
          ctx.restore()
        }
      }else if(layer.type==='swatches'){
        const op=ops[layer.opIdx||0]||op0
        const targetColors=op?.p||[]
        const usePair=layer.source==='pair'&&photoColors.length
        const rows=usePair?[photoColors.slice(0,5),targetColors]:[targetColors]
        if(layer.layout==='col'){
          const cw=Math.round((layer.showHex?128:68)*sc),ch=Math.round(52*sc),gap=Math.round(4*sc)
          const pad=Math.round(8*sc)
          const cols=rows.length
          bw=cols*cw+(cols-1)*gap+pad*2
          bh=5*ch+4*gap+pad*2
          block('rgba(14,21,29,0.72)',-bw/2,-bh/2,bw,bh)
          ctx.strokeStyle='#ffffff30';ctx.lineWidth=1.5;ctx.strokeRect(-bw/2+.75,-bh/2+.75,bw-1.5,bh-1.5)
          rows.forEach((arr,ci)=>{
            arr.forEach((t,i)=>{
              const x=-bw/2+pad+ci*(cw+gap),y=-bh/2+pad+i*(ch+gap)
              block(t.hex,x,y,cw,ch)
              if(layer.showHex)text(t.hex,x+cw/2,y+ch*.64,Math.max(12,Math.round(18*sc)),650,P.ink(t.hex),cw-10,'center',true)
            })
          })
        }else if(layer.layout==='dots'){
          const rDot=Math.round(28*sc),gap=Math.round(14*sc),padX=Math.round(20*sc),padY=Math.round(14*sc)
          const rowH=rDot*2+(layer.showHex?Math.round(24*sc):0)
          bw=5*(rDot*2)+4*gap+padX*2
          bh=rows.length*rowH+(rows.length-1)*Math.round(10*sc)+padY*2
          block('rgba(14,21,29,0.72)',-bw/2,-bh/2,bw,bh)
          ctx.strokeStyle='#ffffff34';ctx.lineWidth=1.5;ctx.strokeRect(-bw/2+.75,-bh/2+.75,bw-1.5,bh-1.5)
          rows.forEach((arr,ri)=>{
            const cyRow=-bh/2+padY+ri*(rowH+Math.round(10*sc))+rDot
            arr.forEach((t,i)=>{
              const cxDot=-bw/2+padX+rDot+i*(rDot*2+gap)
              ctx.beginPath();ctx.arc(cxDot,cyRow,rDot,0,Math.PI*2);ctx.fillStyle=t.hex;ctx.fill()
              ctx.strokeStyle='#ffffff48';ctx.lineWidth=1.5;ctx.stroke()
              if(layer.showHex)text(t.hex,cxDot,cyRow+rDot+Math.round(18*sc),Math.max(10,Math.round(13*sc)),600,'#eaf3fa',rDot*2+10,'center',true)
            })
          })
        }else{
          // 'row': crisp horizontal palette bar
          const cw=Math.round(108*sc),ch=Math.round((layer.showHex?48:32)*sc),gap=Math.round(4*sc),pad=Math.round(8*sc)
          bw=5*cw+4*gap+pad*2
          bh=rows.length*ch+(rows.length-1)*gap+pad*2
          block('rgba(14,21,29,0.72)',-bw/2,-bh/2,bw,bh)
          ctx.strokeStyle='#ffffff30';ctx.lineWidth=1.5;ctx.strokeRect(-bw/2+.75,-bh/2+.75,bw-1.5,bh-1.5)
          rows.forEach((arr,ri)=>{
            const y=-bh/2+pad+ri*(ch+gap)
            arr.forEach((t,i)=>{
              const x=-bw/2+pad+i*(cw+gap)
              block(t.hex,x,y,cw,ch)
              if(layer.showHex)text(t.hex,x+cw/2,y+ch*.66,Math.max(11,Math.round(17*sc)),650,P.ink(t.hex),cw-8,'center',true)
            })
          })
        }
      }else if(layer.type==='nameplate'){
        const op=ops[layer.opIdx||0]||op0
        if(op){
          const nm=opLabel(op),sub=opSubLabel(op)||op.no,st=skinLabel(op)
          const stMode=layer.style||'glass'
          bw=Math.round(370*sc);bh=Math.round(146*sc)
          const x0=-bw/2,y0=-bh/2
          const ink=stMode==='paper'?'#161E26':'#F5FAFD'
          const subInk=stMode==='paper'?'#586573':'#B9CAD8'
          const acc=stMode==='paper'?'#1B6E8C':'#5BD7FF'
          if(stMode==='glass'){
            block('rgba(13,20,28,0.76)',x0,y0,bw,bh)
            ctx.strokeStyle='#ffffff30';ctx.lineWidth=1.5;ctx.strokeRect(x0+.75,y0+.75,bw-1.5,bh-1.5)
          }else if(stMode==='paper'){
            block('rgba(248,244,236,0.92)',x0,y0,bw,bh)
            ctx.strokeStyle='#CFC5B4';ctx.lineWidth=1.5;ctx.strokeRect(x0+.75,y0+.75,bw-1.5,bh-1.5)
          }else{
            ctx.shadowColor='rgba(6,10,16,0.75)';ctx.shadowBlur=12;ctx.shadowOffsetY=3
          }
          block(acc,x0+Math.round(16*sc),y0+Math.round(20*sc),Math.round(5*sc),Math.round(22*sc))
          text(jobLabel(op.job)+' / '+op.no,x0+Math.round(30*sc),y0+Math.round(38*sc),Math.round(18*sc),650,acc,bw-Math.round(44*sc))
          text(nm,x0+Math.round(18*sc),y0+Math.round(88*sc),Math.round((nm.length>10?34:44)*sc),800,ink,bw-Math.round(36*sc))
          text(st+'  ·  '+sub,x0+Math.round(18*sc),y0+Math.round(122*sc),Math.round(19*sc),550,subInk,bw-Math.round(36*sc))
        }
      }else if(layer.type==='text'){
        const content=String(layer.text||'').slice(0,LIMITS.maxTextLen)
        const fSize=Math.round(34*sc)
        ctx.font='700 '+fSize+'px '+sans
        const padX=Math.round(18*sc),padY=Math.round(12*sc)
        if(layer.dir==='v'){
          const chars=[...content]
          const step=Math.round(fSize*1.12)
          bw=fSize+padX*2;bh=Math.max(fSize,chars.length*step)+padY*2
          if(layer.backdrop==='glass')block('rgba(13,20,28,0.72)',-bw/2,-bh/2,bw,bh)
          else if(layer.backdrop==='paper')block('rgba(248,244,236,0.9)',-bw/2,-bh/2,bw,bh)
          else{ctx.shadowColor='rgba(6,10,16,0.72)';ctx.shadowBlur=12;ctx.shadowOffsetY=3}
          chars.forEach((ch,i)=>text(ch,0,-bh/2+padY+fSize*.85+i*step,fSize,700,layer.color||'#FFFFFF',fSize+10,'center'))
        }else{
          const tw=Math.min(stage.w*.84,Math.max(fSize,ctx.measureText(content).width))
          bw=tw+padX*2;bh=Math.round(fSize*1.32)+padY*2
          if(layer.backdrop==='glass'){
            block('rgba(13,20,28,0.72)',-bw/2,-bh/2,bw,bh)
            ctx.strokeStyle='#ffffff2b';ctx.lineWidth=1.2;ctx.strokeRect(-bw/2+.6,-bh/2+.6,bw-1.2,bh-1.2)
          }else if(layer.backdrop==='paper'){
            block('rgba(248,244,236,0.92)',-bw/2,-bh/2,bw,bh)
            ctx.strokeStyle='#CFC5B4';ctx.lineWidth=1.2;ctx.strokeRect(-bw/2+.6,-bh/2+.6,bw-1.2,bh-1.2)
          }else{
            ctx.shadowColor='rgba(6,10,16,0.75)';ctx.shadowBlur=12;ctx.shadowOffsetY=3
          }
          text(content,0,Math.round(fSize*.34),fSize,700,layer.color||'#FFFFFF',tw+8,'center')
        }
      }else if(layer.type==='sticker'){
        const col=layer.color||'#FFFFFF'
        const k=layer.kind||'frame'
        if(k==='frame'){
          bw=Math.round(stage.w*.92*sc);bh=Math.round(stage.h*.92*sc)
          const L=Math.round(36*sc),x0=-bw/2,y0=-bh/2
          ctx.strokeStyle=col;ctx.lineWidth=Math.max(2,Math.round(4*sc))
          ctx.beginPath()
          ctx.moveTo(x0,y0+L);ctx.lineTo(x0,y0);ctx.lineTo(x0+L,y0)
          ctx.moveTo(x0+bw-L,y0);ctx.lineTo(x0+bw,y0);ctx.lineTo(x0+bw,y0+L)
          ctx.moveTo(x0,y0+bh-L);ctx.lineTo(x0,y0+bh);ctx.lineTo(x0+L,y0+bh)
          ctx.moveTo(x0+bw-L,y0+bh);ctx.lineTo(x0+bw,y0+bh);ctx.lineTo(x0+bw,y0+bh-L)
          ctx.stroke()
        }else if(k==='brand'){
          bw=Math.round(256*sc);bh=Math.round(58*sc)
          block('rgba(14,21,29,0.78)',-bw/2,-bh/2,bw,bh)
          ctx.strokeStyle=col+'55';ctx.lineWidth=1.5;ctx.strokeRect(-bw/2+.75,-bh/2+.75,bw-1.5,bh-1.5)
          if(assets.mark)ctx.drawImage(assets.mark,-bw/2+Math.round(12*sc),-Math.round(18*sc),Math.round(36*sc),Math.round(36*sc))
          text('TERRA PALETTE',-bw/2+Math.round(58*sc),Math.round(9*sc),Math.round(22*sc),750,col,bw-Math.round(68*sc),'left',true)
        }else if(k==='stamp'){
          const ds=typeof todayStamp==='function'?todayStamp():'2026.12.30'
          bw=Math.round(220*sc);bh=Math.round(64*sc)
          ctx.strokeStyle=col;ctx.lineWidth=Math.max(2,Math.round(3*sc))
          ctx.strokeRect(-bw/2,-bh/2,bw,bh)
          ctx.lineWidth=1;ctx.strokeRect(-bw/2+5,-bh/2+5,bw-10,bh-10)
          text(ds,0,Math.round(8*sc),Math.round(24*sc),700,col,bw-20,'center',true)
        }else if(k==='rhombus'){
          bw=Math.round(150*sc);bh=Math.round(66*sc)
          ctx.fillStyle=col;ctx.strokeStyle=col;ctx.lineWidth=Math.max(2,Math.round(2.5*sc))
          for(let i=-1;i<=1;i++){
            const rx=i*Math.round(42*sc),rSz=Math.round((i===0?22:13)*sc)
            ctx.beginPath();ctx.moveTo(rx, -rSz);ctx.lineTo(rx+rSz,0);ctx.lineTo(rx,rSz);ctx.lineTo(rx-rSz,0);ctx.closePath()
            if(i===0)ctx.fill();else ctx.stroke()
          }
        }else if(k==='tape'){
          bw=Math.round(210*sc);bh=Math.round(46*sc)
          ctx.fillStyle=col==='#FFFFFF'?'rgba(245,239,224,0.72)':col+'99'
          ctx.fillRect(-bw/2,-bh/2,bw,bh)
          ctx.strokeStyle='#ffffff40';ctx.lineWidth=1;ctx.strokeRect(-bw/2+.5,-bh/2+.5,bw-1,bh-1)
        }else{
          // 'spark'
          bw=Math.round(110*sc);bh=Math.round(110*sc)
          const star=(ox,oy,r)=>{
            ctx.beginPath()
            ctx.moveTo(ox,oy-r);ctx.quadraticCurveTo(ox,oy,ox+r,oy)
            ctx.quadraticCurveTo(ox,oy,ox,oy+r);ctx.quadraticCurveTo(ox,oy,ox-r,oy)
            ctx.quadraticCurveTo(ox,oy,ox,oy-r);ctx.fillStyle=col;ctx.fill()
          }
          star(-Math.round(8*sc),0,Math.round(40*sc))
          star(Math.round(32*sc),-Math.round(28*sc),Math.round(18*sc))
          star(Math.round(28*sc),Math.round(30*sc),Math.round(12*sc))
        }
      }else if(layer.type==='image'){
        const img=assets.customImages?.get(layer.assetId)
        if(img&&img.naturalWidth){
          const target=minS*.46*sc
          const k=target/Math.max(img.naturalWidth,img.naturalHeight)
          bw=img.naturalWidth*k;bh=img.naturalHeight*k
          ctx.save()
          if(layer.flipX)ctx.scale(-1,1)
          if(layer.framed){
            const pad=Math.round(12*sc),bot=Math.round(26*sc)
            ctx.shadowColor='rgba(10,16,24,0.28)';ctx.shadowBlur=18;ctx.shadowOffsetY=6
            block('#FAF8F3',-bw/2-pad,-bh/2-pad,bw+pad*2,bh+pad+bot)
            ctx.shadowColor='transparent'
          }
          ctx.drawImage(img,-bw/2,-bh/2,bw,bh)
          ctx.restore()
        }
      }

      // Compute rotated AABB in full-canvas coordinates for easy touch/mouse hit testing
      const cA=Math.abs(Math.cos(rad)),sA=Math.abs(Math.sin(rad))
      const aabbW=bw*cA+bh*sA,aabbH=bw*sA+bh*cA
      boxes.push({id:layer.id,x:cx-aabbW/2,y:cy-aabbH/2,w:aabbW,h:aabbH,cx,cy,bw,bh,rad})

      // Interactive selection indicator (never drawn on exported PNG!)
      if(interactive&&state.selected===layer.id){
        ctx.globalAlpha=1
        ctx.strokeStyle='#5BD7FF';ctx.lineWidth=3;ctx.setLineDash([10,7])
        ctx.strokeRect(-bw/2-6,-bh/2-6,bw+12,bh+12)
        ctx.setLineDash([])
        // Bottom-right scale handle
        const hx=bw/2+6,hy=bh/2+6
        ctx.fillStyle='#5BD7FF';ctx.strokeStyle='#0A131C';ctx.lineWidth=3
        ctx.beginPath();ctx.arc(hx,hy,13,0,Math.PI*2);ctx.fill();ctx.stroke()
      }
      ctx.restore()
    }
    ctx.restore()

    if(stageBorder){
      ctx.strokeStyle=stageBorder;ctx.lineWidth=1.8
      ctx.strokeRect(stage.x+.9,stage.y+.9,stage.w-1.8,stage.h-1.8)
    }

    // 3. Fixed compact bottom info & copyright bar (dynamically reflects visible operators on canvas)
    const fInk=lightFooter?'#182028':'#F0F7FB'
    const fMute=lightFooter?'#5A6673':'#A6B7C5'
    const fAcc=lightFooter?'#1B6E8C':'#5BD7FF'
    const cr=activeCredits(state,ops,drawsArt,T)
    const fMid=footer.y+Math.round(footer.h*.44)
    const fLow=footer.y+Math.round(footer.h*.76)
    const visNames=cr.used.length===1?opLabel(cr.used[0])+' · '+skinLabel(cr.used[0]):
      cr.used.length>1?cr.used.map(opLabel).join(' / '):
      (op0?opLabel(op0)+' · '+skinLabel(op0):'Terra Palette')
    const matchText=cr.used.length>1
      ?visNames+'  ·  '+Encounter.tier(cr.used.length).title
      :(assets.walkStatus?visNames+'  /  '+assets.walkStatus:visNames)
    if(assets.mark){
      const ms=32
      if(typeof drawLogoMark==='function')drawLogoMark(ctx,assets.mark,footer.x,fMid-23,ms,lightFooter)
      else ctx.drawImage(assets.mark,footer.x,fMid-23,ms,ms)
    }
    const leftPad=assets.mark?42:0
    text(matchText,footer.x+leftPad,fMid,24,700,fInk,Math.round(footer.w*(cr.line?.54:.92))-leftPad)
    if(cr.line)text(cr.line,footer.x+footer.w,fMid,19,550,fMute,Math.round(footer.w*.44),'right')
    text(cr.illustrated?T('poster.canvasGame')+'  ·  '+T('poster.canvasFan'):T('poster.canvasOrig'),footer.x,fLow,18,600,fAcc,Math.round(footer.w*.52))
    text(cr.illustrated?T('poster.canvasCopy'):(cr.hasVisibleArt?T('poster.canvasCrane'):T('poster.canvasFan')),footer.x+footer.w,fLow,17,450,fMute,Math.round(footer.w*.46),'right')

    return {lay,boxes,credits:cr}
  }

  async function compressCustomImage(file){
    const url=URL.createObjectURL(file)
    try{
      const img=await imageFrom(url)
      const [w,h]=fit(img.naturalWidth,img.naturalHeight,LIMITS.maxImageEdge)
      const c=document.createElement('canvas');c.width=w;c.height=h
      const g=c.getContext('2d')
      g.drawImage(img,0,0,w,h)
      const dataUrl=c.toDataURL('image/png')
      c.width=c.height=1
      const ready=await imageFrom(dataUrl)
      return {img:ready,w,h}
    }finally{URL.revokeObjectURL(url)}
  }

  async function mount(host,ctxData){
    const ops=ctxData.ops,photos=ctxData.photos,photoColors=ctxData.photoColors||[]
    const state=createState({
      defaultTheme:typeof readDefaultPostcardTheme==='function'?readDefaultPostcardTheme():'dark',
      landscape:photos[0]&&photos[0].w/photos[0].h>1.2,
      hasPhotoColors:photoColors.length>0,
      initialOps:ctxData.initialOps||1
    })
    const customImages=new Map()
    let destroyed=false,lastBoxes=[],lastLay=frameLayout(state.ratio,state.template)
    let mark=null,arts=[],exportUrl=null,drag=null

    host.innerHTML=`<div class="studioShell">
      <div class="studioCanvasPane">
        <div class="studioStageFrame"><canvas id="studioCanvas" aria-label="${esc(T('studio.canvasAria'))}"></canvas></div>
        <p class="smallprint studioDragHint">${esc(T('studio.dragHint'))}</p>
      </div>
      <div class="studioTools">
        <div class="studioGroup">
          <div class="studioLabel">${esc(T('studio.ratioTemplate'))}</div>
          <div class="studioPills" id="studioRatios" role="group" aria-label="${esc(T('studio.ratioAria'))}">
            ${Object.values(RATIOS).map(r=>`<button type="button" data-sratio="${r.id}" aria-pressed="${state.ratio===r.id}">${esc(r.label)}</button>`).join('')}
          </div>
          <div class="studioPills" id="studioTemplates" role="group" aria-label="${esc(T('studio.templateAria'))}">
            ${TEMPLATES.map(k=>`<button type="button" data-stpl="${k}" aria-pressed="${state.template===k}">${esc(T('studio.tpl_'+k))}</button>`).join('')}
          </div>
        </div>
        <div class="studioGroup">
          <div class="studioRowHead"><span class="studioLabel">${esc(T('studio.layersTitle'))}</span><div class="studioAddBtns">
            ${ops.length>1?`<button type="button" id="studioAddCoOpTop" class="soft">+ ${esc(T('studio.addCoOp'))}</button>`:''}
            <button type="button" id="studioAddText" class="soft">+ ${esc(T('studio.addText'))}</button>
            <button type="button" id="studioAddSticker" class="soft">+ ${esc(T('studio.addSticker'))}</button>
            <button type="button" id="studioAddImage" class="soft">+ ${esc(T('studio.addImage'))}</button>
          </div></div>
          <input id="studioImageInput" type="file" accept="image/*" hidden>
          <div class="studioLayerList" id="studioLayerList"></div>
        </div>
        <div class="studioGroup studioInspector" id="studioInspector"></div>
        <div class="studioFoot">
          <p class="postRights" id="studioRights"></p>
          <div class="actions">
            <button type="button" class="btn primary" id="studioExport">${esc(T('studio.exportPng'))}</button>
            <button type="button" class="btn light" id="studioShare" hidden>${esc(T('poster.share'))}</button>
            <button type="button" class="btn light" id="studioReset">${esc(T('studio.reset'))}</button>
          </div>
          <button type="button" class="full soft" data-back>${esc(ctxData.backLabel||T('pocket.back'))}</button>
        </div>
      </div>
    </div>`

    const cv=host.querySelector('#studioCanvas')
    const cctx=cv.getContext('2d')

    const assets=()=>({ops,arts,photos,photoColors,mark,customImages,matchSummary:ctxData.matchSummary,walkStatus:ctxData.walkStatus||''})

    function layerLabel(l){
      if(l.type==='art')return T('studio.layerArt')+(ops.length>1?' · '+opLabel(ops[l.opIdx]||ops[0]):'')
      if(l.type==='swatches')return T('studio.layerSwatches')
      if(l.type==='nameplate')return T('studio.layerNameplate')
      if(l.type==='text')return T('studio.layerText')+' · '+(l.text||'').slice(0,6)
      if(l.type==='sticker')return T('studio.stk_'+l.kind)
      if(l.type==='image')return T('studio.layerImage')+(l.name?' · '+l.name.slice(0,6):'')
      return l.id
    }

    function drawPreview(){
      if(destroyed)return
      const lay=frameLayout(state.ratio,state.template)
      lastLay=lay
      const previewScale=Math.min(1,760/Math.max(lay.W,lay.H))
      const pw=Math.round(lay.W*previewScale),ph=Math.round(lay.H*previewScale)
      if(cv.width!==pw||cv.height!==ph){cv.width=pw;cv.height=ph}
      cctx.save()
      cctx.setTransform(previewScale,0,0,previewScale,0,0)
      const res=paint(cctx,state,assets(),{interactive:true})
      cctx.restore()
      lastBoxes=res.boxes
      const rEl=host.querySelector('#studioRights')
      if(rEl){
        if(res.credits.illustrated){
          rEl.hidden=false
          rEl.innerHTML=T('poster.rightsHtml',{credits:esc(res.credits.line)})
        }else{rEl.hidden=true;rEl.textContent=''}
      }
    }

    function renderLayerChips(){
      const list=host.querySelector('#studioLayerList')
      if(!list)return
      const chips=[
        `<div class="studioChip${state.selected==='bg'?' on':''}"><button type="button" class="chipSelect" data-sel="bg">${esc(T('studio.layerBg'))}</button></div>`,
        ...state.layers.map(l=>`<div class="studioChip${state.selected===l.id?' on':''}${l.visible?'':' dim'}">
          <button type="button" class="chipSelect" data-sel="${l.id}">${esc(layerLabel(l))}</button>
          <button type="button" class="chipEye" data-eye="${l.id}" aria-pressed="${l.visible}" title="${esc(l.visible?T('studio.hideLayer'):T('studio.showLayer'))}">${l.visible?'●':'○'}</button>
        </div>`)
      ]
      list.innerHTML=chips.join('')
      const topAdd=host.querySelector('#studioAddCoOpTop')
      if(topAdd)topAdd.hidden=state.layers.filter(x=>x.type==='art').length>=Math.min(LIMITS.maxOps,ops.length)
    }

    function colorPaletteChoices(currentHex){
      const base=['#FFFFFF','#151C24','#5BD7FF','#FFD28A',...(ops[0]?.p||[]).map(t=>t.hex)]
      const uniq=[...new Set(base)]
      return `<div class="studioSwatches">${uniq.map(hex=>`<button type="button" data-scolor="${hex}" style="background:${hex}" aria-pressed="${(currentHex||'').toUpperCase()===hex.toUpperCase()}" title="${hex}"></button>`).join('')}</div>`
    }

    function renderInspector(){
      const box=host.querySelector('#studioInspector')
      if(!box)return
      if(state.selected==='bg'){
        box.innerHTML=`<div class="studioLabel">${esc(T('studio.layerBg'))}</div>
          ${photos.length>1?`<div class="studioPhotoRow">${photos.map((ph,i)=>`<button type="button" data-bgphoto="${i}" aria-pressed="${state.bg.photoIdx===i}"><img src="${ph.url}" alt=""></button>`).join('')}</div>`:''}
          <label class="studioSlider"><span>${esc(T('studio.bgZoom'))}<b>${Math.round(state.bg.zoom*100)}%</b></span><input type="range" data-bgk="zoom" min="1" max="2.2" step="0.02" value="${state.bg.zoom}"></label>
          <label class="studioSlider"><span>${esc(T('studio.bgDim'))}<b>${Math.round(state.bg.dim*100)}%</b></span><input type="range" data-bgk="dim" min="0" max="0.65" step="0.02" value="${state.bg.dim}"></label>
          <label class="studioSlider"><span>${esc(T('studio.bgBlur'))}<b>${Math.round(state.bg.blur)}px</b></span><input type="range" data-bgk="blur" min="0" max="12" step="1" value="${state.bg.blur}"></label>`
        return
      }
      const l=state.layers.find(x=>x.id===state.selected)
      if(!l){state.selected='bg';renderInspector();return}
      const idx=state.layers.indexOf(l)
      let extra=''
      if(l.type==='art'){
        const multiPicker=ops.length>1?`<div class="studioPills">${ops.map((o,i)=>`<button type="button" data-artop="${i}" aria-pressed="${l.opIdx===i}">${esc(opLabel(o))}</button>`).join('')}</div>
          ${state.layers.filter(x=>x.type==='art').length<Math.min(LIMITS.maxOps,ops.length)?`<button type="button" id="studioAddCoOp" class="soft">+ ${esc(T('studio.addCoOp'))}</button>`:''}`:''
        extra=`${multiPicker}<div class="studioChecks">
          <button type="button" class="soft" data-toggle="flipX" aria-pressed="${Boolean(l.flipX)}">${esc(T('studio.flipX'))}</button>
          <button type="button" class="soft" data-toggle="shadow" aria-pressed="${Boolean(l.shadow)}">${esc(T('studio.shadow'))}</button>
        </div>`
      }else if(l.type==='swatches'){
        extra=`<div class="studioPills">
          ${['row','col','dots'].map(k=>`<button type="button" data-swlay="${k}" aria-pressed="${l.layout===k}">${esc(T('studio.sw_'+k))}</button>`).join('')}
        </div>
        <div class="studioChecks">
          ${photoColors.length?`<button type="button" class="soft" data-swsrc="pair" aria-pressed="${l.source==='pair'}">${esc(T('studio.swPair'))}</button>
          <button type="button" class="soft" data-swsrc="op" aria-pressed="${l.source==='op'}">${esc(T('studio.swOpOnly'))}</button>`:''}
          <button type="button" class="soft" data-toggle="showHex" aria-pressed="${Boolean(l.showHex)}">${esc(T('studio.showHexShort'))}</button>
        </div>`
      }else if(l.type==='nameplate'){
        extra=`<div class="studioPills">
          ${['glass','paper','bare'].map(k=>`<button type="button" data-npstyle="${k}" aria-pressed="${l.style===k}">${esc(T('studio.np_'+k))}</button>`).join('')}
        </div>`
      }else if(l.type==='text'){
        extra=`<input id="studioTextInput" type="text" maxlength="${LIMITS.maxTextLen}" value="${esc(l.text||'')}" placeholder="${esc(T('studio.textPh'))}">
          ${colorPaletteChoices(l.color)}
          <div class="studioPills">
            <button type="button" data-tdir="h" aria-pressed="${l.dir!=='v'}">${esc(T('studio.dirH'))}</button>
            <button type="button" data-tdir="v" aria-pressed="${l.dir==='v'}">${esc(T('studio.dirV'))}</button>
            ${['glass','paper','bare'].map(k=>`<button type="button" data-tbg="${k}" aria-pressed="${l.backdrop===k}">${esc(T('studio.np_'+k))}</button>`).join('')}
          </div>`
      }else if(l.type==='sticker'){
        extra=`<div class="studioPills">${STICKERS.map(k=>`<button type="button" data-stkkind="${k}" aria-pressed="${l.kind===k}">${esc(T('studio.stk_'+k))}</button>`).join('')}</div>
          ${colorPaletteChoices(l.color)}`
      }else if(l.type==='image'){
        extra=`<div class="studioChecks">
          <button type="button" class="soft" data-toggle="flipX" aria-pressed="${Boolean(l.flipX)}">${esc(T('studio.flipX'))}</button>
          <button type="button" class="soft" data-toggle="framed" aria-pressed="${Boolean(l.framed)}">${esc(T('studio.imgFrame'))}</button>
        </div>`
      }

      box.innerHTML=`<div class="studioRowHead"><span class="studioLabel">${esc(layerLabel(l))}</span><div class="studioOrderBtns">
          <button type="button" class="soft" data-z="-1" ${idx<=0?'disabled':''} title="${esc(T('studio.layerDown'))}">↓</button>
          <button type="button" class="soft" data-z="1" ${idx>=state.layers.length-1?'disabled':''} title="${esc(T('studio.layerUp'))}">↑</button>
          ${l.core?`<button type="button" class="soft" data-toggle="visible">${esc(l.visible?T('studio.hideLayer'):T('studio.showLayer'))}</button>`:
            `<button type="button" class="soft dangerTxt" data-del="${l.id}">${esc(T('studio.deleteLayer'))}</button>`}
        </div></div>
        ${extra}
        <label class="studioSlider"><span>${esc(T('studio.scale'))}<b>${Math.round(l.scale*100)}%</b></span><input type="range" data-lk="scale" min="0.25" max="1.9" step="0.02" value="${l.scale}"></label>
        <label class="studioSlider"><span>${esc(T('studio.rotate'))}<b>${Math.round(l.rot)}°</b></span><input type="range" data-lk="rot" min="-45" max="45" step="1" value="${l.rot}"></label>
        <label class="studioSlider"><span>${esc(T('studio.opacity'))}<b>${Math.round(l.opacity*100)}%</b></span><input type="range" data-lk="opacity" min="0.2" max="1" step="0.02" value="${l.opacity}"></label>`
    }

    function syncAll(){renderLayerChips();renderInspector();drawPreview()}

    // Pointer interaction: select + drag to move + drag bottom-right corner handle to scale
    function canvasPoint(e){
      const r=cv.getBoundingClientRect()
      return [(e.clientX-r.left)*lastLay.W/r.width,(e.clientY-r.top)*lastLay.H/r.height]
    }
    cv.onpointerdown=e=>{
      const [px,py]=canvasPoint(e)
      // Check if user grabbed the bottom-right scale handle of the currently selected layer
      const curBox=lastBoxes.find(b=>b.id===state.selected)
      if(curBox){
        const l=state.layers.find(x=>x.id===curBox.id)
        const hx=curBox.cx+(curBox.bw/2+6)*Math.cos(curBox.rad)-(curBox.bh/2+6)*Math.sin(curBox.rad)
        const hy=curBox.cy+(curBox.bw/2+6)*Math.sin(curBox.rad)+(curBox.bh/2+6)*Math.cos(curBox.rad)
        if(l&&Math.hypot(px-hx,py-hy)<=28){
          drag={mode:'scale',id:l.id,cx:curBox.cx,cy:curBox.cy,d0:Math.max(20,Math.hypot(px-curBox.cx,py-curBox.cy)),s0:l.scale}
          cv.setPointerCapture?.(e.pointerId)
          return
        }
      }
      const hit=hitTest(lastBoxes,px,py)
      state.selected=hit
      if(hit==='bg'){
        drag={mode:'bg',px,py,x0:state.bg.x,y0:state.bg.y}
      }else{
        const l=state.layers.find(x=>x.id===hit)
        if(l)drag={mode:'move',id:hit,px,py,x0:l.x,y0:l.y}
      }
      cv.setPointerCapture?.(e.pointerId)
      syncAll()
    }
    cv.onpointermove=e=>{
      if(!drag)return
      const [px,py]=canvasPoint(e)
      if(drag.mode==='bg'){
        state.bg.x=clamp(drag.x0-(px-drag.px)/Math.max(200,lastLay.stage.w),0,1)
        state.bg.y=clamp(drag.y0-(py-drag.py)/Math.max(200,lastLay.stage.h),0,1)
      }else if(drag.mode==='move'){
        const l=state.layers.find(x=>x.id===drag.id)
        if(l){
          l.x=clamp(drag.x0+(px-drag.px)/lastLay.stage.w,-.08,1.08)
          l.y=clamp(drag.y0+(py-drag.py)/lastLay.stage.h,-.08,1.08)
        }
      }else if(drag.mode==='scale'){
        const l=state.layers.find(x=>x.id===drag.id)
        if(l){
          const d1=Math.max(20,Math.hypot(px-drag.cx,py-drag.cy))
          l.scale=clamp(drag.s0*(d1/drag.d0),.25,1.9)
          const slider=host.querySelector('input[data-lk="scale"]')
          if(slider){slider.value=l.scale;const b=slider.previousElementSibling?.querySelector('b');if(b)b.textContent=Math.round(l.scale*100)+'%'}
        }
      }
      drawPreview()
    }
    cv.onpointerup=cv.onpointercancel=()=>{drag=null}

    // Delegated clicks & inputs inside Studio tools
    host.addEventListener('click',e=>{
      const b=e.target.closest('button')
      if(!b)return
      if(b.dataset.sratio){
        state.ratio=b.dataset.sratio
        for(const x of host.querySelectorAll('[data-sratio]'))x.setAttribute('aria-pressed',String(x.dataset.sratio===state.ratio))
        drawPreview();return
      }
      if(b.dataset.stpl){
        state.template=b.dataset.stpl
        for(const x of host.querySelectorAll('[data-stpl]'))x.setAttribute('aria-pressed',String(x.dataset.stpl===state.template))
        const np=state.layers.find(x=>x.id==='name-0')
        if(np)np.style=state.template==='polaroid'||state.template==='gallery'?'paper':'glass'
        syncAll();return
      }
      if(b.dataset.sel){state.selected=b.dataset.sel;syncAll();return}
      if(b.dataset.eye){
        const l=state.layers.find(x=>x.id===b.dataset.eye)
        if(l){l.visible=!l.visible;syncAll()}
        return
      }
      if(b.id==='studioAddText'){
        const l=addTextLayer(state,ctxData.caption||T('studio.defaultText'),'#FFFFFF')
        if(!l)say(T('studio.limitText',{n:LIMITS.maxTexts}))
        else syncAll()
        return
      }
      if(b.id==='studioAddSticker'){
        const order=['stamp','tape','brand','rhombus','spark','frame']
        const nextKind=order[state.layers.filter(x=>x.type==='sticker').length%order.length]
        const l=addStickerLayer(state,nextKind,'#FFFFFF')
        if(!l)say(T('studio.limitSticker',{n:LIMITS.maxStickers}))
        else syncAll()
        return
      }
      if(b.id==='studioAddImage'){
        if(state.layers.filter(x=>x.type==='image').length>=LIMITS.maxImages){say(T('studio.limitImage',{n:LIMITS.maxImages}));return}
        host.querySelector('#studioImageInput').click();return
      }
      if(b.id==='studioAddCoOp'||b.id==='studioAddCoOpTop'){
        const used=new Set(state.layers.filter(x=>x.type==='art').map(x=>x.opIdx))
        const nextIdx=ops.findIndex((_,i)=>!used.has(i))
        if(nextIdx>=0&&addOperatorLayer(state,nextIdx,ops.length))syncAll()
        return
      }
      if(b.id==='studioReset'){
        const fresh=createState({defaultTheme:typeof readDefaultPostcardTheme==='function'?readDefaultPostcardTheme():'dark',ratio:state.ratio,template:state.template,hasPhotoColors:photoColors.length>0,initialOps:ctxData.initialOps||1})
        state.bg=fresh.bg;state.layers=fresh.layers;state.selected=fresh.selected
        customImages.clear()
        syncAll();return
      }
      if(b.dataset.bgphoto!==undefined){state.bg.photoIdx=+b.dataset.bgphoto;syncAll();return}
      const l=state.layers.find(x=>x.id===state.selected)
      if(!l)return
      if(b.dataset.z){if(moveLayerOrder(state,l.id,+b.dataset.z))syncAll();return}
      if(b.dataset.del){if(removeLayer(state,b.dataset.del))syncAll();return}
      if(b.dataset.toggle){l[b.dataset.toggle]=!l[b.dataset.toggle];syncAll();return}
      if(b.dataset.artop!==undefined){l.opIdx=+b.dataset.artop;syncAll();return}
      if(b.dataset.swlay){
        l.layout=b.dataset.swlay
        if(l.layout==='col'&&l.y>.74)l.y=.72
        syncAll();return
      }
      if(b.dataset.swsrc){l.source=b.dataset.swsrc;syncAll();return}
      if(b.dataset.npstyle){l.style=b.dataset.npstyle;syncAll();return}
      if(b.dataset.scolor){l.color=b.dataset.scolor;syncAll();return}
      if(b.dataset.tdir){l.dir=b.dataset.tdir;syncAll();return}
      if(b.dataset.tbg){l.backdrop=b.dataset.tbg;syncAll();return}
      if(b.dataset.stkkind){
        const prev=l.kind
        l.kind=b.dataset.stkkind
        if(l.kind==='frame'){l.x=.5;l.y=.5;l.rot=0}
        else if(prev==='frame'&&Math.abs(l.x-.5)<.05&&Math.abs(l.y-.5)<.05){l.x=.78;l.y=.14}
        if(l.kind==='tape'&&l.rot===0)l.rot=-12
        syncAll();return
      }
    })

    host.addEventListener('input',e=>{
      const t=e.target
      if(t.dataset.bgk){
        state.bg[t.dataset.bgk]=Number(t.value)
        const b=t.previousElementSibling?.querySelector('b')
        if(b)b.textContent=t.dataset.bgk==='blur'?Math.round(state.bg.blur)+'px':Math.round(state.bg[t.dataset.bgk]*100)+'%'
        drawPreview();return
      }
      const l=state.layers.find(x=>x.id===state.selected)
      if(!l)return
      if(t.dataset.lk){
        l[t.dataset.lk]=Number(t.value)
        const b=t.previousElementSibling?.querySelector('b')
        if(b)b.textContent=t.dataset.lk==='rot'?Math.round(l.rot)+'°':Math.round(l[t.dataset.lk]*100)+'%'
        drawPreview();return
      }
      if(t.id==='studioTextInput'){
        l.text=t.value.slice(0,LIMITS.maxTextLen)
        renderLayerChips();drawPreview()
      }
    })

    host.querySelector('#studioImageInput').onchange=async e=>{
      const f=e.target.files?.[0];e.target.value=''
      if(!f)return
      try{
        const res=await compressCustomImage(f)
        if(destroyed)return
        const assetId='u'+Date.now()+'_'+Math.random().toString(36).slice(2,6)
        customImages.set(assetId,res.img)
        addImageLayer(state,{id:assetId,w:res.w,h:res.h,name:f.name.replace(/\.[^.]+$/,'')})
        syncAll()
      }catch{say(T('photo.readError'))}
    }

    async function renderExportBlob(){
      const lay=frameLayout(state.ratio,state.template)
      const c=document.createElement('canvas');c.width=lay.W;c.height=lay.H
      const g=c.getContext('2d')
      g.imageSmoothingQuality='high'
      paint(g,state,assets(),{interactive:false})
      try{
        return await new Promise(res=>c.toBlob(res,'image/png'))
      }finally{c.width=c.height=1}
    }

    const exportFileName=()=>{
      const safe=s=>s.replace(/[\\/:*?"<>|]/g,'_')
      const op=ops[0]
      return safe('TerraPalette-'+T('studio.fileTag')+'-'+(op?opLabel(op)+'-'+skinLabel(op):'card')+'-'+RATIOS[state.ratio].label.replace(':','x')+'.png')
    }

    host.querySelector('#studioExport').onclick=async()=>{
      const btn=host.querySelector('#studioExport')
      btn.disabled=true
      try{
        const blob=await renderExportBlob()
        if(!blob||destroyed)return
        if(exportUrl)URL.revokeObjectURL(exportUrl)
        exportUrl=URL.createObjectURL(blob)
        const a=document.createElement('a')
        a.href=exportUrl;a.download=exportFileName()
        host.append(a);a.click();a.remove()
        say(T('studio.exported'))
      }finally{if(!destroyed)btn.disabled=false}
    }

    if(navigator.canShare&&navigator.share){
      const sBtn=host.querySelector('#studioShare')
      sBtn.hidden=false
      sBtn.onclick=async()=>{
        sBtn.disabled=true
        try{
          const blob=await renderExportBlob()
          if(!blob||destroyed)return
          const files=[new File([blob],exportFileName(),{type:'image/png'})]
          if(navigator.canShare({files}))await navigator.share({files})
          else say(T('poster.shareFallback'))
        }catch(err){if(err?.name!=='AbortError')say(T('poster.shareFallback'))}
        finally{if(!destroyed)sBtn.disabled=false}
      }
    }

    renderLayerChips()
    renderInspector()
    // Load brand mark & operator illustrations, then paint!
    const [mImg,...aImgs]=await Promise.all([imageFrom(logoUrl),...ops.map(o=>imageFrom(artUrl(o)))])
    if(destroyed)return {destroy(){}}
    mark=mImg;arts=aImgs
    syncAll()

    return {
      state,
      destroy(){
        destroyed=true
        if(exportUrl){URL.revokeObjectURL(exportUrl);exportUrl=null}
        customImages.clear()
      }
    }
  }

  return {
    RATIOS,TEMPLATES,STICKERS,LIMITS,
    frameLayout,clampLayer,createState,addTextLayer,addStickerLayer,addImageLayer,
    addOperatorLayer,moveLayerOrder,removeLayer,hitTest,activeCredits,paint,mount
  }
})()
if(typeof module==='object')module.exports=PostcardStudio
