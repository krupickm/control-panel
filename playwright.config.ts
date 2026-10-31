import type { PluginOptions } from '@grafana/plugin-e2e';
import { defineConfig } from '@playwright/test';
import baseConfig from './.config/playwright.config';

/**
 * Read environment variables from file.
 * https://github.com/motdotla/dotenv
 */
// require('dotenv').config();

/**
 * See https://playwright.dev/docs/test-configuration.
 */
export default defineConfig<PluginOptions>(baseConfig, {
  // The scaffolded base config points testDir at ./tests, where the Python
  // test_fake_device.py lives. Keep Playwright specs in their own dir so the two
  // runners never collide. The `auth` project keeps its own testDir (plugin-e2e).
  testDir: './tests/e2e',
});
