import pytest
from fake_device import (
    Action,
    Point,
    action_reply,
    format_state,
    parse_actions,
    parse_points,
    parse_set_payload,
    state_topic_for_set,
)


@pytest.mark.parametrize(
    ("payload", "expected"),
    [(b"80", "80"), ("true", "true"), (b"ON", "ON"), (b" 42\n", "42")],
)
def test_parse_set_payload_bare_value(payload, expected):
    assert parse_set_payload(payload) == expected


def test_applied_set_payload_reaches_next_publish():
    state = "20"
    assert format_state(state) == b"20"
    state = parse_set_payload(b"80")
    assert format_state(state) == b"80"


@pytest.mark.parametrize(
    ("topic", "expected"),
    [
        ("demo/reactor1/temp/set", "demo/reactor1/temp"),
        ("demo/reactor1/temp", "demo/reactor1/temp"),
        ("a/set/b", "a/set/b"),
        ("a/b/set", "a/b"),
        ("a/set/set", "a/set"),
    ],
)
def test_state_topic_for_set(topic, expected):
    assert state_topic_for_set(topic) == expected


FALLBACK = {"fallback_state": "s", "fallback_set": "s/custom", "fallback_initial": "1"}


def test_parse_points_two_points():
    env = '[{"state": "demo/r/temp", "initial": "20"}, {"state": "demo/r/pump", "initial": "OFF"}]'
    assert parse_points(env, **FALLBACK) == [
        Point("demo/r/temp", "demo/r/temp/set", "20"),
        Point("demo/r/pump", "demo/r/pump/set", "OFF"),
    ]


@pytest.mark.parametrize("env", [None, "", "[]"])
def test_parse_points_falls_back_to_single_point(env):
    assert parse_points(env, **FALLBACK) == [Point("s", "s/custom", "1")]


@pytest.mark.parametrize("env", ["{not json", '[{"initial": "1"}]', '{"state": "x"}', "[1]"])
def test_parse_points_rejects_malformed(env):
    with pytest.raises(ValueError):
        parse_points(env, **FALLBACK)


def test_parse_actions():
    env = '[{"topic": "demo/r/reset/set", "payload": "reset"}]'
    assert parse_actions(env) == [Action("demo/r/reset/set", "reset")]
    assert parse_actions(None) == parse_actions("") == []


@pytest.mark.parametrize(
    "env", ["{not json", '{"topic": "x"}', '[{"topic": "x"}]', '[{"payload": "y"}]']
)
def test_parse_actions_rejects_malformed(env):
    with pytest.raises(ValueError):
        parse_actions(env)


@pytest.mark.parametrize(
    ("payload", "retained", "fail", "expected"),
    [
        (b"", False, False, "ignore"),  # 1. own ack echo
        (b"", True, False, "ignore"),
        (b"reset", True, False, "clear"),  # 2. stale retained command
        (b"bogus", True, False, "clear"),
        (b"bogus", False, False, "ignore"),  # 3. unknown payload, no ack
        (b"reset", False, False, "ack"),  # 4. act + ack
        (b"reset", False, True, "ignore"),  # device error: no ack
    ],
)
def test_action_reply_follows_aru_rules(payload, retained, fail, expected):
    assert action_reply(payload, retained, "reset", fail) == expected
