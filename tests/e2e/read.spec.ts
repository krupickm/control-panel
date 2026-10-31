import { expect, test } from '@grafana/plugin-e2e';

const UID = 'e2e-read';

test('renders the mocked read value and a Live status', async ({ page }) => {
  // No datasource is provisioned in the lean stack; a testdata one gives the query a valid target.
  await page.request.post('/api/datasources', {
    data: { name: 'e2e-testdata', uid: 'e2e-testdata', type: 'grafana-testdata-datasource', access: 'proxy' },
  });
  await page.request.post('/api/dashboards/db', {
    data: {
      overwrite: true,
      dashboard: {
        uid: UID,
        title: 'e2e read',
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
                data: { values: [[Date.now()], ['ON']] },
              },
            ],
          },
        },
      },
    })
  );

  await page.goto(`/d/${UID}`);
  await expect(page.getByText('ON', { exact: true })).toBeVisible();
  await expect(page.getByTestId('status-live')).toBeVisible();
});
