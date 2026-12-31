# NeuroPolar

Explore twelve selected trials across [acute mania](docs/science/README.md), [bipolar depression and maintenance](docs/science/phases.md). Trace outcomes to the publications, examine the [pharmacology of nine drugs](docs/science/references.md) and inspect [selected safety observations](docs/science/safety.md). A separate [machine learning experiment](docs/screening.md) prioritizes publications for human review.

**Research preview · Human clinical and statistical review pending.** This pilot offers no treatment advice or individual response prediction. It does not establish a ranking of drugs.

## Open the dashboard

With the local stack running, visit [NeuroPolar](http://127.0.0.1:8000/) or [the API documentation](http://127.0.0.1:8000/docs). The English interface supports light and dark themes.

| View | What to try |
| --- | --- |
| Trial explorer | Switch between **Acute mania**, **Bipolar depression** and **Maintenance**, filter by drug (including lithium, aripiprazole, quetiapine, lamotrigine, lurasidone, divalproex, olanzapine, carbamazepine and cariprazine) and open **Compare with placebo**. |
| Evidence | Filter by Maintenance and search for lithium. Open a study to check the population, outcomes, safety notes and registration. Clear the filter and try NCT00868699. |
| Mechanisms | Open lithium to compare enzyme research, cultured neurons and human trial evidence. Each section links to its source. |
| Sources | Open either mania abstract or continue to the library for all six studies. |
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
- `make ingest` rechecks all six abstracts via PubMed. It stops on source drift and never rewrites curated values.
- `make registry` runs `make ingest` and then checks all six PMIDs against ClinicalTrials.gov. See the [registration report and cache instructions](docs/science/registry.md).
- `make screening` fetches metadata for the pinned article panel and prints a fresh experimental report. See [reproduction notes](docs/screening.md) before comparing results.
- `make test` runs formatting, lint and Python checks. The Delta test uses local Spark. Three source regressions require the caches populated by `make ingest`. A fourth requires `make registry`.
- For UI tests, use Node.js 24 or later. Run `cd web && npm ci && npx playwright install chromium && npm test`. With Chrome installed on macOS, `PLAYWRIGHT_CHANNEL=chrome make ui-test` works from the root. These tests use HTTP fixtures.
- Against a running stack, use `.venv/bin/python scripts/smoke.py` for API checks. Run `cd web && npm run test:live` to exercise the compiled application in desktop and mobile layouts. Set `PLAYWRIGHT_CHANNEL=chrome` to use installed Chrome. The tests read the local database through the API.
- For interactive development, use `npm run dev` in `web` with the Docker API running on port 8000. The Docker image serves a compiled frontend, so restart with `make app` after modifying the UI.

## What the data support

**Trial explorer.** The two acute mania trials are [Bowden et al. (2005)](https://pubmed.ncbi.nlm.nih.gov/15669897/) and [Keck et al. (2009)](https://pubmed.ncbi.nlm.nih.gov/18835043/). Both report mean change in Young Mania Rating Scale (YMRS) score as their primary efficacy outcome. The binary response percentages are a separate measure. Neither abstract gives an explicit numerical response cutoff. In [Bowden's abstract](https://pubmed.ncbi.nlm.nih.gov/15669897/) the numerical lithium outcomes at day 21 are missing. In [Keck's study](https://pubmed.ncbi.nlm.nih.gov/18835043/) the placebo arm ended after week three.

The app preserves these gaps. It does not derive responder counts from rounded values, pool the trials or claim a direct aripiprazole versus quetiapine comparison. See the [statistical methods and calculations](docs/statistics.md), [research notes](docs/science/README.md), [extraction protocol](docs/science/protocol.md) and [bibliography](docs/science/references.md). Adult-only eligibility, complete safety data, bias assessments, retraction checks beyond PubMed and full-text reconciliation remain open.

**Evidence library.** The [additional studies](docs/science/phases.md) cover two separate questions. [Young](https://pubmed.ncbi.nlm.nih.gov/20122369/) and [Loebel](https://pubmed.ncbi.nlm.nih.gov/24170180/) report changes in depression scores at different weeks. [Calabrese](https://pubmed.ncbi.nlm.nih.gov/14628976/) measured time to additional treatment. [Weisler](https://pubmed.ncbi.nlm.nih.gov/22054050/) measured time to a mood event. These endpoints stay separate. The [safety notes](docs/science/safety.md) document a discrepancy in the published safety totals for Trial 144.

**Trial registration.** The [identifier and gap report](docs/science/registry.md) documents three direct matches, one indirect association and two unresolved publications. Registry enrollment, published randomization and outcome analysis counts remain separate. All efficacy calculations in the trial explorer continue to use the two mania abstracts.

## How the pieces fit

```text
Two acute mania records → manual extraction + version checks
  → PySpark / Delta Lake → bronze snapshot → silver arms → gold contrasts
  → independent Python reconciliation → PostgreSQL → FastAPI → React
Four additional records → separate source checks → six-study library → local search
PubMed accessions + ClinicalTrials.gov references → local registry snapshot → Evidence
Separate PubMed title panel → TF-IDF + logistic regression → screening report → Lab
```

[Evidence](data/curated/evidence.json) and the [source lock](data/curated/source-lock.json) are versioned. The [ingestion checker](src/neuropolar/pubmed.py) compares identifiers, bibliographic details, field values, an independent transcription and hashes of normalized abstract sections. These checks can detect changes. They cannot decide whether a claim is clinically valid. Raw records, credentials, caches, Spark output and database files remain outside Git.

The [additional phase records](data/curated/phases.json) have a [separate source lock](data/curated/phases-lock.json). The [phase checker](src/neuropolar/phases.py) checks identifiers, linked notices and the presence of extracted numbers in the abstract. It cannot detect every misattribution of a number to a study arm. The lakehouse counts displayed in Lab cover only the two mania trials.

- `GET /api/registry` returns separate [publication links and trial records](data/curated/registry.json). This endpoint and NCT lookup verify the snapshot locally. A registry failure leaves article keyword search and mania statistics available.
- `GET /api/statistics` computes [descriptive comparisons](reports/contrasts.json) against each trial's own placebo. Each displayed estimate is checked against the trial arms.
- `POST /api/search` accepts a JSON body such as `{"phase":"maintenance","query":"lithium"}`. Omit both fields to browse all six records. The [local search](src/neuropolar/search.py) accepts exact PMID, NCT and DOI lookups, author surnames, keywords and selected Portuguese aliases. All significant terms must occur in the same record. TF-IDF orders matching publications within each displayed phase. A match cannot establish a treatment effect. Do not enter personal details.

Use the [lakehouse runbook](docs/lakehouse.md) for local and optional Databricks serverless execution. The local deployment reads verified PostgreSQL revisions. No cloud job runs on startup. The pgvector extension is available for future work. There is no active embedding service or generative clinical assistant.

## Machine learning

The [screening experiment](docs/screening.md) uses a [pinned set of 1,192 publication IDs](data/curated/screening_pmids.txt). The target is an indexing tag. In the [measured run](reports/screening.json), the first 76 of 380 held-out titles contained 24 of 28 tagged articles. Four were missed. All records must remain available to reviewers. This experiment cannot be used to assess treatment efficacy.

## Next research decisions

Resolve the remaining registry discrepancies against protocols and full reports, specify eligibility and outcomes for each phase, and seek independent clinical and statistical review before synthesis. Review adverse-event denominators, exposure time and risk of bias. The [verification log](reports/verification.md) records what has been tested locally and what remains open.
