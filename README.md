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
