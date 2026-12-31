"""Prioritize PubMed titles for review. The target is an indexing tag, never a clinical outcome."""

import argparse
import json
import math
import re
import time
from collections import Counter
from dataclasses import asdict, dataclass
from hashlib import sha256
from pathlib import Path

import httpx
from defusedxml import ElementTree
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import average_precision_score
from sklearn.pipeline import make_pipeline

from .pubmed import fetch

SEARCH = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi"
QUERY = (
    '("bipolar depression"[Title] OR (bipolar[Title] AND (mania[Title] OR manic[Title]))) '
    "AND english[Language] AND 2014:2023[dp]"
)
PANEL = Path("data/curated/screening_pmids.txt")
CACHE = Path("data/raw/screening.json")
KEYWORDS = re.compile(r"\b(?:randomi[sz]\w*|placebo|double[- ]blind|RCT)\b", re.IGNORECASE)


@dataclass(frozen=True)
class Paper:
    pmid: str
    year: int
    title: str
    rct: bool
    doi: str
    trials: tuple[str, ...]

    def identifiers(self):
        yield "title:" + re.sub(r"[\W_]+", " ", self.title.casefold()).strip()
        if self.doi:
            yield "doi:" + self.doi.casefold()
        yield from self.trials


def search() -> list[str]:
    r = httpx.get(
        SEARCH,
        params={
            "db": "pubmed",
            "term": QUERY,
            "retmode": "json",
            "retmax": 10000,
            "tool": "neuropolar",
        },
        timeout=45,
    )
    r.raise_for_status()
    results = r.json()["esearchresult"]
    ids = results["idlist"]
    if len(ids) != int(results["count"]) or results.get("errorlist"):
        raise ValueError("Incomplete search")
    return sorted(ids, key=int)


def parse(raw: bytes, expected: list[str]) -> list[Paper]:
    root = ElementTree.fromstring(raw)
    articles = root.findall("PubmedArticle")
    returned = [a.findtext("MedlineCitation/PMID", "") for a in articles]
    returned.extend(b.findtext("BookDocument/PMID", "") for b in root.findall("PubmedBookArticle"))
    if sorted(returned) != sorted(expected):
        raise ValueError(
            f"Missing, duplicate or unexpected PMID: received {len(returned)} of "
            f"{len(expected)}. Missing {sorted(set(expected) - set(returned))[:5]}"
        )
    rows = []
    for article in articles:
        citation = article.find("MedlineCitation")
        title_node = citation.find("Article/ArticleTitle")
        title = "" if title_node is None else "".join(title_node.itertext()).strip()
        year = citation.findtext("Article/Journal/JournalIssue/PubDate/Year", "")
        types = {t.text for t in citation.findall("Article/PublicationTypeList/PublicationType")}
        if (
            not re.search(r"\w", title)
            or not year.isdigit()
            or not 2014 <= int(year) <= 2023
            or not types
            or types.intersection({"Retracted Publication", "Retraction of Publication"})
            or citation.find(".//CommentsCorrections[@RefType='RetractionIn']") is not None
        ):
            continue
        text = " ".join(citation.itertext()).upper()
        rows.append(
            Paper(
                pmid=citation.findtext("PMID"),
                year=int(year),
                title=title,
                rct="Randomized Controlled Trial" in types,
                doi=article.findtext(
                    "PubmedData/ArticleIdList/ArticleId[@IdType='doi']", ""
                ).strip(),
                trials=tuple(sorted(set(re.findall(r"\bNCT\d{8}\b", text)))),
            )
        )
    return rows


def load(ids: list[str], cached: bool) -> list[Paper]:
    if not ids or len(set(ids)) != len(ids) or any(not x.isdigit() for x in ids):
        raise ValueError("Invalid PMID panel")
    if cached:
        data = json.loads(CACHE.read_text())
        if data["ids"] != ids:
            raise ValueError("Cached PMIDs differ from the pinned panel")
        return [Paper(**row) for row in data["rows"]]
    rows = []
    for start in range(0, len(ids), 100):
        time.sleep(0.4)
        batch = ids[start : start + 100]
        rows.extend(parse(fetch(batch), batch))
    rows.sort(key=lambda p: int(p.pmid))
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps({"ids": ids, "rows": [asdict(p) for p in rows]}))
    return rows


def split(rows: list[Paper]) -> tuple[list[Paper], list[Paper]]:
    if len({p.pmid for p in rows}) != len(rows):
        raise ValueError("Duplicate PMID")
    counts = Counter(k for p in rows for k in p.identifiers())
    # Remove all sides of a collision, including reports in different years.
    unique = [p for p in rows if all(counts[k] == 1 for k in p.identifiers())]
    return [p for p in unique if p.year <= 2020], [p for p in unique if p.year > 2020]


def evaluate(rows: list[Paper]) -> dict:
    train, test = split(rows)
    if any(len({p.rct for p in group}) < 2 for group in (train, test)):
        raise ValueError("Both time windows must contain both classes")
    model = make_pipeline(
        TfidfVectorizer(ngram_range=(1, 2), min_df=2),
        LogisticRegression(class_weight="balanced", max_iter=1000, random_state=0),
    )
    model.fit([p.title for p in train], [p.rct for p in train])
    pred = model.predict_proba([p.title for p in test])[:, 1]
    truth = [p.rct for p in test]
    flags = [bool(KEYWORDS.search(p.title)) for p in test]
    budget = math.ceil(len(test) / 5)
    top = sorted(range(len(test)), key=lambda i: (-pred[i], int(test[i].pmid)))[:budget]
    hits = sum(truth[i] for i in top)
    return {
        "metadata_sha256": sha256(json.dumps([asdict(p) for p in rows]).encode()).hexdigest(),
        "duplicate_reports_removed": len(rows) - len(train) - len(test),
        "train": {"n": len(train), "tagged": sum(p.rct for p in train)},
        "test": {"n": len(test), "tagged": sum(truth)},
        "average_precision": {
            "constant": sum(truth) / len(test),
            "keyword": float(average_precision_score(truth, [int(f) for f in flags])),
            "tfidf_logistic": float(average_precision_score(truth, pred)),
        },
        "model_top_fifth": {
            "reviewed": budget,
            "hits": hits,
            "missed": sum(truth) - hits,
            "precision": hits / budget,
            "recall": hits / sum(truth),
        },
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--cached", action="store_true", help="Use the existing local metadata")
    mode.add_argument("--init", action="store_true", help="Create a missing PMID panel once")
    args = parser.parse_args()
    if args.init:
        found = search()
        with PANEL.open("x") as f:
            f.write("\n".join(found) + "\n")
    ids = PANEL.read_text().splitlines()
    rows = load(ids, args.cached)
    print(
        json.dumps({"panel": len(ids), "omitted": len(ids) - len(rows), **evaluate(rows)}, indent=2)
    )


if __name__ == "__main__":
    main()
