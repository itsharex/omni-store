package security

import (
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"syscall"
	"testing"
)

// newTestSourceRoot 在临时目录上打开一个 SourceRoot，并在测试结束时关闭。
func newTestSourceRoot(t *testing.T) (*SourceRoot, string) {
	t.Helper()
	dir := t.TempDir()
	sr, err := OpenSourceRoot(dir)
	if err != nil {
		t.Fatalf("OpenSourceRoot(%q): %v", dir, err)
	}
	t.Cleanup(func() { _ = sr.Close() })
	return sr, dir
}

func TestOpenSourceRootRejectsMissingDirectory(t *testing.T) {
	sr, err := OpenSourceRoot(filepath.Join(t.TempDir(), "missing"))
	if err == nil {
		_ = sr.Close()
		t.Fatal("expected error opening missing root directory")
	}
}

func TestSourceRootCloseAndRootPath(t *testing.T) {
	dir := t.TempDir()
	sr, err := OpenSourceRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	if got, want := sr.RootPath(), filepath.Clean(dir); got != want {
		t.Fatalf("RootPath() = %q, want %q", got, want)
	}
	if err := sr.Close(); err != nil {
		t.Fatalf("Close(): %v", err)
	}

	var nilRoot *SourceRoot
	if err := nilRoot.Close(); err != nil {
		t.Fatalf("nil SourceRoot Close(): %v", err)
	}
	if err := (&SourceRoot{}).Close(); err != nil {
		t.Fatalf("empty SourceRoot Close(): %v", err)
	}
}

func TestSourceRootMkdirAndMkdirAll(t *testing.T) {
	sr, dir := newTestSourceRoot(t)

	if err := sr.Mkdir("single", 0o755); err != nil {
		t.Fatalf("Mkdir: %v", err)
	}
	if info, err := os.Stat(filepath.Join(dir, "single")); err != nil || !info.IsDir() {
		t.Fatalf("Mkdir did not create directory: %v", err)
	}
	if err := sr.Mkdir("single", 0o755); err == nil {
		t.Fatal("expected error recreating existing directory")
	}

	if err := sr.MkdirAll("a/b/c", 0o755); err != nil {
		t.Fatalf("MkdirAll: %v", err)
	}
	if info, err := os.Stat(filepath.Join(dir, "a", "b", "c")); err != nil || !info.IsDir() {
		t.Fatalf("MkdirAll did not create nested directories: %v", err)
	}
	if err := sr.MkdirAll("a/b/c", 0o755); err != nil {
		t.Fatalf("MkdirAll on existing tree should be a no-op: %v", err)
	}
	if err := sr.MkdirAll("", 0o755); err != nil {
		t.Fatalf("MkdirAll(\"\") should be a no-op: %v", err)
	}
}

func TestSourceRootRejectsSymlinkedSegments(t *testing.T) {
	sr, dir := newTestSourceRoot(t)
	outside := t.TempDir()

	if err := os.Symlink(outside, filepath.Join(dir, "link")); err != nil {
		t.Skipf("symlink unavailable: %v", err)
	}

	if err := sr.Mkdir("link/sub", 0o755); !errors.Is(err, ErrSymlink) {
		t.Fatalf("Mkdir through symlink: expected ErrSymlink, got %v", err)
	}
	if err := sr.MkdirAll("link/sub", 0o755); !errors.Is(err, ErrSymlink) {
		t.Fatalf("MkdirAll through symlink: expected ErrSymlink, got %v", err)
	}
	if _, err := sr.Lstat("link/anything"); !errors.Is(err, ErrSymlink) {
		t.Fatalf("Lstat through symlink: expected ErrSymlink, got %v", err)
	}
	if _, err := sr.ReadDir("link"); !errors.Is(err, ErrSymlink) {
		t.Fatalf("ReadDir on symlink: expected ErrSymlink, got %v", err)
	}
	if err := sr.Remove("link"); !errors.Is(err, ErrSymlink) {
		t.Fatalf("Remove of symlink: expected ErrSymlink, got %v", err)
	}
	if err := sr.RemoveAll("link"); !errors.Is(err, ErrSymlink) {
		t.Fatalf("RemoveAll of symlink: expected ErrSymlink, got %v", err)
	}
	if err := sr.SyncDir("link"); !errors.Is(err, ErrSymlink) {
		t.Fatalf("SyncDir on symlink: expected ErrSymlink, got %v", err)
	}
	if err := sr.Rename("link", "other"); !errors.Is(err, ErrSymlink) {
		t.Fatalf("Rename with symlink source: expected ErrSymlink, got %v", err)
	}
	if err := sr.Rename("other", "link/target"); !errors.Is(err, ErrSymlink) {
		t.Fatalf("Rename with symlink target parent: expected ErrSymlink, got %v", err)
	}
	if _, _, err := sr.OpenNoFollow("link/secret.txt"); !errors.Is(err, ErrSymlink) {
		t.Fatalf("OpenNoFollow through symlink: expected ErrSymlink, got %v", err)
	}
	if _, err := sr.OpenFileNoFollow("link/new.txt", os.O_CREATE|os.O_WRONLY, 0o644); !errors.Is(err, ErrSymlink) {
		t.Fatalf("OpenFileNoFollow through symlink: expected ErrSymlink, got %v", err)
	}
	if _, err := os.Stat(filepath.Join(outside, "new.txt")); !os.IsNotExist(err) {
		t.Fatalf("file was created outside the source root: %v", err)
	}
}

func TestSourceRootLstatAndLstatRaw(t *testing.T) {
	sr, dir := newTestSourceRoot(t)

	if err := os.WriteFile(filepath.Join(dir, "file.txt"), []byte("data"), 0o600); err != nil {
		t.Fatal(err)
	}

	info, err := sr.Lstat("file.txt")
	if err != nil {
		t.Fatalf("Lstat: %v", err)
	}
	if info.IsDir() {
		t.Fatal("Lstat reported a directory for a regular file")
	}
	if _, err := sr.Lstat("missing.txt"); !os.IsNotExist(err) {
		t.Fatalf("Lstat on missing file: expected not exist, got %v", err)
	}
	if info, err := sr.LstatRaw(""); err != nil || !info.IsDir() {
		t.Fatalf("LstatRaw(\"\") should return root dir info: info=%v err=%v", info, err)
	}
	if _, err := sr.LstatRaw("missing/dir/file.txt"); !os.IsNotExist(err) {
		t.Fatalf("LstatRaw on missing tree: expected not exist, got %v", err)
	}

	if err := os.Symlink(filepath.Join(dir, "file.txt"), filepath.Join(dir, "file-link")); err != nil {
		t.Skipf("symlink unavailable: %v", err)
	}
	if _, err := sr.Lstat("file-link"); !errors.Is(err, ErrSymlink) {
		t.Fatalf("Lstat on symlink: expected ErrSymlink, got %v", err)
	}
	// LstatRaw 允许返回最终条目自身是软链接的 FileInfo（供 List/Stat 识别 TypeUnsupported）。
	linkInfo, err := sr.LstatRaw("file-link")
	if err != nil {
		t.Fatalf("LstatRaw on symlink should succeed: %v", err)
	}
	if linkInfo.Mode()&os.ModeSymlink == 0 {
		t.Fatal("LstatRaw did not report symlink mode")
	}
	if err := os.Symlink(dir, filepath.Join(dir, "dir-link")); err != nil {
		t.Skipf("symlink unavailable: %v", err)
	}
	if _, err := sr.LstatRaw("dir-link/file.txt"); !errors.Is(err, ErrSymlink) {
		t.Fatalf("LstatRaw under symlink parent: expected ErrSymlink, got %v", err)
	}
}

func TestSourceRootReadDir(t *testing.T) {
	sr, dir := newTestSourceRoot(t)

	if err := os.MkdirAll(filepath.Join(dir, "sub"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "sub", "a.txt"), []byte("a"), 0o600); err != nil {
		t.Fatal(err)
	}

	entries, err := sr.ReadDir("")
	if err != nil {
		t.Fatalf("ReadDir root: %v", err)
	}
	if len(entries) != 1 || entries[0].Name() != "sub" {
		t.Fatalf("ReadDir root returned %d entries", len(entries))
	}

	entries, err = sr.ReadDir("sub")
	if err != nil {
		t.Fatalf("ReadDir sub: %v", err)
	}
	if len(entries) != 1 || entries[0].Name() != "a.txt" {
		t.Fatalf("ReadDir sub returned unexpected entries: %v", entries)
	}

	if _, err := sr.ReadDir("nope"); !os.IsNotExist(err) {
		t.Fatalf("ReadDir on missing dir: expected not exist, got %v", err)
	}
	if _, err := sr.ReadDir("sub/a.txt"); err == nil {
		t.Fatal("ReadDir on regular file should fail")
	}
}

func TestSourceRootOpenNoFollow(t *testing.T) {
	sr, dir := newTestSourceRoot(t)

	if err := os.MkdirAll(filepath.Join(dir, "sub"), 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "sub", "file.txt"), []byte("content"), 0o600); err != nil {
		t.Fatal(err)
	}

	f, info, err := sr.OpenNoFollow("sub/file.txt")
	if err != nil {
		t.Fatalf("OpenNoFollow: %v", err)
	}
	defer f.Close()
	if info.Size() != int64(len("content")) {
		t.Fatalf("unexpected size %d", info.Size())
	}
	buf := make([]byte, info.Size())
	if _, err := f.Read(buf); err != nil {
		t.Fatalf("read: %v", err)
	}
	if string(buf) != "content" {
		t.Fatalf("unexpected content %q", string(buf))
	}

	if _, _, err := sr.OpenNoFollow("sub/missing.txt"); !os.IsNotExist(err) {
		t.Fatalf("OpenNoFollow on missing file: expected not exist, got %v", err)
	}
}

func TestSourceRootOpenFileNoFollow(t *testing.T) {
	sr, dir := newTestSourceRoot(t)

	f, err := sr.OpenFileNoFollow("new.txt", os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o600)
	if err != nil {
		t.Fatalf("OpenFileNoFollow create: %v", err)
	}
	if _, err := f.WriteString("payload"); err != nil {
		t.Fatalf("write: %v", err)
	}
	if err := f.Close(); err != nil {
		t.Fatalf("close: %v", err)
	}
	if content, err := os.ReadFile(filepath.Join(dir, "new.txt")); err != nil || string(content) != "payload" {
		t.Fatalf("unexpected file content: %q err=%v", content, err)
	}

	// O_EXCL 重开会失败（非软链接错误），确保创建语义未被子层包装吞掉。
	if _, err := sr.OpenFileNoFollow("new.txt", os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0o600); err == nil {
		t.Fatal("expected error recreating file with O_EXCL")
	}
	if _, err := sr.OpenFileNoFollow("parent-missing/new.txt", os.O_CREATE|os.O_WRONLY, 0o600); !os.IsNotExist(err) {
		t.Fatalf("OpenFileNoFollow in missing parent: expected not exist, got %v", err)
	}

	if err := sr.Mkdir("sub", 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.Symlink(filepath.Join(dir, "new.txt"), filepath.Join(dir, "sub", "link.txt")); err != nil {
		t.Skipf("symlink unavailable: %v", err)
	}
	if _, err := sr.OpenFileNoFollow("sub/link.txt", os.O_CREATE|os.O_WRONLY, 0o600); !errors.Is(err, ErrSymlink) {
		t.Fatalf("OpenFileNoFollow on symlink: expected ErrSymlink, got %v", err)
	}
}

func TestSourceRootRename(t *testing.T) {
	sr, dir := newTestSourceRoot(t)

	if err := os.WriteFile(filepath.Join(dir, "from.txt"), []byte("x"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := sr.Rename("from.txt", "to.txt"); err != nil {
		t.Fatalf("Rename: %v", err)
	}
	if _, err := os.Stat(filepath.Join(dir, "from.txt")); !os.IsNotExist(err) {
		t.Fatalf("source still exists after rename: %v", err)
	}
	if _, err := os.Stat(filepath.Join(dir, "to.txt")); err != nil {
		t.Fatalf("target missing after rename: %v", err)
	}
	if err := sr.Rename("from.txt", "to.txt"); err == nil {
		t.Fatal("expected error renaming missing source")
	}
}

func TestSourceRootRemoveAndRemoveAll(t *testing.T) {
	sr, dir := newTestSourceRoot(t)

	if err := os.WriteFile(filepath.Join(dir, "file.txt"), []byte("x"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := sr.Remove("file.txt"); err != nil {
		t.Fatalf("Remove: %v", err)
	}
	if _, err := os.Stat(filepath.Join(dir, "file.txt")); !os.IsNotExist(err) {
		t.Fatalf("file still exists after Remove: %v", err)
	}
	if err := sr.Remove("file.txt"); err == nil {
		t.Fatal("expected error removing missing file")
	}
	if err := sr.Remove(""); err == nil {
		t.Fatal("expected error removing the source root")
	}
	if err := sr.RemoveAll(""); err == nil {
		t.Fatal("expected error removing the source root via RemoveAll")
	}
	if err := sr.RemoveAll("thicket"); err != nil {
		t.Fatalf("RemoveAll on missing path should be a no-op: %v", err)
	}

	if err := sr.MkdirAll("tree/deep", 0o755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(dir, "tree", "deep", "f.txt"), []byte("x"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := sr.RemoveAll("tree"); err != nil {
		t.Fatalf("RemoveAll: %v", err)
	}
	if _, err := os.Stat(filepath.Join(dir, "tree")); !os.IsNotExist(err) {
		t.Fatalf("tree still exists after RemoveAll: %v", err)
	}
}

func TestSourceRootSyncDir(t *testing.T) {
	sr, _ := newTestSourceRoot(t)

	if err := sr.Mkdir("sub", 0o755); err != nil {
		t.Fatal(err)
	}
	if err := sr.SyncDir("sub"); err != nil {
		t.Fatalf("SyncDir sub: %v", err)
	}
	if err := sr.SyncDir("."); err != nil {
		t.Fatalf("SyncDir \".\": %v", err)
	}
	if err := sr.SyncDir(""); err != nil {
		t.Fatalf("SyncDir root: %v", err)
	}
	if err := sr.SyncDir("missing"); !os.IsNotExist(err) {
		t.Fatalf("SyncDir on missing dir: expected not exist, got %v", err)
	}
}

func TestSourceRootPropagatesNonSymlinkErrors(t *testing.T) {
	sr, dir := newTestSourceRoot(t)

	if err := os.WriteFile(filepath.Join(dir, "file.txt"), []byte("x"), 0o600); err != nil {
		t.Fatal(err)
	}
	// 中间段是普通文件（ENOTDIR）不是软链接，错误必须原样透传而不是误判为 ErrSymlink。
	if _, err := sr.Lstat("file.txt/child"); err == nil || errors.Is(err, ErrSymlink) {
		t.Fatalf("Lstat under regular file: expected passthrough error, got %v", err)
	}
	if _, err := sr.ReadDir("file.txt/child"); err == nil || errors.Is(err, ErrSymlink) {
		t.Fatalf("ReadDir under regular file: expected passthrough error, got %v", err)
	}
	if err := sr.Mkdir("file.txt/child", 0o755); err == nil || errors.Is(err, ErrSymlink) {
		t.Fatalf("Mkdir under regular file: expected passthrough error, got %v", err)
	}
}

func TestMapRootError(t *testing.T) {
	if err := mapRootError(nil); err != nil {
		t.Fatalf("mapRootError(nil) = %v, want nil", err)
	}
	if err := mapRootError(errors.New("openat x: path escapes from parent")); !errors.Is(err, ErrSymlink) {
		t.Fatalf("escape error should map to ErrSymlink, got %v", err)
	}
	sentinel := errors.New("disk on fire")
	if err := mapRootError(sentinel); !errors.Is(err, sentinel) {
		t.Fatalf("unrelated error should pass through, got %v", err)
	}
	// 内核 O_NOFOLLOW 命中软链接时返回 ELOOP，同样必须收敛为 ErrSymlink。
	if err := mapRootError(fmt.Errorf("openat: %w", syscall.ELOOP)); !errors.Is(err, ErrSymlink) {
		t.Fatalf("ELOOP should map to ErrSymlink, got %v", err)
	}
}

func TestSwapASCIICase(t *testing.T) {
	cases := []struct{ in, want string }{
		{"abc", "ABC"},
		{"ABC", "abc"},
		{"aBc-123", "AbC-123"},
		{"1234", "1234"},
		{"", ""},
	}
	for _, c := range cases {
		if got := swapASCIICase(c.in); got != c.want {
			t.Fatalf("swapASCIICase(%q) = %q, want %q", c.in, got, c.want)
		}
	}
}

func TestProbeCaseInsensitive(t *testing.T) {
	dir := t.TempDir()

	// 结论随宿主文件系统而定（macOS 默认不敏感、Linux 敏感），这里只验证探测自洽：
	// 真实存在的目录名大小写翻转后若能 Stat 到同一 inode，才是大小写不敏感。
	got := ProbeCaseInsensitive(dir)
	base := filepath.Base(dir)
	if swapped := swapASCIICase(base); swapped != base {
		alt, err := os.Stat(filepath.Join(filepath.Dir(dir), swapped))
		info, statErr := os.Stat(dir)
		want := err == nil && statErr == nil && os.SameFile(info, alt)
		if got != want {
			t.Fatalf("ProbeCaseInsensitive(%q) = %v, want %v", dir, got, want)
		}
	}

	// 不存在的路径退化为平台保守默认值，不应 panic。
	missing := filepath.Join(dir, "definitely-missing")
	_ = ProbeCaseInsensitive(missing)
}
