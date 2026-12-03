package sources

import (
	"errors"
	"path/filepath"
	"testing"

	"github.com/omni-store/omnistore/internal/db"
	"github.com/omni-store/omnistore/internal/models"
	"github.com/omni-store/omnistore/internal/users"
)

// TestCanReadPathAndSubtreeHonorPathRules 覆盖 CanReadPath / CanReadSubtree 的路径级判定、
// 非法路径报错、管理员放行以及禁用源一律不返回权限。
func TestCanReadPathAndSubtreeHonorPathRules(t *testing.T) {
	base := t.TempDir()
	dataDir := filepath.Join(base, "data")
	conn, err := db.Open(filepath.Join(dataDir, "omnistore.db"))
	if err != nil {
		t.Fatalf("open database: %v", err)
	}
	t.Cleanup(func() { _ = conn.Close() })

	userService := users.NewService(conn)
	user, err := userService.Create("reader", "Reader", "reader-password-1", models.RoleUser)
	if err != nil {
		t.Fatalf("create user: %v", err)
	}
	admin, err := userService.Create("root", "Root", "root-password-1", models.RoleSuperAdmin)
	if err != nil {
		t.Fatalf("create admin: %v", err)
	}

	service := NewService(conn, dataDir)
	source := createPolicyTestSource(t, service, base, "paths")
	if _, err := service.CreatePolicy(PolicyInput{
		Name:    "Path readers",
		UserIDs: []int64{user.ID},
		Sources: []PolicySourceInput{{
			SourceKey: source.Key, Permission: models.PermissionReadOnly,
			PathRules: []PolicyPathRuleInput{{PathPrefix: "team", Permission: models.PermissionReadWrite}},
		}},
	}); err != nil {
		t.Fatalf("create policy: %v", err)
	}

	readCases := []struct {
		path string
		want bool
	}{
		{"", true},
		{"team", true},
		{"team/sub/file.txt", true},
		{"teamwork/file.txt", true},
	}
	for _, tc := range readCases {
		allowed, err := service.CanReadPath(user, source.Key, tc.path)
		if err != nil || allowed != tc.want {
			t.Fatalf("CanReadPath(%q): allowed=%v want=%v err=%v", tc.path, allowed, tc.want, err)
		}
	}
	if _, err := service.CanReadPath(user, source.Key, "../escape"); err == nil {
		t.Fatal("CanReadPath should reject an unnormalized path")
	}
	if _, err := service.CanReadPath(user, "missing-source", ""); !errors.Is(err, ErrNotFound) {
		t.Fatalf("CanReadPath on missing source: expected ErrNotFound, got %v", err)
	}

	if allowed, err := service.CanReadSubtree(user, source.Key, "team"); err != nil || !allowed {
		t.Fatalf("CanReadSubtree: allowed=%v err=%v", allowed, err)
	}
	if _, err := service.CanReadSubtree(user, source.Key, "../escape"); err == nil {
		t.Fatal("CanReadSubtree should reject an unnormalized path")
	}
	if allowed, err := service.CanReadSubtree(admin, source.Key, ""); err != nil || !allowed {
		t.Fatalf("admin CanReadSubtree: allowed=%v err=%v", allowed, err)
	}

	if err := service.SetDisabled(source.Key, true); err != nil {
		t.Fatalf("SetDisabled: %v", err)
	}
	if err := service.SetDisabled("missing-source", true); !errors.Is(err, ErrNotFound) {
		t.Fatalf("SetDisabled on missing source: expected ErrNotFound, got %v", err)
	}
	if permission, err := service.PermissionAtPath(admin, source.Key, ""); err != nil || permission != "" {
		t.Fatalf("disabled source should grant nothing: permission=%q err=%v", permission, err)
	}
	if allowed, err := service.CanReadPath(user, source.Key, ""); err != nil || allowed {
		t.Fatalf("disabled source should deny CanReadPath: allowed=%v err=%v", allowed, err)
	}
	if allowed, err := service.CanReadSubtree(user, source.Key, ""); err != nil || allowed {
		t.Fatalf("disabled source should deny CanReadSubtree: allowed=%v err=%v", allowed, err)
	}
}
