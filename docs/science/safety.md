# Reading the safety notes

The [dashboard notes](../../web/src/safety.json) are selected observations from six studies. Each note belongs to one publication, identified by both PMID and DOI. The notes are separate from the efficacy tables, the search index and the screening model. An event mentioned in a trial does not establish causality. An event omitted here may still have occurred. The notes cannot characterize all risks or support a safety ranking. See the [Cochrane Handbook on adverse effects](https://www.cochrane.org/authors/handbooks-and-manuals/handbook/current/chapter-19).

## What the abstracts report

| Study | Selected finding | Interpretation limit |
| --- | --- | --- |
| [Bowden, Results](https://pubmed.ncbi.nlm.nih.gov/15669897/#abstract) | Reports include somnolence and weight gain with quetiapine and tremor and insomnia with lithium. | Group-specific day-21 frequencies are unavailable here. |
| [Keck, Results](https://pubmed.ncbi.nlm.nih.gov/18835043/#abstract) | The abstract mentions akathisia with aripiprazole and tremor with lithium. | It does not separate event frequencies at week three from later observations. |
| [Young, Results](https://pubmed.ncbi.nlm.nih.gov/20122369/#abstract) | Dizziness, dry mouth and somnolence appear in the quetiapine groups. Nausea appears in the lithium group. | The abstract does not quantify each event by group. |
| [Loebel, Results](https://pubmed.ncbi.nlm.nih.gov/24170180/#abstract) | During six weeks, discontinuation attributed to adverse events was 6.6% in the lower lurasidone range, 5.9% in the higher range and 6.5% with placebo. | Participants could experience an event without discontinuing. We did not infer counts from the percentages. |
| [Calabrese, Results](https://pubmed.ncbi.nlm.nih.gov/14628976/#abstract) | Headache was the most frequent event in each randomized arm. | This ordering does not determine event rates or establish equal risks. |

## Trial 144 and the denominator discrepancy

[Weisler et al., safety narrative, page 1459](https://www.psychiatrist.com/PublishingImages/v72n1103.pdf#page=8) gives a randomized safety population of 1,226. The group headers in [Table 7, page 1460](https://www.psychiatrist.com/PublishingImages/v72n1103.pdf#page=9) also sum to 1,226 (404 + 404 + 418). The table labels the randomized phase total as 1,626. The [2014 correction, page 290](https://www.psychiatrist.com/PublishingImages/v75n0319.pdf#page=1) addresses discontinuations in Figure 2. It does not resolve the Table 7 discrepancy.

NeuroPolar flags the conflict and excludes the safety figures from calculations. The [maintenance outcome](phases.md#what-happened-after-stabilization) uses the separate intent-to-treat analysis in [Table 3](https://www.psychiatrist.com/PublishingImages/v72n1103.pdf#page=6). Before analyzing safety, reconcile the report with the study record, verify each denominator and exposure time, and separate participants with an event from those who stopped treatment.

## Verification boundary

The [regression checks](../../tests/test_safety.py) cover publication identity, selected event terms and the sequence of reported discontinuation percentages in cached Results sections. The publisher PDF comparison is a manual extraction step. Independent human review of event attribution, population and follow-up is pending.
