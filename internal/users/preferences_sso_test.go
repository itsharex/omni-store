package users

import (
	"errors"
	"testing"

	"github.com/omni-store/omnistore/internal/models"
)

// TestSSOIdentityLookupsAndCount 覆盖 SSO 绑定后的读取路径：
// GetBySSOIdentity / HasSSOIdentityForProvider / CountSSOIdentities 必须与 BindSSOIdentity 写入保持一致。
func TestSSOIdentityLookupsAndCount(t *testing.T) {
	service := newOIDCService(t)
	user, err := service.Create("lookup", "Lookup", "lookup-password-1", models.RoleUser)
	if err != nil {
		t.Fatal(err)
	}

	if count, err := service.CountSSOIdentities(user.ID); err != nil || count != 0 {
		t.Fatalf("CountSSOIdentities without binding: count=%d err=%v", count, err)
	}
	if bound, err := service.HasSSOIdentityForProvider(user.ID, "casdoor"); err != nil || bound {
		t.Fatalf("HasSSOIdentityForProvider without binding: bound=%v err=%v", bound, err)
	}
	if _, err := service.GetBySSOIdentity("casdoor", "sub-1"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("GetBySSOIdentity without binding: expected ErrNotFound, got %v", err)
	}

	if _, err := service.db.Exec(`INSERT INTO sso_providers
	  (id, name, type, template, enabled, created_at, updated_at)
	  VALUES ('casdoor', 'Casdoor', 'oidc', 'casdoor', 1, datetime('now'), datetime('now'))`); err != nil {
		t.Fatal(err)
	}
	if err := service.BindSSOIdentity(user.ID, SSOIdentityInput{
		ProviderID:         "casdoor",
		Issuer:             "https://casdoor.test",
		Subject:            "sub-1",
		ExternalIdentifier: "lookup",
		ExternalEmail:      "lookup@example.com",
	}); err != nil {
		t.Fatalf("BindSSOIdentity: %v", err)
	}

	found, err := service.GetBySSOIdentity("casdoor", "sub-1")
	if err != nil {
		t.Fatalf("GetBySSOIdentity after bind: %v", err)
	}
	if found.ID != user.ID {
		t.Fatalf("GetBySSOIdentity returned user %d, want %d", found.ID, user.ID)
	}
	if bound, err := service.HasSSOIdentityForProvider(user.ID, "casdoor"); err != nil || !bound {
		t.Fatalf("HasSSOIdentityForProvider after bind: bound=%v err=%v", bound, err)
	}
	if bound, err := service.HasSSOIdentityForProvider(user.ID, "github"); err != nil || bound {
		t.Fatalf("HasSSOIdentityForProvider for unbound provider: bound=%v err=%v", bound, err)
	}
	if count, err := service.CountSSOIdentities(user.ID); err != nil || count != 1 {
		t.Fatalf("CountSSOIdentities after bind: count=%d err=%v", count, err)
	}
	if _, err := service.GetBySSOIdentity("casdoor", "other-sub"); !errors.Is(err, ErrNotFound) {
		t.Fatalf("GetBySSOIdentity for unknown subject: expected ErrNotFound, got %v", err)
	}
}

// TestCountSSOIdentitiesFallsBackToLegacySubject 覆盖 2.0 单提供商时代的 oidc_sub 兼容分支。
func TestCountSSOIdentitiesFallsBackToLegacySubject(t *testing.T) {
	service := newOIDCService(t)
	user, err := service.Create("legacy", "Legacy", "legacy-password-1", models.RoleUser)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := service.db.Exec(`UPDATE users SET oidc_sub = ? WHERE id = ?`, "legacy-sub", user.ID); err != nil {
		t.Fatal(err)
	}
	if count, err := service.CountSSOIdentities(user.ID); err != nil || count != 1 {
		t.Fatalf("CountSSOIdentities with legacy oidc_sub: count=%d err=%v", count, err)
	}
	if _, err := service.CountSSOIdentities(user.ID + 9999); !errors.Is(err, ErrNotFound) {
		t.Fatalf("CountSSOIdentities for missing user: expected ErrNotFound, got %v", err)
	}
}

// TestPreferencesDefaultsAndThemeUpdates 覆盖账号级外观偏好：首次读取不建行、校验非法主题、写入后可读回。
func TestPreferencesDefaultsAndThemeUpdates(t *testing.T) {
	service := newOIDCService(t)
	user, err := service.Create("themer", "Themer", "themer-password-1", models.RoleUser)
	if err != nil {
		t.Fatal(err)
	}

	prefs, err := service.Preferences(user.ID)
	if err != nil {
		t.Fatalf("Preferences default: %v", err)
	}
	if prefs.Theme != models.ThemeSystem {
		t.Fatalf("default theme = %q, want %q", prefs.Theme, models.ThemeSystem)
	}
	if !prefs.UpdatedAt.IsZero() {
		t.Fatalf("default preferences should not carry updated_at: %v", prefs.UpdatedAt)
	}

	updated, err := service.SetPreferencesTheme(user.ID, models.ThemeDark)
	if err != nil {
		t.Fatalf("SetPreferencesTheme: %v", err)
	}
	if updated.Theme != models.ThemeDark || updated.UpdatedAt.IsZero() {
		t.Fatalf("unexpected written preferences: %+v", updated)
	}
	if prefs, err := service.Preferences(user.ID); err != nil || prefs.Theme != models.ThemeDark {
		t.Fatalf("Preferences after write: theme=%q err=%v", prefs.Theme, err)
	}
	if _, err := service.SetPreferencesTheme(user.ID, "neon"); !errors.Is(err, ErrInvalidTheme) {
		t.Fatalf("SetPreferencesTheme with invalid theme: expected ErrInvalidTheme, got %v", err)
	}
}
