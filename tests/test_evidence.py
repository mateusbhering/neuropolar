import json
from copy import deepcopy
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError

from neuropolar import api, pubmed, store
from neuropolar.evidence import Evidence, snapshot


@pytest.fixture
def data():
    return snapshot()[1].model_dump()


@pytest.mark.parametrize(
    ("field", "value"),
    [
        ("randomized", 0),
        ("randomized", False),
        ("response_pct", -1),
        ("response_pct", 101),
        ("response_pct", float("nan")),
        ("ymrs_change", float("inf")),
        ("drug", "placebo"),
    ],
)
def test_invalid_arm(data, field, value):
    data["studies"][0]["arms"][0][field] = value
    with pytest.raises(ValidationError):
        Evidence.model_validate(data)


def test_reject_wrong_time_and_duplicates(data):
    study = data["studies"][0]
    study["day"] = 84
    with pytest.raises(ValidationError):
        Evidence.model_validate(data)
    study["day"] = 21
    data["studies"].append(deepcopy(study))
    with pytest.raises(ValidationError):
        Evidence.model_validate(data)


def test_lock_detects_plausible_transcription_error(data, monkeypatch, tmp_path):
    data["studies"][0]["arms"][0]["randomized"] += 1
    path = tmp_path / "altered.json"
    path.write_text(json.dumps(data))
    monkeypatch.setattr(pubmed, "snapshot", lambda: snapshot(path))
    with pytest.raises(ValueError, match="changed"):
        pubmed.check_lock()


def test_pubmed_provenance():
    ev = pubmed.check_lock()[1]
    for s in ev.studies:
        item = json.loads(pubmed.LOCK.read_text())["sources"][s.pmid]
        assert item["url"] == f"https://pubmed.ncbi.nlm.nih.gov/{s.pmid}/"
        assert len(item["abstract_results_sha256"]) == 64
        assert s.doi in Path("docs/science/references.md").read_text().lower()
    assert ev.studies[1].arms[1].response_pct is None


def test_retraction_block(data):
    study = data["studies"][0]
    ev = Evidence(studies=[study])
    xml = f"""<PubmedArticleSet><PubmedArticle>
    <MedlineCitation><PMID>{study["pmid"]}</PMID><ArticleTitle>{study["title"]}</ArticleTitle>
    <JournalIssue><PubDate><Year>{study["year"]}</Year></PubDate></JournalIssue>
    <PublicationType>Retracted Publication</PublicationType></MedlineCitation>
    <ArticleId IdType="doi">{study["doi"]}</ArticleId></PubmedArticle></PubmedArticleSet>"""
    with pytest.raises(ValueError, match="Retraction"):
        pubmed.verify(xml.encode(), ev)


def test_no_partial_sources():
    with pytest.raises(ValueError, match="missing"):
        pubmed.verify(b"<PubmedArticleSet/>", snapshot()[1])


def test_layer_drift():
    digest, ev = snapshot()
    silver = []
    gold = []
    for study in ev.studies:
        for a in study.arms:
            silver.append(dict(source_sha256=digest, pmid=study.pmid, day=21, **a.model_dump()))
    for index, control, diff in [
        (0, 34.4, 12.4),
        (1, 34.4, 11.4),
        (3, 27.4, 25.9),
        (4, 27.4, None),
    ]:
        gold.append(dict(silver[index], placebo_response_pct=control, response_difference_pp=diff))
    store.verify_layers(digest, ev, silver, gold)
    with pytest.raises(ValueError, match="Silver"):
        store.verify_layers(digest, ev, silver + [silver[0]], gold)
    gold[-1]["response_difference_pp"] = 0
    with pytest.raises(ValueError, match="Gold"):
        store.verify_layers(digest, ev, silver, gold)


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=api.app), base_url="http://test") as web:
        yield web


@pytest.mark.anyio
async def test_api(monkeypatch, client):
    digest, ev = snapshot()
    monkeypatch.setattr(api, "read_snapshot", lambda: (digest, ev, []))
    assert (await client.get("/api/health")).json()["revision"] == digest
    assert (await client.get("/api/evidence")).json() == ev.model_dump()
    assert (await client.get("/api/contrasts")).json()["contrasts"] == []
    assert (await client.post("/api/evidence")).status_code == 405


@pytest.mark.anyio
async def test_read_failure_hides_internal_details(monkeypatch, client):
    def unavailable():
        raise ValueError("private details")

    monkeypatch.setattr(api, "read_snapshot", unavailable)
    response = await client.get("/api/evidence")
    assert response.status_code == 503 and "private details" not in response.text


@pytest.mark.anyio
async def test_corrupt_postgres_contrast(monkeypatch, client):
    from unittest.mock import MagicMock

    _, ev = pubmed.check_lock()
    contrasts = store.expected_contrasts(ev)
    db = MagicMock()
    monkeypatch.setattr(store, "connect", lambda: db)
    db.__enter__.return_value.execute.return_value.fetchone.return_value = (
        ev.model_dump(),
        contrasts,
    )
    assert store.read_snapshot()[2] == contrasts
    contrasts[0]["response_difference_pp"] = 999
    with pytest.raises(ValueError, match="Database"):
        store.read_snapshot()
    assert (await client.get("/api/health")).status_code == 503


def test_swapped_values_fail_even_when_all_tokens_exist():
    _, ev = pubmed.check_lock()
    a, b = ev.studies[0].arms[:2]
    a.response_pct, b.response_pct = b.response_pct, a.response_pct
    if not pubmed.CACHE.exists():
        pytest.skip("Live source check requires a PubMed cache")
    with pytest.raises(ValueError, match="Arm-specific"):
        pubmed.verify(pubmed.CACHE.read_bytes(), ev)


@pytest.mark.anyio
async def test_lab_uses_separate_corpora(monkeypatch, client):
    digest, ev = pubmed.check_lock()
    monkeypatch.setattr(api, "read_snapshot", lambda: (digest, ev, store.expected_contrasts(ev)))
    doc = (await client.get("/api/lab")).json()
    assert doc["lakehouse"] == {
        "revision": digest,
        "bronze": 1,
        "silver": 6,
        "gold": 4,
        "missing": 1,
    }
    r = doc["screening"]
    assert r["panel"] == len(Path("data/curated/screening_pmids.txt").read_text().splitlines())
    assert (
        r["panel"]
        == r["train"]["n"] + r["test"]["n"] + r["duplicate_reports_removed"] + r["omitted"]
    )
    assert r["model_top_fifth"]["hits"] + r["model_top_fifth"]["missed"] == r["test"]["tagged"]


@pytest.mark.anyio
@pytest.mark.parametrize(
    "case",
    [
        "null-root",
        "list-root",
        "missing-sources",
        "null-sources",
        "pmid-list",
        "missing-pmid",
        "extra-pmid",
        "empty-entry",
        "null-entry",
        "wrong-url",
        "missing-methods",
        "short-results",
        "nonhex-methods",
        "numeric-results",
    ],
)
async def test_invalid_lock_blocks_loading_and_api(case, tmp_path, monkeypatch, client):
    lock = json.loads(pubmed.LOCK.read_text())
    sources = lock["sources"]
    entry = sources["18835043"]
    match case:
        case "null-root":
            lock = None
        case "list-root":
            lock = []
        case "missing-sources":
            del lock["sources"]
        case "null-sources":
            lock["sources"] = None
        case "pmid-list":
            lock["sources"] = list(sources)
        case "missing-pmid":
            del sources["18835043"]
        case "extra-pmid":
            sources["999"] = entry
        case "empty-entry":
            sources["18835043"] = {}
        case "null-entry":
            sources["18835043"] = None
        case "wrong-url":
            entry["url"] = sources["15669897"]["url"]
        case "missing-methods":
            del entry["abstract_methods_sha256"]
        case "short-results":
            entry["abstract_results_sha256"] = "a" * 63
        case "nonhex-methods":
            entry["abstract_methods_sha256"] = "z" * 64
        case "numeric-results":
            entry["abstract_results_sha256"] = 123

    path = tmp_path / "source-lock.json"
    path.write_text(json.dumps(lock))
    monkeypatch.setattr(pubmed, "LOCK", path)
    monkeypatch.setattr(store, "connect", lambda: pytest.fail("Invalid sources reached PostgreSQL"))
    with pytest.raises(ValueError):
        pubmed.check_lock()
    for route in ("health", "evidence", "contrasts", "lab"):
        response = await client.get(f"/api/{route}")
        assert response.status_code == 503
        assert response.json() == {
            "detail": "Evidence unavailable. Check the local database and snapshot."
        }
