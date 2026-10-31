# Dev entrypoint. Run `make <target>`.

COMPOSE := docker compose
SIBLING_DIST := ../mqtt-publish/dist

.PHONY: help dev dev-down logs build watch test smoke

help:
	@echo "make dev        - build panel + Grafana (:3000) + Mosquitto + fake device (needs ../mqtt-publish built)"
	@echo "make build      - build the panel plugin to ./dist"
	@echo "make watch      - rebuild the panel on change (run alongside 'make dev')"
	@echo "make dev-down   - tear the dev stack down (removes volumes)"
	@echo "make logs       - follow the stack logs"
	@echo "make smoke      - end-to-end check of the running stack"
	@echo "make test       - frontend unit tests + lint, then Python tests + ruff"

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
