# NeuroPolar

Explore the three-week outcomes of two bipolar I mania trials, trace each arm to PubMed, and examine the pharmacology behind three treatments. The **Lab** view shows how a separate machine learning experiment prioritizes publications for human review.

**Research preview · Human clinical and statistical review pending.** This pilot offers no treatment advice or individual response prediction. It does not establish a ranking of drugs.

## Open the dashboard

With the local stack running, visit [NeuroPolar](http://127.0.0.1:8000/) or [the API documentation](http://127.0.0.1:8000/docs). The English interface supports light and dark themes.

| View | What to try |
| --- | --- |
| Trial explorer | Select quetiapine and switch from the reported response percentage to mean change in YMRS points. Find the missing lithium value. |
| Mechanisms | Open lithium to compare enzyme research, cultured neurons and human trial evidence. Each section links to its source. |
| Sources | Open the indexed abstract for each trial. |
| Methods | Check time windows, endpoint definitions and what can be compared directly. |
| Lab | Inspect snapshot counts, the screening experiment, missed records and data versions. |

## Run locally

Use a POSIX shell, Make, Docker Compose v2 or later, Java 17 and [uv](https://docs.astral.sh/uv/). Run commands from this directory. The first run downloads dependencies, JVM artifacts and container images. No Databricks credentials or API keys are required for the local demo.

```sh
make demo
```

This creates a local Python 3.12 environment, generates a random password in an ignored `.env`, starts PostgreSQL with pgvector, builds three local Delta tables, reconciles them, loads a versioned snapshot and starts the built web app. It verifies the live API against the curated inputs. The default host ports are loopback-only 8000 for the app and 55437 for PostgreSQL.

- `make stop` stops the services and preserves the database volume. Keep the original `.env` with that volume.
- `make app` restarts or rebuilds an already populated stack. Use `make demo` after changing the evidence.
- `make ingest` rechecks the two abstracts via PubMed. It stops on source drift and never rewrites curated values.
- `make screening` fetches metadata for the pinned article panel and prints a fresh experimental report. See [reproduction notes](docs/screening.md) before comparing results.
- `make test` runs formatting, lint and Python checks. The Delta test uses local Spark. One live-source regression requires the cache populated by `make ingest`.
- For UI tests, use Node.js 24 or later. Run `cd web && npm ci && npx playwright install chromium && npm test`. With Chrome installed on macOS, `PLAYWRIGHT_CHANNEL=chrome make ui-test` works from the root. Playwright uses HTTP fixtures. The deployment check `.venv/bin/python scripts/smoke.py` uses the live database.
- For interactive development, use `npm run dev` in `web` with the Docker API running on port 8000. The Docker image serves a compiled frontend, so restart with `make app` after modifying the UI.

## What the data support

The two selected trials are [Bowden et al. (2005)](https://pubmed.ncbi.nlm.nih.gov/15669897/) and [Keck et al. (2009)](https://pubmed.ncbi.nlm.nih.gov/18835043/). Both report mean change in Young Mania Rating Scale (YMRS) score as their primary efficacy outcome. The binary response percentages are a separate measure. Neither abstract gives an explicit numerical response cutoff. In [Bowden's abstract](https://pubmed.ncbi.nlm.nih.gov/15669897/) the numerical lithium outcomes at day 21 are missing. In [Keck's study](https://pubmed.ncbi.nlm.nih.gov/18835043/) the placebo arm ended after week three.

The app preserves these gaps. It does not derive responder counts from rounded values, pool the trials or claim a direct aripiprazole versus quetiapine comparison. See the [research notes](docs/science/README.md), [extraction protocol](docs/science/protocol.md) and [bibliography](docs/science/references.md). Adult-only eligibility, complete safety data, bias assessments, retraction checks beyond PubMed and full-text reconciliation remain open.

## How the pieces fit

```text
PubMed records → manual extraction + version checks
  → PySpark / Delta Lake → bronze snapshot → silver arms → gold contrasts
  → independent Python reconciliation → PostgreSQL → FastAPI → React
Separate PubMed title panel → TF-IDF + logistic regression → screening report → Lab
```

[Evidence](data/curated/evidence.json) and the [source lock](data/curated/source-lock.json) are versioned. The [ingestion checker](src/neuropolar/pubmed.py) compares identifiers, bibliographic details, field values, an independent transcription and hashes of normalized abstract sections. These checks can detect changes. They cannot decide whether a claim is clinically valid. Raw records, credentials, caches, Spark output and database files remain outside Git.

Use the [lakehouse runbook](docs/lakehouse.md) for local and optional Databricks serverless execution. The local deployment reads verified PostgreSQL revisions. No cloud job runs on startup. The pgvector extension is available for future work. There is no active embedding service or generative clinical assistant.

## Machine learning

The [screening experiment](docs/screening.md) uses a [pinned set of 1,192 publication IDs](data/curated/screening_pmids.txt). The target is an indexing tag. In the [measured run](reports/screening.json), the first 76 of 380 held-out titles contained 24 of 28 tagged articles. Four were missed. All records must remain available to reviewers. This experiment cannot be used to assess treatment efficacy.

## Next research decisions

Before expanding the evidence base, reconcile trial registrations with full reports, predefine eligibility, obtain independent clinical and statistical review, then design separate protocols for maintenance and bipolar depression. Additional drug profiles, comparative safety, formal synthesis, search over reviewed claims and externally validated individual models require further data and evaluation.
