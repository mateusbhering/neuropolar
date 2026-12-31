"""Fetch public paper records and check curated values against the abstract sections."""

import argparse
import json
import re
from collections.abc import Sequence
from datetime import UTC, datetime
from hashlib import sha256
from pathlib import Path
from typing import Protocol

import httpx
from defusedxml import ElementTree

from .evidence import Evidence, snapshot

CACHE = Path("data/raw/pubmed.xml")
LOCK = Path("data/curated/source-lock.json")
ENDPOINT = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi"


# Independent reconciliation notes from the abstract Methods and Results.
# Fields are randomized N, mean YMRS change and response percentage.
EXTRACTED = {
    "15669897": {
        "Lithium": (None, None, None),
        "Quetiapine": (None, -14.6, 53.3),
        "Placebo": (None, -6.7, 27.4),
    },
    "18835043": {
        "Placebo": (165, -9.0, 34.4),
        "Lithium": (160, -12.0, 45.8),
        "Aripiprazole": (155, -12.6, 46.8),
    },
    "19014751": {
        "Olanzapine": (215, -9.4, None),
        "Divalproex": (201, None, None),
        "Placebo": (105, -7.4, None),
    },
    "17107240": {
        "Divalproex": (192, None, 48.0),
        "Placebo": (185, None, 34.0),
    },
    "15119909": {
        "Carbamazepine": (101, None, 41.5),
        "Placebo": (103, None, 22.4),
    },
    "25532076": {
        "Cariprazine": (158, None, 58.9),
        "Placebo": (154, None, 44.1),
    },
}


def fetch(pmids: list[str]) -> bytes:
    response = httpx.get(
        ENDPOINT, params={"db": "pubmed", "id": ",".join(pmids), "retmode": "xml"}, timeout=45
    )
    response.raise_for_status()
    return response.content


class Publication(Protocol):
    pmid: str
    doi: str
    title: str
    year: int


def abstract_sections(raw: bytes, studies: Sequence[Publication]) -> dict[str, tuple[str, str]]:
    """Match the complete batch and return structured primary abstract sections."""

    records = {}
    for article in ElementTree.fromstring(raw).findall("PubmedArticle"):
        pmid = article.findtext("MedlineCitation/PMID")
        if pmid in records:
            raise ValueError("Duplicate PubMed record")
        records[pmid] = article
    if set(records) != {s.pmid for s in studies}:
        raise ValueError("Unexpected or missing PubMed records")
    results = {}
    for study in studies:
        article = records[study.pmid]
        doi = article.findtext(".//ArticleId[@IdType='doi']", default="")
        title_node = article.find(".//ArticleTitle")
        if title_node is None:
            raise ValueError(f"Missing title for {study.pmid}")
        title = "".join(title_node.itertext())
        if doi.lower() != study.doi.lower() or title != study.title:
            raise ValueError(f"Publication mismatch for {study.pmid}")
        if article.findtext(".//JournalIssue/PubDate/Year") != str(study.year):
            raise ValueError(f"Publication year mismatch for {study.pmid}")
        if (
            any(
                "retract" in (node.text or "").lower()
                for node in article.findall(".//PublicationType")
            )
            or article.find(".//CommentsCorrections[@RefType='RetractionIn']") is not None
        ):
            raise ValueError(f"Retraction flag for {study.pmid}")
        sections = {
            x.get("NlmCategory"): " ".join("".join(x.itertext()).split())
            for x in article.findall("MedlineCitation/Article/Abstract/AbstractText")
        }
        if not sections.get("METHODS") or not sections.get("RESULTS"):
            raise ValueError(f"Missing abstract sections for {study.pmid}")
        results[study.pmid] = sections["METHODS"], sections["RESULTS"]
    return results


# Each exception needs a publication-specific review and an explanation in the library.
# Trial 144 corrects Figure 2. See docs/science/phases.md for the publisher notice.
REVIEWED_NOTICES = {
    "22054050": [{"type": "ErratumIn", "reference": "J Clin Psychiatry. 2014 Mar;75(3):290"}],
}


def check_notices(pmid: str, notices: object):
    if notices != REVIEWED_NOTICES.get(pmid, []):
        raise ValueError(f"Publication notices changed for {pmid}. Review before use.")


def fingerprints(sections: dict[str, tuple[str, str]], raw: bytes) -> dict:
    checks = {}
    for article in ElementTree.fromstring(raw).findall("PubmedArticle"):
        pmid = article.findtext("MedlineCitation/PMID")
        methods, findings = sections[pmid]
        entry = {
            "url": f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/",
            "abstract_methods_sha256": sha256(methods.encode()).hexdigest(),
            "abstract_results_sha256": sha256(findings.encode()).hexdigest(),
        }
        notices = [
            {"type": n.get("RefType"), "reference": n.findtext("RefSource")}
            for n in article.findall(".//CommentsCorrections")
            if n.get("RefType")
            in {"ErratumIn", "ExpressionOfConcernIn", "CorrectedandRepublishedIn", "RetractionIn"}
        ]
        check_notices(pmid, notices)
        if notices:
            entry["notices"] = notices
        checks[pmid] = entry
    return checks


def verify(raw: bytes, evidence: Evidence) -> dict:
    sections = abstract_sections(raw, evidence.studies)
    for study in evidence.studies:
        methods, findings = sections[study.pmid]
        if not any(t in methods.lower() for t in ("day 21", "21 days", "week 3", "3 weeks")):
            raise ValueError("Timepoint missing from abstract")
        # A second extraction of day-21 values prevents plausible permutations that token checks miss.
        expected = EXTRACTED.get(study.pmid)
        actual = {a.drug: (a.randomized, a.ymrs_change, a.response_pct) for a in study.arms}
        if expected != actual:
            raise ValueError(f"Arm-specific abstract reconciliation failed for {study.pmid}")
        combined = re.sub(r"\s*=\s*", "=", f"{study.title} {methods} {findings}".lower())
        for arm in study.arms:
            if arm.drug.lower() not in f"{study.title} {methods}".lower():
                raise ValueError(f"Missing arm information for {arm.drug}")
            if arm.randomized is not None and f"n={arm.randomized}" not in combined:
                raise ValueError(f"Missing arm information for {arm.drug}")
            if arm.response_pct is not None and not any(
                token in findings for token in (f"{arm.response_pct}%", f"{arm.response_pct:g}%")
            ):
                raise ValueError(f"Missing percentage for {arm.drug}")
            if arm.ymrs_change is not None and str(arm.ymrs_change) not in findings:
                raise ValueError(f"Missing change for {arm.drug}")
    return fingerprints(sections, raw)


def validate_lock(path: Path, digest: str, studies: Sequence[Publication]) -> dict:
    """Validate the lock structure offline. Only ingestion compares abstract contents."""
    match json.loads(path.read_text()):
        case {"curated_sha256": str(revision), "sources": dict() as sources}:
            if revision != digest or set(sources) != {s.pmid for s in studies}:
                raise ValueError("Snapshot changed. Reconcile against the sources before loading.")
        case _:
            raise ValueError("Expected a source lock with a digest and a PMID mapping")
    for pmid, entry in sources.items():
        url = f"https://pubmed.ncbi.nlm.nih.gov/{pmid}/"
        if not isinstance(entry, dict) or entry.get("url") != url:
            raise ValueError(f"Invalid PubMed source for {pmid}")
        check_notices(pmid, entry.get("notices", []))
        for field in ("abstract_methods_sha256", "abstract_results_sha256"):
            value = entry.get(field)
            if not isinstance(value, str) or not re.fullmatch(r"[0-9a-f]{64}", value):
                raise ValueError(f"Invalid {field} for {pmid}")
    return sources


def check_lock() -> tuple[str, Evidence]:
    digest, evidence = snapshot()
    validate_lock(LOCK, digest, evidence.studies)
    return digest, evidence


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cached", action="store_true")
    parser.add_argument(
        "--initialize",
        action="store_true",
        help="Create the first lock after independent extraction",
    )
    args = parser.parse_args()
    hash_, evidence = snapshot()
    raw = CACHE.read_bytes() if args.cached else fetch(sorted(s.pmid for s in evidence.studies))
    checks = verify(raw, evidence)
    if args.initialize:
        lock = {
            "curated_sha256": hash_,
            "sources": checks,
            "review": "abstract-only, human review pending",
        }
        with LOCK.open("x") as f:
            f.write(json.dumps(lock, indent=2) + "\n")
    if checks != validate_lock(LOCK, hash_, evidence.studies):
        raise ValueError("Source sections changed. Reconcile before use.")
    if not args.cached:
        CACHE.parent.mkdir(exist_ok=True, parents=True)
        CACHE.write_bytes(raw)
        CACHE.with_suffix(".json").write_text(
            json.dumps(
                {
                    "retrieved": datetime.now(UTC).isoformat(),
                    "sha256": sha256(raw).hexdigest(),
                    "pmids": sorted(checks),
                },
                indent=2,
            )
        )
    print(
        f"{len(checks)} records matched. Arm ledger, section fingerprints and numeric tokens checked."
    )


if __name__ == "__main__":
    main()
