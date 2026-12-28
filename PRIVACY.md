# 隐私说明 · Privacy

本说明适用于 [泰拉拾色在线 Beta](https://terra-palette.pages.dev/) 及其旧网址跳转页。无需注册即可体验。账号同步是可选功能，建议将重要进度另存 JSON。

| 使用场景 | 会处理哪些信息 |
| --- | --- |
| 拾色相遇、五色寻访、制作明信片 | 浏览器在本机处理照片、标题、取色和绘图。进度同步不包含原图、标题或明信片。分享 PNG 前请检查照片和文字 |
| 在线查看高清立绘 | 网站根据立绘编号从 GitHub 的图片服务按需获取对应 PNG。本站不向图源转发账号凭据、Cookie 或照片。浏览器和网站边缘节点可缓存图片 |
| 游客使用 | 浏览器在当前站点保存相遇和共鸣记录、版本、时间与设置。清除站点数据或结束无痕浏览可能删除记录 |
| 注册、登录、重置密码 | Cloudflare Pages 与同源 Worker 转交必要的认证请求，Neon Auth 处理邮箱、密码或验证码。认证邮件会发到填写的地址。浏览器使用会话 Cookie 和本机状态恢复登录 |
| 登录后同步 | 测试项目位于新加坡。服务通过账号标识区分进度，保存记录、时间、同步版本和偏好。浏览器可保留本机副本与待同步修改。用户可选择合并本机游客记录 |
| 访问旧网址 | GitHub Pages 提供跳转页。旧存档留在原浏览器，页面只把已识别的页面位置带到正式站。托管服务处理网络请求时可能记录 IP 地址等访问数据 |

## 自己可以做什么

- 在「设置与账号」导出或导入进度备份。JSON 包含记录和设置，不含照片和登录凭据。妥善保存，避免公开上传。
- 共用设备上先等到「云端已确认」，再退出登录，按需清除该站点的浏览器数据。清理前备份需要保留的游客进度。
- 退出登录或清除本机数据不会注销账号或删除云端进度。如需停用账号，可在已登录状态的「设置与账号 → 账号管理 → 注销账号」中经两次确认并输入当前密码后**立即永久删除**云端进度、多重相遇记录、偏好设置及登录账号；本机游客存档与已下载的明信片不受影响。忘记密码时，请先退出并通过登录页「忘记密码」重置密码后再注销。如遇异常需人工协助，可在仓库请求私下联系，只说明请求类型，待建立私密渠道后再核验身份。不要公开邮箱、备份、验证码或存档内容。
- 如发现意外暴露或账号隔离问题，请按[安全反馈说明](SECURITY.md)处理。

## English

You can use the [online beta](https://terra-palette.pages.dev/) without an account. The browser processes photos and postcards locally. Progress sync excludes images, titles and postcards. Exported PNGs show your selected photos and text. Review them before sharing.

For HD viewing the site requests a PNG from GitHub’s raw file service by illustration ID. It does not forward cookies, account credentials or photos to that service. Browsers and edge locations may cache the image.

Guest progress records, timestamps and preferences are stored in the current browser. The old GitHub Pages entry carries supported page locations only. Hosting providers may log request metadata such as IP addresses.

If you choose an account, Cloudflare forwards sign-in, verification and password reset requests to Neon Auth. Authentication uses the email address, password or verification code required for that action. The browser uses a session cookie and local state. The Singapore test project stores progress, timestamps, sync revisions and preferences under an account identifier. The browser may retain cached records and pending changes. Merging guest records is optional.

Keep important JSON backups private. Wait for sync to finish before signing out on a shared device. Clearing browser data can erase local progress. Neither clearing data nor signing out deletes a cloud account. To permanently delete your cloud account and synced progress immediately, sign in, open **Settings → Account Management → Delete Account**, complete the two-step confirmation, and enter your current password (local guest data and downloaded postcards stay intact). If you forgot your password, reset it first before deleting the account. For edge cases requiring assistance, request a private contact through the repository without posting personal information. Follow [the security guide](SECURITY.md) for suspected exposure.

[Cloudflare](https://www.cloudflare.com/privacypolicy/) · [Neon](https://neon.com/privacy-policy) · [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages)
