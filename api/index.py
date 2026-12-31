"""Vercel serverless ASGI entrypoint serving the cryptographically locked snapshot."""

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "src"))
os.chdir(ROOT)
os.environ["NEUROPOLAR_SNAPSHOT_MODE"] = "locked"

from neuropolar.api import app

__all__ = ["app"]
