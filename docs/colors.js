// Deterministic, shared extractor for photographic data and transparent portrait thumbnails.
const Palette = (() => {
  const lin = Array.from({length:256},(_,i)=>i<11?i/3294.6:((i/255+.055)/1.055)**2.4)
  function lab(r,g,b) {
    r=lin[r];g=lin[g];b=lin[b]
    const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b)
    const m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b)
    const s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b)
    return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s]
  }
  const fromHex = hex=>lab(...hex.slice(1).match(/../g).map(i=>parseInt(i,16)))
  const dist2=(a,b)=>(a[0]-b[0])**2+(a[1]-b[1])**2+(a[2]-b[2])**2
  const distance=(a,b)=>100*Math.hypot(.78*(a[0]-b[0]),1.55*(a[1]-b[1]),1.55*(a[2]-b[2]))
  function ink(hex){ return fromHex(hex)[0]>.62?'#151519':'#fff' }
  function extract(rgba,w,h,art=false){
    // Preserve the smaller chromatic accents of an illustration alongside broad neutral areas.
    const metric=art?((a,b)=>.6*(a[0]-b[0])**2+2.9*((a[1]-b[1])**2+(a[2]-b[2])**2)):dist2
    let pt=[], sum=[0,0,0], center=[]
    for(let i=0;i<rgba.length;i+=4){
      if(rgba[i+3]<150) continue
      let c=lab(rgba[i],rgba[i+1],rgba[i+2])
      for(let j=0;j<3;j++) sum[j]+=c[j]
      c.push(i,(i/4%w+.5)/w,(Math.floor(i/4/w)+.5)/h)
      pt.push(c)
    }
    if(!pt.length) return []
    // Successively split the cluster with the greatest weighted residual.
    center.push(sum.map(x=>x/pt.length))
    let sets=[]
    for(let k=1;k<=5;k++){
      for(let pass=0;pass<10;pass++){
        sets=center.map(()=>({s:[0,0,0],p:[],e:0}))
        for(let p of pt){
          let k0=0,d=Infinity
          for(let j=0;j<center.length;j++){
            let t=metric(p,center[j])
            if (t<d){d=t;k0=j}
          }
          let a=sets[k0];a.p.push(p);a.e+=d
          for(let j=0;j<3;j++)a.s[j]+=p[j]
        }
        let max=0
        for(let j=0;j<center.length;j++){
          let a=sets[j];if(!a.p.length)continue
          let n=a.s.map(x=>x/a.p.length)
          max=Math.max(max,dist2(n,center[j]));center[j]=n
        }
        if(max<.00000025)break
      }
      if(k===5)break
      let winner=0
      sets.forEach((a,i)=>{if(a.e>sets[winner].e)winner=i})
      let s=sets[winner]
      if(s.e<1e-7)break
      // Use an extreme point outside the core, then allow Lloyd updates to settle.
      const c=center[winner]
      let best=-1,n
      for(let p of s.p){
        let score=metric(p,c)*(1+Math.hypot(p[1],p[2])*5)
        if(score>best){best=score;n=p}
      }
      center.push(n.slice(0,3))
    }
    let chosen=[]
    for (let a of sets.filter(a=>a.p.length).sort((a,b)=>b.p.length-a.p.length)){
      let avg=a.s.map(x=>x/a.p.length),best=Infinity,p
      for(let v of a.p){
        let score=metric(v,avg)+.0008*((v[4]-.5)**2+(v[5]-.5)**2)
        if(Math.min(v[4],v[5],1-v[4],1-v[5])<.071)score+=.002
        for(const t of chosen)score+=.004*Math.max(0,1-((v[4]-t.x)**2+(v[5]-t.y)**2)/.05)
        if(score<best){best=score;p=v}
      }
      let hex='#'+[rgba[p[3]],rgba[p[3]+1],rgba[p[3]+2]].map(q=>q.toString(16).padStart(2,'0')).join('').toUpperCase()
      chosen.push({hex,l:p.slice(0,3),w:a.p.length/pt.length,x:p[4],y:p[5]})
    }
    return chosen.sort((a,b)=>a.l[0]-b.l[0])
  }
  // Minimum-cost assignment, with at most one use per row and column.
  // State is the bit mask of already filled slots. Extra rows are optional.
  function assign(costs){
    const n=costs[0].length
    let dp=Array(1<<n);dp[0]={cost:0,picks:Array(n).fill(-1)}
    for(let r=0;r<costs.length;r++){
      for(let m=dp.length-1;m>=0;m--){
        let e=dp[m];if(!e)continue
        for(let c=0;c<n;c++){
          if(m&(1<<c))continue
          let t=m|(1<<c),score=e.cost+costs[r][c]
          if(!dp[t]||score<dp[t].cost){
            let picks=e.picks.slice();picks[c]=r;dp[t]={cost:score,picks}
          }
        }
      }
    }
    let result=dp[dp.length-1]
    if(!result)for(let j=0;j<dp.length;j++){
      if(dp[j] && dp[j].picks.filter(x=>x>=0).length===costs.length && (!result||result.cost>dp[j].cost))result=dp[j]
    }
    return result
  }
  function match(p,op){
    const extra=t=>Math.sqrt(t.w)*(1+3*Math.hypot(t.l[1],t.l[2]))
    let ww=p.map(extra),sum=ww.reduce((a,b)=>a+b,0)
    let a=assign(op.p.map(t=>p.map((v,i)=>(distance(t.l,v.l)+7*Math.abs(t.w-v.w))*ww[i]/sum)))
    let missing=0
    if(p.length<5) for (const t of op.p) missing+=t.w*Math.min(...p.map(v=>distance(t.l,v.l)))
    return {op,cost:a.cost+missing*.45,colors:a.picks.map(i=>op.p[i])}
  }
  function collect(photos,op){
    if(!photos.length)return op.p.map(()=>null)
    let pairs=photos.map(img=>op.p.map(t=>img.p.map(v=>({img,v,d:distance(t.l,v.l)})).sort((a,b)=>a.d-b.d)[0]))
    let a=assign(pairs.map(row=>row.map(x=>x.d)))
    return a.picks.map((r,j)=>r===-1?null:pairs[r][j])
  }
  return {lab,fromHex,ink,distance,extract,assign,match,collect}
})()
if(typeof module==='object')module.exports=Palette
