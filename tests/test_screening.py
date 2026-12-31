from dataclasses import replace

import pytest

from neuropolar import screening
from neuropolar.screening import Paper, evaluate, parse, split


def citation(tag="Randomized Controlled Trial", year=2020):
    return f"""<PubmedArticleSet>
      <PubmedArticle><MedlineCitation>
        <PMID>1</PMID>
        <Article><Journal><JournalIssue><PubDate><Year>{year}</Year></PubDate></JournalIssue></Journal>
          <ArticleTitle>A <i>trial</i> report</ArticleTitle>
          <PublicationTypeList><PublicationType>{tag}</PublicationType></PublicationTypeList>
          <Abstract><AbstractText>Registered NCT01234567</AbstractText></Abstract>
        </Article></MedlineCitation>
        <PubmedData><ArticleIdList><ArticleId IdType="doi">10.0/test</ArticleId></ArticleIdList></PubmedData>
      </PubmedArticle>
      <PubmedBookArticle><BookDocument><PMID>2</PMID></BookDocument></PubmedBookArticle>
    </PubmedArticleSet>""".encode()


def test_parse_keeps_title_separate_from_label_and_metadata():
    (article,) = parse(citation(), ["1", "2"])
    assert article == Paper("1", 2020, "A trial report", True, "10.0/test", ("NCT01234567",))
    assert not parse(citation("Randomized Controlled Trials as Topic"), ["1", "2"])[0].rct
    assert parse(citation("Retracted Publication"), ["1", "2"]) == []
    assert parse(citation(year=2024), ["1", "2"]) == []
    with pytest.raises(ValueError, match="PMID"):
        parse(citation(), ["1", "3"])


@pytest.mark.parametrize(
    "key",
    [
        {"trials": ("NCT01234567",)},
        {"title": "A TRIAL: report."},
        {"doi": "10.0/TEST"},
    ],
)
def test_remove_collisions_across_years(key):
    (article,) = parse(citation(), ["1", "2"])
    collision = replace(Paper("3", 2021, "Another report", False, "", ()), **key)
    independent = Paper("4", 2023, "Independent paper", True, "", ())
    assert split([article, collision, independent]) == ([], [independent])
    with pytest.raises(ValueError, match="Duplicate"):
        split([article, article])


def test_ranking_is_repeatable_and_accounts_for_missed_records():
    rows = [
        Paper(str(i), year, f"{text} {i}", label, "", ())
        for i, (year, label, text) in enumerate(
            [
                (2014, True, "Blind trial"),
                (2018, False, "Animal model"),
                (2019, True, "Blind trial"),
                (2020, False, "Animal model"),
                (2021, False, "Animal study"),
                (2022, True, "Blind study"),
            ]
        )
    ]
    metrics = evaluate(rows)
    assert metrics == evaluate(rows)
    assert metrics["train"] == {"n": 4, "tagged": 2}
    assert metrics["average_precision"]["constant"] == 0.5
    assert metrics["model_top_fifth"]["hits"] == 1
    assert metrics["model_top_fifth"]["missed"] == 0
    with pytest.raises(ValueError, match="both classes"):
        evaluate(rows[:-1])


def test_cache_panel_guard(monkeypatch, tmp_path):
    monkeypatch.setattr(screening, "CACHE", tmp_path / "screening.json")
    monkeypatch.setattr(screening, "fetch", lambda ids: citation())
    monkeypatch.setattr(screening.time, "sleep", lambda duration: None)
    screening.load(["1", "2"], cached=False)
    assert screening.load(["1", "2"], cached=True)[0].pmid == "1"
    with pytest.raises(ValueError, match="Cached PMIDs"):
        screening.load(["1", "3"], cached=True)
