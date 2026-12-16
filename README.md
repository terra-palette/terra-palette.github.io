![Terra Palette · 泰拉拾色](guide/banner.svg)

[English](README.en.md) · [Windows 上手指南](guide/WINDOWS.md) · [本地色库](guide/ASSETS.md) · [更新与恢复](guide/UPDATES.md) · [更新记录](CHANGELOG.md)

# Terra Palette · 泰拉拾色

一张傍晚拍的车窗照，最像哪位干员的哪套配色？也可以反过来，带着一套喜欢的颜色出门，用五张照片把它拼回来。

泰拉拾色是受《明日方舟》启发的非官方摄影配色工具。你可以在浏览器里从照片提取颜色，找出相近的配色，再将照片与色卡做成明信片。

**v0.2.0-beta.2 本地候选** · [项目仓库](https://github.com/terra-palette/terra-palette.github.io) · 网站预留地址 `https://terra-palette.github.io/`（尚未上线）

## 先试一次

Windows 安装 Python 3.11 或以上版本后，解压项目，双击 `Start-Windows.cmd`。预览只用 Python 标准库。要忽略本地色库、直接体验演示，可在项目根目录运行以下命令。

```powershell
py -3 tools/preview.py --demo
```

macOS 或 Linux 使用 `python3 tools/preview.py --demo`。浏览器会打开本机地址，按 Ctrl+C 可停止预览。

1. **照片匹配**　选一张示例图或自己的照片。程序在 OKLab 空间提取至多五种代表色，综合色差、面积和鲜艳程度，列出三个不同条目的最佳版本。点「对比色差」查看颜色对应关系。
2. **干员色库**　搜索「汐灯」，切换「蓝港」和「日落码头」。每套配色独立参与匹配，署名随版本切换。
3. **五色寻访**　点「用这套寻色」，使用示例相册或选择 5–20 张照片。程序为五个目标色各选一张不同的照片，让总色差尽可能小。
4. **明信片**　添加标题，将单张照片或五色合辑连同配色、署名导出为 PNG。刷新前请先保存。

## DEMO 与 LOCAL

| 模式 | 使用的内容 | 如何启动 |
| --- | --- | --- |
| **DEMO** | 8 个虚构条目、16 套手调配色、5 幅原创 SVG 风景和五色纸鹤 | 直接运行仓库副本，或加 `--demo` 强制使用内置示例 |
| **LOCAL** | 自备的 `Terra-Palette-local.json` 和可选的 `local-assets/` WebP 图片，缺图时显示纸鹤 | 将文件放在项目根目录，重启预览，不加 `--demo` |

仓库不附带游戏立绘、头像或完整游戏色库。需要维护自备素材时，先阅读[格式说明](guide/ASSETS.md)，再双击 `Update-Assets.cmd`。选择 **3** 从有权使用的目录导入，核对预演后输入 `YES` 才会写入。选择 **6** 校验，**7** 恢复备份。更新工具在项目虚拟环境中使用 Pillow，自动取色建议使用 Node.js 24。详见[更新与恢复](guide/UPDATES.md)。

## 照片与隐私

浏览器通过本地文件对象读取照片，在 Canvas 中缩放、取色和绘制明信片。应用没有照片上传接口或第三方分析。导出的 PNG 包含所选照片和标题，请在保存、分享或提交问题前检查画面内容。

可选的在线更新检查只读取公开元数据，不自动下载游戏美术。每日启动检查默认关闭。未来通过 GitHub Pages 访问演示时，托管方会出于安全目的[记录访问者的 IP 地址](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)。

## 维护与发布

`docs/` 是独立静态站点，入口为 [index.html](docs/index.html)。[取色算法](docs/colors.js)由网页和本地取色工具共用。[预览服务器](tools/preview.py)仅监听本机，在内存中加载 LOCAL 数据。静态托管只提供 DEMO。

维护者请按 [Windows 指南](guide/WINDOWS.md)核对 Git 暂存区和运行测试。[自动检查](.github/workflows/check.yml)使用只读权限，不部署网站。请勿把本地素材、照片、备份或导出的私人明信片放入 `docs/` 或提交到 Git。

## 素材与许可

本项目为非商业同人创作，与游戏官方无隶属关系。代码暂未指定开源许可证。游戏数据、美术和用户照片归各自权利人所有。游戏素材的公开使用许可仍在咨询中，署名不代表授权。详见[署名与使用边界](guide/ATTRIBUTION.md)和[许可说明](guide/LICENSE.md)。
