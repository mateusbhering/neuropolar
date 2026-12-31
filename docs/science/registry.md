# Trial registrations and evidence gaps

**Snapshot retrieved 31 December 2026. Independent clinical and statistical review pending.** The [local snapshot](../../data/curated/registry.json) keeps publications keyed by PMID and registrations keyed by NCT. A paper can report part of a trial. The presence of a trial in a registry does not verify the paper's conclusions. The six publications in this pilot were selected in advance. This check cannot estimate registration coverage in the wider literature.

## How the links were established

For each paper, the [checker](../../src/neuropolar/registry.py) reads the ClinicalTrials.gov accession in the PubMed XML and separately asks the [ClinicalTrials.gov v2 API](https://clinicaltrials.gov/data-api/api) for records referencing that exact PMID. It then checks the PMID and reference type within the returned record. The reference type is preserved as supplied. A derived reference can reflect the same PubMed accession, so matching fields do not prove independent corroboration. See the [registry fields](https://clinicaltrials.gov/data-api/about-api/study-data-structure).

- **Direct** requires an explicit PubMed accession matching one returned NCT, with the paper listed as RESULT or DERIVED. Six publications meet this rule.
- **Indirect** applies only to the specific Keck association below. Its BACKGROUND reference alone would be insufficient. It is discoverable by NCT with an explicit warning and excluded from the direct count.
- **Unresolved** means neither a PubMed accession nor a reference search hit was available in this snapshot. Five records remain unresolved. A trial could have been registered without either link.

## Reconciliation by publication

| Publication and source location | Registry evidence | Comparison and outstanding question |
| --- | --- | --- |
| [Young, Methods and registration](https://pubmed.ncbi.nlm.nih.gov/20122369/) | Direct · [NCT00206141](https://clinicaltrials.gov/study/NCT00206141) · DERIVED | Both identify a week-8 MADRS endpoint. The article reports 802 randomized. The [API record](https://clinicaltrials.gov/api/v2/studies/NCT00206141) reports enrollment of 672 without a type. The discrepancy remains open. |
| [Loebel, Methods and Results](https://pubmed.ncbi.nlm.nih.gov/24170180/) | Direct · [NCT00868699](https://clinicaltrials.gov/study/NCT00868699) · RESULT | Actual enrollment and randomized counts agree at 505. The primary analysis includes 485. See the independent denominator check below. |
| [Weisler, Trial 144](https://pubmed.ncbi.nlm.nih.gov/22054050/) | Direct · [NCT00314184](https://clinicaltrials.gov/study/NCT00314184) · DERIVED | Both identify time to recurrence. [Registry enrollment](https://clinicaltrials.gov/api/v2/studies/NCT00314184) is 1,255 actual. The paper reports 2,438 open-label entrants, 1,226 randomized and 1,172 in the final intent-to-treat population. The registry count remains unexplained. The [safety table discrepancy](safety.md) is a separate issue. |
| [Keck, Methods](https://pubmed.ncbi.nlm.nih.gov/18835043/) | Indirect · [NCT00095511](https://clinicaltrials.gov/study/NCT00095511) · BACKGROUND | [Table 1 of a published review](https://pmc.ncbi.nlm.nih.gov/articles/PMC2812439/pdf/#page=4) explicitly associates this report and the same three arm sizes with that NCT. An [extension report](https://pmc.ncbi.nlm.nih.gov/articles/PMC3304683/) identifies the registry and a longer follow-up. The article randomized 155 + 160 + 165 = 480. [Registry enrollment](https://clinicaltrials.gov/api/v2/studies/NCT00095511) is 615 with unspecified type. The registry endpoint lacks a specific week. Confirm against the original protocol before any synthesis. |
| [Bowden, PMID 15669897](https://pubmed.ncbi.nlm.nih.gov/15669897/) | Unresolved · [exact reference query](https://clinicaltrials.gov/api/v2/studies?query.term=AREA%5BReferencePMID%5D15669897&fields=NCTId&countTotal=true) | Seek the protocol number and primary report. The missing lithium outcomes in the [mania pilot](protocol.md) remain missing. |
| [Calabrese, PMID 14628976](https://pubmed.ncbi.nlm.nih.gov/14628976/) | Unresolved · [exact reference query](https://clinicaltrials.gov/api/v2/studies?query.term=AREA%5BReferencePMID%5D14628976&fields=NCTId&countTotal=true) | The [sponsor page for SCAB2003](https://www.gsk-studyregister.com/trials/SCAB2003) is a lead for protocol review. No NCT was assigned from that lead. |
| [Tohen 2008, PMID 19014751](https://pubmed.ncbi.nlm.nih.gov/19014751/) | Direct · [NCT00094549](https://clinicaltrials.gov/study/NCT00094549) · DERIVED | Both identify the 3-week YMRS acute phase comparing olanzapine, divalproex and placebo. The article reports 521 randomized versus 500 enrollment (unspecified type) in the registry; the difference remains open. |
| [Bowden 2006, PMID 17107240](https://pubmed.ncbi.nlm.nih.gov/17107240/) | Direct · [NCT00060905](https://clinicaltrials.gov/study/NCT00060905) · DERIVED | Both identify the MRS endpoint from the SADS-C. The article reports 377 randomized versus 370 enrollment (unspecified type) in the registry; the difference remains open. |
| [Durgam 2016, PMID 26541814](https://pubmed.ncbi.nlm.nih.gov/26541814/) | Direct · [NCT01396447](https://clinicaltrials.gov/study/NCT01396447) · DERIVED | Actual registry enrollment is 584, while the posted week-6 MADRS primary analysis includes 571 participants (141 placebo, 140/145/145 cariprazine), matching the 571 ITT count in the abstract. |
| [Weisler 2004, PMID 15119909](https://pubmed.ncbi.nlm.nih.gov/15119909/) | Unresolved · [exact reference query](https://clinicaltrials.gov/api/v2/studies?query.term=AREA%5BReferencePMID%5D15119909&fields=NCTId&countTotal=true) | Pre-2005 trial without PubMed accession or registry PMID link in this snapshot. |
| [Sachs 2015, PMID 25532076](https://pubmed.ncbi.nlm.nih.gov/25532076/) | Unresolved · [exact reference query](https://clinicaltrials.gov/api/v2/studies?query.term=AREA%5BReferencePMID%5D25532076&fields=NCTId&countTotal=true) | No PubMed ClinicalTrials.gov accession or exact PMID reference returned by the API. |
| [Tohen 2006, PMID 16449478](https://pubmed.ncbi.nlm.nih.gov/16449478/) | Unresolved · [exact reference query](https://clinicaltrials.gov/api/v2/studies?query.term=AREA%5BReferencePMID%5D16449478&fields=NCTId&countTotal=true) | No PubMed ClinicalTrials.gov accession or exact PMID reference returned by the API. |

A count discrepancy alone cannot distinguish protocol amendments, planned enrollment, analysis exclusions or a reporting error. Obtain dated versions of each protocol and compare the participant flow before using those counts. A false registry results flag applies only to the record at retrieval. It does not imply an absence of published results.

## Week-six denominator check

The [Loebel report, Figure 1 and participant disposition](https://ubmm.med.buffalo.edu/uploads/MMU3/lurasidone%20rct%20bipolar%20depression%20ajp%201013.pdf#page=3) distinguishes 505 randomized participants, 499 who received study treatment and 485 with at least one postbaseline efficacy assessment. The [registry results](https://clinicaltrials.gov/study/NCT00868699?tab=results) give the analyzed counts and least-squares mean changes for the primary MADRS endpoint. The [published abstract](https://pubmed.ncbi.nlm.nih.gov/24170180/) gives the arm assignments and rounded changes.

| Group | Randomized in publication | Analyzed in registry | Mean change in publication | Least-squares mean change in registry |
| --- | ---: | ---: | ---: | ---: |
| Lower lurasidone range | 166 | 161 | −15.4 | −15.4 |
| Higher lurasidone range | 169 | 162 | −15.4 | −15.4 |
| Placebo | 170 | 162 | −10.7 | −10.7 |

The displayed changes agree at the reported precision. Analysis membership does not establish completion at week six. The extraction joins groups, denominators and measurements by registry group ID. It does not estimate treatment contrasts from rounded means. No registration count enters the [day-21 mania statistics](../statistics.md).

## Reproduction and updates

From the project root, run the following steps in order.

```sh
make registry
.venv/bin/python -m neuropolar.registry --cached
.venv/bin/python -m neuropolar.statistics | diff -u reports/contrasts.json -
```

The first command refreshes both PubMed batches before requesting six exact reference searches. The second replays those caches offline. The last checks the separate mania report. The [registry lock](../../data/curated/registry-lock.json) covers the normalized snapshot. It cannot detect upstream changes until the online check runs. Partial batches, multiple candidates, unexpected reference types, one-sided matches outside the reviewed exception and changed projections require review. The checker never treats a failed request as a negative search result.

For a reviewable candidate, refresh PubMed with `make ingest` and run `.venv/bin/python -m neuropolar.registry --candidate`. Compare the files under `data/generated/` with the two curated registry files. This mode leaves the verified cache and checked-in inputs untouched. Resolve changes against both sources, update the gap report and dashboard checks, then repeat the verification before adopting any revision. The API reads only the local snapshot. The projection excludes contact fields, participant-level data and secondary outcome tables.
