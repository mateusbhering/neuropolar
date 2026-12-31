"""Check a running local deployment against the locked pilot."""

import json
import os
from pathlib import Path

import httpx

from neuropolar.phases import library
from neuropolar.pubmed import check_lock
from neuropolar.store import expected_contrasts


def main():
    digest, ev = check_lock()
    base = f"http://127.0.0.1:{os.getenv('NEUROPOLAR_PORT', '8000')}"
    with httpx.Client(base_url=base, timeout=10, trust_env=False) as web:

        def get(path):
            return web.get(path).raise_for_status().json()

        if "NeuroPolar" not in web.get("/").raise_for_status().text:
            raise RuntimeError("Wrong dashboard")
        if get("/api/health")["revision"] != digest or get("/api/evidence") != ev.model_dump():
            raise RuntimeError("Wrong trial data")
        if get("/api/contrasts")["contrasts"] != expected_contrasts(ev):
            raise RuntimeError("Unexpected comparisons")
        if get("/api/statistics") != json.loads(Path("reports/contrasts.json").read_text()):
            raise RuntimeError("Statistics report differs")
        phase_payload = get("/api/phases")
        if len(phase_payload["studies"]) != 6:
            raise RuntimeError("Unexpected phase evidence count")
        if get("/api/registry") != json.loads(Path("data/curated/registry.json").read_text()):
            raise RuntimeError("Registry snapshot differs")
        found = web.post("/api/search", json={"query": "NCT00868699"}).raise_for_status().json()
        if [s["pmid"] for s in found["items"]] != ["24170180"]:
            raise RuntimeError("Unexpected publication for registry identifier")
        answer = (
            web.post("/api/ask", json={"question": "What response rates did Keck report?"})
            .raise_for_status()
            .json()
        )
        [finding] = answer["findings"]
        source = json.loads(Path("data/curated/passages.json").read_text())["18835043"]
        if finding["pmid"] != "18835043" or finding["excerpt"] != source["excerpts"]["response"]:
            raise RuntimeError("Unexpected trial citation")
        refusal = (
            web.post("/api/ask", json={"question": "Should I take lithium?"})
            .raise_for_status()
            .json()
        )
        if refusal["status"] != "out_of_scope" or refusal["findings"]:
            raise RuntimeError("Unexpected personal advice response")
        records = web.post("/api/search", json={}).raise_for_status().json()
        if records["items"] != library(ev).model_dump()["studies"]:
            raise RuntimeError("Phase library differs")
        result = (
            web.post("/api/search", json={"query": "lithium", "phase": "maintenance"})
            .raise_for_status()
            .json()
        )
        if {s["pmid"] for s in result["items"]} != {"14628976", "22054050"}:
            raise RuntimeError("Unexpected maintenance studies")
        if get("/api/lab")["screening"] != json.loads(Path("reports/screening.json").read_text()):
            raise RuntimeError("Screening report differs")
    print(f"Dashboard, trial snapshot, comparisons and report verified at {base}")


if __name__ == "__main__":
    main()
