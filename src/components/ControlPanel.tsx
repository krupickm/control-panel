import React, { useEffect, useMemo, useState } from 'react';
import { DataFrame, PanelProps } from '@grafana/data';
import { ConfirmModal, Icon, IconName, Tooltip, useStyles2 } from '@grafana/ui';
import { ControlOptions, Status } from '../types';
import { getStyles } from '../styles';
import { useLatestValue } from '../useLatestValue';
import { usePrimeRetained } from '../primeRetained';
import { publish } from '../publish';
import { ackMark, ackedSince, isTopicFrame, sameValue } from '../confirm';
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
  pending: { icon: 'sync', meaning: 'Request accepted, waiting for confirmation' },
  'display-only': { icon: 'eye', meaning: 'Display only' },
};

const modeComponents = {
  button: ButtonControl,
  switch: SwitchControl,
  slider: SliderControl,
  text: TextControl,
  dropdown: DropdownControl,
};

export const ControlPanel: React.FC<PanelProps<ControlOptions>> = ({ options, data, replaceVariables }) => {
  const styles = useStyles2(getStyles);
  usePrimeRetained(data.request);

  // One seam: dashboard variables are resolved here so every mode and the write path see final strings.
  // Default format (no format arg): topicToPath already percent-encodes, so formatting would double-encode.
  const resolved = useMemo<ControlOptions>(() => {
    const rv = (s: string) => replaceVariables(s);
    return {
      ...options,
      label: rv(options.label),
      writeTopic: rv(options.writeTopic),
      button: { payload: rv(options.button.payload) },
      switch: { onValue: rv(options.switch.onValue), offValue: rv(options.switch.offValue) },
      range: { ...options.range, min: rv(options.range.min), max: rv(options.range.max), step: rv(options.range.step) },
      dropdown: { options: options.dropdown.options.map((o) => ({ label: rv(o.label), value: rv(o.value) })) },
    };
  }, [options, replaceVariables]);

  // A query on the write topic itself is the ack target: an action is confirmed by an empty message there.
  const targets = data.request?.targets ?? [];
  const ackRefId = resolved.writeTopic
    ? targets.find((t: any) => t.topic != null && replaceVariables(t.topic) === resolved.writeTopic)?.refId
    : undefined;
  const isAck = (f: DataFrame) => ackRefId != null && isTopicFrame(f, ackRefId, resolved.writeTopic);
  const ackFrame = data.series.filter(isAck).pop();
  const readData = ackRefId != null ? { ...data, series: data.series.filter((f) => !isAck(f)) } : data;
  const { value, status: readStatus, error } = useLatestValue(readData, options);

  const [inFlight, setInFlight] = useState(false);
  // mark = null: confirmed when the read value equals payload; else when the ack topic gets an empty message after mark.
  const [pending, setPending] = useState<{ payload: string; mark: number | null; since: number } | null>(null);
  const [postError, setPostError] = useState<{ code?: string; message: string } | null>(null);
  const [confirmPayload, setConfirmPayload] = useState<string | null>(null);

  const hasQuery = targets.some((t) => t.refId !== ackRefId);
  const displayOnly = !resolved.writeTopic;

  const doWrite = async (payload: string) => {
    setPostError(null);
    setPending(null);
    setConfirmPayload(null);
    setInFlight(true);
    const mark = ackRefId != null ? ackMark(ackFrame) : null;
    const res = await publish(resolved.writeDatasourceUid, resolved.writeTopic, payload, {
      qos: options.qos,
      retain: options.retain,
    });
    if (res.ok) {
      // With nothing to observe (pure command button), the 202 is final.
      if (mark != null || hasQuery) {
        // Event handler, not render: the compiler's purity rule misreads this async closure.
        // eslint-disable-next-line react-hooks/purity
        setPending({ payload, mark, since: Date.now() });
      }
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

  const confirmed =
    pending != null && (pending.mark != null ? ackedSince(ackFrame, pending.mark) : sameValue(value, pending.payload));
  useEffect(() => {
    if (confirmed) {
      // Resolving pending is a reaction to an external change (new data), so an effect is intended.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPending(null);
    }
  }, [confirmed]);

  useEffect(() => {
    if (!pending) {
      return;
    }
    // Re-armed on each new value only to report the current one; the deadline stays pending.since + staleAfterS.
    const remaining = Math.max(0, options.staleAfterS * 1000 - (Date.now() - pending.since));
    const t = setTimeout(() => {
      setPending(null);
      setPostError({
        message:
          pending.mark != null
            ? `No acknowledgement within ${options.staleAfterS} s`
            : `Not confirmed within ${options.staleAfterS} s; actual value is ${String(value)}`,
      });
    }, remaining);
    return () => clearTimeout(t);
  }, [pending, options.staleAfterS, value]);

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
  }

  const disabled = inFlight || (hasQuery && readStatus !== 'live');
  const Mode = modeComponents[options.mode];

  return (
    <div className={styles.row}>
      {options.mode !== 'button' && <span className={styles.label}>{resolved.label}</span>}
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
        {!displayOnly && <Mode options={resolved} value={value} disabled={disabled} onSend={onSend} />}
      </div>
      <Tooltip content={message}>
        <span className={`${styles.icon} ${iconClass}`} data-testid={`status-${status}`}>
          <Icon name={info.icon} />
        </span>
      </Tooltip>
      {confirmPayload != null && (
        <ConfirmModal
          isOpen
          title={`Send ${confirmPayload} to ${resolved.label || 'Send'}?`}
          body={<small>{resolved.writeTopic}</small>}
          confirmText="Send"
          onConfirm={() => doWrite(confirmPayload)}
          onDismiss={() => setConfirmPayload(null)}
        />
      )}
    </div>
  );
};
