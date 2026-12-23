#!/usr/bin/env python3
"""
scripts/fetch_pdb.py
--------------------
Downloads the 7 reference SpCas9 PDB structures from RCSB PDB into `public/pdb/`.
Uses local caching and skips files that already exist and are non-empty.

Usage:
    python scripts/fetch_pdb.py [--force] [--out public/pdb]
"""

from __future__ import annotations

import argparse
import sys
import urllib.error
import urllib.request
from pathlib import Path

RCSB_BASE_URL = "https://files.rcsb.org/download/"
PDB_IDS = [
    "4CMQ",  # Apo SpCas9 (Jinek et al., Science 2014)
    "4ZT0",  # SpCas9-sgRNA binary complex (Jiang et al., Science 2015)
    "4UN3",  # SpCas9-sgRNA-DNA PAM recognition (Anders et al., Nature 2014)
    "5F9R",  # SpCas9-sgRNA-dsDNA R-loop (Jiang et al., Science 2016)
    "6O0X",  # Precatalytic checkpoint cryo-EM, EMD-0583 (Zhu et al., NSMB 2019)
    "6O0Y",  # Postcatalytic active state cryo-EM, EMD-0584 (Zhu et al., NSMB 2019)
    "6O0Z",  # Post-cleavage product cryo-EM, EMD-0585 (Zhu et al., NSMB 2019)
]


def download_pdb(pdb_id: str, output_dir: Path, force: bool = False) -> bool:
    """Download a single PDB file if missing (or if force=True). Returns True if fetched."""
    target = output_dir / f"{pdb_id}.pdb"
    if target.exists() and target.stat().st_size > 1024 and not force:
        print(f"[cache] {pdb_id}.pdb already present ({target.stat().st_size:,} bytes) — skipping.")
        return False

    url = f"{RCSB_BASE_URL}{pdb_id}.pdb"
    print(f"[fetch] {url} -> {target}")
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "SpCas9-Conformational-Atlas/1.0 (https://github.com)"},
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = resp.read()
        if len(data) < 1024:
            raise ValueError(f"Downloaded payload unexpectedly small ({len(data)} bytes)")
        output_dir.mkdir(parents=True, exist_ok=True)
        target.write_bytes(data)
        print(f"[saved] {pdb_id}.pdb ({len(data):,} bytes)")
        return True
    except (urllib.error.URLError, TimeoutError, ValueError) as exc:
        print(f"[error] Failed to download {pdb_id}.pdb: {exc}", file=sys.stderr)
        return False


def main() -> int:
    parser = argparse.ArgumentParser(description="Fetch SpCas9 reference PDB files from RCSB.")
    parser.add_argument("--out", default="public/pdb", help="Destination directory (default: public/pdb)")
    parser.add_argument("--force", action="store_true", help="Re-download even if cached")
    args = parser.parse_args()

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    failures = []
    for pdb_id in PDB_IDS:
        target = out_dir / f"{pdb_id}.pdb"
        existed = target.exists() and target.stat().st_size > 1024
        ok = download_pdb(pdb_id, out_dir, force=args.force)
        if not ok and not existed:
            failures.append(pdb_id)

    if failures:
        print(f"[warn] Missing PDB files: {', '.join(failures)}. Check network connectivity.", file=sys.stderr)
        return 1
    print("[done] All 7 SpCas9 PDB files are cached in", out_dir)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
