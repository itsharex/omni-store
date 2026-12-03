// Package users 负责用户管理。
package users

import (
	"database/sql"
	"errors"
	"fmt"
	"regexp"
	"strings"
	"time"

	"github.com/omni-store/omnistore/internal/auth"
	"github.com/omni-store/omnistore/internal/db"
	"github.com/omni-store/omnistore/internal/models"
)

var (
	// ErrUsernameTaken 用户名已存在。
	ErrUsernameTaken = errors.New("用户名已存在")
	// ErrNotFound 用户不存在。
	ErrNotFound = errors.New("用户不存在")
	// ErrInvalidUsername 用户名格式非法。
	ErrInvalidUsername = errors.New("用户名只允许 3-32 位字母、数字、下划线、短横线")
	// ErrWeakPassword 密码过短。
	ErrWeakPassword = errors.New("密码长度至少 8 位")
	// ErrQuotaInvalid 用户配额不能为负数。
	ErrQuotaInvalid = errors.New("用户配额不能为负数")
	// ErrAlreadyInitialized 首个管理员已由另一请求创建。
	ErrAlreadyInitialized = errors.New("系统已初始化")
	// ErrOIDCIdentityTaken OIDC 身份已被其他账号绑定。
	ErrOIDCIdentityTaken = errors.New("该 SSO 身份已绑定其他账号")
	// ErrSSOProviderBound 当前账号已绑定该提供商的另一个外部身份。
	ErrSSOProviderBound = errors.New("当前账号已绑定该提供商的其他外部身份，请先解绑后再更换")
	// ErrSSOIdentityNotFound 当前账号未绑定指定提供商。
	ErrSSOIdentityNotFound = errors.New("未绑定该 SSO 提供商")
	// ErrNoPassword 账号未设置本地密码（SSO 建号账号）。
	ErrNoPassword = errors.New("账号未设置本地密码")
)

var usernameRe = regexp.MustCompile(`^[a-zA-Z0-9_-]{3,32}$`)

// Service 提供用户管理能力。
type Service struct {
	db  *sql.DB
	rdb *sql.DB
}

// RevokedCredentials 汇总一次账号凭据撤销实际删除的记录数。
type RevokedCredentials struct {
	Sessions       int64 `json:"sessions"`
	WebDAVTokens   int64 `json:"webdav_tokens"`
	ImageBedTokens int64 `json:"image_bed_tokens"`
	S3Credentials  int64 `json:"s3_credentials"`
}

// NewService 创建用户服务。
func NewService(db *sql.DB) *Service {
	return &Service{db: db}
}

// SetReadDB 注入只读连接池，供用户信息与计数查询并发执行。
func (s *Service) SetReadDB(rdb *sql.DB) {
	s.rdb = rdb
}

func (s *Service) readDB() *sql.DB {
	if s.rdb != nil {
		return s.rdb
	}
	return s.db
}

// Count 返回用户总数，用于判断是否进入初始化模式。
func (s *Service) Count() (int64, error) {
	var n int64
	err := s.readDB().QueryRow(`SELECT COUNT(*) FROM users`).Scan(&n)
	return n, err
}

// Create 创建用户。username 创建后不可修改，密码只保存哈希。
func (s *Service) Create(username, displayName, password, role string) (*models.User, error) {
	username, displayName, hash, err := prepareUser(username, displayName, password, role)
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	// user_public_id 冲突概率极低，冲突时重试。
	for range 5 {
		publicID := auth.NewPublicID("u")
		res, err := s.db.Exec(`INSERT INTO users
  (user_public_id, username, display_name, password_hash, role, is_disabled, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
			publicID, username, displayName, hash, role, now, now)
		if err != nil {
			if db.IsUniqueConstraint(err, "users.username") {
				return nil, ErrUsernameTaken
			}
			if db.IsUniqueConstraint(err, "users.user_public_id") {
				continue
			}
			return nil, fmt.Errorf("创建用户失败: %w", err)
		}
		id, _ := res.LastInsertId()
		return s.GetByID(id)
	}
	return nil, fmt.Errorf("生成 user_public_id 失败")
}

// CreateFirstAdmin atomically creates the only user allowed while the users
// table is empty. INSERT ... SELECT keeps the emptiness check and insert in one
// SQLite statement, so concurrent setup requests cannot both win.
func (s *Service) CreateFirstAdmin(username, displayName, password string) (*models.User, error) {
	username, displayName, hash, err := prepareUser(username, displayName, password, models.RoleSuperAdmin)
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	for range 5 {
		publicID := auth.NewPublicID("u")
		res, err := s.db.Exec(`INSERT INTO users
  (user_public_id, username, display_name, password_hash, role, is_disabled, created_at, updated_at)
  SELECT ?, ?, ?, ?, ?, 0, ?, ?
  WHERE NOT EXISTS (SELECT 1 FROM users)`,
			publicID, username, displayName, hash, models.RoleSuperAdmin, now, now)
		if err != nil {
			if db.IsUniqueConstraint(err, "users.user_public_id") {
				continue
			}
			return nil, fmt.Errorf("创建首个管理员失败: %w", err)
		}
		rows, err := res.RowsAffected()
		if err != nil {
			return nil, err
		}
		if rows == 0 {
			return nil, ErrAlreadyInitialized
		}
		id, _ := res.LastInsertId()
		return s.GetByID(id)
	}
	return nil, fmt.Errorf("生成 user_public_id 失败")
}

func prepareUser(username, displayName, password, role string) (string, string, string, error) {
	username = strings.TrimSpace(username)
	if !usernameRe.MatchString(username) {
		return "", "", "", ErrInvalidUsername
	}
	if len(password) < 8 {
		return "", "", "", ErrWeakPassword
	}
	if role != models.RoleSuperAdmin && role != models.RoleUser {
		return "", "", "", fmt.Errorf("非法角色: %s", role)
	}
	if displayName = strings.TrimSpace(displayName); displayName == "" {
		displayName = username
	}

	hash, err := auth.HashPassword(password)
	if err != nil {
		return "", "", "", err
	}
	return username, displayName, hash, nil
}

// NormalizeOIDCUsername 将 IdP 的 preferred_username 清洗为本地用户名规则
// （^[a-zA-Z0-9_-]{3,32}$）：非法字符替换为下划线并截断；清洗后仍不合法则报错。
func NormalizeOIDCUsername(preferred string) (string, error) {
	var b strings.Builder
	for _, r := range strings.TrimSpace(preferred) {
		switch {
		case r >= 'a' && r <= 'z', r >= 'A' && r <= 'Z', r >= '0' && r <= '9', r == '_', r == '-':
			b.WriteRune(r)
		default:
			b.WriteByte('_')
		}
	}
	username := b.String()
	if len(username) > 32 {
		username = username[:32]
	}
	username = strings.Trim(username, "_-")
	if !usernameRe.MatchString(username) {
		return "", ErrInvalidUsername
	}
	return username, nil
}

// GetByOIDCIdentity 查找绑定了给定 IdP 身份的用户。
func (s *Service) GetByOIDCIdentity(issuer, subject string) (*models.User, error) {
	return scanUser(s.db.QueryRow(`SELECT `+userColumns+` FROM users WHERE oidc_iss = ? AND oidc_sub = ?`, issuer, subject))
}

// BindOIDC 将 OIDC 身份绑定到指定用户。身份已被其他账号占用时返回
// ErrOIDCIdentityTaken；并发绑定由 idx_users_oidc 唯一索引兜底。
func (s *Service) BindOIDC(userID int64, issuer, subject string) error {
	if subject == "" {
		return fmt.Errorf("OIDC subject 不能为空")
	}
	res, err := s.db.Exec(`UPDATE users SET oidc_iss = ?, oidc_sub = ?, updated_at = ?
	  WHERE id = ? AND NOT EXISTS (
	    SELECT 1 FROM users WHERE oidc_iss = ? AND oidc_sub = ? AND id <> ?)`,
		issuer, subject, time.Now().UTC(), userID, issuer, subject, userID)
	if err != nil {
		// SQLite 唯一约束报错携带列名而非索引名。
		if db.IsUniqueConstraint(err, "users.oidc_iss") {
			return ErrOIDCIdentityTaken
		}
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		if _, err := s.GetByID(userID); err != nil {
			return err
		}
		return ErrOIDCIdentityTaken
	}
	return nil
}

// UnbindOIDC 解除用户的全部 SSO/OIDC 绑定（兼容 2.1.0 路由）。
func (s *Service) UnbindOIDC(userID int64) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`DELETE FROM user_sso_identities WHERE user_id = ?`, userID); err != nil {
		return err
	}
	res, err := tx.Exec(`UPDATE users SET oidc_iss = '', oidc_sub = '', updated_at = ? WHERE id = ?`,
		time.Now().UTC(), userID)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return tx.Commit()
}

// SSOIdentityInput 描述一次 SSO 绑定/建号写入所需的外部身份数据。
type SSOIdentityInput struct {
	ProviderID         string
	Issuer             string
	Subject            string
	ExternalIdentifier string
	ExternalEmail      string
	AvatarURL          string
}

// GetBySSOIdentity 按 (provider_id, subject) 查找已绑定的本地用户。
func (s *Service) GetBySSOIdentity(providerID, subject string) (*models.User, error) {
	return scanUser(s.readDB().QueryRow(`SELECT `+userColumnsWithAlias("u")+`
	  FROM user_sso_identities usi
	  JOIN users u ON u.id = usi.user_id
	  WHERE usi.provider_id = ? AND usi.subject = ?`, providerID, subject))
}

// HasSSOIdentityForProvider 判断用户是否已绑定指定提供商。
func (s *Service) HasSSOIdentityForProvider(userID int64, providerID string) (bool, error) {
	var exists int
	err := s.readDB().QueryRow(
		`SELECT EXISTS(SELECT 1 FROM user_sso_identities WHERE user_id = ? AND provider_id = ?)`,
		userID, providerID,
	).Scan(&exists)
	return exists == 1, err
}

// CountSSOIdentities 返回用户当前已绑定的 SSO 身份数量。
func (s *Service) CountSSOIdentities(userID int64) (int, error) {
	var count int
	if err := s.readDB().QueryRow(`SELECT COUNT(*) FROM user_sso_identities WHERE user_id = ?`, userID).Scan(&count); err != nil {
		return 0, err
	}
	if count > 0 {
		return count, nil
	}
	var legacySub string
	err := s.readDB().QueryRow(`SELECT oidc_sub FROM users WHERE id = ?`, userID).Scan(&legacySub)
	if errors.Is(err, sql.ErrNoRows) {
		return 0, ErrNotFound
	}
	if err != nil {
		return 0, err
	}
	if legacySub != "" {
		return 1, nil
	}
	return 0, nil
}

// BindSSOIdentity 将指定提供商的外部身份绑定到目标本地用户（支持同一用户绑定多个不同提供商）。
// 同一 (provider_id, subject) 绑定到同一用户时幂等更新元信息；已被他人占用时返回 ErrOIDCIdentityTaken；
// 同一用户已在该提供商绑定其他外部账号时返回 ErrSSOProviderBound。
func (s *Service) BindSSOIdentity(userID int64, in SSOIdentityInput) error {
	if strings.TrimSpace(in.ProviderID) == "" || strings.TrimSpace(in.Subject) == "" {
		return fmt.Errorf("SSO 提供商与外部主体标识不能为空")
	}
	now := time.Now().UTC()
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	var currentEmail, currentAvatar string
	if err := tx.QueryRow(`SELECT email, avatar_url FROM users WHERE id = ?`, userID).Scan(&currentEmail, &currentAvatar); errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	} else if err != nil {
		return err
	}

	var existingOwner int64
	err = tx.QueryRow(`SELECT user_id FROM user_sso_identities WHERE provider_id = ? AND subject = ?`,
		in.ProviderID, in.Subject).Scan(&existingOwner)
	if err == nil {
		if existingOwner != userID {
			return ErrOIDCIdentityTaken
		}
		if _, err := tx.Exec(`UPDATE user_sso_identities
		  SET issuer = ?, external_identifier = ?, external_email = ?, avatar_url = ?, updated_at = ?
		  WHERE provider_id = ? AND subject = ?`,
			in.Issuer, strings.TrimSpace(in.ExternalIdentifier), strings.TrimSpace(in.ExternalEmail),
			strings.TrimSpace(in.AvatarURL), now, in.ProviderID, in.Subject); err != nil {
			return err
		}
	} else if errors.Is(err, sql.ErrNoRows) {
		var existingSubject string
		pErr := tx.QueryRow(`SELECT subject FROM user_sso_identities WHERE user_id = ? AND provider_id = ?`,
			userID, in.ProviderID).Scan(&existingSubject)
		if pErr == nil && existingSubject != in.Subject {
			return ErrSSOProviderBound
		} else if pErr != nil && !errors.Is(pErr, sql.ErrNoRows) {
			return pErr
		}
		if _, err := tx.Exec(`INSERT INTO user_sso_identities
		  (user_id, provider_id, issuer, subject, external_identifier, external_email, avatar_url, created_at, updated_at)
		  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			userID, in.ProviderID, in.Issuer, in.Subject,
			strings.TrimSpace(in.ExternalIdentifier), strings.TrimSpace(in.ExternalEmail),
			strings.TrimSpace(in.AvatarURL), now, now); err != nil {
			msg := err.Error()
			if strings.Contains(msg, "user_sso_identities.provider_id, user_sso_identities.subject") {
				return ErrOIDCIdentityTaken
			}
			if strings.Contains(msg, "user_sso_identities.user_id, user_sso_identities.provider_id") {
				return ErrSSOProviderBound
			}
			return err
		}
	} else {
		return err
	}

	// 补齐空邮箱与空头像。
	nextEmail := currentEmail
	if nextEmail == "" && strings.TrimSpace(in.ExternalEmail) != "" {
		nextEmail = strings.TrimSpace(in.ExternalEmail)
	}
	nextAvatar := currentAvatar
	if nextAvatar == "" && strings.TrimSpace(in.AvatarURL) != "" {
		nextAvatar = strings.TrimSpace(in.AvatarURL)
	}
	if nextEmail != currentEmail || nextAvatar != currentAvatar {
		if _, err := tx.Exec(`UPDATE users SET email = ?, avatar_url = ?, updated_at = ? WHERE id = ?`,
			nextEmail, nextAvatar, now, userID); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// UnbindSSOIdentity 解除用户在指定 SSO 提供商上的绑定。
func (s *Service) UnbindSSOIdentity(userID int64, providerID string) error {
	providerID = strings.TrimSpace(providerID)
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	var legacySub string
	if err := tx.QueryRow(`SELECT oidc_sub FROM users WHERE id = ?`, userID).Scan(&legacySub); errors.Is(err, sql.ErrNoRows) {
		return ErrNotFound
	} else if err != nil {
		return err
	}

	var removedSub string
	_ = tx.QueryRow(`SELECT subject FROM user_sso_identities WHERE user_id = ? AND provider_id = ?`, userID, providerID).Scan(&removedSub)

	res, err := tx.Exec(`DELETE FROM user_sso_identities WHERE user_id = ? AND provider_id = ?`, userID, providerID)
	if err != nil {
		return err
	}
	deleted, _ := res.RowsAffected()
	if deleted == 0 {
		// 兼容旧数据：若只存在 users.oidc_sub 且正在解绑 default-oidc，允许清理。
		if providerID == "default-oidc" && legacySub != "" {
			if _, err := tx.Exec(`UPDATE users SET oidc_iss = '', oidc_sub = '', updated_at = ? WHERE id = ?`,
				time.Now().UTC(), userID); err != nil {
				return err
			}
			return tx.Commit()
		}
		return ErrSSOIdentityNotFound
	}
	if legacySub != "" && (removedSub == legacySub || providerID == "default-oidc") {
		if _, err := tx.Exec(`UPDATE users SET oidc_iss = '', oidc_sub = '', updated_at = ? WHERE id = ?`,
			time.Now().UTC(), userID); err != nil {
			return err
		}
	}
	return tx.Commit()
}

// ListSSOIdentities 列出单个用户的全部 SSO 绑定记录。
func (s *Service) ListSSOIdentities(userID int64) ([]models.UserSSOIdentity, error) {
	rows, err := s.readDB().Query(`SELECT
	    usi.provider_id, p.name, p.type, p.template, p.enabled,
	    usi.external_identifier, usi.external_email, usi.avatar_url, usi.created_at
	  FROM user_sso_identities usi
	  JOIN sso_providers p ON p.id = usi.provider_id
	  WHERE usi.user_id = ?
	  ORDER BY p.sort_order ASC, usi.created_at ASC`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	out := make([]models.UserSSOIdentity, 0)
	for rows.Next() {
		var item models.UserSSOIdentity
		if err := rows.Scan(
			&item.ProviderID, &item.ProviderName, &item.ProviderType, &item.ProviderTemplate, &item.ProviderEnabled,
			&item.ExternalIdentifier, &item.ExternalEmail, &item.AvatarURL, &item.BoundAt,
		); err != nil {
			return nil, err
		}
		out = append(out, item)
	}
	return out, rows.Err()
}

// ListSSOIdentitiesByUsers 批量读取多个用户的 SSO 绑定，避免用户列表 N+1 查询。
func (s *Service) ListSSOIdentitiesByUsers(userIDs []int64) (map[int64][]models.UserSSOIdentity, error) {
	out := make(map[int64][]models.UserSSOIdentity, len(userIDs))
	if len(userIDs) == 0 {
		return out, nil
	}
	placeholders := make([]string, len(userIDs))
	args := make([]any, len(userIDs))
	for i, id := range userIDs {
		placeholders[i] = "?"
		args[i] = id
	}
	rows, err := s.readDB().Query(`SELECT
	    usi.user_id, usi.provider_id, p.name, p.type, p.template, p.enabled,
	    usi.external_identifier, usi.external_email, usi.avatar_url, usi.created_at
	  FROM user_sso_identities usi
	  JOIN sso_providers p ON p.id = usi.provider_id
	  WHERE usi.user_id IN (`+strings.Join(placeholders, ",")+`)
	  ORDER BY p.sort_order ASC, usi.created_at ASC`, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var uid int64
		var item models.UserSSOIdentity
		if err := rows.Scan(
			&uid, &item.ProviderID, &item.ProviderName, &item.ProviderType, &item.ProviderTemplate, &item.ProviderEnabled,
			&item.ExternalIdentifier, &item.ExternalEmail, &item.AvatarURL, &item.BoundAt,
		); err != nil {
			return nil, err
		}
		out[uid] = append(out[uid], item)
	}
	return out, rows.Err()
}

// CreateSSOUser 在事务内创建无密码普通账号并写入首个 SSO 身份绑定。
func (s *Service) CreateSSOUser(username, displayName, email, avatarURL string, in SSOIdentityInput) (*models.User, error) {
	username = strings.TrimSpace(username)
	if !usernameRe.MatchString(username) {
		return nil, ErrInvalidUsername
	}
	if strings.TrimSpace(in.ProviderID) == "" || strings.TrimSpace(in.Subject) == "" {
		return nil, fmt.Errorf("SSO 提供商与外部主体标识不能为空")
	}
	if displayName = strings.TrimSpace(displayName); displayName == "" {
		displayName = username
	}
	email = strings.TrimSpace(email)
	avatarURL = strings.TrimSpace(avatarURL)

	now := time.Now().UTC()
	for range 5 {
		publicID := auth.NewPublicID("u")
		tx, err := s.db.Begin()
		if err != nil {
			return nil, err
		}
		res, err := tx.Exec(`INSERT INTO users
		  (user_public_id, username, display_name, password_hash, role, is_disabled, email, avatar_url, created_at, updated_at)
		  VALUES (?, ?, ?, '', ?, 0, ?, ?, ?, ?)`,
			publicID, username, displayName, models.RoleUser, email, avatarURL, now, now)
		if err != nil {
			_ = tx.Rollback()
			msg := err.Error()
			if strings.Contains(msg, "users.username") {
				return nil, ErrUsernameTaken
			}
			if strings.Contains(msg, "users.user_public_id") {
				continue
			}
			return nil, fmt.Errorf("创建 SSO 用户失败: %w", err)
		}
		userID, _ := res.LastInsertId()
		if _, err := tx.Exec(`INSERT INTO user_sso_identities
		  (user_id, provider_id, issuer, subject, external_identifier, external_email, avatar_url, created_at, updated_at)
		  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			userID, in.ProviderID, in.Issuer, in.Subject,
			strings.TrimSpace(in.ExternalIdentifier), strings.TrimSpace(in.ExternalEmail),
			strings.TrimSpace(in.AvatarURL), now, now); err != nil {
			_ = tx.Rollback()
			if strings.Contains(err.Error(), "user_sso_identities.provider_id, user_sso_identities.subject") {
				return nil, ErrOIDCIdentityTaken
			}
			return nil, fmt.Errorf("写入 SSO 身份绑定失败: %w", err)
		}
		if err := tx.Commit(); err != nil {
			return nil, err
		}
		return s.GetByID(userID)
	}
	return nil, fmt.Errorf("生成 user_public_id 失败")
}

// SyncSSOProfile 在 SSO 登录成功后刷新外部头像（非空即更新）并按需补齐空邮箱，同时刷新身份表元数据。
func (s *Service) SyncSSOProfile(userID int64, in SSOIdentityInput) error {
	now := time.Now().UTC()
	avatar := strings.TrimSpace(in.AvatarURL)
	email := strings.TrimSpace(in.ExternalEmail)
	extID := strings.TrimSpace(in.ExternalIdentifier)
	if in.ProviderID != "" && in.Subject != "" {
		_, _ = s.db.Exec(`UPDATE user_sso_identities
		  SET external_identifier = CASE WHEN ? != '' THEN ? ELSE external_identifier END,
		      external_email = CASE WHEN ? != '' THEN ? ELSE external_email END,
		      avatar_url = CASE WHEN ? != '' THEN ? ELSE avatar_url END,
		      updated_at = ?
		  WHERE user_id = ? AND provider_id = ? AND subject = ?`,
			extID, extID, email, email, avatar, avatar, now, userID, in.ProviderID, in.Subject)
	}
	if avatar == "" && email == "" {
		return nil
	}
	_, err := s.db.Exec(`UPDATE users
	  SET avatar_url = CASE WHEN ? != '' THEN ? ELSE avatar_url END,
	      email = CASE WHEN email = '' AND ? != '' THEN ? ELSE email END,
	      updated_at = ?
	  WHERE id = ?`,
		avatar, avatar, email, email, now, userID)
	return err
}

// CreateOIDCUser 由 IdP 身份（JIT）创建无密码本地账号：角色固定 user，
// 密码哈希为空串使其天然无法通过密码登录。
func (s *Service) CreateOIDCUser(username, displayName, email, issuer, subject string) (*models.User, error) {
	username = strings.TrimSpace(username)
	if !usernameRe.MatchString(username) {
		return nil, ErrInvalidUsername
	}
	if displayName = strings.TrimSpace(displayName); displayName == "" {
		displayName = username
	}
	email = strings.TrimSpace(email)

	now := time.Now().UTC()
	for range 5 {
		publicID := auth.NewPublicID("u")
		res, err := s.db.Exec(`INSERT INTO users
	  (user_public_id, username, display_name, password_hash, role, is_disabled, email, oidc_iss, oidc_sub, created_at, updated_at)
	  VALUES (?, ?, ?, '', ?, 0, ?, ?, ?, ?, ?)`,
			publicID, username, displayName, models.RoleUser, email, issuer, subject, now, now)
		if err != nil {
			msg := err.Error()
			if strings.Contains(msg, "users.username") {
				return nil, ErrUsernameTaken
			}
			if strings.Contains(msg, "users.oidc_iss") {
				return nil, ErrOIDCIdentityTaken
			}
			if strings.Contains(msg, "users.user_public_id") {
				continue
			}
			return nil, fmt.Errorf("创建 SSO 用户失败: %w", err)
		}
		id, _ := res.LastInsertId()
		return s.GetByID(id)
	}
	return nil, fmt.Errorf("生成 user_public_id 失败")
}

// HasPassword 返回账号是否设置了本地密码（SSO 建号账号为 false）。
func (s *Service) HasPassword(id int64) (bool, error) {
	var hash string
	err := s.db.QueryRow(`SELECT password_hash FROM users WHERE id = ?`, id).Scan(&hash)
	if errors.Is(err, sql.ErrNoRows) {
		return false, ErrNotFound
	}
	return hash != "", err
}

const userColumns = `id, user_public_id, username, display_name, role, is_disabled, quota_bytes, email, avatar_url, oidc_iss, oidc_sub, EXISTS(SELECT 1 FROM user_sso_identities usi WHERE usi.user_id = users.id), created_at, updated_at`

func userColumnsWithAlias(alias string) string {
	return alias + `.id, ` + alias + `.user_public_id, ` + alias + `.username, ` + alias + `.display_name, ` + alias + `.role, ` + alias + `.is_disabled, ` + alias + `.quota_bytes, ` + alias + `.email, ` + alias + `.avatar_url, ` + alias + `.oidc_iss, ` + alias + `.oidc_sub, EXISTS(SELECT 1 FROM user_sso_identities usi2 WHERE usi2.user_id = ` + alias + `.id), ` + alias + `.created_at, ` + alias + `.updated_at`
}

func scanUser(row interface{ Scan(...any) error }) (*models.User, error) {
	var u models.User
	var hasMultiSSO bool
	err := row.Scan(&u.ID, &u.UserPublicID, &u.Username, &u.DisplayName, &u.Role, &u.IsDisabled, &u.QuotaBytes,
		&u.Email, &u.AvatarURL, &u.OIDCIssuer, &u.OIDCSubject, &hasMultiSSO, &u.CreatedAt, &u.UpdatedAt)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	}
	if err != nil {
		return nil, err
	}
	u.SSOBound = u.OIDCSubject != "" || hasMultiSSO
	return &u, nil
}

// GetByID 按内部 ID 查询用户。
func (s *Service) GetByID(id int64) (*models.User, error) {
	return scanUser(s.db.QueryRow(`SELECT `+userColumns+` FROM users WHERE id = ?`, id))
}

// GetByUsername 按登录名查询用户。
func (s *Service) GetByUsername(username string) (*models.User, error) {
	return scanUser(s.db.QueryRow(`SELECT `+userColumns+` FROM users WHERE username = ?`, username))
}

// PasswordHashByUsername 返回用户密码哈希（仅登录校验使用）。
func (s *Service) PasswordHashByUsername(username string) (string, error) {
	var hash string
	err := s.db.QueryRow(`SELECT password_hash FROM users WHERE username = ?`, username).Scan(&hash)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return hash, err
}

// PasswordHashByID 返回用户密码哈希（修改密码校验旧密码使用）。
func (s *Service) PasswordHashByID(id int64) (string, error) {
	var hash string
	err := s.db.QueryRow(`SELECT password_hash FROM users WHERE id = ?`, id).Scan(&hash)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	return hash, err
}

// List 返回全部用户（MVP 用户量小，不分页）。
func (s *Service) List() ([]*models.User, error) {
	rows, err := s.db.Query(`SELECT ` + userColumns + ` FROM users ORDER BY id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []*models.User
	for rows.Next() {
		u, err := scanUser(rows)
		if err != nil {
			return nil, err
		}
		out = append(out, u)
	}
	return out, rows.Err()
}

// SetDisabled 启用/禁用用户。
func (s *Service) SetDisabled(id int64, disabled bool) error {
	res, err := s.db.Exec(`UPDATE users SET is_disabled = ?, updated_at = ? WHERE id = ?`,
		disabled, time.Now().UTC(), id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

// Delete 删除用户及其关联系统数据（Session、Token、策略绑定、偏好）。
// 不触碰任何真实文件。
func (s *Service) Delete(id int64) error {
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if _, err := tx.Exec(`UPDATE file_records SET owner_user_id = NULL, owner_type = ?, updated_at = ? WHERE owner_user_id = ?`,
		models.FileOwnerUnowned, time.Now().UTC(), id); err != nil {
		return err
	}
	// 删除账号不删除真实图片。原用户图片继续保留公开地址，并转为无账号
	// 归属的图片，之后可由管理员按匿名/无主图片处理。
	if _, err := tx.Exec(`UPDATE images SET owner_user_id = NULL, owner_type = ? WHERE owner_user_id = ?`,
		models.ImageOwnerAnonymous, id); err != nil {
		return err
	}
	// 审计历史必须保留，但不能继续引用即将删除的用户行。
	if _, err := tx.Exec(`UPDATE audit_logs SET actor_user_id = NULL WHERE actor_user_id = ?`, id); err != nil {
		return err
	}

	for _, q := range []string{
		`DELETE FROM sessions WHERE user_id = ?`,
		`DELETE FROM user_tokens WHERE user_id = ?`,
		`DELETE FROM image_bed_tokens WHERE user_id = ?`,
		`DELETE FROM s3_credentials WHERE owner_user_id = ?`,
		`DELETE FROM user_access_policies WHERE user_id = ?`,
		`DELETE FROM user_preferences WHERE user_id = ?`,
		`DELETE FROM user_sso_identities WHERE user_id = ?`,
	} {
		if _, err := tx.Exec(q, id); err != nil {
			return err
		}
	}
	res, err := tx.Exec(`DELETE FROM users WHERE id = ?`, id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return tx.Commit()
}

// SetQuota 设置用户拥有文件的硬配额；0 表示不限。
func (s *Service) SetQuota(id, quotaBytes int64) error {
	if quotaBytes < 0 {
		return ErrQuotaInvalid
	}
	res, err := s.db.Exec(`UPDATE users SET quota_bytes = ?, updated_at = ? WHERE id = ?`, quotaBytes, time.Now().UTC(), id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

// UpdateDisplayName 修改展示名。
func (s *Service) UpdateDisplayName(id int64, displayName string) error {
	displayName = strings.TrimSpace(displayName)
	if displayName == "" {
		return fmt.Errorf("显示名不能为空")
	}
	res, err := s.db.Exec(`UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?`,
		displayName, time.Now().UTC(), id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	return nil
}

// UpdatePassword 修改密码并撤销该用户全部登录 Session。
// CLI 密码重置等账号恢复入口使用此方法。
func (s *Service) UpdatePassword(id int64, newPassword string) error {
	return s.updatePassword(id, newPassword, "")
}

// UpdatePasswordKeepingSession 修改密码并仅保留当前登录 Session。
// 调用方负责校验旧密码以及传入属于该用户的 Session ID。
func (s *Service) UpdatePasswordKeepingSession(id int64, newPassword, keepSessionID string) error {
	if keepSessionID == "" {
		return s.UpdatePassword(id, newPassword)
	}
	return s.updatePassword(id, newPassword, keepSessionID)
}

func (s *Service) updatePassword(id int64, newPassword, keepSessionID string) error {
	if len(newPassword) < 8 {
		return ErrWeakPassword
	}
	hash, err := auth.HashPassword(newPassword)
	if err != nil {
		return err
	}
	tx, err := s.db.Begin()
	if err != nil {
		return err
	}
	defer tx.Rollback()
	res, err := tx.Exec(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`,
		hash, time.Now().UTC(), id)
	if err != nil {
		return err
	}
	if n, _ := res.RowsAffected(); n == 0 {
		return ErrNotFound
	}
	if keepSessionID == "" {
		_, err = tx.Exec(`DELETE FROM sessions WHERE user_id = ?`, id)
	} else {
		_, err = tx.Exec(`DELETE FROM sessions WHERE user_id = ? AND session_id <> ?`, id, auth.HashToken(keepSessionID))
	}
	if err != nil {
		return err
	}
	return tx.Commit()
}

// RevokeCredentials atomically revokes every login and long-lived client
// credential for a user without disabling the account or touching files.
func (s *Service) RevokeCredentials(id int64) (*RevokedCredentials, error) {
	tx, err := s.db.Begin()
	if err != nil {
		return nil, err
	}
	defer tx.Rollback()
	var exists int
	if err := tx.QueryRow(`SELECT 1 FROM users WHERE id = ?`, id).Scan(&exists); errors.Is(err, sql.ErrNoRows) {
		return nil, ErrNotFound
	} else if err != nil {
		return nil, err
	}

	result := &RevokedCredentials{}
	for _, item := range []struct {
		query string
		count *int64
	}{
		{`DELETE FROM sessions WHERE user_id = ?`, &result.Sessions},
		{`DELETE FROM user_tokens WHERE user_id = ?`, &result.WebDAVTokens},
		{`DELETE FROM image_bed_tokens WHERE user_id = ?`, &result.ImageBedTokens},
		{`DELETE FROM s3_credentials WHERE owner_user_id = ?`, &result.S3Credentials},
	} {
		res, err := tx.Exec(item.query, id)
		if err != nil {
			return nil, err
		}
		if *item.count, err = res.RowsAffected(); err != nil {
			return nil, err
		}
	}
	if err := tx.Commit(); err != nil {
		return nil, err
	}
	return result, nil
}

// CountAdmins 返回未禁用的超级管理员数量。
func (s *Service) CountAdmins() (int64, error) {
	var n int64
	err := s.db.QueryRow(`SELECT COUNT(*) FROM users WHERE role = ? AND is_disabled = 0`,
		models.RoleSuperAdmin).Scan(&n)
	return n, err
}
