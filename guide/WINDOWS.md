# Windows 使用与维护

## 在线体验

[打开泰拉拾色](https://terra-palette.pages.dev/)。无需安装或注册即可体验干员色库。照片在浏览器中处理。需要跨设备同步时，在同一网页打开「设置与账号」登录。重要进度可导出 JSON。

旧书签 `#single` 会跳转到拾色相遇。网址不含照片或相遇结果，分享结果请导出明信片。使用自己的色库或离线预览时，再按下文在本机运行。

## 在本机试用账号

双击 `Start-Account.cmd`，从设置注册一个独立的本机用户名账号，用另一个浏览器登录并同步。账号服务默认使用固定端口 8742，普通预览使用 8741。两个入口的游客数据各自独立，可导出后合并。本机用户名不能登录公网账号版。详见[账号与备份](ACCOUNTS.md)。维护者也可以使用 `Start-Cloud.cmd` 验证 [Node 方案](CLOUD.md)，未配置时仅启用游客模式。

## 在本机预览

1. 从[组织仓库](https://github.com/terra-palette/terra-palette.github.io)的 **Code → Download ZIP** 下载并完整解压到可写目录。已有项目副本可直接使用。
2. 安装 [Python](https://www.python.org/downloads/windows/) 3.11 或更高版本。双击与 `README.md` 同级的 `Start-Windows.cmd`。普通预览无需 Git、Node.js 或 Pillow。
3. 保持命令窗口打开。浏览器会访问固定端口 8741 上的 `http://127.0.0.1`。如果浏览器没有自动打开，复制窗口里带端口的完整地址。用示例照片试一次匹配，再搜索「阿米娅」并切换时装。
4. 保存好明信片，回到命令窗口按 Ctrl+C 停止服务。建议使用近期版本的 Chrome 或 Edge。系统分享不可用时可下载 PNG。

**GALLERY** 表示加载了仓库内的干员色库，可用 `py -3 tools/preview.py --gallery` 指定。**DEMO** 表示正在使用原创演示内容。**LOCAL** 表示已加载项目根目录下的 `Terra-Palette-local.json`。有权使用的图片可放在同级 `local-assets/` 中。更换素材后重启预览。正常使用不需要修改 `docs/`。

在有本地色库的电脑上，可在项目根目录打开 PowerShell，强制查看仓库演示。

```powershell
py -3 tools/preview.py --demo
```

需要导入或修复素材时，先把色库和图片独立备份到仓库外，关闭预览，按[更新与恢复指南](UPDATES.md)运行 `Update-Assets.cmd`。更新工具要求 Python 3.11+，取色建议使用 Node.js 24。请勿向他人提供预览端口、个人照片或本地资料包。

## 维护现有仓库

以下步骤仅供维护者使用。已有 Git 副本直接在根目录检查状态。首次获取代码时，可在父目录运行 `git clone https://github.com/terra-palette/terra-palette.github.io.git`，然后进入克隆目录。无需重新初始化仓库或创建新的远端。

```powershell
git status --short --branch
git remote -v
git branch -vv
```

核对 `origin` 指向 `terra-palette/terra-palette.github.io`。遇到 403 或找不到仓库，先确认当前账号的访问权限。不要把令牌放在仓库地址中。

### 修改与检查

使用独立分支。安装 Git、Python 3.11+ 和 Node.js 24。在项目根目录使用项目虚拟环境执行以下检查。已有可用的 `.venv` 时跳过第一行。

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install --only-binary=:all: -r requirements.txt
.\.venv\Scripts\python.exe -m pip check
.\.venv\Scripts\python.exe tools/update_assets.py --check-deps
.\.venv\Scripts\python.exe -m compileall -q tools
.\.venv\Scripts\python.exe tools/test_preview.py
.\.venv\Scripts\python.exe tools/test_accounts.py
.\.venv\Scripts\python.exe tools/test_updates.py
Get-ChildItem docs/*.js, tools/*.cjs | ForEach-Object { node --check $_.FullName }
node tools/check.cjs
git diff --check
```

只暂存已核实用途的具体文件。逐项检查将要提交的内容，特别留意图片、私有色库、原始数据表、报告、密钥和备份。

```powershell
git diff --cached --stat
git diff --cached --check
.\.venv\Scripts\python.exe tools/check_repo.py
```

检查器核对 Git 索引中的白名单、素材清单、演示数据和当前忽略规则。若出现 `STOP`，先定位异常路径。新增公开文件须先核实内容和权利，再按需更新允许清单。检查器不会审查历史提交及作者信息。若私人文件已进入历史，请先暂停发布并单独评估。

### 更新文档截图

首页横幅采用项目 Logo。README 的三张功能截图取自带立绘的网页构建，使用内置风景、诗怀雅「富贵荣华」和阿米娅「近卫 · 精英二」。更新截图时请核对画师、来源与使用范围，避免带入私人照片、浏览器账号和本地路径。保留相应文件名，每张不超过 256 KiB。可用以下命令计算新图的 SHA-256。

```powershell
Get-FileHash -Algorithm SHA256 -Path .\guide\screens\gallery-*.jpg
```

只在人工复核后，将相应摘要的小写值写入 [check_repo.py](../tools/check_repo.py) 的 `README_SCREENSHOTS`。逐个暂存改动并重新运行检查。请保留其他图片的忽略规则。

## 维护线上网站

GitHub Pages 继续使用 `main` 下的 `/docs`，旧书签会直接前往 Cloudflare Pages。仓库 About 和分享链接统一使用 [terra-palette.pages.dev](https://terra-palette.pages.dev/)。本机入口由 `docs/preview.html` 提供。

1. 修改共享源码后，按[网页构建与部署指南](PAGES.md)运行离线测试。`docs/index.html` 是独立的跳转页，请保留它。
2. 在 GitHub Actions 检查 **Project checks**。`verify` 验证应用，`Publish the account site` 只在满足发布条件时更新 Cloudflare。单独的 **pages build and deployment** 只负责 GitHub Pages。
3. 在未登录窗口打开旧书签和正式站点，确认地址栏显示正确域名，能用内置风景图制作明信片。点「设置与账号」可打开邮箱登录界面。
