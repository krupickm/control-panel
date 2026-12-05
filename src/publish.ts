import { getBackendSrv } from '@grafana/runtime';
import { lastValueFrom, timeout } from 'rxjs';

export type PublishResult = { ok: true } | { ok: false; code?: string; message: string };

// The panel is generic: topics may contain arbitrary characters, so encode each segment.
export function topicToPath(topic: string): string {
  return topic.split('/').map(encodeURIComponent).join('/');
}

export async function publish(
  uid: string,
  topic: string,
  payload: string,
  opts?: { timeoutMs?: number; qos?: string; retain?: string }
): Promise<PublishResult> {
  const timeoutMs = opts?.timeoutMs ?? 10000;
  const params = new URLSearchParams();
  if (opts?.qos) {
    params.append('qos', opts.qos);
  }
  if (opts?.retain) {
    params.append('retain', opts.retain);
  }
  const query = params.toString();
  try {
    const res = await lastValueFrom(
      getBackendSrv()
        .fetch({
          method: 'POST',
          url: `/api/datasources/uid/${uid}/resources/publish/${topicToPath(topic)}${query ? '?' + query : ''}`,
          data: payload,
          headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Request-Id': requestId() },
          showErrorAlert: false,
        })
        .pipe(timeout(timeoutMs))
    );
    return res.status === 202 ? { ok: true } : failure(res, timeoutMs);
  } catch (err) {
    return failure(err, timeoutMs);
  }
}

// crypto.randomUUID exists only in secure contexts; IPC Grafana is plain HTTP by IP.
function requestId(): string {
  return (
    crypto.randomUUID?.() ??
    [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
  );
}

function failure(raw: unknown, timeoutMs: number): PublishResult {
  // Errors arrive as FetchError, TimeoutError or an unexpected response; all are loosely shaped.
  const err = raw as any;
  if (err?.name === 'TimeoutError') {
    return { ok: false, message: `Request timed out after ${timeoutMs} ms` };
  }
  return {
    ok: false,
    code: err?.data?.error ?? (err?.status != null ? String(err.status) : undefined),
    message: err?.data?.message ?? err?.statusText ?? err?.message ?? 'Publish failed',
  };
}
