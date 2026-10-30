import pytest
from fake_device import format_state, parse_set_payload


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
