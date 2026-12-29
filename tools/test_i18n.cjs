'use strict'
const assert=require('node:assert/strict')
const fs=require('node:fs')
const I18n=require('../docs/i18n.js')

const baseKeys=Object.keys(I18n.STR['zh-CN']).sort()
const placeholders=s=>[...s.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map(m=>m[1]).sort()

for(const lang of I18n.LANGS){
  assert(I18n.META[lang],'missing meta for '+lang)
  const dict=I18n.STR[lang]
  assert(dict,'missing dictionary for '+lang)
  const keys=Object.keys(dict).sort()
  assert.deepEqual(keys,baseKeys,'key mismatch in '+lang)
  for(const k of baseKeys){
    assert.equal(typeof dict[k],'string','non-string value '+lang+'.'+k)
    assert(dict[k].length>0,'empty value '+lang+'.'+k)
    assert.deepEqual(placeholders(dict[k]),placeholders(I18n.STR['zh-CN'][k]),
      'placeholder mismatch in '+lang+'.'+k)
  }
  assert.equal(I18n.HINTS[lang].length,26,'26 color hints in '+lang)
  for(const [name,subj] of I18n.HINTS[lang])assert(name&&subj,'empty hint in '+lang)
  assert.deepEqual(Object.keys(I18n.SAMPLES[lang]).sort(),['bay','bloom','dusk','forest','metro'])
  assert.deepEqual(Object.keys(I18n.JOBS[lang]).sort(),['先锋','医疗','术师','特种','狙击','辅助','近卫','重装'])
  assert.deepEqual(Object.keys(I18n.STAGES[lang]).sort(),['初始','医疗 · 精英二','精英一','精英二','近卫 · 精英二'])
  assert.deepEqual(Object.keys(I18n.SKIN_TYPES[lang]).sort(),['初始','时装','精英'])
}

// Language tag normalization
for(const [input,expected] of [
  ['zh-CN','zh-CN'],['zh-SG','zh-CN'],['zh','zh-CN'],
  ['zh-TW','zh-TW'],['zh-HK','zh-TW'],['zh-MO','zh-TW'],['zh-Hant-TW','zh-TW'],
  ['en','en'],['en-US','en'],['en-GB','en'],
  ['ja','ja'],['ja-JP','ja'],
  ['fr-FR',null],['',null],[null,null]
]){
  assert.equal(I18n.normalize(input),expected,'normalize '+input)
}

// Fallback & formatting behavior across all 4 languages
const sampleOp={id:'char_002_amiya',n:'阿米娅',en:'Amiya',no:'R001'}
const baseSkin={owner:sampleOp,key:'char_002_amiya_2',title:'精英二',type:'精英',line:'默认服装'}
const unreleasedSkin={owner:sampleOp,key:'char_unreleased_999',title:'未实装新装',type:'时装',line:'时代/XCIX'}
for(const [lang,expOp,expBase,expLine] of [
  ['zh-CN','阿米娅','精英二','默认服装'],
  ['zh-TW','阿米娅','精英二','預設服裝'],
  ['en','Amiya','Elite 2','Default Outfit'],
  ['ja','阿米娅','昇進2','デフォルトコーデ']
]){
  I18n.setLang(lang)
  assert.equal(I18n.lang,lang)
  assert.equal(I18n.opName(sampleOp),expOp)
  assert.equal(I18n.skinTitle(baseSkin),expBase)
  assert.equal(I18n.skinLine(baseSkin),expLine)
  assert.equal(I18n.skinTitle(unreleasedSkin),'未实装新装')
  assert.equal(I18n.t('single.tipFew',{n:2}).includes('{n}'),false)
}
I18n.setLang('zh-CN')

// Semantic name splitting & typography tiers (must never split core operator names mid-word).
assert.deepEqual(I18n.nameParts('纯烬艾雅法拉'),['纯烬','艾雅法拉'])
assert.deepEqual(I18n.nameParts('純燼エイヤフィヤトラ'),['純燼','エイヤフィヤトラ'])
assert.deepEqual(I18n.nameParts('维娜·维多利亚'),['维娜·','维多利亚'])
assert.deepEqual(I18n.nameParts('雷狼龙S空爆'),['雷狼龙S','空爆'])
assert.deepEqual(I18n.nameParts('Eyjafjalla the Hvít Aska'),['Eyjafjalla','the Hvít Aska'])
assert.deepEqual(I18n.nameParts('Skadi the Corrupting Heart'),['Skadi','the','Corrupting','Heart'])
assert.deepEqual(I18n.nameParts('ファイヤーホイッスル'),['ファイヤーホイッスル'])
assert.equal(I18n.nameScale('純燼エイヤフィヤトラ'),'xlong')
assert.equal(I18n.nameScale('纯烬艾雅法拉'),'long')
assert.equal(I18n.nameScale('阿米娅'),'')

// Verify committed on-demand name tables match gallery/catalog.json
const catalog=JSON.parse(fs.readFileSync('gallery/catalog.json','utf8'))
const opIds=new Set(catalog.operators.map(o=>o.id))
const skinKeys=new Set(catalog.operators.flatMap(o=>o.skins.map(s=>s.key)))
for(const lang of ['en','ja','zh-TW']){
  const raw=fs.readFileSync('gallery/i18n/'+lang+'.json')
  assert(raw.length>0 && raw.length<=256*1024,lang+' size')
  const tbl=JSON.parse(raw.toString('utf8'))
  assert.equal(tbl.lang,lang)
  assert(typeof tbl.source==='string'&&tbl.source.length>0)
  for(const [id,name] of Object.entries(tbl.ops)){
    assert(opIds.has(id),'unknown op '+id+' in '+lang)
    assert(typeof name==='string'&&name.trim().length>0)
  }
  for(const [key,row] of Object.entries(tbl.skins)){
    assert(skinKeys.has(key),'unknown skin '+key+' in '+lang)
    assert(Array.isArray(row)&&row.length>=1&&row.length<=2&&row[0].trim().length>0)
  }
}
console.log('4-language UI dictionaries ('+baseKeys.length+' keys x 4), placeholders, hints, jobs, stages and on-demand name tables OK')
