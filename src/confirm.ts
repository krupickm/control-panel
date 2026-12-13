import { DataFrame, FieldType } from '@grafana/data';

/** Read-back confirms a state command: same string, or the same number (a device may echo 80.0 for "80"). */
export function sameValue(value: unknown, payload: string): boolean {
  const s = String(value);
  if (s === payload) {
    return true;
  }
  const num = (x: string) => (x.trim() === '' ? NaN : Number(x));
  const a = num(s);
  return Number.isFinite(a) && a === num(payload);
}

/** Stream frames after the first lose refId; then the Live channel `ds/<uid>/<interval>/<base64url topic>/…` names the topic. */
export function isTopicFrame(frame: DataFrame, refId: string, topic: string): boolean {
  if (frame.refId != null) {
    return frame.refId === refId;
  }
  const seg = frame.meta?.channel?.split('/')[3];
  try {
    const bin = atob(seg!.replace(/-/g, '+').replace(/_/g, '/'));
    return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))) === topic;
  } catch {
    return false;
  }
}

const timeOf = (frame?: DataFrame) => frame?.fields.find((f) => f.type === FieldType.time);

/** Time of the newest row on the ack topic (server clock), or -Infinity if none. */
export function ackMark(frame?: DataFrame): number {
  const times = (timeOf(frame)?.values ?? []).filter((x) => x != null).map(Number);
  return times.length > 0 ? Math.max(...times) : -Infinity;
}

/** True once an empty message arrived on the ack topic after `mark`. Upstream frames a zero-length payload as "" (null on a field-type mismatch). */
export function ackedSince(frame: DataFrame | undefined, mark: number): boolean {
  const t = timeOf(frame);
  const v = frame?.fields.find((f) => f.type !== FieldType.time);
  if (!t) {
    return false;
  }
  return t.values.some(
    (time, i) => time != null && Number(time) > mark && (v?.values[i] == null || v.values[i] === '')
  );
}
