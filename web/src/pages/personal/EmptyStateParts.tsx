import type { UserSource } from '../../api/sources'
import { IconChevronRight, IconFolder } from '../../components/ui/Icon'
import { useStyles } from './EmptyStateParts.styles'

const MAX_QUICK_SOURCES = 3

// 收藏页空态等距线稿：底层索引卡座 + 上方轻悬的星标文件牌 + 虚线对位线。
// 2:1 等距投影，与 Home / AppHome 保持同一几何语言；纯装饰，不进读屏。
export function FavoritesEmptyArt() {
  const css = useStyles()
  return (
    <svg
      className={css.svg}
      viewBox="0 0 264 188"
      fill="none"
      stroke="currentColor"
      strokeOpacity="0.48"
      fillOpacity="0.07"
      aria-hidden="true"
      focusable="false"
    >
      {/* 底层归档卡座 */}
      <path
        className={css.ink}
        pathLength={1}
        d="M124 97 198 134 124 171 50 134Z"
        fill="currentColor"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        className={css.ink}
        pathLength={1}
        d="M50 134v10l74 37 74-37v-10M124 171v10"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M124 109 174 134 124 159 74 134Z"
        strokeWidth="1.1"
        strokeOpacity="0.58"
        strokeLinejoin="round"
        strokeDasharray="3 5"
      />
      <circle className={css.vertex} cx="50" cy="134" r="2" fill="currentColor" fillOpacity="0.5" />
      <circle className={css.vertex} cx="198" cy="134" r="2" fill="currentColor" fillOpacity="0.5" />

      {/* 垂直虚线对位参考 */}
      <path
        d="M86 96v24M162 96v24M124 108v18"
        strokeWidth="1.1"
        strokeOpacity="0.44"
        strokeLinecap="round"
        strokeDasharray="2 5"
      />

      {/* 轻悬星标文件牌 */}
      <g className={css.floatPrimary}>
        <path
          className={css.ink}
          pathLength={1}
          d="M124 39 178 66 124 93 70 66Z"
          fill="currentColor"
          fillOpacity="0.11"
          strokeWidth="1.35"
          strokeLinejoin="round"
        />
        <path
          className={css.ink}
          pathLength={1}
          d="M70 66v6l54 27 54-27v-6M124 93v6"
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <g transform="translate(124 66) scale(1 0.54)">
          <path
            className={css.ink}
            pathLength={1}
            d="M0 -19 4.82 -6.63 18.07 -5.87 7.8 2.53 11.17 15.37 0 8.2 -11.17 15.37 -7.8 2.53 -18.07 -5.87 -4.82 -6.63Z"
            fill="currentColor"
            fillOpacity="0.16"
            strokeWidth="1.35"
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </g>
        <circle className={css.vertex} cx="124" cy="39" r="2.2" fill="currentColor" fillOpacity="0.55" />
      </g>

      {/* 右上角轻量从属文件片 */}
      <g className={css.floatSecondary}>
        <path
          className={css.ink}
          pathLength={1}
          d="M204 34 228 46 204 58 180 46Z"
          fill="currentColor"
          fillOpacity="0.06"
          strokeWidth="1.15"
          strokeLinejoin="round"
        />
        <path
          d="M194 46 204 41 214 46"
          strokeWidth="1.05"
          strokeOpacity="0.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  )
}

// 分享页空态等距线稿：左侧源文件箱体经由品牌虚线轨道连向右侧外链凭证节点。
// 虚线轨道与 Home / AppHome 共用 --omnistore-rail-dash 周期；纯装饰，不进读屏。
export function SharesEmptyArt() {
  const css = useStyles()
  return (
    <svg
      className={css.svg}
      viewBox="0 0 264 188"
      fill="none"
      stroke="currentColor"
      strokeOpacity="0.48"
      fillOpacity="0.07"
      aria-hidden="true"
      focusable="false"
    >
      {/* 左侧源空间文件立方体 */}
      <path
        className={css.ink}
        pathLength={1}
        d="M70 65 112 86 70 107 28 86Z"
        fill="currentColor"
        fillOpacity="0.09"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        className={css.ink}
        pathLength={1}
        d="M28 86v42l42 21 42-21v-42M70 107v42"
        strokeWidth="1.3"
        strokeLinejoin="round"
      />
      <path
        className={css.ink}
        pathLength={1}
        d="M70 75 92 86 70 97 48 86Z"
        strokeWidth="1.05"
        strokeOpacity="0.55"
        strokeLinejoin="round"
      />
      <circle className={css.vertex} cx="70" cy="65" r="2.2" fill="currentColor" fillOpacity="0.55" />
      <circle className={css.vertex} cx="28" cy="128" r="2" fill="currentColor" fillOpacity="0.48" />

      {/* 等距虚线连接轨道 */}
      <path
        className={css.rail}
        d="M112 102 146 85"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <circle className={css.vertex} cx="112" cy="102" r="2" fill="currentColor" fillOpacity="0.5" />
      <circle className={css.vertex} cx="148" cy="84" r="2.2" fill="currentColor" fillOpacity="0.55" />

      {/* 右侧外链分享节点与访问光环 */}
      <g className={css.floatPrimary}>
        <path
          d="M194 38 246 64 194 90 142 64Z"
          strokeWidth="1.05"
          strokeOpacity="0.46"
          strokeLinejoin="round"
          strokeDasharray="3 6"
        />
        <path
          className={css.ink}
          pathLength={1}
          d="M194 45 232 64 194 83 156 64Z"
          fill="currentColor"
          fillOpacity="0.11"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
        <path
          className={css.ink}
          pathLength={1}
          d="M156 64v24l38 19 38-19v-24M194 83v24"
          strokeWidth="1.25"
          strokeLinejoin="round"
        />
        <g transform="translate(194 64) scale(1 0.54) rotate(-26)">
          <rect
            x="-14"
            y="-4"
            width="12.5"
            height="8"
            rx="4"
            strokeWidth="1.4"
            vectorEffect="non-scaling-stroke"
          />
          <rect
            x="1.5"
            y="-4"
            width="12.5"
            height="8"
            rx="4"
            strokeWidth="1.4"
            vectorEffect="non-scaling-stroke"
          />
          <path
            d="M-5 0H5"
            strokeWidth="1.4"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
          />
        </g>
        <circle className={css.vertex} cx="194" cy="45" r="2.2" fill="currentColor" fillOpacity="0.55" />
      </g>

      {/* 右下角轻量基准片，平衡对角视觉 */}
      <g className={css.floatSecondary}>
        <path
          className={css.ink}
          pathLength={1}
          d="M168 134 192 146 168 158 144 146Z"
          fill="currentColor"
          fillOpacity="0.05"
          strokeWidth="1.1"
          strokeOpacity="0.62"
          strokeLinejoin="round"
        />
        <circle className={css.vertex} cx="192" cy="146" r="1.8" fill="currentColor" fillOpacity="0.48" />
      </g>
    </svg>
  )
}

export function SourceQuickLinks({
  sources,
  onOpenSource,
  onOpenAll,
}: {
  sources: UserSource[]
  onOpenSource: (sourceKey: string) => void
  onOpenAll: () => void
}) {
  const css = useStyles()
  if (sources.length === 0) return null

  const visible = sources.slice(0, MAX_QUICK_SOURCES)
  const rest = sources.length - visible.length

  return (
    <nav className={css.quickLinks} aria-label="直达存储源">
      <span className={css.quickLabel}>直达存储源</span>
      {visible.map((source) => (
        <button
          key={source.key}
          type="button"
          className={css.quickButton}
          aria-label={`打开存储源 ${source.name}`}
          title={source.name}
          onClick={() => onOpenSource(source.key)}
        >
          <IconFolder size={13} />
          <span className={css.quickName}>{source.name}</span>
          <IconChevronRight size={12} className={css.quickChevron} data-quick-chevron />
        </button>
      ))}
      {rest > 0 ? (
        <button
          type="button"
          className={css.quickButton}
          aria-label="查看全部存储源"
          onClick={onOpenAll}
        >
          <span className={css.quickMore}>+{rest}</span>
        </button>
      ) : null}
    </nav>
  )
}
