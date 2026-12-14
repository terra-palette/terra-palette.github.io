# Terra Palette · 第一次把项目放到 GitHub

**v0.2.0-beta.1 本地使用**　平时双击 `Start-Windows.cmd`。如需核对色库、导入或恢复，双击 `Update-Assets.cmd`，参阅[素材更新指南](UPDATES.md)。在已有 Git 仓库中使用这些功能无需重新初始化仓库或发布网站。

适用于 Windows 11、VS Code 和 PowerShell。第一次建议先把第 1 到 6 步做完，得到一份有提交记录、会自动检查的私有仓库。想让朋友点开网址体验时，再看第 8 步。

| 你正在做什么 | 结果在哪里 | 其他人能看到吗 |
| --- | --- | --- |
| 打开本地预览 | 自己的浏览器 | 只有本机 |
| `git commit` 保存一个版本 | 电脑里的 Git 仓库 | 只有本机 |
| `git push` 推送到 Private 仓库 | GitHub | 仅有仓库访问权限的人 |
| 另外启用 GitHub Pages | 独立网站 | 通常任何拿到网址的人都可访问 |

**每次只运行一个代码块。** 看到红色报错、目录不对或检查显示 STOP 就暂停，按照最后的排错表处理。不要把密码、验证码、访问令牌发给任何人。

## 1　解压并看见网页

1. 在 Windows 资源管理器中右键 ZIP，选「全部解压」，目标可以选 `D:\Projects`。包里已经有 `Terra-Palette` 文件夹。
2. 找到能同时看见 `README.md`、`Start-Windows.cmd`、`docs` 和 `tools` 的那一层。这一层就是**项目根目录**。不要在 ZIP 窗口里直接运行程序。
3. 双击 `Start-Windows.cmd`。出现 `DEMO` 后，默认浏览器应打开本机网址。若未自动打开，复制命令窗口给出的完整网址。端口每次可能不同。
4. 点击「干员色库」，应该看到 **8 位干员 · 16 套配色**。搜索「汐灯」，切换「蓝港」和「日落码头」，然后点「用这套寻色」和「生成五色明信片」。
5. 测完回到命令窗口按 Ctrl+C，也可以直接关闭该窗口。本地网址随之失效。

**可选的本地色库。** 如果另外拿到了 `Terra-Palette-local.json`，把它放在 `Start-Windows.cmd` 旁边，重新双击启动。这个项目版本配套的本地数据为 **441 位干员、1,392 套配色**。试着搜索「阿米娅」。没有原始立绘时会显示按该版本五种特征色绘制的纸鹤。完整网站上的游戏图片没有装入 GitHub 项目包。素材格式详见项目里的 `guide/ASSETS.md`。

## 2　把 VS Code 的终端开在正确位置

打开 VS Code，点「文件 → 打开文件夹」，选择上面确认的项目根目录。再点「终端 → 新建终端」，确认右侧终端类型是 PowerShell。

```powershell
Get-Location
Test-Path .\tools\preview.py
Test-Path .\.github\workflows\check.yml
git --version
py -3 --version
```

**成功标志**是路径最后一段为 `Terra-Palette`，两行 `True`，随后显示 Git 和 Python 3 的版本。路径不对就重新打开文件夹。Git 已安装的话不用重装。

- 如果没有 `py`，试一次 `python --version`。能显示 Python 3 时，下面所有 `py -3` 都可以替换为 `python`。
- 如果两种都没装好，可分别从 [Git for Windows](https://git-scm.com/download/win) 或 [Python for Windows](https://www.python.org/downloads/windows/) 安装所缺的软件，然后完全退出并重新打开 VS Code。
- 至此无需 Node.js、npm 或任何 Python 第三方包。

## 3　让 Git 开始记录这个项目

这个 ZIP 没有附带别人的 Git 历史。第一次操作前，在根目录运行下面的命令确认它没有放在另一个仓库里。

```powershell
git rev-parse --show-toplevel
```

第一次看到 `fatal: not a git repository` 是预期结果，可以继续。若它打印出上级文件夹路径，请将项目移到独立文件夹后重新打开。若已经显示本项目根目录，表示这里已经初始化过，跳过下一条初始化命令。

```powershell
git init -b main
```

这一步创建本地仓库并将主分支命名为 `main`。然后打开 [GitHub 邮箱设置](https://github.com/settings/emails)，建议开启隐藏个人邮箱，复制 GitHub 在页面显示的完整 `noreply` 地址。不要根据用户名猜地址。

```powershell
$author = Read-Host "Commit name (GitHub username)"
$address = Read-Host "Commit email (GitHub noreply email)"
git config --local user.name "$author"
git config --local user.email "$address"
git config --local --get user.name
git config --local --get user.email
```

前两行执行时会让你分别输入署名和邮箱，输入后回车。可逐行执行。最后两行应打印你刚才填写的内容。它们只影响本项目，日后公开仓库时别人能看到提交时使用的署名和邮箱。这里没有登录 GitHub。

## 4　检查要上传的文件，保存第一个版本

`git add` 把选择的文件放入暂存区，即下一次准备保存的文件清单。只选下面列出的项目文件，保留私有扩展数据在本机。

```powershell
git add -- .github .gitattributes .gitignore README.md README.en.md CHANGELOG.md Start-Windows.cmd Update-Assets.cmd requirements.txt docs guide tools
git status --short
py -3 tools/check_repo.py
git diff --cached --stat
```

如果清单较长，终端底部出现 `(END)` 时按 `q` 返回。检查这三点。

- `A` 表示新加入的文件。应看到 `docs/index.html`、`docs/catalog.js`、`.github/workflows/check.yml` 等。
- 脚本应打印 `PASS`。清单里不应该有私人照片、游戏图片、`Terra-Palette-local.json`、`local-assets/`、密码或令牌。
- 如果装了本地 JSON，可以再执行 `git check-ignore -v Terra-Palette-local.json`。打印出对应的忽略规则说明该文件被排除。忽略规则不会清除已经进入提交历史的内容。

确认无误再运行下面三行。

```powershell
git commit -m "feat: introduce Terra Palette photo matching and color walk"
git log -1 --oneline
git status
```

**成功标志**是看到一行短编号加提交说明，最后出现 `nothing to commit, working tree clean`。此时所有提交仍在电脑里。

## 5　在 GitHub 上创建空的私有仓库

登录 GitHub 后打开 [新建仓库](https://github.com/new)。检查 Owner 是自己的账号，再按下表填写。

| 网页中的选项 | 建议值 |
| --- | --- |
| Repository name | `Terra-Palette` |
| Description | `用照片匹配干员配色，收集五种颜色，生成一张旅行明信片。` |
| Visibility | **Private** |
| Add README | 关闭 |
| Add .gitignore | No .gitignore |
| Add license | No license |

点击 **Create repository**。空仓库页面的 Quick setup 区域选 **HTTPS**，复制以 `https://github.com/` 开头、以 `/Terra-Palette.git` 结尾的完整地址。这个地址只用于连接仓库。

## 6　推送到你刚创建的仓库

回到 VS Code 的 PowerShell，先运行第一行，粘贴刚才复制的地址并回车，再运行后两行。

```powershell
$repoUrl = Read-Host "Paste the GitHub HTTPS repository URL"
git remote add origin "$repoUrl"
git remote -v
```

确认显示的两个地址都指向自己的账号和 `Terra-Palette`。`origin` 是给这个 GitHub 仓库起的本地简称。

```powershell
git push -u origin main
```

若 Git Credential Manager 打开网页，核对账号后按提示登录并授权。启用了双重验证就完成验证。不需要把登录信息写进代码。第一次的 `-u` 建立分支关联，后续一般只用 `git push`。

**验收**

1. 刷新仓库网页，仓库名旁应有 **Private**，首页能看到 `docs`、`tools`、README 封面与说明。
2. 检查仓库根目录里没有本地色库。点 **Actions → Project checks**，等待结果。绿色对勾说明这次检查通过。若账号尚未启用 Actions，先查看仓库的 Actions 设置和提示。
3. 在终端运行 `git status -sb`。预期看到 `## main...origin/main`，没有待提交的文件。
4. 到这一步，GitHub 项目化就完成了。现有网站保持原状。如果现在只想备份代码，可以先停在这里。

## 7　下一次改动怎样保存

例如修改了首页标题，先用 `py -3 tools/preview.py --demo` 预览，确认后按 Ctrl+C 停止。回到终端，只暂存这次真正修改的文件。

```powershell
git status --short
git diff -- docs/index.html
git add -- docs/index.html
py -3 tools/check_repo.py
git diff --cached --stat
```

确认通过，再提交和推送。提交说明换成这次实际做的事。

```powershell
git commit -m "docs: update the home page title"
git push
```

如果添加了新文件，检查脚本可能提示 `Unreviewed path`。确认该文件确实适合放入仓库后，将相对路径加到 `tools/check_repo.py` 的清单里，重新暂存并检查。需要跑完整测试时，Python 部分用 `py -3 tools/test_preview.py`，若已安装 Node.js 24，可另跑 `node tools/check.cjs`。

## 8　以后再决定是否让朋友直接访问

**仓库网址用于看代码，网页网址用于体验。** 首次私有推送不会开放网页，也不会更新原有网站。

如果打算发布演示版，可在检查全部提交记录、个人邮箱、素材和许可后，决定是否公开仓库。GitHub Free 的 Pages 适用于公开仓库。支持私有仓库部署的付费方案也要单独确认网站可见性。不要为了试按钮直接改成 Public。

准备好了再操作。仓库中点 **Settings → Pages → Build and deployment**，把 **Source** 设为 **Deploy from a branch**，选 **main** 和 **/docs**，点击 **Save**。部署完成后在 Pages 设置页复制实际网址，通常形如 `https://你的用户名.github.io/Terra-Palette/`。以后向该分支推送网页改动会触发重新发布。

这一网址提供 **8 个演示条目**。本机加载的 441 位干员、私人图片和 Python 覆盖功能都不会一起发布。如果想让朋友体验带立绘的原版，请单独管理原站的分享权限，并先核实素材使用范围。

## 遇到问题

| 看到的提示 | 怎么处理 |
| --- | --- |
| `py` 或 `git` 找不到 | 回到第 2 步检查安装，再重开 VS Code |
| 登录后仍是 `Repository not found` 或 `403` | 用 `git remote -v` 对照仓库 HTTPS 地址，检查当前账号是否有写权限 |
| `remote origin already exists` | 执行 `git remote -v`。地址正确就跳过添加。核对后确实不对，重新读取 `$repoUrl` 并执行 `git remote set-url origin "$repoUrl"` |
| `src refspec main does not match any` | 用 `git branch --show-current` 和 `git log -1` 查看主分支名以及是否完成首次提交 |
| `rejected` 或 `non-fast-forward` | 远端可能已经有提交。先执行 `git fetch origin` 和 `git log --oneline --all --graph -10` 对照历史，保留两边内容，避免强制推送 |
| 提示工作流写入权限不足 | 检查用于登录的凭据是否允许写入该仓库的工作流，再通过 GitHub 官方登录方式重新授权。不要把令牌嵌进远程地址 |
| `STOP` 或意外暂存私人文件 | 尚未首次提交时可用 `git rm --cached -- "文件名"` 取消跟踪，保留本机副本，再重新检查。若已提交先别推送，检查所有相关历史 |
| 一直显示 DEMO | 核对 JSON 文件名、扩展名和所在文件夹。双击启动，不要加 `--demo`。替换数据后要重启本地预览 |

## 官方参考

[首次推送已有项目](https://docs.github.com/zh/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github) · [设置提交邮箱](https://docs.github.com/zh/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address) · [Git 登录凭据](https://docs.github.com/en/get-started/git-basics/caching-your-github-credentials-in-git) · [忽略文件](https://docs.github.com/zh/get-started/git-basics/ignoring-files) · [Pages 发布目录](https://docs.github.com/zh/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
