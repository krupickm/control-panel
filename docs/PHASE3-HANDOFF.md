# Phase 3 handoff — supervisor brief

Cold-start briefing for the orchestrating (supervisor) agent that runs **Phase 3** of
`krupicka-control-panel`.

## Your role
You orchestrate — you do **not** write code yourself. Plan, delegate to `coder` subagents via
`/toolkit:plan` → `/toolkit:implement`, gate their work with `test-runner` and `spec-checker`,
and report. Work directory: `/mnt/d/devel/mqtt-controll` (git repo, branch `main`, private remote
`krupickm/control-panel`). Martin has said **commit directly to `main`** for now — this is a seed
project, no branch/PR needed yet.

## Source of truth
`Grafana Control Panel Plugin — Spec.md`. Also read `CLAUDE.md`. For Phase 3 the governing spec
sections are **Options schema v1**, **Behaviour by mode**, **Read path**, **Unified look**
(status-icon states, `@grafana/ui` + `useStyles2`), and **Source layout**.

## Phase 3 scope (spec "Implementation plan" §3)
Scaffold the plugin with `@grafana/create-plugin` (type: **panel**), define options schema v1
(`types.ts`), implement `useLatestValue` (newest value + time + staleness from data frames),
display-only rendering, and the status icon (Live / Stale / Waiting / Pending / Error /
Display only).

**Done when:** a display-only panel goes *Waiting → Live* on open and *Live → Stale* when the fake
device stops.

**Out of scope here:** the write path and the five control modes — those are **Phase 4**.

## Frozen facts
- Plugin id `krupicka-control-panel` (org `krupicka`).
- `grafanaDependency: ">=11.0.0"` (IPC target 13.2.0).
- UI strings in English.
- The panel is **generic** — the read topic comes from the panel's query on the upstream MQTT
  datasource (uid `mqtt`); it enforces no topic conventions.

## Phase 2 gives you a working dev loop (already verified)
`make dev` brings up Grafana 13.2.0 + open Mosquitto + a fake device publishing retained state to
`demo/reactor1/temp` every 10 s; `make smoke` checks it end-to-end.

- **Prerequisite:** `../mqtt-publish/dist` must be built (`cd ../mqtt-publish && make build`).
- Point a display-only panel at a query on uid `mqtt` for topic `demo/reactor1/temp` to exercise
  the read path; stop the `fakedevice` container to test the Live→Stale transition.
- Dev broker is open/anonymous (ACLs deferred to Phase 7 — see spec Phase 2 "Dev decisions").

## Two reconciliation risks to plan around
1. `create-plugin` generates its own `package.json` scripts and a `.config/` (and may generate its
   own docker-compose). **Integrate, do not clobber** the existing Phase 2 `docker-compose.yaml`,
   `Makefile` (targets `dev`/`dev-down`/`logs`/`test`/`smoke`), and `.githooks/`. The existing
   `pyproject.toml` is only for the Python fake-device helper — keep it.
2. The dev Grafana currently mounts only the **write** datasource. Phase 3 must add a mount +
   allow-unsigned entry for the **panel plugin** itself
   (`/var/lib/grafana/plugins/krupicka-control-panel`, built to `./dist`), and enable `make dev`'s
   watch/build loop.

## Testing
Two-tier. `useLatestValue` and schema logic get offline unit tests (synthetic `DataFrame`s, no
Grafana); live behaviour is checked against `make dev`. Gate with `/toolkit:run-tests` and
`/toolkit:check-spec` before declaring done.

## Environment gotcha
If you are in a Claude Code session started **after 2026-10-30**, the tool-shell `PATH` is fixed
(via `~/.claude/env.sh` + `BASH_ENV`) and `go`/`node`/`uv`/`docker` resolve normally. If commands
report "command not found", prefix each Bash call with:

```sh
export PATH="/home/martin/.local/bin:/home/martin/go/bin:/home/martin/sdk/go/bin:/home/martin/.nvm/versions/node/v24.16.0/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/snap/bin:$PATH"
```

## Start by
Reading the spec's Phase 3 sections, then produce a right-sized `/toolkit:plan` and wait for
Martin's approval before any code.
