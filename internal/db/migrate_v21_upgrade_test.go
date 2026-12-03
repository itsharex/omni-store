package db

import (
	"context"
	"database/sql"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/omni-store/omnistore/migrations"
)

// newV2LegacyDB 构造一个只应用 ≤2.0.0 迁移的数据库，模拟 2.0 存量实例。
func newV2LegacyDB(t *testing.T) *sql.DB {
	t.Helper()
	conn, err := sql.Open("sqlite", "file:"+filepath.ToSlash(filepath.Join(t.TempDir(), "legacy.db"))+"?_pragma=busy_timeout(5000)&_pragma=foreign_keys(1)")
	if err != nil {
		t.Fatal(err)
	}
	conn.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = conn.Close() })
	ctx := context.Background()
	if _, err := conn.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at DATETIME NOT NULL
)`); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"v1.0.0.sql", "v1.1.0.sql", "v1.1.1.sql", "v2.0.0.sql"} {
		content, err := migrations.FS.ReadFile(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := conn.ExecContext(ctx, string(content)); err != nil {
			t.Fatalf("apply %s: %v", name, err)
		}
		if _, err := conn.ExecContext(ctx,
			`INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)`,
			name[:len(name)-4], time.Now().UTC()); err != nil {
			t.Fatal(err)
		}
	}
	return conn
}

func TestMigrateV2ToV21OIDCColumns(t *testing.T) {
	conn := newV2LegacyDB(t)
	ctx := context.Background()

	if _, err := conn.ExecContext(ctx,
		`INSERT INTO users (id, user_public_id, username, display_name, password_hash, role, is_disabled, created_at, updated_at)
		  VALUES (1, 'pub-a', 'admin', 'Admin', 'x', 'super_admin', 0, datetime('now'), datetime('now'))`); err != nil {
		t.Fatal(err)
	}
	if err := Migrate(conn); err != nil {
		t.Fatalf("upgrade to 2.1.0: %v", err)
	}

	// 存量用户的新列回填为空串（未绑定）。
	var email, iss, sub string
	if err := conn.QueryRowContext(ctx,
		`SELECT email, oidc_iss, oidc_sub FROM users WHERE id = 1`).Scan(&email, &iss, &sub); err != nil {
		t.Fatalf("query upgraded user: %v", err)
	}
	if email != "" || iss != "" || sub != "" {
		t.Fatalf("legacy user columns not defaulted: %q %q %q", email, iss, sub)
	}

	// 绑定唯一性：同一 IdP 身份仅允许一个账号；未绑定（空串）不冲突。
	if _, err := conn.ExecContext(ctx,
		`UPDATE users SET oidc_iss = 'https://idp.test', oidc_sub = 'sub-1' WHERE id = 1`); err != nil {
		t.Fatal(err)
	}
	if _, err := conn.ExecContext(ctx,
		`INSERT INTO users (user_public_id, username, display_name, password_hash, role, is_disabled, oidc_iss, oidc_sub, created_at, updated_at)
		  VALUES ('pub-b', 'bob', 'Bob', 'x', 'user', 0, 'https://idp.test', 'sub-1', datetime('now'), datetime('now'))`); err == nil {
		t.Fatal("duplicate oidc identity should violate idx_users_oidc")
	} else if !strings.Contains(err.Error(), "users.oidc_iss") {
		t.Fatalf("unexpected constraint error: %v", err)
	}
	for i := 2; i <= 4; i++ {
		if _, err := conn.ExecContext(ctx,
			`INSERT INTO users (user_public_id, username, display_name, password_hash, role, is_disabled, created_at, updated_at)
			  VALUES (?, ?, 'U', 'x', 'user', 0, datetime('now'), datetime('now'))`,
			"pub-u"+string(rune('0'+i)), "user"+string(rune('0'+i))); err != nil {
			t.Fatalf("multiple unbound users should coexist: %v", err)
		}
	}
}

// TestMigrateReconcilesEarlyV210DatabaseWithoutDataLoss 模拟早期 2.1.0 实例（已记录
// v2.1.0 迁移但只有 OIDC 列、缺少 source_usage 且 sessions 仍含 csrf_token_hash NOT NULL），
// 验证启动迁移能自动、幂等、无损地收敛到完整 2.1.0 表结构并支持正常创建会话。
func TestMigrateReconcilesEarlyV210DatabaseWithoutDataLoss(t *testing.T) {
	conn := newV2LegacyDB(t)
	ctx := context.Background()

	// 仅应用早期 2.1.0 的 4 条 OIDC SQL，并写入 v2.1.0 迁移记录。
	earlyV210SQL := `
ALTER TABLE users ADD COLUMN email TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN oidc_iss TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN oidc_sub TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX idx_users_oidc ON users(oidc_iss, oidc_sub) WHERE oidc_sub != '';
`
	if _, err := conn.ExecContext(ctx, earlyV210SQL); err != nil {
		t.Fatalf("apply early v2.1.0 sql: %v", err)
	}
	if _, err := conn.ExecContext(ctx,
		`INSERT INTO schema_migrations (version, applied_at) VALUES ('v2.1.0', ?)`,
		time.Now().UTC()); err != nil {
		t.Fatalf("record early v2.1.0: %v", err)
	}

	// 写入存量业务数据（用户、旧明文会话、存储源、文件台账）。
	if _, err := conn.ExecContext(ctx, `INSERT INTO users
  (id, user_public_id, username, display_name, password_hash, role, is_disabled, email, oidc_iss, oidc_sub, created_at, updated_at)
  VALUES (1, 'pub-admin', 'admin', 'Admin', 'hash', 'super_admin', 0, 'a@example.com', 'https://idp.test', 'sub-admin', datetime('now'), datetime('now'))`); err != nil {
		t.Fatalf("seed user: %v", err)
	}
	if _, err := conn.ExecContext(ctx, `INSERT INTO sessions
  (session_id, user_id, csrf_token_hash, expires_at, created_at, last_seen_at, user_agent, ip_address)
  VALUES ('plaintext-old-session', 1, 'old-csrf-hash', datetime('now', '+1 day'), datetime('now'), datetime('now'), 'ua', '127.0.0.1')`); err != nil {
		t.Fatalf("seed legacy session: %v", err)
	}
	if _, err := conn.ExecContext(ctx, `INSERT INTO storage_sources
  (id, key, name, root_path, quota_bytes, webdav_enabled, s3_enabled, is_disabled, created_at, updated_at)
  VALUES (1, 'src-demo0000000001', 'Demo', '/tmp/demo', 0, 1, 1, 0, datetime('now'), datetime('now'))`); err != nil {
		t.Fatalf("seed source: %v", err)
	}

	// 升级前校验应明确检测到结构不一致。
	if err := VerifySchema(conn); err == nil {
		t.Fatal("VerifySchema() accepted unconverged early v2.1.0 database")
	}

	// 执行 Migrate 应自动收敛，无需删库重建。
	if err := Migrate(conn); err != nil {
		t.Fatalf("Migrate() on early v2.1.0 db: %v", err)
	}
	if err := VerifySchema(conn); err != nil {
		t.Fatalf("VerifySchema() after reconcile: %v", err)
	}

	// 存量用户与存储源数据必须完好保留，旧明文会话已清空。
	var username, oidcSub string
	if err := conn.QueryRowContext(ctx, `SELECT username, oidc_sub FROM users WHERE id = 1`).Scan(&username, &oidcSub); err != nil {
		t.Fatalf("read preserved user: %v", err)
	}
	if username != "admin" || oidcSub != "sub-admin" {
		t.Fatalf("unexpected preserved user: username=%q oidcSub=%q", username, oidcSub)
	}
	var sourceCount int
	if err := conn.QueryRowContext(ctx, `SELECT COUNT(*) FROM storage_sources WHERE id = 1`).Scan(&sourceCount); err != nil || sourceCount != 1 {
		t.Fatalf("preserved source count=%d err=%v", sourceCount, err)
	}
	var legacySessionCount int
	if err := conn.QueryRowContext(ctx, `SELECT COUNT(*) FROM sessions`).Scan(&legacySessionCount); err != nil || legacySessionCount != 0 {
		t.Fatalf("expected legacy plaintext sessions cleared, got count=%d err=%v", legacySessionCount, err)
	}

	// 新版登录写入（不含 csrf_token_hash）与 source_usage 写入均可正常工作。
	if _, err := conn.ExecContext(ctx, `INSERT INTO sessions
  (session_id, user_id, expires_at, created_at, last_seen_at, user_agent, ip_address)
  VALUES ('hashed-session-id', 1, datetime('now', '+1 day'), datetime('now'), datetime('now'), 'ua', '127.0.0.1')`); err != nil {
		t.Fatalf("insert new-schema session failed: %v", err)
	}
	if _, err := conn.ExecContext(ctx, `INSERT INTO source_usage (storage_source_id, usage_bytes, calibrated_at) VALUES (1, 1024, datetime('now'))`); err != nil {
		t.Fatalf("insert source_usage failed: %v", err)
	}

	// 再次执行 Migrate 必须幂等，不得清空已新建的合法哈希会话。
	if err := Migrate(conn); err != nil {
		t.Fatalf("second Migrate(): %v", err)
	}
	var activeSessions int
	if err := conn.QueryRowContext(ctx, `SELECT COUNT(*) FROM sessions WHERE session_id = 'hashed-session-id'`).Scan(&activeSessions); err != nil || activeSessions != 1 {
		t.Fatalf("repeat Migrate() lost active session: count=%d err=%v", activeSessions, err)
	}
}

func TestMigrateV21SSOTablesAndConstraints(t *testing.T) {
	conn, err := Open(filepath.Join(t.TempDir(), "omnistore.db"))
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	defer conn.Close()

	if err := VerifySchema(conn); err != nil {
		t.Fatalf("VerifySchema: %v", err)
	}

	ctx := context.Background()
	if _, err := conn.ExecContext(ctx, `INSERT INTO users
  (id, user_public_id, username, display_name, password_hash, role, is_disabled, created_at, updated_at)
  VALUES
  (1, 'pub-u1', 'alice', 'Alice', 'h', 'user', 0, datetime('now'), datetime('now')),
  (2, 'pub-u2', 'bob', 'Bob', 'h', 'user', 0, datetime('now'), datetime('now'))`); err != nil {
		t.Fatalf("seed users: %v", err)
	}

	// 新列 avatar_url 默认空串。
	var avatarURL string
	if err := conn.QueryRowContext(ctx, `SELECT avatar_url FROM users WHERE id = 1`).Scan(&avatarURL); err != nil || avatarURL != "" {
		t.Fatalf("avatar_url=%q err=%v want empty", avatarURL, err)
	}

	// 创建两个 SSO 提供商。
	for _, p := range []struct {
		id, name, typ string
	}{
		{"github", "GitHub", "oauth2"},
		{"casdoor", "Casdoor", "oidc"},
	} {
		if _, err := conn.ExecContext(ctx, `INSERT INTO sso_providers
    (id, name, type, template, enabled, created_at, updated_at)
    VALUES (?, ?, ?, ?, 1, datetime('now'), datetime('now'))`, p.id, p.name, p.typ, p.id); err != nil {
			t.Fatalf("insert provider %s: %v", p.id, err)
		}
	}

	// 单用户可同时绑定多个不同提供商。
	if _, err := conn.ExecContext(ctx, `INSERT INTO user_sso_identities
  (user_id, provider_id, subject, external_identifier, created_at, updated_at)
  VALUES
  (1, 'github', 'gh-100', 'alice-gh', datetime('now'), datetime('now')),
  (1, 'casdoor', 'cd-200', 'alice', datetime('now'), datetime('now'))`); err != nil {
		t.Fatalf("multi-provider bind for same user failed: %v", err)
	}

	// 同一提供商的同一外部主体不可绑定给第二个用户。
	if _, err := conn.ExecContext(ctx, `INSERT INTO user_sso_identities
  (user_id, provider_id, subject, external_identifier, created_at, updated_at)
  VALUES (2, 'github', 'gh-100', 'alice-gh', datetime('now'), datetime('now'))`); err == nil {
		t.Fatal("duplicate (provider_id, subject) should fail")
	} else if !strings.Contains(err.Error(), "UNIQUE") {
		t.Fatalf("unexpected error: %v", err)
	}

	// 同一用户在同一提供商下不可重复绑定第二个外部账号。
	if _, err := conn.ExecContext(ctx, `INSERT INTO user_sso_identities
  (user_id, provider_id, subject, external_identifier, created_at, updated_at)
  VALUES (1, 'github', 'gh-999', 'alice-alt', datetime('now'), datetime('now'))`); err == nil {
		t.Fatal("duplicate (user_id, provider_id) should fail")
	} else if !strings.Contains(err.Error(), "UNIQUE") {
		t.Fatalf("unexpected error: %v", err)
	}

	// 删除提供商级联清理绑定。
	if _, err := conn.ExecContext(ctx, `DELETE FROM sso_providers WHERE id = 'github'`); err != nil {
		t.Fatalf("delete provider: %v", err)
	}
	var remaining int
	if err := conn.QueryRowContext(ctx, `SELECT COUNT(*) FROM user_sso_identities WHERE user_id = 1`).Scan(&remaining); err != nil || remaining != 1 {
		t.Fatalf("remaining identities=%d err=%v want 1", remaining, err)
	}
}
