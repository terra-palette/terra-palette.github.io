'use strict'
const assert=require('node:assert/strict')
const P=require('../docs/progress.js')
const memory=()=>{
  const data=new Map()
  return {setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k)??null,removeItem:k=>data.delete(k)}
}
const v=(key='v1',id='a')=>({owner:{id},key})
const d=memory(),a=P.open('demo',d), fresh=()=>P.open('demo',d)
assert.equal(a.record(v(),'high',100),true)
assert.equal(a.record(v(),'single',110),false)
assert.equal(a.record(v(),'walk',50),false)
assert.equal(a.record(v('v2'),'walk',40),true)
assert.equal(a.record(v('v1','b'),'single',40),true)
assert.deepEqual(P.stats(a.book.records),{people:2,versions:3,high:1,walk:2,multi:0})
assert.deepEqual(a.book.records[0],['a','v1',50,110,7])
a.apply([],{pins:false,effects:false})
assert.deepEqual(fresh().book,a.book)
assert.equal(P.open('local',d).book.records.length,0)
const backup=JSON.stringify(a.book)
assert.doesNotMatch(backup,/user|name|password|token|photo|caption|data:image|uid/)
const b=P.open('demo',memory())
b.restore(JSON.parse(backup),false);assert.equal(b.book.settings.pins,true)
b.restore(JSON.parse(backup),true);assert.deepEqual(b.book,a.book)
assert.equal(b.record(v(),'single',111),false)
for(const bad of [{...a.book,token:'bad'},{...a.book,library:'local'},{...a.book,format:'terra-progress-2'},
  {...a.book,settings:{effects:1,pins:true}},{...a.book,records:[...a.book.records,...a.book.records]},
  ...[['a','b',10,5,1],['a','x/',1,2,1],['a','x',1,2,8],['a','x',1,Infinity,3]].map(r=>({...a.book,records:[r]}))]){
  assert.throws(()=>a.restore(bad,true))
  assert.equal(JSON.stringify(a.book),backup)
}
a.switchTo('u1')
assert.equal(a.book.records.length,0)
a.restore(a.guest(),true)
const sent=a.pack()
a.record(v('late'),'single',200)
a.apply([],{pins:true})
a.accept(sent,{uid:'u1',rev:1,book:JSON.parse(backup)})
assert(a.pending)
assert.equal(a.book.settings.pins,true)
assert.equal(a.book.records.length,4)
const again=fresh()
again.switchTo('u1')
assert.deepEqual(again.pack(),a.pack())
assert(again.pending)
const latest=again.pack()
again.accept(latest,{uid:'u1',rev:2,book:structuredClone(again.book)})
assert(!again.pending)
assert.equal(again.accept(sent,{uid:'u1',rev:1,book:JSON.parse(backup)}),false)
again.switchTo('u2')
assert.equal(again.accept(sent,{uid:'u1',rev:4,book:JSON.parse(backup)}),false)
assert.deepEqual(again.book,P.empty('demo'))
again.switchTo('guest')
assert.equal(JSON.stringify(again.book),backup)
const unread=memory()
unread.setItem(a.storageKey,'bad')
const bad=P.open('demo',unread);bad.switchTo('u1')
bad.record(v(),'walk',99)
assert(bad.error);assert.equal(unread.getItem(a.storageKey),'bad')
const limited=P.open('local',{getItem:()=>null,setItem:()=>{throw Error('quota')}})
limited.record(v(),'walk',777)
assert(limited.error);assert.equal(limited.book.records.length,1)
const large=Array.from({length:1392},(_,i)=>['test_'+(i%441),'skin_'+i,10,11,1])
const q=P.open('local',memory())
q.restore({...P.empty('local'),records:large},false)
assert.deepEqual(P.stats(q.book.records),{people:441,versions:1392,high:0,walk:0,multi:0})
assert.equal(P.union(large,large).length,1392)
// Forward-compatible flags (9,11,13,15) and optional multi log validation/merge/pack/accept.
const fw=P.open('demo',memory())
const multiBook={...P.empty('demo'),
  records:[['a','v1',10,20,9],['a','v2',10,20,11],['b','v3',10,20,13],['b','v4',10,20,15]],
  multi:[[200,3,['v1','v2','v3']],[100,2,['v1','v2']]]}
fw.restore(multiBook,false)
assert.deepEqual(P.stats(fw.book.records),{people:2,versions:4,high:2,walk:2,multi:4})
assert.deepEqual(fw.book.multi,multiBook.multi)
fw.switchTo('u_multi')
fw.restore(multiBook,false)
assert.deepEqual(fw.pack().multi,multiBook.multi)
const sentMulti=fw.pack()
assert(fw.accept(sentMulti,{uid:'u_multi',rev:1,book:{...multiBook,multi:[...multiBook.multi,[300,4,['v1','v2','v3','v4']]]}}))
assert(!fw.pending)
assert.equal(fw.book.multi.length,3)
assert.equal(fw.book.multi[0][0],300)
const cap65=Array.from({length:65},(_,i)=>[1000+i,2,['v1','v2']])
assert.equal(P.mergeMulti(cap65,cap65).length,64)
assert.equal(P.mergeMulti(cap65,[])[0][0],1064)
for(const badMulti of ['no',[[0,2,['a','b']]],[[10,1,['a','b']]],[[10,2,['a']]],[[10,2,['a','b','c']]],[[10,2,['a','a']]],cap65]){
  assert.throws(()=>P.validate({...P.empty('demo'),multi:badMulti},'demo'))
}
for(const badFlag of [0,2,6,8,10,12,14,16]){
  assert.throws(()=>P.validate({...P.empty('demo'),records:[['a','b',1,2,badFlag]]},'demo'))
}
// Atomic recordBatch for multi-encounter (fresh tracking + bitmask + L2 multi event).
const batchStore=P.open('demo',memory())
batchStore.record(v('v1','a'),'single',10)
const f1=batchStore.recordBatch(
  [{v:v('v1','a'),method:'highMulti'},{v:v('v2','b'),method:'multi'},{v:v('v3','c'),method:'multi'}],
  [500,3,['v1','v2','v3']],500)
assert.deepEqual(f1,[false,true,true])
assert.equal(batchStore.book.records.find(r=>r[1]==='v1')[4],11)
assert.equal(batchStore.book.records.find(r=>r[1]==='v2')[4],9)
assert.deepEqual(batchStore.book.multi,[[500,3,['v1','v2','v3']]])
const f2=batchStore.recordBatch(
  [{v:v('v1','a'),method:'multi'},{v:v('v2','b'),method:'multi'}],
  [600,2,['v1','v2']],600)
assert.deepEqual(f2,[false,false])
assert.equal(batchStore.book.multi.length,2)
assert.equal(batchStore.book.multi[0][0],600)
console.log('Progress, backup validation, forward-compatible flags/multi, recordBatch, account/library isolation, stale replies, pending edits and quota failure OK')
