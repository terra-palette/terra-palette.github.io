![Terra Palette · 泰拉拾色](guide/banner.svg)

[English](README.en.md) · [Windows 上手指南](guide/WINDOWS.md) · [本地色库](guide/ASSETS.md) · [增量更新与恢复](guide/UPDATES.md) · [更新记录](CHANGELOG.md)

# Terra Palette · 泰拉拾色

本地候选版本 **v0.2.0-beta.1**

一张傍晚拍的车窗照，最像哪位干员的哪套配色？也可以反过来，带着一套喜欢的颜色出门，用五张照片把它拼回来。

这个受《明日方舟》启发的非官方同人项目在浏览器中取色、匹配和生成明信片。仓库内置 **8 个虚构条目、16 套配色和 5 幅矢量风景图**。每套配色都能生成一只五色纸鹤。仓库不附带游戏立绘、头像或完整游戏色库。

## 先试一次

Windows 安装 Python 3 后，双击 `Start-Windows.cmd`。也可以在项目根目录运行以下命令。

```powershell
py -3 tools/preview.py --demo
```

macOS 或 Linux 使用 `python3 tools/preview.py --demo`。不需要安装第三方 Python 包。浏览器会打开本机地址。按 Ctrl+C 可关闭预览。

1. 在「照片匹配」中选择一张示例图或自己的照片。点击「对比色差」，看看照片颜色如何对应目标色。
2. 打开「干员色库」，搜索「汐灯」，切换「蓝港」与「日落码头」。同一条目下的每个版本都能独立匹配。
3. 选「用这套寻色」，用示例相册或自己的 5–20 张照片完成「五色寻访」。每张照片最多占一个色位。
4. 给照片起个标题，生成 PNG 明信片。刷新前记得保存。

## 本地素材更新

双击 `Update-Assets.cmd`，选 **1** 检查上游版本和变动，选 **3** 从有权使用的本地目录导入。工具先预演，确认后只处理新增、变化或受损的文件。选 **6** 校验，选 **7** 恢复上次备份。每日启动检查可在 **8** 开启，默认关闭。在线检查只读取公开元数据，不自动下载游戏图片。

更新工具使用 Python 3.11+ 和项目独立的 Pillow 环境，取色使用 Node.js 24。普通预览沿用原启动方式。详见[初次更新指南](guide/UPDATES.md)。

## 工作原理

- 照片最长边缩小到 144 像素采样，用 OKLab 空间的 K-means 提取至多五个代表色。照片不足五种颜色时仍能计算。
- 单张匹配结合色差、色块占比和鲜艳程度。每个条目只保留得分最好的版本参与前三名展示。色差越小，配色越接近。
- 五色寻访先算每张照片到五个目标色的最小色差，再用动态规划在不重复照片的前提下最小化总色差。
- 照片由本机浏览器处理。应用没有照片上传接口、第三方分析或云端相册。分享明信片时，导出的 PNG 会包含所选照片和标题。

## 项目结构

| 位置 | 作用 |
| --- | --- |
| `docs/index.html`、`style.css` | 页面结构与响应式布局 |
| `docs/colors.js` | 取色、配色匹配和五色分配 |
| `docs/app.js`、`poster.js` | 页面交互和 Canvas 明信片 |
| `docs/catalog.js`、`emblems.js`、`examples/` | 演示数据、纸鹤图形及示例风景 |
| `tools/preview.py` | 仅监听本机的预览服务器，可挂载本地数据 |
| `tools/update_assets.py`、`asset_sources.py`、`asset_store.py` | 更新菜单、来源映射、差异校验、备份与恢复 |
| `tools/build_palettes.cjs` | 复用网页算法为透明立绘生成配色 |
| `tools/check_repo.py` | 检查即将提交的文件、演示色库和忽略规则 |
| `.github/workflows/check.yml` | 自动检查项目，不会自行开启网站发布 |

## 开发与检查

使用 Git、Python 3 和 Node.js 24，在根目录运行以下命令。第一条需要已经暂存文件或从 Git 仓库克隆。仅使用网页无需 Node.js。

```powershell
py -3 tools/check_repo.py
py -3 tools/test_preview.py
node tools/check.cjs
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe tools/test_updates.py
```

新增文件时先确认其用途和分享范围，再更新 `tools/check_repo.py` 中的文件清单。准备部署时，静态站点目录是 `docs/`。本地 JSON 和 WebP 文件不会由静态托管代码加载。

## 素材与许可

匹配结果、寻访目标、放大图和两种明信片都使用当前版本的画师署名。演示模式与缺图时显示原创纸鹤。请先阅读[署名与使用边界](guide/ATTRIBUTION.md)，分享前确认照片、第三方数据和美术资源的使用范围。

本项目与游戏官方无关联。原作名称及相关美术归相应权利人。本地数据和图片由使用者另行提供。[数据格式与素材说明](guide/ASSETS.md)列出了可选文件及来源说明。当前未指定开源许可证，详见[许可说明](guide/LICENSE.md)。
