# Production deployment — krupicka-control-panel

Phase 7 target: the **IPC Grafana** instance (*not* CERIT k8s). The panel is a
frontend-only, **unsigned** plugin. This directory holds the production
**provisioning templates**; the physical drop of the built plugin into the IPC
Grafana (manual / out-of-band — e.g. the release `.zip` asset unpacked into the
plugins dir, or whatever IPC's config-management uses) is deliberately out of scope
for this repo.

## 1. The plugin artefact

CI (`.github/workflows/ci.yml`) uploads `dist/` as the `plugin-dist` artefact on
every push. A version tag (`v*`) additionally runs `.github/workflows/release.yml`,
which builds and packages the plugin `.zip` via `grafana/plugin-actions/build-plugin`.
Signing is left commented out — the deployment model is unsigned.

## 2. Load it in Grafana

Mount the built plugin **read-only** under the plugins dir and allow the unsigned id:

```
# volume (read-only):
#   <plugin>/dist  ->  /var/lib/grafana/plugins/krupicka-control-panel:ro
# environment:
GF_PLUGINS_ALLOW_LOADING_UNSIGNED_PLUGINS=krupicka-control-panel
```

(If the IPC Grafana already allows other unsigned plugins, append this id to the
existing comma-separated list — e.g. `krupicka-mqttpublish-datasource,krupicka-control-panel`.)

## 3. Provision the data sources

`grafana/datasources/mqtt-read.yaml` and `grafana/datasources/mqtt-write.yaml` here
are the **production** counterparts of the dev ones in `provisioning/grafana/`. They
differ from dev by authenticating as least-privilege broker users and (write)
restricting `minRole`:

| | Read (`mqtt`) | Write (`mqtt-write`) |
| --- | --- | --- |
| Broker user | `grafana-read` (subscribe to state topics only) | `grafana-write` (publish to request topics only) |
| `minRole` | — | Editor |

Secrets are **not** in the repo. Grafana interpolates `$ENV_VAR` references in
provisioning files from the Grafana process environment. Supply, in the IPC Grafana's
environment:

| Env var | Meaning |
| --- | --- |
| `MQTT_BROKER_URI` | production broker, e.g. `tls://broker.ipc.example:8883` |
| `MQTT_READ_PASSWORD` | password for the `grafana-read` broker user |
| `MQTT_WRITE_PASSWORD` | password for the `grafana-write` broker user |

The broker users, their ACLs (read = subscribe-only to state topics; write =
publish-only to request topics) and the client IDs are a broker/datasource concern —
the panel enforces none of it.

## 4. Publish the storage dashboard

Once the plugin loads and the data sources exist, generate and push the storage
dashboard (one `krupicka-control-panel` panel per storage point) from the repo
manifest `dashboards/storage.manifest.json`:

```
make dash-push-dry                      # print the generated dashboard JSON
GRAFANA_URL=https://grafana.ipc.example \
GRAFANA_TOKEN=<service-account-token> \
  make dash-push                        # POST /api/dashboards/db
```

Edit `dashboards/storage.manifest.json` to describe the real storage points (one
entry per point, carrying that panel's options).

### Control panels on a dashboard with a wide time range

The MQTT read data source streams one frame per *query interval*, and Grafana derives
that interval from the panel's time range. On a 48h dashboard it is `2m0s`, so a control
gets its first value up to two minutes late, already older than `staleAfterS` — it sits
in Waiting/Stale and refuses to write. Every control panel therefore needs its own short
range and a 1s floor (`make dash-push` adds these; add them in any other generator):

```json
"timeFrom": "1m", "hideTimeOverride": true, "interval": "1s"
```

A dashboard of controls also sets `"preload": true` (`make dash-push` does): otherwise
Grafana queries a panel only once it is scrolled into view, so off-screen controls start
subscribing late. Leave it off on dashboards of Postgres plots, where lazy loading helps.
