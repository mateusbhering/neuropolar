# Day 21 evidence lakehouse

[The pipeline](../src/neuropolar/lakehouse.py) takes the small [curated evidence file](../data/curated/evidence.json) as one UTF-8 document. It starts after manual extraction. It does not interpret article text, approve clinical claims or publish results to the API.

| Delta table | Grain and traceability | Pilot rows |
| --- | --- | ---: |
| `bronze_source` | Exact source text and SHA-256 of the input bytes | 1 |
| `silver_arms` | One row per PMID, day and treatment arm with DOI, PubMed link and notes | 6 |
| `gold_vs_placebo` | One active arm paired with the placebo in the same snapshot, publication and day | 4 |

The two source abstracts are [Bowden et al.](https://pubmed.ncbi.nlm.nih.gov/15669897/) and [Keck et al.](https://pubmed.ncbi.nlm.nih.gov/18835043/). The primary outcome field describes the study. The gold calculation uses separate published response percentages. It subtracts the placebo percentage from each active arm percentage and reports percentage points. An unknown response leaves the difference null. Rounded percentages and randomization counts do not establish exact responder counts. The table provides no pooled effect, confidence interval or cross-study ranking.

For this pilot each PMID represents a distinct trial. Matching publications to trial identifiers is required before adding multiple reports of the same trial. The validator rejects duplicate PMIDs, duplicate drug names, missing controls, other days and out-of-range percentages before writing. It cannot detect a plausible value transcribed incorrectly.

## Local run

From the repository root use Java 17, Python 3.12 and uv. The [Delta Lake setup](https://docs.delta.io/quick-start/) resolves JVM dependencies from Maven on first use. Spark also needs local loopback sockets. No cloud credentials are required.

```sh
uv sync --locked --extra spark
uv run --locked --extra spark python -m neuropolar.lakehouse
uv run --locked --extra spark pytest -q tests/test_lakehouse.py
```

Use `--source PATH` to supply another document with the same contract and `--output PATH` to override the local destination `.local/lakehouse`. Each table gets a directory under that destination. The integration test writes to a separate temporary directory and checks repeatability, missing values, exact source bytes and all four descriptive differences. Without Spark dependencies the integration test skips.

## Databricks Free Edition

The [notebook](../databricks/build_evidence.py) uses the workspace Spark session and Unity Catalog managed Delta tables. It requires a separate cloud run for verification. Leave the local Spark dependencies off the notebook environment as described in the [serverless environment guide](https://docs.databricks.com/aws/en/compute/serverless/dependencies). Use absolute workspace paths following the [serverless limitations](https://docs.databricks.com/aws/en/compute/serverless/limitations).

1. In a private workspace folder, upload the notebook as Databricks source and the three input files as plain [workspace files](https://docs.databricks.com/aws/en/files/workspace-basics). Preserve this layout. Only these four files are required.

   ```text
   neuropolar/
   ├── databricks/build_evidence.py
   ├── src/neuropolar/lakehouse.py
   ├── data/curated/evidence.json
   └── data/curated/source-lock.json
   ```

2. Attach the notebook to serverless compute. Run the widget cell. Enter the workspace path ending in `/neuropolar` for `project_root`, for example `/Workspace/Users/<user>/neuropolar`.
3. Choose an existing `catalog.schema` where you can create and replace tables. Use simple identifiers starting with a letter or underscore and containing letters, digits or underscores. Confirm that the three names beginning with `neuropolar_` are reserved for this project. The widget default is `workspace.default`. The [Databricks DataFrame tutorial](https://docs.databricks.com/aws/en/getting-started/dataframes) covers Free Edition permissions.
4. Run the final cell. The result should have four rows including one unknown difference. Check that all three layers share a single matching hash. Replace the default namespace below if needed.

```sql
SELECT 'bronze' AS layer, source_sha256, count(*) AS n
FROM workspace.default.neuropolar_bronze_source GROUP BY source_sha256
UNION ALL
SELECT 'silver', source_sha256, count(*)
FROM workspace.default.neuropolar_silver_arms GROUP BY source_sha256
UNION ALL
SELECT 'gold', source_sha256, count(*)
FROM workspace.default.neuropolar_gold_vs_placebo GROUP BY source_sha256
```

**Run one writer at a time.** Each run overwrites the three current snapshots in sequence. An unchanged input produces the same logical rows but can create new Delta versions. The three writes are separate transactions. If a run stops partway, withhold results and rerun from the same input. Compare hashes before consuming results. This driver-side approach is for small, curated files. Move bulk inputs to a Unity Catalog volume and use distributed reads before scaling the corpus.

### Optional staging via the CLI

Run `.venv/bin/python scripts/stage_workspace.py --profile neuropolar` after authenticating with the [Databricks CLI](https://docs.databricks.com/aws/en/dev-tools/cli/install). The script checks the local lock, creates a content-addressed directory in the authenticated user's workspace home and verifies files by exporting them again. It uploads only the four inputs above. It never replaces an existing file or triggers a compute run. The notebook is stored in source format as `databricks/build_evidence`, without its Python extension. In the widget, use the folder containing the three subdirectories, prefixed with `/Workspace/Users/<user>/`.

The API consumes local Delta output via `python -m neuropolar.store`. The loader checks bronze bytes, arm data and contrasts, then inserts the curated document and verified comparisons into the local PostgreSQL database as a single revision. It does not read cloud tables. The Lab tab reports the dimensions of that reconciled snapshot.
