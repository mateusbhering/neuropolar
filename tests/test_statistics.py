import json

import pytest

from neuropolar import statistics
from neuropolar.pubmed import check_lock
from neuropolar.statistics import compare_counts, describe, report
from neuropolar.store import expected_contrasts


def test_report_matches_locked_evidence_and_store(monkeypatch):
    def forbid_counts(**kwargs):
        pytest.fail("Reported percentages do not identify event counts")

    monkeypatch.setattr(statistics, "compare_counts", forbid_counts)
    revision, evidence = check_lock()
    payload = report()
    assert payload == json.loads(statistics.REPORT.read_text())
    assert payload["revision"] == revision
    rows = payload["contrasts"]
    assert len(rows) == 9
    for row, gold in zip(rows, expected_contrasts(evidence), strict=True):
        assert all(row[key] == value for key, value in gold.items())
        assert row["source_url"] == f"https://pubmed.ncbi.nlm.nih.gov/{row['pmid']}/"
        assert row["day"] == 21
        assert not any("ci95" in k or "events" in k for k in row)
    for study in evidence.studies:
        for arm in study.arms:
            arm.randomized = 99
        study.arms.reverse()
    assert describe(revision, evidence) == payload


@pytest.mark.parametrize(
    "pmid,drug,difference,ratio,ymrs",
    [
        ("15119909", "Carbamazepine", 19.1, 1.853, None),
        ("15669897", "Lithium", None, None, None),
        ("15669897", "Quetiapine", 25.9, 1.945, -7.9),
        ("17107240", "Divalproex", 14.0, 1.412, None),
        ("18835043", "Lithium", 11.4, 1.331, -3.0),
        ("18835043", "Aripiprazole", 12.4, 1.360, -3.6),
        ("19014751", "Divalproex", None, None, None),
        ("19014751", "Olanzapine", None, None, -2.0),
        ("25532076", "Cariprazine", 14.8, 1.336, None),
    ],
)
def test_published_day_21_contrasts(pmid, drug, difference, ratio, ymrs):
    row = next(r for r in report()["contrasts"] if r["pmid"] == pmid and r["drug"] == drug)
    assert row["response_difference_pp"] == difference
    assert row["response_ratio"] == ratio
    assert row["ymrs_difference_points"] == ymrs
    assert row["response_direction"] == ("higher" if difference is not None else None)
    assert row["ymrs_direction"] == ("lower" if ymrs is not None else None)


def test_phase_contrasts_preserve_distinct_metrics():
    from neuropolar import phases

    digest, extension = phases.phase_snapshot()
    payload = statistics.describe_phases(digest, extension)
    by_pmid = {s["pmid"]: s for s in payload["studies"]}
    assert len(by_pmid) == 6
    young = {c["label"]: c["difference"] for c in by_pmid["20122369"]["contrasts"]}
    assert young == {"Quetiapine (lower)": -3.6, "Quetiapine (higher)": -4.3, "Lithium": -1.8}
    durgam = {
        c["label"]: (c["difference"], c["ci_low"], c["ci_high"])
        for c in by_pmid["26541814"]["contrasts"]
    }
    assert durgam["Cariprazine 1.5 mg/d"] == (-4.0, -6.3, -1.6)
    assert durgam["Cariprazine 0.75 mg/d"] == (None, None, None)
    tohen = by_pmid["16449478"]["contrasts"][0]
    assert tohen["difference"] == 152.0
    assert tohen["secondary_difference_pp"] == -33.4


@pytest.mark.parametrize("control", [None, 0.0])
def test_missing_or_zero_placebo_response_preserves_other_endpoint(control):
    revision, ev = check_lock()
    study = ev.studies[0]
    placebo = next(a for a in study.arms if a.drug == "Placebo")
    placebo.response_pct = control
    for row in describe(revision, ev)["contrasts"]:
        if row["pmid"] == study.pmid:
            assert row["response_ratio"] is None
            assert row["response_difference_pp"] == (
                None if control is None else row["response_pct"]
            )
            assert row["ymrs_difference_points"] is not None


def test_binary_reference():
    # SciPy Katz example. Newcombe endpoints independently evaluated with Wilson quadratic roots.
    contrast = compare_counts(events=10, analyzed=75, control_events=12, control_analyzed=225)
    assert contrast.risk_difference == pytest.approx(0.08)
    assert contrast.risk_difference_ci95 == pytest.approx((0.00983287150, 0.17764135903))
    assert contrast.risk_ratio == pytest.approx(2.5)
    assert contrast.risk_ratio_ci95 == pytest.approx((1.12615640035, 5.54985080054))
    assert not contrast.sparse
    inverse = compare_counts(events=12, analyzed=225, control_events=10, control_analyzed=75)
    lo, hi = contrast.risk_difference_ci95
    assert inverse.risk_difference_ci95 == pytest.approx((-hi, -lo))
    lo, hi = contrast.risk_ratio_ci95
    assert inverse.risk_ratio_ci95 == pytest.approx((1 / hi, 1 / lo))


@pytest.mark.parametrize(
    "events,control,ratio",
    [
        (0, 0, None),
        (5, 0, None),
        (0, 5, 0.0),
        (1, 5, 0.2),
        (10, 10, 1.0),
        (4, 6, 4 / 6),
        (6, 7, 6 / 7),
    ],
)
def test_sparse_tables_do_not_get_log_intervals(events, control, ratio):
    contrast = compare_counts(
        events=events, analyzed=10, control_events=control, control_analyzed=10
    )
    assert contrast.sparse and contrast.risk_ratio_ci95 is None
    assert contrast.risk_ratio == ratio
    lo, hi = contrast.risk_difference_ci95
    assert -1 <= lo <= contrast.risk_difference <= hi <= 1


@pytest.mark.parametrize(
    "key,value,error",
    [
        ("events", 2.0, TypeError),
        ("control_events", True, TypeError),
        ("analyzed", "10", TypeError),
        ("control_analyzed", 0, ValueError),
        ("events", -1, ValueError),
        ("events", 11, ValueError),
        ("control_events", 11, ValueError),
    ],
)
def test_invalid_counts(key, value, error):
    args = {"events": 5, "analyzed": 10, "control_events": 5, "control_analyzed": 10}
    args[key] = value
    with pytest.raises(error):
        compare_counts(**args)
