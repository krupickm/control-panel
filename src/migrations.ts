import { PanelMigrationHandler } from '@grafana/data';
import { ControlOptions } from './types';

// Deliberate v1 no-op: the seam exists so future schema changes have a place to land.
export const migrateControlPanelOptions: PanelMigrationHandler<ControlOptions> = (panel) => panel.options ?? {};
