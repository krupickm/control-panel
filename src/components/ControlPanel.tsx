import React from 'react';
import { PanelProps } from '@grafana/data';
import { Icon, IconName, Tooltip, useStyles2 } from '@grafana/ui';
import { ControlOptions, Status } from '../types';
import { getStyles } from '../styles';
import { useLatestValue } from '../useLatestValue';

const statusInfo: Record<Status, { icon: IconName; meaning: string }> = {
  live: { icon: 'check-circle', meaning: 'Live: last value is newer than the stale threshold' },
  stale: { icon: 'exclamation-triangle', meaning: 'Stale: last value is older than the stale threshold' },
  waiting: { icon: 'hourglass', meaning: 'Waiting for first value' },
  error: { icon: 'exclamation-circle', meaning: 'Error: the last query failed' },
};

export const ControlPanel: React.FC<PanelProps<ControlOptions>> = ({ options, data }) => {
  const styles = useStyles2(getStyles);
  const { value, status } = useLatestValue(data, options);
  const info = statusInfo[status];
  const iconClass = {
    live: styles.live,
    stale: styles.stale,
    waiting: styles.waitingIcon,
    error: styles.error,
  }[status];
  const errMsg = data.errors?.[0]?.message;
  const message = status === 'error' && errMsg ? `${info.meaning} (${errMsg})` : info.meaning;

  return (
    <div className={styles.row}>
      <span className={styles.label}>{options.label}</span>
      {status === 'waiting' ? (
        <span className={styles.waiting}>waiting for first value</span>
      ) : (
        <span className={styles.value}>
          {String(value)}
          {options.unit && <span className={styles.unit}>{options.unit}</span>}
        </span>
      )}
      {/* Phase 4: mount the mode component (button/switch/slider/text/dropdown) here. */}
      <div className={styles.control} />
      <Tooltip content={message}>
        <span className={`${styles.icon} ${iconClass}`} data-testid={`status-${status}`}>
          <Icon name={info.icon} />
        </span>
      </Tooltip>
    </div>
  );
};
