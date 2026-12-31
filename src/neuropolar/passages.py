"""Short Results excerpts bound to the two existing PubMed source locks."""

import json
from hashlib import sha256
from pathlib import Path
from typing import Literal

from pydantic import Field, TypeAdapter

from . import phases, pubmed
from .evidence import Record, Text

SOURCE = Path("data/curated/passages.json")
LOCK = Path("data/curated/passages-lock.json")
Topic = Literal["ymrs", "response", "madrs", "intervention", "recurrence"]


class Excerpt(Record):
    start: int = Field(ge=0)
    text: Text


class Selection(Record):
    results_sha256: str = Field(pattern="^[0-9a-f]{64}$")
    excerpts: dict[Topic, Excerpt] = Field(min_length=1)


def load(*, verify_cache: bool = False) -> dict[str, Selection]:
    raw = SOURCE.read_bytes()
    lock = json.loads(LOCK.read_bytes())
    if not isinstance(lock, dict) or lock.get("sha256") != sha256(raw).hexdigest():
        raise ValueError("Excerpt file changed")
    selections = TypeAdapter(dict[str, Selection]).validate_json(raw)
    seen = set()
    for module, (digest, data) in (
        (pubmed, pubmed.check_lock()),
        (phases, phases.phase_snapshot()),
    ):
        records = pubmed.validate_lock(module.LOCK, digest, data.studies)
        if verify_cache:
            xml = module.CACHE.read_bytes()
            if module.verify(xml, data) != records:
                raise ValueError("Cached PubMed source changed")
            sections = pubmed.abstract_sections(xml, data.studies)
        for pmid, record in records.items():
            item = selections.get(pmid)
            if not item or pmid in seen or item.results_sha256 != record["abstract_results_sha256"]:
                raise ValueError(f"Unverified Results source for {pmid}")
            seen.add(pmid)
            if verify_cache:
                for excerpt in item.excerpts.values():
                    if not sections[pmid][1].startswith(excerpt.text, excerpt.start):
                        raise ValueError(f"Excerpt mismatch for PMID {pmid}")
    if seen != selections.keys():
        raise ValueError("Unexpected publication in excerpts")
    return selections


if __name__ == "__main__":
    corpus = load(verify_cache=True)
    print(
        f"Verified {sum(len(s.excerpts) for s in corpus.values())} excerpts in {len(corpus)} publications."
    )
