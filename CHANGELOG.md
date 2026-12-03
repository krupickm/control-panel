# Changelog

## 1.0.1 (2026-12-03)

- Fix: writes failed with `crypto.randomUUID is not a function` when Grafana is served over plain HTTP (non-secure context).
- Control panels pin their own time range so the MQTT stream interval isn't widened on long-range dashboards.

## 1.0.0 (2026-11-29)

Initial release.
