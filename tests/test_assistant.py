import json
from hashlib import sha256

import httpx
import pytest

from neuropolar import api, assistant, evaluation, passages, phases, pubmed, store


def test_offline_evaluation(monkeypatch):
    monkeypatch.setattr(httpx.Client, "send", lambda *a, **k: pytest.fail("external request"))
    monkeypatch.setattr(pubmed, "CACHE", None)
    monkeypatch.setattr(phases, "CACHE", None)
    report = evaluation.evaluate()
    assert report == json.loads(evaluation.REPORT.read_bytes())
    assert report["cases"] == report["exact_status_and_citations"] > 0
    assert report["returned_findings"] == report["matching_excerpt_bindings"] > 0
    assert report["expected_abstentions"] == report["withheld_findings"] > 0


def test_retrieved_findings_stay_bound_to_their_source():
    _, evidence = pubmed.check_lock()
    for paper in phases.library(evidence).studies:
        reply = assistant.answer(assistant.Question(question=paper.pmid), evidence)
        assert reply.status == "evidence"
        for item in reply.findings:
            assert item.pmid == paper.pmid and item.doi == paper.doi
            assert item.population == paper.population and item.duration == paper.duration
            assert item.phase == paper.phase
            assert item.limitation and item.limitation in paper.limitations
            if paper.phase != "mania":
                assert item.statement == paper.result
            elif paper.pmid == "15669897":
                assert "Lithium not reported" in item.statement
                assert ("53.3%" if item.topic == "response" else "-14.6") in item.statement
            elif paper.pmid == "18835043":
                assert ("45.8%" if item.topic == "response" else "-12.0") in item.statement
            elif paper.pmid == "19014751":
                assert "Divalproex not reported" in item.statement and "-9.4" in item.statement
            elif paper.pmid == "17107240":
                assert "48.0%" in item.statement and "34.0%" in item.statement
            elif paper.pmid == "15119909":
                assert "41.5%" in item.statement and "22.4%" in item.statement
            elif paper.pmid == "25532076":
                assert "58.9%" in item.statement and "44.1%" in item.statement


def test_verified_excerpt_offsets(monkeypatch, tmp_path):
    if not pubmed.CACHE.exists() or not phases.CACHE.exists():
        pytest.skip("Run make ingest to check exact source offsets")
    selections = passages.load(verify_cache=True)
    assert sum(len(row.excerpts) for row in selections.values()) == 14
    raw = json.loads(passages.SOURCE.read_text())
    raw["15669897"]["excerpts"]["response"]["start"] += 1
    replace_corpus(monkeypatch, tmp_path, raw)
    with pytest.raises(ValueError, match="Excerpt mismatch"):
        passages.load(verify_cache=True)


def replace_corpus(monkeypatch, tmp_path, content):
    source = tmp_path / "passages.json"
    lock = tmp_path / "lock.json"
    source.write_text(json.dumps(content))
    lock.write_text(json.dumps({"sha256": sha256(source.read_bytes()).hexdigest()}))
    monkeypatch.setattr(passages, "SOURCE", source)
    monkeypatch.setattr(passages, "LOCK", lock)


@pytest.mark.parametrize("mutation", ["swap", "drop", "extra"])
def test_wrong_results_identity(monkeypatch, tmp_path, mutation):
    raw = json.loads(passages.SOURCE.read_text())
    if mutation == "swap":
        raw["15669897"] = raw["18835043"]
    elif mutation == "drop":
        del raw["15669897"]
    else:
        raw["11111111"] = raw["18835043"]
    replace_corpus(monkeypatch, tmp_path, raw)
    with pytest.raises(ValueError):
        passages.load()


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.anyio
async def test_api_ask(monkeypatch, tmp_path):
    digest, ev = pubmed.check_lock()
    monkeypatch.setattr(api, "read_snapshot", lambda: (digest, ev, store.expected_contrasts(ev)))
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=api.app), base_url="http://test"
    ) as client:
        for payload in [
            {"question": "x" * 251},
            {"question": ""},
            {"question": "mania", "age": 33},
            {"question": "mania", "phase": "invalid"},
        ]:
            assert (await client.post("/api/ask", json=payload)).status_code == 422
        result = await client.post("/api/ask", json={"question": "What should I take for mania?"})
        assert result.json() == {"status": "out_of_scope", "findings": [], "missing_pmids": []}
        query = {"question": "lurasidone MADRS"}
        result = await client.post("/api/ask", json=query)
        assert result.json()["findings"][0]["pmid"] == "24170180"
        fake = tmp_path / "fake.json"
        fake.write_bytes(passages.SOURCE.read_bytes() + b" ")
        monkeypatch.setattr(passages, "SOURCE", fake)
        assert (await client.post("/api/ask", json=query)).status_code == 503
        assert (await client.post("/api/search", json={"query": "lurasidone"})).status_code == 200
