import { migrateControlPanelOptions } from './migrations';

describe('migrateControlPanelOptions', () => {
  it('returns v1 options unchanged', () => {
    const options = { schemaVersion: 1 as const, label: 'x' };
    expect(migrateControlPanelOptions({ id: 1, type: 'krupicka-control-panel', options } as any)).toBe(options);
  });
});
