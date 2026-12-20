'use strict'
// A reveal is attached only to an earned, live selection. Opening a profile,
// importing a backup and reconciling an account never call this module.
const Reveal=(()=>{
  const box=$('reveal')
  let restore
  // Only palette colours enter SVG attributes. No photo or remote asset is used.
  function landscape(c){
    const [night,far,sky,horizon,light]=c
    const lights=Array.from({length:32},(_,i)=>{
      const x=15+i*71%446,y=80+i*59%285,r=i%6===0?2.3:1.25
      return `<rect x="${x}" y="${y}" width="${r}" height="${r}" fill="white" opacity="${.3+i%4*.2}"/>`
    }).join('')
    // A five-colour evening sky, harbour and distant antenna array.
    return `<svg class="arrival-sky" viewBox="0 0 480 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="arSky" x1="0" y1="0" x2=".18" y2="1">
          <stop stop-color="${night}"/><stop offset=".24" stop-color="${far}"/>
          <stop offset=".56" stop-color="${sky}"/><stop offset=".75" stop-color="${horizon}"/>
          <stop offset="1" stop-color="${night}"/>
        </linearGradient>
        <radialGradient id="arHalo">
          <stop stop-color="${light}" stop-opacity=".96"/><stop offset=".55" stop-color="${horizon}" stop-opacity=".44"/>
          <stop offset="1" stop-color="${sky}" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="arSea" x2="0" y2="1">
          <stop stop-color="${horizon}"/><stop offset=".36" stop-color="${far}"/><stop offset="1" stop-color="#0c151f"/>
        </linearGradient>
      </defs>
      <path fill="url(#arSky)" d="M0 0H480V480H0Z"/>
      <circle cx="251" cy="237" r="240" fill="url(#arHalo)"/>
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
      <path fill="url(#arSea)" d="M0 365h480v115H0Z"/>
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

  function clear(){
    if(!box.open)return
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
  function show(v,method){
    const multi=method==='walk'
    const sorted=v.p.slice().sort((a,b)=>a.l[0]-b.l[0])
    const c=sorted.map(t=>t.hex)
    const color=sorted[3].l[0]>.69?c[3]:sorted[4].l[0]>.69?c[4]:'#9ae2ff'
    const grade=multi?'五色共鸣':method==='high'?'高度契合':'配色契合'
    const art=v.hasArt?`<img class="arrival-art" alt="${esc(v.n+' · '+v.title)}" src="${artUrl(v)}">`:crane(c)
    box.style.setProperty('--signal',color)
    box.innerHTML=`<div class="arrival-frame">
      <div class="arrival-scene">
        ${landscape(c)}
        <div class="arrival-figure">${art}</div>
        <span class="arrival-brand" aria-hidden="true"><b>${v.p.map(t=>`<i style="background:${t.hex}"></i>`).join('')}</b>TERRA PALETTE</span>
        <div class="arrival-credit">${credit(v)}</div>
      </div>
      <div class="arrival-sheet">
        <div class="arrival-kicker"><i></i>首次相遇<span lang="en">FIRST CONTACT</span></div>
        <h2 id="arrivalTitle" tabindex="-1" autofocus class="${v.n.length>5?'long':''}"><b>${esc(v.n)}</b> <span>回应了</span></h2>
        <div class="arrival-callsign">${esc(v.en)}<span>/</span>${esc(v.no)}</div>
        <div class="arrival-meta" id="arrivalMeta">
          <strong>${esc(v.job)}<i>/</i>${esc(v.title)}</strong>
          <span>${grade}</span>
        </div>
        <div class="arrival-palette" aria-hidden="true">${v.p.map((t,i)=>`<i style="--delay:${i*70}ms;background:${t.hex}"></i>`).join('')}</div>
        <div class="arrival-actions">
          <button type="button" id="arrivalPoster">${icon('card')}${multi?'生成五色明信片':'生成明信片'}</button>
          <button type="button" id="arrivalContinue">查看结果</button>
        </div>
      </div>
      <button type="button" id="arrivalClose" aria-label="关闭相遇演出">${icon('close')}</button>
    </div>`
    restore=document.activeElement
    if(typeof box.showModal!=='function'){
      box.classList.add('fallback')
      box.showModal=()=>{box.open=true;box.setAttribute('open','')}
      box.close=()=>{box.open=false;box.removeAttribute('open')}
    }
    $('arrivalClose').onclick=clear
    $('arrivalContinue').onclick=()=>{
      clear()
      const node=multi?$('summary'):$('result')
      if(innerWidth<825)node.scrollIntoView({block:'nearest'})
    }
    $('arrivalPoster').onclick=()=>{clear();poster(multi)}
    box.showModal()
    $('arrivalTitle').focus({preventScroll:true})
    box.scrollTop=0
  }
  function earn(v,method,owner){
    const fresh=Profile.record(v,method,owner)
    if(fresh==null)return false // A profile switch or failed write already has its own notice.
    const multi=method==='walk'
    if(fresh&&Profile.effects&&page===(multi?'walk':'single')&&!$('dialog').open&&!$('profilePanel').open){
      try{show(v,method);return true}catch{clear()}
    }
    say(multi?'五色共鸣已记录':fresh?'相遇已记录':'相遇记录已更新')
    return true
  }
  return {earn,clear}
})()
