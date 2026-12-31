"""Write or verify the exact bytes of the static Pages package."""
import argparse
import hashlib
import json
from pathlib import Path

SITE = Path(__file__).resolve().parents[1] / "site"
MANIFEST = SITE / "asset-manifest.json"

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--check", action="store_true")
    args = p.parse_args()
    files = {}
    for path in sorted(SITE.rglob("*")):
        if path.is_symlink():
            raise SystemExit("unexpected site symlink")
        if path.is_file() and path != MANIFEST:
            data = path.read_bytes()
            files[path.relative_to(SITE).as_posix()] = {"bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}
    encoded = (json.dumps({"schema": 1, "files": files}, indent=2) + "\n").encode("utf-8")
    if args.check:
        if MANIFEST.read_bytes() != encoded:
            raise SystemExit("stale site asset manifest")
    else:
        MANIFEST.write_bytes(encoded)
    print("Static asset manifest:", len(files), "files", hashlib.sha256(encoded).hexdigest())

if __name__ == "__main__":
    main()
