# Dev entrypoint. Run `make <target>`.

COMPOSE := docker compose
SIBLING_DIST := ../mqtt-publish/dist

.PHONY: help dev dev-down logs test smoke

help:
	@echo "make dev        - Grafana (:3000) + Mosquitto + fake device (needs ../mqtt-publish built)"
	@echo "make dev-down   - tear the dev stack down (removes volumes)"
	@echo "make logs       - follow the stack logs"
	@echo "make smoke      - end-to-end check of the running stack"
	@echo "make test       - Python tests + ruff"

dev:
	@if [ ! -d $(SIBLING_DIST) ] || [ -z "$$(ls -A $(SIBLING_DIST) 2>/dev/null)" ]; then \
		echo "ERROR: $(SIBLING_DIST) not found or empty — build the sibling write datasource first (cd ../mqtt-publish && make build)" >&2; \
		exit 1; \
	fi
	$(COMPOSE) up -d --build

dev-down:
	$(COMPOSE) down -v

logs:
	$(COMPOSE) logs -f

test:
	uv run pytest && uv run ruff check .

smoke:
	bash scripts/smoke.sh
