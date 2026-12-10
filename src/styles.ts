import { css } from '@emotion/css';
import { GrafanaTheme2 } from '@grafana/data';

// The single place the look is defined; every mode shares it.
// Sizes via pxToRem, not the typography variants: Grafana 13.3 deprecated bodySmall/h4/body,
// and their replacements (sm/md/base) don't exist before 13.3 (IPC runs 13.2).
export const getStyles = (theme: GrafanaTheme2) => ({
  row: css({
    display: 'flex',
    alignItems: 'center',
    gap: theme.spacing(2),
    width: '100%',
    height: '100%',
    padding: theme.spacing(1),
    '@media (max-width: 300px)': {
      flexDirection: 'column',
      alignItems: 'flex-start',
    },
  }),
  label: css({
    color: theme.colors.text.secondary,
    fontSize: theme.typography.pxToRem(12),
  }),
  value: css({
    color: theme.colors.text.primary,
    fontSize: theme.typography.pxToRem(18),
    fontWeight: theme.typography.fontWeightMedium,
  }),
  waiting: css({
    color: theme.colors.text.secondary,
    fontStyle: 'italic',
  }),
  unit: css({
    marginLeft: theme.spacing(0.5),
    color: theme.colors.text.secondary,
    fontSize: theme.typography.pxToRem(theme.typography.fontSize),
  }),
  control: css({
    flex: 1,
    minWidth: 0,
  }),
  textRow: css({
    display: 'flex',
    gap: theme.spacing(1),
    alignItems: 'center',
  }),
  icon: css({
    marginLeft: 'auto',
    display: 'flex',
  }),
  live: css({ color: theme.colors.success.text }),
  stale: css({ color: theme.colors.warning.text }),
  error: css({ color: theme.colors.error.text }),
  pendingIcon: css({ color: theme.colors.info.text }),
  waitingIcon: css({ color: theme.colors.secondary.text }),
});
