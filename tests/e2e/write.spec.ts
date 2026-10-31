import { expect, test } from '@grafana/plugin-e2e';

const UID = 'e2e-write';

test('toggling the switch POSTs the payload and goes Pending', async ({ page }) => {
  // No datasource is provisioned in the lean stack; a testdata one gives the query a valid target.
  await page.request.post('/api/datasources', {
    data: { name: 'e2e-testdata', uid: 'e2e-testdata', type: 'grafana-testdata-datasource', access: 'proxy' },
  });
  await page.request.post('/api/dashboards/db', {
    data: {
      overwrite: true,
      dashboard: {
        uid: UID,
        title: 'e2e write',
        panels: [
          {
            id: 1,
            type: 'krupicka-control-panel',
            title: 'read',
            gridPos: { x: 0, y: 0, w: 12, h: 6 },
            datasource: { type: 'grafana-testdata-datasource', uid: 'e2e-testdata' },
            targets: [{ refId: 'A', datasource: { type: 'grafana-testdata-datasource', uid: 'e2e-testdata' } }],
            options: {
              schemaVersion: 1,
              mode: 'switch',
              label: 'Pump',
              valueField: '',
              unit: '',
              staleAfterS: 3600,
              writeDatasourceUid: 'mqtt-write-uid',
              writeTopic: 'demo/reactor1/pump',
              confirm: false,
              button: { payload: '' },
              switch: { onValue: 'ON', offValue: 'OFF' },
              range: { min: '0', max: '100', step: '1', numericText: false },
              dropdown: { options: [] },
            },
          },
        ],
      },
    },
  });

  await page.route('**/api/ds/query**', (route) =>
    route.fulfill({
      json: {
        results: {
          A: {
            status: 200,
            frames: [
              {
                schema: {
                  refId: 'A',
                  fields: [
                    { name: 'time', type: 'time' },
                    { name: 'value', type: 'string' },
                  ],
                },
                data: { values: [[Date.now()], ['OFF']] },
              },
            ],
          },
        },
      },
    })
  );

  const publishUrl = '**/api/datasources/uid/mqtt-write-uid/resources/publish/demo/reactor1/pump';
  await page.route(publishUrl, (route) => route.fulfill({ status: 202, body: '{}' }));

  await page.goto(`/d/${UID}`);
  await expect(page.getByTestId('status-live')).toBeVisible();

  const request = page.waitForRequest(publishUrl);
  await page.getByRole('switch').or(page.getByRole('checkbox')).first().click({ force: true });
  const req = await request;

  expect(req.method()).toBe('POST');
  expect(req.postData()).toBe('ON');
  await expect(page.getByTestId('status-pending')).toBeVisible();
});
