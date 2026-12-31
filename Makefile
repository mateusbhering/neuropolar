PY = .venv/bin/python
.PHONY: setup db ingest registry lake load app demo check test ui-test stop screening evaluate

setup:
	uv sync --locked --extra spark
	$(PY) scripts/init_env.py

db: setup
	docker compose up -d --wait db

ingest: setup
	$(PY) -m neuropolar.pubmed
	$(PY) -m neuropolar.phases
	$(PY) -m neuropolar.passages

registry: ingest
	$(PY) -m neuropolar.registry

lake: setup
	$(PY) -m neuropolar.lakehouse

load: db lake
	$(PY) -m neuropolar.store

app: db
	docker compose up -d --build --wait dashboard

demo: load
	docker compose up -d --build --wait dashboard
	$(PY) scripts/smoke.py

test: setup
	.venv/bin/ruff check src tests scripts databricks
	.venv/bin/ruff format --check src tests scripts databricks
	$(PY) -m pytest -q

ui-test:
	cd web && npm ci && npm run build && npm test

check: test ui-test
	$(PY) scripts/smoke.py

stop:
	docker compose stop

screening: setup
	$(PY) -m neuropolar.screening

evaluate: setup
	$(PY) -m neuropolar.evaluation
