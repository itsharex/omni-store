package db

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
)

type tableSchemaContract struct {
	table            string
	requiredColumns  []string
	forbiddenColumns []string
}

// runtimeSchemaContracts 声明当前二进制正常运行所依赖的核心表与关键列契约。
// 启动校验失败时直接阻断监听并输出明确诊断，避免结构漂移被延迟到登录/上传等请求期以 500 暴露。
var runtimeSchemaContracts = []tableSchemaContract{
	{
		table:           "users",
		requiredColumns: []string{"id", "user_public_id", "username", "password_hash", "role", "is_disabled", "email", "oidc_iss", "oidc_sub", "avatar_url"},
	},
	{
		table:           "sso_providers",
		requiredColumns: []string{"id", "name", "type", "template", "enabled", "issuer", "client_id", "client_secret", "auth_url", "token_url", "user_info_url", "scopes", "identifier_field", "display_name_field", "email_field", "avatar_field", "identifier_filter", "auto_link_username", "auto_create_users", "sort_order"},
	},
	{
		table:           "user_sso_identities",
		requiredColumns: []string{"id", "user_id", "provider_id", "issuer", "subject", "external_identifier", "external_email", "avatar_url", "created_at", "updated_at"},
	},
	{
		table:            "sessions",
		requiredColumns:  []string{"session_id", "user_id", "expires_at", "created_at", "last_seen_at", "user_agent", "ip_address"},
		forbiddenColumns: []string{"csrf_token_hash"},
	},
	{
		table:           "source_usage",
		requiredColumns: []string{"storage_source_id", "usage_bytes", "calibrated_at"},
	},
	{
		table:           "storage_sources",
		requiredColumns: []string{"id", "key", "name", "root_path", "quota_bytes", "webdav_enabled", "s3_enabled", "is_disabled"},
	},
	{
		table:           "file_records",
		requiredColumns: []string{"id", "storage_source_id", "relative_path", "resource_scope", "size"},
	},
	{
		table:           "images",
		requiredColumns: []string{"id", "image_id", "storage_source_id", "relative_path", "expires_at"},
	},
	{
		table:           "site_capability_bindings",
		requiredColumns: []string{"capability", "enabled", "storage_source_id"},
	},
	{
		table:           "source_static_access",
		requiredColumns: []string{"storage_source_id", "enabled", "public_asset_id", "publish_root"},
	},
	{
		table:           "webdav_locks",
		requiredColumns: []string{"token", "storage_source_id", "relative_path", "expires_at"},
	},
	{
		table:           "audit_logs",
		requiredColumns: []string{"id", "actor_type", "action", "status", "created_at"},
	},
	{
		table:           "system_settings",
		requiredColumns: []string{"key", "value", "updated_at"},
	},
	{
		table:           "recent_files",
		requiredColumns: []string{"id", "user_id", "storage_source_id", "relative_path", "accessed_at"},
	},
	{
		table:           "favorites",
		requiredColumns: []string{"id", "user_id", "storage_source_id", "relative_path", "created_at"},
	},
}

// VerifySchema 校验当前数据库表结构是否满足运行期契约。
// 与仅看 schema_migrations 版本号不同，该函数直接检查 sqlite_master 与 PRAGMA table_info，
// 防止因未发布阶段迁移内容变化或人工改表造成结构静默漂移。
func VerifySchema(conn *sql.DB) error {
	ctx := context.Background()
	pinned, err := conn.Conn(ctx)
	if err != nil {
		return fmt.Errorf("获取数据库连接进行表结构校验失败: %w", err)
	}
	defer pinned.Close()

	var issues []string
	for _, contract := range runtimeSchemaContracts {
		exists, err := tableExists(ctx, pinned, contract.table)
		if err != nil {
			return fmt.Errorf("检查表 %s 失败: %w", contract.table, err)
		}
		if !exists {
			issues = append(issues, fmt.Sprintf("缺少表 %s", contract.table))
			continue
		}
		cols, err := tableColumns(ctx, pinned, contract.table)
		if err != nil {
			return fmt.Errorf("读取表 %s 列信息失败: %w", contract.table, err)
		}
		for _, col := range contract.requiredColumns {
			if !cols[col] {
				issues = append(issues, fmt.Sprintf("表 %s 缺少列 %s", contract.table, col))
			}
		}
		for _, col := range contract.forbiddenColumns {
			if cols[col] {
				issues = append(issues, fmt.Sprintf("表 %s 仍残留已废弃列 %s", contract.table, col))
			}
		}
	}
	if len(issues) > 0 {
		return fmt.Errorf("数据库表结构与当前程序版本不一致（%s）；请升级至匹配版本、恢复正确备份或排查迁移状态后再启动", strings.Join(issues, "；"))
	}
	return nil
}
