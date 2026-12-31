"""Retrieve cited trial findings from a closed vocabulary. No generated completions."""

import re
from typing import Literal

from pydantic import Field

from . import passages, phases, registry
from .evidence import Evidence, Record, Study
from .search import ADVICE, ALIASES, DOI, NCT, PMID, normalize


class Question(Record):
    question: str = Field(min_length=1, max_length=250)
    phase: phases.Phase | Literal["all"] = "all"


class Finding(Record):
    pmid: str
    doi: str
    label: str
    phase: phases.Phase
    population: str
    duration: str
    topic: passages.Topic
    statement: str
    limitation: str
    excerpt: passages.Excerpt
    results_sha256: str


class Answer(Record):
    status: Literal["evidence", "clarify", "out_of_scope", "no_evidence", "missing"]
    findings: list[Finding] = Field(default_factory=list)
    missing_pmids: list[str] = Field(default_factory=list)


RESTRICTED = re.compile(
    r"\b(i|my|me|mine|myself|you|your|we|our|patient|diagnos\w*|predict\w*|"
    r"taper\w*|start|stop|switch|take|taking|recommend\w*|best|better|superior|rank\w*|"
    r"safest|most effective|effective treatment|what to use|mg|medication advice|"
    r"eu|meu|minha|paciente|tomar|tomo|parar|trocar|melhor\w*|mais eficaz|recomend\w*)\b"
)
# Remove only known question scaffolding. Unknown modifiers must not disappear.
FRAME = set(
    """a an the and of on in at for by about with versus vs to from did was were what which
    how report reported find found change changed changes score scores total rate rates
    study studies trial trials outcome outcomes result results evidence show showed mean
    et al bipolar phase placebo point points percentage disorder
    o um uma as os e ao aos no na nos nas do da de para em com que quais qual como
    foi foram estudo estudos resultado resultados fase transtorno
    pontos taxa taxas mudanca variacao media escore mostrou mostraram""".split()  # noqa: SIM905
)
TOPICS = {
    "ymrs": "ymrs",
    "madrs": "madrs",
    "response": "response",
    "resposta": "response",
    "intervention": "intervention",
    "intervencao": "intervention",
    "recurrence": "recurrence",
    "relapse": "recurrence",
}
TIME = {
    "day21": {"mania"},
    "week3": {"mania"},
    "week6": {"24170180", "26541814"},
    "week8": {"20122369"},
}


def keywords(text: str) -> set[str]:
    text = re.sub(r"\byoung mania rating scale\b", "ymrs", text)
    text = re.sub(r"\b(?:hazard ratios?|razao de riscos)\b", "hr", text)
    text = re.sub(
        r"\b(?:time to|tempo ate(?: a)?|median time to) (intervention|recurrence|relapse|recorrencia|intervencao)\b",
        r"\1",
        text,
    )
    text = re.sub(
        r"\b(?:at )?(?:week|semana)\s*(\d+)\b|\b(\d+) (?:weeks|semanas)\b", r"week\1\2", text
    )
    text = re.sub(r"\b(?:day|dia)\s*(\d+)\b|\b(\d+) (?:days|dias)\b", r"day\1\2", text)
    text = re.sub(r"\bpmid\s*:?\s*(\d+)\b", r"\1", text)
    text = re.sub(r"\bembolden i\b", "embolden", text)
    text = re.sub(r"\btrial 144\b", "22054050", text)
    return {ALIASES.get(w, w) for w in re.findall(r"[a-z0-9]+", text) if w not in FRAME}


def mania_statement(study: Study, topic: passages.Topic) -> str:
    response = topic == "response"
    label = "Reported response at day 21" if response else "Mean change in YMRS points at day 21"
    values = []
    for arm in study.arms:
        value = arm.response_pct if response else arm.ymrs_change
        display = "not reported" if value is None else f"{value:.1f}" + ("%" if response else "")
        values.append(f"{arm.drug} {display}")
    return label + " · " + ", ".join(values) + "."


def answer(request: Question, evidence: Evidence) -> Answer:
    text = normalize(request.question).strip().rstrip("?").strip()
    if ADVICE.search(text) or RESTRICTED.search(text.replace("embolden i", "embolden")):
        return Answer(status="out_of_scope")
    library = phases.library(evidence)
    if match := DOI.fullmatch(text):
        words = {s.pmid for s in library.studies if s.doi.casefold() == match[1]}
    elif match := PMID.fullmatch(text):
        words = {match[1]}
    elif match := NCT.fullmatch(text):
        links = registry.pinned({s.pmid for s in library.studies}).publications
        words = {
            p
            for p, link in links.items()
            if link.relationship == "direct" and link.nct == match[1].upper()
        }
    elif re.search(r"[^a-z0-9\s,.?!:-]", text):
        return Answer(status="no_evidence")
    else:
        words = keywords(text)
    if not words:
        return Answer(status="no_evidence")
    if request.phase != "all":
        words.add(request.phase)
    corpus = passages.load()
    mania = {s.pmid: s for s in evidence.studies}
    candidates = []
    for entry in library.studies:
        identifiers = {entry.pmid, entry.phase, entry.label.split()[0].lower()}
        if entry.phase != "maintenance":
            identifiers.update({"acute", "aguda", "agudo"})
        drugs = {name.lower() for name in entry.drugs}
        identifiers.update(key for key, values in TIME.items() if values & identifiers)
        if entry.pmid == "20122369":
            identifiers.add("embolden")
        if entry.metric_type == "hazard_ratio":
            identifiers.add("hr")

        # Every constraint must apply to one endpoint in one paper.
        for topic, excerpt in corpus[entry.pmid].excerpts.items():
            supported = identifiers | drugs | {key for key, val in TOPICS.items() if val == topic}
            if words <= supported:
                candidates.append((entry, topic, excerpt))
    if not candidates:
        return Answer(status="no_evidence")
    if len({entry.phase for entry, _, _ in candidates}) > 1:
        return Answer(status="clarify")
    findings = []
    missing = set()
    for entry, topic, excerpt in candidates:
        if entry.pmid in mania:
            study = mania[entry.pmid]
            if any(
                arm.drug.lower() in words
                and (arm.response_pct if topic == "response" else arm.ymrs_change) is None
                for arm in study.arms
            ):
                missing.add(entry.pmid)
                continue
            statement = mania_statement(study, topic)
        else:
            statement = entry.result
        findings.append(
            Finding(
                pmid=entry.pmid,
                doi=entry.doi,
                label=f"{entry.label} ({entry.year})",
                phase=entry.phase,
                population=entry.population,
                duration=entry.duration,
                topic=topic,
                statement=statement,
                limitation=entry.limitations.split(" A 2014 correction")[0],
                excerpt=excerpt,
                results_sha256=corpus[entry.pmid].results_sha256,
            )
        )
    return Answer(
        status="evidence" if findings else "missing",
        findings=findings,
        missing_pmids=sorted(missing),
    )
