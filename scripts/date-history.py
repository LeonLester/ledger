#!/usr/bin/env python3
"""Give the logs made by mesos-to-ledger.py approximate dates, block after block, oldest first.

A block starts on a date found in its title or in a WEEK header ("WEEK 2 11.9."), when that date fits after the
block before it. Otherwise it starts the Monday after the previous block ends. A session takes the weekday in its
name (MON, UT, PA ...) or, without one, a default weekly spread. Dates are approximate and meant to be replaced.

    python3 scripts/date-history.py workbook.xlsx HIST_DIR [sheet]

Reads HIST_DIR/report.json and writes HIST_DIR/NN-log.dated.json and HIST_DIR/dating.json.
"""
import json, re, sys
from datetime import date, timedelta
import openpyxl

SRC, DIR = sys.argv[1], sys.argv[2]
SHEET = sys.argv[3] if len(sys.argv) > 3 else "Mesos"
ws = openpyxl.load_workbook(SRC, data_only=True)[SHEET]
rep = json.load(open(f"{DIR}/report.json"))

def monday(d):
    return d - timedelta(days=d.weekday())

WD = {"PO": 0, "MON": 0, "UT": 1, "ÚT": 1, "TUE": 1, "ST": 2, "WED": 2, "CT": 3, "ČT": 3, "THU": 3, "THUR": 3, "PA": 4, "PÁ": 4, "FRI": 4, "SO": 5, "SAT": 5, "NE": 6, "SUN": 6}
DEFAULT = {1: [0], 2: [0, 3], 3: [0, 2, 4], 4: [0, 1, 3, 4], 5: [0, 1, 2, 3, 4], 6: [0, 1, 2, 3, 4, 5], 7: [0, 1, 2, 3, 4, 5, 6]}

def weekday_of(name):
    m = re.match(r"\s*([A-Za-zÁ-ž]+)(?![A-Za-zÁ-ž])", name)
    return WD.get(m.group(1).upper()) if m else None

def raw_anchor(row, prev):
    """-> (date, back_weeks, kind) with the year worked out so dates never run backwards, or None"""
    cells = [("" if c is None else str(c).strip()) for c in next(ws.iter_rows(min_row=row, max_row=row, values_only=True))]
    title = cells[0]
    found = []
    m = re.match(r"-\s*(\d{1,2})\.(\d{1,2})\.(\d{4})?", title)
    if m:
        found.append((int(m.group(1)), int(m.group(2)), int(m.group(3)) if m.group(3) else None, 0, "end"))
    else:
        m = re.search(r"(\d{1,2})\.(\d{1,2})\.(\d{4})?", title)
        if m:
            found.append((int(m.group(1)), int(m.group(2)), int(m.group(3)) if m.group(3) else None, 0, "title"))
    for c in cells[1:]:
        m = re.match(r"WEEK\s*(\d+)\D+?(\d{1,2})\.(?:-\d{1,2}\.(\d{1,2})\.|(\d{1,2})\.)", c, re.I)
        if m:
            found.insert(0, (int(m.group(2)), int(m.group(3) or m.group(4)), None, int(m.group(1)) - 1, "week header"))
            break
    if not found:
        return None
    d, mo, y, back, kind = found[0]
    if y:
        return date(y, mo, d), back, kind
    for yy in range(2022 if prev is None else prev.year, 2031):
        try:
            cand = date(yy, mo, d)
        except ValueError:
            continue
        if prev is None:
            if cand.weekday() == 0 or kind != "week header" and yy == 2023:
                return cand, back, kind
        elif cand >= prev:
            return cand, back, kind
    return None

# the coach's own answers: block 1 is early 2022 (a Sunday-to-Saturday week 2.-8.1.), block 2 is November 2022,
# and she deleted some 2 to 3 week blocks in between, so gaps after that are not breaks
OVERRIDE = {1: date(2022, 1, 3), 2: date(2022, 11, 7)}
blocks = [b for b in rep["blocks"] if "n" in b]
raws, prev = [], date(2022, 11, 7)
for b in blocks:
    r = None if b["n"] in OVERRIDE else raw_anchor(b["row"], prev)
    raws.append(r)
    if r:
        prev = r[0]

cursor = None
table = []
for i, b in enumerate(blocks):
    n, nweeks = b["n"], b["weeks"]
    log = json.load(open(f"{DIR}/{n:02d}-log.json"))
    start, how = None, "chained"
    if n in OVERRIDE:
        start, how = OVERRIDE[n], "coach reply"
    r = raws[i] if start is None else None
    nxt = raws[i + 1] if i + 1 < len(raws) else None
    if r and r[2] == "end":
        start, how = monday(r[0]) + timedelta(weeks=1 - nweeks), "end date"
    elif r and nxt and nxt[2] != "end" and 0 < (nxt[0] - r[0]).days < 14:
        start, how = monday(nxt[0]) - timedelta(weeks=nweeks + nxt[1]), "ends before next"
    elif r:
        cand = monday(r[0]) - timedelta(weeks=r[1])
        if cursor is None or cand >= cursor - timedelta(days=7):
            start, how = cand, r[2]
    if start is not None and cursor is not None and start < cursor - timedelta(days=7):
        start, how = None, "chained"
    if start is None:
        start = cursor
    if start is None:
        raise SystemExit(f"block {n}: no anchor for the first block")
    if cursor is not None and start < cursor and n not in OVERRIDE:
        start = cursor

    by_week = {}
    for s in log["sessions"]:
        by_week.setdefault(s["week"], []).append(s)
    over = 0
    for w, ss in by_week.items():
        wds = [weekday_of(s["name"]) for s in ss]
        if all(x is not None for x in wds):
            days = wds
        else:
            base = DEFAULT[min(len(ss), 7)]
            days = [base[k % len(base)] for k in range(len(ss))]
            over += max(0, len(ss) - 7)
        for s, dd in zip(ss, days):
            s["date"] = (start + timedelta(weeks=w - 1, days=dd)).isoformat()
    log["sessions"].sort(key=lambda s: (s["date"], s["id"]))
    json.dump(log, open(f"{DIR}/{n:02d}-log.dated.json", "w"), indent=1, ensure_ascii=False)
    first, last = log["sessions"][0]["date"], log["sessions"][-1]["date"]
    gap = (start - cursor).days // 7 if cursor else 0
    table.append({"n": n, "title": b["title"][:40], "start": first, "end": last, "how": how, "gapWeeksBefore": gap, "crowdedWeeks": over})
    cursor = start + timedelta(weeks=nweeks)

json.dump(table, open(f"{DIR}/dating.json", "w"), indent=1, ensure_ascii=False)
for t in table:
    print(f"{t['n']:>2} {t['start']} .. {t['end']}  {t['how']:<11} gap {t['gapWeeksBefore']:>3}  {t['title']}")
