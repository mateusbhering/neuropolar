"""Create local credentials once. Never overwrite an existing environment."""

import os
import secrets
from pathlib import Path

path = Path(".env")
if not path.exists():
    fd = os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    with os.fdopen(fd, "w") as stream:
        stream.write(f"NEUROPOLAR_DB_PASSWORD={secrets.token_hex(32)}\n")
