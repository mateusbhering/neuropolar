# NeuroPolar

**Traceable clinical pharmacology, data engineering, and evidence retrieval for bipolar disorder research.**

[Live Preview (Vercel)](https://neuropolar.vercel.app) · [Scientific Protocol](docs/science/protocol.md) · [Phase Library](docs/science/phases.md) · [Registry Audit](docs/science/registry.md) · [Lakehouse Runbook](docs/lakehouse.md) · [ML Screening Experiment](docs/screening.md)

> **Research preview · Human clinical and statistical review pending.** NeuroPolar is an exploratory research and engineering project built on public clinical trial abstracts, FDA DailyMed labels, ClinicalTrials.gov records, and NCBI PubChem structures. It provides **no medical advice, treatment rankings, or individual response predictions**.

---

## Overview

NeuroPolar bridges **psychopharmacology** and **modern data/ML engineering** by enforcing cryptographic provenance from primary biomedical registries all the way to interactive visualizations:

- **Trial Explorer (3 clinical phases):** Compare active arms strictly against each trial's own placebo across **Acute Mania** (day-21 response & YMRS change), **Bipolar Depression** (week-6/8 MADRS change & LSMD with 95% CIs), and **Maintenance** (median days to intervention/relapse & Hazard Ratios) without conflating incompatible scales.
- **Interactive Pharmacology Map & Mechanisms (9 medications):** Explore a three-column interactive SVG network connecting **9 medications**, **proposed receptor/molecular targets**, and **clinical trial phases**, visually separating *human RCT evidence*, *FDA DailyMed §12.1 hypotheses*, and *preclinical laboratory findings*, paired with offline **NCBI PubChem 2D chemical structures**.
- **Evidence Library & Extractive Research Assistant:** Search all 12 curated trials by drug, outcome, PMID, DOI, or ClinicalTrials.gov NCT (with English & Portuguese aliases) and query an offline extractive assistant that returns verbatim PubMed Results excerpts, SHA-256 hashes, explicit missing-data notices, and strict abstention on personal treatment advice.
- **Data & Model Lab:** Inspect the local **PySpark + Delta Lake** Medallion pipeline (Bronze → Silver → Gold), **PostgreSQL + pgvector** snapshot reconciliation, and a reproducible **TF-IDF + Logistic Regression** literature screening benchmark over 1,192 pinned PubMed titles.
- **Bilingual UI & Accessibility:** Instant **EN / PT-BR** interface toggle and **dark / light** theme switcher, preserving original published trial titles and excerpts verbatim.

---

## System Architecture

```mermaid
flowchart LR
    subgraph Sources["Public Biomedical Sources"]
        PM["PubMed E-utilities (XML)"]
        CT["ClinicalTrials.gov v2 API"]
        DM["FDA DailyMed Labels (§12.1, §12.3)"]
        PC["NCBI PubChem (2D CIDs)"]
    end

    subgraph Integrity["Cryptographic Provenance & Locks"]
        LOCKS["SHA-256 Locks + Arm Ledgers\nRetraction & Erratum Guards"]
    end

    subgraph Data["Lakehouse & Serving"]
        DELTA["PySpark + Delta Lake\nBronze → Silver → Gold\n(Local & Databricks)"]
        PG["PostgreSQL + pgvector\nReconciled Snapshots"]
        API["FastAPI Read-Only API\n/evidence · /phases · /statistics\n/registry · /search · /ask · /lab"]
    end

    subgraph UI["Frontend (React 19 + TypeScript + Vite)"]
        WEB["Trial Explorer · Pharmacology Map\nEvidence Library · Research Assistant\nData & Model Lab (EN / PT-BR)"]
    end

    PM --> LOCKS
    CT --> LOCKS
    DM --> WEB
    PC --> WEB
    LOCKS --> DELTA --> PG --> API --> WEB
    LOCKS -. "Locked snapshot mode (Vercel)" .-> API
```

---

## Curated Scientific Coverage (12 Trials · 9 Medications)

| Phase | Trial | Medications (vs. Placebo) | Primary Scale / Endpoint | ClinicalTrials.gov |
| --- | --- | --- | --- | --- |
| **Acute Mania** | [Keck et al. (2009)](https://pubmed.ncbi.nlm.nih.gov/18835043/) | Aripiprazole, Lithium | Day 21 YMRS & response | Indirect (`NCT00095511`) |
| **Acute Mania** | [Bowden et al. (2005)](https://pubmed.ncbi.nlm.nih.gov/15669897/) | Quetiapine, Lithium | Day 21 YMRS & response *(lithium values omitted in abstract)* | Unresolved |
| **Acute Mania** | [Tohen et al. (2008)](https://pubmed.ncbi.nlm.nih.gov/19014751/) | Olanzapine, Divalproex | Week 3 YMRS *(divalproex week-3 value omitted in abstract)* | Direct (`NCT00094549`) |
| **Acute Mania** | [Bowden et al. (2006)](https://pubmed.ncbi.nlm.nih.gov/17107240/) | Divalproex ER | Day 21 MRS ≥50% response *(distinct from YMRS)* | Direct (`NCT00060905`) |
| **Acute Mania** | [Weisler et al. (2004)](https://pubmed.ncbi.nlm.nih.gov/15119909/) | Carbamazepine ER | Week 3 YMRS ≥50% responder rate | Unresolved |
| **Acute Mania** | [Sachs et al. (2015)](https://pubmed.ncbi.nlm.nih.gov/25532076/) | Cariprazine | Week 3 YMRS ≥50% response | Unresolved |
| **Bipolar Depression** | [Young et al. (2010), EMBOLDEN I](https://pubmed.ncbi.nlm.nih.gov/20122369/) | Quetiapine, Lithium | Week 8 MADRS mean change | Direct (`NCT00206141`) |
| **Bipolar Depression** | [Loebel et al. (2014)](https://pubmed.ncbi.nlm.nih.gov/24170180/) | Lurasidone | Week 6 MADRS mean change | Direct (`NCT00868699`, posted results) |
| **Bipolar Depression** | [Durgam et al. (2016)](https://pubmed.ncbi.nlm.nih.gov/26541814/) | Cariprazine | Week 6 MADRS LSMD vs. placebo (95% CI) | Direct (`NCT01396447`, posted results) |
| **Maintenance** | [Calabrese et al. (2003)](https://pubmed.ncbi.nlm.nih.gov/14628976/) | Lamotrigine, Lithium | Median days to mood intervention (up to 18 mo) | Unresolved |
| **Maintenance** | [Weisler et al. (2011), Trial 144](https://pubmed.ncbi.nlm.nih.gov/22054050/) | Quetiapine, Lithium | Hazard ratio for mood recurrence (up to 104 wk; 2014 erratum tracked) | Direct (`NCT00314184`) |
| **Maintenance** | [Tohen et al. (2006)](https://pubmed.ncbi.nlm.nih.gov/16449478/) | Olanzapine | Median days to symptomatic relapse & relapse rate (48 wk) | Unresolved |

---

## Tech Stack

- **Data Engineering:** Python 3.12, PySpark 4.0, Delta Lake 4.0, Databricks Free Edition job script ([build_evidence.py](databricks/build_evidence.py)), PostgreSQL 17 + `pgvector`.
- **Backend & Verification:** FastAPI, Pydantic v2 (strict validation), SciPy (Newcombe-Wilson & Katz binary contrast engine), scikit-learn (TF-IDF + Logistic Regression screening), `defusedxml`, `httpx`.
- **Frontend:** React 19, TypeScript, Vite 7, custom interactive SVG pharmacology graph, Lucide icons, responsive desktop & mobile layouts.
- **Quality & Deployment:** `ruff`, `pytest` (142 collected unit/integration/Delta tests), 58-case offline retrieval & abstention suite, Playwright E2E + live Docker tests, manual GitHub Actions verification workflow ([verify.yml](.github/workflows/verify.yml)), Docker Compose, and zero-cost serverless Vercel deployment ([api/index.py](api/index.py), [vercel.json](vercel.json)).

---

## Scientific Integrity Guardrails

1. **Cryptographic Source Locks:** Every curated dataset (`evidence.json`, `phases.json`, `passages.json`, `registry.json`) is SHA-256 locked against normalized PubMed abstract sections and ClinicalTrials.gov responses. During ingestion (`make ingest` / `make registry`), upstream drift, unreviewed errata, or retractions block updates; at runtime, the API validates local locks and snapshots offline and fails closed (`HTTP 503`) on tampering or mismatch.
2. **Independent Arm Ledgers:** Both `pubmed.py` and `phases.py` enforce independent arm-level verification ledgers so transposed or misattributed numbers fail validation even when every token exists in the abstract.
3. **Preserved Missingness & Denominator Discipline:** Missing outcomes (e.g., Bowden 2005 day-21 lithium, Tohen 2008 week-3 divalproex, Durgam 2016 0.75 mg/day LSMD) stay `null` and are never imputed as zero. Registry enrollment, randomized counts, and analyzed/ITT populations are kept strictly separate.
4. **Abstention-First Research Assistant:** The `/api/ask` endpoint never generates free-form medical text. It retrieves only verbatim verified PubMed Results excerpts and abstains on personal treatment advice, dosing questions, drug rankings, or unsupported comparisons (58/58 offline acceptance cases passing).

---

## Quick Start (Local Docker Stack)

Prerequisites: POSIX shell, `make`, Docker Compose v2+, Java 17 (for local PySpark/Delta), Node.js 24+, and [uv](https://docs.astral.sh/uv/).

```sh
make demo
```

This creates the `.venv`, starts PostgreSQL (`pgvector`), builds and reconciles the Bronze/Silver/Gold Delta Lake tables, loads the verified snapshot into PostgreSQL, builds and starts the dashboard container, and runs `scripts/smoke.py`.

Open **[http://127.0.0.1:8000/](http://127.0.0.1:8000/)** (or [API docs](http://127.0.0.1:8000/docs)).

### Common Commands

| Command | Purpose |
| --- | --- |
| `make demo` | Full local pipeline: setup → Delta Lake → PostgreSQL → Docker dashboard → smoke check |
| `make ingest` | Re-verify all 12 publications, arm ledgers, excerpts, and correction notices against PubMed |
| `make registry` | Reconcile all 12 PMIDs against ClinicalTrials.gov v2 API |
| `make test` | Run `ruff check`, `ruff format --check`, and full `pytest` suite (including local Spark Delta) |
| `make evaluate` | Run the 58-case offline retrieval, citation, and abstention evaluation suite |
| `PLAYWRIGHT_CHANNEL=chrome make ui-test` | Build frontend and run Playwright desktop + mobile UI test suite |
| `make screening` | Reproduce the 1,192-article PubMed ML screening benchmark |
| `make stop` | Stop local Docker containers while preserving the PostgreSQL volume |

---

## Limitations & Roadmap

- **Current boundaries:** Abstract-level extraction for most trials (with targeted full-text checks for Trial 144 and Loebel 2014); purposive 12-study selection rather than a systematic review; unresolved enrollment discrepancies documented in [registry.md](docs/science/registry.md); human clinical and statistical review pending.
- **Planned next steps:** Expand the PySpark/Delta Lakehouse to all three phases and run scheduled jobs on Databricks Free Edition; automate the existing [verify.yml](.github/workflows/verify.yml) workflow on push/PR; benchmark local embeddings with `pgvector` against TF-IDF in the Lab; ingest descriptive pharmacovigilance signals from openFDA (FAERS).
