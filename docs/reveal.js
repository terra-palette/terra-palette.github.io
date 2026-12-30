'use strict'
// A reveal is attached only to an earned, live selection. Opening a profile,
// importing a backup and reconciling an account never call this module.
const Reveal=(()=>{
  const box=$('reveal')
  let restore,keyHandler,scrollTimer,gridObserver
  // Only palette colours enter SVG attributes. No photo or remote asset is used.
  function landscape(c,uid=''){
    const [night,far,sky,horizon,light]=c
    const lights=Array.from({length:32},(_,i)=>{
      const x=15+i*71%446,y=80+i*59%285,r=i%6===0?2.3:1.25
      return `<rect x="${x}" y="${y}" width="${r}" height="${r}" fill="white" opacity="${.3+i%4*.2}"/>`
    }).join('')
    const skyId='arSky'+uid,haloId='arHalo'+uid,seaId='arSea'+uid
    // A five-colour evening sky, harbour and distant antenna array.
    return `<svg class="arrival-sky" viewBox="0 0 480 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="${skyId}" x1="0" y1="0" x2=".18" y2="1">
          <stop stop-color="${night}"/><stop offset=".24" stop-color="${far}"/>
          <stop offset=".56" stop-color="${sky}"/><stop offset=".75" stop-color="${horizon}"/>
          <stop offset="1" stop-color="${night}"/>
        </linearGradient>
        <radialGradient id="${haloId}">
          <stop stop-color="${light}" stop-opacity=".96"/><stop offset=".55" stop-color="${horizon}" stop-opacity=".44"/>
          <stop offset="1" stop-color="${sky}" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="${seaId}" x2="0" y2="1">
          <stop stop-color="${horizon}"/><stop offset=".36" stop-color="${far}"/><stop offset="1" stop-color="#0c151f"/>
        </linearGradient>
      </defs>
      <path fill="url(#${skyId})" d="M0 0H480V480H0Z"/>
      <circle cx="251" cy="237" r="240" fill="url(#${haloId})"/>
      <g class="arrival-sun">
        <circle cx="244" cy="226" r="106" fill="${light}" opacity=".88"/>
        <circle cx="244" cy="226" r="106" fill="white" opacity=".3"/>
      </g>
      <g fill="#fff" opacity=".22">
        <path d="M0 128l101-8-31 7 71-3-122 12H0ZM0 141l61-2L0 145ZM480 248l-132 14 50 2-109 10 191-11Z"/>
        <path d="M66 195l75-4-31 4 126-7-149 13ZM266 98l86-10 4-5 124-12v7Z"/>
      </g>
      <g stroke="#fff" stroke-width=".9" fill="none">
        <circle cx="244" cy="226" r="151" opacity=".34"/>
        <circle class="arrival-orbit" cx="244" cy="226" r="159" stroke-dasharray="1 6.14" stroke-width="4" opacity=".62"/>
        <path opacity=".66" d="M244 56v34m0 277v19M71 226h37m272 0h37M240 64h8M78 222v8M410 222v8"/>
      </g>
      <g class="arrival-sparks">${lights}</g>
      <path fill="${far}" opacity=".44" d="M0 265l71 45 24-4 41 27 29-6 58 18 29-7 29 5 40-22 28 1 69-47 62-4v160H0Z"/>
      <path fill="${night}" opacity=".75" d="M0 314l95 24 13-9 39 12 18 10 47 6 19-3 23 7 68-18 34-23 16 1 38-28 70 2v91H0Z"/>
      <path fill="url(#${seaId})" d="M0 365h480v115H0Z"/>
      <path fill="${light}" opacity=".73" d="M179 366h105l-58 3h-39Zm13 6h62l-20 2Zm-11 7h92l-45 2Zm-9 7h37l19-2 44 3-83 1Zm47 5h68l-43 2Zm-50 7h65l-17 2Zm38 8h54l-39 2Z"/>
      <g fill="#101820">
        <path d="M0 330h41v11h21v-18h7v8h11v17h7v-5h18v7h15v10h29v-5h19v8h20v6l-113 9L0 375Zm320 33h24v-20h16v13h19v-62h11v13h12v-39h13v30h13v-39h36v-31h16v154l-160-12Z"/>
        <path d="M21 345V185h3v32h4v53h7v8h-6l6 70ZM5 245h58v4H5Zm5-21h33v3H10Zm34 117v-57h3v57Zm288 9v-49h2v49Zm52-53v-58h2v58Zm25-25v-75h2v75Z"/>
        <path d="M0 401l42-12 39 10 18 1 56 18 69 11 36-5 84-19 17-11 119-32v118H0Z"/>
      </g>
      <path fill="none" stroke="#101820" stroke-width="1.4" d="M22 224Q4 250-11 256M24 246Q70 338 119 354M332 316Q361 329 385 258Q393 275 410 232Q429 273 480 207M0 254l24-30 38 22-33 27"/>
      <path stroke="${light}" stroke-width="3" d="M22 185h3m3 158h5m42-4h3m12 10h7m34 15h3m249-61h3m25 16h3m-1-14h3m-6-105h2m-8 133h4m20 1h4"/>
    </svg>`
  }
  function crane(c){
    // Facets share a crease, so the wing opens around its base.
    const [shadow,fold,body,wing,tip]=c
    return `<svg class="arrival-crane" viewBox="0 0 366 286" aria-hidden="true">
      <g stroke="#fff" stroke-opacity=".24" stroke-linejoin="round" stroke-width="1">
        <g class="arrival-wing"><path fill="${fold}" d="M156 165L244 8l-18 121-29 43Z"/>
        <path fill="${shadow}" d="M244 8l-47 164-22-14Z"/></g>
        <path fill="${shadow}" d="M18 210l148-77 45 45Z"/>
        <path fill="${body}" d="M18 210l168-58 8 18Z"/>
        <path fill="${fold}" d="M160 190l20-62 77 17-35 65Z"/>
        <path fill="${shadow}" d="M173 185l-38 91 86-67Z"/>
        <path fill="${body}" d="M135 276l63-100 23 33Z"/>
        <path fill="${fold}" d="M199 174L303 86l-48 99-34 24Z"/>
        <path fill="${tip}" d="M199 174L303 86l-82 123Z"/>
        <path fill="${shadow}" d="M303 86l42 43-59-12Z"/>
        <path fill="${wing}" d="M303 86l42 43-48-27Z"/>
        <g class="arrival-fold"><path fill="${wing}" d="M17 49l183 97 21 63-94-26Z"/>
        <path fill="${tip}" d="M17 49l183 97 21 63Z"/>
        <path fill="${body}" d="M17 49l204 160-94-26Z"/>
        <path fill="${fold}" d="M17 49l110 134 94 26-78-39Z"/></g>
      </g></svg>`
  }
  function signalColor(v){
    const sorted=v.p.slice().sort((a,b)=>a.l[0]-b.l[0])
    const c=sorted.map(t=>t.hex)
    return {c,color:sorted[3].l[0]>.69?c[3]:sorted[4].l[0]>.69?c[4]:'#9ae2ff'}
  }
  function clear(){
    clearTimeout(scrollTimer);scrollTimer=null
    if(gridObserver){gridObserver.disconnect();gridObserver=null}
    if(!box.open)return
    if(keyHandler){box.removeEventListener('keydown',keyHandler);keyHandler=null}
    box.classList.remove('multi')
    box.close()
    box.replaceChildren()
    if(restore?.isConnected)restore.focus({preventScroll:true})
    restore=null
  }
  box.addEventListener('cancel',e=>{e.preventDefault();clear()})
  box.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.preventDefault();clear()}
    else if(e.key==='Tab'&&box.classList.contains('fallback')){
      const controls=Array.from(box.querySelectorAll('button'))
      const index=controls.indexOf(document.activeElement)
      e.preventDefault();controls[(index+(e.shiftKey?-1:1)+controls.length)%controls.length].focus()
    }
  })
  box.addEventListener('click',e=>{
    if(e.target!==box)return
    const r=box.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)clear()
  })
  function openModal(){
    restore=document.activeElement
    if(typeof box.showModal!=='function'){
      box.classList.add('fallback')
      box.showModal=()=>{box.open=true;box.setAttribute('open','')}
      box.close=()=>{box.open=false;box.removeAttribute('open')}
    }
    box.showModal()
    $('arrivalTitle')?.focus({preventScroll:true})
    box.scrollTop=0
  }
  function show(v,method,isFirst=true){
    const multi=method==='walk'
    const {c,color}=signalColor(v)
    const grade=multi?T('walk.statusResonant'):method==='high'?T('single.labelHigh'):T('single.labelMet')
    const nm=opLabel(v),sub=opSubLabel(v),st=skinLabel(v)
    const sizeClass=I18n.nameScale(nm)
    const callsign=sub&&sub!==v.no?`${esc(sub)}<span>/</span>${esc(v.no)}`:esc(v.no)
    const kicker=isFirst?T('reveal.firstKicker'):T('reveal.updatedKicker')
    const kickerEn=isFirst?'FIRST CONTACT':'RECORD UPDATED'
    const art=v.hasArt?`<img class="arrival-art" alt="${esc(nm+' · '+st)}" src="${artUrl(v)}">`:crane(c)
    box.classList.remove('multi')
    box.style.setProperty('--signal',color)
    box.innerHTML=`<div class="arrival-frame">
      <div class="arrival-scene">
        ${landscape(c)}
        <div class="arrival-figure">${art}</div>
        <span class="arrival-brand" aria-hidden="true"><b>${v.p.map(t=>`<i style="background:${t.hex}"></i>`).join('')}</b>TERRA PALETTE</span>
        <div class="arrival-credit">${credit(v)}</div>
      </div>
      <div class="arrival-sheet">
        <div class="arrival-kicker"><i></i>${esc(kicker)}${I18n.lang==='en'?'':`<span lang="en">${kickerEn}</span>`}</div>
        <h2 id="arrivalTitle" tabindex="-1" autofocus class="${sizeClass}"><b>${I18n.nameHtml(nm,esc)}</b> <span>${esc(T('reveal.responded'))}</span></h2>
        <div class="arrival-callsign">${callsign}</div>
        <div class="arrival-meta" id="arrivalMeta">
          <strong>${esc(jobLabel(v.job))}<i>/</i>${esc(st)}</strong>
          <span>${esc(grade)}</span>
        </div>
        <div class="arrival-palette" aria-hidden="true">${v.p.map((t,i)=>`<i style="--delay:${i*70}ms;background:${t.hex}"></i>`).join('')}</div>
        <div class="arrival-actions">
          <button type="button" id="arrivalPoster">${icon('card')}${esc(multi?T('reveal.posterWalk'):T('reveal.posterSingle'))}</button>
          <button type="button" id="arrivalContinue">${esc(T('reveal.viewResult'))}</button>
        </div>
      </div>
      <button type="button" id="arrivalClose" aria-label="${esc(T('reveal.closeAria'))}">${icon('close')}</button>
    </div>`
    $('arrivalClose').onclick=clear
    $('arrivalContinue').onclick=()=>{
      clear()
      const node=multi?$('summary'):$('result')
      if(innerWidth<825)node.scrollIntoView({block:'nearest'})
    }
    $('arrivalPoster').onclick=()=>{clear();poster(multi)}
    openModal()
    PortraitFocus?.centerSingle(box.querySelector('.arrival-art'),v,box.querySelector('.arrival-figure'))
  }
  function showMulti(members,fresh,tier){
    const lead=members[0].r.op
    const {c,color}=signalColor(lead)
    const total=members.length
    const shown=members.slice(0,5)
    const isStrip=shown.length<=3
    const cells=shown.map((m,i)=>{
      const v=m.r.op,isLead=i===0,nm=opLabel(v),st=skinLabel(v)
      const sorted=v.p.slice().sort((a,b)=>a.l[0]-b.l[0]).map(t=>t.hex)
      const media=v.hasArt?`<img alt="${esc(nm+' · '+st)}" src="${artUrl(v)}">`:crane(sorted)
      const sw=v.p.map(t=>`<i style="background:${t.hex}"></i>`).join('')
      return `<button type="button" class="sa-cell${isLead?' is-lead':''}${v.hasArt?'':' is-emblem'}" data-jump="${i+1}" data-cell-idx="${i}" style="--glow:${v.tint}" aria-label="${esc(T('reveal.cellAria',{name:nm,title:st}))}">
        <span class="sa-bg" aria-hidden="true"></span>
        <span class="sa-art">${media}</span>
        <span class="sa-grad" aria-hidden="true"></span>
        <span class="sa-meta">
          <span class="sa-badge">${esc(isLead?T('single.tagBest'):T('single.tagCo'))}</span>
          <b>${esc(nm)}</b>
          <small>${esc(st)}</small>
          <span class="sa-bar" aria-hidden="true">${sw}</span>
        </span>
      </button>`
    }).join('')
    const newCount=fresh.filter(Boolean).length
    const roster=members.map((m,i)=>{
      const v=m.r.op
      return `<button type="button" class="multi-chip${fresh[i]?' is-new':''}" data-jump="${i+1}"><b>${esc(opLabel(v))}</b><small>${esc(fresh[i]?T('reveal.chipNew'):T('reveal.chipSeen'))}</small></button>`
    }).join('')
    const singleSlides=members.map((m,i)=>{
      const v=m.r.op,sc=signalColor(v),nm=opLabel(v),sub=opSubLabel(v),st=skinLabel(v)
      const sizeClass=I18n.nameScale(nm)
      const callsign=sub&&sub!==v.no?`${esc(sub)}<span>/</span>${esc(v.no)}`:esc(v.no)
      const grade=m.grade==='high'?T('single.labelHigh'):T('single.labelMet')
      const kicker=fresh[i]?T('reveal.firstKicker'):T('reveal.updatedKicker')
      const kickerEn=fresh[i]?'FIRST CONTACT':'RECORD UPDATED'
      const art=v.hasArt?`<img class="arrival-art" data-single-idx="${i}" ${i>1?'loading="lazy"':''} decoding="async" alt="${esc(nm+' · '+st)}" src="${artUrl(v)}">`:crane(sc.c)
      return `<article class="reveal-slide" data-slide="${i+1}" aria-label="${esc(nm+' · '+st)}">
        <div class="arrival-frame" style="--signal:${sc.color}">
          <div class="arrival-scene">
            ${landscape(sc.c,'_'+i)}
            <div class="arrival-figure">${art}</div>
            <span class="arrival-brand" aria-hidden="true"><b>${v.p.map(t=>`<i style="background:${t.hex}"></i>`).join('')}</b>TERRA PALETTE</span>
            <div class="arrival-credit">${credit(v)}</div>
          </div>
          <div class="arrival-sheet">
            <div class="arrival-kicker"><i></i>${esc(kicker)}${I18n.lang==='en'?'':`<span lang="en">${kickerEn}</span>`}</div>
            <h2 class="slide-title${sizeClass?' '+sizeClass:''}"><b>${I18n.nameHtml(nm,esc)}</b> <span>${esc(T('reveal.responded'))}</span></h2>
            <div class="arrival-callsign">${callsign}</div>
            <div class="arrival-meta">
              <strong>${esc(jobLabel(v.job))}<i>/</i>${esc(st)}</strong>
              <span>${esc(grade)}</span>
            </div>
            <div class="arrival-palette" aria-hidden="true">${v.p.map((t,j)=>`<i style="--delay:${j*70}ms;background:${t.hex}"></i>`).join('')}</div>
            <div class="arrival-actions">
              <button type="button" class="arrival-primary" data-single-poster="${i}">${icon('card')}${esc(T('reveal.posterOne'))}</button>
              <button type="button" class="arrival-secondary" data-continue>${esc(T('reveal.viewResult'))}</button>
            </div>
          </div>
        </div>
      </article>`
    }).join('')
    const slideCount=total+1
    const dots=Array.from({length:slideCount},(_,i)=>
      `<button type="button" data-slide-dot="${i}" aria-label="${esc(i?T('reveal.dotOp',{n:i}):T('reveal.dotOverview'))}" aria-current="${i===0?'true':'false'}"></button>`).join('')
    box.classList.add('multi')
    box.style.setProperty('--signal',color)
    box.innerHTML=`<div class="reveal-shell">
      <div class="reveal-track" id="revealTrack" role="region" aria-label="${esc(T('reveal.trackAria',{tier:tier.title}))}">
        <article class="reveal-slide" data-slide="0" aria-label="${esc(T('reveal.overviewAria',{tier:tier.title}))}">
          <div class="arrival-frame">
            <div class="arrival-scene multi-scene">
              <div class="sa-grid sa-n${shown.length}" id="multiGrid">${cells}${total>5?`<span class="multi-more">+${total-5}</span>`:''}</div>
            </div>
            <div class="arrival-sheet">
              <div class="arrival-kicker"><i></i>${esc(tier.title)}${I18n.lang==='en'?'':`<span lang="en">${tier.en}</span>`}</div>
              <h2 id="arrivalTitle" tabindex="-1" autofocus class="${I18n.lang==='en'?'long':''}"><b>${esc(tier.title)}</b> <span>${esc(T('reveal.totalCount',{n:total}))}</span></h2>
              <p class="multi-sub" id="arrivalMeta">${esc(T('reveal.multiSub',{n:newCount}))}</p>
              <div class="multi-roster" aria-label="${esc(T('reveal.rosterAria'))}">${roster}</div>
              <div class="arrival-actions">
                <button type="button" id="arrivalPoster">${icon('card')}${esc(T('reveal.posterMulti'))}</button>
                <button type="button" id="arrivalContinue">${esc(T('reveal.viewResult'))}</button>
              </div>
            </div>
          </div>
        </article>
        ${singleSlides}
      </div>
      <div class="reveal-nav">
        <button type="button" id="revealPrev" aria-label="${esc(T('reveal.prevAria'))}" disabled>‹</button>
        <div class="reveal-dots">${dots}</div>
        <span id="revealPage">1 / ${slideCount}</span>
        <button type="button" id="revealNext" aria-label="${esc(T('reveal.nextAria'))}">›</button>
      </div>
      <button type="button" id="arrivalClose" aria-label="${esc(T('reveal.closeAria'))}">${icon('close')}</button>
    </div>`
    const track=$('revealTrack')
    let activeSlide=0
    const reduce=window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
    function syncNav(index){
      if(!box.open||!$('revealPage'))return
      activeSlide=Math.max(0,Math.min(slideCount-1,index))
      $('revealPage').textContent=(activeSlide+1)+' / '+slideCount
      $('revealPrev').disabled=activeSlide===0
      $('revealNext').disabled=activeSlide===slideCount-1
      for(const d of box.querySelectorAll('[data-slide-dot]'))
        d.setAttribute('aria-current',String(+d.dataset.slideDot===activeSlide))
    }
    function jumpTo(index){
      const next=Math.max(0,Math.min(slideCount-1,index))
      syncNav(next)
      const target=track.querySelector(`[data-slide="${next}"]`)
      if(target)track.scrollTo?.({left:target.offsetLeft,behavior:reduce?'auto':'smooth'})
    }
    track.addEventListener('scroll',()=>{
      clearTimeout(scrollTimer)
      scrollTimer=setTimeout(()=>{
        const w=track.clientWidth||1
        syncNav(Math.round(track.scrollLeft/w))
      },60)
    },{passive:true})
    $('revealPrev').onclick=()=>jumpTo(activeSlide-1)
    $('revealNext').onclick=()=>jumpTo(activeSlide+1)
    for(const b of box.querySelectorAll('[data-slide-dot]'))b.onclick=()=>jumpTo(+b.dataset.slideDot)
    for(const b of box.querySelectorAll('[data-jump]'))b.onclick=()=>jumpTo(+b.dataset.jump)
    $('arrivalClose').onclick=clear
    $('arrivalContinue').onclick=()=>{
      clear()
      if(innerWidth<825)$('result').scrollIntoView({block:'nearest'})
    }
    $('arrivalPoster').onclick=()=>{clear();poster(false,{multi:true})}
    for(const b of box.querySelectorAll('[data-continue]'))b.onclick=()=>{
      clear()
      if(innerWidth<825)$('result').scrollIntoView({block:'nearest'})
    }
    for(const b of box.querySelectorAll('[data-single-poster]'))b.onclick=()=>{
      const idx=+b.dataset.singlePoster,item=members[idx]
      clear()
      if(item){
        const pos=results.indexOf(item.r)
        if(pos>=0){selected=pos;display()}
      }
      poster(false,{multi:false})
    }
    keyHandler=e=>{
      if(e.key==='ArrowLeft'){e.preventDefault();jumpTo(activeSlide-1)}
      else if(e.key==='ArrowRight'){e.preventDefault();jumpTo(activeSlide+1)}
    }
    box.addEventListener('keydown',keyHandler)
    openModal()
    const relayout=[]
    for(const cell of box.querySelectorAll('[data-cell-idx]')){
      const idx=+cell.dataset.cellIdx,v=shown[idx]?.r.op
      const img=cell.querySelector('.sa-art img')
      const fn=PortraitFocus?.layoutCell(cell,img,v,isStrip)
      if(fn)relayout.push(fn)
    }
    const gridEl=$('multiGrid')
    if(gridEl&&window.ResizeObserver&&relayout.length){
      gridObserver=new ResizeObserver(()=>{for(const fn of relayout)fn()})
      gridObserver.observe(gridEl)
    }
    for(const img of box.querySelectorAll('[data-single-idx]')){
      const v=members[+img.dataset.singleIdx]?.r.op
      PortraitFocus?.centerSingle(img,v,img.parentElement)
    }
  }
  function earn(v,method,owner){
    const fresh=Profile.record(v,method,owner)
    if(fresh==null)return false // A profile switch or failed write already has its own notice.
    const multi=method==='walk'
    const mode=Profile.revealMode||(Profile.effects?'first':'off')
    const shouldShow=mode==='always'||(mode==='first'&&fresh)
    if(shouldShow&&page===(multi?'walk':'single')&&!$('dialog').open&&!$('profilePanel').open){
      try{show(v,method,fresh);return true}catch{clear()}
    }
    say(multi?T('reveal.toastWalk'):fresh?T('reveal.toastNew'):T('reveal.toastUpdated'))
    return true
  }
  function earnMulti(members,owner){
    const at=Date.now()
    const items=members.map(m=>({v:m.r.op,method:m.grade==='high'?'highMulti':'multi'}))
    const multiEvent=[at,members.length,members.slice(0,12).map(m=>m.r.op.key)]
    const fresh=Profile.recordBatch(items,multiEvent,owner)
    if(fresh==null)return false
    const tier=Encounter.tier(members.length)
    const hasNew=fresh.some(Boolean)
    const mode=Profile.revealMode||(Profile.effects?'first':'off')
    const shouldShow=mode==='always'||(mode==='first'&&hasNew)
    if(shouldShow&&page==='single'&&!$('dialog').open&&!$('profilePanel').open){
      try{showMulti(members,fresh,tier);return true}catch{clear()}
    }
    say(hasNew?T('reveal.toastMultiNew',{tier:tier.title}):T('reveal.toastMultiUpdated',{tier:tier.title}))
    return true
  }
  return {earn,earnMulti,show,showMulti,clear}
})()
