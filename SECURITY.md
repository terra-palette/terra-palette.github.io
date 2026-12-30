# Security policy · 安全反馈

## Reporting a problem

For issues involving authentication, cloud saves, backups or deployment, use **Security → Report a vulnerability** in the [repository](https://github.com/terra-palette/terra-palette.github.io/security) if private reporting is available. If the button is missing, ask for a private contact in a public issue with no technical details or personal data.

Include the affected version, device and browser, expected behaviour and a short reproduction using synthetic data. Use only accounts and files you control. Do not attach production logs, passwords, one-time codes, session cookies, database URLs, private images, raw backups or API tokens. If a credential was exposed, revoke it through its provider and replace it.

## Maintainers

- Review the current online release and the latest `main` source. Past snapshots may lack fixes.
- Keep deployment credentials in GitHub Actions secrets. Limit access to trusted maintainers and review workflow and dependency changes before merging. Use a dedicated Cloudflare Pages token scoped to the intended account.
- If publishing is compromised, turn off `TP_AUTO_DEPLOY`, review in-flight jobs, revoke affected credentials and verify the live version. See the [rollback guide](guide/PAGES.md).
- Keep real accounts, databases, personal photographs and unlicensed assets out of tests and public reports.

## 中文

如发现登录、账号隔离、备份或部署方面的安全问题，请先在[仓库安全页面](https://github.com/terra-palette/terra-palette.github.io/security)查找 **Report a vulnerability**。若未启用私密报告，可公开请求私下联系，暂不提供问题细节和个人资料。

只用自己的账号与合成数据复现，私下说明版本、设备、浏览器和现象。不要上传密码、验证码、Cookie、密钥、原始日志、数据库地址、私人照片或完整备份。凭据泄露后请及时撤销并更换。维护者可参阅[发布与回滚指南](guide/PAGES.md)。
