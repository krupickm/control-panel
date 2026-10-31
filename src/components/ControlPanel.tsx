import React, { useEffect, useState } from 'react';
import { PanelProps } from '@grafana/data';
import { ConfirmModal, Icon, IconName, Tooltip, useStyles2 } from '@grafana/ui';
import { ControlOptions, Status } from '../types';
import { getStyles } from '../styles';
import { useLatestValue } from '../useLatestValue';
import { publish } from '../publish';
import { ButtonControl } from './ButtonControl';
import { SwitchControl } from './SwitchControl';
import { SliderControl } from './SliderControl';
import { TextControl } from './TextControl';
import { DropdownControl } from './DropdownControl';

const statusInfo: Record<Status, { icon: IconName; meaning: string }> = {
  live: { icon: 'check-circle', meaning: 'Live: last value is newer than the stale threshold' },
  stale: { icon: 'exclamation-triangle', meaning: 'Stale: last value is older than the stale threshold' },
  waiting: { icon: 'hourglass', meaning: 'Waiting for first value' },
  error: { icon: 'exclamation-circle', meaning: 'Error: the last query failed' },
  pending: { icon: 'sync', meaning: 'Request accepted, waiting for the value to change' },
  'display-only': { icon: 'eye', meaning: 'Display only' },
};

const modeComponents = {
  button: ButtonControl,
  switch: SwitchControl,
  slider: SliderControl,
  text: TextControl,
  dropdown: DropdownControl,
};

export const ControlPanel: React.FC<PanelProps<ControlOptions>> = ({ options, data }) => {
  const styles = useStyles2(getStyles);
  const { value, status: readStatus, error } = useLatestValue(data, options);

  const [inFlight, setInFlight] = useState(false);
  const [pending, setPending] = useState(false);
  const [pendingSince, setPendingSince] = useState<number | null>(null);
  const [valueAtWrite, setValueAtWrite] = useState<string | null>(null);
  const [postError, setPostError] = useState<{ code?: string; message: string } | null>(null);
  const [confirmPayload, setConfirmPayload] = useState<string | null>(null);
  const [noChange, setNoChange] = useState(false);

  const hasQuery = (data.request?.targets?.length ?? 0) > 0;
  const displayOnly = !options.writeTopic;

  const doWrite = async (payload: string) => {
    setPostError(null);
    setNoChange(false);
    setConfirmPayload(null);
    setInFlight(true);
    const sentAt = String(value);
    const res = await publish(options.writeDatasourceUid, options.writeTopic, payload);
    if (res.ok) {
      setPending(true);
      setPendingSince(Date.now());
      setValueAtWrite(sentAt);
    } else {
      setPostError({ code: res.code, message: res.message });
    }
    setInFlight(false);
  };

  const onSend = (payload: string) => {
    if (options.confirm) {
      setConfirmPayload(payload);
    } else {
      doWrite(payload);
    }
  };

  useEffect(() => {
    if (pending && String(value) !== valueAtWrite) {
      // Resolving pending is a reaction to an external change (new data), so an effect is intended.
      /* eslint-disable react-hooks/set-state-in-effect */
      setPending(false);
      setPendingSince(null);
      setValueAtWrite(null);
      setNoChange(false);
      /* eslint-enable react-hooks/set-state-in-effect */
    }
  }, [value, pending, valueAtWrite]);

  useEffect(() => {
    if (!pending || pendingSince == null) {
      return;
    }
    const remaining = Math.max(0, options.staleAfterS * 1000 - (Date.now() - pendingSince));
    const t = setTimeout(() => {
      setPending(false);
      setNoChange(true);
    }, remaining);
    return () => clearTimeout(t);
  }, [pending, pendingSince, options.staleAfterS]);

  let status: Status;
  if (postError != null || readStatus === 'error') {
    status = 'error';
  } else if (pending) {
    status = 'pending';
  } else if (!hasQuery) {
    status = 'display-only';
  } else {
    status = readStatus;
  }

  // Provisional: a pure command button (writeTopic set, no query) gets a neutral icon distinct from display-only.
  const info =
    status === 'display-only' && !displayOnly
      ? { ...statusInfo[status], icon: 'message' as IconName }
      : statusInfo[status];
  const iconClass = {
    live: styles.live,
    stale: styles.stale,
    waiting: styles.waitingIcon,
    error: styles.error,
    pending: styles.pendingIcon,
    'display-only': styles.waitingIcon,
  }[status];

  let message = info.meaning;
  if (status === 'error') {
    const errMsg = data.errors?.[0]?.message;
    message = postError
      ? `${postError.code ? postError.code + ': ' : ''}${postError.message}`
      : (error ?? (errMsg ? `${info.meaning} (${errMsg})` : info.meaning));
  } else if (status === 'display-only') {
    message = displayOnly ? 'display only' : 'command button';
  } else if (status !== 'pending') {
    if (displayOnly) {
      message += ' · display only';
    }
    if (noChange) {
      message += ' · no change observed since the last request';
    }
  }

  const disabled = inFlight || (hasQuery && readStatus !== 'live');
  const Mode = modeComponents[options.mode];

  return (
    <div className={styles.row}>
      {options.mode !== 'button' && <span className={styles.label}>{options.label}</span>}
      {hasQuery &&
        (readStatus === 'waiting' ? (
          <span className={styles.waiting}>waiting for first value</span>
        ) : (
          <span className={styles.value}>
            {String(value)}
            {options.unit && <span className={styles.unit}>{options.unit}</span>}
          </span>
        ))}
      <div className={styles.control}>
        {!displayOnly && <Mode options={options} value={value} disabled={disabled} onSend={onSend} />}
      </div>
      <Tooltip content={message}>
        <span className={`${styles.icon} ${iconClass}`} data-testid={`status-${status}`}>
          <Icon name={info.icon} />
        </span>
      </Tooltip>
      {confirmPayload != null && (
        <ConfirmModal
          isOpen
          title={`Send ${confirmPayload} to ${options.label || 'Send'}?`}
          body={<small>{options.writeTopic}</small>}
          confirmText="Send"
          onConfirm={() => doWrite(confirmPayload)}
          onDismiss={() => setConfirmPayload(null)}
        />
      )}
    </div>
  );
};
