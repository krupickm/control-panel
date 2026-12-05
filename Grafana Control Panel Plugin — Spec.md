# Grafana Control Panel Plugin — Spec

Oct 20, 2026 · @Martin · Phase 1 conventions frozen 2026-10-30

We build our own Grafana panel plugin that keeps the shape and behaviour of the geeks-r-us mqtt-panel, but holds no connection of its own. It reads through an ordinary panel query on Grafana's MQTT data source and writes through our [MQTT Publish data source](https://claude.ai/code/artifact/2b87cd43-5cb0-4775-b63a-077f03d6f6af). No backend, no proxy, no polling.

## Scope

- **In scope:** the panel plugin — options, control modes, read and write behaviour, look, packaging, and deployment into the Grafana container.
- **Generic by design:** the plugin imposes no topic conventions, tree-depth limits, or payload preconditions. Its read topic is whatever the panel's query specifies and its write topic is whatever `writeTopic` holds; it sends the payload and shows the result. Any topic allow-listing or ACL enforcement lives in the data sources and the broker, never in the panel.
- **Out of scope here:** the MQTT Publish data source (its own spec), Grafana's MQTT data source (used as is, version pinned), the MQTT validator/signer chain, the Postgres plots (which stay in stock panels), and all topic-tree and broker-ACL conventions — those are deployment and data-source concerns, recorded below only as the IPC deployment's context.
- **Why replace mqtt-panel:** it is an AngularJS panel (`MetricsPanelCtrl`) that opens its own websocket MQTT connection from the browser with credentials in panel options. Angular panels no longer run on current Grafana, which is what pins the stack to an old version.
- **Goal:** one plugin, one look, controls users copy freely from the generated storage dashboard; a plugin update restyles every copy.

## Reference: what mqtt-panel does

We keep its four control modes, add a dropdown mode, and keep its separate read and write topics and its template-variable support. The read topic moves into the panel's query and the broker settings move into the two data sources, so the panel itself stores no connection details. Read from the plugin's [source](https://raw.githubusercontent.com/geeks-r-us/mqtt-panel/master/src/module.ts) and [README](https://github.com/geeks-r-us/mqtt-panel).

| mqtt-panel option | What it does | New plugin |
| --- | --- | --- |
| `mode`: Text, Slider, Switch, Button | Control type | Kept, same four modes, plus a new `dropdown` mode |
| `mqttTopicSubscribe` | Topic the panel listens to for its displayed value | Moved into the panel's query on the MQTT data source |
| `mqttTopicPublish` | Topic the panel publishes to | Kept as `writeTopic`, published through the MQTT Publish data source |
| `mqttTopicQuery` | JSONata expression applied to a JSON payload | Dropped: the MQTT data source turns JSON payloads into fields; the panel picks one with `valueField` |
| `receiveOnly` | Display only, no publishing | Derived: empty `writeTopic` means display only |
| `model.text` | Button / send label | Kept as `label` |
| `model.minValue`, `maxValue`, `step` | Slider range | Kept under `range` |
| `model.onValue`, `offValue` (default `true` / `false`) | Payloads a switch publishes | Kept under `switch` |
| `mqttProtocol`, `mqttServer`, `mqttServerPort` | Websocket broker address | Dropped: the broker connection lives in the two data sources |
| `mqttAuth`, `mqttUser`, `mqttPassword` | Broker credentials stored in the panel | Dropped: each data source has its own broker user; the browser only holds its Grafana session |

Behaviours worth carrying over or fixing:

- **Template variables.** mqtt-panel ran topics, labels, ranges and payloads through Grafana's variable substitution. We keep that, so one stored control can serve several devices via a dashboard variable.
- **Read-before-write.** mqtt-panel refused the first publish until a message had arrived, but its flag logic let the second click through anyway. We make it strict: a control stays disabled until its query has delivered a fresh value.
- **Button payload.** mqtt-panel's Button published the panel's current value, which is unclear. We give the button an explicit `payload`.

## Architecture

&#91;embedded content: data path · reads and writes through Grafana's plugin backends\]

The panel has no backend and opens no connection of its own. Reads are an ordinary panel query on Grafana's MQTT data source, streamed to the browser through Grafana Live; writes are a POST to the MQTT Publish data source's resource endpoint. Grafana authenticates both, and plots keep reading Postgres through stock panels.

## Topics and calls

The panel defines no endpoint of its own. It relies on the IPC topic-tree conventions, on a query against the MQTT data source for reading, and on the MQTT Publish data source's resource API for writing.

### Topic tree rules (IPC deployment convention — not enforced by the panel)

These are conventions of the IPC *deployment*, not rules the plugin applies. The control panel enforces none of them: to it, topics are arbitrary-depth and opaque. They are recorded here so the data sources, broker ACLs and storage dashboard share one layout.

- Each level is 1–64 characters from `A–Z a–z 0–9 _ . -`, case-sensitive, at most 16 levels, no empty levels, no wildcards, no first level starting with `$`. Topics then never need URL encoding and copy straight into `mosquitto_sub`.
- Payloads are UTF-8 text: a bare value (`80`, `true`, `ON`) or JSON.
- Devices publish their state every 10 s, which is what makes staleness detectable.
- Layout (frozen Phase 1): `{site}/{device}/{point}` with optional further levels for state, and the same path plus a trailing `/set` for requests — **arbitrary depth**. The write data source's filter must therefore allow arbitrary-depth `…/set`, not a fixed `+/+/+/set`.

### Read: the panel's query

- Data source: Grafana's MQTT data source, provisioned as uid `mqtt`. The query's topic is the state topic.
- Values arrive as a live stream through Grafana Live; the panel re-renders on each message. JSON payloads arrive as separate fields.

### Write: the publish call

`POST /api/datasources/uid/{writeDatasourceUid}/resources/publish/{topic}`, body = payload, as defined in the [MQTT Publish data source spec](https://claude.ai/code/artifact/2b87cd43-5cb0-4775-b63a-077f03d6f6af). It answers `202` with a receipt, or an error object whose `error` code the panel shows. The panel sends it through Grafana's own HTTP client:

```typescript
await lastValueFrom(
  getBackendSrv().fetch({
    method: 'POST',
    url: `/api/datasources/uid/${uid}/resources/publish/${topicPath}`,
    data: payload,
    headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Request-Id': requestId },
    showErrorAlert: false,
  })
);
```

`showErrorAlert: false` because the panel shows errors inline instead of as a global toast.

## Data sources

Two provisioned data sources, two broker users, two client IDs. The split doubles as least privilege: even a plugin bug cannot make the read side write.

|  | Read | Write |
| --- | --- | --- |
| Plugin | [Grafana MQTT data source](https://grafana.com/docs/plugins/grafana-mqtt-datasource/latest/), version pinned | MQTT Publish data source (this project) |
| Provisioned uid | `mqtt` | `mqtt-write` |
| Client ID | `grafana-mqtt-read` | `grafana-mqtt-write` |
| Broker user and ACL | `grafana-read`: subscribe to state topics only | `grafana-write`: publish to request topics only |
| QoS | 0 (upstream subscribes at QoS 0) | 1 |
| Who may use it | Any Grafana user who can see the dashboard | `minRole` Editor, set in the data source |

- **The panel is agnostic to all of this.** The ACLs, filters and QoS above belong to the two data sources and the broker; relaxing the write filter to arbitrary-depth `…/set` happens in the MQTT Publish data source, not here.
- **Pin the upstream version** in Compose (`GF_INSTALL_PLUGINS=grafana-mqtt-datasource 1.3.8`, the current release) and run the panel's end-to-end tests before raising it. The panel reads values through standard field handling, so an upstream format change shows up in the tests, not on the shop floor.
- **Upstream limits** that matter here: MQTT v3.1.x only, QoS 0 subscriptions, timestamps taken on arrival at Grafana ([docs](https://grafana.com/docs/plugins/grafana-mqtt-datasource/latest/)). All three are fine with a 10 s state heartbeat.

## Plugin spec

One panel = one control. Every copy carries its full definition in its panel JSON: the read topic in the panel's query, everything else in the panel options.

### Options schema v1

```typescript
export interface ControlOptions {
  schemaVersion: 1;
  mode: 'button' | 'switch' | 'slider' | 'text' | 'dropdown';
  label: string;               // variables allowed
  valueField: string;          // field in the query result; '' = first non-time field
  unit: string;                // shown after the value, e.g. '°C'; '' = none
  staleAfterS: number;         // default 30 = three missed 10 s heartbeats
  writeDatasourceUid: string;  // default 'mqtt-write'
  writeTopic: string;          // '' = display only; variables allowed
  confirm: boolean;            // default true
  qos: '' | '0' | '1' | '2';   // '' = write data source default; sent as ?qos=
  retain: '' | 'true' | 'false'; // '' = write data source default; sent as ?retain=
  button: { payload: string };                      // variables allowed
  switch: { onValue: string; offValue: string };    // default 'true' / 'false'
  text: { buttonLabel: string };                    // default 'Send'
  range: { min: string; max: string; step: string; numericText: boolean };
  dropdown: { options: { label: string; value: string }[] };  // hardcoded list; variables allowed
}
```

- The read topic is not an option: it is the panel's query on the `mqtt` data source, so the standard query editor sets it and template variables work there as everywhere.
- Label, write topic, payloads and range values pass through the panel's `replaceVariables` before use, as mqtt-panel did with `templateSrv`. Range values are strings so they can hold variables; they are parsed after substitution.
- `range` serves both the slider and the text mode. With `numericText` on, text input must parse as a number inside the range.
- A panel without a query is a pure command button; every other mode needs a query.

### Behaviour by mode

| Mode | Shows | POST body | Enabled when |
| --- | --- | --- | --- |
| `button` | Label | `button.payload` | `writeTopic` set; if the panel has a query, its value is fresh |
| `switch` | On if the value equals `onValue`, off if it equals `offValue`, otherwise unknown | The target state's value, `onValue` or `offValue`, never "flip whatever is shown" | Value fresh |
| `slider` | Current value + unit, slider | Value on release, clamped to range, as a decimal string | Value fresh |
| `text` | Current value + unit, input, button (`text.buttonLabel`, default Send) | Typed text; with `numericText`, a number inside the range | Value fresh |
| `dropdown` | The label of the option whose `value` equals the read value; otherwise the raw value, marked unknown | The chosen option's `value` | Value fresh |

The dropdown's options are a hardcoded list in the panel options for now. It always shows the read-back state, not the user's pick: choosing an option opens the confirmation, POSTs, and the display changes only when the read-back value matches.

### Read path

1. The panel's query on the MQTT data source streams frames through Grafana Live; Grafana re-renders the panel on each message.
2. The value is the last entry of `valueField` (or the first non-time field) in the newest frame; its time is the matching entry of the time field, which upstream sets on arrival at Grafana.
3. No value since the panel opened: show "waiting for first value"; controls stay disabled.
   - **Mistyped `valueField` (Phase 4 decision).** The field-not-found error fires only when `valueField` is set *and* the newest frame carries at least one non-time field but none matches the name — then the status is Error (`field '<name>' not found`). With no frames yet, or no non-time field at all, the panel stays Waiting. The default `''` (first non-time field) never raises this error. Rationale: MQTT has no schema, so we only cry "typo" once the stream is actually delivering fields and the named one is absent — never before first data.
4. Value older than `staleAfterS`: show it as stale and disable writing until a fresh message arrives. Commands are never sent on stale state.
5. Query error: keep the last value, mark it stale, show the error.

### Write path

1. The user acts. With `confirm` on, a dialog states the label, the payload and the topic.
2. POST through `getBackendSrv().fetch` to the publish endpoint of `writeDatasourceUid`, with `Content-Type: text/plain; charset=utf-8`, an `X-Request-Id` UUID and `showErrorAlert: false`. Client timeout 10 s.
3. While the request is in flight the control is disabled.
4. `202`: show "pending" until the write is confirmed, else after `staleAfterS` show Error ("failed") with the actual value. Confirmation (aru `mqtt-contract.md`):
   - **Ack target** — a panel query whose `topic` equals `writeTopic` (an action, e.g. a button): confirmed by an empty message on that topic newer than the last one seen at click time (server timestamps, so no clock skew). That query's frames are not the read value and it does not count as a read query. Non-empty messages there (our own publish) are ignored.
   - **Otherwise, with a read query** (state commands, any mode): confirmed when the read value equals the sent payload — as strings, or numerically (`80.0` confirms `80`).
   - **No query at all** (pure command button): the `202` is final, no pending.
5. Any error: show the `error` code and message from the response inline. The plugin never retries a POST on its own. A failed POST does not by itself lock the control — the user may act again (a manual retry, still fresh); only Waiting, Stale, a query Error, or an in-flight request disable it. "Error (query or POST) is non-writable" refers to the query-error read state, not a past POST failure held open.

## Unified look

The options editor has no colour, size, font or style options at all, so the look lives only in plugin code and every copy follows a plugin update.

- **Components:** only stock `@grafana/ui` (`Button`, `Switch`, `Slider`, `Input`, `Combobox`, `ConfirmModal`, `Icon`, `Tooltip` for the status hover, and `TextArea` in the dropdown-options editor), styled with `useStyles2` and theme tokens. Light and dark themes come for free.
- **Layout:** one row, left to right: label · current value with unit · control · status icon. The control scales with panel width; below a minimum width the value and control stack.
- **Status icon:** one fixed set of states, the same in every mode. It is **icon + hover tooltip only, no text badge** beside the control, so a dashboard with tens of these stays legible (Phase 4 decision). Displayed status is computed by precedence: Error (query or POST) overrides all, then Pending, then the read freshness Stale / Live / Waiting; "Display only" (no `writeTopic`) still shows read freshness with the hint in the tooltip, and a pure command button (no query) shows a neutral command icon. The write path is gated as non-writable while Waiting, Stale, Error, or a request is in flight.

| State | Meaning |
| --- | --- |
| Live | Last value newer than `staleAfterS` |
| Stale | Last value older than that; writing disabled |
| Waiting | No value since the panel opened |
| Pending | POST accepted, waiting for confirmation (sent value read back, or empty ack) |
| Error | Last query or POST failed; hover shows the error code |
| Display only | No `writeTopic` |

- **Disabled state** always explains itself on hover ("waiting for first value", "display only", "request in flight").
- **Confirmation dialog** wording is fixed in code: *Send `<payload>` to `<label>`?* with the topic in small text underneath.

## Project, build and deployment

Scaffold with Grafana's `create-plugin` (type: panel), keep the code in the repo on GitHub (`krupickm/control-panel`), build in CI, and mount the built plugin into the Grafana container as an explicitly allowed unsigned plugin.

### Scaffold and dev loop

Following Grafana's [panel plugin tutorial](https://grafana.com/developers/plugin-tools/tutorials/build-a-panel-plugin): `npx @grafana/create-plugin@latest` → choose *panel* → `npm install` → `npm run dev` (watch build) → `docker compose up` (dev Grafana on port 3000 with the plugin mounted). The tutorial requires Grafana 10 or later and an LTS Node.js. Plugin id (frozen): `krupicka-control-panel` (org `krupicka`, convention `<org>-<name>-panel`), and `plugin.json` sets `grafanaDependency: ">=11.5.0"` (raised from `>=11.0.0` in Phase 4 for `Combobox`; IPC's own target is 13.2.0).

### Source layout

```text
control-panel/
├── src/
│   ├── plugin.json          # type panel, id, grafanaDependency
│   ├── module.ts            # PanelPlugin, setPanelOptions, setMigrationHandler
│   ├── types.ts             # ControlOptions, schema v1
│   ├── migrations.ts        # schemaVersion upgrades
│   ├── publish.ts           # topic → path, POST, error mapping
│   ├── useLatestValue.ts    # newest value, time and staleness from data frames
│   ├── components/
│   │   ├── ControlPanel.tsx # layout row, status icon
│   │   ├── ButtonControl.tsx
│   │   ├── SwitchControl.tsx
│   │   ├── SliderControl.tsx
│   │   ├── TextControl.tsx
│   │   └── DropdownControl.tsx
│   └── styles.ts            # the one place the look is defined
├── tests/                   # Playwright e2e, scaffolded
└── package.json
```

### Dependencies

- `@grafana/data` and `@grafana/ui` public APIs, plus `getBackendSrv` from `@grafana/runtime` for the POST. No other runtime internals, no extra libraries.
- Grafana 13 moved plugins to React 19, and Grafana Labs had to update its own plugins for it ([source](https://grafana.com/blog/business-intelligence-plugins-for-grafana-a-support-update/)). Grafana 13.2 removes `config.apps` and `config.panels` from `@grafana/runtime` ([source](https://grafana.com/whats-new/2026-04-13-deprecation-and-removal-timeline-for-configapps-and-configpanels-in--grafana-runtime/)). Staying on public `@grafana/ui` / `@grafana/data` APIs keeps upgrades to a rebuild.
- Schema changes go through `setMigrationHandler`, which Grafana calls before a panel first loads when the saved plugin version differs ([source](https://grafana.com/developers/plugin-tools/how-to-guides/panel-plugins/migration-handler-for-panels)).

### Deployment

1. CI on GitHub Actions runs `npm ci`, lint, unit tests, `npm run build`, and archives `dist/` as the plugin artefact.
2. The artefact is mounted read-only into the Grafana container under `/var/lib/grafana/plugins/<plugin-id>`.
3. Compose sets `GF_PLUGINS_ALLOW_LOADING_UNSIGNED_PLUGINS=<plugin-id>`, the documented way to load a specific unsigned plugin ([example](https://pkg.go.dev/github.com/VictoriaMetrics/victorialogs-datasource@v0.14.1)).
4. The dashboard pusher generates the storage dashboard with panels of this type.
5. Provisioning creates the `mqtt` and `mqtt-write` data sources described under Data sources.

## Implementation plan

Eight phases. The read path needs only the upstream data source; the write path waits for phase 2 of the MQTT Publish data source. The last phase converts existing mqtt-panel copies and unpins Grafana.

1. **Freeze the conventions.** Topic-tree rules and layout, data source uids, broker users and their ACLs.
   - Done when: the open questions about the tree are closed and the broker ACLs are written down.
2. **Development environment.** Compose with Grafana, Mosquitto, the pinned upstream MQTT data source, the MQTT Publish data source, and a fake device script that publishes state every 10 s and applies whatever arrives on its request topic.
   - Done when: a stock stat panel shows the fake device's value live, and a curl publish through Grafana changes it.
   - **Dev decisions (2026-10-30):**
     - **Open broker.** The dev Mosquitto is open/anonymous — no auth, no ACLs, no `grafana-read`/`grafana-write` users. The broker users and ACLs in §Data sources are a *production* concern and land with deployment (Phase 7), not in the dev stack; the least-privilege read/write split is therefore not demonstrated in dev.
     - **Write data source in dev** is the sibling `mqtt-publish` plugin, bind-mounted read-only from `../mqtt-publish/dist` into the Grafana container (loaded as an allowed unsigned plugin). This makes a **built checkout of `../mqtt-publish` a hard dev prerequisite** (`cd ../mqtt-publish && make build`); `make dev` guards for it.
     - **Demo topic & filter.** The dev stack uses `demo/reactor1/temp` (+`/set`). The write data source's `topicFilters` is pinned to the demo shape `["demo/+/+/set"]` as a placeholder; it widens to arbitrary-depth `…/set` once `mqtt-publish` relaxes its filter.
3. **Scaffold and read path.** `create-plugin`, options schema v1, `useLatestValue`, display-only rendering, status icon.
   - Done when: a display-only panel goes Waiting → Live on open and Live → Stale when the fake device stops.
4. **Write path and the five modes.** Button, switch, slider, text, dropdown; confirmation dialog; pending and "no change observed".
   - Done when: each mode POSTs exactly the body in the behaviour table, no POST is possible while Waiting or Stale, and every publish error code is shown readably.
5. **Variables and migration stub.** `replaceVariables` everywhere the spec allows; `setMigrationHandler` wired with a v1 no-op.
   - Done when: one panel using `$reactor` in its query and write topic controls two different reactors by switching the variable. **(2026-10-31) Deliberately verified by mocked jest units instead** (substituted values reach the POST / mode payload / switch comparison / range parse): Martin does not use Grafana templating (dashboards are script-generated), so the panel-side `replaceVariables` pass-through is built and unit-proven but the live two-reactor demo dashboard + `reactor2` device points are not built. The behaviour is fully implemented; only this live acceptance demo is deferred. **(2026-10-31) Deliberately verified by mocked jest units instead** (substituted values reach the POST / mode payload / switch comparison / range parse): Martin does not use Grafana templating (dashboards are script-generated), so the panel-side `replaceVariables` pass-through is built and unit-proven but the live two-reactor demo dashboard + `reactor2` device points are not built. The behaviour is fully implemented; only this live acceptance demo is deferred. **(2026-10-31) Deliberately verified by mocked jest units instead** (substituted values reach the POST / mode payload / switch comparison / range parse): Martin does not use Grafana templating (dashboards are script-generated), so the panel-side `replaceVariables` pass-through is built and unit-proven but the live two-reactor demo dashboard + `reactor2` device points are not built. The behaviour is fully implemented; only this live acceptance demo is deferred.
6. **Tests.** Unit tests for mode → payload, newest value from frames, and staleness; Playwright e2e against the development environment.
   - Done when: CI on GitHub Actions is green on every push.
   - **(2026-10-31) e2e mocks the backends.** The Playwright specs run against a lean Grafana (just this panel plugin; no broker, fake device, or sibling write datasource) and mock the query data and the write resource API (`/api/datasources/uid/<uid>/resources/publish/...` → fake 202) at the browser level. The write data source has a defined, shipped API, so e2e asserts the panel calls it correctly rather than spinning the full stack — keeping CI self-contained and green without a Go build or a private-repo token. A full live round-trip stays available via `make dev` + the demo dashboard for manual verification.
7. **Package and deploy.** CI artefact, read-only mount, unsigned-plugin allow-list, both data sources provisioned, storage dashboard generated by the pusher.
   - Done when: the production Grafana loads the plugin and `make dash-push` publishes the storage dashboard with the new panels.
   - **(2026-11-02) Decisions & deliverables.** Target is the **IPC Grafana**, not CERIT k8s; Phase 7 ships the **release artefact + provisioning templates only** — the physical drop into IPC's plugins dir stays out-of-band (`provisioning/prod/README.md`). Plugin stays **unsigned** (`release.yml` on a `v*` tag via `grafana/plugin-actions/build-plugin`, signing commented out). **Production provisioning** under `provisioning/prod/grafana/datasources/` (read `mqtt` as broker user `grafana-read`, write `mqtt-write` as `grafana-write` + `minRole` Editor; secrets via `$ENV_VAR` interpolation, never in the repo) — the production counterpart of the open/anonymous dev stack. The **dashboard pusher** is `scripts/push_dashboard.py` (stdlib only): it reads a **repo JSON manifest** (`dashboards/storage.manifest.json`, one entry per storage point carrying that panel's options — Martin script-generates dashboards, so no Grafana templating), generates one `krupicka-control-panel` panel per point, and `make dash-push` POSTs it to `/api/dashboards/db` (`make dash-push-dry` prints the JSON). Generation is unit-tested; the live `make dash-push` acceptance is proven against the **local dev stack**, not IPC. **Deferred to Phase 8** (unchanged): converting existing mqtt-panel copies and unpinning/upgrading Grafana.
8. **Convert existing mqtt-panel copies, then upgrade Grafana.** A script over all dashboards via Grafana's HTTP API turns each subscribe topic into a query on `mqtt` and each publish topic into `writeTopic`, using the table in the Reference section, with a dry-run mode like `make dash-push-dry`. JSONata expressions are flagged for manual mapping to `valueField`. It edits JSON directly, so it does not need the Angular plugin to load.
   - Done when: no dashboard contains an mqtt-panel panel, the script's report lists anything it could not map, mqtt-panel is removed, and Grafana is upgraded.

## Frozen conventions (Phase 1 — 2026-10-30)

- [x] **Topic tree layout.** Arbitrary depth; the panel is agnostic. IPC deployment convention: `{site}/{device}/{point}[/…]` for state and the same path plus a trailing `/set` for requests. Enforcement (if any) is in the data sources / broker, not the panel. The MQTT Publish data source's write filter will be relaxed from `+/+/+/set` to arbitrary-depth `…/set` (tracked in that project).
- [x] **State topics are retained.** Devices publish state with the retain flag, so a panel opened between heartbeats shows the last value instead of Waiting. This is a device/deployment convention; the panel neither sets nor requires it, it only benefits. The write data source's `retain`/QoS are defaults; a panel overrides them per message with `retain`/`qos` (actions should set retain *No*, state commands may set *Yes*).
- [x] **Retained value is re-primed on mount** (2026-12-03). The upstream MQTT data source (1.3.8) shares one server-side stream per (interval, topic) among all viewers and sends a joining viewer nothing, so after a reload a control waited for the next heartbeat (5–8 s measured on the dev stack). On mount the panel issues one extra query to the MQTT data source (`src/primeRetained.ts`) under a random sub-second interval: a fresh stream makes the data source re-SUBSCRIBE, the broker re-sends the retained value into every stream on the topic, and the control is Live in ~1 s. The prime ends on first data, after 5 s, or on unmount; other data sources are left alone. Generated control dashboards also set `preload: true` so off-screen controls do not wait for scroll.
- [x] **Broker.** `eclipse-mosquitto:2.0`, as in the MQTT Publish dev stack. Its browser-facing websocket listener, used only by the old AngularJS mqtt-panel, is closed after migration — the new read path uses Grafana Live (server-side), not a browser socket.
- [x] **Grafana versions.** Current stack: old 8/9 (Angular-pinned). `plugin.json` sets `grafanaDependency: ">=11.5.0"` so the plugin is usable by others on any supported Grafana (upstream MQTT also needs 11+). IPC's own target is 13.2.0. Build/test must confirm every `@grafana/ui` component used exists at the floor; if one raises the floor, raise `grafanaDependency` to match and note why. **Raised to `>=11.5.0` in Phase 4** because the `dropdown` mode uses `@grafana/ui` `Combobox`, introduced in Grafana 11.5.0 ([migration guide](https://grafana.com/developers/plugin-tools/migration-guides/update-from-grafana-versions/migrate-11_6_x-to-12_0_x)). Standing rule: when the plugin needs a component that is only available from a later release, raise the floor to match.
- [x] **Payload formats.** Mostly bare values (`80`, `true`, `ON`). `valueField` default stays `''` = first non-time field; JSON payloads are the per-panel exception, handled by naming a field.
- [x] **Plugin id and name.** `krupicka-control-panel` (org `krupicka`, matching `krupicka-mqttpublish-datasource`; convention `<org>-<name>-panel`).

## Open questions

- None remaining for Phase 1.

## Sources

- [geeks-r-us/mqtt-panel README](https://github.com/geeks-r-us/mqtt-panel) and [module.ts](https://raw.githubusercontent.com/geeks-r-us/mqtt-panel/master/src/module.ts)
- [MQTT Publish data source spec](https://claude.ai/code/artifact/2b87cd43-5cb0-4775-b63a-077f03d6f6af)
- [Grafana MQTT data source docs](https://grafana.com/docs/plugins/grafana-mqtt-datasource/latest/)
- [Grafana: Build a panel plugin](https://grafana.com/developers/plugin-tools/tutorials/build-a-panel-plugin)
- [Grafana: Migration handler for panels](https://grafana.com/developers/plugin-tools/how-to-guides/panel-plugins/migration-handler-for-panels)
- [Grafana: config.apps / config.panels removal in 13.2](https://grafana.com/whats-new/2026-04-13-deprecation-and-removal-timeline-for-configapps-and-configpanels-in--grafana-runtime/)
- [Grafana Labs: BI plugins support update (Grafana 13, React 19)](https://grafana.com/blog/business-intelligence-plugins-for-grafana-a-support-update/)
- [Unsigned plugin allow-list example](https://pkg.go.dev/github.com/VictoriaMetrics/victorialogs-datasource@v0.14.1)
