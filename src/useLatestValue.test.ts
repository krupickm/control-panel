import { FieldType, LoadingState, PanelData, toDataFrame } from '@grafana/data';
import { renderHook } from '@testing-library/react';
import { holdReading, latestValue, useLatestValue } from './useLatestValue';
import { ControlOptions } from './types';

const now = 1_000_000;
const frame = (times: number[], values: unknown[], name = 'value') =>
  toDataFrame({
    fields: [
      { name: 'time', type: FieldType.time, values: times },
      { name: name, type: FieldType.number, values },
    ],
  });
const pd = (series: PanelData['series'], state = LoadingState.Done) => ({ series, state }) as PanelData;

describe('latestValue', () => {
  it('is waiting with no series', () => {
    expect(latestValue(pd([]), '', 30, now)).toEqual({ value: undefined, time: null, status: 'waiting' });
  });

  it('is live for a fresh value', () => {
    expect(latestValue(pd([frame([now], [5])]), '', 30, now)).toEqual({ value: 5, time: now, status: 'live' });
  });

  it('is stale for an old value but returns it', () => {
    const r = latestValue(pd([frame([now - 60_000], [5])]), '', 30, now);
    expect(r.status).toBe('stale');
    expect(r.value).toBe(5);
  });

  it('empty valueField picks the first non-time field', () => {
    expect(latestValue(pd([frame([now], [7], 'temp')]), '', 30, now).value).toBe(7);
  });

  it('named valueField picks that field', () => {
    const f = toDataFrame({
      fields: [
        { name: 'time', type: FieldType.time, values: [now] },
        { name: 'a', type: FieldType.number, values: [1] },
        { name: 'b', type: FieldType.number, values: [2] },
      ],
    });
    expect(latestValue(pd([f]), 'b', 30, now).value).toBe(2);
  });

  it('uses the last row of the last frame', () => {
    const r = latestValue(pd([frame([now - 2, now - 1], [1, 2]), frame([now - 4, now], [3, 4])]), '', 30, now);
    expect(r.value).toBe(4);
    expect(r.time).toBe(now);
  });

  it('is error on a failed query but keeps the last value', () => {
    const r = latestValue(pd([frame([now], [9])], LoadingState.Error), '', 30, now);
    expect(r.status).toBe('error');
    expect(r.value).toBe(9);
  });

  it('errors when a named valueField is missing from the newest frame', () => {
    const r = latestValue(pd([frame([now], [1], 'humidity')]), 'temp', 30, now);
    expect(r.status).toBe('error');
    expect(r.error).toContain('temp');
  });

  it('is waiting for a named valueField with no frames', () => {
    expect(latestValue(pd([]), 'temp', 30, now).status).toBe('waiting');
  });

  it('is waiting, not error, when the frame has only a time field and no valueField', () => {
    const f = toDataFrame({ fields: [{ name: 'time', type: FieldType.time, values: [now] }] });
    expect(latestValue(pd([f]), '', 30, now).status).toBe('waiting');
  });
});

describe('blanked frames after a refresh', () => {
  const blanked = (times: unknown[], values: unknown[]) => {
    const f = frame([0], [0]);
    f.fields[0].values = times as number[];
    f.fields[1].values = values;
    f.length = times.length;
    return f;
  };

  it('skips trailing blank rows', () => {
    const r = latestValue(pd([blanked([now - 1000, undefined], [20, undefined])]), '', 30, now);
    expect(r).toEqual({ value: 20, time: now - 1000, status: 'live' });
    const old = latestValue(pd([blanked([now - 60_000, undefined], [20, undefined])]), '', 30, now);
    expect(old.status).toBe('stale');
  });

  it('is waiting when every row is blank', () => {
    expect(latestValue(pd([blanked([undefined, undefined], [undefined, undefined])]), '', 30, now).status).toBe(
      'waiting'
    );
  });

  it('holdReading masks waiting only for the same key and recomputes staleness', () => {
    const w = { value: undefined, time: null, status: 'waiting' as const };
    const held = { key: 'k', value: 20, time: now - 1000 };
    expect(holdReading(w, held, 'k', 30, now)).toEqual({ value: 20, time: now - 1000, status: 'live' });
    expect(holdReading(w, held, 'k', 30, now + 60_000).status).toBe('stale');
    expect(holdReading(w, held, 'other', 30, now)).toBe(w);
    const err = { ...w, status: 'error' as const };
    expect(holdReading(err, held, 'k', 30, now)).toBe(err);
  });

  describe('useLatestValue', () => {
    const opts = { valueField: '', staleAfterS: 30 } as ControlOptions;
    const withTargets = (d: PanelData, t: string) =>
      ({ ...d, request: { targets: [{ refId: t }] } }) as unknown as PanelData;

    it('holds the value across a blanked frame, not across another query', () => {
      const good = withTargets(pd([frame([Date.now()], [20])]), 'a');
      const blank = withTargets(pd([blanked([undefined], [undefined])]), 'a');
      const { result, rerender } = renderHook(({ d }) => useLatestValue(d, opts), { initialProps: { d: good } });
      expect(result.current.value).toBe(20);
      rerender({ d: blank });
      expect(result.current).toMatchObject({ value: 20, status: 'live' });
      rerender({ d: withTargets(blank, 'b') });
      expect(result.current.status).toBe('waiting');
    });

    it('held value goes stale after staleAfterS', () => {
      const good = withTargets(pd([frame([Date.now() - 60_000], [20])]), 'a');
      const blank = withTargets(pd([blanked([undefined], [undefined])]), 'a');
      const { result, rerender } = renderHook(({ d }) => useLatestValue(d, opts), { initialProps: { d: good } });
      rerender({ d: blank });
      expect(result.current).toMatchObject({ value: 20, status: 'stale' });
    });
  });
});
