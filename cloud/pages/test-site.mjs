import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

const ASSET_TYPES={js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8'}
export async function serveAsset(folder,pathname,route){
  const m=pathname.match(/^\/assets\/([a-z]+\.[a-f0-9]{16}\.(js|css))$/)
  if(!m)return false
  const body=await readFile(new URL('../../'+folder+'/assets/'+m[1],import.meta.url))
  await route.fulfill({contentType:ASSET_TYPES[m[2]],body})
  return true
}

export async function serve(ctx,mode,errors){
  assert(['local','cloud'].includes(mode))
  const read=name=>readFile(new URL('../../'+name,import.meta.url))
  const html=await read(mode==='cloud'?'dist/pages/offline-worker/index.html':'docs/preview.html')
  await ctx.route('**/*',async r=>{
    const q=r.request(),url=new URL(q.url())
    if(url.origin==='https://example.invalid' && !url.search && q.method()==='GET'){
      if(url.pathname==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:html})
      if(mode==='cloud' && await serveAsset('dist/pages/offline-worker',url.pathname,r))return
      const m=url.pathname.match(/^\/(?:examples\/)?[\w-]+\.(js|css|svg)$/)
      if(mode==='local'&&m){
        const types={js:'text/javascript',css:'text/css',svg:'image/svg+xml'}
        return r.fulfill({contentType:types[m[1]]+'; charset=utf-8',body:await read('docs'+url.pathname)})
      }
    }
    errors.push('Unexpected request '+q.resourceType()+' '+url.pathname)
    return r.abort()
  })
}
