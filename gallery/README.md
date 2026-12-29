# 泰拉拾色 · 素材来源与版权

[返回项目](../README.md) · [逐图画师署名](ILLUSTRATORS.md) · [逐文件校验清单](files.json) · [版权反馈](https://github.com/terra-palette/terra-palette.github.io/issues)

泰拉拾色是玩家制作的免费、非商业同人工具，与《明日方舟》官方无隶属、合作或代言关系。游戏角色、立绘、头像、名称和标识等权利归上海鹰角网络科技有限公司及相应权利人所有。联动素材的权利归各自权利人所有。

## 收录范围

本版采用 2026 年 12 月 30 日整理的项目色库。收录范围以随包清单为准，仓库未包含游戏安装包、原尺寸图集、音频、动画或完整游戏数据表。

| 内容 | 数量与处理 | 来源 |
| --- | --- | --- |
| [干员立绘](art/) | 1,395 张静态 WebP。沿用项目原有的透明留白裁剪和等比缩放版本，最长边 720 像素 | 第三方整理的 [ArknightsGameResource](https://github.com/yuanyan3060/ArknightsGameResource) 的 `skin/` |
| [干员头像](faces/) | 441 张 WebP，最长边 128 像素。每位干员共用一张 | 同一资源库的 `avatar/` |
| [干员、职业、时装和画师](catalog.json) | 441 位干员。立绘条目中的 `by` 保存版本对应的署名，多人合作保留联合署名 | 第三方整理的 [ArknightsGameData](https://github.com/Kengxxiao/ArknightsGameData) 中的 `character_table.json`、`skin_table.json`、`char_patch_table.json` 等 |
| [多语言按需语言包](i18n/) | `en.json`、`ja.json`、`zh-TW.json` 三份按需 JSON（合并界面译文、干员/时装译名与各服未实装列表），仅在切换到对应语言时单次加载；默认按对应服务器进度隐藏未实装内容，可在设置中手动开启查看全部并回退显示原名 | 界面译文来自 `tools/i18n_ui.json`；干员/时装译名与实装进度同步自第三方整理的 [ArknightsGamedata](https://github.com/ArknightsAssets/ArknightsGamedata/tree/e8da5de2b4534c13faa4f69a8785fc62ad2dfda9)（固定提交 `e8da5de2b453`）中的 `en`、`jp`、`tw` 服 `character_table.json` 与 `skin_table.json` |
| 特征配色 | 每套立绘五个色值及权重，存放在 `p` 字段。`accents` 标记其中零到两个点缀色的位置，从 0 开始计数 | 泰拉拾色按对应图片自行采样计算。结果会受裁切和取色逻辑影响，仅供配色参考 |
| 示例及照片 | 示例风景与五色纸鹤由项目绘制。玩家照片在浏览器本机处理 | 玩家照片权利归拍摄者或相应权利人所有 |

## 怎样核对具体立绘

1. 在[逐图署名表](ILLUSTRATORS.md)中搜索干员、时装或画师。点击文件链接可核对本版实际使用的图像。头像按干员对应，未将立绘作者推定为头像作者。
2. [色库](catalog.json)的 `id` 对应 `faces/<id>.webp`，每套立绘的 `key` 对应 `art/<key>.webp`。导入工具通过 `charId` 归属干员，匹配 `portraitId` 和 `illustId`。上游立绘文件名一般为 `skin/<portraitId>b.png`，特别版用 `_spb.png`。本地键名将 `#` 换为 `-`、`+` 换为 `plus`，特别版保留 `_sp`。
3. [校验清单](files.json)记录本版文件字节数、SHA-256 和 Git 对象标识，图片另含尺寸。所有 WebP 均沿用项目已有文件及其内嵌来源。网站在干员详情、配色结果和明信片中按所选版本展示署名。分享前请核对所选版本、画师及照片内容。

开发期间核对过[数据表目录](https://github.com/Kengxxiao/ArknightsGameData/tree/9aeb1e8b025ba6719a299dd915161b92a989af3e/zh_CN/gamedata/excel)（Change 130334，VersionControl 80.2.0）和[资源版本](https://github.com/yuanyan3060/ArknightsGameResource/blob/37fea2c1be8dc6a6d0fbcccd2bc955e8f2871fa4/version)（`26-12-04-09-48-45-58069949`）。这些引用记录当时核对的目录和版本。现有记录无法证明各张图片最初下载时的确切上游提交，文件摘要只校验本版 WebP。

## 在线高清查看

在线版通过本站接口按当前立绘的键名读取 [ArknightsGameResource 的固定版本](https://github.com/yuanyan3060/ArknightsGameResource/tree/c4da6dc25f41158f05d0163a23526b82de092c50/skin)。本版 1,395 个键均在该版本的文件目录中有对应项。目录核对不保证每张图片随时可用。上述逐文件清单只覆盖仓库内的资源，高清 PNG 不随仓库分发。高清图与预览共享当前时装的画师署名。详情见[部署说明](../guide/PAGES.md)。

## 使用范围与纠错

游戏美术 © 上海鹰角网络科技有限公司及相关权利人。[图片来源仓库的声明](https://github.com/yuanyan3060/ArknightsGameResource#声明)将静态资源的用途限定为学习和交流，并将版权归于《明日方舟》及鹰角网络。该仓库的代码许可证不能作为游戏图片的再分发许可。本项目不主张对游戏素材享有著作权，不能代表权利人授予使用、修改或再分发许可。署名、非商业性质和仓库公开可见性均不能代替许可。项目代码许可不涵盖游戏素材。请勿未经许可将其用于商业用途、提取、打包或另行分发。

明信片供个人非商业交流。请在分享前核实相关图片的使用范围，保留作品名、画师及权利声明，注意照片隐私。另见[《明日方舟》官网](https://ak.hypergryph.com/)、[用户协议](https://user.hypergryph.com/protocol/plain/ak/service)与[项目许可说明](../guide/LICENSE.md)。

如发现署名错误、来源有误或需要限制展示、移除内容，请通过[项目反馈入口](https://github.com/terra-palette/terra-palette.github.io/issues)提供具体页面、干员及版本名或文件路径。我们将核实并及时更正、限制展示或移除。请勿公开身份证件或私人联系信息。
