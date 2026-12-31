# Evidence extraction protocol

**Status · Exploratory pilot, pending human review.** This document records design decisions made with the two abstracts already known. It makes no claim of preregistration, exhaustive retrieval or completed risk-of-bias assessment.

## Scope and unit of analysis

The pilot asks how symptoms and reported response changed after three weeks in the randomized groups of two selected bipolar I monotherapy studies. It includes [Bowden et al.](https://pubmed.ncbi.nlm.nih.gov/15669897/) and [Keck et al.](https://pubmed.ncbi.nlm.nih.gov/18835043/) to test traceability across multi-arm trials. The target population for a future review is adults. Eligibility by age and the handling of mixed episodes require full-text confirmation before an adult-only synthesis. [1](references.md#1) [2](references.md#2)

Use one observation per trial, arm, outcome, analysis population and time point. Identify publications by PMID and reconcile reports of the same trial before aggregating. Record the original time label alongside any normalized day. Week 3 maps to day 21. Keep day 84 and week 12 separate from the pilot endpoint. [1](references.md#1) [2](references.md#2) [8](references.md#8)

## Extraction rules

| Field | Rule |
| --- | --- |
| Population | Preserve episode type, diagnostic criteria, age range if stated, baseline severity and use of additional medication. |
| YMRS change | Preserve the sign and units of the published change from baseline. Keep it separate from final scores and response rates. |
| Response | Retain the reported percentage and original definition when available. Only classify a result under the planned ≥50% YMRS reduction threshold if the source explicitly confirms it. |
| Denominator | Distinguish randomized, analyzed, completed and safety populations. Record missing values as unknown. Never reconstruct exact counts from rounded percentages. |
| Missing data | Record the published method, including last observation carried forward where specified. Do not impute additional observations. |
| Safety | Extract each adverse event, all-cause withdrawal and withdrawal for adverse events separately, with time window and denominator. |
| Provenance | Capture publication ID, source section or table, original value, transformation, version and reviewer decision. Record unresolved conflict when sources disagree. |

These are pilot rules for addressing the reporting differences in the two abstracts, informed by the [Cochrane data collection guidance](references.md#8). They include fields required for future verification beyond the dashboard's current scope.

## Analysis boundaries

1. Present group-level results within each trial. For example, the difference in reported response between quetiapine and placebo in Bowden is 53.3% − 27.4% = **25.9 percentage points**. This descriptive calculation inherits the rounding of the source percentages. [1](references.md#1)
2. Defer inferential risk ratios and confidence intervals until the corresponding counts and analysis populations or suitable published effect estimates are verified. Never infer equivalence from a small numerical difference.
3. Avoid pooling and indirect comparisons. Any extension would require assessment of effect modifiers and methods that account for shared placebo groups. [9](references.md#9) [10](references.md#10)
4. Keep maintenance, bipolar depression, adjunctive treatment and individual response prediction outside this analysis.

The [registration review](registry.md) found an indirect association for Keck and no confirmed NCT for Bowden. Neither alters the abstract-level estimates.

## Checks before public release

- Reconcile full reports, trial registrations, supplements and any corrections. Screen for retractions using the [Crossref Retraction Watch data](https://www.crossref.org/documentation/retrieve-metadata/retraction-watch/) and publisher notices.
- Have two human reviewers independently extract key outcomes. Record disagreements, seek adjudication and retain the original values. Automated comparisons assist this process. [8](references.md#8)
- Assess risk of bias per outcome, document funding and resolve eligibility before synthesis. Seek independent clinical review of mechanism and safety claims and statistical review of calculations.
- Reject a release if a source is absent, the wrong group or time point is linked, a denominator is silently substituted, or a clinical claim depends only on a cell or animal experiment.
- Record approvals explicitly. Until these checks are complete, keep findings marked as exploratory.
