import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation } from '@tanstack/react-query'
import { ApiRequestError } from '../../../api/client'
import {
  adminCreatePolicy,
  adminUpdatePolicy,
  type AccessPermission,
  type AccessPolicy,
  type AccessPolicyInput,
  type AccessPolicyPathRule,
  type AdminSource,
} from '../../../api/admin'
import { type User } from '../../../api/auth'
import { Checkbox, Input, mergeClasses } from '@fluentui/react-components'
import { Banner } from '../../../components/shell/Banner'
import { FormField, FormLayout } from '../../../components/shell/FormLayout'
import { Button } from '../../../components/ui/Button'
import { DialogWrap } from '../../../components/ui/Dialog'
import { IconAction } from '../../../components/ui/IconAction'
import {
  IconChevronDown,
  IconClose,
  IconFolder,
  IconPlus,
  IconSearch,
  IconTrash,
} from '../../../components/ui/Icon'
import { Select } from '../../../components/ui/Select'
import { Tabs } from '../../../components/ui/Tabs'
import { Tooltip } from '../../../components/ui/Tooltip'
import { useStyles } from '../sections/policies.styles'
import { SourceDirectoryPickerDialog } from './SourceDirectoryPickerDialog'

export type PolicyDialogTab = 'sources' | 'users'
type PickerScope = 'all' | 'selected'

interface PathRuleDraft extends AccessPolicyPathRule {
  id: string
}

function initialSourcePermissions(policy?: AccessPolicy): Record<string, AccessPermission> {
  return Object.fromEntries(policy?.sources.map((rule) => [rule.source_key, rule.permission]) ?? [])
}

function initialSourcePathRules(policy?: AccessPolicy): Record<string, PathRuleDraft[]> {
  return Object.fromEntries(
    policy?.sources.map((rule) => [rule.source_key, rule.path_rules.map((pathRule) => ({
      ...pathRule,
      id: crypto.randomUUID(),
    }))]) ?? [],
  )
}

export function PolicyDialog({
  open,
  policy,
  initialTab = 'sources',
  sources,
  users,
  onOpenChange,
  onSaved,
}: {
  open: boolean
  policy?: AccessPolicy
  initialTab?: PolicyDialogTab
  sources: AdminSource[]
  users: User[]
  onOpenChange: (open: boolean) => void
  onSaved: () => void
}) {
  const [name, setName] = useState(() => policy?.name ?? '')
  const [description, setDescription] = useState(() => policy?.description ?? '')
  const [sourcePermissions, setSourcePermissions] = useState<Record<string, AccessPermission>>(
    () => initialSourcePermissions(policy),
  )
  const [sourcePathRules, setSourcePathRules] = useState<Record<string, PathRuleDraft[]>>(
    () => initialSourcePathRules(policy),
  )
  const [userIDs, setUserIDs] = useState<number[]>(() => policy?.users.map((user) => user.user_id) ?? [])

  const [activeTab, setActiveTab] = useState<PolicyDialogTab>(initialTab)
  const [sourceQuery, setSourceQuery] = useState('')
  const [sourceScope, setSourceScope] = useState<PickerScope>('all')
  const [collapsedSources, setCollapsedSources] = useState<Set<string>>(() => new Set())
  const [pickerTarget, setPickerTarget] = useState<{
    sourceKey: string
    sourceName: string
    ruleID: string
    initialPath: string
  } | null>(null)
  const [userQuery, setUserQuery] = useState('')
  const [userScope, setUserScope] = useState<PickerScope>('all')

  const [nameError, setNameError] = useState('')
  const [invalidPathIDs, setInvalidPathIDs] = useState<Set<string>>(() => new Set())
  const [message, setMessage] = useState('')

  const nameInputRef = useRef<HTMLInputElement | null>(null)
  const pathInputRefs = useRef(new Map<string, HTMLInputElement>())

  useEffect(() => {
    if (!open) return
    setName(policy?.name ?? '')
    setDescription(policy?.description ?? '')
    setSourcePermissions(initialSourcePermissions(policy))
    setSourcePathRules(initialSourcePathRules(policy))
    setUserIDs(policy?.users.map((user) => user.user_id) ?? [])
    setActiveTab(initialTab)
    setSourceQuery('')
    setSourceScope('all')
    setCollapsedSources(new Set())
    setPickerTarget(null)
    setUserQuery('')
    setUserScope('all')
    setNameError('')
    setInvalidPathIDs(new Set())
    setMessage('')
  }, [open, policy, initialTab])

  const saveMutation = useMutation({
    mutationFn: (input: AccessPolicyInput) => policy
      ? adminUpdatePolicy(policy.key, input)
      : adminCreatePolicy(input),
    onSuccess: () => {
      onSaved()
      onOpenChange(false)
    },
    onError: (error) => setMessage(error instanceof ApiRequestError ? error.message : '保存失败'),
  })

  const assignableUsers = useMemo(
    () => users.filter((user) => user.role !== 'super_admin'),
    [users],
  )
  const selectedUserSet = useMemo(() => new Set(userIDs), [userIDs])

  const selectedSourceCount = useMemo(
    () => sources.filter((source) => Boolean(sourcePermissions[source.key])).length,
    [sources, sourcePermissions],
  )
  const totalPathRuleCount = useMemo(
    () => sources.reduce((sum, source) => (
      sourcePermissions[source.key] ? sum + (sourcePathRules[source.key]?.length ?? 0) : sum
    ), 0),
    [sources, sourcePermissions, sourcePathRules],
  )

  const filteredSources = useMemo(() => {
    const keyword = sourceQuery.trim().toLowerCase()
    return sources.filter((source) => {
      if (sourceScope === 'selected' && !sourcePermissions[source.key]) return false
      if (!keyword) return true
      return source.name.toLowerCase().includes(keyword) || source.key.toLowerCase().includes(keyword)
    })
  }, [sources, sourceQuery, sourceScope, sourcePermissions])

  const filteredUsers = useMemo(() => {
    const keyword = userQuery.trim().toLowerCase()
    return assignableUsers.filter((user) => {
      if (userScope === 'selected' && !selectedUserSet.has(user.id)) return false
      if (!keyword) return true
      return (
        user.username.toLowerCase().includes(keyword) ||
        (user.display_name || '').toLowerCase().includes(keyword)
      )
    })
  }, [assignableUsers, userQuery, userScope, selectedUserSet])

  const filteredSourceKeysWithPaths = useMemo(
    () => filteredSources
      .filter((source) => Boolean(sourcePermissions[source.key]) && (sourcePathRules[source.key]?.length ?? 0) > 0)
      .map((source) => source.key),
    [filteredSources, sourcePermissions, sourcePathRules],
  )
  const allVisiblePathsCollapsed = filteredSourceKeysWithPaths.length > 0 &&
    filteredSourceKeysWithPaths.every((key) => collapsedSources.has(key))

  const allFilteredUsersSelected = filteredUsers.length > 0 &&
    filteredUsers.every((user) => selectedUserSet.has(user.id))

  function toggleSource(sourceKey: string, checked: boolean) {
    setSourcePermissions((current) => {
      if (checked) return { ...current, [sourceKey]: current[sourceKey] ?? 'read_only' }
      const next = { ...current }
      delete next[sourceKey]
      return next
    })
    if (!checked) {
      setSourcePathRules((current) => {
        const next = { ...current }
        delete next[sourceKey]
        return next
      })
      setCollapsedSources((current) => {
        if (!current.has(sourceKey)) return current
        const next = new Set(current)
        next.delete(sourceKey)
        return next
      })
    }
  }

  function toggleSourceCollapsed(sourceKey: string) {
    setCollapsedSources((current) => {
      const next = new Set(current)
      if (next.has(sourceKey)) next.delete(sourceKey)
      else next.add(sourceKey)
      return next
    })
  }

  function toggleAllVisiblePathsCollapsed() {
    if (filteredSourceKeysWithPaths.length === 0) return
    setCollapsedSources((current) => {
      const next = new Set(current)
      if (allVisiblePathsCollapsed) {
        for (const key of filteredSourceKeysWithPaths) next.delete(key)
      } else {
        for (const key of filteredSourceKeysWithPaths) next.add(key)
      }
      return next
    })
  }

  function addPathRule(sourceKey: string) {
    const id = crypto.randomUUID()
    setSourcePathRules((current) => ({
      ...current,
      [sourceKey]: [
        ...(current[sourceKey] ?? []),
        { id, path_prefix: '', permission: 'read_write' },
      ],
    }))
    setCollapsedSources((current) => {
      if (!current.has(sourceKey)) return current
      const next = new Set(current)
      next.delete(sourceKey)
      return next
    })
    requestAnimationFrame(() => {
      pathInputRefs.current.get(id)?.focus()
    })
  }

  function updatePathRule(sourceKey: string, id: string, patch: Partial<AccessPolicyPathRule>) {
    setSourcePathRules((current) => ({
      ...current,
      [sourceKey]: (current[sourceKey] ?? []).map((rule) => rule.id === id ? { ...rule, ...patch } : rule),
    }))
    if (patch.path_prefix !== undefined && patch.path_prefix.trim()) {
      setInvalidPathIDs((current) => {
        if (!current.has(id)) return current
        const next = new Set(current)
        next.delete(id)
        return next
      })
      setMessage('')
    }
  }

  function removePathRule(sourceKey: string, id: string) {
    setSourcePathRules((current) => ({
      ...current,
      [sourceKey]: (current[sourceKey] ?? []).filter((rule) => rule.id !== id),
    }))
    setInvalidPathIDs((current) => {
      if (!current.has(id)) return current
      const next = new Set(current)
      next.delete(id)
      return next
    })
  }

  function toggleUser(userID: number, checked: boolean) {
    setUserIDs((current) => checked
      ? current.includes(userID) ? current : [...current, userID]
      : current.filter((id) => id !== userID))
  }

  function toggleFilteredUsers() {
    const visibleIDs = filteredUsers.map((user) => user.id)
    if (visibleIDs.length === 0) return
    if (allFilteredUsersSelected) {
      const drop = new Set(visibleIDs)
      setUserIDs((current) => current.filter((id) => !drop.has(id)))
    } else {
      setUserIDs((current) => {
        const next = new Set(current)
        for (const id of visibleIDs) next.add(id)
        return Array.from(next)
      })
    }
  }

  function save() {
    setMessage('')
    if (!name.trim()) {
      setNameError('请输入策略名称')
      nameInputRef.current?.focus()
      return
    }
    setNameError('')

    const emptyRuleIDs: string[] = []
    const invalidSourceKeys: string[] = []
    for (const source of sources) {
      if (!sourcePermissions[source.key]) continue
      for (const rule of sourcePathRules[source.key] ?? []) {
        if (!rule.path_prefix.trim()) {
          emptyRuleIDs.push(rule.id)
          invalidSourceKeys.push(source.key)
        }
      }
    }
    if (emptyRuleIDs.length > 0) {
      setInvalidPathIDs(new Set(emptyRuleIDs))
      setActiveTab('sources')
      setSourceQuery('')
      setSourceScope('all')
      setCollapsedSources((current) => {
        const next = new Set(current)
        for (const key of invalidSourceKeys) next.delete(key)
        return next
      })
      setMessage('请填写完整的子路径，或删除空规则')
      requestAnimationFrame(() => {
        pathInputRefs.current.get(emptyRuleIDs[0])?.focus()
      })
      return
    }

    setInvalidPathIDs(new Set())
    saveMutation.mutate({
      name: name.trim(),
      description: description.trim(),
      sources: sources.flatMap((source) => {
        const permission = sourcePermissions[source.key]
        return permission ? [{
          source_key: source.key,
          permission,
          path_rules: (sourcePathRules[source.key] ?? []).map(({ path_prefix, permission: pathPermission }) => ({
            path_prefix: path_prefix.trim(),
            permission: pathPermission,
          })),
        }] : []
      }),
      user_ids: userIDs,
    })
  }

  const footerSummary = (
    <span>
      已授权 {selectedSourceCount} 个存储源
      {totalPathRuleCount > 0 ? `（${totalPathRuleCount} 条子路径）` : ''}
      {' · '}绑定 {userIDs.length} 位用户
    </span>
  )

  const pickerExistingPaths = useMemo(() => {
    if (!pickerTarget) return new Set<string>()
    const set = new Set<string>()
    for (const rule of sourcePathRules[pickerTarget.sourceKey] ?? []) {
      if (rule.id === pickerTarget.ruleID) continue
      const normalized = rule.path_prefix.trim().replace(/^\/+|\/+$/g, '')
      if (normalized) set.add(normalized)
    }
    return set
  }, [pickerTarget, sourcePathRules])

  return (
    <DialogWrap
      open={open}
      onOpenChange={onOpenChange}
      title={policy ? '编辑访问策略' : '新建访问策略'}
      description="未选中的存储源不授权；子路径按最长前缀覆盖默认权限。"
      large
      footerStart={footerSummary}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>取消</Button>
          <Button disabled={saveMutation.isPending} onClick={save}>
            {saveMutation.isPending ? '保存中…' : '保存策略'}
          </Button>
        </>
      }
    >
      <PolicyEditorBody
        name={name}
        description={description}
        nameError={nameError}
        nameInputRef={nameInputRef}
        onNameChange={(next) => {
          setName(next)
          if (nameError && next.trim()) setNameError('')
        }}
        onDescriptionChange={setDescription}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        sources={sources}
        filteredSources={filteredSources}
        selectedSourceCount={selectedSourceCount}
        sourcePermissions={sourcePermissions}
        sourcePathRules={sourcePathRules}
        collapsedSources={collapsedSources}
        hasVisiblePathRules={filteredSourceKeysWithPaths.length > 0}
        allVisiblePathsCollapsed={allVisiblePathsCollapsed}
        invalidPathIDs={invalidPathIDs}
        pathInputRefs={pathInputRefs}
        sourceQuery={sourceQuery}
        sourceScope={sourceScope}
        onSourceQueryChange={setSourceQuery}
        onSourceScopeChange={setSourceScope}
        onToggleSource={toggleSource}
        onToggleSourceCollapsed={toggleSourceCollapsed}
        onToggleAllVisiblePathsCollapsed={toggleAllVisiblePathsCollapsed}
        onChangeSourcePermission={(sourceKey, permission) => setSourcePermissions((current) => ({
          ...current,
          [sourceKey]: permission,
        }))}
        onAddPathRule={addPathRule}
        onUpdatePathRule={updatePathRule}
        onRemovePathRule={removePathRule}
        onPickPath={(source, rule) => setPickerTarget({
          sourceKey: source.key,
          sourceName: source.name,
          ruleID: rule.id,
          initialPath: rule.path_prefix,
        })}
        assignableUsers={assignableUsers}
        filteredUsers={filteredUsers}
        selectedUserSet={selectedUserSet}
        selectedUserCount={userIDs.length}
        allFilteredUsersSelected={allFilteredUsersSelected}
        userQuery={userQuery}
        userScope={userScope}
        onUserQueryChange={setUserQuery}
        onUserScopeChange={setUserScope}
        onToggleUser={toggleUser}
        onToggleFilteredUsers={toggleFilteredUsers}
        message={message}
      />

      {pickerTarget ? (
        <SourceDirectoryPickerDialog
          open
          sourceKey={pickerTarget.sourceKey}
          sourceName={pickerTarget.sourceName}
          initialPath={pickerTarget.initialPath}
          existingPaths={pickerExistingPaths}
          onOpenChange={(next) => { if (!next) setPickerTarget(null) }}
          onSelect={(selectedRelPath) => {
            updatePathRule(pickerTarget.sourceKey, pickerTarget.ruleID, { path_prefix: selectedRelPath })
            setPickerTarget(null)
          }}
        />
      ) : null}
    </DialogWrap>
  )
}

export function PolicyEditorBody({
  name,
  description,
  nameError,
  nameInputRef,
  onNameChange,
  onDescriptionChange,
  activeTab,
  onTabChange,
  sources,
  filteredSources,
  selectedSourceCount,
  sourcePermissions,
  sourcePathRules,
  collapsedSources,
  hasVisiblePathRules,
  allVisiblePathsCollapsed,
  invalidPathIDs,
  pathInputRefs,
  sourceQuery,
  sourceScope,
  onSourceQueryChange,
  onSourceScopeChange,
  onToggleSource,
  onToggleSourceCollapsed,
  onToggleAllVisiblePathsCollapsed,
  onChangeSourcePermission,
  onAddPathRule,
  onUpdatePathRule,
  onRemovePathRule,
  onPickPath,
  assignableUsers,
  filteredUsers,
  selectedUserSet,
  selectedUserCount,
  allFilteredUsersSelected,
  userQuery,
  userScope,
  onUserQueryChange,
  onUserScopeChange,
  onToggleUser,
  onToggleFilteredUsers,
  message,
}: {
  name: string
  description: string
  nameError: string
  nameInputRef?: React.RefObject<HTMLInputElement | null>
  onNameChange: (value: string) => void
  onDescriptionChange: (value: string) => void
  activeTab: PolicyDialogTab
  onTabChange: (tab: PolicyDialogTab) => void
  sources: AdminSource[]
  filteredSources: AdminSource[]
  selectedSourceCount: number
  sourcePermissions: Record<string, AccessPermission>
  sourcePathRules: Record<string, PathRuleDraft[]>
  collapsedSources: Set<string>
  hasVisiblePathRules: boolean
  allVisiblePathsCollapsed: boolean
  invalidPathIDs: Set<string>
  pathInputRefs?: React.MutableRefObject<Map<string, HTMLInputElement>>
  sourceQuery: string
  sourceScope: PickerScope
  onSourceQueryChange: (value: string) => void
  onSourceScopeChange: (scope: PickerScope) => void
  onToggleSource: (sourceKey: string, checked: boolean) => void
  onToggleSourceCollapsed: (sourceKey: string) => void
  onToggleAllVisiblePathsCollapsed: () => void
  onChangeSourcePermission: (sourceKey: string, permission: AccessPermission) => void
  onAddPathRule: (sourceKey: string) => void
  onUpdatePathRule: (sourceKey: string, id: string, patch: Partial<AccessPolicyPathRule>) => void
  onRemovePathRule: (sourceKey: string, id: string) => void
  onPickPath: (source: AdminSource, rule: PathRuleDraft) => void
  assignableUsers: User[]
  filteredUsers: User[]
  selectedUserSet: Set<number>
  selectedUserCount: number
  allFilteredUsersSelected: boolean
  userQuery: string
  userScope: PickerScope
  onUserQueryChange: (value: string) => void
  onUserScopeChange: (scope: PickerScope) => void
  onToggleUser: (userID: number, checked: boolean) => void
  onToggleFilteredUsers: () => void
  message: string
}) {
  const css = useStyles()
  return (
    <>
      <FormLayout columns={2}>
        <FormField label="策略名称" required error={nameError}>
          <Input
            ref={nameInputRef}
            autoFocus
            name="policy-name"
            autoComplete="off"
            value={name}
            onChange={(event) => onNameChange(event.target.value)}
            placeholder="例如：内容团队…"
          />
        </FormField>
        <FormField label="说明">
          <Input
            name="policy-description"
            autoComplete="off"
            value={description}
            onChange={(event) => onDescriptionChange(event.target.value)}
            placeholder="例如：内容团队日常读写权限…"
          />
        </FormField>
      </FormLayout>

      <Tabs.Root
        value={activeTab}
        onValueChange={(next) => onTabChange(next as PolicyDialogTab)}
        className={css.dialogWorkspace}
      >
        <Tabs.List aria-label="策略配置分区">
          <Tabs.Tab value="sources">
            <span className={css.tabLabel}>
              <span>存储源规则</span>
              <span className={css.tabCount} data-active={selectedSourceCount > 0 ? '' : undefined}>
                {selectedSourceCount}/{sources.length}
              </span>
            </span>
          </Tabs.Tab>
          <Tabs.Tab value="users">
            <span className={css.tabLabel}>
              <span>绑定用户</span>
              <span className={css.tabCount} data-active={selectedUserCount > 0 ? '' : undefined}>
                {selectedUserCount}/{assignableUsers.length}
              </span>
            </span>
          </Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="sources" keepMounted>
          <div className={css.tabPanelBody}>
            <div className={css.pickerToolbar}>
              <Input
                className={css.pickerSearch}
                value={sourceQuery}
                onChange={(event) => onSourceQueryChange(event.target.value)}
                placeholder="搜索存储源…"
                aria-label="搜索存储源"
                autoComplete="off"
                spellCheck={false}
                contentBefore={<IconSearch size={15} />}
                contentAfter={sourceQuery ? (
                  <button
                    type="button"
                    className={css.clearSearchBtn}
                    aria-label="清除存储源搜索"
                    onClick={() => onSourceQueryChange('')}
                  >
                    <IconClose size={13} />
                  </button>
                ) : undefined}
              />
              <div className={css.segmentGroup} role="group" aria-label="筛选存储源范围">
                <button
                  type="button"
                  className={css.segmentBtn}
                  aria-pressed={sourceScope === 'all'}
                  onClick={() => onSourceScopeChange('all')}
                >
                  全部 {sources.length}
                </button>
                <button
                  type="button"
                  className={css.segmentBtn}
                  aria-pressed={sourceScope === 'selected'}
                  onClick={() => onSourceScopeChange('selected')}
                >
                  已授权 {selectedSourceCount}
                </button>
              </div>
              {hasVisiblePathRules ? (
                <Button size="small" variant="ghost" onClick={onToggleAllVisiblePathsCollapsed}>
                  {allVisiblePathsCollapsed ? '展开子路径' : '折叠子路径'}
                </Button>
              ) : null}
            </div>

            <div className={css.pickerList} role="region" aria-label="存储源规则列表">
              {sources.length === 0 ? (
                <div className={css.pickerEmpty}>请先创建存储源。</div>
              ) : filteredSources.length === 0 ? (
                <div className={css.pickerEmpty}>
                  <span>{sourceScope === 'selected' && !sourceQuery ? '尚未授权任何存储源。' : '没有匹配的存储源。'}</span>
                  <Button
                    size="small"
                    variant="ghost"
                    onClick={() => {
                      onSourceQueryChange('')
                      onSourceScopeChange('all')
                    }}
                  >
                    显示全部存储源
                  </Button>
                </div>
              ) : filteredSources.map((source) => {
                const permission = sourcePermissions[source.key]
                const pathRules = sourcePathRules[source.key] ?? []
                const collapsed = collapsedSources.has(source.key)
                const trayID = `policy-paths-${source.key}`
                return (
                  <div
                    key={source.key}
                    className={css.sourceBlock}
                    data-selected={permission ? '' : undefined}
                  >
                    {/* header/span 避免成为 combobox 与子路径区之间的多余 div 祖先 */}
                    <header className={css.sourceRow}>
                      <span className={css.sourceIdentityGroup}>
                        <Checkbox
                          className={css.checkboxIdentity}
                          checked={!!permission}
                          onChange={(_, data) => onToggleSource(source.key, !!data.checked)}
                          label={(
                            <span className={css.rowIdentityLine}>
                              <span className={css.rowPrimaryName} title={source.name}>{source.name}</span>
                              {source.is_disabled ? <span className={css.rowSubBadge}>已禁用</span> : null}
                            </span>
                          )}
                        />
                        {permission && pathRules.length > 0 ? (
                          <button
                            type="button"
                            className={css.pathCollapseBtn}
                            aria-expanded={!collapsed}
                            aria-controls={trayID}
                            aria-label={`${collapsed ? '展开' : '折叠'} ${source.name} 的 ${pathRules.length} 条子路径规则`}
                            onClick={() => onToggleSourceCollapsed(source.key)}
                          >
                            <span
                              className={css.pathCollapseChevron}
                              data-collapsed={collapsed ? '' : undefined}
                              aria-hidden="true"
                            >
                              <IconChevronDown size={12} />
                            </span>
                            <span>{pathRules.length} 条子路径</span>
                          </button>
                        ) : null}
                      </span>
                      {permission ? (
                        <span className={css.sourceRowControls}>
                          <Select
                            value={permission}
                            onValueChange={(value) => onChangeSourcePermission(source.key, value as AccessPermission)}
                            options={[
                              { value: 'read_only', label: '默认只读' },
                              { value: 'read_write', label: '默认读写' },
                            ]}
                            ariaLabel={`${source.name}默认权限`}
                            width="content"
                          />
                          <Button
                            size="small"
                            variant="ghost"
                            onClick={() => onAddPathRule(source.key)}
                            icon={<IconPlus size={14} />}
                          >
                            添加子路径覆盖
                          </Button>
                        </span>
                      ) : (
                        <span className={css.unauthorizedTag}>未授权</span>
                      )}
                    </header>
                    {permission && pathRules.length > 0 && !collapsed ? (
                      <div id={trayID} className={css.pathRuleTray}>
                        {pathRules.map((pathRule) => {
                          const isInvalid = invalidPathIDs.has(pathRule.id)
                          return (
                            <div key={pathRule.id} className={css.pathRuleRow}>
                              <Input
                                ref={(node) => {
                                  if (!pathInputRefs) return
                                  if (node) pathInputRefs.current.set(pathRule.id, node)
                                  else pathInputRefs.current.delete(pathRule.id)
                                }}
                                className={mergeClasses(css.pathInput, isInvalid ? css.pathInputError : undefined)}
                                value={pathRule.path_prefix}
                                onChange={(event) => onUpdatePathRule(source.key, pathRule.id, { path_prefix: event.target.value })}
                                placeholder="选择或输入源内相对路径，例如 team/drafts…"
                                aria-label={`${source.name}子路径`}
                                aria-invalid={isInvalid || undefined}
                                autoComplete="off"
                                spellCheck={false}
                                contentAfter={(
                                  <Tooltip
                                    content={source.is_disabled ? '存储源已禁用，仅支持手动输入' : '浏览选择目录'}
                                    focusable={source.is_disabled}
                                  >
                                    <button
                                      type="button"
                                      className={css.pathPickerBtn}
                                      disabled={source.is_disabled}
                                      aria-label={`选择 ${source.name} 子目录`}
                                      onClick={() => onPickPath(source, pathRule)}
                                    >
                                      <IconFolder size={15} />
                                    </button>
                                  </Tooltip>
                                )}
                              />
                              <Select
                                value={pathRule.permission}
                                onValueChange={(value) => onUpdatePathRule(source.key, pathRule.id, {
                                  permission: value as AccessPermission,
                                })}
                                options={[
                                  { value: 'read_only', label: '只读' },
                                  { value: 'read_write', label: '读写' },
                                ]}
                                ariaLabel={`${pathRule.path_prefix || source.name}子路径权限`}
                                width="content"
                              />
                              <IconAction
                                label={`删除 ${source.name} 子路径规则`}
                                tooltip="删除子路径规则"
                                danger
                                onClick={() => onRemovePathRule(source.key, pathRule.id)}
                                icon={<IconTrash size={14} />}
                              />
                            </div>
                          )
                        })}
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>
            <p className={css.pickerHint}>源内相对路径，不以 / 开头。</p>
          </div>
        </Tabs.Panel>

        <Tabs.Panel value="users" keepMounted>
          <div className={css.tabPanelBody}>
            <div className={css.pickerToolbar}>
              <Input
                className={css.pickerSearch}
                value={userQuery}
                onChange={(event) => onUserQueryChange(event.target.value)}
                placeholder="搜索姓名或用户名…"
                aria-label="搜索用户"
                autoComplete="off"
                spellCheck={false}
                contentBefore={<IconSearch size={15} />}
                contentAfter={userQuery ? (
                  <button
                    type="button"
                    className={css.clearSearchBtn}
                    aria-label="清除用户搜索"
                    onClick={() => onUserQueryChange('')}
                  >
                    <IconClose size={13} />
                  </button>
                ) : undefined}
              />
              <div className={css.segmentGroup} role="group" aria-label="筛选用户范围">
                <button
                  type="button"
                  className={css.segmentBtn}
                  aria-pressed={userScope === 'all'}
                  onClick={() => onUserScopeChange('all')}
                >
                  全部 {assignableUsers.length}
                </button>
                <button
                  type="button"
                  className={css.segmentBtn}
                  aria-pressed={userScope === 'selected'}
                  onClick={() => onUserScopeChange('selected')}
                >
                  已绑定 {selectedUserCount}
                </button>
              </div>
              {filteredUsers.length > 0 ? (
                <Button size="small" variant="ghost" onClick={onToggleFilteredUsers}>
                  {allFilteredUsersSelected ? '取消当前' : '全选当前'}
                </Button>
              ) : null}
            </div>

            <div className={css.pickerList} role="region" aria-label="绑定用户列表">
              {assignableUsers.length === 0 ? (
                <div className={css.pickerEmpty}>还没有可绑定的普通用户。</div>
              ) : filteredUsers.length === 0 ? (
                <div className={css.pickerEmpty}>
                  <span>{userScope === 'selected' && !userQuery ? '尚未绑定任何用户。' : '没有匹配的用户。'}</span>
                  <Button
                    size="small"
                    variant="ghost"
                    onClick={() => {
                      onUserQueryChange('')
                      onUserScopeChange('all')
                    }}
                  >
                    显示全部用户
                  </Button>
                </div>
              ) : filteredUsers.map((user) => {
                const bound = selectedUserSet.has(user.id)
                const primaryName = user.display_name || user.username
                return (
                  <div key={user.id} className={css.userRow} data-selected={bound ? '' : undefined}>
                    <Checkbox
                      className={css.userCheckboxIdentity}
                      checked={bound}
                      onChange={(_, data) => onToggleUser(user.id, !!data.checked)}
                      label={(
                        <span className={css.rowIdentityLine}>
                          <span className={css.rowPrimaryName} title={primaryName}>{primaryName}</span>
                          {user.is_disabled ? <span className={css.rowSubBadge}>已禁用</span> : null}
                        </span>
                      )}
                    />
                    <span className={css.userHandle} title={`@${user.username}`}>@{user.username}</span>
                  </div>
                )
              })}
            </div>
            <p className={css.pickerHint}>超级管理员始终拥有全部读写权限，无需绑定。</p>
          </div>
        </Tabs.Panel>
      </Tabs.Root>

      {message ? <Banner intent="error">{message}</Banner> : null}
    </>
  )
}
