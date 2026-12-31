"""Typed, study-specific snapshots. Missing measures stay missing."""

from hashlib import sha256
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

SOURCE = Path("data/curated/evidence.json")
Text = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1)]


class Record(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)


class Arm(Record):
    drug: Text
    randomized: int | None = Field(gt=0)
    response_pct: float | None = Field(ge=0, le=100)
    ymrs_change: float | None


class Study(Record):
    pmid: str = Field(pattern=r"^[1-9][0-9]*$")
    doi: str = Field(pattern=r"^10\.\d{4,9}/\S+$")
    title: Text
    year: int = Field(ge=1900, le=2100)
    label: Text
    population: Text
    outcome: Text
    day: Literal[21]
    notes: Text
    arms: list[Arm] = Field(min_length=2)

    @model_validator(mode="after")
    def validate_arms(self):
        names = {a.drug.casefold() for a in self.arms}
        if len(names) != len(self.arms) or "placebo" not in names:
            raise ValueError("Each study needs distinct arms including placebo")
        return self


class Evidence(Record):
    studies: list[Study] = Field(min_length=1)

    @model_validator(mode="after")
    def unique_publications(self):
        for field in ("pmid", "doi"):
            if len({getattr(s, field).casefold() for s in self.studies}) != len(self.studies):
                raise ValueError(f"Duplicate {field}")
        return self


def snapshot(path: Path = SOURCE) -> tuple[str, Evidence]:
    raw = path.read_bytes()
    return sha256(raw).hexdigest(), Evidence.model_validate_json(raw)
