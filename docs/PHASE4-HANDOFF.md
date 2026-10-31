# Phase 4 handoff — supervisor brief

Cold-start briefing for the orchestrating (supervisor) agent that runs **Phase 4** of
`krupicka-control-panel`.

## Your role
You orchestrate — you do **not** write code yourself. Plan, delegate to `coder` subagents via
`/toolkit:plan` → `/toolkit:implement`, gate their work with `test-runner` and `spec-checker`,
and report. Work directory: `/mnt/d/devel/mqtt-controll` (git repo, branch `main`, private remote
`krupickm/control-panel`). Martin has said **commit directly to `main`** for now — this is a seed
project, no branch/PR needed yet. Load the `dev-environment` skill at the start (orchestrate-and-
delegate stance, build loop, tooling).

## Source of truth
`Grafana Control Panel Plugin — Spec.md`. Also read `CLAUDE.md`. For Phase 4 the governing spec
sections are **Write: the publish call**, **Behaviour by mode**, **Write path**, **Unified look**
(the `Pending` status, the fixed confirmation-dialog wording, the `@grafana/ui` component list),
and **Options schema v1** (the write/nested fields whose editors are not yet registered).

## Phase 4 scope (spec "Implementation plan" §4)
Write path + the five control modes. Button, switch, slider, text, dropdown; the confirmation
dialog; the `pending` and "no change observed" states.

**Done when:** each mode POSTs exactly the body in the Behaviour-by-mode table, no POST is possible
while Waiting or Stale (or Error — see ambiguity 1 below), and every publish error code is shown
readably.

**Out of scope here** (do not build — later phases):
- **Phase 5:** `replaceVariables` on label/writeTopic/payloads/range, and the `setMigrationHandler`
  v1 no-op (`migrations.ts`). Phase 4 uses the raw option values; the behaviour-table bodies are
  literal, so variables are not needed yet.
- **Phase 6:** Playwright e2e wiring + CI. **Phase 7:** packaging/deploy. **Phase 8:** conversion.

## What Phase 3 already gives you (done, committed `bf7399e`, verified live)
The scaffold and the **display-only read path** are in. Build/test/dev loop reconciled. Current
source (`src/`):
- `types.ts` — `ControlOptions` schema v1 **in full already** (all write/nested fields present:
  `writeTopic`, `writeDatasourceUid`, `confirm`, `button`, `switch`, `range`, `dropdown`). Also
  `Status = 'waiting' | 'live' | 'stale' | 'error'` — **you add `'pending'`** (and decide on a
  display-only indicator; the spec lists "Display only" as a status).
- `useLatestValue.ts` — pure `latestValue(data, valueField, staleAfterS, now)` + the `useLatestValue`
  hook (1 s re-render tick). **Reuse as-is**; this is your freshness/"value changed" source.
- `components/ControlPanel.tsx` — the layout row and the status-icon mapping (`statusInfo`). It has
  an explicit **Phase-4 mount point**: `{/* Phase 4: mount the mode component ... */}` with an empty
  `<div className={styles.control} />`. Wire the per-mode component and the write-state into here.
- `styles.ts` — the single look definition (`getStyles`). Add control/dialog styling here, nowhere else.
- `module.ts` — registers **only** the read-path options so far (`mode`, `label`, `valueField`,
  `unit`, `staleAfterS`). **You register the rest** (below).

The spec's **Source layout** lists `publish.ts` and the five `components/*Control.tsx` — none exist
yet; they are your Phase 4 work.

## What to build
1. **`publish.ts`** — `topic → path`, the POST, and error mapping. Exactly the call in the spec's
   "Write: the publish call": `getBackendSrv().fetch` to
   `POST /api/datasources/uid/{writeDatasourceUid}/resources/publish/{topicPath}`, body = payload,
   headers `Content-Type: text/plain; charset=utf-8` + an `X-Request-Id` UUID, `showErrorAlert: false`,
   client timeout 10 s. `202` → receipt; otherwise surface the response's `error` code/message. Keep
   it a plain function (not a class) — one call site.
2. **Register the remaining options** in `module.ts`: `writeTopic`, `writeDatasourceUid`
   (default `'mqtt-write'`), `confirm` (default `true`), `button.payload`, `switch.onValue`/`offValue`
   (defaults `'true'`/`'false'`), `range.min`/`max`/`step`/`numericText`, `dropdown.options`. Use
   `showIf` on `options.mode` so each mode shows only its own fields.
3. **Five mode components** under `src/components/` (`ButtonControl`, `SwitchControl`, `SliderControl`,
   `TextControl`, `DropdownControl`), stock `@grafana/ui` only (`Button`, `Switch`, `Slider`, `Input`,
   `Combobox`, `ConfirmModal`, `Icon`). Each renders its control and, on action, runs the write flow.
4. **Confirmation dialog** (`ConfirmModal`) with wording fixed in code: *Send `<payload>` to `<label>`?*
   with the topic in small text underneath (only when `options.confirm`).
5. **Write-path state machine** in/around `ControlPanel`: disable the control while the request is in
   flight; on `202` show **Pending** until the read value changes; if it has not changed after
   `staleAfterS`, show "no change observed" (a hint, not an error); on any error show the code/message
   inline. Never POST while Waiting/Stale. The plugin never retries.
6. **Enabled-when** per the Behaviour table: `writeTopic` set **and** value fresh. Special case: a
   panel with **no query** is a pure command **button** (enabled whenever `writeTopic` is set).

## Dev loop for exercising the write path (`make dev` already wired)
`make dev` builds the panel to `./dist`, mounts it as an allowed unsigned plugin, and brings up
Grafana 13.2.0 + open Mosquitto + the pinned upstream read datasource + the sibling write datasource
+ the fake device. `make smoke` is the end-to-end check.

- **Prerequisite:** `../mqtt-publish/dist` must be built (`cd ../mqtt-publish && make build`). `make dev` guards for it.
- To exercise a write: a control pointed at **`writeTopic = demo/reactor1/temp/set`**,
  `writeDatasourceUid = mqtt-write`, with a query on uid `mqtt` for topic `demo/reactor1/temp`. POST
  → `202` → the fake device adopts the value onto the state topic → the panel's read value changes →
  Pending resolves to Live.
- **Write-filter constraint (dev):** the sibling write datasource's `topicFilters` is pinned to the
  demo shape **`demo/+/+/set`**. Publishing to a topic outside that shape returns a 4xx — expected;
  keep test topics on the demo shape. (It widens to arbitrary-depth `…/set` in `mqtt-publish` later.)
- Dev broker is open/anonymous (ACLs are a Phase 7 production concern).

## Resolve these two ambiguities first (flagged by Phase 3 spec-check)
1. **Error-vs-Stale precedence / write gating.** The read path sets status `'error'` (not `'stale'`)
   on a query error. Phase 4 must treat **Error as non-writable too** (not just Waiting/Stale).
   Decide whether the single status icon keeps "error overrides stale" (likely yes) and make the
   write-enable predicate block Waiting **and** Stale **and** Error **and** in-flight.
2. **Mistyped `valueField`.** A configured field that doesn't exist currently reports `waiting`, not
   an error. Decide whether to surface this as an error so users notice a typo. Spec is silent —
   confirm the choice with Martin or pick the least-surprising behaviour and note it.

## Frozen facts (unchanged)
- Plugin id `krupicka-control-panel` (org `krupicka`); `grafanaDependency: ">=11.0.0"` (IPC target 13.2.0).
- UI strings in **English** (generic plugin; overrides the usual Czech default).
- Empty `writeTopic` = display only. `writeDatasourceUid` default `'mqtt-write'`.
- The panel is **generic**: it enforces no topic conventions; the write filter/ACLs live in the data
  source and broker.
- **Button payload is explicit** (`button.payload`), not "the current value". **Switch** sends the
  target state's `onValue`/`offValue`, never "flip whatever is shown". **Dropdown** always shows the
  read-back state, not the user's pick.

## Reconciliation risk to plan around
- **`Combobox` at the Grafana 11 floor.** The dropdown mode uses `@grafana/ui` `Combobox`; Phase 1
  froze a note that build/test must confirm every component (notably `Combobox`) exists at 11. If it
  only exists above 11, raise `grafanaDependency` to match **and record why** in `CLAUDE.md` + spec.

## Testing
Two-tier (see `dev-environment`). Offline unit tests (jest, synthetic data / mocked `getBackendSrv`)
for: each mode → exact POST body from the Behaviour table; topic→path encoding and the publish error
mapping in `publish.ts`; the write-enable predicate (disabled while Waiting/Stale/Error/in-flight);
the pending→"no change observed" transition driven by `latestValue`. Live behaviour against `make dev`.
Gate with `/toolkit:run-tests` (runs `make test` = jest + eslint + pytest + ruff) and
`/toolkit:check-spec` before declaring done. Keep the existing Phase 3 tests green.

## Environment gotcha
If commands report "command not found" (session started before the PATH fix landed), prefix each
Bash call with:

```sh
export PATH="/home/martin/.local/bin:/home/martin/go/bin:/home/martin/sdk/go/bin:/home/martin/.nvm/versions/node/v24.16.0/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/snap/bin:$PATH"
```

## Start by
Reading the spec's write-path sections, this letter, and `CLAUDE.md`; settling the two ambiguities
above; then producing a right-sized `/toolkit:plan` and waiting for Martin's approval before any code.
