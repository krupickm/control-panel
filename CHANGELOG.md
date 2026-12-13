# Changelog

## 1.1.2 (2026-12-13)

- Fix: an action button with a query on its write topic (aru ack) never confirmed and showed
  "No acknowledgement within N s". The MQTT data source sets `refId` only on the first stream
  frame, so the panel never found the ack frame; it now also matches frames by the topic in their
  Live channel.
- Dev stack: the fake device answers aru-style actions (`ACTIONS`, `ACK_DELAY_S`, `ACTION_FAIL`);
  the demo dashboard has a reset (string) and a tare (bool) action button.

## 1.1.1 (2026-12-08)

- Fix: with a dashboard refresh shorter than the device's publish interval, controls showed
  `undefined` (Grafana blanks the stream's rows on every refresh). The panel now keeps the last
  value until new data arrives; it still goes Stale after `staleAfterS`.
- Fix: a write right after a refresh could miss its acknowledgement on the write topic.

## 1.1.0 (2026-12-05)

- Per-panel QoS and retain (Write options; Default = the write data source's setting). Needs a
  MQTT Publish data source that accepts `?qos=`/`?retain=`.
- Write confirmation follows the aru MQTT contract: pending until the read value equals the sent
  value, or — with a query on the write topic — until an empty acknowledgement arrives there;
  otherwise Error after `staleAfterS`, showing the actual value. Replaces "no change observed".
- A command button without any query no longer goes pending after a successful send.

## 1.0.3 (2026-12-03)

- Text mode: the button label is a panel option (`text.buttonLabel`, default "Send").

## 1.0.2 (2026-12-03)

- Controls show their retained value ~1 s after page load or reload, instead of waiting for the device's next publish.
- Generated control dashboards set `preload: true`, so off-screen controls start reading on open, not on scroll.
- Slider: pressing Enter in the number field sends the typed value (previously only on blur).

## 1.0.1 (2026-12-03)

- Fix: writes failed with `crypto.randomUUID is not a function` when Grafana is served over plain HTTP (non-secure context).
- Control panels pin their own time range so the MQTT stream interval isn't widened on long-range dashboards.

## 1.0.0 (2026-11-29)

Initial release.
