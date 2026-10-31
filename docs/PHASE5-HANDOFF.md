# Phase 5 handoff — supervisor brief

Cold-start briefing for the orchestrating (supervisor) agent that runs **Phase 5** of
`krupicka-control-panel`.

## Your role
You orchestrate — you do **not** write code yourself. Plan, delegate to `coder` sub-agents
(`/toolkit:plan` → approve → `/toolkit:implement`), gate with `test-runner` / `spec-checker`, and
report. Work directory: `/mnt/d/devel/mqtt-controll` (git repo, branch `main`, private remote
`krupickm/control-panel`). Martin has said **commit directly to `main`** for now — seed project, no
branch/PR yet, one phase per commit. Load the `dev-environment` skill first (orchestrate-and-delegate
stance). **Beware the toolkit assumes Python:** this is a **TypeScript** plugin; the real gate is
`make test` = `npm run test:ci` (jest) + `npm run lint` (eslint) + `uv run pytest` + `uv run ruff`.
Tell every `coder` to run `npm run typecheck && make test`, not pytest alone. Config/prose/YAML edits
(Makefile, compose, provisioning, spec, CLAUDE.md, this doc) stay in the main session; only *code* is
delegated.

## Source of truth
`Grafana Control Panel Plugin — Spec.md`. Also read `CLAUDE.md`. Governing sections for Phase 5:
**Options schema v1** (the sentence "Label, write topic, payloads and range values pass through the
panel's `replaceVariables` before use … Range values are strings so they can hold variables; they are
parsed after substitution"), **Dependencies** (the `setMigrationHandler` note), and the implementation
plan **§5**.

## Phase 5 scope (spec "Implementation plan" §5)
Variables + migration stub.
1. **`replaceVariables` everywhere the spec allows.**
2. **`setMigrationHandler` wired with a v1 no-op** (`src/migrations.ts`).

**Done when:** one panel using `$reactor` in its query **and** its `writeTopic` controls two different
reactors by switching a dashboard variable (spec §5 "Done when"). A migration no-op is registered and
a panel still loads unchanged.

**Out of scope** (later phases): Playwright e2e + CI (Phase 6); packaging/deploy + production
provisioning (Phase 7); mqtt-panel conversion + Grafana upgrade (Phase 8). Do **not** add real schema
migrations — v1 is the only schema, so the handler is a deliberate no-op seam for future bumps.

## What Phase 4 / 4.5 already give you (committed `16a0b63`, `36a0e81`; verified live)
Current `src/`:
- `types.ts` — `ControlOptions` (schema v1, `schemaVersion: 1`), `Status`, and `ModeControlProps`
  (`{ options, value, disabled, onSend }`).
- `publish.ts` — `topicToPath` + `publish(uid, topic, payload, opts?)`. **Uses the raw `topic`/
  `payload` it is handed** — substitution happens upstream (your job), not here.
- `components/ControlPanel.tsx` — owns the read value (`useLatestValue`), the write-state machine,
  the `ConfirmModal`, the status icon, and passes `options`/`value`/`disabled`/`onSend` to the mode
  component. **This is the single place to resolve variables** (see below).
- `components/{Button,Switch,Slider,Text,Dropdown}Control.tsx` — each reads its slice of `options`
  and computes the payload. `SliderControl` exports `parseRange` (`Number()` of `range.min/max/step`),
  imported by `TextControl`; these parse **after** substitution must have happened.
- `components/DropdownOptionsEditor.tsx` — `key,name` textarea editor for `dropdown.options`.
- `module.ts` — `PanelPlugin(...).setPanelOptions(...)`. **No `setMigrationHandler` yet** — you add it.
- `styles.ts` — the one look file.

Dev stack (Phase 4.5): `make dev` brings up Grafana 13.2 + Mosquitto + the pinned read datasource +
the sibling write datasource + a **multi-point fake device** driven by a `POINTS` JSON env in
`docker-compose.yaml`, and auto-provisions the **"Control Panel Demo"** dashboard
(`provisioning/grafana/dashboards/demo.json`). `make dev` uses `--force-recreate`, so provisioning
reloads on every bring-up. All demo points live under `demo/reactor1/<point>` and fit the pinned
write filter `demo/+/+/set`.

## What to build
1. **Resolve variables in `ControlPanel` (one seam).** `ControlPanel` receives `replaceVariables`
   from `PanelProps`. Build a **resolved `ControlOptions`** (same shape, substituted strings) via
   `useMemo` on `[options, replaceVariables]`, and pass *that* to the mode component, the confirm
   dialog, and `publish`. Substitute exactly the spec-sanctioned fields and **no others**:
   - `label` (display + confirm dialog)
   - `writeTopic` (before `topicToPath`)
   - `button.payload`
   - `switch.onValue` / `switch.offValue` (substitute **then** compare to the read value for the
     switch position, and send the substituted target)
   - `range.min` / `range.max` / `range.step` (substitute **then** `Number()`-parse — keep
     `parseRange` working on the resolved strings)
   - `dropdown.options[].value` (goes on the wire). Decide on `label` too — see ambiguity 2.
   - **Do NOT substitute** `valueField`, `unit`, `writeDatasourceUid`, `staleAfterS` (not in the
     spec's list). The **read topic** is the panel's query and Grafana substitutes it natively — no
     panel code needed; just exercise it in the demo.
   Keeping this in `ControlPanel` means `ModeControlProps` and the mode components stay unchanged.
2. **`src/migrations.ts` + wire it.** Add a v1 no-op migration handler and register it in `module.ts`
   with `.setMigrationHandler(...)`. The handler takes the `PanelModel` and returns its existing
   options unchanged (a seam; future schema bumps switch on `schemaVersion`). Confirm the exact
   `@grafana/data` signature at the installed version (13.2.4).
3. **Dev demo for the "done when" (config — main session).** Add a second reactor so the variable
   actually switches devices: extend the fake device `POINTS` in `docker-compose.yaml` with
   `demo/reactor2/<point>` initial values, and add a dashboard **variable** `$reactor`
   (custom/constant options `reactor1,reactor2`) plus a panel whose query topic is
   `demo/$reactor/temp` and `writeTopic` is `demo/$reactor/temp/set`. Put it on the existing demo
   dashboard or a small `variables-demo.json`. Both `demo/reactor2/temp/set` etc. fit `demo/+/+/set`.

## Dev loop
`make dev` (needs `../mqtt-publish/dist` built: `cd ../mqtt-publish && make build`). Open
`http://localhost:3000` → "Control Panel Demo". For Phase 5, switch `$reactor` between `reactor1` and
`reactor2` and confirm the same stored panel reads and writes the selected reactor. `make smoke` is
the single-topic end-to-end check; `make dev-down` tears down (`-v`).

## Resolve these ambiguities first
1. **Substitution format.** `replaceVariables(value, scopedVars?, format?)`. Default format is fine
   for topics/payloads (`topicToPath` already percent-encodes the path). Confirm no `format` arg is
   needed; don't double-encode.
2. **Dropdown option labels.** The schema comment says the dropdown list allows variables. Values
   must be substituted (they go on the wire). Decide whether to substitute the display `label` too
   (reasonable, symmetric) — pick one and note it. Spec is silent.
3. **Empty-after-substitution.** If `writeTopic` resolves to empty (unset variable), the panel is
   display-only by the existing rule — confirm that's the intended, least-surprising behaviour.

## Frozen facts (unchanged)
- Plugin id `krupicka-control-panel` (org `krupicka`); `grafanaDependency: ">=11.5.0"` (raised in
  Phase 4 for `Combobox`; standing rule: a needed component may raise the floor — update `plugin.json`
  + spec + `CLAUDE.md` and note why).
- UI strings in **English**. The panel is **generic** — no topic conventions enforced; the write
  filter/ACLs live in the data source and broker.
- Write filter in dev is pinned to `demo/+/+/set`; keep demo topics on that 3-level shape.

## Testing
Two-tier. Offline jest units (mock `replaceVariables` so `$reactor` → `reactor2`): assert the POST
topic/path and each mode's POST body use the **substituted** values; assert the switch position
compares against the substituted `onValue`/`offValue`; assert `range` is substituted before parsing.
A `migrations.ts` test: the v1 handler returns options unchanged. Keep the Phase 4 suite green
(jest 49/49 today). Gate with `/toolkit:run-tests` (`make test`) and `/toolkit:check-spec` before
declaring done. Live-verify the `$reactor` switch in `make dev`.

## Environment gotcha
If commands report "command not found", prefix Bash calls with:

```sh
export PATH="/home/martin/.local/bin:/home/martin/.nvm/versions/node/v24.16.0/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:$PATH"
```

## Start by
Reading the spec's variables/migration sentences, this letter, and `CLAUDE.md`; settling the three
ambiguities; then producing a right-sized `/toolkit:plan` and waiting for Martin's approval before any
code.
