'use strict'
// The committed catalog is independent of the maintainer's local import and backups.
const fs = require('node:fs')
const {join} = require('node:path')
const {createHash} = require('node:crypto')
const assert = require('node:assert/strict')
const source = join(__dirname, '../../gallery')
const manifestSHA = 'a6ee35f36bd8de06fd29e81675ddc07cf1eef3e7fcdbd743398de36e108eb7f4'
const digest = bytes => createHash('sha256').update(bytes).digest('hex')
const invalid = name => 'Unexpected or changed gallery file: ' + name
function bytes(root, name) {
  const path = join(root, name)
  assert(fs.lstatSync(path).isFile(), invalid(name))
  return fs.readFileSync(path)
}
function inventory() {
  assert(fs.lstatSync(source).isDirectory())
  const file = bytes(source, 'files.json')
  assert.equal(digest(file), manifestSHA, 'Unexpected gallery inventory')
  return JSON.parse(file)
}
function verify(root, name, spec) {
  const data = bytes(root, name)
  assert(data.length === spec.bytes && digest(data) === spec.sha256, invalid(name))
  return data
}
function catalogData() {
  const specs = inventory()
  const db = JSON.parse(verify(source, 'catalog.json', specs['catalog.json']))
  const used = new Set()
  function record(folder, key) {
    assert(/^char_[A-Za-z0-9_-]+$/.test(key))
    const name = folder+'/'+key+'.webp'
    assert(specs[name] && !used.has(name), invalid(name))
    used.add(name)
    return true
  }
  for (const op of db.operators) {
    op.hasFace = record('faces', op.id)
    for (const s of op.skins) {
      s.hasArt = record('art', s.key)
      assert(s.by.trim() && s.p.length === 5)
    }
  }
  const expectedAssets = Object.keys(specs).filter(k => k.startsWith('art/') || k.startsWith('faces/')).length
  assert(db.operators.length > 0 && used.size === expectedAssets)
  const version = typeof db.version === 'string' && db.version.trim() ? db.version.trim() : '2026.12.14'
  const updatedAt = typeof db.updatedAt === 'string' && db.updatedAt.trim() ? db.updatedAt.trim() : '2026-12-14'
  return {
    info: {collection:'arknights',hd:true,version,updatedAt},
    featured: db.featured,
    operators: db.operators
  }
}
function catalog() {
  const {info, featured, operators} = catalogData()
  // The hosted account API uses its existing public progress namespace.
  // Offline imports keep LOCAL_MODE=true and their own storage.
  return ['const LOCAL_MODE = false',
    'const ARCHIVE_INFO = '+JSON.stringify(info),
    'const FEATURED = '+JSON.stringify(featured),
    'const OPERATORS = '+JSON.stringify(operators)].join('\n')+'\n'
}
const folders = ['art','faces']
const i18nFiles = ['en.json','ja.json','zh-TW.json']
const allFolders = ['art','faces','i18n']
function i18nBytes(root, name) {
  const path = join(root, 'i18n', name)
  assert(fs.lstatSync(path).isFile(), invalid('i18n/' + name))
  const data = fs.readFileSync(path)
  assert(data.length > 0 && data.length <= 256 * 1024, invalid('i18n/' + name))
  const parsed = JSON.parse(data.toString('utf8'))
  assert(parsed && parsed.lang === name.slice(0, -5) && parsed.ops && parsed.skins &&
    parsed.ui && Array.isArray(parsed.unreleasedOps) && Array.isArray(parsed.unreleasedSkins),
    invalid('i18n/' + name))
  return data
}
function copyI18n(dest) {
  const to = join(dest, 'i18n')
  if (!fs.existsSync(to)) fs.mkdirSync(to)
  assert(fs.lstatSync(to).isDirectory(), invalid('i18n'))
  const allowed = new Set(i18nFiles)
  for (const file of fs.readdirSync(to)) {
    assert(allowed.has(file) && fs.lstatSync(join(to, file)).isFile(), invalid('i18n/' + file))
  }
  for (const name of i18nFiles) {
    const data = i18nBytes(source, name)
    fs.writeFileSync(join(to, name), data)
  }
}
function verifyI18n(root, refRoot) {
  const dir = join(root, 'i18n')
  assert(fs.lstatSync(dir).isDirectory(), invalid('i18n'))
  assert.deepEqual(fs.readdirSync(dir).sort(), i18nFiles.slice().sort(), invalid('i18n'))
  for (const name of i18nFiles) {
    const data = i18nBytes(root, name)
    if (refRoot) {
      const expected = i18nBytes(refRoot, name)
      assert(data.equals(expected), invalid('i18n/' + name))
    }
  }
}
function images(root, copyTo) {
  const specs = inventory()
  for (const folder of folders) {
    const dir = join(root,folder)
    assert(fs.lstatSync(dir).isDirectory(), invalid(folder))
    const names = Object.keys(specs).filter(n=>n.startsWith(folder+'/'))
    assert.deepEqual(fs.readdirSync(dir).sort().map(n=>folder+'/'+n),names,invalid(folder))
    if(copyTo) {
      const to = join(copyTo,folder)
      if(!fs.existsSync(to)) fs.mkdirSync(to)
      assert(fs.lstatSync(to).isDirectory(),invalid(folder))
      const allowed = new Set(names)
      for(const file of fs.readdirSync(to)) {
        assert(allowed.has(folder+'/'+file) && fs.lstatSync(join(to,file)).isFile(),invalid(file))
      }
    }
    for(const name of names) {
      const data = verify(root, name, specs[name])
      if(copyTo) {
        const dest = join(copyTo,name)
        if(fs.existsSync(dest)) verify(copyTo,name,specs[name])
        else fs.writeFileSync(dest,data,{flag:'wx'})
      }
    }
  }
}
function hdKeys(){
  const keys=Object.keys(inventory()).filter(f=>f.startsWith('art/')).map(f=>f.slice(4,-5))
  assert(keys.length>0&&keys.every(k=>/^char_[A-Za-z0-9_-]+$/.test(k)))
  return keys
}
module.exports = {catalog, catalogData, folders, allFolders, i18nFiles, images, copyI18n, verifyI18n, hdKeys, copyTo: dest=>images(source,dest)}
