# Windows 使用与维护

## 在线体验

[游客版](https://terra-palette.github.io/)无需登录。[账号版 Beta](https://terra-palette.pages.dev/)支持邮箱登录和跨设备同步。两站均使用原创演示色库，无需安装 Python。照片在浏览器中处理，账号版登录后会联网同步进度与偏好。两站游客存档独立，跨站转移请用同色库 JSON 备份。

旧书签 `#single` 会跳转到拾色相遇。网址不含照片或相遇结果，分享结果请导出明信片。使用自己的色库或离线预览时，再按下文在本机运行。

## 在本机试用账号

双击 `Start-Account.cmd`，从设置注册一个独立的本机用户名账号，用另一个浏览器登录并同步。账号服务默认使用固定端口 8742，普通预览使用 8741。两个入口的游客数据各自独立，可导出后合并。本机用户名不能登录公网账号版。详见[账号与备份](ACCOUNTS.md)。维护者也可以使用 `Start-Cloud.cmd` 验证 [Node 方案](CLOUD.md)，未配置时仅启用游客模式。

## 在本机预览

1. 从[组织仓库](https://github.com/terra-palette/terra-palette.github.io)的 **Code → Download ZIP** 下载并完整解压到可写目录。已有项目副本可直接使用。
2. 安装 [Python](https://www.python.org/downloads/windows/) 3.11 或更高版本。双击与 `README.md` 同级的 `Start-Windows.cmd`。普通预览无需 Git、Node.js 或 Pillow。
3. 保持命令窗口打开。浏览器会访问固定端口 8741 上的 `http://127.0.0.1`。如果浏览器没有自动打开，复制窗口里带端口的完整地址。用示例照片试一次匹配，再搜索「汐灯」并切换版本。
4. 保存好明信片，回到命令窗口按 Ctrl+C 停止服务。建议使用近期版本的 Chrome 或 Edge。系统分享不可用时可下载 PNG。

**DEMO** 表示正在使用原创演示内容。**LOCAL** 表示已加载项目根目录下的 `Terra-Palette-local.json`。有权使用的图片可放在同级 `local-assets/` 中。更换素材后重启预览。正常使用不需要修改 `docs/`。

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

检查器核对 Git 索引中的白名单、演示数据和当前忽略规则。若出现 `STOP`，先定位异常路径。新增公开文件须先核实内容和权利，再按需更新允许清单。检查器不会审查历史提交及作者信息。若私人文件已进入历史，请先暂停发布并单独评估。

### 更新文档截图

README 里的三张图来自在线 DEMO，只含内置风景、纸鹤和虚构角色。更换时先核对画面和元数据，避免带入个人照片、浏览器账号、游戏美术或本地路径。沿用 `guide/screens/` 中对应的文件名，用以下命令计算新图的 SHA-256。

```powershell
Get-FileHash -Algorithm SHA256 -Path .\guide\screens\demo-*.jpg
```

只在人工复核后，将相应摘要的小写值写入 [check_repo.py](../tools/check_repo.py) 的 `DEMO_SCREENSHOTS`。逐个暂存改动并重新运行检查。请保留其他图片的忽略规则。

## GitHub Pages 维护

[在线演示](https://terra-palette.github.io/)使用组织根地址。发布源为 `main` 分支的 `/docs`，仓库的 **Settings → Pages → Build and deployment** 中对应 **Deploy from a branch**。日常更新无需重新启用 Pages。

1. 本机服务使用 `docs/preview.html`。修改共享网页源码后，按[网页构建指南](PAGES.md)运行 `node cloud/pages/build.cjs --write-guest` 和 `node cloud/pages/build.cjs --check`，检查生成的 `docs/index.html`、`docs/.nojekyll`、脚本、样式、Logo 和示例图。只在发布目录中保留原创 DEMO。文档截图放在 `guide/screens/`，无需复制到 `docs/`。
2. 合并网页修改后，在 **Actions** 核对 Pages 部署结果。项目自身的 **Project checks** 只做检查。若部署异常，先核对[发布源设置](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。
3. 用未登录窗口打开首页，在干员色库切换到汐灯「日落码头」，刷新后确认版本正确。用内置风景试一次拾色相遇和五色寻访，检查两种 PNG 导出以及手机布局。

静态站点不运行 Python，不能读取维护者电脑上的 LOCAL 色库。其他独立托管的版本也不会随仓库自动同步。若将来计划展示游戏美术，须先明确获准范围、署名和明信片分享条件，再单独准备可发布的静态资源。
