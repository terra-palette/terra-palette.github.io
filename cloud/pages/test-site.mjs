import {readFile} from 'node:fs/promises'
import assert from 'node:assert/strict'

export async function serve(ctx,mode,errors){
  assert(['local','cloud'].includes(mode))
  const read=name=>readFile(new URL('../../'+name,import.meta.url))
  const html=await read(mode==='cloud'?'dist/pages/offline-worker/index.html':'docs/preview.html')
  await ctx.route('**/*',async r=>{
    const q=r.request(),url=new URL(q.url())
    if(url.origin==='https://example.invalid' && !url.search && q.method()==='GET'){
      if(url.pathname==='/')return r.fulfill({contentType:'text/html; charset=utf-8',body:html})
      const m=url.pathname.match(/^\/(?:examples\/)?[\w-]+\.(js|css|svg)$/)
      if(mode==='local'&&m){
        const types={js:'text/javascript',css:'text/css',svg:'image/svg+xml'}
        return r.fulfill({contentType:types[m[1]]+'; charset=utf-8',body:await read('docs'+url.pathname)})
      }
    }
    errors.push('Unexpected request '+q.resourceType())
    return r.abort()
  })
}
