"""Keep display-only safety notes attached to the publication used for extraction."""

import json
import re
from pathlib import Path

import pytest

from neuropolar import phases, pubmed

NOTES = json.loads(Path("web/src/safety.json").read_text())


def test_safety_notes_cover_each_publication():
    studies = phases.library(pubmed.check_lock()[1]).studies
    assert {s.pmid: s.doi for s in studies} == {k: v["doi"] for k, v in NOTES.items()}
    for study in studies:
        note = NOTES[study.pmid]["note"]
        assert len(note.strip()) > 0
        if study.pmid == "22054050":
            assert "Table 7" in note and "Figure 2" in note and "%" not in note
        elif study.pmid != "24170180":
            assert "%" not in note


def test_abstract_safety_transcription():
    if not (pubmed.CACHE.exists() and phases.CACHE.exists()):
        pytest.skip("Run make ingest to populate both PubMed caches")
    results = pubmed.abstract_sections(pubmed.CACHE.read_bytes(), pubmed.check_lock()[1].studies)
    results.update(
        pubmed.abstract_sections(phases.CACHE.read_bytes(), phases.phase_snapshot()[1].studies)
    )
    for pmid, terms in {
        "15669897": ["somnolence", "weight gain", "tremor", "insomnia"],
        "18835043": ["akathisia", "tremor"],
        "20122369": ["somnolence", "dry mouth", "dizziness", "nausea"],
        "14628976": ["headache"],
    }.items():
        for term in terms:
            assert term in results[pmid][1].lower() and term in NOTES[pmid]["note"].lower()
    discontinuations = next(
        part for part in results["24170180"][1].split(". ") if "discontinuation" in part.lower()
    )
    assert "adverse events" in discontinuations
    for text in (discontinuations, NOTES["24170180"]["note"]):
        assert re.findall(r"\d+\.\d+%", text) == ["6.6%", "5.9%", "6.5%"]
