![Terra Palette · 泰拉拾色](guide/banner.svg)

[English](README.en.md) · [Windows 上手指南](guide/WINDOWS.md) · [本地色库](guide/ASSETS.md) · [更新与恢复](guide/UPDATES.md) · [更新记录](CHANGELOG.md)

# Terra Palette · 泰拉拾色

**[在线体验原创演示版](https://terra-palette.github.io/)** · [干员色库](https://terra-palette.github.io/#archive) · [五色寻访](https://terra-palette.github.io/#walk) · `v0.3.0-beta.3`

傍晚的沿海列车，最像哪位干员的哪套配色？也可以反过来，带着喜欢的五种颜色出门，用五张照片把它们找回来。

泰拉拾色是受《明日方舟》启发的非官方摄影配色工具。打开网页就能用内置风景图制作明信片，无需安装软件。在线版使用 **8 个虚构角色、16 套手调配色和 5 幅原创风景**，用五色纸鹤展示每套配色。网站和仓库均不包含游戏立绘、头像或完整游戏色库。

![照片匹配示例。左侧是落日下的沿海列车，右侧是岩帆「赤陶」的五色纸鹤和对应色卡](guide/screens/demo-match.jpg)

*截图取自早期演示。原「照片匹配」现名「拾色相遇」，取色和配对结果可能有所变化。*

## 用示例图做一张明信片

1. 打开[拾色相遇](https://terra-palette.github.io/#encounter)，选「落日 · 沿海列车」。点「对比色差」查看每对颜色的差值，点色块可以复制 HEX 色值。想保留这张图，点「生成明信片」。
2. 在「干员色库」搜索「汐灯」，从「蓝港」切换到[「日落码头」](https://terra-palette.github.io/#op/demo_01_1)。观察纸鹤和下方的五种特征色如何变化。
3. 点「用这套寻色」。五色寻访会把示例相册里的五张图各用一次。圆点标出照片中的取色位置，色条显示目标色。
4. 点「添加标题」，再点「生成五色明信片」并下载 PNG。想换成自己的照片，可以一次选 5–20 张。刷新前记得保存。

| 汐灯 · 日落码头 | 五色寻访 · 配对结果 |
| --- | --- |
| ![汐灯的两个版本，以及日落码头的五种特征色和占比](guide/screens/demo-palette.jpg) | ![五张风景图分别与日落码头的五种颜色配对，每格下方显示色差](guide/screens/demo-walk.jpg) |

## 配色怎样匹配

拾色相遇将照片缩小，在 OKLab 空间提取至多五种代表色。系统忽略不足 0.5% 的色组，对 5% 以下的点缀色还会参考相邻像素和面积。排名综合考虑色差、面积、鲜艳程度和五种目标色的覆盖情况，展示前三位干员各自最接近的版本。

**相遇**只看自己选入的照片和自动匹配的第一名。综合差值要不超过 10，还要有至少三种明显不同的主色分别接近各自的目标色。每种主色至少占 3%，对应色差不超过 12。达标后，综合差值不超过 7 会显示「高度契合」。点「对比色差」可以查看原因。旧书签 `#single` 会自动切换到 `#encounter`。

**五色共鸣**需要五张不同的照片。先选目标，再添加照片。每张至少有两种可区分的主色，每格目标色至少占 4%，色差不超过 8。系统优先让更多格达标，再比较色差和面积。五格全部达标即可共鸣。换目标只预览，新加入的照片至少有一张入选才会产生新的共鸣。

两种模式都会检查小色块的连续性。有效色在分析缩略图中至少占 4 个像素，主色间的色差至少为 5。达成记录和偏好保存在当前浏览器，刷新会清空照片。内置示例和手动对比不会触发相遇。即使没有达标，也能照常保存单图或已经配齐五张的明信片。

## 保存进度

另有独立的[云端账号测试入口](guide/CLOUD.md)。双击 `Start-Cloud.cmd`，未配置时仅使用游客模式。邮箱注册、找回密码和云端进度需先在自己的测试环境完成配置。

在设置中查看已相遇的干员与版本，导出或合并 JSON 备份。GitHub Pages 保留游客模式。若要本机测试用户名、密码和跨浏览器同步，请双击 `Start-Account.cmd`，默认仅展示原创 DEMO。两个浏览器访问同一服务即可验收。公网账号服务尚未上线。详见[账号和备份指南](guide/ACCOUNTS.md)。

## 在本机运行

只想试用时，打开[在线演示](https://terra-palette.github.io/)即可。需要使用自备色库或离线预览时，下载[项目仓库](https://github.com/terra-palette/terra-palette.github.io)并解压，安装 Python 3.11 或更高版本。预览只用 Python 标准库。

在 Windows 上双击 `Start-Windows.cmd`。如需暂时忽略自备色库，在项目根目录运行以下命令。

```powershell
py -3 tools/preview.py --demo
```

macOS 或 Linux 使用 `python3 tools/preview.py --demo`。浏览器会打开本机地址，在终端按 Ctrl+C 可停止预览。

| 模式 | 内容 | 入口 |
| --- | --- | --- |
| **DEMO** | 原创风景、虚构角色和五色纸鹤 | 在线演示，或在本机加 `--demo` 启动 |
| **LOCAL** | 自备的 `Terra-Palette-local.json` 和可选的 `local-assets/` WebP 图片，缺图时显示纸鹤 | 把文件放在项目根目录，重启本机预览，不加 `--demo` |

维护自备素材前，先阅读[格式说明](guide/ASSETS.md)。双击 `Update-Assets.cmd`，选择 **3** 从有权使用的目录导入，核对预演后输入 `YES` 才会写入。选择 **6** 校验，**7** 恢复备份。更新工具在项目虚拟环境中使用 Pillow，自动取色建议使用 Node.js 24。详见[更新与恢复](guide/UPDATES.md)。

## 照片与隐私

照片的缩放、取色和明信片绘制都在浏览器中完成。应用没有照片上传接口或第三方分析。导出的 PNG 包含所选照片和标题，请在分享或提交问题前检查画面内容。

访问在线演示时，GitHub Pages 会出于安全目的[记录访问者的 IP 地址](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)。本机更新工具的可选在线检查只读取公开元数据，不自动下载游戏美术。每日检查默认关闭。

## 维护与发布

GitHub Pages 从 `main` 分支的 `/docs` 目录提供 DEMO，入口为 [index.html](docs/index.html)。网页和本地取色工具共用[取色算法](docs/colors.js)。[预览服务器](tools/preview.py)仅监听本机，在内存中加载 LOCAL 数据。

维护者请按 [Windows 指南](guide/WINDOWS.md)核对 Git 暂存区和运行测试。[项目检查](.github/workflows/check.yml)使用只读权限，不负责部署。请勿把本地素材、私人照片、备份或个人明信片放入 `docs/` 或提交到 Git。

## 素材与许可

本项目为非商业同人创作，与游戏官方无隶属关系。代码暂未指定开源许可证。游戏数据、美术和用户照片归各自权利人所有。游戏素材的公开使用许可仍在咨询中，署名不代表授权。详见[署名与使用边界](guide/ATTRIBUTION.md)和[许可说明](guide/LICENSE.md)。
