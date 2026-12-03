import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiRequestError } from '../../../api/client'
import {
  adminDeletePolicy,
  adminListPolicies,
  adminListSources,
  adminListUsers,
  type AccessPolicy,
} from '../../../api/admin'
import {
  Input,
  mergeClasses,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableHeaderCell,
  TableRow,
} from '@fluentui/react-components'
import { StateView } from '../../../components/shell/StateView'
import { Badge } from '../../../components/ui/Badge'
import { Button } from '../../../components/ui/Button'
import { DialogWrap } from '../../../components/ui/Dialog'
import { IconAction } from '../../../components/ui/IconAction'
import { IconClose, IconEdit, IconPlus, IconSearch, IconShield, IconTrash } from '../../../components/ui/Icon'
import { toastError, toastSuccess } from '../../../components/ui/Toast'
import { Tooltip } from '../../../components/ui/Tooltip'
import { useStyles } from './policies.styles'
import { PolicyDialog, type PolicyDialogTab } from '../dialogs/PolicyDialog'
import { HorizontalDataRegion } from '../shared'
import { SectionCard } from '../SectionCard'

const MAX_INLINE_SOURCES = 2
const MAX_INLINE_USERS = 3
const MAX_TOOLTIP_ITEMS = 10
const FILTER_THRESHOLD = 5

function formatSourceRuleSummary(rule: AccessPolicy['sources'][number]) {
  const perm = rule.permission === 'read_write' ? '读写' : '只读'
  return rule.path_rules.length > 0
    ? `${rule.source_name} · ${perm} · ${rule.path_rules.length} 个子路径`
    : `${rule.source_name} · ${perm}`
}

export function PoliciesSection() {
  const css = useStyles()
  const queryClient = useQueryClient()
  const policies = useQuery({ queryKey: ['admin-policies'], queryFn: adminListPolicies })
  const sources = useQuery({ queryKey: ['admin-sources'], queryFn: adminListSources })
  const users = useQuery({ queryKey: ['admin-users'], queryFn: adminListUsers })
  const [createOpen, setCreateOpen] = useState(false)
  const [editing, setEditing] = useState<{ policy: AccessPolicy; tab: PolicyDialogTab } | null>(null)
  const [deleting, setDeleting] = useState<AccessPolicy | null>(null)
  const [query, setQuery] = useState('')

  const items = policies.data ?? []
  const showFilterBar = items.length >= FILTER_THRESHOLD

  const visiblePolicies = useMemo(() => {
    const keyword = query.trim().toLowerCase()
    if (!keyword) return items
    return items.filter((policy) => (
      policy.name.toLowerCase().includes(keyword) ||
      policy.description.toLowerCase().includes(keyword) ||
      policy.sources.some((rule) => rule.source_name.toLowerCase().includes(keyword)) ||
      policy.users.some((user) => (
        user.username.toLowerCase().includes(keyword) ||
        (user.display_name || '').toLowerCase().includes(keyword)
      ))
    ))
  }, [items, query])

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin-policies'] })
    queryClient.invalidateQueries({ queryKey: ['admin-overview'] })
  }

  const deleteMutation = useMutation({
    mutationFn: adminDeletePolicy,
    onSuccess: () => {
      setDeleting(null)
      toastSuccess('访问策略已删除。')
      refresh()
    },
    onError: (error) => toastError(error instanceof ApiRequestError ? error.message : '删除失败'),
  })

  return (
    <>
      <SectionCard
        icon={<IconShield size={18} />}
        tone="brand"
        hint={<>共 {items.length} 个</>}
        actions={<Button onClick={() => setCreateOpen(true)} icon={<IconPlus size={14} />}>新建策略</Button>}
        bodyPadding="none"
      >
        {showFilterBar ? (
          <div className={css.tableFilterBar}>
            <Input
              className={css.tableSearchInput}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="搜索策略名、存储源或用户…"
              aria-label="筛选访问策略"
              autoComplete="off"
              spellCheck={false}
              contentBefore={<IconSearch size={15} />}
              contentAfter={query ? (
                <button
                  type="button"
                  className={css.clearSearchBtn}
                  aria-label="清除策略筛选"
                  onClick={() => setQuery('')}
                >
                  <IconClose size={13} />
                </button>
              ) : undefined}
            />
            {query.trim() ? (
              <span className={css.tableFilterCount}>匹配 {visiblePolicies.length} / {items.length}</span>
            ) : null}
          </div>
        ) : null}

        <HorizontalDataRegion name="访问策略">
          <Table size="small" className={mergeClasses(css.compactTable, css.compactTableWide)}>
            <TableHeader>
              <TableRow>
                <TableHeaderCell className={css.compactTh}>名称</TableHeaderCell>
                <TableHeaderCell className={css.compactTh}>存储源规则</TableHeaderCell>
                <TableHeaderCell className={css.compactTh}>用户</TableHeaderCell>
                <TableHeaderCell className={css.compactTh}>操作</TableHeaderCell>
              </TableRow>
            </TableHeader>
            <TableBody>
              {visiblePolicies.map((policy) => {
                const inlineSources = policy.sources.slice(0, MAX_INLINE_SOURCES)
                const hiddenSources = policy.sources.slice(MAX_INLINE_SOURCES)
                const inlineUsers = policy.users.slice(0, MAX_INLINE_USERS)
                const hiddenUsers = policy.users.slice(MAX_INLINE_USERS)
                const inlineUserNames = inlineUsers.map((user) => user.display_name || user.username).join('、')

                const hiddenSourceTooltip = hiddenSources.length > 0
                  ? [
                      ...hiddenSources.slice(0, MAX_TOOLTIP_ITEMS).map(formatSourceRuleSummary),
                      ...(hiddenSources.length > MAX_TOOLTIP_ITEMS
                        ? [`等共 ${policy.sources.length} 个存储源`]
                        : []),
                    ].join('；')
                  : ''

                const hiddenUserTooltip = hiddenUsers.length > 0
                  ? [
                      ...hiddenUsers
                        .slice(0, MAX_TOOLTIP_ITEMS)
                        .map((user) => user.display_name || user.username),
                      ...(hiddenUsers.length > MAX_TOOLTIP_ITEMS
                        ? [`等共 ${policy.users.length} 位用户`]
                        : []),
                    ].join('、')
                  : ''

                return (
                  <TableRow key={policy.key} className={css.compactTr}>
                    <TableCell className={css.compactTd}>
                      <div className={css.policyNameCell}>
                        <span className={css.policyNameText} title={policy.name}>{policy.name}</span>
                        {policy.description ? (
                          <span className={css.policyDescText} title={policy.description}>{policy.description}</span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className={css.compactTd}>
                      {policy.sources.length === 0 ? (
                        <span className={css.mutedDash}>—</span>
                      ) : (
                        <div className={css.policySummary}>
                          {inlineSources.map((rule) => {
                            const summary = formatSourceRuleSummary(rule)
                            return (
                              <Badge key={rule.source_key} color={rule.permission === 'read_write' ? 'blue' : 'gray'}>
                                <span className={css.policyBadgeText} title={summary}>{summary}</span>
                              </Badge>
                            )
                          })}
                          {hiddenSources.length > 0 ? (
                            <Tooltip content={hiddenSourceTooltip}>
                              <button
                                type="button"
                                className={css.overflowChip}
                                aria-label={`查看 ${policy.name} 的其余 ${hiddenSources.length} 个存储源规则`}
                                onClick={() => setEditing({ policy, tab: 'sources' })}
                              >
                                +{hiddenSources.length}
                              </button>
                            </Tooltip>
                          ) : null}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className={css.compactTd}>
                      {policy.users.length === 0 ? (
                        <span className={css.mutedDash}>—</span>
                      ) : (
                        <div className={css.policyUsersWrap}>
                          <span className={css.policyUsersText} title={inlineUserNames}>{inlineUserNames}</span>
                          {hiddenUsers.length > 0 ? (
                            <Tooltip content={hiddenUserTooltip}>
                              <button
                                type="button"
                                className={css.overflowChip}
                                aria-label={`查看 ${policy.name} 的其余 ${hiddenUsers.length} 位绑定用户`}
                                onClick={() => setEditing({ policy, tab: 'users' })}
                              >
                                +{hiddenUsers.length}
                              </button>
                            </Tooltip>
                          ) : null}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className={css.compactTd}>
                      <div className={css.policyActionRow}>
                        <IconAction
                          label="编辑策略"
                          icon={<IconEdit size={16} />}
                          onClick={() => setEditing({ policy, tab: 'sources' })}
                        />
                        <IconAction
                          label="删除策略"
                          icon={<IconTrash size={16} />}
                          danger
                          onClick={() => setDeleting(policy)}
                        />
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>

          {policies.isPending ? (
            <StateView layout="plain" kind="pending" title="正在加载访问策略…" />
          ) : null}
          {policies.isError ? (
            <StateView
              layout="plain"
              kind="error"
              title="无法加载访问策略"
              description="请检查服务状态后重试。"
              action={<Button variant="secondary" onClick={() => policies.refetch()}>重新加载</Button>}
            />
          ) : null}
          {policies.isSuccess && items.length === 0 ? (
            <StateView layout="plain" kind="empty" title="还没有访问策略" />
          ) : null}
          {policies.isSuccess && items.length > 0 && visiblePolicies.length === 0 ? (
            <StateView
              layout="plain"
              kind="filtered"
              title="没有匹配的访问策略"
              action={<Button variant="secondary" onClick={() => setQuery('')}>清除筛选</Button>}
            />
          ) : null}
        </HorizontalDataRegion>
      </SectionCard>

      <PolicyDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        sources={sources.data ?? []}
        users={users.data ?? []}
        onSaved={() => {
          toastSuccess('访问策略已创建。')
          refresh()
        }}
      />
      {editing ? (
        <PolicyDialog
          open
          policy={editing.policy}
          initialTab={editing.tab}
          onOpenChange={(open) => { if (!open) setEditing(null) }}
          sources={sources.data ?? []}
          users={users.data ?? []}
          onSaved={() => {
            setEditing(null)
            toastSuccess('访问策略已保存。')
            refresh()
          }}
        />
      ) : null}
      <DialogWrap
        open={!!deleting}
        onOpenChange={(open) => { if (!open) setDeleting(null) }}
        title="删除访问策略"
        description={`确定删除「${deleting?.name ?? ''}」吗？`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(null)}>取消</Button>
            <Button
              variant="danger"
              disabled={deleteMutation.isPending}
              onClick={() => deleting && deleteMutation.mutate(deleting.key)}
            >
              {deleteMutation.isPending ? '删除中…' : '确认删除'}
            </Button>
          </>
        }
      >
        <p className={css.deleteNote}>
          删除后，依赖该策略获得的访问权限会立即失效，不会删除存储源或真实文件。
        </p>
      </DialogWrap>
    </>
  )
}
