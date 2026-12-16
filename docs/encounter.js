// Pure rules for the current input. No random draws, account data or storage.
const Encounter=(()=>{
  const P=typeof module==='object'?require('./colors.js'):Palette
  const rules=Object.freeze({
    area:.03,support:.5,pixels:4,separation:5,
    singleDistance:12,need:3,limit:10,high:7,
    walkArea:.04,walkSupport:.75,walkDistance:8
  })
  const r=rules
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
    const count=distinct(img.p.filter((v,i)=>visible.includes(v) && best.colors[i] &&
      P.distance(v.l,best.colors[i].l)<=r.singleDistance))
    const earned=count>=r.need && best.cost<=r.limit
    const grade=earned?(best.cost<=r.high?'high':'met')
      :distinct(visible)<r.need?'sparse':count<r.need?'few':'far'
    return {earned,grade,count}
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
  return {rules,single,walk}
})()
if(typeof module==='object')module.exports=Encounter
