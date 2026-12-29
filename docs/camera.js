'use strict'
// Outdoor live color finder for Color Walk.
// Runs 100% locally in the browser using OKLab distances from Palette; never records or uploads video.
const ColorFinder=(()=>{
  const clampByte=v=>Math.max(0,Math.min(255,Math.round(v)))
  const toHex=(r,g,b)=>'#'+[r,g,b].map(n=>clampByte(n).toString(16).padStart(2,'0')).join('').toUpperCase()

  function evaluate(rgb,targets,walkLimit=8,paletteApi){
    const P=paletteApi||(typeof Palette!=='undefined'?Palette:null)
    if(!P||!Array.isArray(rgb)||rgb.length<3||!Array.isArray(targets)||!targets.length)return null
    const hex=toHex(rgb[0],rgb[1],rgb[2])
    const lab=P.fromHex(hex)
    const distances=targets.map(t=>{
      const tl=t.l||P.fromHex(t.hex)
      return P.distance(lab,tl)
    })
    let bestIndex=0
    for(let i=1;i<distances.length;i++)if(distances[i]<distances[bestIndex])bestIndex=i
    const bestDistance=distances[bestIndex]
    const quality=bestDistance<=walkLimit?'hit':bestDistance<=walkLimit*1.75?'close':'far'
    return {hex,lab,distances,bestIndex,bestDistance,matched:bestDistance<=walkLimit,quality}
  }

  function sampleCenter(ctx,w,h,boxRatio=.18){
    const size=Math.max(8,Math.round(Math.min(w,h)*boxRatio))
    const x0=Math.max(0,Math.floor((w-size)/2))
    const y0=Math.max(0,Math.floor((h-size)/2))
    const d=ctx.getImageData(x0,y0,Math.min(size,w-x0),Math.min(size,h-y0)).data
    let r=0,g=0,b=0,n=0
    for(let i=0;i<d.length;i+=4){
      r+=d[i];g+=d[i+1];b+=d[i+2];n++
    }
    return n?[r/n,g/n,b/n]:[128,128,128]
  }

  function supported(){
    return typeof navigator!=='undefined'&&Boolean(navigator.mediaDevices&&typeof navigator.mediaDevices.getUserMedia==='function')
  }

  return {toHex,evaluate,sampleCenter,supported}
})()
if(typeof module==='object')module.exports=ColorFinder
