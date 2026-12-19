'use strict'
// An archive is deliberately small. No picture data, file names, captions or identity.
const Progress=(()=>{
  const names=['effects','pins'], max=4096, key=/^[A-Za-z0-9_-]{1,96}$/
  const shape=(x,fields)=>x&&typeof x==='object'&&!Array.isArray(x)&&
    Object.keys(x).length===fields.length&&fields.every(k=>Object.prototype.hasOwnProperty.call(x,k))
  function requireValue(valid){if(!valid)throw Error('文件格式、字段或版本不受支持，进度未改动。')}
  function empty(library){return {format:'terra-progress-1',library,records:[],settings:{effects:true,pins:true}}}
  function validate(x,library){
    requireValue(shape(x,['format','library','records','settings'])&&x.format==='terra-progress-1')
    if(x.library!==library)throw Error('这份备份属于另一套色库，请在对应色库中导入。')
    requireValue(['demo','local'].includes(library)&&shape(x.settings,names)&&names.every(k=>typeof x.settings[k]==='boolean'))
    requireValue(Array.isArray(x.records)&&x.records.length<=max)
    const used=new Set()
    for(const row of x.records){
      requireValue(Array.isArray(row)&&row.length===5)
      const [id,skin,first,last,flags]=row
      requireValue([id,skin].every(s=>typeof s==='string'&&key.test(s)))
      requireValue([first,last].every(t=>Number.isSafeInteger(t)&&t>0&&t<=4102444800000)&&first<=last)
      requireValue([1,3,4,5,7].includes(flags)&&!used.has(id+'/'+skin))
      used.add(id+'/'+skin)
    }
    return x
  }
  const rid=r=>r[0]+'/'+r[1]
  function union(a,b){
    const m=new Map()
    for(const r of [...a,...b]){
      const old=m.get(rid(r))
      m.set(rid(r),old?[r[0],r[1],Math.min(old[2],r[2]),Math.max(old[3],r[3]),old[4]|r[4]]:r.slice())
    }
    if(m.size>max)throw Error('合并超出存档容量。请先分别导出备份。')
    return [...m.values()].sort((a,b)=>rid(a)<rid(b)?-1:1)
  }
  function stats(rows){
    return {people:new Set(rows.map(r=>r[0])).size,versions:rows.length,
      high:rows.filter(r=>r[4]&2).length,walk:rows.filter(r=>r[4]&4).length}
  }
  // One key per library and profile. The id is a public partition key, never a credential.
  function open(library,storage,notify){
    const prefix='terra.v1.'+library+'.'
    let uid='guest',state,fault='',readOnly=false
    function initial(){return {book:empty(library),dirty:{},rev:0,pending:false}}
    function read(user){
      if(!storage)throw Error('浏览器存储不可用')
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
        fault=storage?'原存档无法读取，已保护原文件。本次进度请导出备份。':'存储不可用，本次进度请导出备份。'
      }
    }
    function save(){
      if(!readOnly)try{storage.setItem(prefix+uid,JSON.stringify(state));fault=''}
      catch{fault='本机保存失败，请在关闭前导出备份。'}
      notify?.()
    }
    function absorb(){
      if(readOnly||fault)return
      let other
      try{other=read(uid)}catch{readOnly=true;fault='无法读取存档，已暂停写入。';return}
      if(other.rev<state.rev)return
      other.book.records=union(other.book.records,state.book.records)
      state=other
    }
    function apply(rows,settings={}){
      absorb()
      const joined=union(state.book.records,rows)
      state.book.records=joined
      for(const k of names)if(typeof settings[k]==='boolean'){
        state.book.settings[k]=settings[k]
        if(uid!=='guest')state.dirty[k]=settings[k]
      }
      state.pending=uid!=='guest'
      save()
    }
    function record(v,method,at=Date.now()){
      absorb()
      const fresh=!state.book.records.some(r=>r[0]===v.owner.id&&r[1]===v.key)
      const bit={single:1,high:3,walk:4}[method]
      if(!bit)throw Error('未知相遇类型')
      apply([[v.owner.id,v.key,at,at,bit]])
      return fresh
    }
    function pack(){return {uid,library,rev:state.rev,settings:{...state.dirty},records:state.book.records.map(r=>r.slice())}}
    function accept(sent,res){
      if(sent.uid!==uid||res.uid!==uid||uid==='guest')return false
      validate(res.book,library)
      requireValue(Number.isSafeInteger(res.rev)&&res.rev>=0)
      absorb()
      if(res.rev<state.rev)return false
      const merged=union(res.book.records,state.book.records)
      // A photo or toggle may have arrived after the request was sent.
      for(const k of names)if(sent.settings[k]===state.dirty[k]&&
        (sent.settings[k]===res.book.settings[k]||res.conflicts?.includes(k)))delete state.dirty[k]
      state.book={...res.book,records:merged,settings:{...res.book.settings,...state.dirty}}
      state.rev=res.rev
      state.pending=!!Object.keys(state.dirty).length||JSON.stringify(merged)!==JSON.stringify(union([],res.book.records))
      save();return true
    }
    function restore(book,settings){
      validate(book,library)
      apply(book.records,settings?book.settings:{})
    }
    switchTo(uid)
    return {switchTo,apply,record,pack,accept,restore,absorb,guest:()=>read('guest').book,
      get uid(){return uid},get book(){return state.book},get pending(){return state.pending},
      get error(){return fault},get storageKey(){return prefix+uid}}
  }
  return {empty,validate,open,stats,union}
})()
if(typeof module==='object')module.exports=Progress
