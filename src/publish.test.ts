import { NEVER, of, throwError } from 'rxjs';
import { publish, topicToPath } from './publish';

const mockFetch = jest.fn();
jest.mock('@grafana/runtime', () => ({ getBackendSrv: () => ({ fetch: mockFetch }) }));

beforeAll(() => {
  if (!globalThis.crypto?.randomUUID) {
    Object.defineProperty(globalThis, 'crypto', { value: { randomUUID: () => 'test-id' }, configurable: true });
  }
});
beforeEach(() => mockFetch.mockReset());

describe('topicToPath', () => {
  it('leaves a plain topic unchanged', () => {
    expect(topicToPath('demo/reactor1/temp/set')).toBe('demo/reactor1/temp/set');
  });
  it('encodes special characters per segment', () => {
    expect(topicToPath('a b/c#d')).toBe('a%20b/c%23d');
  });
});

describe('publish', () => {
  it('returns ok on 202 and posts the expected request', async () => {
    mockFetch.mockReturnValue(of({ status: 202 }));
    expect(await publish('uid1', 'a/b c', 'on')).toEqual({ ok: true });
    const req = mockFetch.mock.calls[0][0];
    expect(req.url).toBe('/api/datasources/uid/uid1/resources/publish/a/b%20c');
    expect(req.method).toBe('POST');
    expect(req.data).toBe('on');
    expect(req.headers['Content-Type']).toBe('text/plain; charset=utf-8');
    expect(req.showErrorAlert).toBe(false);
  });

  it('still sends a request id when crypto.randomUUID is missing (plain HTTP)', async () => {
    const saved = crypto.randomUUID;
    Object.defineProperty(crypto, 'randomUUID', { value: undefined, configurable: true });
    try {
      mockFetch.mockReturnValue(of({ status: 202 }));
      expect(await publish('u', 't', 'x')).toEqual({ ok: true });
      expect(mockFetch.mock.calls[0][0].headers['X-Request-Id']).toMatch(/^[0-9a-f]{32}$/);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', { value: saved, configurable: true });
    }
  });

  it('appends qos and retain only when set', async () => {
    mockFetch.mockReturnValue(of({ status: 202 }));
    await publish('u', 'a/b', 'x', { qos: '0', retain: 'false' });
    expect(mockFetch.mock.calls[0][0].url).toBe('/api/datasources/uid/u/resources/publish/a/b?qos=0&retain=false');
    await publish('u', 'a/b', 'x', { qos: '', retain: undefined });
    expect(mockFetch.mock.calls[1][0].url).toBe('/api/datasources/uid/u/resources/publish/a/b');
  });

  it('maps an HTTP error', async () => {
    mockFetch.mockReturnValue(
      throwError(() => ({ status: 400, data: { error: 'topic_not_allowed', message: 'nope' } }))
    );
    expect(await publish('u', 't', 'x')).toEqual({ ok: false, code: 'topic_not_allowed', message: 'nope' });
  });

  it('treats a non-202 success as failure', async () => {
    mockFetch.mockReturnValue(of({ status: 200 }));
    const r = await publish('u', 't', 'x');
    expect(r.ok).toBe(false);
  });

  it('maps a timeout', async () => {
    mockFetch.mockReturnValue(NEVER);
    const r = await publish('u', 't', 'x', { timeoutMs: 10 });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toMatch(/timed out/);
  });
});
