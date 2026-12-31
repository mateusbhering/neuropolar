"""Local, read-only evidence API with an optional built dashboard."""

import json
import os
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles

from . import assistant, phases, pubmed, registry
from .evidence import Evidence
from .phases import library
from .search import Results, Search, search
from .statistics import describe, describe_phases
from .store import expected_contrasts, read_snapshot

app = FastAPI(
    title="NeuroPolar",
    version="0.1.0",
    description="Selected publications and registry records. Human review pending.",
)


def database():
    try:
        if os.getenv("NEUROPOLAR_SNAPSHOT_MODE") == "locked":
            revision, locked = pubmed.check_lock()
            return revision, locked, expected_contrasts(locked)
        return read_snapshot()
    except Exception as exc:
        raise HTTPException(
            503, "Evidence unavailable. Check the local database and snapshot."
        ) from exc


Snapshot = Annotated[tuple[str, Evidence, list[dict]], Depends(database)]


@app.get("/api/health")
def health(data: Snapshot):
    return {
        "status": "ok",
        "revision": data[0],
        "studies": len(data[1].studies),
        "human_review": "pending",
    }


@app.get("/api/evidence")
def evidence(data: Snapshot) -> Evidence:
    return data[1]


@app.get("/api/contrasts")
def contrasts(data: Snapshot):
    return {
        "revision": data[0],
        "measure": "Within-study response difference vs placebo in percentage points",
        "limitations": "Rounded percentages, unknown analyzed denominators. No pooling or confidence intervals.",
        "contrasts": data[2],
    }


@app.get("/api/statistics")
def statistics(data: Snapshot):
    return describe(data[0], data[1])


@app.get("/api/phases")
def phase_studies(data: Snapshot):
    try:
        digest, extension = phases.phase_snapshot()
        from .pubmed import validate_lock

        validate_lock(phases.LOCK, digest, extension.studies)
        return describe_phases(digest, extension)
    except (ValueError, OSError) as exc:
        raise HTTPException(503, "Phase evidence verification failed.") from exc


@app.get("/api/registry")
def registrations(data: Snapshot) -> registry.Snapshot:
    try:
        return registry.pinned({s.pmid for s in library(data[1]).studies})
    except (ValueError, OSError) as exc:
        raise HTTPException(503, "Registry verification failed.") from exc


@app.post("/api/search")
def lookup(request: Search, data: Snapshot) -> Results:
    try:
        records = library(data[1])
        return search(request, records)
    except (ValueError, OSError) as exc:
        raise HTTPException(503, "Library verification failed. Check the source files.") from exc


@app.post("/api/ask")
def ask(request: assistant.Question, data: Snapshot) -> assistant.Answer:
    try:
        return assistant.answer(request, data[1])
    except (ValueError, OSError, KeyError) as exc:
        raise HTTPException(503, "Unable to verify research sources.") from exc


@app.get("/api/lab")
def lab(data: Snapshot):
    try:
        screening = json.loads(Path("reports/screening.json").read_text())
    except (OSError, ValueError) as exc:
        raise HTTPException(503, "Screening report unavailable") from exc
    return {
        "screening": screening,
        "lakehouse": {
            "revision": data[0],
            "bronze": 1,
            "silver": sum(len(s.arms) for s in data[1].studies),
            "gold": len(data[2]),
            "missing": sum(row["response_difference_pp"] is None for row in data[2]),
        },
    }


bundle = Path("web/dist")
if (bundle / "index.html").is_file():
    app.mount("/", StaticFiles(directory=bundle, html=True), name="dashboard")
