'use strict'
// An archive is deliberately small. No picture data, file names, captions or identity.
const Progress=(()=>{
  const names=['effects','pins'], max=4096, maxMulti=64, maxTs=4102444800000
  const key=/^[A-Za-z0-9_-]{1,96}$/
  const validFlag=f=>Number.isInteger(f)&&f>=1&&f<=15&&!((f&10)&&!(f&1))
  const shape=(x,fields)=>x&&typeof x==='object'&&!Array.isArray(x)&&
    Object.keys(x).length===fields.length&&fields.every(k=>Object.prototype.hasOwnProperty.call(x,k))
  const tr=(k,fb)=>typeof I18n!=='undefined'?I18n.t(k):fb
  function requireValue(valid){if(!valid)throw Error(tr('prog.unsupported','文件格式、字段或版本不受支持，进度未改动。'))}
  function empty(library){return {format:'terra-progress-1',library,records:[],settings:{effects:true,pins:true}}}
  function validateMulti(list){
    requireValue(Array.isArray(list)&&list.length<=maxMulti)
    for(const e of list){
      requireValue(Array.isArray(e)&&e.length===3)
      const [at,total,keys]=e
      requireValue(Number.isSafeInteger(at)&&at>0&&at<=maxTs)
      requireValue(Number.isSafeInteger(total)&&total>=2&&total<=max)
      requireValue(Array.isArray(keys)&&keys.length>=2&&keys.length<=12&&keys.length<=total)
      const seen=new Set()
      for(const k of keys){
        requireValue(typeof k==='string'&&key.test(k)&&!seen.has(k))
        seen.add(k)
      }
    }
    return list
  }
  function validate(x,library){
    requireValue(x&&typeof x==='object'&&!Array.isArray(x))
    const keys=Object.keys(x)
    requireValue(['format','library','records','settings'].every(k=>keys.includes(k))&&
      keys.every(k=>['format','library','records','settings','multi'].includes(k))&&
      x.format==='terra-progress-1')
    if(x.library!==library)throw Error(tr('prog.wrongLibrary','这份备份属于另一套色库，请在对应色库中导入。'))
    requireValue(['demo','local'].includes(library)&&shape(x.settings,names)&&names.every(k=>typeof x.settings[k]==='boolean'))
    requireValue(Array.isArray(x.records)&&x.records.length<=max)
    const used=new Set()
    for(const row of x.records){
      requireValue(Array.isArray(row)&&row.length===5)
      const [id,skin,first,last,flags]=row
      requireValue([id,skin].every(s=>typeof s==='string'&&key.test(s)))
      requireValue([first,last].every(t=>Number.isSafeInteger(t)&&t>0&&t<=maxTs)&&first<=last)
      requireValue(validFlag(flags)&&!used.has(id+'/'+skin))
      used.add(id+'/'+skin)
    }
    if(Object.prototype.hasOwnProperty.call(x,'multi'))validateMulti(x.multi)
    return x
  }
  const rid=r=>r[0]+'/'+r[1]
  function union(a,b){
    const m=new Map()
    for(const r of [...a,...b]){
      const old=m.get(rid(r))
      m.set(rid(r),old?[r[0],r[1],Math.min(old[2],r[2]),Math.max(old[3],r[3]),old[4]|r[4]]:r.slice())
    }
    if(m.size>max)throw Error(tr('prog.overflow','合并超出存档容量。请先分别导出备份。'))
    return [...m.values()].sort((a,b)=>rid(a)<rid(b)?-1:1)
  }
  function mergeMulti(a=[],b=[]){
    const m=new Map()
    for(const e of [...a,...b]){
      const sig=e[2].join(','),id=e[0]+'|'+sig
      const old=m.get(id)
      if(!old||e[1]>old[1])m.set(id,[e[0],e[1],e[2].slice()])
    }
    return [...m.values()]
      .sort((x,y)=>y[0]-x[0]||(x[2].join(',')<y[2].join(',')?-1:x[2].join(',')>y[2].join(',')?1:0))
      .slice(0,maxMulti)
  }
  function withMulti(book,events){
    const next={format:book.format,library:book.library,records:book.records,settings:book.settings}
    if(events&&events.length)next.multi=events
    return next
  }
  function stats(rows){
    return {people:new Set(rows.map(r=>r[0])).size,versions:rows.length,
      high:rows.filter(r=>r[4]&2).length,walk:rows.filter(r=>r[4]&4).length,
      multi:rows.filter(r=>r[4]&8).length}
  }
  // One key per library and profile. The id is a public partition key, never a credential.
  function open(library,storage,notify){
    const prefix='terra.v1.'+library+'.'
    let uid='guest',state,fault='',readOnly=false
    function initial(){return {book:empty(library),dirty:{},rev:0,pending:false}}
    function read(user){
      if(!storage)throw Error(tr('prog.noStorage','浏览器存储不可用'))
      const raw=storage.getItem(prefix+user)
      if(raw===null)return initial()
      const x=JSON.parse(raw)
      requireValue(shape(x,['book','dirty','rev','pending'])&&Number.isSafeInteger(x.rev)&&x.rev>=0&&
        typeof x.pending==='boolean'&&x.dirty&&typeof x.dirty==='object'&&!Array.isArray(x.dirty)&&
        Object.keys(x.dirty).every(k=>names.includes(k)&&typeof x.dirty[k]==='boolean'))
      validate(x.book,library)
      return x
    }
    function switchTo(user){
      uid=user;fault='';readOnly=false
      try{state=read(uid)}catch{
        readOnly=true;state=initial()
        fault=storage?tr('prog.unreadable','原存档无法读取，已保护原文件。本次进度请导出备份。'):tr('prog.storageUnavailable','存储不可用，本次进度请导出备份。')
      }
    }
    function save(){
      if(!readOnly)try{storage.setItem(prefix+uid,JSON.stringify(state));fault=''}
      catch{fault=tr('prog.saveFailed','本机保存失败，请在关闭前导出备份。')}
      notify?.()
    }
    function absorb(){
      if(readOnly||fault)return
      let other
      try{other=read(uid)}catch{readOnly=true;fault=tr('prog.readPaused','无法读取存档，已暂停写入。');return}
      if(other.rev<state.rev)return
      const records=union(other.book.records,state.book.records)
      const events=mergeMulti(other.book.multi,state.book.multi)
      other.book=withMulti({...other.book,records},events)
      state=other
    }
    function apply(rows,settings={},multiEvents=[]){
      absorb()
      const joined=union(state.book.records,rows)
      const events=mergeMulti(state.book.multi,multiEvents)
      state.book=withMulti({...state.book,records:joined},events)
      for(const k of names)if(typeof settings[k]==='boolean'){
        state.book.settings[k]=settings[k]
        if(uid!=='guest')state.dirty[k]=settings[k]
      }
      state.pending=uid!=='guest'
      save()
    }
    const bits={single:1,high:3,walk:4,multi:9,highMulti:11}
    function record(v,method,at=Date.now()){
      absorb()
      const fresh=!state.book.records.some(r=>r[0]===v.owner.id&&r[1]===v.key)
      const bit=bits[method]
      if(!bit)throw Error(tr('prog.unknownType','未知相遇类型'))
      apply([[v.owner.id,v.key,at,at,bit]])
      return fresh
    }
    function recordBatch(items,multiEvent=null,at=Date.now()){
      absorb()
      const fresh=items.map(({v})=>!state.book.records.some(r=>r[0]===v.owner.id&&r[1]===v.key))
      const rows=items.map(({v,method})=>{
        const bit=bits[method]
        if(!bit)throw Error(tr('prog.unknownType','未知相遇类型'))
        return [v.owner.id,v.key,at,at,bit]
      })
      const events=multiEvent?validateMulti([multiEvent]):[]
      apply(rows,{},events)
      return fresh
    }
    function pack(){
      const out={uid,library,rev:state.rev,settings:{...state.dirty},records:state.book.records.map(r=>r.slice())}
      if(state.book.multi?.length)out.multi=state.book.multi.map(e=>[e[0],e[1],e[2].slice()])
      return out
    }
    function accept(sent,res){
      if(sent.uid!==uid||res.uid!==uid||uid==='guest')return false
      validate(res.book,library)
      requireValue(Number.isSafeInteger(res.rev)&&res.rev>=0)
      absorb()
      if(res.rev<state.rev)return false
      const merged=union(res.book.records,state.book.records)
      const mergedMulti=mergeMulti(res.book.multi,state.book.multi)
      // A photo or toggle may have arrived after the request was sent.
      for(const k of names)if(sent.settings[k]===state.dirty[k]&&
        (sent.settings[k]===res.book.settings[k]||res.conflicts?.includes(k)))delete state.dirty[k]
      state.book=withMulti({...res.book,records:merged,settings:{...res.book.settings,...state.dirty}},mergedMulti)
      state.rev=res.rev
      state.pending=!!Object.keys(state.dirty).length||
        JSON.stringify(merged)!==JSON.stringify(union([],res.book.records))||
        JSON.stringify(mergedMulti)!==JSON.stringify(mergeMulti([],res.book.multi))
      save();return true
    }
    function restore(book,settings){
      validate(book,library)
      apply(book.records,settings?book.settings:{},book.multi||[])
    }
    switchTo(uid)
    return {switchTo,apply,record,recordBatch,pack,accept,restore,absorb,guest:()=>read('guest').book,
      get uid(){return uid},get book(){return state.book},get pending(){return state.pending},
      get error(){return fault},get storageKey(){return prefix+uid}}
  }
  return {empty,validate,validateMulti,open,stats,union,mergeMulti}
})()
if(typeof module==='object')module.exports=Progress
