# Contributing

Thanks for your interest. Bug reports, fixes and small improvements are welcome.

## Before you start

The panel is deliberately generic: one panel is one control (button, switch, slider, text,
dropdown). It reads through an ordinary panel query and writes through the
[MQTT Publish data source](https://github.com/krupickm/mqtt-publish). An MQTT connection,
backend, proxy or polling in the panel is **out of scope**, and so are topic conventions and
payload validation, which belong in the data sources and broker. See the
[spec](Grafana%20Control%20Panel%20Plugin%20—%20Spec.md). For anything beyond a bug fix, please
open an issue first so we can agree on the approach.

## Workflow

1. Fork, then branch off `main`.
2. `make hooks` once to enable the git hooks (lint before commit, `make test` before push).
3. Make your change with tests. `make test` must pass (needs Node 22 and
   [uv](https://docs.astral.sh/uv/)). If you touch the UI or the write path, also run the e2e
   suite (needs Docker): `make e2e-up && make e2e && make e2e-down`.
4. Open a pull request against `main`. CI must be green before merge. PRs are
   squash-merged, so the PR title becomes the commit message.

`make dev` brings up a full local stack (Grafana, Mosquitto, a fake device and a demo
dashboard); see the [README](README.md).

## Conventions

- English everywhere: code, UI labels, error messages, docs.
- `npm run typecheck` and `npm run lint` clean. The Python dev helpers in `scripts/` are
  `ruff` clean.
- User-visible changes get a line in [CHANGELOG.md](CHANGELOG.md).

## Dependencies

Each week, Dependabot opens one batched PR per group: npm, GitHub Actions, and Python
(uv, dev helpers only). Minor and patch updates merge automatically once CI is green.
npm major versions are ignored. Bring the Grafana toolchain (TypeScript, eslint, webpack,
`.config/`) up a major by hand with `npx @grafana/create-plugin@latest update`, then
`make test`. Major updates of GitHub Actions and Python packages arrive as PRs and need a
manual review.

By contributing you agree that your contribution is licensed under Apache-2.0.
