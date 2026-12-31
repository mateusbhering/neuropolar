"""Validate the pilot contract without Spark and exercise Delta with the spark extra."""

import hashlib
import json
from pathlib import Path

import pytest

from neuropolar.lakehouse import build, local_session, validate_snapshot

SOURCE = Path(__file__).resolve().parents[1] / "data" / "curated" / "evidence.json"


@pytest.mark.parametrize(
    "mutation,match",
    [
        (lambda s: s.update(day=84), "day 21"),
        (lambda s: s.update(pmid=""), "pmid"),
        (lambda s: s.update(doi=None), "doi"),
        (lambda s: s["arms"][0].update(drug="placebo"), "duplicate"),
        (lambda s: s["arms"][-1].update(drug=" Placebo "), "whitespace"),
        (lambda s: s["arms"][-1].update(drug="Other"), "missing placebo"),
        (lambda s: s["arms"][0].update(response_pct=101.0), "response_pct"),
        (lambda s: s["arms"][0].update(response_pct=True), "response_pct"),
        (lambda s: s["arms"][0].update(randomized=0), "randomized"),
        (lambda s: s["arms"][0].update(ymrs_change=float("nan")), "ymrs_change"),
        (lambda s: s["arms"][0].pop("randomized"), "missing randomized"),
    ],
)
def test_reject_malformed_snapshot(mutation, match):
    doc = json.loads(SOURCE.read_text())
    mutation(doc["studies"][0])
    with pytest.raises(ValueError, match=match):
        validate_snapshot(json.dumps(doc))


def test_reject_duplicate_pmid():
    doc = json.loads(SOURCE.read_text())
    doc["studies"].append(doc["studies"][0])
    with pytest.raises(ValueError, match="duplicate PMID"):
        validate_snapshot(json.dumps(doc))


def test_invalid_document_cannot_replace_snapshot(tmp_path):
    source = tmp_path / "bad.json"
    source.write_text('{"studies":[]}')
    target = tmp_path / "lake"
    with pytest.raises(ValueError, match="nonempty"):
        build(None, source, output=target)
    assert not target.exists()


def test_delta_round_trip(tmp_path):
    pytest.importorskip("pyspark")
    pytest.importorskip("delta")
    spark = local_session()
    try:

        def read(table):
            return spark.read.format("delta").load(str(tmp_path / table))

        payload = SOURCE.read_bytes()
        digest = hashlib.sha256(payload).hexdigest()
        gold = build(spark, SOURCE, output=tmp_path)
        first = gold.orderBy("pmid", "drug").collect()
        assert {(r.pmid, r.drug): r.response_difference_pp for r in first} == {
            ("15119909", "Carbamazepine"): 19.1,
            ("15669897", "Lithium"): None,
            ("15669897", "Quetiapine"): 25.9,
            ("17107240", "Divalproex"): 14.0,
            ("18835043", "Aripiprazole"): 12.4,
            ("18835043", "Lithium"): 11.4,
            ("19014751", "Divalproex"): None,
            ("19014751", "Olanzapine"): None,
            ("25532076", "Cariprazine"): 14.8,
        }
        second = build(spark, SOURCE, output=tmp_path).orderBy("pmid", "drug").collect()
        assert first == second
        assert len(first) == 9
        (bronze,) = read("bronze_source").collect()
        assert bronze.raw_json.encode("utf-8") == payload
        arms = read("silver_arms").collect()
        assert len(arms) == 15
        assert all(r.source_sha256 == digest for r in [bronze, *arms, *second])
        assert all(r.doi and r.pmid in r.source_url for r in [*arms, *second])
    finally:
        spark.stop()
