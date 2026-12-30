#!/usr/bin/env python3
"""Turn the Mesos tab of a coach workbook into one program file and one log file per block.

Never invents data: a cell that cannot be read is skipped and counted in report.json.
Usage: python3 scripts/mesos-to-ledger.py workbook.xlsx OUT_DIR [sheet name]
"""
import json, re, sys, os
from collections import Counter, defaultdict
import openpyxl

SRC, OUT = sys.argv[1], sys.argv[2]
SHEET = sys.argv[3] if len(sys.argv) > 3 else "Mesos"
os.makedirs(OUT, exist_ok=True)

ws = openpyxl.load_workbook(SRC, data_only=True)[SHEET]
rows = [[("" if c is None else str(c).strip()) for c in r] for r in ws.iter_rows(values_only=True)]

def cell(r, i):
    return rows[r][i] if i < len(rows[r]) else ""

# ---- blocks: a header row has a title in col A and "WEEK" in col B
heads = [r for r in range(len(rows)) if cell(r, 0) and cell(r, 1).upper().startswith("WEEK")]
blocks = []
for n, h in enumerate(heads):
    end = heads[n + 1] if n + 1 < len(heads) else len(rows)
    blocks.append((h, end))

NUM = r"-?\d+(?:\.\d+)?"
report = {"blocks": [], "skipped": []}

def skip(block, row, why, text):
    report["skipped"].append({"block": block, "row": row + 1, "why": why, "text": text[:80]})

def one_weight(t):
    t = t.strip().replace("'s", "").replace("kg", "").strip()
    if re.fullmatch(NUM, t):
        v = float(t)
        return v if v >= 0 else None  # a negative number is a resistance band: Ledger has no place for it
    return None

def weight_groups(w):
    """'36,,34' -> [[36], [34]]; '20+10+0' (a drop set) -> [[20, 10, 0]]; anything else -> a list with None"""
    return [[one_weight(x) for x in grp.split("+")] for grp in w.split(",,")]

def parse_result(res, wtxt):
    """-> (sets, ok). sets = [{weight, reps, rir?}].
    ',,' starts a group done at the next weight; 'WxR' sets its own weight;
    'a+b+c' reps are a drop set: its parts take the parts of the weight cell ('20+10+0'), a part with no weight stays blank."""
    if not res:
        return [], True
    wg = weight_groups(wtxt) if wtxt else [[None]]
    sets = []
    for gi, g in enumerate(res.split(",,")):
        wl = wg[gi] if gi < len(wg) else wg[-1]
        items = []
        for x in g.split(","):
            if re.fullmatch(r"\s*\d+(?:\(\d+\))?(?:\s*\+\s*\d+(?:\(\d+\))?)+\s*", x):
                parts = x.split("+")
                report["drop_sets"] = report.get("drop_sets", 0) + 1
                for k, y in enumerate(parts):
                    items.append((y, wl[k] if k < len(wl) else None))
            elif x.strip() != "":
                items.append((x, wl[0]))
        for item, base in items:
            it = item.strip()
            m = re.fullmatch(rf"({NUM})\s*x\s*(\d+)(?:\s*\((\d+)\))?", it)
            if m:
                sets.append({"weight": float(m.group(1)) if float(m.group(1)) >= 0 else None, "reps": int(m.group(2)), **({"rir": int(m.group(3))} if m.group(3) and int(m.group(3)) <= 10 else {})}); continue
            m = re.fullmatch(r"(\d+)(?:\s*\((\d+)\))?", it)
            if m:
                sets.append({"weight": base, "reps": int(m.group(1)), **({"rir": int(m.group(2))} if m.group(2) and int(m.group(2)) <= 10 else {})}); continue
            m = re.fullmatch(r"(\d+)\.(\d+)", it)  # a typed dot where a comma was meant: 10.7 = 10, 7 (the coach confirmed)
            if m:
                sets.append({"weight": base, "reps": int(m.group(1))}); sets.append({"weight": base, "reps": int(m.group(2))}); report.setdefault("dot_pairs", 0); report["dot_pairs"] += 1; continue
            if it.upper() in ("X", "-"):
                continue  # a skipped set
            return [], False
    return sets, True

def planned_sets(s):
    m = re.fullmatch(r"(\d+)", s)
    if m:
        return int(m.group(1))
    m = re.fullmatch(r"(\d+)\s*\+\s*(\d+)", s)
    return int(m.group(1)) + int(m.group(2)) if m else None

CANON = {}
for group in ["T-bar row|T bar row", "SA row|Sa Row|SA Row", "Bis-Tris SS|Bis Tris SS", "Rear delt machine|Reardelt machine", "WSM reverse hyper|WSM Reverse hyper",
              "Hacksquat|Hack squat", "2-s Hacksquat|2s Hacksquat", "Pullover|Pull over", "Hipthrust Pyramid|Hipthrust pyramid", "Pull up|Pullup",
              "Hipthrust|Hip thrust", "3-sec Hipthrust|3secHipthrust", "Blg+stepup|blg+step up", "Face pull|Facepull"]:
    first, *rest = group.split("|")
    for v in [first, *rest]:
        CANON[v] = first
PAUSE = {"2s-p Squat": ("Squat", 2), "3-s-p Squat": ("Squat", 3)}

def clean_name(raw):
    rng = re.search(r"\((\d+)\s*-\s*(\d+)\+?\)", raw)
    lo, hi = (int(rng.group(1)), int(rng.group(2))) if rng else (None, None)
    name = re.sub(r"\s*\(\d+\s*-\s*\d+\+?\)", "", raw)
    desc = None
    pause = None
    m2 = re.search(r"\s*\((\d+-\d+(?:,,\d+-\d+)+)\)", name)  # two rep ranges in one name
    if m2:
        desc = "Reps " + m2.group(1).replace(",,", ", then ")
        name = name.replace(m2.group(0), "")
    name = re.sub(r"\s+", " ", name).strip()
    name = re.sub(r"\bn\w*gg\w*\s+extinction\b", "Leg Extension", name, flags=re.I)  # coach's confirmed name: leg extensions
    name = CANON.get(name, name)
    if name in PAUSE:
        name, pause = PAUSE[name]
    return name, lo, hi, desc, pause

def rir_of(goal):
    m = re.search(r"\((\d+)\)", goal)
    return int(m.group(1)) if m else None

LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"

def is_combo(raw):
    n = re.sub(r"\([^)]*\)", "", raw).strip()
    n = re.sub(r"\s+SS\s*$", "", n)
    parts = [x.strip() for x in n.split("+")]
    return len(parts) == 2 and not re.match(r"\d", n) and all(re.match(r"[A-Za-z][A-Za-z ]+$", x) for x in parts)

def split_two(cellv, same_if_single=True):
    """'a+b' -> [a, b]; no '+' -> [x, x]; otherwise None"""
    if "+" in cellv:
        x = [t.strip() for t in cellv.split("+")]
        return x if len(x) == 2 else None
    return [cellv, cellv] if same_if_single else None

def split_results(res):
    """'3(1)+5(2),,X+7' -> ('3(1),,X', '5(2),,7'); None when an item has no '+'"""
    a, b = [], []
    for g in res.split(",,"):
        ga, gb = [], []
        for it in g.split(","):
            if not it.strip():
                continue
            if "+" not in it:
                return None
            x, y = it.split("+", 1)
            ga.append(x.strip()); gb.append(y.strip())
        a.append(",".join(ga)); b.append(",".join(gb))
    return ",,".join(a), ",,".join(b)

used_names = Counter()
for bi, (h, end) in enumerate(blocks):
    title = cell(h, 0)
    sub = next((r for r in range(h + 1, min(h + 4, end)) if cell(r, 1).upper() == "SETS"), None)
    if sub is None:
        report["blocks"].append({"title": title, "row": h + 1, "status": "no SETS header row, skipped"}); continue
    week_cols = [i for i, c in enumerate(rows[sub]) if c.upper() == "SETS"]
    name = title
    used_names[name] += 1
    if used_names[name] > 1:
        name = f"{title} ({used_names[name]})"
    name = name[:80]

    # sessions: col A text with no data in the week columns
    cur = None
    sessions = []  # (name, [ (exercise_row) ])
    for r in range(sub + 1, end):
        a = cell(r, 0)
        if not a or a.upper() == "SETS":
            continue
        has = any(cell(r, c + k) for c in week_cols for k in range(4))
        if not has:
            cur = {"name": re.sub(r"\s+", " ", a)[:60], "rows": []}
            sessions.append(cur)
        elif cur is not None:
            cur["rows"].append(r)

    weeks = {}
    logs = []
    nsets = 0
    unreadable = 0
    for wi, c in enumerate(week_cols, start=1):
        wsess = []
        for s in sessions:
            items, ex_logs = [], []
            for r in s["rows"]:
                sets_c, w_c, goal_c, res_c = (cell(r, c + k) for k in range(4))
                if not (sets_c or w_c or goal_c or res_c):
                    continue
                raw_name = cell(r, 0)
                if re.match(r"BB\s*\+\s*Abduction", raw_name, re.I):  # a superset the coach does not track
                    report["not_tracked"] = report.get("not_tracked", 0) + 1
                    continue
                gnum = len(items)
                if is_combo(raw_name):
                    raws = [re.sub(r"\s+SS\s*$", "", x).strip() for x in raw_name.split("+")]
                    ss, ww, gg = split_two(sets_c), split_two(w_c), split_two(goal_c)
                    rr = split_results(res_c) if res_c else ("", "")
                    parts_ok = ss and ww and gg and rr
                    for k in range(2):
                        ex, lo, hi, desc, pause = clean_name(raws[k])
                        logged, ok = parse_result(rr[k], ww[k]) if parts_ok else ([], not res_c)
                        if res_c and not parts_ok:
                            ok = False
                        if not ok:
                            unreadable += 1
                            skip(name, r, "combined row not readable", res_c)
                        ps = planned_sets(ss[k]) if ss else None
                        n = ps if ps else len(logged)
                        if not n:
                            skip(name, r, "no sets planned or logged", f"{sets_c}|{w_c}|{goal_c}|{res_c}")
                            continue
                        items.append({"exercise": ex, "sets": min(n, 50), "repLo": lo, "repHi": hi, "rir": rir_of(gg[k]) if gg else None, "_g": gnum, "_p": k + 1, **({"desc": desc} if desc else {})})
                        if logged:
                            ex_logs.append((ex, logged))
                    report["combo_rows"] = report.get("combo_rows", 0) + 1
                    continue
                ex, lo, hi, desc, pause = clean_name(raw_name)
                logged, ok = parse_result(res_c, w_c)
                if not ok:
                    unreadable += 1
                    skip(name, r, "result not readable", res_c)
                ps = planned_sets(sets_c)
                n = ps if ps else len(logged)
                if not n:
                    skip(name, r, "no sets planned or logged", f"{sets_c}|{w_c}|{goal_c}|{res_c}")
                    continue
                items.append({"exercise": ex, "sets": min(n, 50), "repLo": lo, "repHi": hi, "rir": rir_of(goal_c), "_g": gnum, "_p": 1, **({"desc": desc} if desc else {}), **({"pause": pause} if pause else {})})
                if logged:
                    ex_logs.append((ex, logged))
            if not items:
                continue
            gorder = {}
            for it in items:
                gi = gorder.setdefault(it["_g"], len(gorder))
                it["letter"] = f"{LETTERS[gi % 26]}{it.pop('_p')}"
                it.pop("_g")
            ex_letter = {it["exercise"]: it["letter"] for it in items}
            wsess.append({"name": s["name"], "items": items})
            if ex_logs:
                logs.append({"week": wi, "name": s["name"], "exercises": [{"letter": ex_letter[e], "exercise": e, "sets": [x for x in ls if x["reps"] is not None]} for e, ls in ex_logs]})
                nsets += sum(len(ls) for _, ls in ex_logs)
        if wsess:
            weeks[wi] = wsess

    if not weeks:
        report["blocks"].append({"title": title, "row": h + 1, "status": "no readable weeks"}); continue

    # close gaps so weeks count 1, 2, 3 ...
    order = sorted(weeks)
    remap = {w: i + 1 for i, w in enumerate(order)}
    prog = {"meso": {"name": name, "flexible": True, "weeks": [{"week": remap[w], "sessions": weeks[w]} for w in order]}}
    for l in logs:
        l["week"] = remap[l["week"]]
    seen = Counter()
    for l in logs:
        slug = re.sub(r"[^a-z0-9]+", "-", l["name"].lower()).strip("-") or "session"
        base = f"b{bi + 1}-w{l['week']}-{slug}"
        seen[base] += 1
        l["id"] = base if seen[base] == 1 else f"{base}-{seen[base]}"
    logs.sort(key=lambda l: (l["week"], 0))
    log = {"meso": name, "sessions": [{"id": l["id"], "week": l["week"], "name": l["name"], "exercises": l["exercises"]} for l in logs]}

    stem = f"{bi + 1:02d}"
    json.dump(prog, open(f"{OUT}/{stem}-program.json", "w"), indent=1, ensure_ascii=False)
    json.dump(log, open(f"{OUT}/{stem}-log.json", "w"), indent=1, ensure_ascii=False)
    report["blocks"].append({"n": bi + 1, "title": title, "name": name, "row": h + 1, "weeks": len(order), "gapsClosed": order != list(range(1, len(order) + 1)), "sessionsInProgram": sum(len(v) for v in weeks.values()), "sessionsLogged": len(logs), "sets": nsets, "unreadableCells": unreadable})

json.dump(report, open(f"{OUT}/report.json", "w"), indent=1, ensure_ascii=False)
print(f"{len(report['blocks'])} blocks, {sum(b.get('sessionsLogged', 0) for b in report['blocks'])} sessions, {sum(b.get('sets', 0) for b in report['blocks'])} sets, {len(report['skipped'])} skipped cells")
