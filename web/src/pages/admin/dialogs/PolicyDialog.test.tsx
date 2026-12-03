import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { AdminSource } from '../../../api/admin'
import type { User } from '../../../api/auth'
import { PolicyEditorBody } from './PolicyDialog'

function mockSource(index: number, isDisabled = false): AdminSource {
  return {
    id: index,
    key: `src-${index}`,
    name: `存储源 ${index}`,
    description: '',
    root_path: `/data/src-${index}`,
    is_disabled: isDisabled,
    webdav_enabled: false,
    s3_enabled: false,
    static_enabled: false,
    quota_bytes: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  }
}

function mockUser(index: number): User {
  return {
    id: index,
    user_public_id: `usr-${index}`,
    username: `user${index}`,
    display_name: `成员 ${index}`,
    role: 'user',
    is_disabled: false,
    quota_bytes: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
  }
}

function renderEditor(overrides: Partial<Parameters<typeof PolicyEditorBody>[0]> = {}) {
  const sources = Array.from({ length: 12 }, (_, idx) => mockSource(idx + 1, idx === 2))
  const users = Array.from({ length: 15 }, (_, idx) => mockUser(idx + 2))
  return renderToStaticMarkup(
    <PolicyEditorBody
      name="研发团队"
      description="日常访问"
      nameError=""
      onNameChange={() => {}}
      onDescriptionChange={() => {}}
      activeTab="sources"
      onTabChange={() => {}}
      sources={sources}
      filteredSources={sources}
      selectedSourceCount={2}
      sourcePermissions={{ 'src-1': 'read_write', 'src-2': 'read_only' }}
      sourcePathRules={{
        'src-1': [{ id: 'r1', path_prefix: 'private', permission: 'read_only' }],
      }}
      collapsedSources={new Set()}
      hasVisiblePathRules
      allVisiblePathsCollapsed={false}
      invalidPathIDs={new Set()}
      sourceQuery=""
      sourceScope="all"
      onSourceQueryChange={() => {}}
      onSourceScopeChange={() => {}}
      onToggleSource={() => {}}
      onToggleSourceCollapsed={() => {}}
      onToggleAllVisiblePathsCollapsed={() => {}}
      onChangeSourcePermission={() => {}}
      onAddPathRule={() => {}}
      onUpdatePathRule={() => {}}
      onRemovePathRule={() => {}}
      onPickPath={() => {}}
      assignableUsers={users}
      filteredUsers={users}
      selectedUserSet={new Set([2, 3])}
      selectedUserCount={2}
      allFilteredUsersSelected={false}
      userQuery=""
      userScope="all"
      onUserQueryChange={() => {}}
      onUserScopeChange={() => {}}
      onToggleUser={() => {}}
      onToggleFilteredUsers={() => {}}
      message=""
      {...overrides}
    />,
  )
}

describe('PolicyEditorBody', () => {
  it('renders tabbed source/user pickers with accurate counts and keeps users panel mounted but hidden by default', () => {
    const html = renderEditor()
    expect(html).toContain('存储源规则')
    expect(html).toContain('2/12')
    expect(html).toContain('绑定用户')
    expect(html).toContain('2/15')
    expect(html).toContain('搜索存储源')
    expect(html).toContain('搜索用户')
    expect(html).toContain('全部 12')
    expect(html).toContain('已授权 2')
    expect(html).toContain('全部 15')
    expect(html).toContain('已绑定 2')
    expect(html).toContain('折叠子路径')
    expect(html).toMatch(/aria-labelledby="omnistore-tab-users"[^>]*hidden/)
    expect(html).not.toMatch(/aria-labelledby="omnistore-tab-sources"[^>]*hidden/)
  })

  it('renders directory picker trigger and sub-path controls when expanded', () => {
    const html = renderEditor()
    expect(html).toContain('aria-label="存储源 1默认权限"')
    expect(html).toContain('添加子路径覆盖')
    expect(html).toContain('aria-label="存储源 1子路径"')
    expect(html).toContain('aria-label="选择 存储源 1 子目录"')
    expect(html).toContain('aria-label="private子路径权限"')
    expect(html).toContain('aria-expanded="true"')
    expect(html).not.toContain('aria-label="存储源 2子路径"')
  })

  it('hides the sub-path tray when a source is collapsed while keeping its toggle pill', () => {
    const html = renderEditor({
      collapsedSources: new Set(['src-1']),
      allVisiblePathsCollapsed: true,
    })
    expect(html).toContain('展开子路径')
    expect(html).toContain('aria-expanded="false"')
    expect(html).toContain('1 条子路径')
    expect(html).not.toContain('aria-label="存储源 1子路径"')
  })

  it('switches tab visibility when activeTab is users', () => {
    const html = renderEditor({ activeTab: 'users' })
    expect(html).toMatch(/aria-labelledby="omnistore-tab-sources"[^>]*hidden/)
    expect(html).not.toMatch(/aria-labelledby="omnistore-tab-users"[^>]*hidden/)
    expect(html).toContain('@user2')
    expect(html).toContain('全选当前')
  })
})
