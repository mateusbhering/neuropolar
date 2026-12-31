"""Build a small, reproducible Delta snapshot from the curated trial document."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
from pathlib import Path
from typing import TYPE_CHECKING

if TYPE_CHECKING:
    from pyspark.sql import DataFrame, SparkSession

STUDIES = """
    studies ARRAY<STRUCT<
        pmid: STRING, doi: STRING, title: STRING, label: STRING, year: INT, population: STRING,
        outcome: STRING, day: INT, notes: STRING, arms: ARRAY<STRUCT<
            drug: STRING, randomized: INT, response_pct: DOUBLE, ymrs_change: DOUBLE
        >>
    >>
"""


def validate_snapshot(raw: str) -> None:
    """Check the fixed pilot contract before Spark can silently coerce missing values."""
    doc = json.loads(raw)
    studies = doc.get("studies") if isinstance(doc, dict) else None
    if not isinstance(studies, list) or not studies:
        raise ValueError("Expected a nonempty studies array")
    seen = set()
    for study in studies:
        if not isinstance(study, dict):
            raise TypeError("Expected a study object")
        for key in ("pmid", "doi", "title", "label", "population", "outcome", "notes"):
            if not isinstance(study.get(key), str) or not study[key].strip():
                raise ValueError(f"Missing study text: {key}")
        pmid = study["pmid"]
        if not re.fullmatch(r"[1-9][0-9]*", pmid) or pmid in seen:
            raise ValueError(f"Invalid or duplicate PMID: {pmid}")
        seen.add(pmid)
        if type(study.get("day")) is not int or study["day"] != 21:
            raise ValueError(f"PMID {pmid}: expected day 21")
        if type(study.get("year")) is not int or not 1000 <= study["year"] <= 9999:
            raise ValueError(f"PMID {pmid}: invalid year")
        arms = study.get("arms")
        if not isinstance(arms, list) or len(arms) < 2:
            raise ValueError(f"PMID {pmid}: at least two arms required")
        drugs = set()
        for arm in arms:
            if not isinstance(arm, dict) or not isinstance(arm.get("drug"), str):
                raise TypeError(f"PMID {pmid}: expected a drug name")
            drug = arm["drug"].strip().casefold()
            if not drug or drug in drugs:
                raise ValueError(f"PMID {pmid}: empty or duplicate arm")
            if arm["drug"] != arm["drug"].strip():
                raise ValueError(f"PMID {pmid}: remove surrounding whitespace in drug name")
            drugs.add(drug)
            for field in ("randomized", "response_pct", "ymrs_change"):
                if field not in arm:
                    raise ValueError(f"PMID {pmid}: missing {field}, use null if unknown")
                value = arm[field]
                if value is None:
                    continue
                if type(value) not in (int, float) or not math.isfinite(value):
                    raise ValueError(f"PMID {pmid}: invalid {field}")
                if field == "randomized" and (type(value) is not int or not 0 < value < 2**31):
                    raise ValueError(f"PMID {pmid}: invalid randomized count")
                if field == "response_pct" and not 0 <= value <= 100:
                    raise ValueError(f"PMID {pmid}: response_pct outside [0, 100]")
        if "placebo" not in drugs:
            raise ValueError(f"PMID {pmid}: missing placebo arm")


def arm_rows(bronze: DataFrame) -> DataFrame:
    from pyspark.sql import functions as f

    doc = f.from_json("raw_json", STUDIES, {"mode": "FAILFAST"})
    studies = bronze.select("source_sha256", f.explode(doc.studies).alias("study"))
    arms = studies.select("source_sha256", "study.*", f.explode("study.arms").alias("arm")).drop(
        "arms"
    )
    return (
        arms.select("*", "arm.*")
        .drop("arm")
        .withColumn(
            "source_url", f.concat(f.lit("https://pubmed.ncbi.nlm.nih.gov/"), "pmid", f.lit("/"))
        )
    )


def placebo_contrasts(silver: DataFrame) -> DataFrame:
    """Descriptive differences only. Do not infer counts or treatment rankings."""
    from pyspark.sql import functions as f

    keys = ["source_sha256", "pmid", "day"]
    is_placebo = f.lower("drug") == "placebo"
    controls = silver.filter(is_placebo).select(
        *keys, f.col("response_pct").alias("placebo_response_pct")
    )
    return (
        silver.filter(~is_placebo)
        .join(controls, keys)
        .select(
            *keys,
            "doi",
            "source_url",
            "label",
            "population",
            "notes",
            "drug",
            f.col("outcome").alias("primary_outcome"),
            "response_pct",
            "placebo_response_pct",
            f.round(f.col("response_pct") - f.col("placebo_response_pct"), 6).alias(
                "response_difference_pp"
            ),
        )
    )


def build(
    spark: SparkSession, source: Path, *, output: Path | None = None, namespace: str | None = None
) -> DataFrame:
    """Overwrite three local Delta paths or three managed Unity Catalog tables."""
    if (output is None) == (namespace is None):
        raise ValueError("Choose exactly one local output or catalog.schema namespace")
    if namespace is not None and not re.fullmatch(r"[a-zA-Z_]\w*\.[a-zA-Z_]\w*", namespace):
        raise ValueError("Expected a simple catalog.schema namespace")
    # One immutable payload for all stages, even if the input file changes during this run.
    payload = source.read_bytes()
    raw = payload.decode("utf-8")
    validate_snapshot(raw)
    digest = hashlib.sha256(payload).hexdigest()

    def publish(frame: DataFrame, name: str) -> DataFrame:
        writer = frame.write.format("delta").mode("overwrite")
        if output is not None:
            path = str(output.resolve() / name)
            writer.save(path)
            return spark.read.format("delta").load(path)
        table = f"{namespace}.neuropolar_{name}"
        writer.saveAsTable(table)
        return spark.table(table)

    from pyspark.sql import functions as f

    document = spark.range(1).select(
        f.lit(digest).alias("source_sha256"), f.lit(raw).alias("raw_json")
    )
    bronze = publish(document, "bronze_source")
    silver = publish(arm_rows(bronze), "silver_arms")
    return publish(placebo_contrasts(silver), "gold_vs_placebo")


def local_session() -> SparkSession:
    from delta import configure_spark_with_delta_pip
    from pyspark.sql import SparkSession

    builder = (
        SparkSession.builder.master("local[2]")
        .appName("NeuroPolar")
        .config("spark.driver.host", "127.0.0.1")
        .config("spark.driver.bindAddress", "127.0.0.1")
        .config("spark.ui.enabled", "false")
        .config("spark.sql.shuffle.partitions", "2")
        .config("spark.databricks.delta.snapshotPartitions", "2")
        .config("spark.sql.extensions", "io.delta.sql.DeltaSparkSessionExtension")
        .config(
            "spark.sql.catalog.spark_catalog", "org.apache.spark.sql.delta.catalog.DeltaCatalog"
        )
    )
    return configure_spark_with_delta_pip(builder).getOrCreate()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=Path("data/curated/evidence.json"))
    parser.add_argument("--output", type=Path, default=Path(".local/lakehouse"))
    args = parser.parse_args()
    spark = local_session()
    try:
        gold = build(spark, args.source, output=args.output)
        gold.orderBy("pmid", "drug").select(
            "pmid", "day", "drug", "response_pct", "placebo_response_pct", "response_difference_pp"
        ).show(truncate=False)
    finally:
        spark.stop()


if __name__ == "__main__":
    main()
