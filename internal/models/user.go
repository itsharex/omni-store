// Package models 定义系统数据结构。
package models

import "time"

// 用户角色。
const (
	RoleSuperAdmin = "super_admin"
	RoleUser       = "user"
)

// UserSSOIdentity 描述本地账号绑定的单个外部 SSO 身份（不包含敏感内部 sub）。
type UserSSOIdentity struct {
	ProviderID         string    `json:"provider_id"`
	ProviderName       string    `json:"provider_name"`
	ProviderType       string    `json:"provider_type,omitempty"`
	ProviderTemplate   string    `json:"provider_template,omitempty"`
	ProviderEnabled    bool      `json:"provider_enabled"`
	ExternalIdentifier string    `json:"external_identifier,omitempty"`
	ExternalEmail      string    `json:"external_email,omitempty"`
	AvatarURL          string    `json:"avatar_url,omitempty"`
	BoundAt            time.Time `json:"bound_at"`
}

// User 对应 users 表。
type User struct {
	ID           int64  `json:"id"`
	UserPublicID string `json:"user_public_id"`
	Username     string `json:"username"`
	DisplayName  string `json:"display_name"`
	Role         string `json:"role"`
	IsDisabled   bool   `json:"is_disabled"`
	QuotaBytes   int64  `json:"quota_bytes"`
	Email        string `json:"email,omitempty"`
	AvatarURL    string `json:"avatar_url,omitempty"`
	// OIDC 身份明细不对 API 暴露，仅对外给出是否已绑定 SSO（2.1.0）及已绑定提供商摘要（2.2.0）。
	OIDCIssuer    string            `json:"-"`
	OIDCSubject   string            `json:"-"`
	SSOBound      bool              `json:"sso_bound,omitempty"`
	SSOIdentities []UserSSOIdentity `json:"sso_identities,omitempty"`
	CreatedAt     time.Time         `json:"created_at"`
	UpdatedAt     time.Time         `json:"updated_at"`
}

// IsAdmin 判断是否超级管理员。
func (u *User) IsAdmin() bool {
	return u.Role == RoleSuperAdmin
}

// Session 对应 sessions 表；SessionID 仅在内存中保存原始凭据以便派生 CSRF Token，
// 数据库持久化时仅保存其 SHA-256 哈希。
type Session struct {
	SessionID  string
	UserID     int64
	ExpiresAt  time.Time
	CreatedAt  time.Time
	LastSeenAt time.Time
	UserAgent  string
	IPAddress  string
}
