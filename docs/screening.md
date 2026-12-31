# Can title text help prioritize a reading queue?

**Exploratory literature screening only.** This experiment ranks papers by the likelihood of carrying the PubMed publication type `Randomized Controlled Trial`. It does not predict patient outcomes or decide whether a study is eligible. In the held-out sample, stopping after the first fifth of the queue would have missed **four of 28 tagged records**.

## Reproduce the run

Run these commands at the repository root with the locked environment installed.

```bash
uv run --frozen python -m neuropolar.screening
uv run --frozen python -m neuropolar.screening --cached
uv run --frozen pytest -q tests/test_screening.py
```

The first command fetches public bibliographic metadata through [NCBI E-utilities](https://www.ncbi.nlm.nih.gov/books/NBK25501/) for the [fixed PMID panel](../data/curated/screening_pmids.txt). It validates the IDs per batch, extracts the fields required for this experiment and writes a local, untracked cache. The second command reuses that cache offline. The [implementation](../src/neuropolar/screening.py) reports the SHA-256 of the parsed records before duplicate filtering. A different digest warrants checking the metadata before comparing metrics.

The panel was selected by this [PubMed query](https://pubmed.ncbi.nlm.nih.gov/help/) on 2026-12-30. The `--init` option is only for constructing a missing panel from a fresh search. It cannot overwrite the existing list.

```text
("bipolar depression"[Title] OR (bipolar[Title] AND (mania[Title] OR manic[Title]))) AND english[Language] AND 2014:2023[dp]
```

## Protocol

1. Select journal articles with a usable title, explicit journal issue year in 2014–2023 and publication types. Skip book entries, retraction notices and records carrying the checked retraction flags. The initial search uses publication dates, which can differ from the journal issue year used for the split. See [PubMed date and publication type fields](https://pubmed.ncbi.nlm.nih.gov/help/).
2. Label an article positive only when the exact publication type is present. A negative label means the tag was absent. Missing indexing and inconsistent reporting can affect this proxy target.
3. Reject duplicate PMIDs. To limit leakage, remove every record sharing a normalized title, DOI or detected NCT identifier with another record, even within one window. This can discard unrelated records and miss different reports of one trial when no shared identifier is visible. It cannot guarantee study-level independence.
4. Fit a word unigram and bigram TF-IDF vocabulary on 2014–2020 titles only, retaining terms present in at least two titles. Fit class-balanced logistic regression on those features. Use the scores to order 2021–2023 titles with numerical PMID as a tie breaker. No abstract text, trial identifier, publication type or year enters the feature matrix. Title words that explicitly describe randomization remain available, just as they would to a reader.
5. Compare [average precision](https://scikit-learn.org/stable/modules/generated/sklearn.metrics.average_precision_score.html) against constant scores and a binary title rule matching randomization terms, placebo, double-blind or RCT. Measure retrieval separately at a fixed budget of 20% of the holdout, rounded up. The score is a ranking signal and has no validated probability interpretation.

## Measured run

The [pinned panel](../data/curated/screening_pmids.txt) contained 1,192 IDs. The parser omitted 26 records and the collision rule removed another 65. The training window contained 721 articles, 80 tagged. The holdout contained 380 articles, 28 tagged.

| Ranking | Holdout average precision |
| --- | ---: |
| Constant score | 0.074 |
| Keyword rule | 0.221 |
| TF-IDF and logistic regression | 0.597 |

Of 76 records selected by the model, 24 were tagged. Precision was 31.6% and recall was 85.7%. The cached rerun reproduced the results. Metadata digest for this run is `bb9613da1c10d5c4296b781a4c663e8a3f921ad7d316530d703732d9c7f86e29`.

This is one retrospective split with 28 positives and no external validation. The search excludes non-English papers and many titles without the specified phrases. Indexing today can differ from indexing at publication. The experiment cannot estimate recall for the wider literature, assess study quality or replace human screening. Keep every record available for review.
