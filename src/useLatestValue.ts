import { useEffect, useState } from 'react';
import { FieldType, LoadingState, PanelData } from '@grafana/data';
import { ControlOptions, Status } from './types';

export function latestValue(
  data: PanelData,
  valueField: string,
  staleAfterS: number,
  now: number
): { value: unknown; time: number | null; status: Status; error?: string } {
  const frame = data.series[data.series.length - 1];
  const field =
    valueField !== ''
      ? frame?.fields.find((f) => f.name === valueField)
      : frame?.fields.find((f) => f.type !== FieldType.time);
  const timeField = frame?.fields.find((f) => f.type === FieldType.time);
  const hasError = data.state === LoadingState.Error || !!data.errors?.length;

  const hasDataField = !!frame?.fields.some((f) => f.type !== FieldType.time);
  if (!field && valueField !== '' && hasDataField && !hasError) {
    return { value: undefined, time: null, status: 'error', error: `field '${valueField}' not found` };
  }

  if (!field || field.values.length === 0) {
    return { value: undefined, time: null, status: hasError ? 'error' : 'waiting' };
  }

  // A refresh blanks rows to undefined; take the last row that still has a time.
  let row = field.values.length - 1;
  if (timeField) {
    while (row >= 0 && timeField.values[row] == null) {
      row--;
    }
    if (row < 0) {
      return { value: undefined, time: null, status: hasError ? 'error' : 'waiting' };
    }
  }
  const value = field.values[row];
  const time = timeField ? Number(timeField.values[row]) : null;

  let status: Status = 'live';
  if (hasError) {
    status = 'error';
  } else if (time !== null && now - time > staleAfterS * 1000) {
    status = 'stale';
  }
  return { value, time, status };
}

type Reading = ReturnType<typeof latestValue>;
type Held = { key: string; value: unknown; time: number | null };

/** Masks a 'waiting' result with the held reading of the same query (a refresh blanks the frame). */
export function holdReading(r: Reading, held: Held | null, key: string, staleAfterS: number, now: number): Reading {
  if (r.status !== 'waiting' || !held || held.key !== key) {
    return r;
  }
  const stale = held.time !== null && now - held.time > staleAfterS * 1000;
  return { value: held.value, time: held.time, status: stale ? 'stale' : 'live' };
}

export function useLatestValue(data: PanelData, opts: ControlOptions) {
  // A silent device produces no frames, hence no re-render; tick so staleness is re-evaluated.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const r = latestValue(data, opts.valueField, opts.staleAfterS, now);
  const key = JSON.stringify(data.request?.targets ?? null) + '|' + opts.valueField;
  const [held, setHeld] = useState<Held | null>(null);
  if (
    (r.status === 'live' || r.status === 'stale') &&
    (held?.key !== key || held.value !== r.value || held.time !== r.time)
  ) {
    setHeld({ key, value: r.value, time: r.time });
  }
  return holdReading(r, held, key, opts.staleAfterS, now);
}
