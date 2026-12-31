"""Verify the descriptive phase library independently of the day-21 data lake."""

import argparse
import json
import re
from hashlib import sha256
from pathlib import Path
from typing import Literal

from pydantic import Field, model_validator

from .evidence import Evidence, Record, Study, Text
from .pubmed import abstract_sections, fetch, fingerprints, validate_lock

SOURCE = Path("data/curated/phases.json")
LOCK = Path("data/curated/phases-lock.json")
CACHE = Path("data/raw/phases.xml")
Phase = Literal["mania", "depression", "maintenance"]
MetricType = Literal["madrs_change", "madrs_lsmd", "median_days", "hazard_ratio"]

# Independent arm-level ledger for depression and maintenance abstracts.
# Fields: randomized/ITT count, primary value, ci_low, ci_high, secondary_pct.
EXTRACTED_PHASES = {
    "20122369": {
        "Quetiapine (lower)": (265, -15.4, None, None, None),
        "Quetiapine (higher)": (268, -16.1, None, None, None),
        "Lithium": (136, -13.6, None, None, None),
        "Placebo": (133, -11.8, None, None, None),
    },
    "24170180": {
        "Lurasidone (lower)": (166, -15.4, None, None, None),
        "Lurasidone (higher)": (169, -15.4, None, None, None),
        "Placebo": (170, -10.7, None, None, None),
    },
    "26541814": {
        "Cariprazine 0.75 mg/d": (None, None, None, None, None),
        "Cariprazine 1.5 mg/d": (None, -4.0, -6.3, -1.6, None),
        "Cariprazine 3.0 mg/d": (None, -2.5, -4.9, -0.1, None),
        "Placebo (reference)": (None, 0.0, None, None, None),
    },
    "14628976": {
        "Lamotrigine": (221, 200.0, None, None, None),
        "Lithium": (121, 170.0, None, None, None),
        "Placebo": (121, 93.0, None, None, None),
    },
    "22054050": {
        "Quetiapine (continued)": (None, 0.29, 0.23, 0.38, None),
        "Lithium (switched)": (None, 0.46, 0.36, 0.59, None),
        "Placebo (reference)": (None, 1.0, None, None, None),
    },
    "16449478": {
        "Olanzapine": (225, 174.0, None, None, 46.7),
        "Placebo": (136, 22.0, None, None, 80.1),
    },
}


class PhaseArm(Record):
    label: Text
    drug: Text
    randomized: int | None = Field(default=None, gt=0)
    value: float | None = None
    ci_low: float | None = None
    ci_high: float | None = None
    secondary_pct: float | None = Field(default=None, ge=0, le=100)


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
    metric_type: MetricType | None = None
    arms: list[PhaseArm] = Field(default_factory=list)

    @model_validator(mode="after")
    def check_arms(self):
        if self.phase == "mania":
            return self
        if self.metric_type is None or len(self.arms) < 2:
            raise ValueError(f"Phase study {self.pmid} requires metric_type and at least two arms")
        labels = {arm.label.casefold() for arm in self.arms}
        if len(labels) != len(self.arms):
            raise ValueError(f"Duplicate arm label in {self.pmid}")
        if sum(arm.drug.casefold() == "placebo" for arm in self.arms) != 1:
            raise ValueError(f"Phase study {self.pmid} requires exactly one placebo arm")
        return self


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
    if any(a.ymrs_change is not None for a in study.arms):
        values = [
            f"{a.drug} {a.ymrs_change:+.1f}"
            if a.ymrs_change is not None
            else f"{a.drug} not reported"
            for a in study.arms
        ]
        summary = "Mean change in YMRS points at day 21. " + ", ".join(values) + "."
    else:
        values = [
            f"{a.drug} {a.response_pct:.1f}%"
            if a.response_pct is not None
            else f"{a.drug} not reported"
            for a in study.arms
        ]
        summary = "Reported response at day 21. " + ", ".join(values) + "."
    return Entry(
        **study.model_dump(exclude={"day", "notes", "arms"}),
        phase="mania",
        duration=f"{study.day} days",
        result=summary,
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
    checks = fingerprints(sections, raw)
    for entry in data.studies:
        pmid = entry.pmid
        methods, findings = sections[pmid]
        if not all(d.casefold() in methods.casefold() for d in entry.drugs):
            raise ValueError(f"Drug absent from Methods for {pmid}")
        if (
            checks[pmid].get("notices")
            and "correction" not in (entry.locator + entry.limitations).lower()
        ):
            raise ValueError(f"Review the correction for {pmid}")

        # Independent arm-level reconciliation prevents plausible permutations.
        expected = EXTRACTED_PHASES.get(pmid)
        actual = {
            arm.label: (arm.randomized, arm.value, arm.ci_low, arm.ci_high, arm.secondary_pct)
            for arm in entry.arms
        }
        if expected != actual:
            raise ValueError(f"Arm-specific abstract reconciliation failed for {pmid}")

        # Token presence is only a transcription check. The signed estimates,
        # population, outcome and arm mapping still need independent review.
        def tokens(text):
            text = re.sub(r"(?<=\d)[–-](?=\d)", " ", text.replace("−", "-"))
            return {float(x) for x in re.findall(r"-?(?:\d+\.\d+|\.\d+|\d+)", text)}

        finding_tokens = tokens(findings)
        if not tokens(entry.result) or not tokens(entry.result) <= finding_tokens:
            raise ValueError(f"Result number absent from abstract Results for {pmid}")
        for arm in entry.arms:
            if arm.drug.casefold() == "placebo" and entry.metric_type in (
                "madrs_lsmd",
                "hazard_ratio",
            ):
                continue
            for num in (arm.value, arm.ci_low, arm.ci_high, arm.secondary_pct):
                if num is not None and num not in finding_tokens:
                    raise ValueError(f"Arm estimate {num} absent from abstract Results for {pmid}")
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
