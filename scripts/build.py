#!/usr/bin/env python3
"""Build the GOMU records site from data/*.csv.

    python scripts/build.py            # validate + write site/data.js

All record logic lives here: current records per category, age groups,
progressions and athlete histories are derived from the list of marks.
The front end (site/app.js) only displays what this script computes.
"""
import csv
import json
import math
import re
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA, SITE = ROOT / "data", ROOT / "site"

RATIFIED = {"pre-GOMU", "Initial", "GOMU", "IAU"}   # pre-GOMU: historical world records (overall only)
STATUSES = RATIFIED | {"Pending"}
MI = 1.609344
SHOW_DOB = "full"        # "full" or "year"

problems = []


def problem(msg):
    problems.append(msg)


def read(name):
    with open(DATA / name, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def parse_date(s, where):
    if not s:
        return None
    try:
        if len(s) in (4, 7):   # historical marks may give only "YYYY" or "YYYY-MM"
            return date(int(s[:4]), int(s[5:7]) if len(s) == 7 else 1, 1)
        return date.fromisoformat(s)
    except ValueError:
        problem(f"{where}: bad date {s!r} (use YYYY-MM-DD)")
        return None


def age_at(dob, d):
    if not dob or not d:
        return None
    return d.year - dob.year - ((d.month, d.day) < (dob.month, dob.day))


def parse_mark(s, measure, where):
    """Return (sort value, display dict). Higher sort value = better."""
    s = s.strip()
    if measure == "distance":
        m = re.fullmatch(r"([\d.]+)\s*(km|mi)?", s)
        if not m:
            problem(f"{where}: bad distance {s!r}")
            return None, {}
        v = float(m[1])
        # The unit the mark was measured in is exact; the other is converted and rounded down (3 places).
        if m[2] == "mi":
            km, mi = math.floor(v * MI * 1000 + 1e-6) / 1000, v
        else:
            km, mi = v, math.floor(v / MI * 1000 + 1e-6) / 1000
        return km, {"km": f"{km:.3f}", "mi": f"{mi:.3f}"}
    m = re.fullmatch(r"(?:(\d+)d\s*)?(\d{1,2}):(\d{2}):(\d{2})", s)
    if not m:
        problem(f"{where}: bad time {s!r} (use e.g. '10d 10:30:36')")
        return None, {}
    d, h, mi, se = (int(x or 0) for x in m.groups())
    secs = ((d * 24 + h) * 60 + mi) * 60 + se
    return -secs, {"time": f"{d}d {h:02d}:{mi:02d}:{se:02d}" if d else f"{h:02d}:{mi:02d}:{se:02d}"}


def main():
    formats = read("formats.csv")
    fmt = {f["id"]: f for f in formats}
    for f in formats:
        f["order"] = int(f["order"])

    athletes = {}
    for i, a in enumerate(read("athletes.csv"), 2):
        if a["id"] in athletes:
            problem(f"athletes.csv line {i}: duplicate id {a['id']}")
        # A bare year (e.g. "1953") is allowed when DUV hides the full date of birth
        a["dob_y"] = int(a["dob"]) if a["dob"].isdigit() and len(a["dob"]) == 4 else None
        a["dob_d"] = None if a["dob_y"] else parse_date(a["dob"], f"athletes.csv line {i}")
        athletes[a["id"]] = a

    marks = []
    for i, m in enumerate(read("marks.csv"), 2):
        where = f"marks.csv line {i}"
        if m["format"] not in fmt:
            problem(f"{where}: unknown format {m['format']!r}"); continue
        if m["athlete"] not in athletes:
            problem(f"{where}: unknown athlete {m['athlete']!r}"); continue
        if m["status"] not in STATUSES:
            problem(f"{where}: unknown status {m['status']!r}"); continue
        a = athletes[m["athlete"]]
        if m["sex"] != a["sex"]:
            problem(f"{where}: sex {m['sex']} differs from athlete {a['id']} ({a['sex']})")
        f = fmt[m["format"]]
        val, disp = parse_mark(m["mark"], f["measure"], where)
        if val is None:
            continue
        start, end = parse_date(m["start"], where), parse_date(m["end"], where)
        if start and end and end < start:
            problem(f"{where}: end date before start date")
        age = age_at(a["dob_d"], start)
        if a["dob_y"] and start:
            lo, hi = start.year - a["dob_y"] - 1, start.year - a["dob_y"]
            if lo // 5 != hi // 5:
                problem(f"{where}: only the birth year of {a['id']} is known, and the age group is ambiguous")
            age = lo
        ag = (age // 5) * 5 if age is not None and age >= 35 else None
        if a["dob_y"]:
            age = None   # exact age unknown; the age group is still certain (checked above)
        marks.append(dict(
            id=len(marks), line=i, f=m["format"], sex=m["sex"], a=m["athlete"], val=val, **disp,
            status=m["status"], overall=m["overall"].upper() == "Y" or f["kind"] == "nonstandard" or m["status"] == "pre-GOMU",
            country=m["country"] or a["country"], venue=m["venue"], start=m["start"], end=m["end"],
            surface=m["surface"], split=m["split"].upper() == "Y", duv_event=m["duv_event"],
            ratified=m["ratified"], notes=m["notes"], age=age, ag=ag))   # source stays internal

    # ------------------------------------------------ derive records
    by_cat = defaultdict(list)          # (format, sex, cat) -> marks; cat = "overall" or "35"...
    for m in marks:
        f = fmt[m["f"]]
        if m["overall"]:
            by_cat[(m["f"], m["sex"], "overall")].append(m)
        if m["status"] == "pre-GOMU":
            continue   # historical marks belong to the world record progression only, not the age groups
        if f["age_groups"] == "Y" and m["ag"] is not None:
            by_cat[(m["f"], m["sex"], str(m["ag"]))].append(m)
        if f["age_groups"] == "Y" and m["ag"] is None and not m["overall"]:
            problem(f"marks.csv line {m['line']}: under 35 (or no DOB) but not marked overall")

    current, progressions, pending = {}, {}, {}
    for key, ms in by_cat.items():
        rat = [m for m in ms if m["status"] in RATIFIED]
        pend = [m for m in ms if m["status"] == "Pending"]
        if rat:
            best = max(m["val"] for m in rat)
            current[key] = [m["id"] for m in rat if m["val"] == best]
        prog, best_so_far = [], None
        # Same start date: best first (one race, several marks). For historical marks dated only to
        # the year or month, ascending instead, since successive records within that period improved.
        # Overall progressions go in order of recognition: a mark with a ratification date sorts by that date,
        # so a mark ratified late (after a lesser, later mark was ratified as the record) follows that mark.
        rk = lambda m: (m["ratified"] if key[2] == "overall" and m["ratified"] else m["start"]) or ""
        for m in sorted(rat, key=lambda m: (rk(m), m["val"] if len(rk(m)) < 10 else -m["val"])):
            if best_so_far is None or m["val"] >= best_so_far:
                prog.append(m["id"])
                best_so_far = m["val"]
            elif key[2] != "overall":
                problem(f"marks.csv line {m['line']}: listed as a record but does not beat the earlier "
                        f"{key[0]} {key[1]}{key[2]} mark")
        progressions["/".join(key)] = prog
        best = max((m["val"] for m in rat), default=None)
        pend = [m["id"] for m in pend if best is None or m["val"] > best]
        if pend:
            pending["/".join(key)] = pend

    # overall must not be beaten by an age-group mark
    for (fid, sex, cat), ids in current.items():
        if cat == "overall":
            continue
        o = current.get((fid, sex, "overall"))
        if o and marks[ids[0]]["val"] > marks[o[0]]["val"]:
            problem(f"{fid} {sex}{cat} record ({marks[ids[0]]['a']}) beats the overall record — "
                    f"should it be marked overall=Y?")

    # tables: rows to display per format/sex
    tables = {}
    for f in formats:
        for sex in ("W", "M"):
            rows = []
            if f["age_groups"] == "Y":
                ags = [int(c) for (fid, s, c) in by_cat if fid == f["id"] and s == sex and c != "overall"]
                cats = ["overall"] + [str(a) for a in range(35, (max(ags) if ags else 30) + 5, 5)]
            else:
                cats = ["overall"]
            for c in cats:
                k = "/".join((f["id"], sex, c))
                rows.append(dict(cat=c, current=current.get((f["id"], sex, c), []),
                                 pending=pending.get(k, [])))
            if any(r["current"] or r["pending"] for r in rows):
                tables[f"{f['id']}/{sex}"] = rows

    # athlete histories
    for a in athletes.values():
        a["marks"] = []
    for m in marks:
        athletes[m["a"]]["marks"].append(m["id"])
    for key, ids in current.items():
        for i in ids:
            marks[i].setdefault("holds", []).append("/".join(key))
    # An Initial mark that is also an overall mark can be GOMU's initial age-group record yet have lost
    # the overall record before GOMU began. In the overall progression it is a pre-GOMU world best.
    for key, ids in progressions.items():
        if key.endswith("/overall"):
            ini = [i for i in ids if marks[i]["status"] == "Initial"]
            for i in ini[:-1]:
                marks[i]["wb"] = True

    out = dict(
        updated=date.today().isoformat(),
        formats=formats,
        athletes={k: dict(name=a["name"], sex=a["sex"], country=a["country"], duv=a["duv_id"],
                          dob=(a["dob"] if SHOW_DOB == "full" else a["dob"][:4]), marks=a["marks"],
                          **({"aka": a["aliases"]} if a.get("aliases") else {}))
                  for k, a in athletes.items()},
        marks=[{k: v for k, v in m.items() if k not in ("line", "val") and not (v is None or v is False or v == "" or v == [])}
               for m in marks],
        tables=tables, progressions=progressions,
    )
    (SITE / "data.js").write_text("window.GOMU = " + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";\n",
                                  encoding="utf-8")

    (ROOT / "build_report.md").write_text(
        "# Build report\n\n" + (f"{len(problems)} problem(s):\n\n" + "\n".join(f"- {p}" for p in problems)
                                if problems else "No problems found.") + "\n", encoding="utf-8")
    stamp_assets()
    print(f"{len(athletes)} athletes, {len(marks)} marks, {len(tables)} tables, "
          f"{len(progressions)} progressions; {len(problems)} problems (see build_report.md)")

    return 1 if any("bad" in p or "unknown" in p for p in problems) else 0


def stamp_assets():
    """Give style.css, data.js and app.js a ?v= version in index.html so browsers fetch new copies after each change."""
    import hashlib
    html_path = SITE / "index.html"
    html = html_path.read_text(encoding="utf-8")
    for name in ("style.css", "data.js", "app.js"):
        v = hashlib.sha1((SITE / name).read_bytes()).hexdigest()[:10]
        html = re.sub(r'(["\'])' + re.escape(name) + r'(\?v=[0-9a-f]*)?\1', lambda m: f"{m[1]}{name}?v={v}{m[1]}", html)
    html_path.write_text(html, encoding="utf-8")


if __name__ == "__main__":
    sys.exit(main())
