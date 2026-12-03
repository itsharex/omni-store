import { useEffect, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Input } from '@fluentui/react-components'
import { ApiRequestError } from '../../../api/client'
import { listFiles } from '../../../api/sources'
import { StateView } from '../../../components/shell/StateView'
import { Button } from '../../../components/ui/Button'
import { DialogWrap } from '../../../components/ui/Dialog'
import {
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconFolder,
  IconSearch,
} from '../../../components/ui/Icon'
import { useStyles } from './SourceDirectoryPickerDialog.styles'

function normalizeRelPath(input: string): string {
  return input
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .filter(Boolean)
    .join('/')
}

function parentRelPath(rel: string): string {
  const idx = rel.lastIndexOf('/')
  return idx >= 0 ? rel.slice(0, idx) : ''
}

export function SourceDirectoryPickerDialog({
  open,
  sourceKey,
  sourceName,
  initialPath,
  existingPaths,
  onOpenChange,
  onSelect,
}: {
  open: boolean
  sourceKey: string
  sourceName: string
  initialPath: string
  existingPaths: Set<string>
  onOpenChange: (open: boolean) => void
  onSelect: (relativePath: string) => void
}) {
  const css = useStyles()
  const normalizedInitial = normalizeRelPath(initialPath)
  const [browsePath, setBrowsePath] = useState(() => parentRelPath(normalizedInitial))
  const [selectedPath, setSelectedPath] = useState(() => normalizedInitial)
  const [filter, setFilter] = useState('')

  useEffect(() => {
    if (!open) return
    const clean = normalizeRelPath(initialPath)
    setBrowsePath(parentRelPath(clean))
    setSelectedPath(clean)
    setFilter('')
  }, [open, sourceKey, initialPath])

  const listing = useQuery({
    queryKey: ['policy-dir-picker', sourceKey, browsePath],
    queryFn: () => listFiles(sourceKey, {
      path: browsePath ? `/${browsePath}` : '/',
      page: 1,
      pageSize: 500,
      sort: 'name',
      order: 'asc',
    }),
    enabled: open && Boolean(sourceKey),
    retry: false,
  })

  // 如果初始手输路径尚未在磁盘上创建，自动回退到存储源根目录方便浏览。
  useEffect(() => {
    if (!open || !browsePath || !listing.isError) return
    if (listing.error instanceof ApiRequestError && listing.error.code === 'FILE_NOT_FOUND') {
      setBrowsePath('')
    }
  }, [open, browsePath, listing.isError, listing.error])

  const directories = useMemo(
    () => (listing.data?.items ?? []).filter((entry) => entry.type === 'dir'),
    [listing.data?.items],
  )

  const filteredDirs = useMemo(() => {
    const keyword = filter.trim().toLowerCase()
    if (!keyword) return directories
    return directories.filter((entry) => entry.name.toLowerCase().includes(keyword))
  }, [directories, filter])

  const segments = useMemo(
    () => (browsePath ? browsePath.split('/').filter(Boolean) : []),
    [browsePath],
  )

  const isDuplicate = Boolean(selectedPath) && existingPaths.has(selectedPath)
  const canConfirm = Boolean(selectedPath) && !isDuplicate

  function navigateTo(nextPath: string) {
    setBrowsePath(nextPath)
    setFilter('')
    setSelectedPath(nextPath)
  }

  function childPath(dirName: string): string {
    return browsePath ? `${browsePath}/${dirName}` : dirName
  }

  function confirmSelection() {
    if (!canConfirm) return
    onSelect(selectedPath)
    onOpenChange(false)
  }

  const footerStart = selectedPath ? (
    <span className={css.footerPath}>
      <span>{isDuplicate ? '该路径已配置：' : '已选路径：'}</span>
      <code className={css.footerCode} title={selectedPath}>{selectedPath}</code>
    </span>
  ) : (
    <span>请选择一个子目录（不能为根目录）</span>
  )

  return (
    <DialogWrap
      open={open}
      onOpenChange={onOpenChange}
      title="选择子目录"
      description={`存储源：${sourceName}`}
      wide
      footerStart={footerStart}
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>取消</Button>
          <Button disabled={!canConfirm} onClick={confirmSelection}>
            确定选择
          </Button>
        </>
      }
    >
      <div className={css.root}>
        <div className={css.navBar}>
          <nav className={css.crumbs} aria-label="目录位置">
            <button
              type="button"
              className={css.crumbBtn}
              aria-current={segments.length === 0 ? 'location' : undefined}
              onClick={() => navigateTo('')}
            >
              根目录
            </button>
            {segments.map((segment, index) => {
              const target = segments.slice(0, index + 1).join('/')
              const current = index === segments.length - 1
              return (
                <span key={target} className={css.crumbSep}>
                  <IconChevronRight size={12} aria-hidden="true" />
                  <button
                    type="button"
                    className={css.crumbBtn}
                    aria-current={current ? 'location' : undefined}
                    title={segment}
                    onClick={() => navigateTo(target)}
                  >
                    {segment}
                  </button>
                </span>
              )
            })}
          </nav>
          {browsePath ? (
            <Button
              size="small"
              variant="ghost"
              icon={<IconChevronLeft size={14} />}
              onClick={() => navigateTo(parentRelPath(browsePath))}
            >
              上一级
            </Button>
          ) : null}
        </div>

        <div className={css.toolbar}>
          <Input
            className={css.searchInput}
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder="筛选当前目录下的文件夹…"
            aria-label="筛选当前目录"
            autoComplete="off"
            spellCheck={false}
            contentBefore={<IconSearch size={15} />}
            contentAfter={filter ? (
              <button
                type="button"
                className={css.clearBtn}
                aria-label="清除目录筛选"
                onClick={() => setFilter('')}
              >
                <IconClose size={13} />
              </button>
            ) : undefined}
          />
        </div>

        <div className={css.list} role="region" aria-label="子目录列表">
          {listing.isPending ? (
            <StateView layout="plain" kind="pending" title="正在读取目录…" />
          ) : listing.isError ? (
            <StateView
              layout="plain"
              kind="error"
              title="无法读取目录"
              description={listing.error instanceof ApiRequestError ? listing.error.message : '请检查存储源状态后重试。'}
              action={<Button size="small" variant="secondary" onClick={() => listing.refetch()}>重试</Button>}
            />
          ) : directories.length === 0 ? (
            <div className={css.empty}>
              {browsePath ? (
                <span>当前目录下没有更深层子目录，可直接确认选择「{browsePath}」。</span>
              ) : (
                <span>该存储源下暂无子目录，可关闭后手动输入相对路径。</span>
              )}
            </div>
          ) : filteredDirs.length === 0 ? (
            <div className={css.empty}>
              <span>没有匹配的目录。</span>
              <Button size="small" variant="ghost" onClick={() => setFilter('')}>清除筛选</Button>
            </div>
          ) : (
            filteredDirs.map((dir) => {
              const target = childPath(dir.name)
              const selected = selectedPath === target
              const used = existingPaths.has(target)
              return (
                <div
                  key={dir.name}
                  className={css.row}
                  data-selected={selected ? '' : undefined}
                >
                  <button
                    type="button"
                    className={css.selectBtn}
                    disabled={used}
                    aria-pressed={selected}
                    aria-label={`选择目录 ${target}`}
                    onClick={() => setSelectedPath(target)}
                    onDoubleClick={() => navigateTo(target)}
                  >
                    <span className={css.folderGlyph} aria-hidden="true">
                      <IconFolder size={16} />
                    </span>
                    <span className={css.dirName} title={dir.name}>{dir.name}</span>
                    {used ? (
                      <span className={css.usedTag}>已配置</span>
                    ) : selected ? (
                      <span className={css.selectedCheck} aria-hidden="true">
                        <IconCheck size={15} />
                      </span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    className={css.enterBtn}
                    aria-label={`进入目录 ${dir.name}`}
                    onClick={() => navigateTo(target)}
                  >
                    <span>进入</span>
                    <IconChevronRight size={13} aria-hidden="true" />
                  </button>
                </div>
              )
            })
          )}
        </div>

        {listing.data?.has_next ? (
          <p className={css.hint}>仅展示前 500 项，其余路径可直接手动输入。</p>
        ) : null}
      </div>
    </DialogWrap>
  )
}
