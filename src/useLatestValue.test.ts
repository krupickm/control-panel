import { FieldType, LoadingState, PanelData, toDataFrame } from '@grafana/data';
import { latestValue } from './useLatestValue';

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
