#!/usr/bin/env python3
"""Give the sessions of a Ledger log file a date, on a plain weekly split.

    python3 scripts/spread-dates.py --start 2025-01-06 --days Mon,Wed,Fri block1-log.json block2-log.json
    python3 scripts/spread-dates.py --end 2025-11-30 --days Mon,Tue,Thu,Sat block1-log.json

Use it when the workbook has no dates. Exact dates do not matter for history; the order and the weekly rhythm do.

Rules
  - A session belongs to a week by its `week` number. Week 1 of the first file starts on the Monday of the --start date.
  - The sessions of one week take the --days in order: with Mon,Wed,Fri the first session of the week is Monday, the second Wednesday.
    A week with fewer sessions than days uses the first days. A week with more sessions than days stops with an error.
  - Files are placed one after the other, in the order given. The next file starts the Monday after the last week of the one before,
    plus --gap-weeks (default 0).
  - --end places the whole history so that its last week is the week containing that date (use it when you know when it finished).
  - A session that already has a date keeps it, unless you pass --force.
  - Each input X.json is written to X.dated.json. The input is not changed.
"""
import argparse
import json
import sys
from datetime import date, timedelta
from pathlib import Path

DAYS = {"mon": 0, "tue": 1, "wed": 2, "thu": 3, "fri": 4, "sat": 5, "sun": 6}


def monday(d):
    return d - timedelta(days=d.weekday())


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("files", nargs="+", help="log files, in the order they happened")
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--start", help="a date in the first week, YYYY-MM-DD")
    g.add_argument("--end", help="a date in the last week, YYYY-MM-DD")
    ap.add_argument("--days", required=True, help="training weekdays, for example Mon,Wed,Fri")
    ap.add_argument("--gap-weeks", type=int, default=0, help="empty weeks between two files (default 0)")
    ap.add_argument("--force", action="store_true", help="replace dates that are already there")
    a = ap.parse_args()

    try:
        days = sorted({DAYS[d.strip().lower()[:3]] for d in a.days.split(",") if d.strip()})
    except KeyError as e:
        sys.exit(f"Unknown weekday {e}. Use Mon,Tue,Wed,Thu,Fri,Sat,Sun.")
    if not days:
        sys.exit("--days needs at least one weekday.")

    logs = []
    for f in a.files:
        try:
            raw = json.loads(Path(f).read_text())
        except Exception as e:
            sys.exit(f"{f}: cannot read it ({e})")
        if not isinstance(raw, dict) or not isinstance(raw.get("sessions"), list) or not raw["sessions"]:
            sys.exit(f"{f}: this is not a Ledger log file (no sessions list).")
        weeks = [s.get("week") for s in raw["sessions"]]
        if not all(isinstance(w, int) and w >= 1 for w in weeks):
            sys.exit(f"{f}: every session needs a whole week number from 1.")
        logs.append((f, raw, max(weeks)))

    total_weeks = sum(w for _, _, w in logs) + a.gap_weeks * (len(logs) - 1)
    try:
        if a.start:
            cursor = monday(date.fromisoformat(a.start))
        else:
            cursor = monday(date.fromisoformat(a.end)) - timedelta(weeks=total_weeks - 1)
    except ValueError:
        sys.exit("Dates are written YYYY-MM-DD.")

    for f, raw, nweeks in logs:
        by_week = {}
        for s in raw["sessions"]:
            by_week.setdefault(s["week"], []).append(s)
        for w, items in by_week.items():
            if len(items) > len(days):
                sys.exit(f"{f}: week {w} has {len(items)} sessions but --days has only {len(days)} weekdays.")
        placed = 0
        for w, items in sorted(by_week.items()):
            for i, s in enumerate(items):
                if s.get("date") and not a.force:
                    continue
                s["date"] = (cursor + timedelta(weeks=w - 1, days=days[i])).isoformat()
                placed += 1
        dates = sorted(s["date"] for s in raw["sessions"] if s.get("date"))
        out = Path(f).with_suffix(".dated.json")
        out.write_text(json.dumps(raw, indent=2) + "\n")
        print(f"{out.name}: {placed} dates placed, {dates[0]} to {dates[-1]}")
        cursor += timedelta(weeks=nweeks + a.gap_weeks)


if __name__ == "__main__":
    main()
