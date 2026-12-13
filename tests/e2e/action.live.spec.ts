import { expect, test } from '@grafana/plugin-e2e';

// Against the real `make dev` stack (MQTT data source + fake device in action mode), not mocks: the ack
// path depends on how upstream streams frames, which only the real data source shows. Off in CI (no broker).
test.skip(!process.env.E2E_LIVE, 'needs the make dev stack; run with `make e2e-live`');

for (const [panel, name] of [
  [8, 'Reset counter'], // string payload
  [9, 'Tare scale'], // upstream frames "tare" as bool, so the empty ack arrives as null
] as const) {
  test(`aru action "${name}" is confirmed by the device's empty retained ack`, async ({ page }) => {
    await page.goto(`/d/control-demo?viewPanel=${panel}`);
    const button = page.getByRole('button', { name, exact: true });
    await expect(button).toBeEnabled();
    await page.waitForTimeout(2500); // let the stream drop refId (from the second frame on)
    await button.click();
    await expect(page.getByTestId('status-pending')).toBeVisible();
    await expect(page.getByTestId('status-display-only')).toBeVisible({ timeout: 3000 });
  });
}

test('an action nobody acks ends in "No acknowledgement"', async ({ page }) => {
  const ds = { type: 'grafana-mqtt-datasource', uid: 'mqtt' };
  const topic = 'demo/reactor1/noack/set'; // the fake device has no action here
  await page.request.post('/api/dashboards/db', {
    data: {
      overwrite: true,
      dashboard: {
        uid: 'e2e-noack',
        title: 'e2e no ack',
        panels: [
          {
            id: 1,
            type: 'krupicka-control-panel',
            gridPos: { x: 0, y: 0, w: 12, h: 5 },
            timeFrom: '1m',
            interval: '1s',
            datasource: ds,
            targets: [{ refId: 'A', datasource: ds, topic }],
            options: {
              schemaVersion: 1,
              mode: 'button',
              label: 'No ack',
              valueField: '',
              unit: '',
              staleAfterS: 3,
              writeDatasourceUid: 'mqtt-write',
              writeTopic: topic,
              retain: 'false',
              confirm: false,
              button: { payload: 'reset' },
            },
          },
        ],
      },
    },
  });
  await page.goto('/d/e2e-noack?viewPanel=1');
  await page.waitForTimeout(2500);
  await page.getByRole('button', { name: 'No ack', exact: true }).click();
  await expect(page.getByTestId('status-pending')).toBeVisible();
  await expect(page.getByTestId('status-error')).toBeVisible({ timeout: 6000 });
});
