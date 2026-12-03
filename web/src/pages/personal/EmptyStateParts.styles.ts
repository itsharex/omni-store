import { makeStyles, shorthands, tokens } from '@fluentui/react-components'
import { media } from '../../styles/media'

// 收藏 / 分享空状态共享的几何动效与底部存储源快捷入口样式。
// 线稿严格沿用 Home / AppHome 的 2:1 等距比例与 global.css 关键帧，
// 仅保留一次自绘入场与极轻的悬浮/虚线流，避免花哨装饰。
export const useStyles = makeStyles({
  svg: {
    'display': 'block',
    'width': '100%',
    'height': '100%',
    ...shorthands.overflow('visible'),
  },
  ink: {
    'strokeDasharray': 1,
    'animation': 'omnistore-draw 780ms cubic-bezier(0.55,0.05,0.25,1) both',
  },
  floatPrimary: {
    'animation': 'omnistore-float 7.6s ease-in-out infinite',
    '& > path': {
      'animationDelay': '120ms',
    },
    '& > circle': {
      'animationDelay': '120ms',
    },
  },
  floatSecondary: {
    'animation': 'omnistore-float 8.8s ease-in-out 0.9s infinite',
    '& > path': {
      'animationDelay': '240ms',
    },
  },
  rail: {
    'strokeDasharray': 'var(--omnistore-rail-dash)',
    'animation': 'omnistore-flow 2.2s linear 0.8s infinite',
  },
  vertex: {
    'animation': 'omnistore-pulse 3.6s ease-in-out infinite',
  },

  // 底部发丝线签名带右侧：直达可用存储源的紧凑入口。
  quickLinks: {
    'display': 'flex',
    'alignItems': 'center',
    'justifyContent': 'flex-end',
    'flexWrap': 'wrap',
    'columnGap': tokens.spacingHorizontalS,
    'rowGap': tokens.spacingVerticalXS,
    'minWidth': '0px',
    [media.md]: {
      'justifyContent': 'flex-start',
    },
  },
  quickLabel: {
    'color': tokens.colorNeutralForeground3,
    'fontSize': tokens.fontSizeBase200,
    'lineHeight': tokens.lineHeightBase200,
    'whiteSpace': 'nowrap',
    [media.sm]: {
      'flexBasis': '100%',
    },
  },
  quickButton: {
    'display': 'inline-flex',
    'alignItems': 'center',
    'columnGap': tokens.spacingHorizontalXS,
    'minHeight': '28px',
    'maxWidth': '100%',
    ...shorthands.padding('0px', tokens.spacingHorizontalS),
    'backgroundColor': tokens.colorNeutralBackground2,
    'color': tokens.colorNeutralForeground2,
    'fontFamily': 'inherit',
    'fontSize': tokens.fontSizeBase200,
    'lineHeight': tokens.lineHeightBase200,
    'fontWeight': tokens.fontWeightMedium,
    'cursor': 'pointer',
    ...shorthands.border(tokens.strokeWidthThin, 'solid', tokens.colorNeutralStroke2),
    ...shorthands.borderRadius(tokens.borderRadiusMedium),
    'transitionProperty': 'background-color, border-color, color',
    'transitionDuration': tokens.durationNormal,
    'transitionTimingFunction': tokens.curveDecelerateMax,
    '&:hover': {
      'backgroundColor': tokens.colorBrandBackground2,
      'color': tokens.colorBrandForeground2,
      ...shorthands.borderColor(tokens.colorBrandStroke2),
    },
    '&:hover [data-quick-chevron]': {
      'transform': 'translateX(2px)',
    },
    '&:focus-visible': {
      'outline': `2px solid ${tokens.colorStrokeFocus2}`,
      'outlineOffset': '2px',
    },
    [media.sm]: {
      'minHeight': '34px',
      ...shorthands.padding('0px', tokens.spacingHorizontalMNudge),
    },
  },
  quickName: {
    'maxWidth': '16ch',
    ...shorthands.overflow('hidden'),
    'textOverflow': 'ellipsis',
    'whiteSpace': 'nowrap',
  },
  quickChevron: {
    'flexShrink': 0,
    'opacity': 0.72,
    'transitionProperty': 'transform',
    'transitionDuration': tokens.durationNormal,
    'transitionTimingFunction': tokens.curveDecelerateMax,
  },
  quickMore: {
    'fontVariantNumeric': 'tabular-nums',
  },
})
