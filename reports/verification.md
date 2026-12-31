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
