import { useState } from 'react'
import { mergeClasses, Table, TableBody, TableCell, TableHeader, TableHeaderCell, TableRow } from '@fluentui/react-components'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiRequestError } from '../../../api/client'
import {
  adminDeleteSsoProvider,
  adminListSsoProviders,
  adminUpdateSsoProvider,
  getSsoTemplatePreset,
  type SsoProvider,
} from '../../../api/sso'
import { Banner } from '../../../components/shell/Banner'
import { StateView } from '../../../components/shell/StateView'
import { Badge } from '../../../components/ui/Badge'
import { Button } from '../../../components/ui/Button'
import { DialogWrap } from '../../../components/ui/Dialog'
import { IconAction } from '../../../components/ui/IconAction'
import { IconCopy, IconEdit, IconKey, IconPlus, IconTrash } from '../../../components/ui/Icon'
import { SsoProviderIcon } from '../../../components/ui/SsoProviderIcon'
import { toastError, toastSuccess } from '../../../components/ui/Toast'
import { HorizontalDataRegion } from '../shared'
import { SectionCard } from '../SectionCard'
import { SsoProviderDialog } from '../dialogs/SsoProviderDialog'
import { useStyles } from './sso.styles'

// 多提供商单点登录（2.2.0）：支持 OIDC 与 OAuth2，表格列表只读摘要 + 弹窗新增/编辑。
export function SsoSection() {
  const css = useStyles()
  const queryClient = useQueryClient()
  const providersQuery = useQuery({
    queryKey: ['admin-sso-providers'],
    queryFn: adminListSsoProviders,
    retry: false,
  })

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<SsoProvider | null>(null)
  const [deleting, setDeleting] = useState<SsoProvider | null>(null)

  const invalidateAll = async () => {
    await Promise.all([
      'admin-sso-providers',
      'system-status',
      'auth-status',
      'my-sso-identities',
      'admin-users',
    ].map((key) => queryClient.invalidateQueries({ queryKey: [key] })))
  }

  const toggleMutation = useMutation({
    mutationFn: (provider: SsoProvider) =>
      adminUpdateSsoProvider(provider.id, {
        name: provider.name,
        type: provider.type,
        template: provider.template,
        enabled: !provider.enabled,
        issuer: provider.issuer,
        client_id: provider.client_id,
        auth_url: provider.auth_url,
        token_url: provider.token_url,
        user_info_url: provider.user_info_url,
        scopes: provider.scopes,
        identifier_field: provider.identifier_field,
        display_name_field: provider.display_name_field,
        email_field: provider.email_field,
        avatar_field: provider.avatar_field,
        identifier_filter: provider.identifier_filter,
        auto_link_username: provider.auto_link_username,
        auto_create_users: provider.auto_create_users,
        sort_order: provider.sort_order,
      }),
    onSuccess: async (updated) => {
      await invalidateAll()
      toastSuccess(updated.enabled ? `已启用「${updated.name}」。` : `已停用「${updated.name}」。`)
    },
    onError: (err) => {
      toastError(err instanceof ApiRequestError ? err.message : '切换状态失败，请先补全配置。')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminDeleteSsoProvider(id),
    onSuccess: async () => {
      const removedName = deleting?.name ?? ''
      setDeleting(null)
      await invalidateAll()
      toastSuccess(`已删除提供商「${removedName}」。`)
    },
    onError: (err) => {
      toastError(err instanceof ApiRequestError ? err.message : '删除提供商失败。')
    },
  })

  function openCreate() {
    setEditing(null)
    setDialogOpen(true)
  }

  function openEdit(provider: SsoProvider) {
    setEditing(provider)
    setDialogOpen(true)
  }

  async function copyCallback(provider: SsoProvider) {
    try {
      await navigator.clipboard.writeText(provider.redirect_uri)
      toastSuccess(`已复制「${provider.name}」回调地址。`)
    } catch {
      toastError('复制失败，请进入编辑弹窗手动复制。')
    }
  }

  const providers = providersQuery.data?.items ?? []
  const enabledCount = providers.filter((item) => item.enabled).length

  return (
    <>
      <SectionCard
        icon={<IconKey size={18} />}
        tone="brand"
        title="单点登录（SSO）"
        titleId="sso-title"
        titleAs="h3"
        hint={
          providersQuery.isSuccess
            ? providers.length > 0
              ? <>共 {providers.length} 个 · 已启用 {enabledCount} 个</>
              : '未配置'
            : undefined
        }
        busy={providersQuery.isFetching}
        actions={(
          <Button icon={<IconPlus size={14} />} onClick={openCreate}>
            添加提供商
          </Button>
        )}
        bodyPadding="none"
      >
        {providersQuery.isError ? (
          <div style={{ padding: 20 }}>
            <Banner
              intent="error"
              action={<Button variant="ghost" onClick={() => void providersQuery.refetch()}>重试</Button>}
            >
              SSO 提供商列表读取失败：{providersQuery.error.message}
            </Banner>
          </div>
        ) : (
          <HorizontalDataRegion name="单点登录提供商" busy={providersQuery.isPending}>
            {providers.length > 0 ? (
              <Table size="small" className={mergeClasses(css.compactTable, css.compactTableWide)}>
                <TableHeader>
                  <TableRow>
                    <TableHeaderCell className={css.compactTh}>提供商</TableHeaderCell>
                    <TableHeaderCell className={css.compactTh}>协议</TableHeaderCell>
                    <TableHeaderCell className={css.compactTh}>状态</TableHeaderCell>
                    <TableHeaderCell className={css.compactTh}>登录策略</TableHeaderCell>
                    <TableHeaderCell className={css.compactTh}>已绑定</TableHeaderCell>
                    <TableHeaderCell className={css.compactTh}>操作</TableHeaderCell>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {providers.map((provider) => {
                    const preset = getSsoTemplatePreset(provider.template)
                    const policies: string[] = []
                    if (provider.auto_link_username) policies.push('自动绑定')
                    if (provider.auto_create_users) policies.push('自动建号')
                    if (provider.identifier_filter) policies.push('正则过滤')
                    return (
                      <TableRow key={provider.id} className={css.compactTr}>
                        <TableCell className={mergeClasses(css.compactTd, css.providerIdentityCell)}>
                          <div className={css.providerIdentityRow}>
                            <span className={css.providerGlyph} aria-hidden="true">
                              <SsoProviderIcon template={provider.template} size={16} />
                            </span>
                            <div className={css.providerCopy}>
                              <span className={css.providerName} title={provider.name}>{provider.name}</span>
                              <span className={css.providerMeta}>
                                <code className={css.providerSlug}>{provider.id}</code>
                                {provider.template !== 'custom' ? <span>· {preset.label}</span> : null}
                              </span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className={css.compactTd}>
                          <Badge color={provider.type === 'oidc' ? 'blue' : 'gray'}>
                            {provider.type === 'oidc' ? 'OIDC' : 'OAuth2'}
                          </Badge>
                        </TableCell>
                        <TableCell className={css.compactTd}>
                          <Badge color={provider.enabled ? 'green' : 'gray'}>
                            {provider.enabled ? '已启用' : '已停用'}
                          </Badge>
                        </TableCell>
                        <TableCell className={css.compactTd}>
                          {policies.length > 0 ? (
                            <div className={css.policyTags}>
                              {policies.map((tag) => (
                                <Badge key={tag} color="gray">{tag}</Badge>
                              ))}
                            </div>
                          ) : (
                            <span className={css.mutedText}>仅已绑定账号</span>
                          )}
                        </TableCell>
                        <TableCell className={mergeClasses(css.compactTd, css.boundCount)}>
                          {provider.bound_count} 人
                        </TableCell>
                        <TableCell className={css.compactTd}>
                          <div className={css.actionRow}>
                            <IconAction
                              label={`复制 ${provider.name} 回调地址`}
                              tooltip="复制回调地址"
                              icon={<IconCopy size={16} />}
                              onClick={() => void copyCallback(provider)}
                            />
                            <IconAction
                              label={`编辑提供商 ${provider.name}`}
                              tooltip="编辑"
                              icon={<IconEdit size={16} />}
                              onClick={() => openEdit(provider)}
                            />
                            <Button
                              variant="ghost"
                              style={{ minWidth: 0 }}
                              disabled={toggleMutation.isPending}
                              aria-label={`${provider.enabled ? '停用' : '启用'}提供商 ${provider.name}`}
                              onClick={() => toggleMutation.mutate(provider)}
                            >
                              {provider.enabled ? '停用' : '启用'}
                            </Button>
                            <IconAction
                              label={`删除提供商 ${provider.name}`}
                              tooltip="删除"
                              icon={<IconTrash size={16} />}
                              danger
                              onClick={() => setDeleting(provider)}
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            ) : providersQuery.isPending ? (
              <StateView layout="plain" kind="pending" title="正在加载单点登录提供商…" />
            ) : (
              <StateView
                layout="plain"
                kind="empty"
                title="尚未配置单点登录"
                description="支持接入多个 OIDC 或 OAuth2 提供商。"
                action={<Button icon={<IconPlus size={14} />} onClick={openCreate}>添加提供商</Button>}
              />
            )}
          </HorizontalDataRegion>
        )}
      </SectionCard>

      <SsoProviderDialog
        open={dialogOpen}
        provider={editing}
        publicUrl={providersQuery.data?.public_url ?? ''}
        onOpenChange={(nextOpen) => {
          setDialogOpen(nextOpen)
          if (!nextOpen) setEditing(null)
        }}
        onSaved={async (saved, isEdit) => {
          setDialogOpen(false)
          setEditing(null)
          await invalidateAll()
          toastSuccess(isEdit ? `提供商「${saved.name}」已保存。` : `已添加提供商「${saved.name}」。`)
        }}
      />

      <DialogWrap
        open={!!deleting}
        onOpenChange={(nextOpen) => {
          if (!nextOpen && !deleteMutation.isPending) setDeleting(null)
        }}
        title="删除单点登录提供商"
        description={`确定要删除「${deleting?.name ?? ''}」吗？`}
        footer={(
          <>
            <Button variant="ghost" disabled={deleteMutation.isPending} onClick={() => setDeleting(null)}>取消</Button>
            <Button
              variant="danger"
              disabled={deleteMutation.isPending}
              onClick={() => deleting && deleteMutation.mutate(deleting.id)}
            >
              {deleteMutation.isPending ? '删除中…' : '确认删除'}
            </Button>
          </>
        )}
      >
        <p style={{ margin: 0, fontSize: '13px', color: 'var(--colorNeutralForeground1)' }}>
          {deleting && deleting.bound_count > 0
            ? `当前有 ${deleting.bound_count} 名用户绑定了此提供商，删除后会同时解除这些绑定。未设置本地密码且无其他 SSO 方式的用户将无法登录，需由管理员通过 CLI 重置密码。`
            : '删除后该提供商的登录入口将立即失效，已注册的回调地址不再可用。'}
        </p>
      </DialogWrap>
    </>
  )
}
