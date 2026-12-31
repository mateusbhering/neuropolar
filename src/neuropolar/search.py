"""Local retrieval over cited records. No completion, user history or external requests."""

import re
import unicodedata
from typing import Literal

from pydantic import Field

from . import registry
from .evidence import Record
from .phases import Entry, Library, Phase


class Search(Record):
    query: str = Field(default="", max_length=250)
    phase: Phase | Literal["all"] = "all"


class Results(Record):
    items: list[Entry]
    total: int
    status: Literal["browse", "matched", "no_match", "out_of_scope"]


# A convenience boundary for personal treatment requests, not a clinical classifier.
ADVICE = re.compile(
    r"\b(dosage|dose[s]?|dosing|prescri\w*|how much|should i|can i take|for me|my (?:medication|symptoms)|"
    r"devo|posso tomar|pra mim|para mim|quantos? mg|posologia|melhor remedio)\b|\d\s*mg\b"
)
NCT = re.compile(r"(?:https?://clinicaltrials\.gov/study/)?(nct[0-9]{8})/?")
PMID = re.compile(r"(?:pmid\s*:?\s*|https?://pubmed\.ncbi\.nlm\.nih\.gov/)?(\d{5,9})/?")
DOI = re.compile(r"(?:doi\s*:?\s*|https?://(?:dx\.)?doi\.org/)?(10\.\d{4,9}/\S+)")
ALIASES = {
    "litio": "lithium",
    "quetiapina": "quetiapine",
    "lamotrigina": "lamotrigine",
    "aripiprazol": "aripiprazole",
    "lurasidona": "lurasidone",
    "valproato": "divalproex",
    "valproate": "divalproex",
    "divalproato": "divalproex",
    "olanzapina": "olanzapine",
    "carbamazepina": "carbamazepine",
    "cariprazina": "cariprazine",
    "depressao": "depression",
    "manutencao": "maintenance",
    "recorrencia": "recurrence",
    "recaida": "relapse",
    "recidiva": "relapse",
    "manic": "mania",
    "depressive": "depression",
    "studies": "study",
    "trials": "trial",
}
SKIP = frozenset(
    [
        "a",
        "an",
        "and",
        "as",
        "at",
        "by",
        "for",
        "in",
        "of",
        "or",
        "on",
        "the",
        "to",
        "vs",
        "versus",
        "et",
        "al",
        "e",
        "com",
        "de",
        "do",
        "da",
        "no",
        "na",
    ]
)


def normalize(text: str) -> str:
    return "".join(
        c for c in unicodedata.normalize("NFKD", text.casefold()) if not unicodedata.combining(c)
    )


def terms(text: str) -> list[str]:
    words = re.findall(r"[a-z0-9]+", normalize(text))
    return [ALIASES.get(w, w) for w in words if w not in SKIP]


def description(s: Entry) -> str:
    return " ".join(
        [
            s.label,
            str(s.year),
            s.phase,
            *s.drugs,
            s.title,
            s.duration,
            s.outcome,
            s.population,
            s.result,
            s.locator,
        ]
    )


def rank(entries: list[Entry], query: str) -> list[Entry]:
    # Identifiers never fall through to lexical matches on a partial number.
    if match := PMID.fullmatch(query):
        return [s for s in entries if s.pmid == match[1]]
    if match := DOI.fullmatch(query):
        return [s for s in entries if s.doi.casefold() == match[1]]
    words = set(terms(query))
    if not words:
        return []
    # Exact surname takes priority over incidental mentions such as "Young Mania Rating Scale".
    by_author = [s for s in entries if set(terms(s.label)) == words]
    if by_author:
        return by_author
    requested_phases = words & {"mania", "depression", "maintenance"}
    if requested_phases:
        entries = [s for s in entries if requested_phases == {s.phase}]
    # Require all keywords. In particular two drugs must occur in the same record.
    candidates = [s for s in entries if words.issubset(terms(description(s)))]
    if len(candidates) < 2:
        return candidates
    try:
        from sklearn.feature_extraction.text import TfidfVectorizer

        vectorizer = TfidfVectorizer(analyzer=terms)
        matrix = vectorizer.fit_transform([description(s) for s in candidates])
        scores = (matrix @ vectorizer.transform([query]).T).toarray().ravel()
    except ImportError:
        import math
        from collections import Counter

        docs = [Counter(terms(description(s))) for s in candidates]
        n = len(docs)
        df = Counter(tok for doc in docs for tok in doc)
        q_tokens = Counter(terms(query))

        def tfidf(counter: Counter[str]) -> dict[str, float]:
            return {
                tok: count * (math.log((1 + n) / (1 + df.get(tok, 0))) + 1.0)
                for tok, count in counter.items()
            }

        qv = tfidf(q_tokens)
        qnorm = math.hypot(*qv.values()) or 1.0
        scores = []
        for doc in docs:
            dv = tfidf(doc)
            dnorm = math.hypot(*dv.values()) or 1.0
            scores.append(sum(qv[k] * dv.get(k, 0.0) for k in qv) / (qnorm * dnorm))
    return [
        entry
        for score, entry in sorted(
            zip(scores, candidates, strict=True),
            key=lambda pair: (-pair[0], -pair[1].year, pair[1].pmid),
        )
    ]


def search(request: Search, data: Library) -> Results:
    query = normalize(request.query.strip())
    if ADVICE.search(query):
        return Results(items=[], total=0, status="out_of_scope")
    selected = [s for s in data.studies if request.phase == "all" or s.phase == request.phase]
    if not query:
        return Results(items=selected, total=len(selected), status="browse")
    if match := NCT.fullmatch(query):
        links = registry.pinned({s.pmid for s in data.studies}).publications
        matches = [s for s in selected if links[s.pmid].nct == match[1].upper()]
    else:
        matches = rank(selected, query)
    return Results(items=matches, total=len(matches), status="matched" if matches else "no_match")
