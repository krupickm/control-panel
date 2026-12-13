# Dev entrypoint. Run `make <target>`.

COMPOSE := docker compose
E2E_COMPOSE := docker compose -f docker-compose.e2e.yaml
SIBLING_DIST := ../mqtt-publish/dist
MANIFEST := dashboards/storage.manifest.json

.PHONY: help hooks dev dev-down logs build watch test smoke e2e e2e-up e2e-down dash-push dash-push-dry e2e-live

help:
	@echo "make hooks      - enable the git hooks in .githooks (lint on commit, make test on push)"
	@echo "make dev        - build panel + Grafana (:3000) + Mosquitto + fake device (needs ../mqtt-publish built)"
	@echo "make build      - build the panel plugin to ./dist"
	@echo "make watch      - rebuild the panel on change (run alongside 'make dev')"
	@echo "make dev-down   - tear the dev stack down (removes volumes)"
	@echo "make logs       - follow the stack logs"
	@echo "make smoke      - end-to-end check of the running stack"
	@echo "make test       - frontend unit tests + lint, then Python tests + ruff"
	@echo "make e2e-up     - build panel + bring up the lean e2e Grafana (:3000), wait for health"
	@echo "make e2e        - run Playwright e2e against an already-up Grafana (needs e2e-up)"
	@echo "make e2e-live   - run the aru action-ack e2e against the running make dev stack"
	@echo "make e2e-down   - tear the e2e stack down"
	@echo "make dash-push-dry - generate the storage dashboard JSON from $(MANIFEST) and print it"
	@echo "make dash-push     - push that dashboard to Grafana (GRAFANA_URL, GRAFANA_TOKEN)"

hooks:
	git config core.hooksPath .githooks

build:
	@[ -d node_modules ] || npm ci
	npm run build

watch:
	npm run dev

dev:
	@if [ ! -d $(SIBLING_DIST) ] || [ -z "$$(ls -A $(SIBLING_DIST) 2>/dev/null)" ]; then \
		echo "ERROR: $(SIBLING_DIST) not found or empty — build the sibling write datasource first (cd ../mqtt-publish && make build)" >&2; \
		exit 1; \
	fi
	$(MAKE) build
	# --force-recreate so Grafana always re-reads provisioning (the Control Panel Demo
	# dashboard + datasources). Without it, a reused container keeps stale provisioning.
	$(COMPOSE) up -d --build --force-recreate

dev-down:
	$(COMPOSE) down -v

logs:
	$(COMPOSE) logs -f

test:
	npm run test:ci && npm run lint && uv run pytest && uv run ruff check .

smoke:
	bash scripts/smoke.sh

# e2e needs no broker/device/sibling: the Playwright specs mock the query data and
# the write resource API. e2e-up builds the panel and brings up a lean Grafana only.
e2e-up:
	$(MAKE) build
	$(E2E_COMPOSE) up -d --force-recreate
	@echo "Waiting for Grafana health on :$${GRAFANA_PORT:-3000} ..."
	@for i in $$(seq 1 60); do \
		if curl -sf http://localhost:$${GRAFANA_PORT:-3000}/api/health >/dev/null 2>&1; then \
			echo "Grafana is up."; exit 0; \
		fi; \
		sleep 2; \
	done; \
	echo "ERROR: Grafana did not become healthy in time" >&2; \
	$(E2E_COMPOSE) logs grafana >&2; exit 1

e2e:
	npm run e2e

# The aru action ack against the real stack (needs `make dev` up); not in CI.
e2e-live:
	E2E_LIVE=1 npx playwright test action.live

e2e-down:
	$(E2E_COMPOSE) down -v

# Generate the storage dashboard from the repo manifest and print it (no network).
dash-push-dry:
	uv run python scripts/push_dashboard.py --manifest $(MANIFEST) --dry-run

# Push the storage dashboard to a Grafana. Defaults target the local dev stack
# (make dev up on :3000); override with GRAFANA_URL / GRAFANA_TOKEN for IPC.
#   GRAFANA_URL=http://localhost:3000 GRAFANA_TOKEN=<service-account-token> make dash-push
dash-push:
	uv run python scripts/push_dashboard.py --manifest $(MANIFEST)
