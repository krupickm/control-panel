import json
import urllib.request
from pathlib import Path

import push_dashboard
from push_dashboard import build_dashboard, main

SEED = Path(__file__).resolve().parent.parent / "dashboards" / "storage.manifest.json"


def _manifest(n=3):
    return {
        "uid": "u1",
        "title": "T",
        "points": [
            {
                "title": f"P{i}",
                "topic": f"storage/t{i}/state",
                "options": {"mode": "switch", "writeTopic": f"storage/t{i}/state/set"},
            }
            for i in range(n)
        ],
    }


def test_build_dashboard_one_panel_per_point():
    m = _manifest(3)
    panels = build_dashboard(m)["panels"]
    assert len(panels) == 3
    for panel, point in zip(panels, m["points"], strict=True):
        assert panel["type"] == "krupicka-control-panel"
        assert panel["options"]["schemaVersion"] == 1
        assert panel["options"]["writeTopic"] == point["options"]["writeTopic"]
        assert panel["options"]["mode"] == "switch"
    assert [p["id"] for p in panels] == [1, 2, 3]


def test_build_dashboard_wires_read_datasource():
    m = _manifest(2)
    for panel, point in zip(build_dashboard(m)["panels"], m["points"], strict=True):
        assert panel["datasource"]["uid"] == "mqtt"
        target = panel["targets"][0]
        assert target["datasource"]["uid"] == "mqtt"
        assert target["topic"] == point["topic"]


def test_build_dashboard_grid_layout():
    pos = [p["gridPos"] for p in build_dashboard(_manifest(5))["panels"]]
    assert [g["x"] for g in pos] == [0, 12, 0, 12, 0]
    assert [g["y"] for g in pos] == [0, 0, 5, 5, 10]
    assert all(g["w"] == 12 and g["h"] == 5 for g in pos)


def test_build_dashboard_defaults_write_datasource():
    panel = build_dashboard(_manifest(1))["panels"][0]
    assert panel["options"]["writeDatasourceUid"] == "mqtt-write"


def test_build_dashboard_pins_stream_interval():
    # Without this the MQTT stream interval follows the dashboard range (48h -> 2m flushes).
    panel = build_dashboard(_manifest(1))["panels"][0]
    assert (panel["timeFrom"], panel["hideTimeOverride"], panel["interval"]) == ("1m", True, "1s")


def test_build_dashboard_preloads_panels():
    assert build_dashboard(_manifest(1))["preload"] is True


def test_dry_run_emits_valid_json(capsys, monkeypatch):
    def boom(*a, **k):
        raise AssertionError("network call in dry-run")

    monkeypatch.setattr(urllib.request, "urlopen", boom)
    monkeypatch.setattr(push_dashboard, "push", boom)
    assert main(["--dry-run", "--manifest", str(SEED)]) == 0
    out = json.loads(capsys.readouterr().out)
    assert out["uid"] == json.loads(SEED.read_text())["uid"]
    assert out["panels"]
