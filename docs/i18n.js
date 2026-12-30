'use strict'
// Lightweight 4-language UI engine (zh-CN / zh-TW / en / ja).
// zh-CN is bundled inline (0 extra requests). Non-CN UI dictionaries, official operator/outfit
// names, and per-server availability lists load on demand from i18n/<lang>.json in a single fetch.
const I18n=(()=>{
  const STORAGE_KEY='terra.lang.v1'
  const SHOW_ALL_KEY='terra.server.all.v1'
  const LANGS=['zh-CN','zh-TW','en','ja']
  const META={
    'zh-CN':{code:'简',label:'简体中文',htmlLang:'zh-CN',dateLocale:'zh-CN',sans:'Arial, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif'},
    'zh-TW':{code:'繁',label:'繁體中文',htmlLang:'zh-TW',dateLocale:'zh-TW',sans:'Arial, "PingFang TC", "Microsoft JhengHei", "Noto Sans CJK TC", sans-serif'},
    'en':{code:'EN',label:'English',htmlLang:'en',dateLocale:'en-US',sans:'Inter, "Segoe UI", Arial, "PingFang SC", "Microsoft YaHei", sans-serif'},
    'ja':{code:'日',label:'日本語',htmlLang:'ja',dateLocale:'ja-JP',sans:'"Hiragino Sans", "Yu Gothic", "Meiryo", "Noto Sans CJK JP", Arial, sans-serif'}
  }
  const JOBS={'zh-CN':{"先锋":"先锋","近卫":"近卫","重装":"重装","狙击":"狙击","术师":"术师","医疗":"医疗","辅助":"辅助","特种":"特种"}}
  const STAGES={'zh-CN':{"初始":"初始","精英一":"精英一","精英二":"精英二","近卫 · 精英二":"近卫 · 精英二","医疗 · 精英二":"医疗 · 精英二"}}
  const SKIN_TYPES={'zh-CN':{"初始":"初始","精英":"精英","时装":"时装"}}
  const SAMPLES={'zh-CN':{"dusk":"落日 · 沿海列车","bloom":"花期 · 远山","bay":"碧湾 · 灯塔","metro":"夜行 · 天际线","forest":"林间 · 晨光"}}
  const HINTS={'zh-CN':[["墨黑","背光的屋檐"],["灰紫","阴影里的紫花"],["岩灰","阴影中的石墙"],["雾灰","阴天的路面"],["米白","窗边的白纸"],["杏黄","暖色的灯笼"],["暖杏","夕阳照亮的墙面"],["淡黄","浅色的窗帘"],["金黄","向日葵花瓣"],["赤陶","陶土花盆"],["棕褐","深色木门"],["橘红","夕阳下的红瓦"],["朱红","红色招牌"],["酒红","暗红色的砖墙"],["樱粉","浅粉色的花瓣"],["藤紫","紫色花丛"],["暗紫","暮色里的屋顶"],["蓝紫","入夜的天空"],["藏蓝","傍晚的水面"],["海蓝","晴天的湖面"],["天蓝","晴朗的天空"],["浅青","透光的玻璃"],["湖绿","水中的倒影"],["松绿","树荫里的叶片"],["草绿","阳光下的草地"],["嫩绿","透光的新叶"]]}
  const STR={'zh-CN':{
  "doc.title": "Terra Palette · 泰拉拾色",
  "brand.sub": "泰 拉 拾 色",
  "brand.homeAria": "泰拉拾色首页",
  "nav.aria": "模式",
  "nav.one": "拾色相遇",
  "nav.many": "五色寻访",
  "nav.library": "干员色库",
  "nav.help": "使用说明",
  "nav.settings": "设置",
  "nav.settingsAria": "设置与账号",
  "nav.langAria": "切换语言",
  "nav.langMenuAria": "选择语言",
  "intro.title": "这张照片，像哪位干员？",
  "intro.sub": "用一张照片，寻找与你的风景相近的配色。",
  "photo.editTitle": "编辑照片标题",
  "photo.hidePins": "隐藏取色点",
  "photo.showPins": "显示取色点",
  "photo.togglePins": "显示或隐藏取色点",
  "photo.viewFullAria": "查看整张照片",
  "photo.alt": "用于提取颜色的照片",
  "photo.exampleTag": "示例预览",
  "photo.pickedAria": "照片取色",
  "photo.editCardTitle": "编辑明信片标题",
  "photo.tryOthers": "试试其他示例",
  "photo.exampleNoteTitle": "示例不计入相遇档案",
  "photo.exampleNoteBody": "选一张自己的照片，看看谁会回应你。",
  "photo.choose": "选择照片",
  "photo.replace": "换张照片",
  "photo.add": "添加照片",
  "photo.readingShort": "读取中…",
  "photo.privacy": "照片仅在本机处理",
  "photo.viewResult": "查看结果 ›",
  "photo.reading": "正在提取照片颜色",
  "photo.myPhoto": "我的照片",
  "photo.readError": "照片无法读取，请尝试 JPG 或 PNG",
  "photo.readErrorGeneric": "无法读取这张照片",
  "photo.fullAlt": "整张照片",
  "photo.viewColorAria": "查看照片色 {hex}",
  "photo.viewPairAria": "查看配色 {hex}",
  "photo.copyHexTitle": "复制 {hex}",
  "photo.copied": "已复制 {hex}",
  "photo.copyPrompt": "复制色值",
  "photo.dropHint": "松开以添加照片",
  "photo.busyWait": "照片处理中，请稍候",
  "photo.selectFirst": "请先选择一张照片",
  "photo.skipped": "{n} 张重复、超限或无法读取的照片已跳过",
  "single.rankingAria": "相近干员",
  "single.compare": "对比色差",
  "single.seek": "用 TA 寻色",
  "single.save": "生成明信片",
  "single.labelCompare": "仅对比",
  "single.labelSample": "示例匹配",
  "single.labelHigh": "高度契合",
  "single.labelMet": "配色契合",
  "single.labelNotMet": "尚未相遇",
  "single.tipSparse": "试试拍进三种清晰可辨的主色。",
  "single.tipFew": "有 {n} 种主色接近，再换个角度试试。",
  "single.tipHue": "主要颜色的色系未对应，再换个角度试试。",
  "single.tipFar": "综合差值 {cost}，需不超过 {limit}。",
  "single.metSingle": "相遇已记录",
  "single.metMulti": "{tier}已记录（共 {n} 位）",
  "single.saveFailed": "配色达标，进度未能保存，请查看设置。",
  "single.viewRecord": "查看相遇档案 ›",
  "single.compareOnly": "仅供对比，可保存这套时装的明信片。",
  "single.sampleHint": "示例仅供体验，可生成明信片。",
  "single.sampleMatch": "示例匹配　{name} · {title}",
  "single.opColorsAria": "干员特征色",
  "single.rankMultiHead": "{tier} · 共 {n} 位回应",
  "single.rankPrevAria": "向左滚动干员",
  "single.rankNextAria": "向右滚动干员",
  "single.tagBest": "最佳匹配",
  "single.tagCo": "共同相遇",
  "single.tagNear": "相近 · {n}",
  "single.switchOutfit": "切换时装",
  "single.viewOutfit": "查看时装",
  "single.currentPreview": "当前预览",
  "single.chooseOutfitTitle": "{name} · 选择时装",
  "single.chooseOutfitNote": "手动切换不记录相遇。点色块可复制色值。",
  "single.useMatch": "用这套对比",
  "single.useWalk": "用这套寻色",
  "single.backResult": "返回结果",
  "single.backOutfit": "返回时装",
  "single.enlargeAria": "放大{name}的{title}图像",
  "single.artAlt": "{name} · {title}图像",
  "single.artBigAlt": "{name} {title}大图",
  "art.preview": "预览",
  "art.loadHd": "加载高清",
  "art.zoomAria": "立绘缩放",
  "art.zoomFull": "全图",
  "art.hdUnavailable": "预览 · 高清暂不可用",
  "art.retry": "重试",
  "art.loadingHd": "正在加载高清…",
  "art.hdLoaded": "高清 · {w} × {h}",
  "art.craneCredit": "五色纸鹤 · Terra Palette",
  "art.artistUnknown": "画师未标注",
  "art.sources": "素材来源",
  "color.detailTitle": "颜色详情",
  "color.photo": "照片",
  "color.target": "目标",
  "color.copyLabel": "复制{label}色",
  "color.noPair": "这张照片没有与该目标配对的主色。",
  "color.areaDiff": "照片占比 {area}　色差 {diff}",
  "color.under1": "不足 1%",
  "color.approxNote": "色名为近似描述，复制时使用 HEX 色值。",
  "color.compareAll": "对比全部色差",
  "color.compareTitle": "色差对比",
  "color.colPhoto": "照片取色",
  "color.colArt": "立绘配色",
  "color.colDiff": "色差",
  "color.costRank": "综合差值　{cost}　 /　 第 {rank} 名",
  "color.costNote": "单项色差越小，颜色越接近。综合差值还考虑了面积、鲜艳程度和目标色覆盖情况。",
  "color.ruleSummary": "查看相遇条件",
  "color.ruleSample": "示例图仅用于预览。",
  "color.ruleManual": "手动对比不参与相遇。",
  "color.rulePassed": "有 {n} 种主色达标。",
  "caption.walkTitle": "五色合辑标题",
  "caption.photoTitle": "照片标题",
  "caption.hint": "写下拍摄地点或一句短笺，留在明信片上。",
  "caption.aria": "明信片标题",
  "caption.placeholder": "例如 大阪 · 回酒店的路上",
  "caption.done": "完成",
  "caption.addTitle": "添加标题",
  "walk.goal": "寻访目标",
  "walk.chooseFromArchive": "从干员色库选择 ›",
  "walk.tilesAria": "五个目标色",
  "walk.smallprint": "照片仅在本机处理，示例不计入共鸣。",
  "walk.export": "生成明信片",
  "walk.tryDemo": "先用示例试试",
  "walk.loadingDemo": "正在载入示例图…",
  "walk.canAddOwn": "也可以直接选择自己的照片。",
  "walk.demoError": "无法读取示例，请添加自己的照片",
  "walk.reasonFlat": "颜色偏少",
  "walk.reasonDistance": "色差偏大",
  "walk.reasonArea": "面积偏小",
  "walk.reasonScattered": "色块分散",
  "walk.reasonSample": "示例",
  "walk.reasonOk": "已达标",
  "walk.pending": "待添加",
  "walk.tipFlat": "再拍进一种明显不同的背景色。",
  "walk.tipArea": "靠近一点，让目标色连成一片，至少占 {pct}%。",
  "walk.tipDistance": "色差需要不超过 {limit}，试试拍{subject}。",
  "walk.tipSample": "可用自己的照片替换示例。",
  "walk.tipOk": "这一色已找到。",
  "walk.viewPhotoAria": "查看完整照片",
  "walk.slotAlt": "第 {n} 格配图",
  "walk.needMore": "还缺 {n} 张照片。",
  "walk.tryShoot": "试试拍{subject}。",
  "walk.statusDemo": "示例预览",
  "walk.statusResonant": "五色共鸣",
  "walk.statusRecord": "寻访记录",
  "walk.goalPlate": "目标时装",
  "walk.tagUpdated": "已更新",
  "walk.tagDemo": "示例",
  "walk.tagRetry": "待补",
  "walk.tileAria": "第 {n} 格 {hex} {tag}",
  "walk.summaryDemo": "示例图 · 已配对",
  "walk.summaryPaired": "已配图",
  "walk.summaryQualified": "达标",
  "walk.startTitle": "从任意一种颜色开始",
  "walk.startBody": "每张照片负责一种颜色。点上方色块，看看可以拍什么。",
  "walk.demoTitle": "示例预览",
  "walk.demoBody": "点选上方照片看全图与色差。添加自己的照片后，示例会自动移除。",
  "walk.resonantBody": "{name} · {title}　五种颜色全部达标。",
  "walk.previewOnly": "当前为配对预览。为这套时装再添加一张能入选的照片，才会记录共鸣。",
  "walk.trayDemo": "示例相册",
  "walk.trayOwn": "本次照片",
  "walk.clearPhotos": "清空照片",
  "walk.removePhotoTitle": "移除第 {n} 张照片",
  "walk.photoAlt": "照片 {n}",
  "archive.title": "干员色库",
  "archive.searchPlaceholder": "搜索干员、编号或时装名",
  "archive.statsAria": "当前色库的相遇进度",
  "archive.statusFilterAria": "按干员相遇状态筛选",
  "archive.filterAll": "全部",
  "archive.filterMet": "已相遇",
  "archive.filterNew": "未相遇",
  "archive.filterFull": "已集齐",
  "archive.filterWalk": "五色共鸣",
  "archive.filterMulti": "多重相遇",
  "archive.clearFilters": "清除筛选",
  "archive.jobFilterAria": "职业筛选",
  "archive.allJobs": "全部职业",
  "archive.statOps": "相遇干员",
  "archive.statSkins": "相遇时装",
  "archive.statWalk": "五色共鸣",
  "archive.badgeMulti": "多重",
  "archive.cardTitle": "查看{name}的全部时装",
  "archive.cardAria": "已相遇 {count} 套，共 {total} 套",
  "archive.countLine": "{edition} · {ops} 位干员 · {skins} 套配色",
  "archive.empty": "没有符合条件的干员。",
  "archive.editionGallery": "干员色库",
  "archive.editionLocal": "本地色库",
  "archive.editionDemo": "演示色库",
  "detail.returnTo": "返回{page}",
  "detail.skinTotal": "已相遇 {count} / {total}",
  "detail.notMetYet": "尚未与这套时装相遇",
  "detail.first": "首次",
  "detail.recent": "最近",
  "detail.multiLogHead": "多重相遇记录（{n} 次）",
  "detail.multiTotal": "（共 {n} 位）",
  "detail.peers": "同行：",
  "detail.morePeers": "另有 {n} 位",
  "detail.accent": "点缀",
  "detail.main": "主色",
  "detail.collapse": "收起",
  "detail.expand": "展开全部",
  "detail.skinsUnit": "{n} 套",
  "detail.paletteTitle": "时装特征色",
  "detail.clickCopyHex": "点击复制 HEX",
  "detail.comparePhoto": "与照片对比",
  "detail.walkWith": "用这套寻色",
  "skin.defaultLine": "默认服装",
  "tier2": "双重相遇",
  "tier3": "三重相遇",
  "tier4": "多重相遇",
  "reveal.firstKicker": "首次相遇",
  "reveal.updatedKicker": "记录更新",
  "reveal.responded": "回应了",
  "reveal.posterWalk": "生成五色明信片",
  "reveal.posterSingle": "生成明信片",
  "reveal.posterOne": "生成单人明信片",
  "reveal.posterMulti": "生成多人明信片",
  "reveal.viewResult": "查看结果",
  "reveal.closeAria": "关闭相遇演出",
  "reveal.totalCount": "共 {n} 位",
  "reveal.multiSub": "不止一位干员回应了你的色彩（新收录 {n} 位）。点立绘分格或左滑可逐位查看单人相遇卡。",
  "reveal.chipNew": "首次",
  "reveal.chipSeen": "已收录",
  "reveal.trackAria": "{tier}滑动卡片",
  "reveal.overviewAria": "{tier}总览",
  "reveal.rosterAria": "共同相遇干员",
  "reveal.dotOverview": "总览页",
  "reveal.dotOp": "查看第 {n} 位干员",
  "reveal.prevAria": "上一页",
  "reveal.nextAria": "下一页",
  "reveal.cellAria": "查看 {name} · {title}",
  "reveal.toastWalk": "五色共鸣已记录",
  "reveal.toastNew": "相遇已记录",
  "reveal.toastUpdated": "相遇记录已更新",
  "reveal.toastMultiNew": "{tier}已记录",
  "reveal.toastMultiUpdated": "{tier} · 记录已更新",
  "poster.modalTitle": "保存明信片",
  "poster.layoutTitle": "明信片排版",
  "poster.layoutBtn": "排版 ›",
  "poster.layoutAuto": "自适应拼图",
  "poster.layoutHero": "突出主图",
  "poster.layoutLong": "大图长卡",
  "poster.multiRow": "并列",
  "poster.multiHero": "主次",
  "poster.multiGrid": "群像",
  "poster.scopeAria": "明信片模式",
  "poster.scopeSingle": "单人明信片",
  "poster.scopeMulti": "多人明信片（最多 6 位）",
  "poster.memberHint": "已选 {cur} / {max} 位（至少 2 位，最多 6 位）",
  "poster.minTwo": "多人明信片至少选择 2 位干员",
  "poster.maxSix": "多人明信片最多选择 6 位干员",
  "poster.headingWalk": "五色寻访　/　{status}",
  "poster.headingMulti": "{tier} · 共 {n} 位",
  "poster.headingPicked": "指定时装",
  "poster.headingRank": "相近干员 · 第 {n} 位",
  "poster.headingBest": "最佳匹配",
  "poster.setHeroPhotoAria": "将第 {n} 张设为主图",
  "poster.setHeroOpAria": "将{name}设为主位",
  "poster.loading": "正在合成配色和照片…",
  "poster.alt": "生成的配色明信片",
  "poster.zoomIn": "放大查看",
  "poster.zoomOut": "查看全卡",
  "poster.zoomInAria": "放大明信片",
  "poster.download": "下载 PNG",
  "poster.share": "分享图片",
  "poster.backWalk": "返回寻访",
  "poster.backMatch": "返回匹配结果",
  "poster.noteMultiHero": "点选干员设为主位，长按可保存。",
  "poster.noteMulti": "共收录 {n} 位干员，轻点放大。",
  "poster.noteSingle": "上排是照片色，下排是目标色。长按可保存。",
  "poster.noteWalkHero": "点选照片设为主图，色条随照片移动。",
  "poster.noteWalkLong": "轻点放大，滑动查看长卡。",
  "poster.noteWalkAuto": "五张完整显示，轻点放大。",
  "poster.shareFallback": "请长按图片保存",
  "poster.fail": "生成失败，请检查图片后重试。",
  "poster.retry": "重新生成",
  "poster.rightsHtml": "《明日方舟》 · {credits}<br>游戏美术 © 上海鹰角网络科技有限公司及相关权利人。仅供个人非商业交流，分享前请确认使用权限。",
  "poster.defaultAlbum": "五色合辑",
  "poster.fileWalk": "五色寻访",
  "poster.canvasWalkHead": "五色寻访    /    COLOR WALK",
  "poster.canvasSingleHead": "拾色相遇    /    COLOR ENCOUNTER",
  "poster.canvasWalkQual": "{status}   /   {n} 色达标",
  "poster.canvasMultiCount": "{caption}  ·  共 {n} 位干员回应",
  "poster.canvasFan": "非官方同人作品  /  非商业",
  "poster.canvasDemo": "演示图形  /  非官方同人作品",
  "poster.canvasGame": "明日方舟  /  ARKNIGHTS",
  "poster.canvasOrig": "原创图形  /  TERRA PALETTE",
  "poster.canvasCopy": "游戏美术 © 上海鹰角网络科技有限公司",
  "poster.canvasCrane": "五色纸鹤由 Terra Palette 绘制",
  "footer.brand": "泰拉拾色",
  "footer.fan": "非官方非商业同人作品",
  "footer.method": "取色算法",
  "footer.sources": "素材来源与版权",
  "footer.copyright": "《明日方舟》游戏美术 © 上海鹰角网络科技有限公司及相关权利人",
  "modal.closeAria": "关闭",
  "modal.sourcesTitle": "素材来源与版权声明",
  "modal.aboutTitle": "关于泰拉拾色",
  "about.ops": "干员数量",
  "about.skins": "立绘配色",
  "about.status": "素材状态",
  "about.statusDemo": "内置演示图形",
  "about.statusMissing": "缺少 {n} 张图片",
  "about.statusOk": "文件齐全",
  "about.version": "数据版本",
  "about.updated": "最近更新",
  "about.unrecorded": "未记录",
  "about.singleRule": "相遇需要自动匹配的第一名满足这些条件：综合差值不超过 {limit}，至少 {need} 种明显不同的主色各占 {area}% 以上且与目标色差不超过 {dist}；若照片包含明显彩色（至少 {hueMin} 种彩色主色），还需至少有 {hueNeed} 种彩色主色与干员特征色属于同一色系。综合差值不超过 {high} 时显示「高度契合」。若其他干员的最优立绘也满足上述全部颜色条件，且与第一名的综合差值相差不超过 {margin}，将触发共同相遇（2 人双重相遇、3 人三重相遇、4 人及以上多重相遇，不限人数，同一浏览器与色库版本下可稳定复现）。",
  "about.s1": "选择、拖入或粘贴照片，点取色点或色块查看和复制 HEX 色值。点照片上方的标题可以编辑。每套配色独立参加匹配，按每位干员的最优结果选前三位。明信片会使用当前选择。",
  "about.s2": "手动对比和示例图不触发相遇。不论结果如何，都可以保存明信片。相遇进度会保存在此浏览器中，可在设置中备份。照片和本次配对画面会随刷新清空。",
  "about.arch": "相遇进度按时装分别记录。遇到任一套时装就算「已相遇」，遇到当前全部时装即「已集齐」。任一套时装达成五色共鸣后，干员卡片上会出现金色标记。打开档案可以查看各套时装的记录。",
  "about.walk1": "在色库选定干员后，从相册选取 5 至 20 张照片。每张照片最多占一格。每张照片需要至少两种明显不同的主色。每格目标色占比至少 {walkArea}%，原始色差不超过 {walkDist}。系统优先让更多格达标，再比较色差与面积。五格全部达标即可相遇并达成「五色共鸣」。换目标仅预览，需要为新目标添加照片，且至少一张新照片入选。配齐五张即可生成明信片，点「排版」可换构图。",
  "about.walk2": "两种模式都检查颜色是否成片出现。主色之间的色差要达到 {sep}，每种有效色在缩略图中至少有 {px} 个像素。",
  "about.algoTitle": "颜色怎样计算",
  "about.algo1": "将照片缩小，在 OKLab 色彩空间用 K-means 聚类提取至多五种主色。圆点标记缩小后的取样位置，边缘圆点会稍向画面内侧移动。",
  "about.algo2": "新版立绘色卡固定五格。根据色块的连片程度、鲜明程度和色差，保留零到两种点缀色，其余留给主色。百分比是各色组在有效取样中的近似占比。旧本地色卡重新取色后可查看标记。",
  "about.algo3": "照片面积按相近颜色在缩略图中占的比例计算。忽略不足 0.5% 的色组。0.5% 到 5% 之间会参考相邻像素，连续的点缀色比零散杂点更容易保留。达到 5% 后按正常权重计算。",
  "about.algo4": "单张照片综合考虑色差、面积、鲜艳程度、色系一致性（彩色照片对纯黑白灰或跨色系配对会有额外扣分）和五种目标色的覆盖情况。五色寻访会比较不同照片组合，每张照片最多使用一次。",
  "about.algo5": "结果只看色彩。光线和构图都会影响排名。当前使用{edition}，共 {ops} 位干员、{skins} 套配色。{tail}",
  "about.algoTailGallery": "色值取自对应版本的立绘。",
  "about.algoTailLocal": "颜色来自本地文件。未提供原图的条目显示五色图形。",
  "about.algoTailDemo": "演示条目采用虚构代号、手工设定的颜色和权重。",
  "about.privacyTitle": "隐私与来源",
  "about.privacyBody": "选择的照片只在当前页面内处理，不上传，也不会在刷新后保留。请及时保存明信片。登录后只同步相遇的干员与时装编号、时间、达标记录和偏好。",
  "sources.p1": "<b>泰拉拾色 · Terra Palette</b> 是玩家制作的免费、非商业同人配色工具，与《明日方舟》官方无隶属或合作关系。",
  "sources.p2": "《明日方舟》相关角色、名称、立绘、头像及其他游戏素材的著作权、商标权等归上海鹰角网络科技有限公司及相应权利人所有。联动内容的权利归各自权利人所有。",
  "sources.h1": "图片与配色",
  "sources.gallery": "本站立绘和头像来自第三方整理的 ArknightsGameResource。预览立绘最长边 720 像素，头像最长边 128 像素。在线版点开大图后按需请求同款高清 PNG，加载失败时保留预览。干员、时装及画师资料参考 ArknightsGameData，多语言译名参考 ArknightsGamedata。配色由本项目从立绘中计算，画师按当前版本标注。",
  "sources.local": "本机色库和图像由使用者提供，请核实具体来源及使用范围。",
  "sources.demo": "此处展示的是虚构示例和手调色卡。",
  "sources.p3": "示例风景和五色纸鹤由本项目绘制。照片权利归拍摄者或相应权利人。明信片仅供个人非商业交流，分享前请确认图片使用权限及照片隐私。",
  "sources.h2": "版权与反馈",
  "sources.p4": "署名、来源链接、公开仓库和程序许可均不授予游戏素材使用权。请勿商用或未经许可提取、打包、再分发。权利人如有异议，请提供具体页面或文件名，我们将核实并及时更正、限制展示或移除。",
  "sources.linkSite": "原作官网",
  "sources.linkTos": "用户协议",
  "sources.linkArt": "美术资源",
  "sources.linkData": "游戏资料",
  "sources.linkCredits": "逐图署名",
  "sources.linkIssues": "版权反馈",
  "prog.unsupported": "文件格式、字段或版本不受支持，进度未改动。",
  "prog.wrongLibrary": "这份备份属于另一套色库，请在对应色库中导入。",
  "prog.overflow": "合并超出存档容量。请先分别导出备份。",
  "prog.noStorage": "浏览器存储不可用",
  "prog.unreadable": "原存档无法读取，已保护原文件。本次进度请导出备份。",
  "prog.storageUnavailable": "存储不可用，本次进度请导出备份。",
  "prog.saveFailed": "本机保存失败，请在关闭前导出备份。",
  "prog.readPaused": "无法读取存档，已暂停写入。",
  "prog.unknownType": "未知相遇类型",
  "acct.title": "设置与账号",
  "acct.closeAria": "关闭设置",
  "acct.joinTip": "登录或注册，跨设备保存进度",
  "acct.closeTipAria": "关闭本次提示",
  "acct.modeCloud": " · 云端账号",
  "acct.modeUnconf": " · 云端未配置",
  "acct.modeLocal": " · 本机账号",
  "acct.guestName": "本机访客",
  "acct.restoringName": "等待恢复账号",
  "acct.statusInspect": "请用原账号登录，登录后自动检查云端存档。",
  "acct.statusGuest": "本机保存 · 登录后可同步到其他设备",
  "acct.statusNoService": "保存在此浏览器 · 当前站点未接入账号服务",
  "acct.statusSyncing": "正在同步…",
  "acct.statusPending": "本机已保存 · 等待同步",
  "acct.statusInspectOk": "云端已确认 · 存档读取正常 ",
  "acct.statusCloudOk": "云端已确认 ",
  "acct.statusLocalOk": "上次同步 ",
  "acct.statusRestoring": "正在恢复账号，仍可使用本机功能…",
  "acct.statusChecking": "正在检查登录状态…",
  "acct.retryReading": "正在读取…",
  "acct.retrySession": "重新检查登录状态",
  "acct.recentEmpty": "用自己的照片完成一次相遇，这里就会留下记录。",
  "acct.titleLogin": "登录",
  "acct.titleRegister": "注册",
  "acct.titleImport": "确认合并",
  "acct.titleLogout": "退出登录",
  "acct.titleErase1": "注销账号（1 / 2）",
  "acct.titleErase2": "确认注销（2 / 2）",
  "acct.titleForgot": "忘记密码",
  "acct.titleReset": "重置密码",
  "acct.titleVerify": "验证邮箱",
  "acct.titleInspect": "云端检查 · 19G.1",
  "acct.syncNow": "立即同步",
  "acct.signOut": "退出登录",
  "acct.mergeGuest": "合并本机游客进度",
  "acct.langHeading": "界面语言",
  "acct.langHint": "仅保存在本机，切换语言不会影响存档与照片。",
  "acct.prefHeading": "相遇偏好",
  "acct.prefPins": "显示照片取色点",
  "acct.prefPinsHelp": "控制拾色相遇照片上的取色标记。",
  "acct.prefEffects": "相遇演出",
  "acct.prefEffectsHelp": "控制相遇时是否弹出展示卡：关闭仅轻提示，首次仅新收录弹出，开启每次相遇都弹出。",
  "acct.backupHeading": "进度备份",
  "acct.backupDesc": "保存当前色库的相遇记录和设置。备份不含照片、标题或登录信息，请妥善保管。",
  "acct.exportBackup": "导出备份",
  "acct.importBackup": "导入备份",
  "acct.pickBackupAria": "选择进度备份",
  "acct.recentHeading": "最近相遇",
  "acct.manageHeading": "账号管理",
  "acct.manageLocalDesc": "如需停用此本机账号，可永久删除本机账号与进度。本机游客存档不受影响。",
  "acct.manageCloudDesc": "如需停用此账号，可永久删除云端进度与登录账号。本机游客存档不受影响。",
  "acct.startErase": "注销账号",
  "acct.username": "用户名",
  "acct.usernamePh": "3–24 位字母、数字、短横线或下划线",
  "acct.password": "密码",
  "acct.newPassLabel": "新密码（至少 15 个字符）",
  "acct.passPh": "15–128 个字符，可用长短语",
  "acct.confirmPass": "确认密码",
  "acct.noRecovery": "请妥善保存密码。当前没有邮箱找回功能。",
  "acct.localSyncNote": "仅向本站同步干员与时装编号、相遇时间、达标记录和设置。游客记录需单独确认合并。登录后会清空页面中的照片和标题，请先保存明信片。",
  "acct.localTestNote": "正在本机测试，请使用专用测试密码。",
  "acct.back": "返回",
  "acct.cancel": "取消",
  "acct.regSubmit": "注册并登录",
  "acct.logoutHeading": "退出当前账号？",
  "acct.logoutDesc": "退出会清空当前页面的照片并返回独立的游客档案。请先保存明信片。",
  "acct.logoutPending": "还有进度未同步。建议返回同步或导出备份后再退出。",
  "acct.confirmExit": "确认退出",
  "acct.eraseWarnTitle": "此操作立即生效且无法恢复",
  "acct.eraseLocalBody": "将永久删除：本机账号 {name} 及其全部同步进度、多重相遇记录和偏好设置。",
  "acct.eraseCloudBody": "将永久删除：云端相遇进度、多重相遇记录、偏好设置以及账号 {name}。",
  "acct.eraseKeep": "不受影响：本机游客存档，以及已下载保存的明信片 PNG。",
  "acct.erasePending": "检测到还有未同步的改动，注销后这些记录将一并清除。建议先导出备份。",
  "acct.eraseStep1Note": "如需保留记录，请先导出 JSON 备份。此步骤仅作确认，尚未删除任何内容。",
  "acct.continueErase": "继续注销",
  "acct.eraseFinalTitle": "最后一步确认",
  "acct.eraseLocalConfirm": "请输入当前密码以永久注销账号 {name}。",
  "acct.eraseCloudConfirm": "请输入当前账号密码以永久注销账号 {name}。忘记密码时，请先退出并重置密码后再注销。",
  "acct.currentPass": "当前密码",
  "acct.currentPassPh": "输入账号密码以确认",
  "acct.backErase": "返回上一步",
  "acct.confirmErase": "永久注销",
  "acct.importHeadingAcct": "合并到账号 {name}",
  "acct.importHeadingGuest": "合并到本机游客",
  "acct.importSummary": "共 {ops} 位干员、{skins} 套时装。新增 {added} 套时装，重复记录自动合并。现有进度会保留。",
  "acct.importUnavailable": "有 {n} 套时装暂不在当前色库内，将保留记录。",
  "acct.importCloudNote": "确认后，这些记录将同步到当前账号。",
  "acct.restorePrefs": "同时采用这份存档的偏好设置",
  "acct.confirmImport": "确认合并",
  "acct.email": "邮箱",
  "acct.otp": "邮箱验证码",
  "acct.resend": "重新发送验证码",
  "acct.forgot": "忘记密码",
  "acct.sendReset": "发送重置码",
  "acct.cloudNote": "账号由本站转交 Neon Auth 验证，进度保存在新加坡测试库。照片留在本机，切换账号前请先保存明信片。",
  "acct.cloudLocalNote": "云端只保存进度和偏好。切换身份会清空页面照片和标题，请先保存明信片。",
  "acct.errPassMin": "请使用至少 15 个字符的密码。",
  "acct.errPassRange": "请使用 15–128 个字符的密码。",
  "acct.errPassMatch": "两次输入的密码不一致。",
  "acct.errCooldown": "请等待 {s} 秒后重发，或检查垃圾邮件。",
  "acct.connecting": "正在连接，请稍候…",
  "acct.connecting12": "正在连接，最多等待 12 秒…",
  "acct.checkEmail": "请查看邮箱，邮件可能延迟。请使用最新验证码。",
  "acct.resetDone": "密码已重置，请重新登录。",
  "acct.unconfirmed": "暂未确认云端进度，请重新检查登录状态。",
  "acct.verifyDone": "验证完成，请登录。",
  "acct.noSession": "会话未建立，请检查浏览器的站点 Cookie 限制。",
  "acct.loggedInMerge": "已登录。可以选择合并游客进度。",
  "acct.loggedInToast": "已登录",
  "acct.identityVerified": "身份已验证。",
  "acct.errOpFail": "操作失败",
  "acct.errServiceDown": "账号服务暂时不可用，请检查连接后重试。",
  "acct.errInput": "请检查输入内容，稍后重试。",
  "acct.errOtp": "验证码错误或已失效，请使用最新验证码。",
  "acct.errVerify": "邮箱还未验证，请使用验证码。",
  "acct.errLogin": "邮箱或密码错误。",
  "acct.errExpired": "会话已失效，请重新登录。",
  "acct.errBusy": "操作过于频繁，请稍后再试。",
  "acct.errCookie": "未能建立会话，请稍后再试。",
  "acct.errAuth": "暂时无法连接账号服务，请稍后重试。",
  "acct.errProgress": "暂时无法读取云端存档，请稍后重试。",
  "acct.errLarge": "存档过大，请先导出备份。",
  "acct.errConflict": "存档信息发生变化，请刷新后重新登录。",
  "acct.errErasePartial": "云端进度已删除，但账号注销未完成，请直接点击「永久注销」重试。",
  "acct.errConnect": "连接未完成，请稍后再试。",
  "acct.errTimeout": "连接超时，可稍后重试。",
  "acct.errOffline": "当前网络无法连接账号服务，可继续本机使用。",
  "acct.toastSaveFail": "未能保存，请在设置中导出备份",
  "acct.toastWriteFail": "未能写入进度，请查看设置",
  "acct.toastSwitched": "账号已更换，请重新选图",
  "acct.statusChangedRefresh": "登录状态已改变，请刷新。",
  "acct.statusChangedRelogin": "登录状态已改变，请重新登录。",
  "acct.staleReply": "响应版本已过期，请重试。",
  "acct.prefConflict": "同一偏好已在另一端修改，已保留云端值",
  "acct.syncPendingPrefix": "有改动待同步。",
  "acct.syncDeferredPrefix": "同步暂缓。",
  "acct.serverOlder": "服务器版本较旧，已保留本机进度，请先导出备份。",
  "acct.noCookie": "未能保持登录，请允许本站 Cookie 后重试。",
  "acct.loginIncomplete": "登录未完成，请检查设置",
  "acct.logoutFail": "尚未退出。",
  "acct.enterPass": "请输入当前密码。",
  "acct.enterAcctPass": "请输入当前账号密码。",
  "acct.erasing": "正在核验密码并注销账号，最多等待 20 秒…",
  "acct.wrongPassErase": "密码错误，账号与进度均未变动，请重新输入。",
  "acct.backupMax": "备份不能超过 2 MB。",
  "acct.badJson": "无法解析 JSON，原进度未变。",
  "acct.mergeDone": "合并完成。",
  "acct.otherTabSwitch": "其他标签页已切换账号，请刷新。",
  "acct.busyRestore": "你正在处理照片。保存明信片后，点重新检查登录状态。",
  "acct.erasedToast": "账号已注销，当前为本机游客模式",
  "acct.revealOff": "关闭",
  "acct.revealFirst": "首次",
  "acct.revealAlways": "开启",
  "acct.prefShowAll": "显示未实装内容（国服进度）",
  "acct.prefShowAllHelp": "包含尚未在当前服务器实装的新干员与新时装（默认隐藏，开启后未实装名称显示原文）。",
  "acct.prefPosterTheme": "默认明信片画风",
  "acct.prefPosterThemeHelp": "打开明信片弹窗时默认套用的画风，制作过程中仍可随时切换。",
  "walk.draftSaved": "已本机暂存 {n} 张 · 刷新不丢失",
  "walk.draftRestored": "已恢复上次寻访进度（{n} 张照片）",
  "walk.draftQuota": "照片较多，仅保留当前会话进度",
  "walk.pocketBtn": "随身色卡",
  "walk.liveBtn": "实时找色",
  "detail.pocketCard": "随身色卡",
  "pocket.modalTitle": "保存随身色卡（9:16）",
  "pocket.styleAria": "随身色卡样式",
  "pocket.styleArt": "立绘随身卡",
  "pocket.styleMinimal": "纯色极简卡",
  "pocket.noteArt": "适配常见 9:16 手机锁屏比例（顶部留出时钟位），存进相册出门随时对照。",
  "pocket.noteMinimal": "纯五色极简壁纸版式，附 HEX、占比与实景拍摄建议。",
  "pocket.canvasHead": "随身色卡  /  POCKET PALETTE",
  "pocket.canvasCue": "寻色参考：{subject}",
  "pocket.fileTag": "随身色卡",
  "pocket.download": "下载 9:16 PNG",
  "pocket.back": "关闭",
  "finder.modalTitle": "户外实时找色",
  "finder.privacy": "镜头画面仅在本机实时取色，不录像、不上传。",
  "finder.starting": "正在请求后置摄像头权限…",
  "finder.denied": "未获得摄像头权限或当前设备无可用镜头，可直接调用系统相机拍照。",
  "finder.liveSample": "准星采样",
  "finder.matchHit": "色差 {d} · 达标 ✓",
  "finder.matchClose": "色差 {d} · 接近",
  "finder.matchFar": "色差 {d} · 偏远",
  "finder.targetHint": "点下方色块可锁定单一目标色，再次点击恢复自动匹配。",
  "finder.lockedSlot": "已锁定第 {n} 格 {hex}",
  "finder.autoSlot": "最接近第 {n} 格 {hex}",
  "finder.snap": "拍下并加入寻访",
  "finder.systemCam": "调用系统相机",
  "finder.added": "已拍下并加入寻访（共 {n} 张）",
  "finder.full": "本次寻访已达 20 张上限，请先清理后再拍。",
  "finder.done": "完成并返回寻访",
  "poster.themeAria": "明信片画风",
  "poster.themeDark": "暗房经典",
  "poster.themeGallery": "美术馆白卡",
  "poster.themeFilm": "留白胶片",
  "poster.metaBtn": "日期与短笺 ›",
  "poster.dateLabel": "日期戳",
  "poster.datePh": "如 2026.12.30",
  "poster.todayBtn": "今日",
  "poster.memoLabel": "地点或短笺",
  "poster.memoPh": "可选，最多 24 字",
  "poster.showHex": "在色条上显示 HEX 色值",
  "poster.clearMeta": "重置",
  "challenge.btn": "配色挑战",
  "challenge.shareTitle": "发起配色挑战",
  "challenge.linkLabel": "专属挑战链接（打开即可挑战同款配色，无需登录）",
  "challenge.copyLink": "复制链接",
  "challenge.shareLink": "分享链接",
  "challenge.copied": "挑战链接已复制，发给朋友一起寻色吧",
  "challenge.copyPrompt": "复制下方挑战链接",
  "challenge.shareWebTitle": "泰拉拾色 · 配色挑战：{name}（{title}）",
  "challenge.shareWebText": "试试在现实生活中拍出 {name}（{title}）的这五种颜色！",
  "challenge.cardAlt": "配色挑战邀请卡",
  "challenge.shareNote": "4:5 竖版挑战邀请卡，适合发评论区、动态或朋友圈；点图可放大。",
  "challenge.downloadCard": "下载邀请卡 PNG",
  "challenge.canvasHead": "配色挑战  /  COLOR CHALLENGE",
  "challenge.canvasCta": "在生活中找齐这五种颜色 · 打开链接接受挑战",
  "challenge.fileTag": "配色挑战",
  "challenge.landingTitle": "收到一份配色挑战",
  "challenge.targetTag": "挑战目标",
  "challenge.landingLead": "有人邀请你在现实生活中拍出 {name}（{title}）的这五种代表色：",
  "challenge.unreleasedNotice": "该时装暂未在当前服务器实装，以下以中文原名展示，仍可直接查看色卡与参与本次挑战。",
  "challenge.acceptSingle": "上传照片，挑战拾色相遇",
  "challenge.acceptWalk": "开始五色寻访",
  "challenge.acceptDetail": "查看干员色卡",
  "challenge.bannerTag": "配色挑战",
  "challenge.bannerReady": "拍一张或选一张照片，看看能不能与 {name}（{title}）拾色相遇！",
  "challenge.bannerWon": "挑战成功！这张照片与 {name}（{title}）达成了拾色相遇！",
  "challenge.bannerTry": "当前照片与 TA 综合差值 {cost}（排第 {rank} 位），再换个角度试试？",
  "challenge.bannerCompare": "对比目标色差",
  "challenge.bannerPick": "选图挑战",
  "studio.modeAria": "明信片模式",
  "studio.modeStandard": "标准排版",
  "studio.modeFreeform": "自由调整",
  "studio.modalTitle": "自由调整明信片",
  "studio.canvasAria": "自由调整明信片画布",
  "studio.dragHint": "直接拖动画面元素即可调整位置，拖右下角圆点可缩放；底部固定保留匹配与版权信息。",
  "studio.ratioTemplate": "画幅与风格模板",
  "studio.ratioAria": "画幅比例",
  "studio.templateAria": "明信片模板",
  "studio.tpl_editorial": "实景杂志",
  "studio.tpl_polaroid": "拍立得",
  "studio.tpl_cinema": "电影胶片",
  "studio.tpl_gallery": "美术馆",
  "studio.layersTitle": "图层与素材",
  "studio.addText": "文字",
  "studio.addSticker": "贴纸",
  "studio.addImage": "贴图",
  "studio.addCoOp": "添加同行干员",
  "studio.layerBg": "背景照片",
  "studio.layerArt": "干员立绘",
  "studio.layerSwatches": "色值色卡",
  "studio.layerNameplate": "干员名牌",
  "studio.layerText": "文字",
  "studio.layerImage": "贴图",
  "studio.hideLayer": "隐藏",
  "studio.showLayer": "显示",
  "studio.deleteLayer": "删除",
  "studio.layerUp": "上移一层",
  "studio.layerDown": "下移一层",
  "studio.bgZoom": "背景缩放",
  "studio.bgDim": "背景压暗",
  "studio.bgBlur": "背景柔焦",
  "studio.scale": "大小",
  "studio.rotate": "旋转",
  "studio.opacity": "不透明度",
  "studio.flipX": "左右翻转",
  "studio.shadow": "投影",
  "studio.sw_row": "横排条",
  "studio.sw_col": "竖排条",
  "studio.sw_dots": "圆点卡",
  "studio.swPair": "照片+干员对比",
  "studio.swOpOnly": "仅干员五色",
  "studio.showHexShort": "显示 HEX",
  "studio.np_glass": "暗色磨砂",
  "studio.np_paper": "浅色纸签",
  "studio.np_bare": "纯字阴影",
  "studio.textPh": "输入想写的文字、地点或日期…",
  "studio.defaultText": "今日拾色",
  "studio.dirH": "横排",
  "studio.dirV": "竖排",
  "studio.stk_frame": "取景框",
  "studio.stk_brand": "拾色徽标",
  "studio.stk_stamp": "日期印章",
  "studio.stk_rhombus": "菱形装饰",
  "studio.stk_tape": "和纸胶带",
  "studio.stk_spark": "星芒光点",
  "studio.imgFrame": "相纸白边",
  "studio.limitText": "最多添加 {n} 段自定义文字",
  "studio.limitSticker": "最多添加 {n} 个矢量贴纸",
  "studio.limitImage": "最多插入 {n} 张本机贴图",
  "studio.exportPng": "导出高清 PNG",
  "studio.exported": "自由明信片已开始下载",
  "studio.reset": "重置构图",
  "studio.fileTag": "自由明信片"
}}

  function normalize(tag){
    if(!tag||typeof tag!=='string')return null
    const raw=tag.trim()
    if(LANGS.includes(raw))return raw
    const low=raw.toLowerCase()
    if(low==='zh-tw'||low==='zh-hk'||low==='zh-mo'||low.startsWith('zh-hant'))return 'zh-TW'
    if(low.startsWith('zh'))return 'zh-CN'
    if(low.startsWith('ja'))return 'ja'
    if(low.startsWith('en'))return 'en'
    return null
  }
  function readSaved(){
    try{return normalize(typeof localStorage!=='undefined'?localStorage.getItem(STORAGE_KEY):null)}catch{return null}
  }
  function readShowAll(){
    try{return typeof localStorage!=='undefined'&&localStorage.getItem(SHOW_ALL_KEY)==='1'}catch{return false}
  }
  function detect(){
    const saved=readSaved()
    if(saved)return saved
    try{
      const list=typeof navigator!=='undefined'?(navigator.languages?.length?navigator.languages:[navigator.language]):[]
      for(const item of list){
        const hit=normalize(item)
        if(hit)return hit
      }
    }catch{}
    return 'zh-CN'
  }

  let lang=detect()
  let showAll=readShowAll()
  const tables={},hiddenOps={},hiddenSkins={},inflight={},listeners=new Set()

  function installPack(target,data){
    tables[target]=data
    if(data&&data.ui){
      if(data.ui.str)STR[target]=data.ui.str
      if(data.ui.hints)HINTS[target]=data.ui.hints
      if(data.ui.samples)SAMPLES[target]=data.ui.samples
      if(data.ui.jobs)JOBS[target]=data.ui.jobs
      if(data.ui.stages)STAGES[target]=data.ui.stages
      if(data.ui.types)SKIN_TYPES[target]=data.ui.types
    }
    hiddenOps[target]=new Set(Array.isArray(data?.unreleasedOps)?data.unreleasedOps:[])
    hiddenSkins[target]=new Set(Array.isArray(data?.unreleasedSkins)?data.unreleasedSkins:[])
  }

  function t(key,vars){
    let s=STR[lang]?.[key]??STR['zh-CN'][key]??key
    if(vars)for(const [k,v] of Object.entries(vars))s=s.replaceAll('{'+k+'}',String(v))
    return s
  }
  function job(cn){return JOBS[lang]?.[cn]??cn}
  function skinType(cn){return SKIN_TYPES[lang]?.[cn]??cn}
  function sampleTitle(id){return SAMPLES[lang]?.[id]??SAMPLES['zh-CN'][id]??id}
  function hintAt(index){
    const row=HINTS[lang]?.[index]??HINTS['zh-CN'][index]
    return {name:row[0],subject:row[1]}
  }
  function opName(o){
    if(!o)return ''
    const oid=o.owner?o.owner.id:o.id
    if(lang==='zh-CN')return o.n
    const tbl=tables[lang]
    if(lang==='en')return tbl?.ops?.[oid]||o.en||o.n
    return tbl?.ops?.[oid]||o.n
  }
  function opSub(o){
    if(!o)return ''
    if(lang!=='en')return o.en
    const shown=opName(o)
    if((o.en||'').toLowerCase()===shown.toLowerCase())return ''
    return o.en
  }
  const CN_LONG_PREFIX=/^(泰拉大陆|泰拉大陸|罗德岛|羅德島|耀骑士|耀騎士|焰狐龙|焰狐龍|历阵锐枪|歷陣銳槍|假日威龙|假日威龍|赤刃明霄|祐天寺|正义|正義)(.+)$/
  function nameParts(text){
    if(!text)return []
    if(/\s/.test(text)){
      const m=/^(.+?)\s+(the\s+.+)$/i.exec(text)
      if(m)return [m[1],...m[2].split(/\s+/).reduce((acc,w)=>{
        if(!acc.length)acc.push(w)
        else if((acc[acc.length-1]+' '+w).length<=13)acc[acc.length-1]+=' '+w
        else acc.push(w)
        return acc
      },[])]
      return text.split(/\s+/).filter(Boolean)
    }
    if(/[·・.]/.test(text)){
      const out=text.split(/(?<=[·・.])/).filter(Boolean)
      if(out.length>1)return out
    }
    const collab=/^([^\x00-\x7F]+[SR])([^\x00-\x7F]+)$/.exec(text)
    if(collab)return [collab[1],collab[2]]
    const jpAlter=/^([\u4e00-\u9fff]{2,4})([\u30a0-\u30ffー\u3040-\u309f]+)$/.exec(text)
    if(jpAlter)return [jpAlter[1],jpAlter[2]]
    const jpKanaKanji=/^([\u30a0-\u30ffー]{2,4})([\u4e00-\u9fff]{2,})$/.exec(text)
    if(jpKanaKanji)return [jpKanaKanji[1],jpKanaKanji[2]]
    if(text.length>=5&&/^[\u4e00-\u9fff]+$/.test(text)){
      const p=CN_LONG_PREFIX.exec(text)
      if(p)return [p[1],p[2]]
      return [text.slice(0,2),text.slice(2)]
    }
    return [text]
  }
  function nameScale(text){
    if(!text)return ''
    const parts=nameParts(text)
    const isAscii=/^[\x00-\x7F\u00C0-\u024F]+$/.test(text)
    const maxChunk=Math.max(...parts.map(s=>s.length))
    if(isAscii)return text.length>=17||maxChunk>=12?'xlong':text.length>=10?'long':''
    if(maxChunk>=8||text.length>=9)return 'xlong'
    if(text.length>=5)return 'long'
    return ''
  }
  function nameHtml(text,escapeFn){
    const parts=nameParts(text)
    if(parts.length<=1)return escapeFn(text)
    const sep=/\s/.test(text)?' ':'<wbr>'
    return parts.map(p=>`<span class="nw">${escapeFn(p)}</span>`).join(sep)
  }
  function skinTitle(v){
    if(!v)return ''
    if(lang==='zh-CN')return v.title
    if(v.type!=='时装'&&STAGES[lang]?.[v.title])return STAGES[lang][v.title]
    const hit=tables[lang]?.skins?.[v.key]
    if(hit&&hit[0])return hit[0]
    return v.title
  }
  function skinLine(v){
    if(!v)return ''
    if(lang==='zh-CN')return v.line
    if(v.line==='默认服装')return t('skin.defaultLine')
    const hit=tables[lang]?.skins?.[v.key]
    if(hit&&hit[1])return hit[1]
    return v.line
  }
  function hasServerFilter(){
    if(lang==='zh-CN')return false
    return Boolean((hiddenOps[lang]?.size||0)+(hiddenSkins[lang]?.size||0))
  }
  function isOpHidden(oid){
    if(lang==='zh-CN'||showAll)return false
    return Boolean(hiddenOps[lang]?.has(oid))
  }
  function isSkinHidden(v){
    if(!v||lang==='zh-CN'||showAll)return false
    const oid=v.owner?v.owner.id:v.id
    if(oid&&hiddenOps[lang]?.has(oid))return true
    return Boolean(hiddenSkins[lang]?.has(v.key))
  }
  function setShowAllContent(on){
    const next=Boolean(on)
    if(next===showAll)return showAll
    showAll=next
    try{
      if(typeof localStorage!=='undefined'){
        if(showAll)localStorage.setItem(SHOW_ALL_KEY,'1')
        else localStorage.removeItem(SHOW_ALL_KEY)
      }
    }catch{}
    notify()
    return showAll
  }
  function date(ts,full=false){
    const loc=META[lang].dateLocale
    return full
      ?new Date(ts).toLocaleDateString(loc,{year:'numeric',month:'2-digit',day:'2-digit'})
      :new Date(ts).toLocaleDateString(loc)
  }
  function time(ts){return new Date(ts).toLocaleTimeString(META[lang].dateLocale)}
  function fontSans(){return META[lang].sans}
  function canFetchNames(){
    if(typeof fetch!=='function'||typeof location==='undefined'||location.protocol==='file:')return false
    const hasArk=typeof ARCHIVE_INFO!=='undefined'&&ARCHIVE_INFO&&ARCHIVE_INFO.collection==='arknights'
    const isLocal=typeof LOCAL_MODE!=='undefined'&&LOCAL_MODE
    return Boolean(hasArk||isLocal)
  }
  async function loadNames(target=lang){
    if(target==='zh-CN'||!LANGS.includes(target))return null
    if(Object.prototype.hasOwnProperty.call(tables,target))return tables[target]
    if(!canFetchNames())return null
    if(inflight[target])return inflight[target]
    const req=(async()=>{
      try{
        const res=await fetch('i18n/'+target+'.json',{cache:'default'})
        if(!res.ok){tables[target]=null;return null}
        const data=await res.json()
        if(data&&data.lang===target&&data.ops&&data.skins){
          installPack(target,data)
          if(lang===target){applyDOM();notify()}
          return data
        }
        tables[target]=null
        return null
      }catch{
        return null
      }finally{delete inflight[target]}
    })()
    inflight[target]=req
    return req
  }
  function applyDOM(root){
    if(typeof document==='undefined')return
    const scope=root||document
    if(document.documentElement)document.documentElement.lang=META[lang].htmlLang
    if('title' in document)document.title=t('doc.title')
    for(const el of scope.querySelectorAll?.('[data-i18n]')||[])el.textContent=t(el.dataset.i18n)
    for(const el of scope.querySelectorAll?.('[data-i18n-aria]')||[])el.setAttribute('aria-label',t(el.dataset.i18nAria))
    for(const el of scope.querySelectorAll?.('[data-i18n-title]')||[])el.setAttribute('title',t(el.dataset.i18nTitle))
    for(const el of scope.querySelectorAll?.('[data-i18n-placeholder]')||[])el.setAttribute('placeholder',t(el.dataset.i18nPlaceholder))
    const codeEl=document.getElementById?.('langCode')
    if(codeEl)codeEl.textContent=META[lang].code
  }
  function notify(){for(const fn of listeners)try{fn(lang)}catch{}}
  function setLang(next){
    const resolved=normalize(next)
    if(!resolved)return lang
    const changed=resolved!==lang
    lang=resolved
    try{if(typeof localStorage!=='undefined')localStorage.setItem(STORAGE_KEY,lang)}catch{}
    applyDOM()
    if(changed)notify()
    if(lang!=='zh-CN')loadNames(lang)
    return lang
  }
  function onChange(fn){listeners.add(fn);return ()=>listeners.delete(fn)}
  function ready(){
    applyDOM()
    if(lang!=='zh-CN')loadNames(lang)
  }
  return {
    LANGS,META,STR,HINTS,SAMPLES,JOBS,STAGES,SKIN_TYPES,
    get lang(){return lang},
    get showAllContent(){return showAll},
    t,job,skinType,sampleTitle,hintAt,opName,opSub,nameParts,nameScale,nameHtml,skinTitle,skinLine,
    hasServerFilter,isOpHidden,isSkinHidden,setShowAllContent,installPack,
    date,time,fontSans,setLang,loadNames,applyDOM,onChange,ready,normalize
  }
})()
if(typeof module==='object')module.exports=I18n
