#!/usr/bin/env bash
# End-to-end check of a RUNNING dev stack (start it with `make dev` first).
set -euo pipefail

GRAFANA_URL="${GRAFANA_URL:-http://localhost:3000}"
STATE_TOPIC="${STATE_TOPIC:-demo/reactor1/temp}"
SET_TOPIC="${SET_TOPIC:-demo/reactor1/temp/set}"
PUBLISH_INTERVAL_S="${PUBLISH_INTERVAL_S:-10}"

fail() { echo "FAIL: $*" >&2; exit 1; }

state_now() {
  docker compose exec -T mosquitto mosquitto_sub -C 1 -W 5 -t "${STATE_TOPIC}" 2>/dev/null || true
}

echo "1/4 waiting for Grafana health at ${GRAFANA_URL}"
ok=0
for _ in $(seq 1 30); do
  if curl -fsS "${GRAFANA_URL}/api/health" 2>/dev/null | grep -q '"database": *"ok"'; then
    ok=1
    break
  fi
  sleep 2
done
[ "${ok}" = 1 ] || fail "Grafana not healthy within 60s (is 'make dev' running?)"

echo "2/4 checking provisioned datasources"
for uid in mqtt mqtt-write; do
  code=$(curl -sS -o /dev/null -w '%{http_code}' "${GRAFANA_URL}/api/datasources/uid/${uid}")
  [ "${code}" = 200 ] || fail "datasource '${uid}' returned HTTP ${code}"
done

echo "3/4 publishing through the write datasource"
current=$(state_now | tr -d '[:space:]')
value=$((RANDOM % 61 + 30))
while [ "${value}" = "${current}" ]; do value=$((RANDOM % 61 + 30)); done
code=$(curl -sS -o /dev/null -w '%{http_code}' -X POST \
  "${GRAFANA_URL}/api/datasources/uid/mqtt-write/resources/publish/${SET_TOPIC}" \
  -H 'Content-Type: text/plain; charset=utf-8' --data "${value}")
[ "${code}" = 202 ] || fail "publish returned HTTP ${code}, expected 202"

echo "4/4 waiting for the device to adopt ${value} on ${STATE_TOPIC}"
deadline=$((SECONDS + 2 * PUBLISH_INTERVAL_S + 5))
seen=""
while [ "${SECONDS}" -lt "${deadline}" ]; do
  seen=$(state_now | tr -d '[:space:]')
  [ "${seen}" = "${value}" ] && break
  sleep 1
done
[ "${seen}" = "${value}" ] || fail "state topic shows '${seen}', expected '${value}'"

echo "PASS: Grafana healthy, both datasources provisioned, published ${value} -> device state ${seen}"
