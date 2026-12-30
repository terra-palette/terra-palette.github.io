# 泰拉拾色 · 网页入口与部署

[打开泰拉拾色](https://terra-palette.pages.dev/)即可试用。注册和登录都在这里进行。这个入口同时提供游客存档与邮箱同步。使用网站无需配置 GitHub、Cloudflare 或 Neon。

## 入口与数据

| 地址或文件 | 用途 |
| --- | --- |
| `terra-palette.pages.dev` | 在线应用和同源 `/tp/*` 接口。账号与此前的 Cloudflare 站点相同 |
| `terra-palette.github.io` | 旧书签通过 `docs/index.html` 前往在线应用。禁用脚本时提供手动链接，应用本身需要 JavaScript |
| `docs/preview.html` | Python 和 Node 本机预览的模板。完整本机功能请通过启动脚本打开 |

旧入口只保留 `#encounter`、`#walk`、`#archive`、`#op/char_…`（或 `#op/demo_01_1`）及 `#challenge/char_…`（或 `#challenge/demo_01_1`）形式的路由位置。`#single` 会换成 `#encounter`。其余片段与查询参数不会转发。跳转页不读取或删除本机游客数据。旧域名的未同步进度不会自动带到新网站。已有 JSON 可在相同色库导入。新网站内，登录后可选择合并当前浏览器的游客记录。

GitHub Pages 继续使用 **Deploy from a branch → main → /docs**。保留 `docs/.nojekyll`。仓库 About 的 Website 和对外分享地址统一使用 Cloudflare 网址。GitHub Pages 部署成功只表示旧入口更新成功。

## 高清立绘接口

在线构建将已校验清单中的立绘键写入 Worker。查看大图时，浏览器从同源 `/tp/art/v1/<key>.png` 请求该版本。Worker 只接受清单内的 GET 请求，不允许查询参数、指定上游网址或上游跳转。它只向[固定的素材目录](https://github.com/yuanyan3060/ArknightsGameResource/tree/c4da6dc25f41158f05d0163a23526b82de092c50/skin)请求对应文件，不转发访问者的 Cookie、认证头或照片。图片可在浏览器与边缘缓存 7 天。加载失败时保留预览。此路径沿用现有路由，访问会产生 Worker 请求和网络流量，无需新增密钥。

更新图源先核对特别版、含 + 和 # 的名称及画师，再同步调整 Worker 中的 hdRevision、前后端接口版本、测试和来源说明，避免复用旧缓存。本地 Python 预览不请求高清图。发布后在正式站选择吉星「幻梦奇境」，点开立绘检查是否显示 1845 × 2135，测试拖动、复位和返回。

## 本机验证

在干净的项目根目录运行。需要 Node.js 24 的近期版本、pnpm 11.25.0 和 Chrome。其他 Chromium 浏览器可通过环境变量 `CHROMIUM_PATH` 指定可执行文件。测试使用原创 DEMO、随库立绘、临时浏览器和模拟服务。

```powershell
pnpm --dir cloud install --frozen-lockfile --ignore-scripts
node cloud/pages/build.cjs --check
node cloud/test.js
node cloud/pages/test-db.mjs
node cloud/pages/test-release.mjs
node cloud/pages/test-entry.mjs
node cloud/pages/test-guest.mjs
node cloud/pages/test-reveal.mjs
node cloud/pages/test-archive.mjs
node cloud/pages/test-gallery.mjs
node cloud/pages/test-erase.mjs
node cloud/pages/test-quota.mjs
node cloud/pages/test-multi.mjs
node cloud/pages/test-i18n.mjs
node cloud/pages/test-outdoor.mjs
node cloud/pages/test-step28.mjs
node cloud/pages/test-studio.mjs
node tools/simulate_encounters.mjs --smoke
```

`--check` 在 `dist/pages/offline-worker/` 生成虚构示例，在 `dist/pages/offline-gallery/` 生成带立绘的离线构建。两者都使用无效测试地址。它仅供离线验证，不能上传。不要用构建结果覆盖 `docs/index.html`。本机服务使用 `docs/account.js`，线上应用使用 `cloud/pages/account.js`，共享取色、相遇、档案和明信片逻辑。Git 暂存检查与 Python 回归见 [Windows 指南](WINDOWS.md)。

直接从磁盘打开 `docs/index.html`，点击「打开本机预览」可离线试用 DEMO。为避免浏览器限制本地画布读取，预览页内嵌了五幅原创风景与 Logo。修改这些 SVG 后，运行 `node cloud/pages/build.cjs --refresh-preview`，再运行 `--check` 并核对 `docs/preview.html` 的差异。这个刷新命令只更新预览页。自备色库仍需通过本机服务加载。

## 首次启用自动部署

沿用 Cloudflare Pages 中的 `terra-palette` Direct Upload 项目。实际生产分支从 Cloudflare API 读取。GitHub 侧仅接受此组织仓库当前的 `main`。其他维护者如需独立部署，请先审阅站点白名单、Worker 来源校验和认证配置。

1. 核对生产站可用，记录 Cloudflare **Deployments** 中上一次可用的生产部署。确认仓库 **Settings → Secrets and variables → Actions → Variables** 中的 `TP_AUTO_DEPLOY` 尚未开启。合并后可先让 GitHub Pages 保持跳转到现有可用版本。
2. 为部署单独创建 [Cloudflare API Token](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/)，权限选 **Account → Cloudflare Pages → Edit**，资源只选现有项目所属账户。此权限作用于该账户的 Pages 项目，妥善保管。不要用 Global API Key。
3. 在该仓库的 **Settings → Secrets and variables → Actions → Secrets** 添加下表三项 [repository secrets](https://docs.github.com/en/actions/how-to/write-workflows/choose-what-workflows-do/use-secrets)（原 `TP_SERVICE_ORIGIN` 兼容旧代理已于 `v1.0.0` 退役，不再需要，部署升级后可安全清理）。每项单独填写，勿提交到 Git、聊天、Issue 或 Actions 输入框。

| 名称 | 值 |
| --- | --- |
| `CLOUDFLARE_ACCOUNT_ID` | 项目所属账户的 32 位十六进制 Account ID |
| `CLOUDFLARE_API_TOKEN` | 上一步为部署创建的 Token |
| `TP_AUTH_ORIGIN` | Neon Auth 的 HTTPS 来源（仅协议与主机名，无路径和结尾斜杠） |

`TP_AUTH_ORIGIN` 只包含协议和主机名。去掉路径和结尾斜杠，不能包含密码、端口、数据库连接串或密钥。线上 Worker 由认证来源自动推导同一分支的 Data API 地址。此次不改数据库、认证分支、存档表或登录白名单。不要使用其他分支的地址来替代缺失配置。

4. 在 **Actions → Project checks → Run workflow** 选择 `main`，勾选发布后运行。默认不勾选时只测试。`verify` 通过后才会执行 **Publish the account site**。这次操作会真的更新生产站。
5. 检查已发布提交、网页内容、`/tp/ready`。确认线上能打开「设置与账号」、试用示例图。首次配置或变更账号接口后，使用自己的测试账号验证跨设备同步。自动检查不会读写真实存档、发送邮件或验证密码。
6. 在 **Variables** 中将仓库变量 `TP_AUTO_DEPLOY` 设为小写 `true`。从下一次推送或合并到 `main` 起生效。推送到其他分支、拉取请求和派生仓库只运行检查。未开启时仍可从 `main` 手动发布。

## 数据库迁移与注销配置（Step 23）

`cloud/pages/migrate-25.sql` 是向后兼容迁移，不改动表结构：新增最小权限属主 `tp25_erase_owner` 及 `public.tp25_erase()`，并将 `public.tp19_book(jsonb)` 升级为支持多重相遇标志位与可选 `multi` 事件日志（旧版 5 键请求体响应不变）。

1. 在 Neon 控制台为目标分支创建恢复点/快照。
2. 复制 `cloud/pages/migrate-25.sql`，将其中两处 `'https://identity.example.invalid'` 替换为精确的 `TP_AUTH_ORIGIN`（仅含协议与主机名，无路径和尾斜杠）。
3. 先在**测试分支**的 Neon SQL Editor 中整段执行，确认现有线上站点同步无异常，再在**生产分支**执行。
4. 账号注销的 Worker 接口 `/tp/v2/erase` 会先核验密码并删除进度，再优先调用零密钥的 Better Auth `/delete-user`。若托管版 Neon Auth 返回 `404`（未启用自主删号），Worker 会自动回退到 Neon 管理 API；此时请在 Cloudflare Pages 的 **Settings → Variables and Secrets** 中添加三项加密环境变量：`NEON_API_KEY`（仅限本项目的 API Key）、`NEON_PROJECT_ID`、`NEON_BRANCH_ID`。
5. 巡检孤立存档可使用只读脚本 `cloud/maintenance/orphans.sql`。由于迁移向后兼容，若前端发布异常只需回滚 Cloudflare Pages 部署，无需回滚数据库。

## 安全防护（WAF 限流）与云端额度巡检（v1.0.0）

`v1.0.0` 已彻底移除退役的 `/tp/session` 与 `/tp/sync` 兼容代理（所有未知 `/tp/*` 均直接返回 `404` 并附带 `Cross-Origin-Resource-Policy: same-origin`），同时前端将切屏被动刷新节流至最少 5 分钟一次。建议维护者在 Cloudflare 与 Neon 后台完成以下两项轻量加固：

1. **Cloudflare 防刷限流（可选，如绑定自定义域名启用 WAF Rate Limiting）**：对邮件发送与鉴权接口 `POST /tp/v2/register`、`/tp/v2/forgot`、`/tp/v2/resend`、`/tp/v2/login`、`/tp/v2/reset`、`/tp/v2/erase` 配置按 IP 速率限制（建议单 IP 每 10 秒不超过 5 次请求，超限返回 `429`）。默认 `*.pages.dev` 域名同时受 Neon Auth 自身频率限制保护，Worker 收到 `429` 会透传友好繁忙提示。
2. **Neon 月度额度与孤立存档巡检**：定期在 Neon 控制台核对 Compute（100 CU-hrs/月）与 Storage（1 GB）用量，并按需在 SQL Editor 运行只读脚本 `cloud/maintenance/orphans.sql`，确认不存在无对应登录账号的孤立存档行。

## 发布检查与回滚

工作流使用只读 GitHub 权限。发布任务在独立工作目录按锁文件安装依赖，按当前提交构建。仅配置步骤读取 `TP_AUTH_ORIGIN`，上传步骤使用 Cloudflare 凭据。上传前会核对固定项目、域名、文件列表、脚本哈希以及最新 `main`。同一时间只运行一个生产发布任务。

仅上传 `dist/pages/cloudflare/` 中的 `index.html`、`_worker.js`、`_headers`、`_routes.json`、`og-card.jpg` 和 `robots.txt`，以及 `art/`、`faces/` 下经校验的 1,836 张 WebP 与 `i18n/` 下的 3 份按需语言包。发布后检查 Cloudflare 当前生产提交、在线 HTML 的 SHA-256 和 `/tp/ready` 返回的兼容标记 `19G.1`。该标记表示接口版本，网页更新时不需要跟着改。同时从正式站读取[阿米娅初始立绘](https://terra-palette.pages.dev/tp/art/v1/char_002_amiya_1.png)，核对 PNG 文件头、574,451 字节和 646 × 1305 像素。更换图源版本时请同步核对该样本。短暂延迟会重查，上传只执行一次。

若日志显示 `HD verification failed`，请先检查上述直链及站点的高清接口。旧兼容日期的 Worker 在请求上游时使用 `redirect: manual`，检查状态码并拒绝重定向。保持这个选项，避免在发送前抛错。发布后检查失败不会自动回滚。

- **跳过发布**。核对运行来源、分支、手动勾选项和自动发布变量。旧提交已被新提交替代时，检查最新一次运行。
- **上传前失败**。核对锁文件、配置来源、Token 权限、项目名称与生产分支。保留当前可用版本，修复后从最新 `main` 重新运行。
- **上传后核验失败**。新版本可能已上线。先查看 Cloudflare 的生产部署和实际网址。需要恢复时，将 `TP_AUTO_DEPLOY` 设为 `false`，确认没有在途发布，再从 **Workers & Pages → terra-palette → Deployments** 选择之前可用的生产部署，点击 **… → Rollback to this deployment**。核对首页与账号服务后再修复代码。[Cloudflare 回滚说明](https://developers.cloudflare.com/pages/configuration/rollbacks/)
- **应急手动构建**。在仓库外保存只含 `authOrigin` 的配置文件（兼容旧 `service` 字段）。用 `node cloud/pages/build.cjs --check` 构建离线副本后，运行 `node cloud/pages/build.cjs --check "--target=$targetFile"`，其中 `$targetFile` 为该配置文件的绝对路径。用 `node --input-type=module -e "import {inspect} from './cloud/pages/release.mjs'; console.log(inspect())"` 核对结果后，将上述六个文件以及经校验的三个目录（`art/`、`faces/`、`i18n/`）一并上传到原项目。手动上传与自动发布不要并行操作。
