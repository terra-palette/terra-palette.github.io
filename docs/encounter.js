// Pure rules for the current input. No random draws, account data or storage.
const Encounter=(()=>{
  const P=typeof module==='object'?require('./colors.js'):Palette
  const rules=Object.freeze({
    area:.03,support:.5,pixels:4,separation:5,
    singleDistance:12,need:3,limit:10.8,high:7.4,
    huePhoto:.03,hueOp:.02,hueMax:38,hueMinColors:2,hueNeed:1,
    multiMargin:.1,multiEps:1e-6,
    walkArea:.04,walkSupport:.75,walkDistance:8
  })
  const r=rules
  const chroma=l=>Math.hypot(l[1],l[2])
  function enough(img,v,area,support){
    return v.area>=area && v.area*img.pixels>=r.pixels-1e-8 && v.support>=support
  }
  // At most five swatches. Greedy selection can miss three mutually distinct colours.
  function distinct(colors){
    if(colors.length<2)return colors.length
    const [a,...rest]=colors
    return Math.max(distinct(rest),1+distinct(rest.filter(b=>P.distance(a.l,b.l)>=r.separation)))
  }
  function single(img,best){
    if(!img.userPhoto || !best || (best.rank!=null && best.rank!==0))
      return {earned:false,grade:'preview',count:0}
    const visible=img.p.filter(v=>enough(img,v,r.area,r.support))
    const passing=[]
    for(let i=0;i<img.p.length;i++){
      const v=img.p[i],t=best.colors[i]
      if(visible.includes(v) && t && P.distance(v.l,t.l)<=r.singleDistance)passing.push([v,t])
    }
    const count=distinct(passing.map(x=>x[0]))
    // For colorful photos, require at least one distinct chromatic match in the same hue family.
    const chromVisible=visible.filter(v=>chroma(v.l)>=r.huePhoto)
    const needHue=chromVisible.length>=r.hueMinColors?r.hueNeed:0
    const hueCount=needHue?distinct(passing.filter(([v,t])=>
      chroma(v.l)>=r.huePhoto && chroma(t.l)>=r.hueOp && P.hueAngle(v.l,t.l)<=r.hueMax).map(x=>x[0])):0
    const hueOk=hueCount>=needHue
    const earned=count>=r.need && best.cost<=r.limit && hueOk
    const grade=earned?(best.cost<=r.high?'high':'met')
      :distinct(visible)<r.need?'sparse':count<r.need?'few':!hueOk?'hue':'far'
    return {earned,grade,count}
  }
  function tier(n){
    if(n<=1)return null
    const tr=(k,fb)=>typeof I18n!=='undefined'?I18n.t(k):fb
    if(n===2)return {title:tr('tier2','双重相遇'),en:'DOUBLE ENCOUNTER'}
    if(n===3)return {title:tr('tier3','三重相遇'),en:'TRIPLE ENCOUNTER'}
    return {title:tr('tier4','多重相遇'),en:'MULTIPLE ENCOUNTERS'}
  }
  // Keep #1 gate intact; also admit other operators whose best skin meets all color gates
  // within margin of #1. Unlimited simultaneous operators; at most one skin per operator.
  function multi(img,results,margin=r.multiMargin){
    const head=single(img,results?.[0])
    if(!head.earned)return {earned:false,grade:head.grade,count:head.count,members:[],tier:null}
    const best=results[0].cost,owners=new Set(),members=[]
    for(const item of results){
      if(item.cost-best>margin+r.multiEps)break
      const ownerId=item.op?.owner?.id??item.op?.ownerId??item.op?.id
      if(ownerId!=null&&owners.has(ownerId))continue
      if(ownerId!=null)owners.add(ownerId)
      const g=item===results[0]?head:single(img,{...item,rank:0})
      if(g.earned)members.push({r:item,grade:g.grade,count:g.count})
    }
    return {earned:true,grade:head.grade,count:head.count,members,tier:tier(members.length)}
  }
  function walk(photos,op){
    const seen=new Set()
    const unique=photos.filter(img=>{
      if(img.id==null || seen.has(img.id))return false
      seen.add(img.id)
      return true
    })
    const flat=new Set(unique.filter(img=>
      distinct(img.p.filter(v=>enough(img,v,r.area,r.support)))<2))
    const pairs=P.collect(unique,op,({img,v,d})=>{
      if(!img.userPhoto)return 'sample'
      if(flat.has(img))return 'flat'
      if(d>r.walkDistance)return 'distance'
      if(!enough(img,v,r.walkArea,r.walkSupport))return 'area'
      return ''
    })
    const count=pairs.filter(p=>p&&!p.reason).length
    return {pairs,count,earned:count===5}
  }
  return {rules,single,multi,tier,walk}
})()
if(typeof module==='object')module.exports=Encounter
