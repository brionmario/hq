"""Command line entry point: python3 -m watch [--out feeds]

Writes one file per project per run, named for the date, exactly as any other feed source
does. Nothing about the output is special to this collector: the dashboard reads it through
the same path as the ThunderID issue audit.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

from .run import collect, config


def main() -> int:
    ap = argparse.ArgumentParser(
        prog="watch",
        description="Weekly open-issue watch over the personal projects.")
    ap.add_argument("-c", "--config", default="parity.config.yaml")
    ap.add_argument("--out", metavar="DIR",
                    help="the feeds directory to write <feed>/<date>.json into; "
                         "default is feeds/ beside the configuration")
    ap.add_argument("--date", metavar="YYYY-MM-DD",
                    help="stamp the entries with this date instead of today, and name the "
                         "files after it")
    ap.add_argument("--print", action="store_true",
                    help="write nothing; print the entries that would be written")
    args = ap.parse_args()

    config_path = Path(args.config).resolve()
    cfg = config(config_path)
    if not cfg["projects"]:
        print("warning: no repositories are configured under `watch:`; nothing to do")
        return 0

    # Read everything before writing anything: a failure half way through would otherwise
    # leave one project's week recorded and the other's missing, which reads as a quiet
    # week on a project nobody managed to ask about.
    entries = collect(cfg, args.date)

    if args.print:
        print(json.dumps(entries, indent=2))
        return 0

    feeds = Path(args.out) if args.out else config_path.parent / "feeds"
    for feed, entry in entries.items():
        folder = feeds / feed
        folder.mkdir(parents=True, exist_ok=True)
        path = folder / f"{entry['date']}.json"
        path.write_text(json.dumps(entry, indent=2) + "\n")
        print(f"wrote {path}: {entry['summary']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
