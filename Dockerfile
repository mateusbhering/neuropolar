FROM node:24-bookworm-slim AS frontend
WORKDIR /frontend
COPY web/package*.json ./
RUN npm ci --no-fund --no-audit
COPY web/ ./
RUN npm run build

FROM python:3.12-slim-bookworm AS runtime
COPY --from=ghcr.io/astral-sh/uv:0.14.0 /uv /usr/local/bin/uv
WORKDIR /app
COPY pyproject.toml uv.lock ./
RUN uv sync --locked --no-dev --no-install-project --no-cache
COPY reports/screening.json reports/screening.json
COPY src/ src/
COPY data/curated/ data/curated/
COPY --from=frontend /frontend/dist/ web/dist/
ENV PYTHONPATH=/app/src PYTHONDONTWRITEBYTECODE=1
USER 65532:65532
CMD ["/app/.venv/bin/uvicorn", "neuropolar.api:app", "--host", "0.0.0.0", "--port", "8000"]
