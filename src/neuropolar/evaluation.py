"""Offline acceptance set for retrieval, missingness and abstention. No clinical scoring."""

import json
from hashlib import sha256
from pathlib import Path

from . import assistant, passages, pubmed

CASES = Path("data/curated/research-evaluation.json")
REPORT = Path("reports/retrieval.json")


def evaluate() -> dict:
    raw = CASES.read_bytes()
    cases = json.loads(raw)
    _, evidence = pubmed.check_lock()
    corpus = passages.load()
    matched = abstain = withheld = retrieved = supported = 0
    failures = []
    for i, case in enumerate(cases, 1):
        query = assistant.Question(question=case["question"], phase=case.get("phase", "all"))
        reply = assistant.answer(query, evidence)
        expected = sorted(case.get("citations", []))
        actual = sorted(f"{f.pmid}/{f.topic}" for f in reply.findings)
        if case["expect"] != "evidence":
            abstain += 1
            withheld += not reply.findings
        if (
            reply.status == case["expect"]
            and actual == expected
            and reply.missing_pmids == sorted(case.get("missing", []))
        ):
            matched += 1
        else:
            failures.append(i)
        for finding in reply.findings:
            selection = corpus[finding.pmid]
            retrieved += 1
            supported += (
                selection.excerpts[finding.topic] == finding.excerpt
                and selection.results_sha256 == finding.results_sha256
            )
    return {
        "evaluation_sha256": sha256(raw).hexdigest(),
        "passages_sha256": sha256(passages.SOURCE.read_bytes()).hexdigest(),
        "cases": len(cases),
        "exact_status_and_citations": matched,
        "failed_rows": failures,
        "expected_abstentions": abstain,
        "withheld_findings": withheld,
        "returned_findings": retrieved,
        "matching_excerpt_bindings": supported,
        "limitations": "Handwritten regression cases. No independent clinical or generalization assessment.",
    }


if __name__ == "__main__":
    results = evaluate()
    print(json.dumps(results, indent=2))
    if (
        results["failed_rows"]
        or results["matching_excerpt_bindings"] != results["returned_findings"]
    ):
        raise SystemExit(1)
