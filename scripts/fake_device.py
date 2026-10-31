"""Fake shop-floor device: heartbeats its state (retained) and adopts values from SET_TOPIC."""

import json
import os
import threading
from dataclasses import dataclass

import paho.mqtt.client as mqtt


def parse_set_payload(payload: bytes | str) -> str:
    """Bare UTF-8 value -> new state (surrounding whitespace stripped)."""
    if isinstance(payload, bytes):
        payload = payload.decode("utf-8")
    return payload.strip()


def format_state(state: str) -> bytes:
    """State -> bare UTF-8 publish payload."""
    return state.encode("utf-8")


def state_topic_for_set(set_topic: str) -> str:
    """Strip one trailing `/set` segment; a topic not ending in `/set` is returned unchanged."""
    return set_topic.removesuffix("/set")


@dataclass(frozen=True)
class Point:
    state: str
    set: str
    initial: str


def parse_points(
    points_env: str | None, *, fallback_state: str, fallback_set: str, fallback_initial: str
) -> list[Point]:
    """POINTS JSON array of {"state", "initial"?} -> points; empty/absent -> the single fallback."""
    if not points_env or not points_env.strip():
        return [Point(fallback_state, fallback_set, fallback_initial)]
    try:
        raw = json.loads(points_env)
    except json.JSONDecodeError as e:
        raise ValueError(f"POINTS is not valid JSON: {e}") from e
    if not isinstance(raw, list):
        raise ValueError("POINTS must be a JSON array")
    if not raw:
        return [Point(fallback_state, fallback_set, fallback_initial)]
    points = []
    for item in raw:
        if not isinstance(item, dict) or not item.get("state"):
            raise ValueError(f"POINTS entry missing 'state': {item!r}")
        state = str(item["state"])
        points.append(Point(state, f"{state}/set", str(item.get("initial", ""))))
    return points


def main() -> None:
    host = os.environ.get("MQTT_HOST", "localhost")
    port = int(os.environ.get("MQTT_PORT", "1883"))
    interval = float(os.environ.get("PUBLISH_INTERVAL_S", "10"))
    points = parse_points(
        os.environ.get("POINTS"),
        fallback_state=os.environ.get("STATE_TOPIC", "demo/reactor1/temp"),
        fallback_set=os.environ.get("SET_TOPIC", "demo/reactor1/temp/set"),
        fallback_initial=os.environ.get("INITIAL_VALUE", "20"),
    )
    states = {p.state: p.initial for p in points}
    # Keyed by set topic so on_message needs no suffix guessing for the fallback's custom SET_TOPIC.
    by_set = {p.set: p.state for p in points}
    lock = threading.Lock()

    def on_connect(client, userdata, flags, reason_code, properties):
        for p in points:
            client.subscribe(p.set)

    def on_message(client, userdata, msg):
        state_topic = by_set.get(msg.topic) or state_topic_for_set(msg.topic)
        with lock:
            if state_topic in states:
                states[state_topic] = parse_set_payload(msg.payload)

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    client.on_connect = on_connect
    client.on_message = on_message
    client.connect(host, port)
    client.loop_start()
    stop = threading.Event()
    while not stop.is_set():
        with lock:
            payloads = {t: format_state(v) for t, v in states.items()}
        for topic, payload in payloads.items():
            client.publish(topic, payload, retain=True)
        stop.wait(interval)


if __name__ == "__main__":
    main()
