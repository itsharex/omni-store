# 多提供商单点登录（OIDC / OAuth2）

> 修订：2026-12-03。2.1.0 功能基线（兼容早期单 OIDC 配置与路由自动平滑迁移）。

OmniStore 支持同时接入多个外部身份提供方，涵盖 **OIDC**（自动发现 + ID Token 验签 + 可选 UserInfo 补全）与 **OAuth2**（自定义授权 / 令牌 / 用户信息端点 + 字段映射），内置 **Casdoor、GitHub、Google、GitLab、Authentik、Keycloak、自定义** 预设模板。协议交互由后端驱动（302 重定向链），前端不承接回调；登录态复用既有服务端 Session + CSRF 体系，`requireAuth`/`requireAdmin` 对 SSO 用户零差异生效。

## 流程

```text
登录页「使用 {提供商名称} 登录」
-> GET /api/v1/auth/sso/{id}/login（写一次性 flow cookie：providerID+state+nonce+mode，10 分钟有效）
-> 302 IdP 授权页
-> 302 GET /api/v1/auth/sso/{id}/callback?code&state
-> 验 providerID 与 state（恒定时间比对）→ 授权码交换（OIDC 验签+nonce 或 OAuth2 拉取 UserInfo）
-> 声明字段映射 + 可选 identifier_filter 正则校验
-> 用户映射（见下）→ 刷新外部头像与空邮箱
-> sessions.Create + Session Cookie → 302 /app
登录失败 302 /login?sso_error=<code>；已登录用户绑定失败 302 /app/settings?section=profile&sso_error=<code>
```

- 每个提供商拥有独立回调地址：`{public_url}/api/v1/auth/sso/{id}/callback`（`id` 为 1-32 位小写字母/数字/连字符 slug），由 `server.public_url`（`OMNISTORE_PUBLIC_URL`）派生。
- 管理后台提供「测试连接」：OIDC 执行 Discovery 连通性检查，OAuth2 校验端点地址并探测可达性。
- 2.1.0 兼容路由（`/api/v1/auth/oidc/login`、`/api/v1/auth/oidc/callback`、`/api/v1/admin/oidc*`、`/api/v1/me/oidc/unbind`、`/api/v1/admin/users/{id}/unbind-oidc`）保持可用，底层统一委托给 `sso_providers`（默认 `default-oidc`）。

## 配置与字段映射

提供商配置持久化于 `sso_providers` 表，在管理后台「系统设置 → 站点配置 → 认证」热配置，无需重启：

- `id` / `name` / `type`（`oidc` | `oauth2`）/ `template`（`casdoor` | `github` | `google` | `gitlab` | `authentik` | `keycloak` | `custom`）/ `enabled`。
- 凭据：`client_id` / `client_secret`（只写不读，响应仅暴露 `has_secret`；编辑留空保留原值）。
- 端点：OIDC 配置 `issuer`（允许自托管内网 `http://`）；OAuth2 配置 `auth_url`、`token_url`、`user_info_url`。
- `scopes`：OIDC 始终确保包含 `openid`；OAuth2 按模板或管理员配置原样发送（如 GitHub `read:user user:email`）。
- 字段映射（支持 `a.b` 嵌套 JSON 路径，数值型 ID 自动转为字符串）：
  - `identifier_field`：外部标识符（OIDC 默认 `preferred_username`，GitHub 默认 `login`，Google 默认 `email`，GitLab OAuth2 默认 `username`）。
  - `display_name_field`：显示名称（默认 `name`）。
  - `email_field`：邮箱（默认 `email`）。
  - `avatar_field`：头像链接（OIDC 默认 `picture`，GitHub/GitLab OAuth2 默认 `avatar_url`；仅放行 `http://`/`https://`，前端渲染失败自动回退为首字母头像）。
- `identifier_filter`：可选 Go 正则表达式；配置后仅允许匹配的外部标识符登录或绑定，不匹配返回 `sso_identifier_denied`。
- 每个提供商独立控制 `auto_link_username` 与 `auto_create_users`（默认关闭）：
  - `auto_link_username`：仅自动绑定未绑定当前提供商的普通账号（`role=user`），**绝不允许自动绑定 `super_admin`**。
  - `auto_create_users`（JIT）：自动创建无密码普通账号（`role=user`、`password_hash=''`），并写入邮箱与头像。

## 用户映射优先级

1. `user_sso_identities` 按 `(provider_id, subject)` 精确匹配已绑定用户 → 登录（OIDC 同时兼容惰性迁移存量 `users.(oidc_iss, oidc_sub)`）；
2. `auto_link_username` 开启且映射标识符匹配未绑定当前提供商的普通账号 → 绑定并登录；
3. `auto_create_users` 开启 → 清洗用户名（非法字符替换为 `_`、截断 32 位、去首尾 `_`/`-`）后建号；标识符缺失返回 `oidc_username_missing`，非法返回 `oidc_username_invalid`，冲突返回 `oidc_username_conflict`；
4. 均不满足 → `oidc_identity_unbound`。

被禁用账号即使已绑定也拒绝（`oidc_account_disabled`）。

## 多提供商绑定与解绑

- 单个本地用户可同时绑定多个不同的 SSO 提供商（`user_sso_identities` 约束 `UNIQUE(provider_id, subject)` 与 `UNIQUE(user_id, provider_id)`）。
- 个人资料页「账户设置 → 个人账户 → 单点登录绑定」展示全部已启用提供商（以及已绑定但当前停用的提供商），支持逐个发起绑定（`GET /api/v1/auth/sso/{id}/login?mode=bind`）或解绑（`POST /api/v1/me/sso-identities/{provider_id}/unbind`）。
- 自助解绑安全策略：
  - 已设置本地密码的账号解绑需校验当前密码；
  - 未设置本地密码的 SSO 账号仅在仍保留至少 1 个其他已绑定 SSO 提供商时允许解绑，**禁止解绑最后一个 SSO 身份**（防止锁死账号）。
- 管理员可在「系统设置 → 用户」查看每个用户已绑定的提供商，并按提供商单独强制解绑（`DELETE /api/v1/admin/users/{id}/sso-identities/{provider_id}`）。

## 安全与运维

- 登录限流：回调与密码登录共享 IP 滑动窗口（`LoginLimiter`）；IdP 拒绝授权不消耗额度，交换/验签失败消耗。
- 审计：`create_sso_provider` / `update_sso_provider` / `delete_sso_provider` / `oidc_login_success` / `oidc_login_failed` / `oidc_bind_success` / `oidc_bind_failed` / `oidc_unbind` / `unbind_oidc`。
- flow cookie：HttpOnly + SameSite=Lax + 窄 Path（`/api/v1/auth/sso`）+ 10 分钟，绑定 `provider_id` 防跨提供商回调伪造。
- 敏感外部 `subject` 与 `client_secret` 绝不出 API 响应。

## 迁移

- `v2.1.0.sql`：`users` 增加 `avatar_url`，新增 `sso_providers` 与 `user_sso_identities` 表。
- 启动时 `sso.Store.MigrateLegacyIfNeeded()` 自动将 2.1.0 的 `system_settings['oidc_config']` 迁移为 `sso_providers(id='default-oidc')`，并将存量 `users.(oidc_iss, oidc_sub)` 迁移至 `user_sso_identities`。
- 测试：后端 `internal/sso/sso_test.go`、`internal/http/sso_handlers_test.go`、`internal/http/oidc_handlers_test.go`；E2E `web/e2e/oidc-sso.spec.ts`。
