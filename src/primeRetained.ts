import { useEffect, useRef } from 'react';
import { DataQueryRequest } from '@grafana/data';
import { getDataSourceSrv } from '@grafana/runtime';
import { Subscription, filter, from, take, timeout } from 'rxjs';

const MQTT_DS = 'grafana-mqtt-datasource';

// The MQTT data source shares one server-side stream per (interval, topic) among all viewers and gives a
// viewer who joins a running stream nothing until the device publishes again (up to its heartbeat, e.g. 10 s,
// after every reload). A one-off query under an interval nobody else uses starts a fresh stream, so the data
// source re-SUBSCRIBEs at the broker, which re-sends the retained value into every stream on that topic,
// including the shared one this panel reads. Needs the device to publish state retained.
export function primeRetained(request: DataQueryRequest): () => void {
  let sub: Subscription | undefined;
  let cancelled = false;
  getDataSourceSrv()
    .get(request.targets[0]?.datasource)
    .then((ds) => {
      if (cancelled || ds.type !== MQTT_DS) {
        return;
      }
      // Sub-second so the key has no '.', and the prime stream flushes fast; random so a reload gets a new key.
      const intervalMs = 100 + Math.floor(Math.random() * 900);
      sub = from(
        ds.query({ ...request, intervalMs, interval: `${intervalMs}ms`, requestId: `${request.requestId}-prime` })
      )
        .pipe(
          filter((r) => r.data.some((f) => f.length > 0)),
          take(1),
          timeout(5000)
        )
        .subscribe({ error: () => {} });
    })
    .catch(() => {});
  return () => {
    cancelled = true;
    sub?.unsubscribe();
  };
}

/** Primes once per mount, as soon as the panel's query is known; the prime ends on first data, 5 s, or unmount. */
export function usePrimeRetained(request: DataQueryRequest | undefined) {
  const cancel = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!cancel.current && request?.targets.length) {
      cancel.current = primeRetained(request);
    }
  }, [request]);
  useEffect(() => () => cancel.current?.(), []);
}
