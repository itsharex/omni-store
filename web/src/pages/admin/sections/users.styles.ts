import { makeStyles, shorthands, tokens } from '@fluentui/react-components'
import { useSharedStyles } from '../shared.styles'

export const useSectionStyles = makeStyles({
  // 表格行尾的「更多」触发器：与 ghost 按钮同高（32px），方形图标位。
  'rowMenuTrigger': {
  'display': 'inline-flex',
  'alignItems': 'center',
  'justifyContent': 'center',
  'width': tokens.spacingHorizontalXXXL,
  'height': tokens.spacingHorizontalXXXL,
  ...shorthands.padding('0px'),
  ...shorthands.borderWidth('0px'), ...shorthands.borderStyle('solid'),
  ...shorthands.borderRadius(tokens.borderRadiusMedium),
  'backgroundColor': 'transparent',
  'color': tokens.colorNeutralForeground2,
  'cursor': 'pointer',
  '&:hover': {
    'backgroundColor': tokens.colorNeutralBackground1Hover,
    'color': tokens.colorNeutralForeground1,
  },
  '&:focus-visible': {
    'outline': `${tokens.strokeWidthThick} solid ${tokens.colorStrokeFocus2}`,
    'outlineOffset': '2px',
  },
  },
  'userIdentity': {
    'display': 'inline-flex',
    'alignItems': 'center',
    'columnGap': tokens.spacingHorizontalS,
    'minWidth': '0px',
  },
  'ssoTags': {
    'display': 'flex',
    'alignItems': 'center',
    'flexWrap': 'wrap',
    'rowGap': tokens.spacingVerticalXXS,
    'columnGap': tokens.spacingHorizontalXS,
  },
  'ssoMuted': {
    'color': tokens.colorNeutralForeground3,
  },
  'ssoModalList': {
    'display': 'flex',
    'flexDirection': 'column',
  },
  'ssoModalRow': {
    'display': 'flex',
    'alignItems': 'center',
    'justifyContent': 'space-between',
    'columnGap': tokens.spacingHorizontalM,
    ...shorthands.padding(tokens.spacingVerticalS, '0px'),
    'borderBottomWidth': tokens.strokeWidthThin,
    'borderBottomStyle': 'solid',
    'borderBottomColor': tokens.colorNeutralStroke2,
    '&:last-child': {
      ...shorthands.borderBottom('none'),
    },
  },
  'ssoModalIdentity': {
    'display': 'flex',
    'alignItems': 'center',
    'columnGap': tokens.spacingHorizontalS,
    'minWidth': '0px',
  },
  'ssoModalCopy': {
    'display': 'flex',
    'flexDirection': 'column',
    'rowGap': '2px',
    'minWidth': '0px',
  },
  'ssoModalName': {
    'fontSize': tokens.fontSizeBase300,
    'fontWeight': tokens.fontWeightSemibold,
    'color': tokens.colorNeutralForeground1,
  },
  'ssoModalExt': {
    'fontSize': tokens.fontSizeBase200,
    'color': tokens.colorNeutralForeground2,
    'overflowWrap': 'anywhere',
  },
})

export function useStyles() {
  return { ...useSharedStyles(), ...useSectionStyles() }
}
