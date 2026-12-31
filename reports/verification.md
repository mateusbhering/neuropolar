# Pilot verification · 30 December 2026

The local preview at [127.0.0.1:8000](http://127.0.0.1:8000/) serves a research prototype. Keep Docker Desktop running. The dashboard has no public endpoint or medical decision support.

## Checks performed

- Rebuilt the demo from a Git archive of revision `71cc24a` on macOS ARM64 using separate Compose ports, project name and volume. The original dashboard stayed online throughout the verification. Removed the temporary stack after the run.
- Read the two [locked source abstracts](../data/curated/source-lock.json) through NCBI E-utilities. Matched identifiers, section fingerprints and the pilot arm ledger. Both DOI lookups resolved on Crossref. An empty list of updates in those responses does not establish that there are no corrections.
- Verified one curated source snapshot, six trial arms, four placebo comparisons and one unknown response difference. Reran the local load without duplicating the snapshot. Confirmed API rejection of altered comparisons and an extraction test for swapped response percentages.
- Ran Ruff checks and formatting, then 38 passing Python tests after populating the PubMed cache. Without this cache the reproduction ran 37 tests and skipped one source-dependent test.
- Built the TypeScript UI and ran eight passing Playwright tests with fixtures across desktop and phone layouts. Also opened all five views in headless Chrome at widths 1366 and 375 against the local Docker services. Checked for overflow, browser exceptions and HTTP errors.
- Reproduced the [screening report](screening.json) from the cached metadata. The model missed four tagged publications in the selected review budget. See [limitations](../docs/screening.md).
- Verified Databricks CLI 1.34.0 authentication, workspace access and the four staged files by round-trip export. The workspace home folder is `NeuroPolar/f37111961850878b`. The account-level pricing tier could not be verified, so the cloud notebook has not been executed. The [runbook](../docs/lakehouse.md) explains the cloud inputs and table writes.

## Follow-up source review

An independent automated review identified incomplete source-lock validation. The local loader and API now require a source mapping for the exact set of PMIDs, a matching PubMed URL and two correctly formatted SHA-256 values per record. Ingestion compares the values to the normalized Methods and Results sections. Offline structural checks alone cannot confirm the source text.

After the fix, 52 Python tests passed, including 14 cases for invalid locks. For every case the four evidence endpoints returned HTTP 503 before reaching PostgreSQL. Cached PubMed verification matched both records. The rebuilt Docker dashboard passed the live smoke check.

## Open review items

The numerical inputs are abstract-level extractions. An independent human clinical review, statistical review and reconciliation with full reports and trial registrations are outstanding. Follow the [protocol](../docs/science/protocol.md) before any broader interpretation. No comparative efficacy ranking, patient-level prediction, complete safety synthesis or LLM-generated clinical advice is included.

The checks ran locally. The manual GitHub workflow has not run. No push or public deployment is part of this verification.

## 31 December 2026 · Expanded local preview

- Rechecked both mania abstracts and four [additional records](../docs/science/phases.md) against PubMed. Checked the Trial 144 correction and documented the separate [safety population discrepancy](../docs/science/safety.md). The curation remains subject to human review.
- Matched both cached PubMed batches after extending [publication notice checks](../src/neuropolar/pubmed.py) to all six studies. An unexpected linked erratum, correction and republication, expression of concern or retraction now stops ingestion. Offline checks reject an altered or missing reviewed notice in the lock. They cannot detect new publisher updates without a fresh fetch.
- Verified the [within-trial statistics](contrasts.json) against the selected trial and its own placebo. Displayed missing values remain missing. The four additional records are descriptive and do not change the mania lakehouse tables.
- Passed Ruff lint and formatting, 106 Python tests with populated caches, the TypeScript build and 18 fixture-based Playwright tests. Three Python source tests need the caches from `make ingest`.
- Rebuilt the local dashboard and checked the running API with [the smoke script](../scripts/smoke.py). Passed both [live Playwright tests](../web/live/preview.spec.ts) using Chrome at 1366 and 375 pixels. These covered all six views, the maintenance filter, the Portuguese lithium alias, PubMed links, the correction link, placebo comparisons and the new mechanism profiles. No page overflow, browser exceptions or HTTP errors were detected in these flows.
- PostgreSQL and the dashboard remained bound to loopback. This round used local compute. The cloud notebook and the GitHub workflow were not run.

## 31 December 2026 · Trial registration review

- Ran `make registry` against PubMed and ClinicalTrials.gov, then reproduced the [normalized snapshot](../data/curated/registry.json) offline. The [gap report](../docs/science/registry.md) distinguishes direct identifiers, an indirect association and unresolved records. The separate day-21 [statistics report](contrasts.json) reproduced byte for byte.
- Passed lint, formatting, 124 Python tests with all caches populated, the TypeScript build and 22 Playwright tests with fixtures. These include ambiguous identifiers, incomplete results, reordered outcome groups, a missing registry lock and an intentionally incorrect article link.
- Ran the smoke script and both live browser tests against a temporary local container on port 18019 after it finished starting. Stopped that container, replaced only the dashboard on port 8000 and repeated all three checks there. The database remained available. These tests included exact NCT lookup and the separate randomized and primary analysis totals.
- No data were sent to a remote compute service. The network checks used public publication and trial identifiers. Clinical and statistical review by humans remains pending.
