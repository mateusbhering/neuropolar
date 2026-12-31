# Databricks notebook source
# MAGIC %md
# MAGIC # NeuroPolar · day 21 evidence snapshot
# MAGIC Use serverless compute and the built-in Spark session. Upload the module and JSON
# MAGIC as workspace files as described in docs/lakehouse.md. Confirm the destination
# MAGIC before running. Each run replaces all three NeuroPolar tables in that schema.

# COMMAND ----------

import hashlib
import json
import sys
from pathlib import Path

# Databricks supplies dbutils, spark and display at runtime.
dbutils.widgets.text("project_root", "", "Absolute workspace folder")  # noqa: F821
dbutils.widgets.text("namespace", "workspace.default", "Catalog and schema")  # noqa: F821

# COMMAND ----------

root = Path(dbutils.widgets.get("project_root").strip())  # noqa: F821
namespace = dbutils.widgets.get("namespace").strip()  # noqa: F821
if not root.is_relative_to("/Workspace") or ".." in root.parts:
    raise ValueError("Enter an absolute project folder under /Workspace")
sys.path.insert(0, str(root / "src" / "neuropolar"))
from lakehouse import build

curated = root / "data" / "curated"
source = curated / "evidence.json"
lock = json.loads((curated / "source-lock.json").read_text())
if hashlib.sha256(source.read_bytes()).hexdigest() != lock["curated_sha256"]:
    raise ValueError("Curated evidence differs from the source lock")
gold = build(spark, source, namespace=namespace)  # noqa: F821
display(gold.orderBy("pmid", "drug"))  # noqa: F821
