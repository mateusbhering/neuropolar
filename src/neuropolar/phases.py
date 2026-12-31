"""Verify the descriptive phase library independently of the day-21 data lake."""

import argparse
import json
import re
from hashlib import sha256
from pathlib import Path
from typing import Literal

from defusedxml import ElementTree
from pydantic import Field, model_validator

from .evidence import Evidence, Record, Study, Text
from .pubmed import abstract_sections, fetch, fingerprints, validate_lock

SOURCE = Path("data/curated/phases.json")
LOCK = Path("data/curated/phases-lock.json")
CACHE = Path("data/raw/phases.xml")
Phase = Literal["mania", "depression", "maintenance"]


class Entry(Record):
    pmid: str = Field(pattern=r"^[1-9][0-9]*$")
    doi: str = Field(pattern=r"^10\.\d{4,9}/\S+$")
    title: Text
    label: Text
    year: int = Field(ge=1900, le=2100)
    phase: Phase
    population: Text
    duration: Text
    outcome: Text
    result: Text
    drugs: list[Text] = Field(min_length=1)
    limitations: Text
    locator: Text


class Library(Record):
    studies: list[Entry] = Field(min_length=1)

    @model_validator(mode="after")
    def check_identity(self):
        for key in ("doi", "pmid"):
            if len({getattr(s, key).lower() for s in self.studies}) != len(self.studies):
                raise ValueError(f"Duplicate {key}")
        return self


def phase_snapshot() -> tuple[str, Library]:
    payload = SOURCE.read_bytes()
    data = Library.model_validate_json(payload)
    if {entry.phase for entry in data.studies} != {"depression", "maintenance"}:
        raise ValueError("The extension requires separate depression and maintenance records")
    return sha256(payload).hexdigest(), data


def mania_entry(study: Study) -> Entry:
    changes = [
        f"{a.drug} {a.ymrs_change:+.1f}" if a.ymrs_change is not None else f"{a.drug} not reported"
        for a in study.arms
    ]
    return Entry(
        **study.model_dump(exclude={"day", "notes", "arms"}),
        phase="mania",
        duration=f"{study.day} days",
        result="Mean change in YMRS points at day 21. " + ", ".join(changes) + ".",
        drugs=[a.drug for a in study.arms if a.drug.lower() != "placebo"],
        limitations=study.notes,
        locator="PubMed abstract · Methods and Results",
    )


def library(evidence: Evidence) -> Library:
    digest, extension = phase_snapshot()
    validate_lock(LOCK, digest, extension.studies)
    return Library(studies=[*(mania_entry(s) for s in evidence.studies), *extension.studies])


def verify(raw: bytes, data: Library) -> dict:
    sections = abstract_sections(raw, data.studies)
    checks = fingerprints(sections)
    for article in ElementTree.fromstring(raw).findall("PubmedArticle"):
        pmid = article.findtext("MedlineCitation/PMID")
        entry = next(s for s in data.studies if s.pmid == pmid)
        methods, findings = sections[pmid]
        if not all(d.casefold() in methods.casefold() for d in entry.drugs):
            raise ValueError(f"Drug absent from Methods for {pmid}")
        for notice in article.findall(".//CommentsCorrections"):
            if notice.get("RefType") in {
                "ErratumIn",
                "ExpressionOfConcernIn",
                "CorrectedandRepublishedIn",
            }:
                checks[pmid].setdefault("notices", []).append(
                    {"type": notice.get("RefType"), "reference": notice.findtext("RefSource")}
                )
        if (
            checks[pmid].get("notices")
            and "correction" not in (entry.locator + entry.limitations).lower()
        ):
            raise ValueError(f"Review the correction for {pmid}")

        # Token presence is only a transcription check. The signed estimates,
        # population, outcome and arm mapping still need independent review.
        def tokens(text):
            text = re.sub(r"(?<=\d)[–-](?=\d)", " ", text.replace("−", "-"))
            return {float(x) for x in re.findall(r"-?(?:\d+\.\d+|\.\d+|\d+)", text)}

        if not tokens(entry.result) or not tokens(entry.result) <= tokens(findings):
            raise ValueError(f"Result number absent from abstract Results for {pmid}")
    return checks


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cached", action="store_true")
    parser.add_argument(
        "--initialize", action="store_true", help="Create a missing lock after source review"
    )
    args = parser.parse_args()
    digest, data = phase_snapshot()
    raw = CACHE.read_bytes() if args.cached else fetch(sorted(s.pmid for s in data.studies))
    sources = verify(raw, data)
    if args.initialize:
        with LOCK.open("x") as stream:
            json.dump(
                {"curated_sha256": digest, "sources": sources, "review": "human review pending"},
                stream,
                indent=2,
            )
            stream.write("\n")
    if validate_lock(LOCK, digest, data.studies) != sources:
        raise ValueError("Source text or notices changed. Review before use.")
    if not args.cached:
        CACHE.parent.mkdir(parents=True, exist_ok=True)
        CACHE.write_bytes(raw)
    print(f"Matched {len(sources)} phase records, methods, results and linked notices.")


if __name__ == "__main__":
    main()
