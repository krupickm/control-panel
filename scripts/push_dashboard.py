"""Build a Grafana dashboard from a storage-point manifest and push it via the HTTP API."""

import argparse
import json
import os
import sys
import urllib.request

READ_DS = {"type": "grafana-mqtt-datasource", "uid": "mqtt"}


def build_dashboard(manifest: dict) -> dict:
    """Pure: one control panel per manifest point, laid out in a 2-column grid."""
    panels = []
    for i, point in enumerate(manifest["points"]):
        options = {"schemaVersion": 1, "writeDatasourceUid": "mqtt-write", **point["options"]}
        panels.append(
            {
                "id": i + 1,
                "type": "krupicka-control-panel",
                "title": point["title"],
                "gridPos": {"x": 12 * (i % 2), "y": 5 * (i // 2), "w": 12, "h": 5},
                "datasource": dict(READ_DS),
                "targets": [{"refId": "A", "datasource": dict(READ_DS), "topic": point["topic"]}],
                "options": options,
                # The MQTT data source flushes one frame per query interval, derived from the time
                # range: a wide dashboard range (48h -> 2m) leaves the control Waiting/Stale.
                # Pin a short panel range + 1s floor so the stream is ~1s on any dashboard range.
                "timeFrom": "1m",
                "hideTimeOverride": True,
                "interval": "1s",
            }
        )
    return {
        "uid": manifest["uid"],
        "title": manifest["title"],
        "schemaVersion": 39,
        "refresh": "5s",
        # Grafana lazy-loads off-screen panels; controls must subscribe on open, not on scroll.
        "preload": True,
        "time": {"from": "now-5m", "to": "now"},
        "panels": panels,
    }


def push(dashboard: dict, url: str, token: str) -> int:
    body = json.dumps({"dashboard": dashboard, "overwrite": True}).encode()
    req = urllib.request.Request(
        f"{url.rstrip('/')}/api/dashboards/db",
        data=body,
        method="POST",
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        return resp.status


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--manifest", required=True)
    p.add_argument("--url", default=os.environ.get("GRAFANA_URL", "http://localhost:3000"))
    p.add_argument("--token", default=os.environ.get("GRAFANA_TOKEN", ""))
    p.add_argument("--dry-run", action="store_true")
    args = p.parse_args(argv)

    with open(args.manifest, encoding="utf-8") as f:
        dashboard = build_dashboard(json.load(f))

    if args.dry_run:
        print(json.dumps(dashboard, indent=2, ensure_ascii=False))
        return 0

    status = push(dashboard, args.url, args.token)
    print(f"Grafana responded {status}")
    return 0 if status == 200 else 1


if __name__ == "__main__":
    sys.exit(main())
