import { makeStyles, shorthands, tokens } from '@fluentui/react-components'
import { media } from '../../../styles/media'
import { useSharedStyles } from '../shared.styles'

const useSectionStyles = makeStyles({
  providerIdentityCell: {
    maxWidth: '280px',
    minWidth: '180px',
  },
  providerIdentityRow: {
    display: 'flex',
    alignItems: 'center',
    columnGap: tokens.spacingHorizontalS,
    minWidth: '0px',
  },
  providerGlyph: {
    display: 'grid',
    placeItems: 'center',
    width: '30px',
    height: '30px',
    flexShrink: 0,
    ...shorthands.borderRadius(tokens.borderRadiusMedium),
    backgroundColor: tokens.colorNeutralBackground3,
    color: tokens.colorNeutralForeground2,
  },
  providerCopy: {
    display: 'flex',
    flexDirection: 'column',
    rowGap: '2px',
    minWidth: '0px',
  },
  providerName: {
    color: tokens.colorNeutralForeground1,
    fontSize: tokens.fontSizeBase300,
    fontWeight: tokens.fontWeightSemibold,
    lineHeight: tokens.lineHeightBase300,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  providerMeta: {
    display: 'inline-flex',
    alignItems: 'center',
    columnGap: tokens.spacingHorizontalXS,
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
    minWidth: '0px',
  },
  providerSlug: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: '11px',
    color: tokens.colorNeutralForeground2,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  policyTags: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    rowGap: tokens.spacingVerticalXXS,
    columnGap: tokens.spacingHorizontalXS,
  },
  mutedText: {
    color: tokens.colorNeutralForeground3,
    fontSize: tokens.fontSizeBase200,
  },
  boundCount: {
    fontVariantNumeric: 'tabular-nums',
    whiteSpace: 'nowrap',
  },
  actionRow: {
    display: 'inline-flex',
    alignItems: 'center',
    flexWrap: 'nowrap',
    columnGap: tokens.spacingHorizontalXXS,
    whiteSpace: 'nowrap',
  },
  // Dialog body & controls
  dialogForm: {
    display: 'flex',
    flexDirection: 'column',
    rowGap: tokens.spacingVerticalM,
    minWidth: '0px',
  },
  tabPanelBody: {
    display: 'flex',
    flexDirection: 'column',
    rowGap: tokens.spacingVerticalM,
    paddingTop: tokens.spacingVerticalM,
    minWidth: '0px',
  },
  callbackBox: {
    display: 'flex',
    flexDirection: 'column',
    rowGap: tokens.spacingVerticalXS,
    ...shorthands.padding(tokens.spacingVerticalS, tokens.spacingHorizontalM),
    backgroundColor: tokens.colorNeutralBackground2,
    ...shorthands.border(tokens.strokeWidthThin, 'solid', tokens.colorNeutralStroke2),
    ...shorthands.borderRadius(tokens.borderRadiusMedium),
    minWidth: '0px',
  },
  callbackHeader: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: tokens.spacingHorizontalS,
  },
  callbackLabel: {
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground2,
  },
  callbackRow: {
    display: 'flex',
    alignItems: 'center',
    columnGap: tokens.spacingHorizontalS,
    minWidth: '0px',
    [media.xs]: {
      flexDirection: 'column',
      alignItems: 'stretch',
      rowGap: tokens.spacingVerticalXS,
    },
  },
  callbackUrl: {
    flex: '1 1 0%',
    minWidth: '0px',
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
    color: tokens.colorNeutralForeground1,
    overflowWrap: 'anywhere',
  },
  monoInput: {
    '& input': {
      fontFamily: tokens.fontFamilyMonospace,
    },
  },
  statusActionRow: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    rowGap: tokens.spacingVerticalS,
    columnGap: tokens.spacingHorizontalM,
    paddingTop: tokens.spacingVerticalXS,
    borderTopWidth: tokens.strokeWidthThin,
    borderTopStyle: 'solid',
    borderTopColor: tokens.colorNeutralStroke2,
  },
  sectionGroup: {
    display: 'flex',
    flexDirection: 'column',
    rowGap: tokens.spacingVerticalS,
    paddingTop: tokens.spacingVerticalS,
    borderTopWidth: tokens.strokeWidthThin,
    borderTopStyle: 'solid',
    borderTopColor: tokens.colorNeutralStroke2,
  },
  sectionGroupTitle: {
    margin: '0px',
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightSemibold,
    color: tokens.colorNeutralForeground2,
  },
  toggleBlock: {
    display: 'flex',
    flexDirection: 'column',
    rowGap: tokens.spacingVerticalXXS,
  },
  toggleHint: {
    margin: '0px',
    paddingLeft: tokens.spacingHorizontalXXL,
    fontSize: tokens.fontSizeBase200,
    lineHeight: tokens.lineHeightBase200,
    color: tokens.colorNeutralForeground2,
  },
  tabIndicator: {
    display: 'inline-block',
    width: '6px',
    height: '6px',
    marginLeft: tokens.spacingHorizontalXS,
    ...shorthands.borderRadius('999px'),
    backgroundColor: tokens.colorBrandForeground1,
    verticalAlign: 'middle',
  },
})

export function useStyles() {
  return { ...useSharedStyles(), ...useSectionStyles() }
}
