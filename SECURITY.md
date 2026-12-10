# Security policy

This panel sends MQTT commands, which may reach real devices, through the
[MQTT Publish data source](https://github.com/krupickm/mqtt-publish). So security reports are
taken seriously.

## Reporting a vulnerability

**Do not open a public issue.** Report privately via
[GitHub private vulnerability reporting](https://github.com/krupickm/control-panel/security/advisories/new).

Please include the affected version, your Grafana version, the panel options involved
(redact topics if needed), and steps to reproduce. You can expect an acknowledgement within
a week. Fixes are released as a patch version and credited in the advisory unless you prefer
otherwise.

## Supported versions

Only the latest release receives security fixes.

## Scope

The panel has no backend and no credentials. Grafana authenticates every read and write, and
the write data source decides what may be published. In scope:

- A write the user did not trigger, or one sent without the confirmation dialog when
  `confirm` is on.
- A write to a topic, or with a payload, other than the configured `writeTopic` and mode
  value, for example via dashboard variables or crafted topic characters.
- Script injection (XSS) through MQTT values, labels, dropdown options or other panel options.
- The panel sending requests to anything other than the configured data sources.

Out of scope:

- Who may publish what. That is enforced by Grafana roles, the
  [MQTT Publish data source](https://github.com/krupickm/mqtt-publish/security) and the
  broker ACL; report issues there.
- Dashboard editors changing a panel's `writeTopic`. That is by design.
- The Docker Compose dev stack (anonymous admin Grafana, open broker). It is not meant for
  production.
