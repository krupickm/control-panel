# krupicka-control-panel

A generic Grafana **panel** plugin (TypeScript): one panel = one control. Reads a value via an
ordinary panel query on Grafana's MQTT data source and writes via the `krupicka-mqttpublish-datasource`
resource API. No backend, no connection of its own.

Spec: `Grafana Control Panel Plugin — Spec.md` (source of truth). Sibling project `../mqtt-publish`
is the shipped write data source and the convention reference (GitHub `krupickm/mqtt-publish`).

## Scope
Five control modes (button, switch, slider, text, dropdown), a unified look, read/write behaviour,
packaging and deployment into the Grafana container.

**NOT:**
- No topic conventions, tree-depth limits, or payload preconditions enforced in the panel — it is
  generic; read topic comes from the query, write topic from `writeTopic`. Enforcement lives in the
  data sources / broker.
- No MQTT connection, backend, proxy, or polling in the panel.
- Not the MQTT Publish data source, the upstream MQTT data source, the validator/signer chain, or
  the Postgres plots — all out of scope here.

## Conventions
- Global prefs + toolkit skills apply (`dev-environment`, `cerit-k8s` if/when deployed).
- Language: **TypeScript**, scaffolded by `@grafana/create-plugin` (type: panel) at Phase 3.
- Plugin id: `krupicka-control-panel`. `grafanaDependency: ">=11.5.0"` (raised from `>=11.0.0`
  in Phase 4: the `dropdown` mode uses `@grafana/ui` `Combobox`, which landed in Grafana 11.5.0).
  Standing rule: when the plugin needs a component only available in a later release, raise the floor
  to match. IPC's own target is 13.2.0.
- Code/identifiers English. User-facing UI strings **English** too (generic plugin meant to be
  usable by others — deviates from the usual Czech default).
- Match `../mqtt-publish`: GitHub remote under `krupickm`, `.githooks/` enabled via `make hooks`,
  CI on push. Build output in `/dist/`.

## Status
- **Phase 1 (freeze conventions): done** (2026-10-30) — see spec "Frozen conventions".
- **Phase 2 (dev environment): done** (2026-10-30) — Compose stack (Grafana 13.2.0 + open
  Mosquitto + upstream MQTT read datasource + sibling write datasource bind-mounted from
  `../mqtt-publish/dist` + Python fake device). `make dev` / `make smoke` verified green
  end-to-end (publish via Grafana → device state adopts it). Dev broker is open/anonymous;
  ACLs deferred to Phase 7 (see spec Phase 2 "Dev decisions"). Python dev-helper tooling via uv.
- **Phase 3 (scaffold + read path): done** (2026-10-30) — `@grafana/create-plugin@7.17.0` panel
  scaffold merged in (build system `.config/`, config, `src/`) without clobbering the Phase 2
  compose/Makefile/`.githooks`. Options schema v1 (`types.ts`), pure `latestValue` + `useLatestValue`
  hook with a 1 s re-render tick (so Live→Stale fires with no new data), display-only `ControlPanel`
  and status icon (Waiting/Live/Stale/Error). `grafanaDependency` kept at `>=11.0.0`. `make dev`
  builds the panel to `./dist` and mounts it as an allowed unsigned plugin; `make test` now gates
  Jest + eslint + pytest + ruff. Verified live: panel loads in Grafana 13.2.0, read value renders
  correctly. Gates green (Jest 8/8, pytest 5/5, lint/typecheck clean).
- **Phase 4 (write path + five modes): done** (2026-10-30) — `publish.ts` (`topicToPath` +
  `publish()` POSTing to the MQTT Publish data source resource API, 10 s rxjs timeout, 202→receipt
  else surfaced `error` code/message, no auto-retry). All five modes (button/switch/slider/text/
  dropdown) as stock-`@grafana/ui` components under a uniform `ModeControlProps` contract, each
  POSTing exactly the spec's Behaviour-table body. `ConfirmModal` with fixed wording
  *Send `<payload>` to `<label>`?* + topic underneath (only when `confirm`). Write-state machine
  inline in `ControlPanel`: in-flight disables, 202→Pending until the read value changes, unchanged
  after `staleAfterS`→"no change observed" (hint). Options fully registered in `module.ts` with
  `showIf` per mode; `dropdown.options` edited via a custom `key,name` textarea editor. Status icon
  precedence: Error (query/POST) → Pending → Display-only → read freshness; icon+tooltip only.
  **Two ambiguities resolved:** Error is non-writable like Waiting/Stale (write-enable = `writeTopic`
  set, not in-flight, and value `live` — command buttons with no query skip the freshness gate); a
  mistyped `valueField` surfaces an Error only when frames carry non-time fields but none matches
  (default `''` never errors, no-frames→Waiting). Gate green: jest 49/49, typecheck/eslint/pytest/
  ruff clean; production `npm run build` bundles. **Not yet verified live in `make dev`** — status
  iconography + dropdown-editor ergonomics are provisional, flagged for a visual review.
- **Phase 4.5 (live demo dashboard): done** (2026-10-31) — a provisioned `Control Panel Demo`
  dashboard (`provisioning/grafana/dashboards/demo.json`, folder *Dev*, uid `control-demo`) with one
  panel per mode exercising the options: slider (temp, range 0–100 °C), switch (pump, ON/OFF),
  dropdown (fan, low/med/high), numeric text (setpoint, °C), button+confirm (mode→`RUN`), and a pure
  command button with no query (ping). Backed by a multi-point fake device: `scripts/fake_device.py`
  now parses a `POINTS` JSON env (`[{"state","initial"}]`, set topic = `<state>/set`), heartbeating
  each point retained and adopting each `/set`; single-topic env still works (so `make smoke` passes).
  `docker-compose.yaml` sets the six demo points. Verified live: `make dev` up, all six points
  heartbeat, and every point round-trips through Grafana's `mqtt-write` resource API (202 → device
  adopts → state reflects). All `demo/reactor1/<point>/set` topics fit the pinned `demo/+/+/set`
  write filter. `make dev` uses `--force-recreate` so Grafana always re-reads provisioning and the
  demo dashboard appears on every bring-up (no manual `docker compose restart grafana` needed).
- **Phase 5 (variables + migration stub): done** (2026-10-31) — `ControlPanel` resolves the
  spec-sanctioned fields (`label`, `writeTopic`, `button.payload`, `switch.on/offValue`,
  `range.min/max/step`, `dropdown.options[].{label,value}`) through `replaceVariables` in one
  `useMemo` seam (default format, no `format` arg — `topicToPath` already percent-encodes);
  `valueField`/`unit`/`writeDatasourceUid`/`staleAfterS` deliberately not substituted. Mode
  components, `publish.ts`, `types.ts` unchanged — passing `resolved` down makes every mode use
  substituted values. New `migrations.ts` (`migrateControlPanelOptions`, a v1 no-op typed
  `PanelMigrationHandler<ControlOptions>`) wired in `module.ts` via `.setMigrationHandler`.
  Gate green: jest 55/55, pytest 18/18, typecheck/eslint/ruff clean. **Deliberate deviation from
  spec §5 "done when":** variable support is unit-proven with a mocked `replaceVariables`, not via
  a live `$reactor` two-reactor demo dashboard (Martin script-generates dashboards, doesn't use
  Grafana templating) — the live demo + `reactor2` points are not built. Recorded in spec §5.
- **Phase 6 (tests + CI): done** (2026-10-31) — Playwright e2e + GitHub Actions. §6's three unit
  concerns were already covered (jest 55/55); Phase 6 adds the **e2e layer** and the **CI pipeline**.
  Two thin `@grafana/plugin-e2e` specs in `tests/e2e/` (`read.spec.ts`: mocked query → read value
  renders + `status-live`; `write.spec.ts`: switch toggle → POST to
  `/api/datasources/uid/<uid>/resources/publish/<topic>` with body `ON`, 202 → `status-pending`).
  **e2e mocks the backends** (your decision): runs against a lean `docker-compose.e2e.yaml` (Grafana
  + this panel only — no broker, fake device, or sibling datasource), mocking `/api/ds/query` and the
  publish resource call at the browser level — no Go build, no private-repo token, CI self-contained.
  `playwright.config.ts` `testDir`→`tests/e2e` (keeps Playwright off the Python `tests/` dir);
  `make e2e-up`/`make e2e`/`make e2e-down`; e2e stays **out** of `make test`/pre-push (Docker). New
  `.github/workflows/ci.yml`: unit+build job (typecheck→lint→jest→build + uv pytest/ruff) then a
  dependent mocked-backend e2e job. **No signing/release** (Phase 7). Spec §6 "Gitea"→"GitHub
  Actions" fixed. Gate green: jest 55/55, pytest 18/18, typecheck/eslint/ruff clean; `npm run e2e`
  3/3 against a live lean Grafana. **CI not yet verified green on a pushed commit** (first push will
  confirm the `actions/*@v7`/`@v8` + `astral-sh/setup-uv@v5` pins resolve on the runner).
- **Phase 7 (package + deploy): done** (2026-11-02) — target is the **IPC Grafana**, not CERIT
  k8s; Phase 7 ships the **release artefact + provisioning templates only** (the physical drop into
  IPC's plugins dir stays out-of-band). Plugin stays **unsigned**. New `release.yml` (`v*` tag →
  Node 22, tag==`package.json` check, typecheck/lint/jest/build, zip + `.sha1`, `gh release create`).
  Deliberately **not** `grafana/plugin-actions/build-plugin`: its mandatory catalog validator
  hard-fails ("organization not found" — `krupicka` isn't a Grafana Cloud org), so it never uploads
  the zip. Tag form is `vX.Y.Z` (plugin version `X.Y.Z`). **Private signing considered and
  rejected** (2026-11-29): the signature is bound to Grafana's exact `server.root_url`, and IPC is
  reached by bare IP with no domain — a re-sign per URL change is less convenient than the unsigned
  allow-list. Stay unsigned. **Production provisioning** under
  `provisioning/prod/grafana/datasources/` (read `mqtt` as broker user `grafana-read`; write
  `mqtt-write` as `grafana-write` + `minRole` Editor; secrets via `$ENV_VAR` interpolation, never in
  the repo) + `provisioning/prod/README.md` (unsigned mount + allow-list + env + push steps) — the
  production counterpart of the open/anonymous dev stack. **Dashboard pusher** `scripts/push_dashboard.py`
  (stdlib only): reads a repo JSON manifest `dashboards/storage.manifest.json` (one entry per storage
  point carrying that panel's options — Martin script-generates dashboards, no Grafana templating),
  generates one `krupicka-control-panel` panel per point; `make dash-push` POSTs to
  `/api/dashboards/db`, `make dash-push-dry` prints the JSON. Gate green: typecheck clean, jest 55/55,
  eslint clean, pytest **23/23** (18 + 5 new pusher tests), ruff clean. **§7 "done when" proven live**
  against the local dev stack: `make dev` up, Grafana 13.2.0 loaded the plugin (`type=panel`,
  `signature=unsigned`), `make dash-push` → 200, dashboard served at `/d/storage-control`. Deferred to
  Phase 8 (unchanged): converting existing mqtt-panel copies, unpinning/upgrading Grafana.
- Repo: private remote `krupickm/control-panel`. Phases 1–7 committed on `main`; **v1.0.0 released**
  (2026-11-29) — GitHub release carries `krupicka-control-panel-1.0.0.zip` + `.sha1`.
- **1.1.0 (2026-12-05): per-panel QoS/retain + aru ack semantics** — `qos`/`retain` options sent
  as `?qos=`/`?retain=` to the MQTT Publish resource API; pending now resolves on the sent value read back
  (or an empty message on an ack query = a query on `writeTopic`), else Error after `staleAfterS`.
- **1.1.1 (2026-12-08): refresh fix** — a dashboard refresh blanks the stream's rows (time+value
  `undefined`) until the next publish; `latestValue` skips blank rows, `useLatestValue` holds the last
  reading per query (key = targets + valueField), `ackMark`/`ackedSince` ignore blank rows.
- **Repo hardening (2026-12-10)** — public-facing: SECURITY/CONTRIBUTING/CoC, issue forms, PR
  template; Dependabot (npm minor/patch, Actions, uv) auto-merges on green CI. `main` is protected
  by ruleset (PR + linear history + squash-only, required check `CI passed`), so **releases go via
  PR**: bump `package.json` + CHANGELOG in a PR, squash-merge, then tag `vX.Y.Z` on `main`.
  `@grafana/*` deps at 13.3.2 while IPC runs 13.2.0: use only APIs that exist in 13.2.
- **Next: Phase 8** — convert existing mqtt-panel copies across dashboards (HTTP API, `make
  dash-push-dry` conversion mode, JSONata manual-mapping flags), remove mqtt-panel, unpin/upgrade
  Grafana.
