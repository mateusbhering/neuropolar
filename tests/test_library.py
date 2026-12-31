"""Integration contract for a phase-specific library with no invented evidence."""

import json
from pathlib import Path

import pytest
from httpx import ASGITransport, AsyncClient
from pydantic import ValidationError

from neuropolar import api, phases, pubmed, store
from neuropolar.search import Search, search


@pytest.fixture
def data():
    return phases.library(pubmed.check_lock()[1])


@pytest.mark.parametrize(
    ("query", "pmids"),
    [
        ("PMID: 20122369", {"20122369"}),
        ("https://pubmed.ncbi.nlm.nih.gov/18835043/", {"18835043"}),
        ("https://doi.org/10.4088/jcp.11M06878", {"22054050"}),
        ("Young", {"20122369"}),
        ("lítio e quetiapina", {"20122369", "15669897", "22054050"}),
        ("MADRS", {"20122369", "24170180", "26541814"}),
        ("maintenance lithium", {"14628976", "22054050"}),
        ("mania", {"15119909", "15669897", "17107240", "18835043", "19014751", "25532076"}),
        ("valproato", {"17107240", "19014751"}),
        ("olanzapina", {"16449478", "19014751"}),
        ("carbamazepina", {"15119909"}),
        ("cariprazina", {"25532076", "26541814"}),
        ("NCT00314184", {"22054050"}),
        ("NCT01396447", {"26541814"}),
        ("bipolar II", {"20122369"}),
        ("depressão bipolar", {"20122369", "24170180", "26541814"}),
        ("aripiprazole vs quetiapine", set()),
        ("nonexistent lithium", set()),
        ("10.4088/wrong", set()),
    ],
)
def test_results(data, query, pmids):
    r = search(Search(query=query), data)
    assert r.status == ("matched" if pmids else "no_match")
    assert r.total == len(pmids)
    assert {s.pmid for s in r.items} == pmids


@pytest.mark.parametrize(
    "query", ["what dose of lithium", "devo tomar lítio?", "500mg", "Should I switch?"]
)
def test_no_advice(data, query):
    r = search(Search(query=query), data)
    assert r.status == "out_of_scope" and not r.items


def test_preserve_unknowns_and_phase_boundaries(data):
    assert len(data.studies) == 12
    study = next(s for s in data.studies if s.pmid == "15669897")
    assert "Lithium not reported" in study.result
    assert "Placebo -6.7" in study.result
    assert "correction" in next(s for s in data.studies if s.pmid == "22054050").limitations
    assert not search(Search(query="18835043", phase="depression"), data).items
    with pytest.raises(ValidationError, match="Duplicate pmid"):
        phases.Library(studies=[study, study.model_copy(update={"doi": "10.1111/other"})])
    with pytest.raises(ValidationError, match="Duplicate doi"):
        phases.Library(studies=[study, study.model_copy(update={"pmid": "99999"})])


def test_phase_record_and_notices():
    digest, records = phases.phase_snapshot()
    locked = pubmed.validate_lock(phases.LOCK, digest, records.studies)
    assert locked["22054050"]["notices"][0]["type"] == "ErratumIn"
    assert {s.pmid for s in records.studies} == set(locked)
    for s in records.studies:
        assert s.pmid in Path("docs/science/phases.md").read_text()


def test_check_abstract_changes():
    if not phases.CACHE.exists():
        pytest.skip("Run make ingest to populate the source cache")
    raw = phases.CACHE.read_bytes()
    digest, records = phases.phase_snapshot()
    assert phases.verify(raw, records) == pubmed.validate_lock(phases.LOCK, digest, records.studies)
    records.studies[0].result = "Mean change −987.6 points"
    with pytest.raises(ValueError, match="absent"):
        phases.verify(raw, records)


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
async def test_integrated_routes(monkeypatch, tmp_path):
    revision, evidence = pubmed.check_lock()
    monkeypatch.setattr(
        api, "read_snapshot", lambda: (revision, evidence, store.expected_contrasts(evidence))
    )
    async with AsyncClient(transport=ASGITransport(app=api.app), base_url="http://test") as web:
        r = await web.post("/api/search", json={"phase": "maintenance"})
        assert r.status_code == 200 and r.json()["total"] == 3
        assert r.json()["status"] == "browse"
        ph = await web.get("/api/phases")
        assert ph.status_code == 200 and len(ph.json()["studies"]) == 6
        for payload in ({"query": "X" * 251}, {"phase": "mix"}, {"age": 22}):
            assert (await web.post("/api/search", json=payload)).status_code == 422
        stats = (await web.get("/api/statistics")).json()
        assert stats == json.loads(Path("reports/contrasts.json").read_text())
        # A corrupt phase file must never leak into results or disable the locked mania pilot.
        broken = tmp_path / "bad.json"
        broken.write_bytes(phases.SOURCE.read_bytes() + b" ")
        monkeypatch.setattr(phases, "SOURCE", broken)
        assert (await web.post("/api/search", json={})).status_code == 503
        assert (await web.get("/api/evidence")).status_code == 200


@pytest.mark.parametrize("change", ["missing", "changed", "unrelated", "empty", "malformed"])
def test_unreviewed_notice_blocks_library_even_offline(monkeypatch, tmp_path, change):
    lock = json.loads(phases.LOCK.read_text())
    flagged = lock["sources"]["22054050"]
    if change == "missing":
        del flagged["notices"]
    elif change == "changed":
        flagged["notices"][0]["reference"] = "Other correction"
    elif change == "unrelated":
        lock["sources"]["20122369"]["notices"] = flagged["notices"]
    elif change == "empty":
        flagged["notices"] = []
    else:
        flagged["notices"] = "invalid"
    path = tmp_path / "lock.json"
    path.write_text(json.dumps(lock))
    monkeypatch.setattr(phases, "LOCK", path)
    with pytest.raises(ValueError, match="notices changed"):
        phases.library(pubmed.check_lock()[1])


@pytest.mark.parametrize(
    "kind", ["ErratumIn", "ExpressionOfConcernIn", "CorrectedandRepublishedIn"]
)
def test_new_notice_blocks_mania_ingestion_even_if_results_are_unchanged(kind):
    raw = f"""<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID>15669897</PMID>
    <CommentsCorrectionsList><CommentsCorrections RefType="{kind}">
    <RefSource>New reference</RefSource></CommentsCorrections></CommentsCorrectionsList>
    </MedlineCitation></PubmedArticle></PubmedArticleSet>""".encode()
    with pytest.raises(ValueError, match="notices changed"):
        pubmed.fingerprints({"15669897": ("methods", "results")}, raw)


@pytest.mark.anyio
async def test_registry_drift_does_not_leak_or_break_article_lookup(monkeypatch, tmp_path):
    from neuropolar import registry

    revision, evidence = pubmed.check_lock()
    monkeypatch.setattr(
        api, "read_snapshot", lambda: (revision, evidence, store.expected_contrasts(evidence))
    )
    async with AsyncClient(transport=ASGITransport(app=api.app), base_url="http://test") as web:
        response = await web.get("/api/registry")
        assert response.json() == json.loads(registry.SOURCE.read_text())
        monkeypatch.setattr(registry, "LOCK", tmp_path / "missing")
        assert (await web.get("/api/registry")).status_code == 503
        assert (await web.post("/api/search", json={"query": "NCT00868699"})).status_code == 503
        assert (await web.post("/api/search", json={"query": "24170180"})).json()["total"] == 1
        assert (await web.get("/api/statistics")).status_code == 200
