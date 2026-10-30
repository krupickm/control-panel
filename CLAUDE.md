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
- Plugin id: `krupicka-control-panel`. `grafanaDependency: ">=11.0.0"` (IPC target 13.2.0).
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
- Repo: private remote `krupickm/control-panel`. Phase 2 work is **uncommitted** (untracked).
- **Next: Phase 3** — `@grafana/create-plugin` scaffold + read path (options schema v1,
  `useLatestValue`, display-only rendering, status icon). create-plugin brings the TS build and
  its own package scripts — reconcile with the existing Makefile/`.githooks` then.
