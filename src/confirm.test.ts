import { FieldType, toDataFrame } from '@grafana/data';
import { ackMark, ackedSince, isTopicFrame, sameValue } from './confirm';

const ackFrame = (rows: Array<[number, string | null]>) =>
  toDataFrame({
    refId: 'B',
    fields: [
      { name: 'Time', type: FieldType.time, values: rows.map((r) => r[0]) },
      { name: 'Value', type: FieldType.string, values: rows.map((r) => r[1]) },
    ],
  });

describe('sameValue', () => {
  it.each([
    ['ON', 'ON', true],
    [80, '80.0', true],
    ['80.0', '80', true],
    [1, '2', false],
    ['ON', 'OFF', false],
    ['', '0', false],
    [' ', '0', false],
    [undefined, '', false],
  ])('%p vs %p → %p', (v, p, want) => {
    expect(sameValue(v, p as string)).toBe(want);
  });
});

describe('ack detection', () => {
  it('marks -Infinity without rows and the newest time otherwise', () => {
    expect(ackMark(undefined)).toBe(-Infinity);
    expect(ackMark(ackFrame([]))).toBe(-Infinity);
    expect(
      ackMark(
        ackFrame([
          [10, ''],
          [20, 'tare'],
        ])
      )
    ).toBe(20);
  });

  it('ignores blanked rows', () => {
    const blank = ackFrame([
      [10, ''],
      [0, null],
      [0, null],
    ]);
    blank.fields[0].values = [10, undefined, undefined];
    expect(ackMark(blank)).toBe(10);
    expect(ackedSince(blank, 10)).toBe(false);
    blank.fields[0].values = [undefined];
    expect(ackMark(blank)).toBe(-Infinity);
  });

  it('acks only on an empty row newer than the mark', () => {
    expect(ackedSince(ackFrame([[10, '']]), 10)).toBe(false);
    expect(
      ackedSince(
        ackFrame([
          [10, ''],
          [11, 'tare'],
        ]),
        10
      )
    ).toBe(false);
    expect(
      ackedSince(
        ackFrame([
          [10, ''],
          [11, 'tare'],
          [12, ''],
        ]),
        10
      )
    ).toBe(true);
    expect(ackedSince(ackFrame([[11, null]]), -Infinity)).toBe(true);
    expect(ackedSince(undefined, -Infinity)).toBe(false);
  });
});

describe('isTopicFrame', () => {
  const channel = 'ds/mqtt/1s/ZGVtby9yZWFjdG9yMS9yZXNldC9zZXQ/mqtt/6371d86b01044c8c/default'; // captured live
  it('matches by refId when the frame has one', () => {
    expect(isTopicFrame(toDataFrame({ refId: 'A', fields: [] }), 'A', 'x')).toBe(true);
    expect(isTopicFrame(toDataFrame({ refId: 'B', meta: { channel }, fields: [] }), 'A', 'x')).toBe(false);
  });
  it('falls back to the base64url topic in the Live channel', () => {
    expect(isTopicFrame(toDataFrame({ meta: { channel }, fields: [] }), 'A', 'demo/reactor1/reset/set')).toBe(true);
    expect(isTopicFrame(toDataFrame({ meta: { channel }, fields: [] }), 'A', 'demo/reactor1/tare/set')).toBe(false);
    expect(isTopicFrame(toDataFrame({ fields: [] }), 'A', 'x')).toBe(false);
  });
});
