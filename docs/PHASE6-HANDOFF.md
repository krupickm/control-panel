# Phase 6 handoff — supervisor brief

Cold-start briefing for the orchestrating (supervisor) agent that runs **Phase 6** of
`krupicka-control-panel`.

## Your role
You orchestrate — you do **not** write code yourself. Plan, delegate to `coder` sub-agents
(`/toolkit:plan` → approve → `/toolkit:implement`), gate with `test-runner` / `spec-checker`, and
report. Work directory: `/mnt/d/devel/mqtt-controll` (git repo, branch `main`, remote
`github.com/krupickm/control-panel`). Martin has said **commit directly to `main`** for now — seed
project, no branch/PR yet, one phase per commit. Load the `dev-environment` skill first
(orchestrate-and-delegate stance). **Beware the toolkit assumes Python:** this is a **TypeScript**
plugin; the real unit gate is `make test` = `npm run test:ci` (jest) + `npm run lint` (eslint) +
`uv run pytest` + `uv run ruff`. Tell every `coder` to run `npm run typecheck && make test`, not
pytest alone. CI config (`.github/workflows/`), Playwright config, Makefile, compose, provisioning,
spec, CLAUDE.md and this doc are **config/prose — they stay in the main session**; only *code*
(the e2e `*.spec.ts` test bodies, any src change) is delegated to `coder`.

## Source of truth
`Grafana Control Panel Plugin — Spec.md`. Also read `CLAUDE.md`. Governing section for Phase 6 is
the implementation plan **§6**:

> **6. Tests.** Unit tests for mode → payload, newest value from frames, and staleness; Playwright
> e2e against the development environment. **Done when: CI on Gitea is green on every push.**

⚠️ **The spec says "Gitea" but the remote is GitHub** (`github.com/krupickm/control-panel`), and
`CLAUDE.md` says "GitHub remote under `krupickm`, CI on push", matching the sibling `../mqtt-publish`.
Treat **GitHub Actions** as the target and fix the stale "Gitea" word in the spec (see ambiguity 1).

## Phase 6 scope (spec §6)
Tests + CI. Two deliverables:
1. **Playwright e2e against the dev environment** (the `make dev` stack at `http://localhost:3000`).
2. **CI green on every push** — GitHub Actions running the unit gate (and, as far as practical, e2e).

The **unit** half of §6 ("mode → payload, newest value from frames, staleness") is **already built**
(see below) — Phase 6 mostly adds the e2e layer and the CI pipeline, then fills any unit gap the
spec names that is genuinely missing.

**Done when:** a GitHub Actions workflow runs on every push to `main` and is green — it builds the
plugin, typechecks, lints, and runs the jest unit suite; and Playwright e2e exercises the panel in a
real Grafana (read value renders; a write POSTs through the resource API) either in CI or, if the
private-sibling dependency makes CI e2e impractical, as a documented local-only `make e2e` with CI
running everything else. Decide and record which (ambiguity 2).

**Out of scope** (later phases):
- **Phase 7** — packaging/deploy: signing (`npm run sign`, `GRAFANA_ACCESS_POLICY_TOKEN`),
  `release.yml`, production provisioning, Harbor/k8s, `make dash-push`. Do **not** wire release or
  signing workflows here; CI in Phase 6 is build+test only.
- **Phase 8** — mqtt-panel conversion + Grafana upgrade.
- The sibling `cp-update.yml` (monthly create-plugin update) and `bundle-stats.yml` are maintenance
  niceties, not §6 "done when" — skip unless trivial and wanted.

## What phases 1–5 already give you (committed on `main`, latest `a62ea75`)
- **Unit suite is green and broad: jest 55/55, pytest 18/18**, typecheck/eslint/ruff clean. The
  spec's three named unit concerns are covered already:
  - *mode → payload* — `src/components/{Button,Switch,Slider,Text,Dropdown}Control.test.tsx` and the
    substitution assertions in `src/components/ControlPanel.test.tsx`.
  - *newest value from frames* — `src/useLatestValue.test.ts`.
  - *staleness* — `src/useLatestValue.test.ts` / `ControlPanel.test.tsx` (Live→Stale on the 1 s tick).
  - plus `src/publish.test.ts`, `src/migrations.test.ts`.
  Audit these against §6's wording first; only add a unit test for a genuinely missing case, don't
  re-test what's there.
- **Playwright is scaffolded but has no tests yet.** `@grafana/plugin-e2e` + `@playwright/test` are
  devDeps; `npm run e2e` = `playwright test`; top-level `playwright.config.ts` extends
  `.config/playwright.config.ts` (scaffolded, **do not edit** — extend in the top-level file).
  - The base config sets `baseURL = process.env.GRAFANA_URL || 'http://localhost:3000'` and **does
    not start a server** — e2e assumes Grafana is already up (i.e. `make dev` first).
  - ⚠️ The base config sets **`testDir: './tests'`, which is where the Python `test_fake_device.py`
    lives.** Put e2e specs somewhere that won't collide — e.g. override `testDir`/`testMatch` to
    `tests/e2e/**/*.spec.ts` in the top-level `playwright.config.ts`. Settle this before writing specs.
- **No `.github/` exists** — the create-plugin CI workflows were deliberately not merged in Phase 3.
  **The sibling `../mqtt-publish/.github/workflows/` is the convention reference** and has the full
  create-plugin set: `ci.yml` (build → typecheck → lint → unit → e2e, Node 22, `npm ci`),
  `is-compatible.yml` (latest-Grafana API compat on PRs), plus the Phase-7 ones (`release.yml`,
  `cp-update.yml`, `bundle-stats.yml`). Adapt `ci.yml` (and optionally `is-compatible.yml`); leave
  the rest for Phase 7.
- **Dev stack** (`docker-compose.yaml`, services `mosquitto` + `grafana` + `fakedevice`): Grafana
  13.2 + open Mosquitto + pinned upstream read datasource + sibling write datasource bind-mounted
  **read-only from `../mqtt-publish/dist`** (a hard prerequisite: `cd ../mqtt-publish && make build`).
  `make dev` guards for the sibling dist and uses `--force-recreate`. The provisioned
  **"Control Panel Demo"** dashboard has one panel per mode under `demo/reactor1/<point>`.
- **`make test`** is the unit gate only (no typecheck, no e2e). **`.githooks/pre-push` runs
  `make test`** (enabled via `make hooks`). Keep e2e out of `make test` / pre-push — it needs Docker;
  give it its own `make e2e` target (ambiguity 3).

## What to build
1. **e2e specs (`coder`).** A small set of `@grafana/plugin-e2e` tests in `tests/e2e/` (or chosen
   dir) that drive the **provisioned demo dashboard** on the running `make dev` stack:
   - panel loads and the **read value renders** (the fake device heartbeats `demo/reactor1/temp`);
   - a **write round-trips** — operate a control (e.g. the switch or button), assert the POST to the
     `mqtt-write` resource API is accepted and the displayed value adopts the new state.
   Keep it thin — a couple of high-value flows, not every mode. Use the plugin-e2e fixtures
   (`panelEditPage` / existing-dashboard navigation) and the `gotoDashboardPage`/`uid: control-demo`
   pattern. These are the only genuinely *new tests*; everything else in §6 unit-exists.
2. **Make targets (config — main session).** Add `make e2e` (assumes a stack is up; runs
   `npm run e2e`) and probably `make e2e-ci` (brings the stack up — including building the sibling
   dist — waits for Grafana health, runs e2e, tears down). Add `npm run typecheck` into the CI flow
   (it is not in `make test` today). Decide whether e2e joins `make test` (recommend **no** — Docker
   dependency; keep the pre-push unit gate fast).
3. **GitHub Actions `ci.yml` (config — main session).** Adapt the sibling's `ci.yml`: on push/PR to
   `main`, Node 22, `npm ci` → `npm run typecheck` → `npm run lint` → `npm run test:ci` →
   `npm run build`. Add the Python gate (`uv sync` → `uv run pytest` → `uv run ruff check .`) to match
   `make test`. For e2e in CI, resolve ambiguity 2 (the write datasource comes from a **separate
   private repo**). **Do not** add signing or `GRAFANA_ACCESS_POLICY_TOKEN` — that is Phase 7.

## Dev loop
`make dev` (needs `../mqtt-publish/dist` built: `cd ../mqtt-publish && make build`), then
`npm run e2e` (or `make e2e`) against `http://localhost:3000`. `playwright test --ui` for authoring.
`make dev-down` tears down (`-v`). The unit gate stays `make test`; run it and `npm run typecheck`
before declaring done.

## Resolve these ambiguities first
1. **Gitea vs GitHub.** Spec §6 "done when" says Gitea; the remote, `CLAUDE.md`, and the sibling all
   say GitHub. Confirm GitHub Actions is the target and **fix the stale word in the spec** (a one-word
   prose edit — main session). This is a STALE SPEC fix, not a scope change.
2. **e2e in CI vs local-only.** The e2e stack needs the **sibling write datasource built from the
   separate private repo `krupickm/mqtt-publish`**. Options: (a) check out + build that repo in CI
   (needs a token/deploy key with read access to the private sibling — is one available?);
   (b) publish/cache a built `mqtt-publish/dist` artifact CI can pull; (c) run the **read-path** e2e
   in CI (no write datasource needed → `write` POST tests become local-only or unit-mocked) and keep
   the full write round-trip as a documented **local `make e2e`**. Pick one with Martin — it decides
   whether "CI green on every push" includes e2e or just build+unit. Recommend starting at (c)
   (green CI now, full e2e locally) unless a private-repo CI token is already set up.
3. **e2e test directory.** The scaffold's base config points `testDir` at `./tests` (Python lives
   there). Override to `tests/e2e/**/*.spec.ts` in the top-level `playwright.config.ts` so Playwright
   and pytest don't share a dir. Confirm the override approach.
4. **Does e2e join `make test` / pre-push?** Recommend **no** (keep the unit gate Docker-free and
   fast); e2e gets its own target and runs in CI / on demand.

## Frozen facts (unchanged)
- Plugin id `krupicka-control-panel` (org `krupicka`); `grafanaDependency: ">=11.5.0"`.
- UI strings in **English**. Generic panel — no topic conventions enforced.
- Dev write filter pinned to `demo/+/+/set`; keep demo topics on that 3-level shape.
- Build output in `/dist/`; unsigned plugin loaded via the allow-list in dev. Signing is Phase 7.

## Testing
Two-tier stays: offline jest + pytest units are the `make test` gate (keep 55/55 + 18/18 green).
Playwright e2e is the new **live** tier, run against `make dev` (not part of the fast gate). Gate
with `/toolkit:run-tests` (`make test`) and `/toolkit:check-spec` before declaring done; live-verify
the e2e specs pass against a real `make dev` stack, and that `ci.yml` is green on a pushed commit.

## Environment gotcha
If commands report "command not found", prefix Bash calls with:

```sh
export PATH="/home/martin/.local/bin:/home/martin/.nvm/versions/node/v24.16.0/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:$PATH"
```

## Start by
Reading spec §6, this letter, and `CLAUDE.md`; auditing the existing jest suite against §6's three
named unit concerns (they are largely covered — don't duplicate); settling the four ambiguities
(especially the private-sibling CI question); then producing a right-sized `/toolkit:plan` and
waiting for Martin's approval before any code.
