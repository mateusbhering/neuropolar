"""Check a running local deployment against the locked pilot."""

import json
import os
from pathlib import Path

import httpx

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
        if get("/api/lab")["screening"] != json.loads(Path("reports/screening.json").read_text()):
            raise RuntimeError("Screening report differs")
    print(f"Dashboard, trial snapshot, comparisons and report verified at {base}")


if __name__ == "__main__":
    main()
