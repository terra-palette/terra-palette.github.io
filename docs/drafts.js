'use strict'
// Local-only IndexedDB draft storage for Color Walk progress.
// Strictly isolated by library + account owner; never uploaded or included in JSON backups.
const WalkDrafts=(()=>{
  const DB_NAME='terra-palette-drafts-v1'
  const STORE='walk'
  const MAX_PHOTOS=20
  const MAX_BYTES=18*1024*1024

  function keyOf(library,owner){
    return String(library||'demo')+'::'+String(owner||'guest')
  }

  function supported(){
    try{return typeof indexedDB!=='undefined'&&indexedDB!==null}catch{return false}
  }

  function openDb(){
    if(!supported())return Promise.resolve(null)
    return new Promise(resolve=>{
      try{
        const req=indexedDB.open(DB_NAME,1)
        req.onupgradeneeded=()=>{
          const db=req.result
          if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE)
        }
        req.onsuccess=()=>resolve(req.result)
        req.onerror=()=>resolve(null)
        req.onblocked=()=>resolve(null)
      }catch{resolve(null)}
    })
  }

  function serialize(goalKey,title,collection){
    if(!Array.isArray(collection)||!collection.length)return null
    const photos=[]
    let approxBytes=0
    for(const im of collection.slice(0,MAX_PHOTOS)){
      if(!im||!im.userPhoto||typeof im.url!=='string'||!im.url.startsWith('data:image/'))continue
      if(!Number.isFinite(im.w)||!Number.isFinite(im.h)||!Array.isArray(im.p)||!im.p.length)continue
      approxBytes+=im.url.length
      if(approxBytes>MAX_BYTES)return {oversized:true}
      photos.push({
        id:String(im.id||im.url),
        url:im.url,
        w:Math.round(im.w),
        h:Math.round(im.h),
        pixels:Math.round(im.pixels||0),
        p:im.p.map(t=>({
          hex:String(t.hex),
          area:Number(t.area||0),
          x:Number(t.x||.5),
          y:Number(t.y||.5),
          px:Number(t.px||0),
          l:Array.isArray(t.l)?t.l.slice(0,3).map(Number):null
        }))
      })
    }
    if(!photos.length)return null
    return {
      v:1,
      savedAt:Date.now(),
      goalKey:typeof goalKey==='string'?goalKey:'',
      title:typeof title==='string'?title.slice(0,24):'',
      photos
    }
  }

  function validateRecord(raw){
    if(!raw||raw.v!==1||!Array.isArray(raw.photos)||!raw.photos.length)return null
    const photos=[]
    for(const item of raw.photos.slice(0,MAX_PHOTOS)){
      if(!item||typeof item.url!=='string'||!item.url.startsWith('data:image/'))continue
      if(!Number.isFinite(item.w)||item.w<=0||!Number.isFinite(item.h)||item.h<=0)continue
      if(!Array.isArray(item.p)||!item.p.length)continue
      const palette=item.p.filter(t=>t&&typeof t.hex==='string'&&/^#[0-9A-Fa-f]{6}$/.test(t.hex)).map(t=>({
        hex:t.hex,
        area:Number.isFinite(t.area)?t.area:0,
        x:Number.isFinite(t.x)?t.x:.5,
        y:Number.isFinite(t.y)?t.y:.5,
        px:Number.isFinite(t.px)?t.px:0,
        l:Array.isArray(t.l)&&t.l.length===3&&t.l.every(Number.isFinite)?t.l.slice(0,3):null
      }))
      if(!palette.length)continue
      photos.push({
        id:typeof item.id==='string'&&item.id?item.id:item.url,
        url:item.url,
        w:Math.round(item.w),
        h:Math.round(item.h),
        pixels:Number.isFinite(item.pixels)?Math.round(item.pixels):0,
        p:palette,
        userPhoto:true
      })
    }
    if(!photos.length)return null
    return {
      v:1,
      savedAt:Number.isFinite(raw.savedAt)?raw.savedAt:Date.now(),
      goalKey:typeof raw.goalKey==='string'?raw.goalKey:'',
      title:typeof raw.title==='string'?raw.title.slice(0,24):'',
      photos
    }
  }

  async function save(library,owner,goalKey,title,collection){
    const payload=serialize(goalKey,title,collection)
    if(!payload){await clear(library,owner);return {ok:true,count:0}}
    if(payload.oversized)return {ok:false,reason:'quota'}
    const db=await openDb()
    if(!db)return {ok:false,reason:'unavailable'}
    return new Promise(resolve=>{
      try{
        const tx=db.transaction(STORE,'readwrite')
        tx.objectStore(STORE).put(payload,keyOf(library,owner))
        tx.oncomplete=()=>{db.close();resolve({ok:true,count:payload.photos.length,savedAt:payload.savedAt})}
        tx.onerror=()=>{db.close();resolve({ok:false,reason:'error'})}
        tx.onabort=()=>{db.close();resolve({ok:false,reason:'quota'})}
      }catch{db.close();resolve({ok:false,reason:'error'})}
    })
  }

  async function load(library,owner){
    const db=await openDb()
    if(!db)return null
    return new Promise(resolve=>{
      try{
        const tx=db.transaction(STORE,'readonly')
        const req=tx.objectStore(STORE).get(keyOf(library,owner))
        req.onsuccess=()=>{const out=validateRecord(req.result);db.close();resolve(out)}
        req.onerror=()=>{db.close();resolve(null)}
      }catch{db.close();resolve(null)}
    })
  }

  async function clear(library,owner){
    const db=await openDb()
    if(!db)return false
    return new Promise(resolve=>{
      try{
        const tx=db.transaction(STORE,'readwrite')
        tx.objectStore(STORE).delete(keyOf(library,owner))
        tx.oncomplete=()=>{db.close();resolve(true)}
        tx.onerror=()=>{db.close();resolve(false)}
      }catch{db.close();resolve(false)}
    })
  }

  return {keyOf,supported,serialize,validateRecord,save,load,clear,MAX_PHOTOS,MAX_BYTES}
})()
if(typeof module==='object')module.exports=WalkDrafts
