# 色库与素材

## 两种运行方式

| | 仓库演示 | 本地扩展 |
| --- | --- | --- |
| 启动方式 | `py -3 tools/preview.py --demo` | 把 `Terra-Palette-local.json` 放在根目录，双击 `Start-Windows.cmd` |
| 使用的数据 | `docs/catalog.js` 中的虚构示例 | 你提供的 JSON，可选 WebP |
| 缺图时 | 自动绘制纸鹤 | 自动绘制纸鹤 |
| 发布到 GitHub Pages | 可以用 `docs/` | Python 本地覆盖功能不会部署到 Pages |

放在根目录指文件与 `README.md`、`Start-Windows.cmd` 同级。不需要替换任何 JS 文件。打开命令窗口看到 `LOCAL` 表示加载了本地色库，看到 `DEMO` 表示使用内置数据。更换文件后请关闭预览并重新启动。若下载器加了 `(1)` 或 `.txt` 后缀，先改回规定文件名。

### 只在本机使用自己的图像

如果已有允许使用的图像，把每位干员的头像放到 `local-assets/faces/<id>.webp`，把对应版本的插图放到 `local-assets/art/<key>.webp`。例如下面条目的图像文件名是 `local-assets/faces/sample_01.webp` 和 `local-assets/art/sample_01_day.webp`。文件需要是真正的 WebP 图片。示例代号仅用于说明格式。

预览程序启动时读取色库并检查同名图片，随后将数据放在内存中供浏览器请求。没有图片时继续使用纸鹤，匹配计算使用预先记录的颜色和权重。替换图片不会自动重新取色。请只载入可信内容，并确认图像与署名相符。

## 格式示例

```json
{
  "format": "terra-palette-1",
  "featured": ["样本"],
  "operators": [
    {
      "id": "sample_01",
      "n": "样本",
      "en": "Sample",
      "no": "TP01",
      "job": "先锋",
      "skins": [
        {
          "key": "sample_01_day",
          "title": "白昼",
          "type": "初始",
          "line": "原色",
          "by": "作者名",
          "p": [["#1A253D",0.25],["#25547C",0.24],["#319DB8",0.22],["#75E5E5",0.17],["#FFE7A2",0.12]]
        }
      ]
    }
  ]
}
```

`id` 和 `key` 各自唯一，只允许英文字母、数字、连字符和下划线。每个版本的 `p` 为五个 HEX 颜色及权重，权重合计为 1，容许小数舍入误差。可在版本上单独提供 `job`。`featured` 只影响排序及默认目标。

## 来源与边界

每套立绘独立填写 `by`。多人协作时在同一字符串中保留全部名字与原顺序。缺失或留空时显示「画师未标注」。缺图时显示纸鹤及其来源。详见[署名说明](ATTRIBUTION.md)。

- 仓库演示色由项目手工设定，示例场景和纸鹤由 SVG 绘制。虚构条目不代表游戏内容。
- 原同人项目的本地色库取样参考 [ArknightsGameData](https://github.com/Kengxxiao/ArknightsGameData) 和 [ArknightsGameResource](https://github.com/yuanyan3060/ArknightsGameResource)。其中的名称、著录信息和画师署名用于对应版本。配色由项目计算，不能当作官方标准色。
- 这些链接只说明来源。公开仓库前应单独核对可以分发哪些内容，尤其是立绘、头像、摄影作品和第三方数据。不要直接把私人色库、用户照片或导出的私人明信片放进仓库。
- 本地预览只监听本机。加载后，本机能访问预览地址的程序可以读取当前色库。请勿将预览端口转发到公网。
