import { Subject } from 'rxjs';
import { DataQueryRequest } from '@grafana/data';
import { primeRetained } from './primeRetained';

const mockGet = jest.fn();
jest.mock('@grafana/runtime', () => ({ getDataSourceSrv: () => ({ get: mockGet }) }));

const request = {
  requestId: 'Q1',
  intervalMs: 1000,
  interval: '1s',
  targets: [{ refId: 'A', datasource: { type: 'grafana-mqtt-datasource', uid: 'mqtt' } }],
} as unknown as DataQueryRequest;

const flush = () => new Promise((r) => setTimeout(r, 0));

function mockDs(type: string) {
  const stream = new Subject<{ data: Array<{ length: number }> }>();
  const ds = { type, query: jest.fn(() => stream) };
  mockGet.mockResolvedValue(ds);
  return { ds, stream };
}

beforeEach(() => mockGet.mockReset());

describe('primeRetained', () => {
  it('queries the MQTT data source once under a fresh sub-second interval and its own request id', async () => {
    const { ds } = mockDs('grafana-mqtt-datasource');
    const cancel = primeRetained(request);
    await flush();
    cancel();
    expect(ds.query).toHaveBeenCalledTimes(1);
    const req = (ds.query.mock.calls[0] as unknown as [DataQueryRequest])[0];
    expect(req.intervalMs).toBeGreaterThanOrEqual(100);
    expect(req.intervalMs).toBeLessThan(1000);
    expect(req.interval).toBe(`${req.intervalMs}ms`);
    expect(req.requestId).toBe('Q1-prime');
    expect(req.targets).toBe(request.targets);
  });

  it('leaves other data sources alone', async () => {
    const { ds } = mockDs('grafana-postgresql-datasource');
    primeRetained(request);
    await flush();
    expect(ds.query).not.toHaveBeenCalled();
  });

  it('ends the prime on first data, and on cancel', async () => {
    const a = mockDs('grafana-mqtt-datasource');
    primeRetained(request);
    await flush();
    a.stream.next({ data: [{ length: 0 }] });
    expect(a.stream.observed).toBe(true);
    a.stream.next({ data: [{ length: 1 }] });
    expect(a.stream.observed).toBe(false);

    const b = mockDs('grafana-mqtt-datasource');
    const cancel = primeRetained(request);
    await flush();
    cancel();
    expect(b.stream.observed).toBe(false);
  });
});
