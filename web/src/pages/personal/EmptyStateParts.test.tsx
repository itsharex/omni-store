import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { UserSource } from '../../api/sources'
import { FavoritesEmptyArt, SharesEmptyArt, SourceQuickLinks } from './EmptyStateParts'

function mockSource(index: number): UserSource {
  return {
    key: `src-${index}`,
    name: `存储源 ${index}`,
    description: '',
    permission: 'read_write',
    webdav_enabled: false,
    s3_enabled: false,
    quota_bytes: 0,
  }
}

describe('EmptyStateParts', () => {
  it('marks both isometric empty-state artworks as purely decorative', () => {
    for (const element of [<FavoritesEmptyArt key="fav" />, <SharesEmptyArt key="shr" />]) {
      const html = renderToStaticMarkup(element)
      expect(html).toContain('aria-hidden="true"')
      expect(html).toContain('focusable="false"')
    }
  })

  it('omits SourceQuickLinks when no storage sources are available', () => {
    const html = renderToStaticMarkup(
      <SourceQuickLinks sources={[]} onOpenSource={() => {}} onOpenAll={() => {}} />,
    )
    expect(html).toBe('')
  })

  it('caps SourceQuickLinks at three direct entries and adds an overflow trigger', () => {
    const html = renderToStaticMarkup(
      <SourceQuickLinks
        sources={[mockSource(1), mockSource(2), mockSource(3), mockSource(4), mockSource(5)]}
        onOpenSource={() => {}}
        onOpenAll={() => {}}
      />,
    )
    expect(html).toContain('aria-label="直达存储源"')
    expect(html).toContain('aria-label="打开存储源 存储源 1"')
    expect(html).toContain('aria-label="打开存储源 存储源 3"')
    expect(html).not.toContain('打开存储源 存储源 4')
    expect(html).toContain('aria-label="查看全部存储源"')
    expect(html).toContain('+2')
  })
})
