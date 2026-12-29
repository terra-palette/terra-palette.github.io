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
  function hueAngle(a,b){
    const ca=Math.hypot(a[1],a[2]),cb=Math.hypot(b[1],b[2])
    if(ca<1e-6||cb<1e-6)return 0
    return Math.acos(Math.max(-1,Math.min(1,(a[1]*b[1]+a[2]*b[2])/(ca*cb))))*180/Math.PI
  }
  function matchDistance(v,t,mono=false){
    let d=distance(v.l,t.l)
    const cv=Math.hypot(v.l[1],v.l[2]),ct=Math.hypot(t.l[1],t.l[2])
    // Penalize chromatic photo swatches collapsing onto near-neutral grey targets.
    if(cv>=.025&&ct<.02)d+=120*(cv-ct)*((.02-ct)/.02)
    // Symmetrically, on monochrome/greyscale photos, prefer neutral targets over chromatic ones.
    else if(mono&&ct>=.025&&cv<.02)d+=120*(ct-cv)*((.02-cv)/.02)
    // Penalize cross-hue mismatch when both swatches are visibly chromatic.
    if(cv>=.022&&ct>=.018){
      const hd=hueAngle(v.l,t.l)
      if(hd>26)d+=140*Math.sqrt(cv*ct)*Math.sin(hd*Math.PI/360)*(.5+(hd-26)/154)
    }
    return d
  }
  const artMetric=(a,b)=>.6*(a[0]-b[0])**2+2.9*((a[1]-b[1])**2+(a[2]-b[2])**2)
  function ink(hex){ return fromHex(hex)[0]>.62?'#151519':'#fff' }
  function extract(rgba,w,h,art=false){
    // Preserve the smaller chromatic accents of an illustration alongside broad neutral areas.
    const metric=art?artMetric:dist2
    let pt=[]
    for(let i=0;i<rgba.length;i+=4){
      if(rgba[i+3]<150) continue
      let c=lab(rgba[i],rgba[i+1],rgba[i+2])
      c.push(i,(i/4%w+.5)/w,(Math.floor(i/4/w)+.5)/h)
      pt.push(c)
    }
    if(!pt.length) return []
    const total=pt.length
    if(!art && total>=1/NOISE)pt=withoutSpecks(pt,w,h)
    let sets=cluster(pt,metric)
    // Only photos get spatial filtering. Portrait palettes are a separate data contract.
    if(!art){
      let kept=photoGroups(sets,total,w,h)
      if(sets.length===5 && kept.length<5){
        // A speck can consume the last centre. Give the remaining pixels a second
        // pass, retaining their original scan order and the original area scale.
        const visible=new Uint8Array(w*h)
        for(const a of kept)for(const p of a.p)visible[p[3]/4]=1
        pt=pt.filter(p=>visible[p[3]/4])
        kept=photoGroups(cluster(pt,metric),total,w,h)
      }
      sets=kept
    }
    const size=sets.reduce((n,a)=>n+a.p.length,0)
    return representatives(sets,rgba,size,metric)
  }

  const NOISE=.005, SCATTER=.02, FULL=.05
  // Isolated outliers can alter the very first K-means split. Trim them
  // before fitting, but leave textured images and tiny rasters intact.
  function withoutSpecks(pt,w,h){
    const cells=new Array(w*h), joined=new Uint8Array(w*h)
    for(const p of pt){
      const k=p[3]/4
      cells[k]=p
      const left=k%w>0 && cells[k-1], above=cells[k-w]
      if(left && dist2(p,left)<.01)joined[k]=joined[k-1]=1
      if(above && dist2(p,above)<.01)joined[k]=joined[k-w]=1
    }
    const clean=pt.filter(p=>joined[p[3]/4])
    return pt.length-clean.length<=NOISE*pt.length?clean:pt
  }
  // A few connected pixels can be a useful accent, unlike isolated dots.
  // Count each pixel once if it has a same-cluster neighbour along an edge.
  function photoGroups(sets,total,w,h){
    const mask=new Uint8Array(w*h)
    return sets.filter((a,i)=>{
      const area=a.p.length/total
      if(area<NOISE)return false
      a.area=area
      if(area>=FULL)return true
      const tag=i+1
      for(const p of a.p)mask[p[3]/4]=tag
      let joined=0
      for(const p of a.p){
        const k=p[3]/4
        if((k%w>0 && mask[k-1]===tag) || (k%w<w-1 && mask[k+1]===tag) ||
           mask[k-w]===tag || mask[k+w]===tag)joined++
      }
      // Give dispersed colours a gradual path back from 2% to full weight.
      const spread=Math.max(0,(area-SCATTER)/(FULL-SCATTER))
      a.evidence=(joined+spread*(a.p.length-joined))/total
      return a.evidence>=NOISE
    })
  }
  function support(v){
    if(v.support!==undefined)return v.support
    const x=Math.max(0,Math.min(1,((v.evidence??v.area??v.w)-NOISE)/(FULL-NOISE)))
    return x*x*(3-2*x)
  }
  function cluster(pt,metric,limit=5){
    const sum=[0,0,0],center=[]
    for(const c of pt)for(let j=0;j<3;j++)sum[j]+=c[j]
    // Successively split the cluster with the greatest weighted residual.
    center.push(sum.map(x=>x/pt.length))
    let sets=[]
    for(let k=1;k<=limit;k++){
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
      if(k===limit)break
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
    return sets.filter(a=>a.p.length)
  }
  function representatives(sets,rgba,size,metric){
    let chosen=[]
    for (let a of sets.sort((a,b)=>b.p.length-a.p.length)){
      let avg=a.s.map(x=>x/a.p.length),best=Infinity,p
      for(let v of a.p){
        let score=metric(v,avg)+.0008*((v[4]-.5)**2+(v[5]-.5)**2)
        if(Math.min(v[4],v[5],1-v[4],1-v[5])<.071)score+=.002
        for(const t of chosen)score+=.004*Math.max(0,1-((v[4]-t.x)**2+(v[5]-t.y)**2)/.05)
        if(score<best){best=score;p=v}
      }
      let hex='#'+[rgba[p[3]],rgba[p[3]+1],rgba[p[3]+2]].map(q=>q.toString(16).padStart(2,'0')).join('').toUpperCase()
      const swatch={hex,l:p.slice(0,3),w:a.p.length/size,x:p[4],y:p[5]}
      if(a.area!==undefined){
        swatch.area=a.area
        swatch.support=support(a)
      }
      chosen.push(swatch)
    }
    return chosen.sort((a,b)=>a.l[0]-b.l[0])
  }
  // Portrait-only path. Find compact coloured regions before spending the
  // remaining slots on broad surfaces. Angles overlap across the red seam.
  function portrait(rgba,w,h){
    const pixels=[],grid=new Array(w*h),bins=Array.from({length:24},()=>[])
    for(let k=0;k<w*h;k++){
      const i=k*4
      if(rgba[i+3]<150)continue
      const r=rgba[i],g=rgba[i+1],b=rgba[i+2],v=lab(r,g,b)
      v.push(i,(k%w+.5)/w,(Math.floor(k/w)+.5)/h)
      grid[k]=v
      pixels.push(v)
      const range=Math.max(r,g,b)-Math.min(r,g,b)
      v.c=Math.hypot(v[1],v[2])
      if(v.c<.032||range<29)continue
      const bin=Math.round(Math.atan2(v[2],v[1])*12/Math.PI)+24
      for(let d=-1;d<=1;d++)bins[(bin+d)%24].push(k)
    }
    if(!pixels.length)return []
    const n=pixels.length,regions=[]
    // Require a real connected core. A trail of isolated pixels or many
    // tiny islands cannot be promoted just by adding their areas together.
    const mask=new Uint8Array(w*h)
    for(const bin of bins){
      if(bin.length<Math.max(8,n*.003)||bin.length>n*.115)continue
      mask.fill(0)
      for(const k of bin)mask[k]=1
      const members=[]
      let core=[]
      for(const k of bin){
        if(!mask[k])continue
        const queue=[k]
        mask[k]=0
        for(let j=0;j<queue.length;j++){
          const q=queue[j]
          for(const t of [q-w,q+w,q%w?q-1:-1,q%w<w-1?q+1:-1]){
            if(mask[t]){
              mask[t]=0
              queue.push(t)
            }
          }
        }
        if(queue.length>=4)for(const index of queue)members.push(grid[index])
        if(queue.length>core.length)core=queue
      }
      const area=members.length/n,peak=core.length
      if(peak<Math.max(6,n*.0016)||area<.003||area>.065)continue
      // Use an actual sampled colour near the vivid half of this family.
      const mean=[0,0,0]
      let mass=0
      const block=core.map(i=>grid[i])
      for(const v of block){
        const weight=v.c**2
        mass+=weight
        for(let t=0;t<3;t++)mean[t]+=v[t]*weight
      }
      const center=mean.map(x=>x/mass)
      const v=block.reduce((a,b)=>dist2(a,center)<=dist2(b,center)?a:b)
      const strength=v.c*Math.min(1,Math.sqrt(peak/n/.006))*(.7+.6*v[0])
      if(strength<.035)continue
      const hex='#'+Array.from(rgba.slice(v[3],v[3]+3),x=>x.toString(16).padStart(2,'0')).join('').toUpperCase()
      regions.push({members,block,strength,swatch:{l:v.slice(0,3),hex,w:area,accent:true}})
    }
    regions.sort((a,b)=>b.strength-a.strength)
    const different=(a,b)=>{
      const x=a.l,y=b.l
      const gap=Math.hypot(x[1]-y[1],x[2]-y[2])
      const dot=x[1]*y[1]+x[2]*y[2]
      return gap>.039 && distance(x,y)>7 &&
        (Math.hypot(y[1],y[2])<.033 || dot<.73*Math.hypot(x[1],x[2])*Math.hypot(y[1],y[2]))
    }
    // Suppress isolated chromatic outliers before fitting the main palette.
    const clean=pixels.filter(v=>{
      const k=v[3]/4
      return v.c<.04||[k-w,k+w,k%w?k-1:-1,k%w<w-1?k+1:-1].some(t=>grid[t]&&dist2(v,grid[t])<.009)
    })
    const source=clean.length>=.94*n?clean:pixels
    const metric=artMetric
    const selected=[],used=new Set()
    const valid=new Set(source)
    function fit(){
      let rest=source.filter(v=>!used.has(v))
      const limit=5-selected.length
      let sets=cluster(rest,metric,limit)
      // A tiny residual can steal a main slot even if no accent was eligible.
      // Cap refits to bound runtime on images with a long tail of tiny clusters.
      for(let pass=0;pass<4;pass++){
        const keep=sets.filter(s=>s.p.length>=.003*n)
        if(keep.length===sets.length)break
        const good=new Set(keep.flatMap(s=>s.p))
        rest=rest.filter(v=>good.has(v))
        sets=cluster(rest,metric,limit)
      }
      sets=sets.filter(s=>s.p.length>=.003*n)
      return representatives(sets,rgba,source.length,metric)
    }
    let main=fit()
    const anchors=main.filter(c=>c.w>=.07)
    const initial=main.length
    for(const {members,block,swatch} of regions){
      if(selected.length===2)break
      if(!selected.concat(anchors).every(c=>different(swatch,c)))continue
      const eligible=v=>valid.has(v) && !used.has(v) &&
        Math.abs(v[0]-swatch.l[0])<.16 &&
        v[1]*swatch.l[1]+v[2]*swatch.l[2]>.94*v.c*Math.hypot(swatch.l[1],swatch.l[2])
      if(block.filter(eligible).length<Math.max(6,n*.0016))continue
      const group=members.filter(eligible)
      if(group.length<Math.max(8,n*.003))continue
      swatch.w=group.length/source.length
      selected.push(swatch)
      for(const v of group)used.add(v)
      const next=fit()
      // Keep large colour families, shadow and highlight detail. Never
      // sacrifice a distinct main colour for a redundant highlight.
      if(next.length+selected.length>=initial &&
         selected.every(a=>next.every(b=>different(a,b))) &&
         anchors.every(a=>next.some(b=>distance(a.l,b.l)<14))){
        main=next
      }else{
        selected.pop()
        for(const v of group)used.delete(v)
      }
    }
    const result=main.concat(selected)
    const total=result.reduce((s,c)=>s+c.w,0)
    for(const c of result)c.w/=total
    return result.sort((a,b)=>a.l[0]-b.l[0])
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
    if(!p.length)return {op,cost:Infinity,colors:[]}
    const trust=p.map(support)
    const weights=p.map((v,i)=>Math.sqrt(v.w)*(1+3*Math.hypot(v.l[1],v.l[2]))*trust[i])
    const sum=weights.reduce((a,b)=>a+b,0)
    if(!sum)return {op,cost:Infinity,colors:[]}
    let coverage=0
    const mono=p.every(v=>Math.hypot(v.l[1],v.l[2])<.022)
    const costs=op.p.map(t=>{
      const distances=p.map(v=>matchDistance(v,t,mono))
      // Every target colour contributes, even with five photo swatches.
      // A very small accent must not explain a broad region all by itself.
      const average=distances.reduce((s,d,i)=>s+d*p[i].w,0)
      const demand=support(t)
      let closest=Infinity
      for(let i=0;i<p.length;i++){
        const d=distances[i]
        closest=Math.min(closest,d+Math.max(0,demand-trust[i])*Math.max(0,average-d))
      }
      coverage+=t.w*closest
      return distances.map((d,i)=>(d+7*Math.abs(t.w-p[i].w))*weights[i]/sum)
    })
    const a=assign(costs)
    return {op,cost:a.cost+coverage*.45,colors:a.picks.map(i=>op.p[i])}
  }
  function collect(photos,op,check){
    photos=photos.filter(img=>img.p.length)
    if(!photos.length)return op.p.map(()=>null)
    // Optimise area-adjusted cost, but always report the actual colour distance.
    const pairs=photos.map(img=>op.p.map(t=>{
      const distances=img.p.map(v=>distance(t.l,v.l))
      const average=distances.reduce((s,d,i)=>s+d*img.p[i].w,0)
      return img.p.map((v,i)=>{
        const d=distances[i]
        // At the noise floor prefer the background even if a pinpoint is exact.
        const cost=d+(1-support(v))*Math.max(0,average+2-d)
        const pair={img,v,d,cost}
        if(check)pair.reason=check(pair)
        return pair
      }).sort((a,b)=>Number(!!a.reason)-Number(!!b.reason)||a.cost-b.cost||a.d-b.d)[0]
    }))
    // An extra passing slot must beat any saving across the whole assignment.
    // Also prefer eligible swatches within each photo before assigning photos.
    const penalty=check ? 1+op.p.length*Math.max(...pairs.flat().map(x=>x.cost)) : 0
    const a=assign(pairs.map(row=>row.map(x=>x.cost+(x.reason?penalty:0))))
    return a.picks.map((r,j)=>r===-1?null:pairs[r][j])
  }
  return {lab,fromHex,ink,distance,hueAngle,matchDistance,extract,portrait,assign,match,collect}
})()
if(typeof module==='object')module.exports=Palette
