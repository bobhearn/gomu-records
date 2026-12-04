#!/usr/bin/env python3
"""One-time migration: GOMU records spreadsheets (.xlsx exports) -> data/*.csv

Usage:
    python scripts/migrate_from_sheets.py STANDARD.xlsx NONSTANDARD.xlsx

Writes data/athletes.csv, data/marks.csv, data/formats.csv and prints a
report of inconsistencies found along the way (migration_report.md).
"""
import csv
import re
import sys
import unicodedata
from collections import defaultdict
from datetime import date, datetime
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"

# ---------------------------------------------------------------- formats
STD_FORMATS = [
    # id, sheet base name, display, measure
    ("48h", "48 Hours", "48 Hours", "distance"),
    ("72h", "72 Hours", "72 Hours", "distance"),
    ("6d", "6 Days", "6 Days", "distance"),
    ("10d", "10 Days", "10 Days", "distance"),
    ("500mi", "500 Miles", "500 Miles", "time"),
    ("1000mi", "1000 Miles", "1000 Miles", "time"),
    ("2000mi", "2000 Miles", "2000 Miles", "time"),
    ("3000mi", "3000 Miles", "3000 Miles", "time"),
    ("3100mi", "3100 Miles", "3100 Miles", "time"),
    ("500km", "500 Kilometers", "500 km", "time"),
    ("1000km", "1000 Kilometers", "1000 km", "time"),
    ("2000km", "2000 Kilometers", "2000 km", "time"),
    ("3000km", "3000 Kilometers", "3000 km", "time"),
    ("4000km", "4000 Kilometers", "4000 km", "time"),
    ("5000km", "5000 Kilometers", "5000 km", "time"),
]
IAU_FORMATS = {"48h", "6d"}          # GOMU currently defers to IAU here
OVERALL_LABEL = {"6d": "WBP"}         # IAU calls the 6-day top mark a WBP

COUNTRY = {
    "greece": "GRE", "usa": "USA", "denmark": "DEN", "new zealand": "NZL",
    "lithuania": "LTU", "finland": "FIN", "austria": "AUT", "taiwan": "TWN",
    "israel": "ISR", "bel": "BEL", "ain/russia": "AIN/RUS",
}
MONTHS = {m: i for i, m in enumerate(
    ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"], 1)}

# Spelling / name-order fixes applied before athletes are matched.
NAME_FIX = {
    "Wen-Ya, Tsai": "Tsai, Wen-Ya",      # family name is Tsai
    "Wen-Yan, Tsai": "Tsai, Wen-Ya",     # typo in one sheet
}

report = []


def warn(msg):
    if msg not in report:
        report.append(msg)


# ---------------------------------------------------------------- helpers
def clean(s):
    if s is None:
        return ""
    return re.sub(r"\s+", " ", str(s).replace("\xa0", " ")).strip()


def fold(s):
    s = unicodedata.normalize("NFKD", s)
    return "".join(c for c in s if not unicodedata.combining(c)).lower()


def tokens(name):
    return frozenset(t for t in re.split(r"[^a-z0-9-]+", fold(name)) if t)


def to_date(v):
    if isinstance(v, datetime):
        return v.date()
    if isinstance(v, date):
        return v
    if isinstance(v, str):
        m = re.fullmatch(r"(\d{1,2})/(\d{1,2})/(\d{4})", v.strip())
        if m:  # d/m/yyyy as used in the non-standard sheet
            return date(int(m[3]), int(m[2]), int(m[1]))
    return None


def norm_time(s):
    """'1d 03:48:35', '22:22:17', '4:09:42:09' -> 'Dd HH:MM:SS'"""
    s = clean(s)
    m = re.fullmatch(r"(?:(\d+)d\s*)?(\d{1,2}):(\d{2}):(\d{2})", s)
    if not m:
        m2 = re.fullmatch(r"(\d+):(\d{1,2}):(\d{2}):(\d{2})", s)
        if not m2:
            raise ValueError(f"bad time {s!r}")
        d, h, mi, se = m2.groups()
    else:
        d, h, mi, se = m.groups()
    return f"{int(d or 0)}d {int(h):02d}:{mi}:{se}"


def age_at(dob, d):
    if not dob or not d:
        return None
    return d.year - dob.year - ((d.month, d.day) < (dob.month, dob.day))


def surname_first(name):
    """'Yiannis Kouros' -> 'Kouros, Yiannis' (non-standard sheet order)."""
    parts = name.split()
    return f"{parts[-1]}, {' '.join(parts[:-1])}" if len(parts) > 1 else name


def parse_ns_dates(s, year):
    """'26-30 Nov', '26 Nov-1 Dec', '15-17 March', '05 Sep-05 Nov' + year."""
    s = clean(s)
    if not year:
        return None, None
    year = int(year)
    m = re.fullmatch(r"(\d{1,2})(?:\s*([A-Za-z]+))?\s*-\s*(\d{1,2})\s*([A-Za-z]+)", s)
    if not m:
        return None, None
    d1, m1, d2, m2 = m.groups()
    mon2 = MONTHS.get(m2[:3].lower())
    mon1 = MONTHS.get(m1[:3].lower()) if m1 else mon2
    if not (mon1 and mon2):
        return None, None
    y2 = year + (1 if mon2 < mon1 else 0)
    return date(year, mon1, int(d1)), date(y2, mon2, int(d2))


# ---------------------------------------------------------------- athletes
class Athletes:
    def __init__(self):
        self.list = []  # dicts

    def find(self, name, sex, dob):
        tk = tokens(name)
        surname = fold(name.split(",")[0]).strip() if "," in name else None
        for a in self.list:
            if a["sex"] != sex:
                continue
            for v in a["variants"]:
                vt = tokens(v)
                if tk <= vt or vt <= tk:
                    return a
            # same surname and same DOB (or day/month swapped): same person
            if surname and surname == fold(a["name"].split(",")[0]).strip() and dob and a["dob"]:
                if dob == a["dob"] or (dob.day <= 12 and date(dob.year, dob.day, dob.month) == a["dob"]):
                    return a
        return None

    def get(self, name, sex, dob, country, src):
        if name in NAME_FIX:
            if "Yan" in name:
                warn(f"Name typo {name!r} at {src} (treated as {NAME_FIX[name]})")
            name = NAME_FIX[name]
        a = self.find(name, sex, dob)
        if a is None:
            a = dict(name=name, sex=sex, dob=dob, country=country, variants={name}, srcs=[src])
            self.list.append(a)
            return a
        a["variants"].add(name)
        a["srcs"].append(src)
        if len(name) > len(a["name"]) and "," in name:
            a["name"] = name
        if dob and a["dob"] and dob != a["dob"]:
            swapped = dob.day <= 12 and date(dob.year, dob.day, dob.month) == a["dob"]
            warn(f"DOB conflict for **{a['name']}**: {a['dob']} vs {dob} ({src.rsplit(' row', 1)[0]})"
                 + (" — looks like day/month swapped" if swapped else ""))
        if dob and not a["dob"]:
            a["dob"] = dob
        return a

    def assign_ids(self):
        used = set()
        for a in self.list:
            base = re.sub(r"[^a-z0-9]+", "-", fold(a["name"].replace("(", "").replace(")", ""))).strip("-")
            i, aid = 2, base
            while aid in used:
                aid, i = f"{base}-{i}", i + 1
            used.add(aid)
            a["id"] = aid


# ---------------------------------------------------------------- standard
def read_standard(path, athletes, marks):
    wb_v = openpyxl.load_workbook(path, data_only=True)
    wb_f = openpyxl.load_workbook(path)
    for fid, base, _disp, measure in STD_FORMATS:
        for sex, sexname in (("W", "Women"), ("M", "Men")):
            sheet = f"{base} {sexname}"
            ws, wf = wb_v[sheet], wb_f[sheet]
            hdr = [clean(c.value) for c in ws[2]]
            col = {h: i for i, h in enumerate(hdr) if h}
            r = 3
            while ws.cell(r, 1).value not in (None, ""):
                row = [c.value for c in ws[r]]
                frow = [c.value for c in wf[r]]
                src = f"{sheet} row {r}"
                r += 1
                cat, status = row[0], clean(row[col["Status"]])
                if not status:
                    continue  # empty age-group placeholder row ("no record")
                name = clean(row[col["Athlete"]])
                dob = to_date(row[col["Date of Birth"]])
                start = to_date(row[col["Start Date"]])
                end = to_date(row[col["End Date"]])
                ctry = clean(row[col["Nationality"]])
                notes = clean(row[col["Notes"]]).upper()
                surface = {"R": "road", "T": "track", "I": "indoor"}.get(notes[:1], "")
                split = "S" in notes[1:]
                if measure == "distance":
                    kc, mc = col["Distance (km)"], col["Distance (mi)"]
                    f = str(frow[kc] or "")
                    if "convert(D" in f.replace(" ", ""):   # entered in miles
                        mark = f"{row[mc]:g} mi"
                    else:
                        mark = f"{row[kc]:.3f}"
                else:
                    mark = norm_time(row[col["Time"]])
                overall = isinstance(cat, str)
                if not overall:
                    ag = int(cat)
                    age = age_at(dob, start)
                    if age is not None and not (ag <= age < ag + 5):
                        warn(f"Age group mismatch: {src} is filed under {ag} but {name} was {age} at the start date")
                st = {"GOMU-ratified": "GOMU", "Initial": "Initial", "IAU": "IAU", "Pending": "Pending"}.get(status)
                if st is None:
                    warn(f"Unknown status {status!r} at {src}")
                    st = status
                a = athletes.get(name, sex, dob, ctry, src)
                key = (fid, a["name"], mark, start)
                if key in marks:
                    m = marks[key]
                    m["overall"] = m["overall"] or overall
                    if m["status"] != st:
                        warn(f"Same performance has different statuses ({m['status']} vs {st}): {src}")
                    continue
                marks[key] = dict(format=fid, sex=sex, athlete=a, mark=mark, status=st,
                                  overall=overall, country=ctry, venue=clean(row[col["Place"]]),
                                  start=start, end=end, surface=surface, split=split, src=src)


# ---------------------------------------------------------------- non-standard
def read_nonstandard(path, athletes, marks):
    ws = openpyxl.load_workbook(path, data_only=True)["Records"]
    group, checkpoint = None, None
    for r in range(3, ws.max_row + 1):
        row = [ws.cell(r, c).value for c in range(1, 13)]
        a0 = clean(row[0])
        if a0 in ("Days", "Miles", "km"):
            group = a0
            continue
        if a0:
            if group == "Days":
                n = int(re.match(r"(\d+)", a0)[1]); checkpoint = f"ns-{n}d"
            elif group == "Miles":
                n = int(re.match(r"(\d+)", a0)[1]); checkpoint = f"ns-{n}mi"
            else:
                n = int(re.match(r"(\d+)", a0)[1]); checkpoint = f"ns-{n}km"
        if not clean(row[1]):
            continue
        src = f"Non-standard row {r}"
        status = clean(row[1])
        split = False
        st = {"GOMU-ratified": "GOMU", "Initial": "Initial", "IAU": "IAU", "Pending": "Pending"}.get(status)
        if status == "IAU split":
            st, split = "IAU", True
        if st is None:
            warn(f"Unknown status {status!r} at {src}"); st = status
        raw = clean(row[2])
        if group == "Days":
            km = re.match(r"([\d.]+)\s*km", raw)
            mark = f"{float(km[1]):.3f}"
        else:
            mark = norm_time(raw)
        sex = {"Male": "M", "Female": "W"}[clean(row[5])]
        name = surname_first(clean(row[3]))
        dob = to_date(row[8])
        ctry = COUNTRY.get(clean(row[6]).lower(), clean(row[6]))
        start, end = parse_ns_dates(row[10], row[11])
        if not start:
            warn(f"Could not parse dates {clean(row[10])!r} {row[11]} at {src} ({name}, {checkpoint})")
            # borrow the dates of the same athlete's other mark from that race
            for m in marks.values():
                if m["athlete"]["name"] == athletes.find(surname_first(clean(row[3])), {"Male": "M", "Female": "W"}[clean(row[5])], dob)["name"] \
                        and m["start"] and row[11] and m["start"].year == int(row[11]) and m["venue"] == clean(row[7]):
                    start, end = m["start"], m["end"]
                    warn(f"  → used {start}–{end} from {m['src']} instead")
                    break
        age = age_at(dob, start)
        if age is not None and row[9] and abs(age - int(row[9])) > 0 and start.month != 1:
            warn(f"Stated age {int(row[9])} ≠ computed age {age} for {name} in the non-standard sheet (check DOB)")
        a = athletes.get(name, sex, dob, ctry, src)
        if a["country"] != ctry and a["country"] in ("TPE", "TWN") and ctry in ("TPE", "TWN"):
            ctry = a["country"]
        marks[(checkpoint, a["name"], mark, start)] = dict(
            format=checkpoint, sex=sex, athlete=a, mark=mark, status=st, overall=True,
            country=ctry, venue=clean(row[7]), start=start, end=end,
            surface=clean(row[4]).lower(), split=split, src=src)
    return


# ---------------------------------------------------------------- main
def main(std_path, ns_path):
    athletes, marks = Athletes(), {}
    read_standard(std_path, athletes, marks)
    read_nonstandard(ns_path, athletes, marks)
    athletes.assign_ids()

    # formats.csv
    fmts = []
    for i, (fid, _b, disp, measure) in enumerate(STD_FORMATS):
        fmts.append(dict(id=fid, kind="standard", group="Time" if measure == "distance" else "Distance",
                         name=disp, measure=measure, order=i,
                         ratified_by="IAU" if fid in IAU_FORMATS else "GOMU",
                         overall_label=OVERALL_LABEL.get(fid, "WR"),
                         age_groups="N" if fid in ("500mi", "500km") else "Y"))
    ns_ids = sorted({m["format"] for m in marks.values() if m["format"].startswith("ns-")},
                    key=lambda f: ({"d": 0, "mi": 1, "km": 2}[re.sub(r"\d", "", f[3:])], int(re.match(r"ns-(\d+)", f)[1])))
    for i, fid in enumerate(ns_ids):
        n, u = re.fullmatch(r"ns-(\d+)(d|mi|km)", fid).groups()
        fmts.append(dict(id=fid, kind="nonstandard",
                         group={"d": "Days", "mi": "Miles", "km": "Kilometers"}[u],
                         name={"d": f"{n} days", "mi": f"{n} miles", "km": f"{n} km"}[u],
                         measure="distance" if u == "d" else "time", order=100 + i,
                         ratified_by="GOMU", overall_label="WR", age_groups="N"))
    with open(DATA / "formats.csv", "w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=list(fmts[0]))
        w.writeheader(); w.writerows(fmts)

    with open(DATA / "athletes.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["id", "name", "sex", "dob", "country", "duv_id", "aliases"])
        for a in sorted(athletes.list, key=lambda a: a["id"]):
            aliases = "; ".join(sorted(v for v in a["variants"] if v != a["name"]))
            w.writerow([a["id"], a["name"], a["sex"], a["dob"] or "", a["country"], "", aliases])

    order = {f["id"]: f["order"] for f in fmts}
    with open(DATA / "marks.csv", "w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["format", "sex", "athlete", "mark", "status", "overall", "country", "venue",
                    "start", "end", "surface", "split", "duv_event", "ratified", "notes"])
        for m in sorted(marks.values(), key=lambda m: (order[m["format"]], m["sex"], m["start"] or date.min)):
            w.writerow([m["format"], m["sex"], m["athlete"]["id"], m["mark"], m["status"],
                        "Y" if m["overall"] else "", m["country"], m["venue"],
                        m["start"] or "", m["end"] or "", m["surface"], "Y" if m["split"] else "",
                        "", "", ""])

    with open(ROOT / "migration_report.md", "w") as f:
        f.write(f"# Migration report\n\n{len(athletes.list)} athletes, {len(marks)} marks.\n\n")
        for line in report:
            f.write(f"- {line}\n")
    print(f"{len(athletes.list)} athletes, {len(marks)} marks, {len(report)} warnings")


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2])
