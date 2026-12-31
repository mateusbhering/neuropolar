"""Stage only the public evidence snapshot, lock, module and notebook in the user's workspace."""

import argparse
import hashlib
import json
import subprocess
from pathlib import Path

from neuropolar.pubmed import check_lock

FILES = [
    "data/curated/evidence.json",
    "data/curated/source-lock.json",
    "src/neuropolar/lakehouse.py",
    "databricks/build_evidence.py",
]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--profile", default="neuropolar")
    args = parser.parse_args()
    check_lock()

    def cli(*cmd):
        return subprocess.check_output(["databricks", *cmd, "--profile", args.profile])

    account = json.loads(cli("current-user", "me", "-o", "json"))["userName"]
    if not account or "/" in account or account in (".", ".."):
        raise ValueError("Unexpected workspace username")
    key = hashlib.sha256()
    for file in FILES:
        key.update(Path(file).read_bytes())
    relative = "NeuroPolar/" + key.hexdigest()[:16]
    root = f"/Users/{account}/{relative}"
    for file in FILES:
        folder = f"{root}/{Path(file).parent}"
        cli("workspace", "mkdirs", folder)
        notebook = file.startswith("databricks/")
        destination = f"{root}/{file}".removesuffix(".py") if notebook else f"{root}/{file}"
        options = (
            ["--format", "SOURCE", "--language", "PYTHON"] if notebook else ["--format", "RAW"]
        )
        existing = json.loads(cli("workspace", "list", folder, "-o", "json")) or []
        if not any(item["path"].removeprefix("/Workspace") == destination for item in existing):
            cli("workspace", "import", destination, "--file", file, *options)
        kind = "SOURCE" if notebook else "AUTO"
        result = cli("workspace", "export", destination, "--format", kind)
        expected = Path(file).read_bytes()
        if notebook:
            result, expected = result.rstrip(), expected.rstrip()
        if result != expected:
            raise ValueError(f"Workspace copy differs for {file}. No overwrite attempted.")
        print("Verified", file)
    print(f"Workspace home / {relative}. No jobs started.")


if __name__ == "__main__":
    main()
