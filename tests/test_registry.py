import json
from copy import deepcopy

import httpx
import pytest

from neuropolar import phases, pubmed, registry


def test_publication_and_registry_counts_are_separate():
    data = phases.library(pubmed.check_lock()[1])
    db = registry.pinned({s.pmid for s in data.studies})
    assert len(db.publications) == 12 and len(db.registrations) == 7
    assert {k: v.relationship for k, v in db.publications.items()} == {
        "14628976": "unresolved",
        "15119909": "unresolved",
        "15669897": "unresolved",
        "16449478": "unresolved",
        "17107240": "direct",
        "18835043": "indirect",
        "19014751": "direct",
        "20122369": "direct",
        "22054050": "direct",
        "24170180": "direct",
        "25532076": "unresolved",
        "26541814": "direct",
    }
    assert db.registrations["NCT00206141"].enrollment_type is None
    assert db.registrations["NCT00095511"].primary_groups is None
    trial = db.registrations["NCT00868699"]
    assert trial.enrollment == 505
    assert sum(g.analyzed for g in trial.primary_groups.values()) == 485
    assert {g.title: (g.analyzed, g.least_squares_mean) for g in trial.primary_groups.values()} == {
        "Placebo": (162, -10.7),
        "Lurasidone High Arm": (162, -15.4),
        "Lurasidone Low Arm": (161, -15.4),
    }
    cariprazine = db.registrations["NCT01396447"]
    assert cariprazine.enrollment == 584
    assert sum(g.analyzed for g in cariprazine.primary_groups.values()) == 571


def test_cached_registry():
    if not all(p.exists() for p in (registry.CACHE, pubmed.CACHE, phases.CACHE)):
        pytest.skip("Run make registry for a full registry check")
    accessions = registry.pubmed_accessions()
    raw = json.loads(registry.CACHE.read_text())
    assert registry.reconcile(accessions, raw) == registry.pinned(set(accessions))


def test_accession_scope():
    xml = b"""<PubmedArticleSet><PubmedArticle><MedlineCitation><PMID>1</PMID>
    <Article><Abstract>NCT00000001</Abstract><DataBankList><DataBank>
    <DataBankName>Other</DataBankName><AccessionNumberList>
    <AccessionNumber>NCT00000002</AccessionNumber></AccessionNumberList>
    </DataBank></DataBankList></Article></MedlineCitation></PubmedArticle></PubmedArticleSet>"""
    assert registry.accession_map(xml) == {"1": None}
    xml = xml.replace(b"Other", b"ClinicalTrials.gov")
    assert registry.accession_map(xml) == {"1": "NCT00000002"}
    with pytest.raises(ValueError):
        registry.accession_map(
            xml.replace(
                b"</AccessionNumberList>",
                b"<AccessionNumber>NCT00000003</AccessionNumber></AccessionNumberList>",
            )
        )


@pytest.mark.parametrize(
    "accession,nct,kind",
    [
        ("NCT00000001", "NCT00000002", "RESULT"),
        (None, "NCT00000002", "BACKGROUND"),
        (None, "NCT00000002", "DERIVED"),
        ("NCT00000002", "NCT00000002", "BACKGROUND"),
        ("NCT00000001", None, None),
    ],
)
def test_no_automatic_promotion(accession, nct, kind):
    with pytest.raises(ValueError):
        registry.classify("1", accession, nct, kind)


@pytest.mark.parametrize(
    "batch",
    [
        {"totalCount": 1, "studies": []},
        {"totalCount": 2, "studies": [{}, {}]},
        {"totalCount": 0, "studies": [], "nextPageToken": "more"},
        {"totalCount": False, "studies": []},
        {
            "totalCount": 1,
            "studies": [
                {
                    "protocolSection": {
                        "identificationModule": {},
                        "referencesModule": {"references": [{"pmid": "12", "type": "RESULT"}]},
                    }
                }
            ],
        },
    ],
)
def test_never_accept_incomplete_or_ambiguous_results(batch):
    with pytest.raises(ValueError):
        registry.reconcile({"1": None}, {"1": batch})


def test_exact_queries_and_failure():
    def reply(req):
        assert req.url.params["query.term"] == "AREA[ReferencePMID]15669897"
        assert req.url.params["countTotal"] == "true"
        assert "ReferenceType" in req.url.params["fields"]
        return httpx.Response(429)

    with (
        httpx.Client(transport=httpx.MockTransport(reply)) as client,
        pytest.raises(httpx.HTTPStatusError),
    ):
        registry.fetch(client, {"15669897"})


def test_group_join_uses_identifiers():
    endpoint = {"measure": "MADRS", "timeFrame": "Baseline to Week 6"}
    outcome = {
        "type": "PRIMARY",
        "title": "MADRS",
        "timeFrame": endpoint["timeFrame"],
        "paramType": "LEAST_SQUARES_MEAN",
        "reportingStatus": "POSTED",
        "groups": [{"id": "A", "title": "First"}, {"id": "B", "title": "Second"}],
        "denoms": [
            {
                "units": "Participants",
                "counts": [{"groupId": "B", "value": "6"}, {"groupId": "A", "value": "3"}],
            }
        ],
        "classes": [
            {
                "categories": [
                    {
                        "measurements": [
                            {"groupId": "B", "value": "-1"},
                            {"groupId": "A", "value": "-2"},
                        ]
                    }
                ]
            }
        ],
    }
    study = {
        "hasResults": True,
        "protocolSection": {
            "identificationModule": {"nctId": "NCT00868699"},
            "outcomesModule": {"primaryOutcomes": [endpoint]},
        },
        "resultsSection": {"outcomeMeasuresModule": {"outcomeMeasures": [outcome]}},
    }
    result = registry.primary_groups(study)
    assert result["A"].analyzed == 3 and result["A"].least_squares_mean == -2
    for change in (
        {"timeFrame": "Week 1"},
        {"paramType": "MEDIAN"},
        {"groups": []},
        {"groups": [{"id": "B"}, {"id": "B"}]},
        {"groups": [{"id": "A"}]},
    ):
        bad = deepcopy(study)
        bad["resultsSection"]["outcomeMeasuresModule"]["outcomeMeasures"][0].update(change)
        with pytest.raises(ValueError):
            registry.primary_groups(bad)


def test_pinned_identity_and_coverage(tmp_path, monkeypatch):
    with pytest.raises(ValueError, match="coverage"):
        registry.pinned({"15669897"})
    copy = tmp_path / "altered.json"
    copy.write_bytes(registry.SOURCE.read_bytes() + b" ")
    monkeypatch.setattr(registry, "SOURCE", copy)
    with pytest.raises(ValueError, match="snapshot changed"):
        registry.pinned({"15669897"})


def test_search_by_registry_identifier():
    from neuropolar.search import Search, search

    data = phases.library(pubmed.check_lock()[1])
    for query, expected in {
        "NCT00868699": ["24170180"],
        "https://clinicaltrials.gov/study/NCT00314184": ["22054050"],
        "nct00095511": ["18835043"],
        "NCT0009551": [],
        "NCT00000000": [],
    }.items():
        assert [s.pmid for s in search(Search(query=query), data).items] == expected
    assert not search(Search(query="NCT00868699", phase="mania"), data).items
