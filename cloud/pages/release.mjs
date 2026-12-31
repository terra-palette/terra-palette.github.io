// Production release driver. No deployment on import, no public preview uploads.
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {lstatSync,readFileSync,readdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
const repository='terra-palette/terra-palette.github.io'
const project='terra-palette', host=project+'.pages.dev', customHost='terra-palette.top'
const root=fileURLToPath(new URL('../../',import.meta.url))
const complete=join(root,'dist/pages/cloudflare')
const fixture=join(root,'dist/pages/offline-gallery')
import gallery from './gallery.cjs'
const files=['_headers','_routes.json','_worker.js','index.html','og-card.jpg','robots.txt','sw.js']
const folders=['assets',...gallery.allFolders]
const sha=data=>createHash('sha256').update(data).digest('hex')
const requireThat=(ok,message)=>{if(!ok)throw Error(message)}

function verifyAssets(dir,offline){
  const aDir=join(dir,'assets'), oDir=join(offline,'assets')
  requireThat(lstatSync(aDir).isDirectory()&&lstatSync(oDir).isDirectory(),'Missing assets directory')
  const names=readdirSync(aDir).sort(), expected=readdirSync(oDir).sort()
  requireThat(names.length===6&&names.join('|')===expected.join('|'),'Unexpected assets bundle')
  const map={}
  for(const name of names){
    requireThat(/^(?:catalog|core|poster|reveal|studio)\.[a-f0-9]{16}\.(?:js|css)$/.test(name),'Unexpected asset name: '+name)
    const p=join(aDir,name)
    requireThat(lstatSync(p).isFile(),'Non-regular asset file')
    const data=readFileSync(p,'utf8')
    const ref=readFileSync(join(oDir,name),'utf8')
    requireThat(data===ref&&!data.includes('neon.tech'),'Asset mismatch or leaked origin: '+name)
    map[name]=data
  }
  return map
}

export function inspect(dir=complete,offline=fixture){
  requireThat(lstatSync(dir).isDirectory()&&readdirSync(dir).sort().join('|')===files.concat(folders).sort().join('|'),'Unexpected deployment files')
  gallery.images(dir)
  gallery.images(offline)
  gallery.verifyI18n(dir,offline)
  const assets=verifyAssets(dir,offline)
  const output={}
  for(const name of files){
    const path=join(dir,name)
    requireThat(lstatSync(path).isFile(),'Non-regular deployment file')
    if(name.endsWith('.jpg')){
      const raw=readFileSync(path), expRaw=readFileSync(join(offline,name))
      requireThat(raw.length>1024&&raw[0]===0xff&&raw[1]===0xd8&&raw.equals(expRaw),'Unexpected difference in '+name)
      continue
    }
    const content=readFileSync(path,'utf8')
    const expected=readFileSync(join(offline,name),'utf8')
    if(name==='_worker.js'){
      const scrubbed=content
        .replace(/https:\/\/ep-[a-z0-9-]+\.neonauth\.[a-z0-9.-]+\.neon\.tech/g,'https://identity.example.invalid')
        .replace(/https:\/\/ep-[a-z0-9-]+\.apirest\.[a-z0-9.-]+\.neon\.tech/g,'https://data.example.invalid')
      requireThat(!content.includes('.example.invalid')&&!content.includes('/tp/session')&&scrubbed===expected&&
        content.includes("const HOST = 'https://"+host+"'")&&content.includes("const CUSTOM_HOST = 'https://"+customHost+"'"),'Worker configuration mismatch')
    }else requireThat(content===expected,'Unexpected difference from offline build')
    output[name]=content
  }
  const html=output['index.html']
  const inlineScripts=Array.from(html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi))
  const externalScripts=Array.from(html.matchAll(/<script\s+defer\s+src="assets\/([a-z]+\.[a-f0-9]{16}\.js)"><\/script>/g)).map(m=>m[1])
  requireThat(inlineScripts.length===0&&externalScripts.length===2&&
    externalScripts[0].startsWith('catalog.')&&externalScripts[1].startsWith('core.')&&
    Boolean(assets[externalScripts[0]])&&Boolean(assets[externalScripts[1]])&&
    assets[externalScripts[1]].includes('/tp/v2/')&&
    html.includes('data-accounts="cloud"')&&html.includes('https://'+customHost+'/og-card.jpg')&&!html.includes('neon.tech'),'Unexpected app shell')
  const csp="script-src 'self'"
  const workerCsp="worker-src 'self'"
  requireThat(html.includes(csp)&&output._headers.includes(csp)&&html.includes(workerCsp)&&output._headers.includes(workerCsp),'Invalid CSP policy')
  requireThat(output._headers.includes('max-age=31536000, immutable')&&output._headers.includes('max-age=0, must-revalidate'),'Missing cache headers')
  const sw=output['sw.js']
  for(const name of Object.keys(assets))requireThat(sw.includes('/assets/'+name),'Service Worker missing asset '+name)
  return sha(html)
}

function upload(args,env){
  const cli=join(root,'cloud/node_modules/wrangler/bin/wrangler.js')
  const result=spawnSync(process.execPath,[cli,...args],{cwd:root,timeout:180000,stdio:'inherit',
    env:{HOME:env.HOME,PATH:env.PATH,CI:'true',WRANGLER_SEND_METRICS:'false',
      CLOUDFLARE_ACCOUNT_ID:env.CLOUDFLARE_ACCOUNT_ID,CLOUDFLARE_API_TOKEN:env.CLOUDFLARE_API_TOKEN}})
  requireThat(result.status===0,'Upload did not finish successfully. Check the Pages deployment list before retrying.')
}

export async function publish({env=process.env,request=fetch,send=upload,sleep=delay,check=inspect}={}){
  const commit=env.GITHUB_SHA, account=env.CLOUDFLARE_ACCOUNT_ID
  requireThat(env.GITHUB_ACTIONS==='true'&&env.GITHUB_REPOSITORY===repository&&
    env.GITHUB_REF==='refs/heads/main'&&/^[a-f0-9]{40}$/.test(commit)&&(
      (env.GITHUB_EVENT_NAME==='push'&&env.AUTO_ENABLED==='true')||
      (env.GITHUB_EVENT_NAME==='workflow_dispatch'&&env.PUBLISH_CONFIRMED==='true')
    ),'Production gate is closed')
  requireThat(/^[a-f0-9]{32}$/i.test(account)&&!!env.CLOUDFLARE_API_TOKEN&&!!env.GH_READ_TOKEN,'Missing production credentials')
  const digest=check()
  const cf='https://api.cloudflare.com/client/v4/accounts/'+account+'/pages/projects/'+project
  async function get(url,token){
    const headers=token?{Authorization:'Bearer '+token}:{'Cache-Control':'no-cache'}
    const res=await request(url,{headers,signal:AbortSignal.timeout(10000),redirect:'error'})
    requireThat(res.ok,'HTTP '+res.status+' during deployment checks')
    return res
  }
  async function projectInfo(){
    const {success,result:p}=await (await get(cf,env.CLOUDFLARE_API_TOKEN)).json()
    requireThat(success===true&&p?.name===project&&p.subdomain===host&&
      typeof p.production_branch==='string'&&/^[\w][\w./-]{0,199}$/.test(p.production_branch)&&
      !p.source?.type,'Check the existing Direct Upload project and production branch')
    return p
  }
  const p=await projectInfo()
  const main=await (await get('https://api.github.com/repos/'+repository+'/commits/main',env.GH_READ_TOKEN)).json()
  requireThat(main.sha===commit,'Superseded build. Only the latest main can publish.')
  await send(['pages','deploy','dist/pages/cloudflare','--project-name='+project,
    '--branch='+p.production_branch,'--commit-hash='+commit,'--commit-message=Deploy Terra Palette '+commit.slice(0,12),'--no-bundle'],env)
  let hdFailure=''
  for(let i=0;i<10;i++){
    if(i)await sleep(6000)
    try{
      const active=(await projectInfo()).canonical_deployment
      if(active?.environment!=='production'||active.deployment_trigger?.metadata?.commit_hash!==commit)continue
      const page=await get('https://'+host+'/?build='+commit+'&attempt='+i)
      if(sha(new Uint8Array(await page.arrayBuffer()))!==digest)continue
      const ready=await get('https://'+host+'/tp/ready')
      if((await ready.text()).trim()==='19G.1'){
        // A healthy account API does not prove that the deployed Worker can serve artwork.
        try{
          const hd=await get('https://'+host+'/tp/art/v1/char_002_amiya_1.png')
          const png=Buffer.from(await hd.arrayBuffer())
          requireThat(hd.headers.get('content-type')?.split(';')[0]==='image/png' &&
            png.length===574451 && png.toString('hex',0,8)==='89504e470d0a1a0a' &&
            png.toString('ascii',12,16)==='IHDR' &&
            png.readUInt32BE(16)===646 && png.readUInt32BE(20)===1305,'Unexpected HD image')
        }catch(error){
          hdFailure='HD verification failed: '+error.message
          console.warn(hdFailure)
          continue
        }
        console.log('Verified production commit, app bytes, Worker readiness and HD PNG (646 x 1305).')
        return
      }
    }catch{/* Allow the edge and the deployment API to converge. Never retry an upload here. */}
  }
  throw Error((hdFailure?hdFailure+'. ':'')+'Upload may already be live. Check the active release and roll back if needed. No second upload attempted.')
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  try{await publish()}catch(error){console.error(error.message);process.exitCode=1}
}
