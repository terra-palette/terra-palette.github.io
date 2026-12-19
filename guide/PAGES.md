# 泰拉拾色 · 网页入口与离线构建

| 入口 | 存档位置 | 维护方式 |
| --- | --- | --- |
| [GitHub Pages 游客版](https://terra-palette.github.io/) | 当前设备与浏览器 | 静态首页 `docs/index.html`，不接收密码。仅在主动检查连接或打开账号版时访问账号站 |
| [Cloudflare Pages 账号版](https://terra-palette.pages.dev/) | 游客保存在本机。登录后可同步演示色库进度和设置 | 首页与同源 `/tp/v2/` 由同一发布包提供。只把经过复核的五个文件部署到账号站 |
| [Windows 本机预览](WINDOWS.md) | 取决于预览模式 | Python 预览、本机用户名账号和 [Node 云端预览](CLOUD.md) 使用独立模板 `docs/preview.html`。本地素材不进构建 |

两个网址各有自己的游客存档。若要迁移，先在原站导出 JSON，再到目标站选择同一色库。如需同步，请先登录并核对目标账号，导入并核对预览后合并。网站不会在两个网址之间自动搬运游客记录。不想带入游客偏好时保持该选项关闭。所选照片只在浏览器中处理，备份不含照片、标题和登录凭据。换号前请先保存明信片。

## 从源码构建

在项目根目录使用 Node.js 24 和项目锁定的 pnpm。只安装一次依赖。仓库内的检查不需要正式账号、云数据库或本地色库。

```powershell
pnpm --dir cloud install --frozen-lockfile --ignore-scripts
node cloud/pages/build.cjs --check
node cloud/pages/test-db.mjs
node cloud/pages/test-guest.mjs
node cloud/pages/test-reveal.mjs
node cloud/pages/test-archive.mjs
```

- 修改模板、示例、取色逻辑、样式或账号界面后，执行 `node cloud/pages/build.cjs --write-guest`，再运行上述检查，审阅并提交更新后的 `docs/index.html`。勿手改该生成文件，内联脚本和内容安全策略里的哈希必须匹配。
- `--check` 校验静态首页，并在 `dist/pages/` 生成 `github/` 和 `offline-worker/`。后者含无效示例域名，仅用于本机验证，不能上线。浏览器测试默认使用 Chrome，也可设置 `CHROMIUM_PATH`。数据库测试只使用临时 PGlite，`exchange.sql` 含占位来源，严禁直接在线执行。
- `docs/account.js` 服务本机预览，`cloud/pages/guest.js` 服务 GitHub，`cloud/pages/account.js` 服务线上账号。后两者共享 `docs/` 内的进度、取色、匹配与明信片逻辑。不要把账号版首页复制到 GitHub。

## 账号版维护

线上同源 Worker 向 Neon Auth 验证身份，存档请求走同分支的 Neon Data API 和 `tp19_book`。原 `/tp/session` 与 `/tp/sync` 暂留给旧网页。发布后通过普通首页登录，不需要带检查参数。诊断时可用 `/?check=19G1`。出现“云端已确认”说明最近一次读取或同步得到云端确认，涉及写入还需复核另一独立会话读回的进度。

维护者在仓库外保存仅含 `service`（兼容旧接口的服务来源）和 `authOrigin`（认证来源）两个 HTTPS 地址的 JSON。不要填入密码、数据库连接串、会话或私钥。确认当前账号站域名、对应分支及来源，再构建。在 PowerShell 中将 `$targetFile` 设为该文件的完整路径。以下命令只写本机文件，不发布。

```powershell
node cloud/pages/build.cjs --check "--target=$targetFile"
```

只核对 `dist/pages/cloudflare/` 中的 `index.html`、`_worker.js`、`_headers`、`_routes.json` 和 `robots.txt`。发布前确认目录无额外文件、无本地素材、无密钥，记录 SHA-256。GitHub 仓库的变更不会自动更新手动上传的 Cloudflare 项目。若账号服务暂时不可用，先保留本机数据、导出备份，恢复后再同步。切忌用清空存储或重建数据库排错。
