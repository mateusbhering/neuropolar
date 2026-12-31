"""Descriptive day-21 contrasts and a separate helper for verified binary counts."""

import argparse
import json
import math
from dataclasses import dataclass
from pathlib import Path

from .evidence import Evidence
from .phases import Library
from .pubmed import check_lock

REPORT = Path("reports/contrasts.json")


@dataclass(frozen=True)
class BinaryContrast:
    """Risks and differences use fractions. The ratio has no units."""

    risk_difference: float
    risk_difference_ci95: tuple[float, float]
    risk_ratio: float | None
    risk_ratio_ci95: tuple[float, float] | None
    sparse: bool


def compare_counts(
    *, events: int, analyzed: int, control_events: int, control_analyzed: int
) -> BinaryContrast:
    """Compare two independent arms with verified integer events and analysis totals.

    Uses Newcombe's hybrid Wilson method for the signed absolute difference.
    Withhold the approximate Katz log interval if any cell has fewer than five
    observations. A zero control risk leaves the ratio undefined. Never infer
    these inputs from rounded percentages or substitute randomized totals.
    """
    for count, total in ((events, analyzed), (control_events, control_analyzed)):
        if type(count) is not int or type(total) is not int:
            raise TypeError("Events and analysis totals must be integers")
        if total <= 0 or not 0 <= count <= total:
            raise ValueError("Require positive totals and events between zero and the total")

    from scipy.stats import binomtest
    from scipy.stats.contingency import relative_risk

    p = events / analyzed
    q = control_events / control_analyzed
    left = binomtest(events, analyzed).proportion_ci(method="wilson", confidence_level=0.95)
    right = binomtest(control_events, control_analyzed).proportion_ci(
        method="wilson", confidence_level=0.95
    )
    difference = p - q
    interval = (
        max(-1.0, difference - math.hypot(p - left.low, right.high - q)),
        min(1.0, difference + math.hypot(left.high - p, q - right.low)),
    )
    sparse = min(events, analyzed - events, control_events, control_analyzed - control_events) < 5
    ratio_interval = None
    if not sparse:
        risk = relative_risk(events, analyzed, control_events, control_analyzed)
        ci = risk.confidence_interval(confidence_level=0.95)
        ratio_interval = float(ci.low), float(ci.high)
    return BinaryContrast(
        risk_difference=difference,
        risk_difference_ci95=interval,
        risk_ratio=(events * control_analyzed) / (control_events * analyzed)
        if control_events
        else None,
        risk_ratio_ci95=ratio_interval,
        sparse=sparse,
    )


def _difference(value: float | None, control: float | None) -> float | None:
    return None if value is None or control is None else round(value - control, 6)


def _direction(difference: float | None) -> str | None:
    if difference is None:
        return None
    if difference == 0:
        return "equal"
    return "higher" if difference > 0 else "lower"


def describe(revision: str, evidence: Evidence) -> dict:
    """Calculate within-study point contrasts only, ignoring randomized totals."""
    rows = []
    for study in evidence.studies:
        control = next(arm for arm in study.arms if arm.drug.casefold() == "placebo")
        for arm in study.arms:
            if arm is control:
                continue
            response = _difference(arm.response_pct, control.response_pct)
            score = _difference(arm.ymrs_change, control.ymrs_change)
            ratio = None
            if arm.response_pct is not None and control.response_pct:
                ratio = round(arm.response_pct / control.response_pct, 3)
            rows.append(
                {
                    "pmid": study.pmid,
                    "doi": study.doi,
                    "source_url": f"https://pubmed.ncbi.nlm.nih.gov/{study.pmid}/",
                    "day": study.day,
                    "drug": arm.drug,
                    "response_pct": arm.response_pct,
                    "placebo_response_pct": control.response_pct,
                    "response_difference_pp": response,
                    "response_ratio": ratio,
                    "response_direction": _direction(response),
                    "ymrs_change": arm.ymrs_change,
                    "placebo_ymrs_change": control.ymrs_change,
                    "ymrs_difference_points": score,
                    "ymrs_direction": _direction(score),
                }
            )
    return {
        "revision": revision,
        "method": (
            "Active arm minus its own placebo in percentage points or YMRS points. "
            "Response ratio divides the two reported percentages. "
            "Lower YMRS change means a larger score reduction."
        ),
        "limitations": (
            "Rounded abstract values only. Exact response counts, thresholds and "
            "uncertainty estimates are unavailable here. No pooling or ranking. "
            "Clinical and statistical review pending."
        ),
        "contrasts": sorted(rows, key=lambda row: (row["pmid"], row["drug"])),
    }


def describe_phases(revision: str, data: Library) -> dict:
    """Build structured within-study placebo contrasts for depression and maintenance trials."""
    studies = []
    for entry in data.studies:
        if entry.phase == "mania":
            continue
        control = next(arm for arm in entry.arms if arm.drug.casefold() == "placebo")
        contrasts = []
        for arm in entry.arms:
            if arm is control:
                continue
            if entry.metric_type == "madrs_change":
                diff = _difference(arm.value, control.value)
                contrasts.append(
                    {
                        "label": arm.label,
                        "drug": arm.drug,
                        "value": arm.value,
                        "placebo_value": control.value,
                        "difference": diff,
                        "ci_low": None,
                        "ci_high": None,
                        "secondary_pct": None,
                        "placebo_secondary_pct": None,
                        "secondary_difference_pp": None,
                    }
                )
            elif entry.metric_type == "madrs_lsmd":
                contrasts.append(
                    {
                        "label": arm.label,
                        "drug": arm.drug,
                        "value": arm.value,
                        "placebo_value": 0.0,
                        "difference": arm.value,
                        "ci_low": arm.ci_low,
                        "ci_high": arm.ci_high,
                        "secondary_pct": None,
                        "placebo_secondary_pct": None,
                        "secondary_difference_pp": None,
                    }
                )
            elif entry.metric_type == "median_days":
                diff = _difference(arm.value, control.value)
                sec_diff = _difference(arm.secondary_pct, control.secondary_pct)
                contrasts.append(
                    {
                        "label": arm.label,
                        "drug": arm.drug,
                        "value": arm.value,
                        "placebo_value": control.value,
                        "difference": diff,
                        "ci_low": None,
                        "ci_high": None,
                        "secondary_pct": arm.secondary_pct,
                        "placebo_secondary_pct": control.secondary_pct,
                        "secondary_difference_pp": sec_diff,
                    }
                )
            elif entry.metric_type == "hazard_ratio":
                contrasts.append(
                    {
                        "label": arm.label,
                        "drug": arm.drug,
                        "value": arm.value,
                        "placebo_value": 1.0,
                        "difference": None,
                        "ci_low": arm.ci_low,
                        "ci_high": arm.ci_high,
                        "secondary_pct": None,
                        "placebo_secondary_pct": None,
                        "secondary_difference_pp": None,
                    }
                )
        studies.append(
            {
                **entry.model_dump(),
                "contrasts": contrasts,
            }
        )
    return {
        "revision": revision,
        "limitations": (
            "Abstract estimates only. Compare active arms only against each study's own placebo. "
            "Do not pool across phases, scales or trial designs. Human clinical and statistical review pending."
        ),
        "studies": studies,
    }


def report() -> dict:
    return describe(*check_lock())


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--write", action="store_true", help=f"Update {REPORT} instead of stdout")
    args = parser.parse_args()
    output = json.dumps(report(), indent=2, allow_nan=False)
    if args.write:
        REPORT.write_text(output + "\n", encoding="utf-8")
    else:
        print(output)


if __name__ == "__main__":
    main()
