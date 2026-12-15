# Windows 使用与维护

## 体验项目

1. 从[组织仓库](https://github.com/terra-palette/terra-palette.github.io)的 **Code → Download ZIP** 下载并完整解压到可写目录。仓库公开前需要访问权限。已有项目副本可直接使用。
2. 安装 [Python](https://www.python.org/downloads/windows/) 3.11 或更高版本。双击与 `README.md` 同级的 `Start-Windows.cmd`。普通预览无需 Git、Node.js 或 Pillow。
3. 保持命令窗口打开。浏览器会访问随机端口上的 `http://127.0.0.1`。如果浏览器没有自动打开，复制窗口里带端口的完整地址。用示例照片试一次匹配，再搜索「汐灯」并切换版本。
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

## GitHub Pages 发布准备

预留站点为 `https://terra-palette.github.io/`，目前尚未上线。它是组织根站点，网址无需追加项目目录。仓库公开和启用 Pages 是两项独立操作。

1. 发布前核对 `main` 上的 `docs/index.html`、`docs/.nojekyll`、脚本、样式、Logo 和示例图。只保留原创 DEMO。确认组织允许使用 Pages，维护者已批准此次发布。
2. 到正式发布时，在仓库 **Settings → Pages → Build and deployment** 选择 **Deploy from a branch**，分支选 `main`，目录选 `/docs`。参阅 [GitHub Pages 发布源说明](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)。
3. 发布成功后，检查根地址和 `/#op/demo_01_1` 直接访问及刷新，验证示例图、照片匹配、五色寻访、两类 PNG 和移动端布局。核实网址可用后再更新中英文 README 的网站入口。

静态站点不运行 Python，不能读取维护者电脑上的 LOCAL 色库。其他独立托管的版本也不会随仓库自动同步。若将来计划展示游戏美术，须先明确获准范围、署名和明信片分享条件，再单独准备可发布的静态资源。
