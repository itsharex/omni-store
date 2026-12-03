-- 2.1.0: 多提供商 SSO（OIDC + OAuth2）、用户头像、增量配额缓存与会话哈希化。
-- 1. users 增加 email、avatar_url 与历史 OIDC 身份绑定列；空串表示未绑定，
--    partial unique index 保证同一 IdP 身份至多绑定一个本地账号。
ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN avatar_url TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN oidc_iss TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN oidc_sub TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX idx_users_oidc ON users(oidc_iss, oidc_sub) WHERE oidc_sub != '';

-- 2. 多提供商 SSO 配置表与单用户多身份绑定表（支持 OIDC + OAuth2）。
CREATE TABLE IF NOT EXISTS sso_providers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL CHECK(type IN ('oidc', 'oauth2')),
  template TEXT NOT NULL DEFAULT 'custom',
  enabled INTEGER NOT NULL DEFAULT 0 CHECK(enabled IN (0, 1)),
  issuer TEXT NOT NULL DEFAULT '',
  client_id TEXT NOT NULL DEFAULT '',
  client_secret TEXT NOT NULL DEFAULT '',
  auth_url TEXT NOT NULL DEFAULT '',
  token_url TEXT NOT NULL DEFAULT '',
  user_info_url TEXT NOT NULL DEFAULT '',
  scopes TEXT NOT NULL DEFAULT '',
  identifier_field TEXT NOT NULL DEFAULT '',
  display_name_field TEXT NOT NULL DEFAULT '',
  email_field TEXT NOT NULL DEFAULT '',
  avatar_field TEXT NOT NULL DEFAULT '',
  identifier_filter TEXT NOT NULL DEFAULT '',
  auto_link_username INTEGER NOT NULL DEFAULT 0 CHECK(auto_link_username IN (0, 1)),
  auto_create_users INTEGER NOT NULL DEFAULT 0 CHECK(auto_create_users IN (0, 1)),
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL
);

CREATE TABLE IF NOT EXISTS user_sso_identities (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL REFERENCES sso_providers(id) ON DELETE CASCADE,
  issuer TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL,
  external_identifier TEXT NOT NULL DEFAULT '',
  external_email TEXT NOT NULL DEFAULT '',
  avatar_url TEXT NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL,
  UNIQUE(provider_id, subject),
  UNIQUE(user_id, provider_id)
);

CREATE INDEX IF NOT EXISTS idx_user_sso_identities_user ON user_sso_identities(user_id);
CREATE INDEX IF NOT EXISTS idx_user_sso_identities_provider ON user_sso_identities(provider_id);

-- 3. 新增 source_usage 表维护存储源物理用量增量与校准时间戳，避免每次上传/配额查询全量遍历磁盘。
CREATE TABLE IF NOT EXISTS source_usage (
  storage_source_id INTEGER PRIMARY KEY REFERENCES storage_sources(id) ON DELETE CASCADE,
  usage_bytes INTEGER NOT NULL DEFAULT 0 CHECK(usage_bytes >= 0),
  calibrated_at DATETIME NOT NULL
);

-- 4. sessions 表仅保存 SHA-256(session_id) 哈希并移除冗余 csrf_token_hash 列；
--    升级时清空既有明文 session，强制重新登录。
CREATE TABLE sessions_v21 (
  session_id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL,
  last_seen_at DATETIME NOT NULL,
  user_agent TEXT,
  ip_address TEXT,
  FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

DROP TABLE sessions;
ALTER TABLE sessions_v21 RENAME TO sessions;
