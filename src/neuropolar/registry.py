"""Reconcile exact ClinicalTrials.gov reference searches with PubMed accessions."""

import argparse
import json
import re
import time
from datetime import UTC, datetime
from hashlib import sha256
from pathlib import Path
from typing import Literal

import httpx
from defusedxml import ElementTree
from pydantic import Field

from . import pubmed
from .evidence import Record, Text

API = "https://clinicaltrials.gov/api/v2/studies"
FIELDS = (
    "NCTId,OrgStudyId,OverallStatus,EnrollmentCount,EnrollmentType,PrimaryOutcomeMeasure,"
    "PrimaryOutcomeTimeFrame,LastUpdatePostDate,ReferencePMID,ReferenceType,HasResults,OutcomeMeasuresModule"
)
CACHE = Path("data/raw/registry.json")
SOURCE = Path("data/curated/registry.json")
LOCK = Path("data/curated/registry-lock.json")


class Outcome(Record):
    measure: Text
    timeFrame: Text | None = None


class PostedGroup(Record):
    title: Text
    analyzed: int = Field(gt=0)
    least_squares_mean: float


class Registration(Record):
    nct: str = Field(pattern=r"^NCT[0-9]{8}$")
    protocol: Text
    status: Text
    updated: Text
    enrollment: int | None = Field(ge=0)
    enrollment_type: Literal["ACTUAL", "ESTIMATED"] | None
    primary_outcomes: list[Outcome] = Field(min_length=1)
    has_results: bool
    primary_groups: dict[str, PostedGroup] | None


class Link(Record):
    accession: str | None
    reference_type: Literal["DERIVED", "RESULT", "BACKGROUND"] | None
    relationship: Literal["direct", "indirect", "unresolved"]
    nct: str | None


class Snapshot(Record):
    publications: dict[str, Link]
    registrations: dict[str, Registration]


def classify(pmid: str, accession: str | None, nct: str | None, kind: str | None) -> Link:
    if accession is None and nct is None and kind is None:
        relationship = "unresolved"
    elif accession and accession == nct and kind in ("DERIVED", "RESULT"):
        relationship = "direct"
    elif (pmid, accession, nct, kind) == ("18835043", None, "NCT00095511", "BACKGROUND"):
        # Reviewed separately in docs/science/registry.md. Never infer this from BACKGROUND.
        relationship = "indirect"
    else:
        raise ValueError(f"Review conflicting or one-sided registry identifiers for PMID {pmid}")
    return Link(accession=accession, reference_type=kind, relationship=relationship, nct=nct)


def accession_map(raw: bytes) -> dict[str, str | None]:
    result = {}
    for paper in ElementTree.fromstring(raw).findall("PubmedArticle"):
        pmid = paper.findtext("MedlineCitation/PMID")
        ids = {
            node.text
            for bank in paper.findall("MedlineCitation/Article/DataBankList/DataBank")
            if bank.findtext("DataBankName") == "ClinicalTrials.gov"
            for node in bank.findall("AccessionNumberList/AccessionNumber")
        }
        if len(ids) > 1 or any(not re.fullmatch("NCT[0-9]{8}", n or "") for n in ids):
            raise ValueError(f"Review PubMed accessions for {pmid}")
        result[pmid] = next(iter(ids), None)
    return result


def pubmed_accessions():
    from . import phases

    accessions = {}
    for module, (digest, data) in [
        (pubmed, pubmed.check_lock()),
        (phases, phases.phase_snapshot()),
    ]:
        raw = module.CACHE.read_bytes()
        if module.verify(raw, data) != pubmed.validate_lock(module.LOCK, digest, data.studies):
            raise ValueError("PubMed input differs from lock")
        ids = accession_map(raw)
        if accessions.keys() & ids.keys():
            raise ValueError("Duplicate publication across phases")
        accessions.update(ids)
    return accessions


def group_map(rows: list, field: str) -> dict:
    mapped = {row[field]: row for row in rows}
    if not mapped or len(mapped) != len(rows):
        raise ValueError("Missing or duplicate registry group")
    return mapped


def primary_groups(study: dict) -> dict[str, PostedGroup] | None:
    """Only the reviewed week-six MADRS layout is supported. Never join arrays by position."""
    results = study.get("resultsSection", {}).get("outcomeMeasuresModule", {})
    if not study["hasResults"]:
        if results:
            raise ValueError("Unexpected posted results")
        return None
    protocol = study["protocolSection"]
    if protocol["identificationModule"]["nctId"] not in {"NCT00868699", "NCT01396447"}:
        raise ValueError("Review newly posted results before extraction")
    [outcome] = [row for row in results["outcomeMeasures"] if row["type"] == "PRIMARY"]
    [endpoint] = protocol["outcomesModule"]["primaryOutcomes"]
    [denom] = outcome["denoms"]
    if (
        outcome["title"] != endpoint["measure"]
        or outcome["timeFrame"] != endpoint["timeFrame"]
        or outcome["timeFrame"] != "Baseline to Week 6"
        or not any(
            t in outcome["title"] for t in ("MADRS", "Montgomery-Åsberg Depression Rating Scale")
        )
        or outcome["paramType"] != "LEAST_SQUARES_MEAN"
        or outcome["reportingStatus"] != "POSTED"
        or denom["units"] != "Participants"
    ):
        raise ValueError("Unexpected primary endpoint or denominator")
    [section] = outcome["classes"]
    [category] = section["categories"]
    groups = group_map(outcome["groups"], "id")
    counts = group_map(denom["counts"], "groupId")
    values = group_map(category["measurements"], "groupId")
    if groups.keys() != counts.keys() or groups.keys() != values.keys():
        raise ValueError("Inconsistent registry groups")
    return {
        key: PostedGroup(
            title=groups[key]["title"],
            analyzed=int(counts[key]["value"]),
            least_squares_mean=float(values[key]["value"]),
        )
        for key in sorted(groups)
    }


def reconcile(accessions: dict[str, str | None], responses: dict) -> Snapshot:
    if not accessions or set(accessions) != set(responses):
        raise ValueError("Unexpected registry batch")
    publications, registrations = {}, {}
    for pmid, accession in sorted(accessions.items()):
        batch = responses[pmid]
        studies = batch["studies"]
        if (
            not isinstance(studies, list)
            or type(batch["totalCount"]) is not int
            or batch["totalCount"] != len(studies)
            or len(studies) > 1
            or batch.get("nextPageToken")
        ):
            raise ValueError(f"Review incomplete or ambiguous search for PMID {pmid}")
        if not studies:
            publications[pmid] = classify(pmid, accession, None, None)
            continue
        study = studies[0]
        protocol = study["protocolSection"]
        identity = protocol["identificationModule"]
        refs = protocol["referencesModule"]["references"]
        kinds = [ref["type"] for ref in refs if ref.get("pmid") == pmid]
        if len(kinds) != 1:
            raise ValueError(f"Expected one exact registry reference for PMID {pmid}")
        status = protocol["statusModule"]
        enrollment = protocol["designModule"].get("enrollmentInfo", {})
        reg = Registration(
            nct=identity["nctId"],
            protocol=identity["orgStudyIdInfo"]["id"],
            status=status["overallStatus"],
            updated=status["lastUpdatePostDateStruct"]["date"],
            enrollment=enrollment.get("count"),
            enrollment_type=enrollment.get("type"),
            primary_outcomes=protocol["outcomesModule"]["primaryOutcomes"],
            has_results=study["hasResults"],
            primary_groups=primary_groups(study),
        )
        if registrations.setdefault(reg.nct, reg) != reg:
            raise ValueError(f"Conflicting versions of {reg.nct}")
        publications[pmid] = classify(pmid, accession, reg.nct, kinds[0])
    return Snapshot(publications=publications, registrations=registrations)


def pinned(pmids: set[str]) -> Snapshot:
    raw = SOURCE.read_bytes()
    lock = json.loads(LOCK.read_text())
    if not isinstance(lock, dict) or sha256(raw).hexdigest() != lock.get("sha256"):
        raise ValueError("Registry snapshot changed")
    snapshot = Snapshot.model_validate_json(raw)
    if set(snapshot.publications) != pmids or set(snapshot.registrations) != {
        link.nct for link in snapshot.publications.values() if link.nct
    }:
        raise ValueError("Registry coverage differs from publication library")
    for pmid, link in snapshot.publications.items():
        if link != classify(pmid, link.accession, link.nct, link.reference_type):
            raise ValueError(f"Incorrect link classification for {pmid}")
    if any(k != v.nct for k, v in snapshot.registrations.items()):
        raise ValueError("Registry identity mismatch")
    return snapshot


def fetch(client: httpx.Client, pmids: set[str]) -> dict:
    responses = {}
    ordered = sorted(pmids)
    for i, pmid in enumerate(ordered):
        if i:
            time.sleep(1.0)
        response = client.get(
            API,
            params={
                "query.term": f"AREA[ReferencePMID]{pmid}",
                "fields": FIELDS,
                "countTotal": "true",
            },
        )
        responses[pmid] = response.raise_for_status().json()
    return responses


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--cached", action="store_true")
    parser.add_argument(
        "--candidate", action="store_true", help="Write only to ignored data/generated"
    )
    args = parser.parse_args()
    accessions = pubmed_accessions()
    if args.cached and args.candidate:
        parser.error("Use fresh registry data to prepare a candidate")
    if args.cached:
        batch = json.loads(CACHE.read_text())
    else:
        with httpx.Client(timeout=30, transport=httpx.HTTPTransport(retries=2)) as client:
            batch = fetch(client, set(accessions))
    snapshot = reconcile(accessions, batch)
    if args.candidate:
        path = Path("data/generated/registry.json")
        path.parent.mkdir(exist_ok=True, parents=True)
        path.write_text(snapshot.model_dump_json(indent=2) + "\n")
        path.with_name("registry-lock.json").write_text(
            json.dumps(
                {
                    "sha256": sha256(path.read_bytes()).hexdigest(),
                    "retrieved": datetime.now(UTC).date().isoformat(),
                },
                indent=2,
            )
            + "\n"
        )
        print(f"Review {path} and its lock before any manual update.")
    elif snapshot != pinned(set(accessions)):
        raise ValueError("Registry snapshot differs. Review a --candidate before updating.")
    if not args.cached and not args.candidate:
        CACHE.parent.mkdir(exist_ok=True, parents=True)
        tmp = CACHE.with_suffix(".tmp")
        tmp.write_text(json.dumps(batch, indent=2))
        tmp.replace(CACHE)
    for pmid, link in snapshot.publications.items():
        print(pmid, link.relationship, link.nct or "—", link.reference_type or "—")


if __name__ == "__main__":
    main()
