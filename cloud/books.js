import { createHash } from 'node:crypto'
import { jwtVerify } from 'jose'
import Progress from '../docs/progress.js'

export class Failure extends Error {
  constructor(status){ super('请求未完成'); this.status=status }
}
function requireThat(condition,status=400){
  if(!condition)throw new Failure(status)
}

export function identity(issuer,keys){
  return async authorization=>{
    requireThat(authorization?.startsWith('Bearer '),401)
    let payload
    try{
      const verified=await jwtVerify(authorization.slice(7),keys,{
        issuer,algorithms:['EdDSA'],requiredClaims:['sub','exp','iat']
      })
      payload=verified.payload
    }catch(error){
      // A key-discovery outage must not discard the active page or its photos.
      if(/^ERR_(JWT_|JWS_|JOSE_ALG_NOT_ALLOWED|JWKS_NO_MATCHING_KEY)/.test(error.code))throw new Failure(401)
      throw new Failure(503)
    }
    requireThat(typeof payload.sub==='string'&&payload.sub.length>0&&payload.role==='authenticated'&&
      payload.emailVerified===true,401)
    return createHash('sha256').update(issuer+'\0'+payload.sub).digest('hex')
  }
}

const fields=['pins','effects']
function validate(body,uid,library){
  requireThat(body&&typeof body==='object'&&!Array.isArray(body))
  const keys=Object.keys(body).sort().join()
  requireThat(keys==='library,records,rev,settings,uid'||keys==='library,multi,records,rev,settings,uid')
  // This is a stale-session guard. The database key comes only from identity().
  requireThat(body.uid===uid,409)
  requireThat(body.library===library&&Number.isSafeInteger(body.rev)&&body.rev>=0)
  const delta=body.settings
  requireThat(delta&&typeof delta==='object'&&!Array.isArray(delta)&&
    Object.keys(delta).every(k=>fields.includes(k)&&typeof delta[k]==='boolean'))
  try{
    const sample={...Progress.empty(library),records:body.records}
    if('multi' in body)sample.multi=body.multi
    Progress.validate(sample,library)
  }catch{throw new Failure(400)}
}

// One conditional write commits the book and field revisions together.
// A lost race rereads the current row before recomputing the union.
export async function exchange(db,uid,library,body=null){
  const args=[uid,library]
  if(body!==null)validate(body,uid,library)
  for(let attempt=0;attempt<8;attempt++){
    const {rows}=await db.query(
      'SELECT rev,book,pins_rev,effects_rev FROM tp_progress.books WHERE owner_hash=$1 AND library=$2',args)
    const row=rows[0]||{rev:0,pins_rev:0,effects_rev:0,book:Progress.empty(library)}
    const {rev,book}=row
    Progress.validate(book,library)
    if(body===null)return {uid,book,rev}
    requireThat(body.rev<=rev,409)
    const next={...book,settings:{...book.settings}}
    try{next.records=Progress.union(book.records,body.records)}
    catch{throw new Failure(413)}
    if(book.multi?.length||body.multi?.length){
      const events=Progress.mergeMulti(book.multi,body.multi)
      if(events.length)next.multi=events
      else delete next.multi
    }
    const clocks=fields.map(k=>row[k+'_rev'])
    const conflicts=[]
    for(const [i,k] of fields.entries()){
      if(!(k in body.settings)||body.settings[k]===book.settings[k])continue
      if(clocks[i]>body.rev){conflicts.push(k);continue}
      next.settings[k]=body.settings[k]
      clocks[i]=rev+1
    }
    if(clocks.every(c=>c<=rev)&&JSON.stringify(book.records)===JSON.stringify(next.records)&&
       JSON.stringify(book.multi||[])===JSON.stringify(next.multi||[]))
      return {uid,book,rev,conflicts}
    const result=await db.query(rows.length?
      `UPDATE tp_progress.books SET book=$3, pins_rev=$4, effects_rev=$5, rev=rev+1
       WHERE owner_hash=$1 AND library=$2 AND rev=$6 RETURNING rev`:
      `INSERT INTO tp_progress.books(owner_hash,library,book,pins_rev,effects_rev,rev)
       VALUES ($1,$2,$3,$4,$5,$6+1) ON CONFLICT DO NOTHING RETURNING rev`,
      [...args,JSON.stringify(next),...clocks,rev])
    if(result.rows.length)return {uid,book:next,rev:rev+1,conflicts}
  }
  throw new Failure(503)
}
