# krupicka-control-panel

[![CI](https://github.com/krupickm/control-panel/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/krupickm/control-panel/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/krupickm/control-panel)](https://github.com/krupickm/control-panel/releases/latest)
[![License](https://img.shields.io/github/license/krupickm/control-panel)](LICENSE)

A generic Grafana **panel plugin** that turns a single MQTT value into one interactive control —
button, switch, slider, text, or dropdown.

It holds no MQTT connection of its own:

- **Reads** through an ordinary panel query on Grafana's MQTT data source (streamed via Grafana Live).
- **Writes** through the [MQTT Publish data source](https://github.com/krupickm/mqtt-publish)'s
  resource API (`POST /api/datasources/uid/{uid}/resources/publish/{topic}`).

No backend, no proxy, no polling. Grafana authenticates both paths.

See **`Grafana Control Panel Plugin — Spec.md`** for the full specification.

## Status

Stable, in production use. Releases (unsigned plugin zip + `.sha1`) are on the
[releases page](https://github.com/krupickm/control-panel/releases); changes in
[CHANGELOG.md](CHANGELOG.md). Production provisioning: `provisioning/prod/README.md`.

## The green "streaming" dot

The green dot in the panel header is Grafana's own indicator, not part of this plugin. It appears on any
panel whose query is a live stream: here, the MQTT read query delivered through Grafana Live. Panels
with no query (e.g. a pure command button) don't show it.

- **Hover:** shows *Streaming* / *Stop streaming*.
- **Click:** cancels this panel's stream subscription in this browser tab only (broker and other
  viewers are unaffected). The value freezes, the status turns **Stale** after `staleAfterS` and the
  control stops accepting writes; a write still waiting for its read-back turns into an **Error**.
- **To resume:** refresh the dashboard, change the time range, or reload the page.

In normal use, leave it alone: a stopped stream looks like a dead device.

## Requirements

- Grafana `>= 11.5.0` (target 13.2.0)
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

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Report security issues privately, as described in
[SECURITY.md](SECURITY.md).

## License

Apache-2.0. See [LICENSE](LICENSE).
