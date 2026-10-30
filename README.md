# krupicka-control-panel

A generic Grafana **panel plugin** that turns a single MQTT value into one interactive control —
button, switch, slider, text, or dropdown.

It holds no MQTT connection of its own:

- **Reads** through an ordinary panel query on Grafana's MQTT data source (streamed via Grafana Live).
- **Writes** through the [MQTT Publish data source](https://github.com/krupickm/mqtt-publish)'s
  resource API (`POST /api/datasources/uid/{uid}/resources/publish/{topic}`).

No backend, no proxy, no polling. Grafana authenticates both paths.

See **`Grafana Control Panel Plugin — Spec.md`** for the full specification.

## Status

Early development. Phase 1 (conventions frozen). Not yet scaffolded — the plugin code lands in
Phase 3 via `@grafana/create-plugin`.

## Requirements

- Grafana `>= 11.0.0` (target 13.2.0)
- Grafana's MQTT data source (for reads) and `krupicka-mqttpublish-datasource` (for writes)

## Development environment

Docker Compose stack: Grafana 13.2 + open Mosquitto + the upstream MQTT data source + the
`krupicka-mqttpublish-datasource` write data source + a fake device.

**Prerequisites**

- Docker daemon running.
- The sibling write data source built: `cd ../mqtt-publish && make build`
  (`docker-compose.yaml` bind-mounts `../mqtt-publish/dist`).
- Internet on first start (`GF_INSTALL_PLUGINS` and PyPI for the fake device).

**Demo topics**

- `demo/reactor1/temp` — device state, published retained every `PUBLISH_INTERVAL_S` (default 10 s).
- `demo/reactor1/temp/set` — write topic; the device adopts any value published here.

**Commands**

- `make dev` — start the stack (Grafana on http://localhost:3000, anonymous admin).
- `make dev-down` — stop the stack and **wipe its volumes**.
- `make logs` — follow the logs.
- `make smoke` — end-to-end check of the running stack: Grafana health, both data sources
  provisioned, publish a value via the write resource (expects HTTP 202), confirm the device
  state topic shows it.

**Visual check**

Open http://localhost:3000 -> Dev folder -> the verify dashboard. Its stat panel shows
`demo/reactor1/temp` updating live.
