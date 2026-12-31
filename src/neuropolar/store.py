"""Serve a verified pilot revision from local PostgreSQL."""

import os
from collections import Counter
from pathlib import Path

import psycopg
from psycopg.types.json import Jsonb

from .evidence import Evidence
from .pubmed import check_lock


def connect():
    env = {}
    if Path(".env").is_file():
        env.update(
            line.split("=", 1) for line in Path(".env").read_text().splitlines() if "=" in line
        )
    env.update(os.environ)
    return psycopg.connect(
        host=env.get("NEUROPOLAR_DB_HOST", "127.0.0.1"),
        port=int(env.get("NEUROPOLAR_DB_PORT", 55437)),
        dbname="neuropolar",
        user="neuropolar",
        password=env["NEUROPOLAR_DB_PASSWORD"],
        connect_timeout=4,
    )


def verify_layers(revision: str, evidence: Evidence, silver: list[dict], gold: list[dict]):
    """Independently reproduce the contrasts and reject drift, including missing values."""
    expected_arms, expected_contrasts = [], []
    for study in evidence.studies:
        control = next(a.response_pct for a in study.arms if a.drug.casefold() == "placebo")
        for arm in study.arms:
            key = (revision, study.pmid, study.day, arm.drug, arm.response_pct)
            expected_arms.append((*key, arm.randomized, arm.ymrs_change))
            if arm.drug.casefold() != "placebo":
                diff = (
                    None
                    if control is None or arm.response_pct is None
                    else round(arm.response_pct - control, 6)
                )
                expected_contrasts.append((*key, control, diff))

    def rows(data, fields):
        return Counter(
            tuple(row[f] for f in ("source_sha256", "pmid", "day", "drug", "response_pct", *fields))
            for row in data
        )

    if rows(silver, ("randomized", "ymrs_change")) != Counter(expected_arms):
        raise ValueError("Silver arm data differ from the locked source")
    if rows(gold, ("placebo_response_pct", "response_difference_pp")) != Counter(
        expected_contrasts
    ):
        raise ValueError("Gold contrasts differ from independent calculation")


def load():
    from .lakehouse import local_session

    revision, evidence = check_lock()
    spark = local_session()
    try:

        def read(name):
            path = Path(".local/lakehouse", name).resolve()
            return [r.asDict() for r in spark.read.format("delta").load(str(path)).collect()]

        silver = read("silver_arms")
        gold = read("gold_vs_placebo")
        verify_layers(revision, evidence, silver, gold)
    finally:
        spark.stop()
    with connect() as db:
        db.execute("CREATE EXTENSION IF NOT EXISTS vector")
        db.execute("CREATE SCHEMA IF NOT EXISTS research")
        db.execute("""CREATE TABLE IF NOT EXISTS research.snapshots (
          revision text PRIMARY KEY, imported_at timestamptz NOT NULL DEFAULT now(),
          evidence jsonb NOT NULL, contrasts jsonb NOT NULL)""")
        contrasts = [
            {
                k: row[k]
                for k in (
                    "pmid",
                    "drug",
                    "day",
                    "response_pct",
                    "placebo_response_pct",
                    "response_difference_pp",
                )
            }
            for row in sorted(gold, key=lambda r: (r["pmid"], r["drug"]))
        ]
        db.execute(
            """INSERT INTO research.snapshots(revision,evidence,contrasts) VALUES (%s,%s,%s)
            ON CONFLICT (revision) DO NOTHING""",
            (revision, Jsonb(evidence.model_dump()), Jsonb(contrasts)),
        )
        if db.execute(
            "SELECT evidence, contrasts FROM research.snapshots WHERE revision=%s", (revision,)
        ).fetchone() != (evidence.model_dump(), contrasts):
            raise ValueError("Existing snapshot differs. Inspect the database before continuing.")
    print(f"Reconciled {len(silver)} arms and {len(gold)} contrasts. Revision {revision[:12]}")


def read_snapshot():
    revision, locked = check_lock()
    with connect() as db:
        row = db.execute(
            "SELECT evidence, contrasts FROM research.snapshots WHERE revision=%s", (revision,)
        ).fetchone()
    if row is None or row[0] != locked.model_dump():
        raise ValueError("Database does not match the curated revision")
    return revision, locked, row[1]


if __name__ == "__main__":
    load()
