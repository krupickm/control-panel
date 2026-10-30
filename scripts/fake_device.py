"""Fake shop-floor device: heartbeats its state (retained) and adopts values from SET_TOPIC."""

import os
import threading

import paho.mqtt.client as mqtt


def parse_set_payload(payload: bytes | str) -> str:
    """Bare UTF-8 value -> new state (surrounding whitespace stripped)."""
    if isinstance(payload, bytes):
        payload = payload.decode("utf-8")
    return payload.strip()


def format_state(state: str) -> bytes:
    """State -> bare UTF-8 publish payload."""
    return state.encode("utf-8")


def main() -> None:
    host = os.environ.get("MQTT_HOST", "localhost")
    port = int(os.environ.get("MQTT_PORT", "1883"))
    state_topic = os.environ.get("STATE_TOPIC", "demo/reactor1/temp")
    set_topic = os.environ.get("SET_TOPIC", "demo/reactor1/temp/set")
    interval = float(os.environ.get("PUBLISH_INTERVAL_S", "10"))
    state = os.environ.get("INITIAL_VALUE", "20")
    lock = threading.Lock()

    def on_connect(client, userdata, flags, reason_code, properties):
        client.subscribe(set_topic)

    def on_message(client, userdata, msg):
        nonlocal state
        with lock:
            state = parse_set_payload(msg.payload)

    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    client.on_connect = on_connect
    client.on_message = on_message
    client.connect(host, port)
    client.loop_start()
    stop = threading.Event()
    while not stop.is_set():
        with lock:
            payload = format_state(state)
        client.publish(state_topic, payload, retain=True)
        stop.wait(interval)


if __name__ == "__main__":
    main()
