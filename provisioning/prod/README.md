# Production deployment — krupicka-control-panel

Phase 7 target: the **IPC Grafana** instance (*not* CERIT k8s). The panel is a
frontend-only plugin with a **private signature** (from v1.0.1; v1.0.0 is unsigned). This directory holds the production
**provisioning templates**; the physical drop of the built plugin into the IPC
Grafana (manual / out-of-band — e.g. the release `.zip` asset unpacked into the
plugins dir, or whatever IPC's config-management uses) is deliberately out of scope
for this repo.

## 1. The plugin artefact

CI (`.github/workflows/ci.yml`) uploads `dist/` as the `plugin-dist` artefact on
every push. A version tag (`v*`) additionally runs `.github/workflows/release.yml`,
which builds, **privately signs** and packages the plugin `.zip` + `.sha1` as a GitHub
release. Signing needs two repo settings:

- secret `GRAFANA_ACCESS_POLICY_TOKEN` — Grafana Cloud access policy token (`plugins:write`)
  of the `krupicka` org;
- variable `GRAFANA_ROOT_URLS` — comma-separated, must equal the target Grafana's
  `server.root_url` **exactly** (e.g. `http://10.0.0.5:3000/`; Grafana's default when
  unset is `http://localhost:3000/`). A changed root URL needs a re-signed release.

## 2. Load it in Grafana

Unpack the release zip (it contains a `krupicka-control-panel/` folder) and mount it
**read-only** under the plugins dir:

```
# volume (read-only):
#   krupicka-control-panel  ->  /var/lib/grafana/plugins/krupicka-control-panel:ro
```

Signed: **no** `GF_PLUGINS_ALLOW_LOADING_UNSIGNED_PLUGINS` entry needed (remove
`krupicka-control-panel` from it if it was added for v1.0.0). Grafana logs
`signature=private` on load; `invalid signature` means the root URL doesn't match.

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
