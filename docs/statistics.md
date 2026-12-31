# Within-trial contrasts at day 21

**Abstract-level pilot. Human clinical and statistical review pending.** The [JSON report](../reports/contrasts.json) describes separate randomized studies. Each comparison uses its own placebo group. A response percentage and a mean change in Young Mania Rating Scale (YMRS) score describe different outcomes. Both abstracts identify the latter as primary. See the [extraction protocol](science/protocol.md), [Bowden abstract](https://pubmed.ncbi.nlm.nih.gov/15669897/) and [Keck abstract](https://pubmed.ncbi.nlm.nih.gov/18835043/).

| Study | Active arm | Response difference (percentage points) | Ratio of reported response percentages | Difference in mean YMRS changes (points) |
| --- | --- | ---: | ---: | ---: |
| [Bowden, day 21](https://pubmed.ncbi.nlm.nih.gov/15669897/) | Lithium | Missing | Missing | Missing |
| [Bowden, day 21](https://pubmed.ncbi.nlm.nih.gov/15669897/) | Quetiapine | +25.9 | 1.945 | −7.9 |
| [Keck, week 3](https://pubmed.ncbi.nlm.nih.gov/18835043/) | Aripiprazole | +12.4 | 1.360 | −3.6 |
| [Keck, week 3](https://pubmed.ncbi.nlm.nih.gov/18835043/) | Lithium | +11.4 | 1.331 | −3.0 |

For each difference, subtract the placebo estimate from the active estimate. A positive response difference indicates a higher reported percentage in the active arm. A negative YMRS difference indicates a larger mean score reduction. The direction labels refer only to the sign of the difference. For example, the [Bowden report](https://pubmed.ncbi.nlm.nih.gov/15669897/) yields 53.3 − 27.4 = 25.9 percentage points, 53.3 / 27.4 ≈ 1.945 and −14.6 − (−6.7) = −7.9 points.

The ratios are arithmetic summaries of rounded percentages, displayed to three decimals for reproducibility. A zero placebo percentage leaves the ratio undefined. A missing estimate leaves the corresponding contrast null. Neither abstract specifies a numerical response cutoff. The [Bowden abstract](https://pubmed.ncbi.nlm.nih.gov/15669897/) reports study completion fractions. The [Keck abstract](https://pubmed.ncbi.nlm.nih.gov/18835043/) reports randomization counts and last-observation-carried-forward estimates. Neither provides all exact response counts and analysis denominators or the uncertainty inputs for a fresh analysis of mean changes. No intervals, p-values, pooled estimates or treatment rankings are computed. The shared placebo makes contrasts within an individual trial dependent, as discussed in [Cochrane Handbook, chapter 23](https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-23).

## Reproduction

From the repository root with the local environment installed, run:

```sh
.venv/bin/python -m neuropolar.statistics
.venv/bin/python -m neuropolar.statistics --write
.venv/bin/python -m pytest -q tests/test_statistics.py
```

The first command prints the report. The second updates the tracked report. Both read the locked snapshot and preserve its revision. Recheck the original abstracts with `make ingest` if the sources change. Tests compare the derived percentages with the independently calculated database contrasts, verify placebo matching regardless of arm order and ensure that the pilot does not invoke the count-based helper.

## Separate method for verified binary outcomes

The [statistics module](../src/neuropolar/statistics.py) exposes `compare_counts(events=..., analyzed=..., control_events=..., control_analyzed=...)` for independent binomial arms. Use it only with observed integer event counts and verified analysis totals for the same endpoint, population definition and follow-up. Paired, clustered, time-to-event, adjusted and weighted analyses require other methods. Never back-calculate counts from this pilot. See [Cochrane Handbook, chapter 6](https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-06).

- **Risk difference.** The helper returns the signed absolute difference between risks as a fraction. Multiply by 100 for percentage points. It combines uncorrected [Wilson intervals](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats._result_classes.BinomTestResult.proportion_ci.html) with [Newcombe's hybrid score method](https://pubmed.ncbi.nlm.nih.gov/9595617/) for an approximate 95% interval. Given arm risks p and q and Wilson limits [L₁, U₁] and [L₂, U₂], the lower bound is p − q − √((p − L₁)² + (U₂ − q)²). The upper bound is p − q + √((U₁ − p)² + (q − L₂)²). See the [SAS method description](https://support.sas.com/documentation/cdl/en/statug/66103/HTML/default/statug_freq_details49.htm).
- **Risk ratio.** The estimate is p / q when q is positive. The helper uses [SciPy's Katz log method](https://docs.scipy.org/doc/scipy/reference/generated/scipy.stats._result_classes.RelativeRiskResult.confidence_interval.html) for the approximate 95% interval. As a conservative project rule, any arm with fewer than five events or fewer than five non-events sets `sparse=True` and suppresses this interval. A zero control count suppresses the ratio too. No continuity correction or synthetic observations are added. The threshold does not guarantee coverage. Review sparse data separately before drawing any inference.
