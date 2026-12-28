// Step 24A offline probability simulator for multi-encounter thresholds.
// Runs real browser Canvas scaling + docs/colors.js + docs/encounter.js in headless Chrome.
// Usage:
//   node tools/simulate_encounters.mjs --smoke                  (CI deterministic check, DEMO only)
//   node tools/simulate_encounters.mjs --corpus private/corpus  (full 1,392-skin simulation -> reports/)
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {createRequire} from 'node:module'
const {chromium}=createRequire(new URL('../cloud/package.json',import.meta.url))('playwright-core')

const root=resolve(fileURLToPath(new URL('..',import.meta.url)))
const args=process.argv.slice(2)
const smoke=args.includes('--smoke')
const corpusArg=args.includes('--corpus')?args[args.indexOf('--corpus')+1]:'private/corpus'
const outArg=args.includes('--out')?args[args.indexOf('--out')+1]:''
const limitArg=args.includes('--limit')?Number(args[args.indexOf('--limit')+1]):0

const ABS_MARGINS=[0.01,0.05,0.10,0.20,0.50]
const REL_MARGINS=[0.005,0.01,0.02] // cost <= best * (1 + rel)

// Reference synthetic 5-color palettes from 算法优化.md (each swatch 20%).
const SYNTHETIC_CASES=[
  {name:'五人样例（深绿/灰紫）',colors:['#102B1B','#435D53','#7B825E','#A7909C','#D0D2E9']},
  {name:'暖棕色系',colors:['#2B1D14','#5A3B28','#8C6244','#BD936F','#E4CEB5']},
  {name:'灰白色系',colors:['#1C1E22','#4A4E55','#7D828A','#B5BAC2','#E6E8EC']}
]

function parseCsv(text){
  const lines=text.replace(/\r\n/g,'\n').trim().split('\n')
  if(lines.length<2)return []
  const head=lines[0].split(',')
  return lines.slice(1).map(line=>{
    const vals=[]; let cur='', q=false
    for(let i=0;i<line.length;i++){
      const c=line[i]
      if(c==='"')q=!q
      else if(c===','&&!q){vals.push(cur);cur=''}
      else cur+=c
    }
    vals.push(cur)
    return Object.fromEntries(head.map((k,i)=>[k,vals[i]??'']))
  })
}

async function loadHarnessFiles(){
  const colorsJs=await readFile(join(root,'docs/colors.js'),'utf8')
  const encounterJs=await readFile(join(root,'docs/encounter.js'),'utf8')
  let operators
  if(smoke){
    const raw=await readFile(join(root,'docs/catalog.js'),'utf8')
    operators=JSON.parse(raw.split('const OPERATORS = ')[1])
  }else{
    const db=JSON.parse(await readFile(join(root,'gallery/catalog.json'),'utf8'))
    operators=db.operators
  }
  return {colorsJs,encounterJs,operators}
}

const HARNESS_HTML=({colorsJs,encounterJs})=>`<!doctype html><meta charset="utf-8"><script>
${colorsJs}
;
${encounterJs}
;
window.setupCatalog = function(operators){
  const variants = []
  for(const o of operators){
    for(const s of o.skins){
      variants.push({
        ownerId: o.id, n: o.n, key: s.key, title: s.title,
        p: s.p.map(([hex,w])=>({hex, w, l: Palette.fromHex(hex)}))
      })
    }
  }
  window.__variants = variants
  return variants.length
}
function fit(w,h,limit){
  const k=Math.min(1,limit/Math.max(w,h))
  return [Math.max(1,Math.round(w*k)),Math.max(1,Math.round(h*k))]
}
function evaluateSwatches(p, pixels, absMargins, relMargins){
  const variants = window.__variants
  const img = {p, pixels, userPhoto: true}
  const results = variants.map(op => Palette.match(p, op))
    .sort((a,b) => a.cost - b.cost || (a.op.key < b.op.key ? -1 : 1))
  const head = Encounter.single(img, results[0])
  if(!head.earned) return {earned:false, grade:head.grade, bestCost:results[0].cost, bestKey:results[0].op.key, bestName:results[0].op.n}
  const best = results[0].cost
  const maxAbs = Math.max(...absMargins)
  const maxRel = Math.max(...relMargins)
  const ceiling = Math.max(best + maxAbs + 1e-6, best * (1 + maxRel) + 1e-6)
  // Deduplicate by operator: take only the highest-ranked skin per operator, then check full color gates.
  const seenOwners = new Set()
  const qualified = []
  for(const r of results){
    if(r.cost > ceiling) break
    if(seenOwners.has(r.op.ownerId)) continue
    seenOwners.add(r.op.ownerId)
    const g = r === results[0] ? head : Encounter.single(img, {...r, rank:0})
    if(g.earned) qualified.push({key:r.op.key, ownerId:r.op.ownerId, n:r.op.n, title:r.op.title, cost:r.cost, diff:r.cost-best})
  }
  const absCounts = absMargins.map(m => qualified.filter(q => q.diff <= m + 1e-6).length)
  const relCounts = relMargins.map(m => qualified.filter(q => q.cost <= best * (1 + m) + 1e-6).length)
  return {
    earned:true, grade:head.grade, bestCost:best,
    bestKey:results[0].op.key, bestName:results[0].op.n, bestTitle:results[0].op.title,
    absCounts, relCounts,
    topMembers: qualified.filter(q => q.diff <= 0.10 + 1e-6).slice(0, 12)
  }
}
window.evalSynthetic = function(hexes, absMargins, relMargins){
  const c = document.createElement('canvas'); c.width = 500; c.height = 100
  const ctx = c.getContext('2d')
  const sw = c.width / hexes.length
  hexes.forEach((hex,i)=>{ ctx.fillStyle=hex; ctx.fillRect(i*sw,0,sw,c.height) })
  const [x,y] = fit(c.width, c.height, 144)
  const small = document.createElement('canvas'); small.width=x; small.height=y
  const sctx = small.getContext('2d')
  sctx.fillStyle='#fff'; sctx.fillRect(0,0,x,y); sctx.drawImage(c,0,0,x,y)
  const p = Palette.extract(sctx.getImageData(0,0,x,y).data, x, y)
  return evaluateSwatches(p, x*y, absMargins, relMargins)
}
window.evalBatch = async function(items, absMargins, relMargins){
  const out = []
  for(const item of items){
    try{
      const resp = await fetch(item.url)
      if(!resp.ok){ out.push({id:item.id, source:item.source, error:'http:'+resp.status}); continue }
      const blob = await resp.blob()
      const bmp = await createImageBitmap(blob)
      const [x,y] = fit(bmp.width, bmp.height, 144)
      const c = document.createElement('canvas'); c.width=x; c.height=y
      const ctx = c.getContext('2d',{willReadFrequently:true})
      ctx.fillStyle='#fff'; ctx.fillRect(0,0,x,y); ctx.drawImage(bmp,0,0,x,y)
      bmp.close()
      const p = Palette.extract(ctx.getImageData(0,0,x,y).data, x, y)
      const res = evaluateSwatches(p, x*y, absMargins, relMargins)
      out.push({id:item.id, source:item.source, ...res})
    }catch(e){
      out.push({id:item.id, source:item.source, error:String(e.message||e)})
    }
  }
  return out
}
</script>`

function summarize(records, label){
  const valid=records.filter(r=>!r.error)
  const earned=valid.filter(r=>r.earned)
  const high=earned.filter(r=>r.grade==='high').length
  const bucket=counts=>{
    const b={n1:0,n2:0,n3:0,n45:0,n6p:0,max:0}
    for(const n of counts){
      if(n>b.max)b.max=n
      if(n<=1)b.n1++
      else if(n===2)b.n2++
      else if(n===3)b.n3++
      else if(n<=5)b.n45++
      else b.n6p++
    }
    return b
  }
  const pct=(k,tot)=>tot?((100*k/tot).toFixed(2)+'%'):'0.00%'
  const absTable=ABS_MARGINS.map((m,i)=>{
    const b=bucket(earned.map(r=>r.absCounts[i]))
    return {threshold:'≤ '+m.toFixed(2),...b,
      p1:pct(b.n1,earned.length),p2:pct(b.n2,earned.length),p3:pct(b.n3,earned.length),
      p45:pct(b.n45,earned.length),p6p:pct(b.n6p,earned.length)}
  })
  const relTable=REL_MARGINS.map((m,i)=>{
    const b=bucket(earned.map(r=>r.relCounts[i]))
    return {threshold:'≤ +'+(m*100).toFixed(1)+'%',...b,
      p1:pct(b.n1,earned.length),p2:pct(b.n2,earned.length),p3:pct(b.n3,earned.length),
      p45:pct(b.n45,earned.length),p6p:pct(b.n6p,earned.length)}
  })
  const freq=new Map(), multiFreq=new Map()
  for(const r of earned){
    freq.set(r.bestName,(freq.get(r.bestName)||0)+1)
    if(r.topMembers.length>=2){
      for(const m of r.topMembers)multiFreq.set(m.n,(multiFreq.get(m.n)||0)+1)
    }
  }
  const topOps=[...freq.entries()].sort((a,b)=>b[1]-a[1]).slice(0,20)
  const topMultiOps=[...multiFreq.entries()].sort((a,b)=>b[1]-a[1]).slice(0,15)
  const examples=earned.filter(r=>r.topMembers.length>=3)
    .sort((a,b)=>b.topMembers.length-a.topMembers.length||a.bestCost-b.bestCost).slice(0,12)
  return {label,total:records.length,valid:valid.length,errors:records.length-valid.length,
    earned:earned.length,high,earnRate:pct(earned.length,valid.length),absTable,relTable,topOps,topMultiOps,examples}
}

function formatTable(rows){
  const head='| 阈值 | 1人 (单人) | 2人 (双重) | 3人 (三重) | 4–5人 (多重) | 6人+ (多重) | 最高同时人数 |\n|---|---:|---:|---:|---:|---:|---:|'
  return [head,...rows.map(r=>`| ${r.threshold} | ${r.n1} (${r.p1}) | ${r.n2} (${r.p2}) | ${r.n3} (${r.p3}) | ${r.n45} (${r.p45}) | ${r.n6p} (${r.p6p}) | ${r.max} |`)].join('\n')
}

async function run(){
  const files=await loadHarnessFiles()
  const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{channel:'chrome'})
  try{
    if(smoke){
      const ctx=await browser.newContext({serviceWorkers:'block'})
      const p=await ctx.newPage()
      await p.setContent(HARNESS_HTML(files))
      const count=await p.evaluate(ops=>window.setupCatalog(ops),files.operators)
      assert.equal(count,16)
      // Deterministic smoke check using the 16 DEMO palettes themselves.
      const results=[]
      for(const op of files.operators){
        for(const s of op.skins){
          const res=await p.evaluate(({hexes,a,r})=>window.evalSynthetic(hexes,a,r),
            {hexes:s.p.map(x=>x[0]),a:ABS_MARGINS,r:REL_MARGINS})
          assert(res.earned,s.key+' should earn itself')
          assert.equal(res.bestKey,s.key)
          results.push(res)
        }
      }
      assert.equal(results.length,16)
      await ctx.close()
      console.log('PASS simulate_encounters --smoke: 16/16 DEMO self-match deterministic check OK')
      return
    }

    const corpusDir=resolve(root,corpusArg)
    const manifestPath=join(corpusDir,'manifest.csv')
    assert(existsSync(manifestPath),'Missing manifest: '+manifestPath+'. Run py -3 tools/corpus_fetch.py first.')
    let entries=parseCsv(await readFile(manifestPath,'utf8'))
    if(limitArg>0)entries=entries.slice(0,limitArg)
    assert(entries.length>0,'Empty corpus manifest')

    const pathMap=new Map(entries.map((e,i)=>['/img/'+i+'.jpg',join(corpusDir,e.path)]))
    const server=createServer(async(req,res)=>{
      if(req.url==='/'){
        res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'})
        res.end(HARNESS_HTML(files))
        return
      }
      const fp=pathMap.get(req.url)
      if(!fp){res.writeHead(404);res.end();return}
      try{
        const bytes=await readFile(fp)
        res.writeHead(200,{'Content-Type':'image/jpeg'})
        res.end(bytes)
      }catch{res.writeHead(404);res.end()}
    })
    await new Promise(r=>server.listen(0,'127.0.0.1',r))
    const base='http://127.0.0.1:'+server.address().port
    try{
      // Run 4 parallel browser tabs to saturate CPU cores cleanly.
      const workers=Math.min(4,Math.max(1,Math.ceil(entries.length/200)))
      const pages=[]
      for(let w=0;w<workers;w++){
        const ctx=await browser.newContext({serviceWorkers:'block'})
        const p=await ctx.newPage()
        await p.goto(base+'/')
        await p.evaluate(ops=>window.setupCatalog(ops),files.operators)
        pages.push({ctx,p})
      }
      // Synthetic regression cases from 算法优化.md
      const synResults=[]
      for(const sc of SYNTHETIC_CASES){
        const r=await pages[0].p.evaluate(({hexes,a,r})=>window.evalSynthetic(hexes,a,r),
          {hexes:sc.colors,a:ABS_MARGINS,r:REL_MARGINS})
        synResults.push({...sc,...r})
      }
      const indexed=entries.map((e,i)=>({id:e.id,source:e.source,url:base+'/img/'+i+'.jpg'}))
      const batchSize=40
      const batches=[]
      for(let i=0;i<indexed.length;i+=batchSize)batches.push(indexed.slice(i,i+batchSize))
      const allResults=[]
      let nextBatch=0, doneCount=0
      const t0=Date.now()
      await Promise.all(pages.map(async({p})=>{
        while(true){
          const idx=nextBatch++
          if(idx>=batches.length)break
          const res=await p.evaluate(({items,a,r})=>window.evalBatch(items,a,r),
            {items:batches[idx],a:ABS_MARGINS,r:REL_MARGINS})
          allResults.push(...res)
          doneCount+=res.length
          if(doneCount%400<batchSize||doneCount===indexed.length){
            const sec=((Date.now()-t0)/1000).toFixed(1)
            console.log(`[sim] ${doneCount}/${indexed.length} (${sec}s)`,)
          }
        }
      }))
      for(const {ctx} of pages)await ctx.close()

      const combined=summarize(allResults,'全部照片合计')
      const sources=[...new Set(allResults.map(r=>r.source))]
      const bySource=sources.map(s=>summarize(allResults.filter(r=>r.source===s),s))

      const date=new Date().toISOString().slice(0,10)
      const reportPath=outArg?resolve(root,outArg):join(root,'reports',`encounter-sim-${date}.md`)
      await mkdir(join(root,'reports'),{recursive:true})

      const md=[
        `# 多重相遇概率模拟实验报告（${date}）`,
        '',
        `- **色库版本**：\`gallery/catalog.json\`（${files.operators.length} 位干员，${files.operators.reduce((s,o)=>s+o.skins.length,0)} 套立绘）`,
        `- **执行环境**：真实 Chrome Canvas 缩放（144px）+ 线上同一份 \`docs/colors.js\` & \`docs/encounter.js\``,
        `- **样本总量**：${combined.total} 张（有效 ${combined.valid} 张，解码失败 ${combined.errors} 张）`,
        `- **总相遇率**：${combined.earned} / ${combined.valid}（**${combined.earnRate}**），其中高度契合 ${combined.high} 张`,
        `- **设计参考目标**（以成功相遇照片为基数）：单人约 95% · 双重约 4% · 三重约 0.9% · 4 人及以上约 0.1%`,
        '',
        '## 一、全部照片合计分布',
        '',
        '### 1. 绝对差值阈值（`cost - best ≤ margin`）',
        formatTable(combined.absTable),
        '',
        '### 2. 相对差值阈值（`cost ≤ best × (1 + rel)`）',
        formatTable(combined.relTable),
        '',
        ...bySource.flatMap(s=>[
          `## 分库统计：${s.label}（有效 ${s.valid} 张，相遇 ${s.earned} 张 / ${s.earnRate}）`,
          '',
          formatTable(s.absTable),
          ''
        ]),
        '## 二、《算法优化.md》三组人工色卡回归验证（新版 1,392 套点缀色色库）',
        '',
        '| 样例 | 相遇 | 最佳匹配 | 综合差值 | ≤0.05人数 | ≤0.10人数 | ≤0.20人数 | ≤0.10 共同相遇干员 |',
        '|---|---|---|---|---:|---:|---:|---|',
        ...synResults.map(s=>`| ${s.name} | ${s.earned?'✅':'❌'} | ${s.bestName} · ${s.bestTitle||''} | ${s.bestCost.toFixed(4)} | ${s.absCounts?.[1]??0} | ${s.absCounts?.[2]??0} | ${s.absCounts?.[3]??0} | ${(s.topMembers||[]).map(m=>`${m.n}(+${m.diff.toFixed(3)})`).join('、')||'—'} |`),
        '',
        '## 三、高频相遇干员 Top 20（诊断黑白灰聚集）',
        '',
        '| 排名 | 最佳匹配 Top 20 | 次数 | 占比 |',
        '|---:|---|---:|---:|',
        ...combined.topOps.map(([n,c],i)=>`| ${i+1} | ${n} | ${c} | ${(100*c/Math.max(1,combined.earned)).toFixed(2)}% |`),
        '',
        '### 多重相遇（≤0.10）中最常出现的干员 Top 15',
        '',
        combined.topMultiOps.length
          ? '| 排名 | 干员 | 参与多重相遇次数 |\n|---:|---|---:|\n'+combined.topMultiOps.map(([n,c],i)=>`| ${i+1} | ${n} | ${c} |`).join('\n')
          : '当前样本在 ≤0.10 下暂无多重相遇。',
        '',
        '## 四、典型真实照片多重相遇案例（≤0.10，≥3 人）',
        '',
        combined.examples.length
          ? '| 来源 | 照片 ID | 共同相遇人数 | 最佳差值 | 干员列表（相对差值） |\n|---|---|---:|---:|---|\n'+
            combined.examples.map(e=>`| ${e.source} | \`${e.id}\` | ${e.topMembers.length} | ${e.bestCost.toFixed(4)} | ${e.topMembers.map(m=>`${m.n}·${m.title}(+${m.diff.toFixed(3)})`).join('、')} |`).join('\n')
          : '当前样本在 ≤0.10 下无 ≥3 人真实照片案例。',
        ''
      ].join('\n')
      await writeFile(reportPath,md,'utf8')
      console.log('DONE | report written to '+reportPath)
      console.log('\n--- SUMMARY (All Photos, Absolute Margins) ---\n'+formatTable(combined.absTable))
    }finally{server.close()}
  }finally{await browser.close()}
}

await run()
