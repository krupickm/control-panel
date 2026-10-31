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

  const value = field.values[field.values.length - 1];
  const time = timeField && timeField.values.length > 0 ? Number(timeField.values[timeField.values.length - 1]) : null;

  let status: Status = 'live';
  if (hasError) {
    status = 'error';
  } else if (time !== null && now - time > staleAfterS * 1000) {
    status = 'stale';
  }
  return { value, time, status };
}

export function useLatestValue(data: PanelData, opts: ControlOptions) {
  // A silent device produces no frames, hence no re-render; tick so staleness is re-evaluated.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  return latestValue(data, opts.valueField, opts.staleAfterS, now);
}
