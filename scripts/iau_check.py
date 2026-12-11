#!/usr/bin/env python3
"""Compare IAU's 48h and 6-day records with ours and report differences.

    python scripts/iau_check.py                 # fetch iau-ultramarathon.org
    python scripts/iau_check.py saved_page.html # or use a saved copy

Nothing is changed automatically: the report lists what to add to
data/marks.csv. Exit code 1 means there are differences to review.
"""
import csv
import re
import sys
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
URL = "https://iau-ultramarathon.org/iau-records.html"
WANT = {"48 hours women": ("48h", "W"), "48 hours men": ("48h", "M"),
        "6 days women": ("6d", "W"), "6 days men": ("6d", "M")}


class Tables(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables, self.row, self.cell, self.depth = [], None, None, 0

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self.tables.append([])
        elif tag == "tr" and self.tables:
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.cell = []

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None:
            self.row.append(re.sub(r"\s+", " ", "".join(self.cell)).strip())
            self.cell = None
        elif tag == "tr" and self.row is not None:
            if any(self.row):
                self.tables[-1].append(self.row)
            self.row = None

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)


def num(s):
    """IAU mixes '436.371', '369,749', '1.036,800' and '1045.519'."""
    s = s.strip()
    if re.fullmatch(r"\d{1,3}\.\d{3},\d+", s):          # 1.036,800
        s = s.replace(".", "").replace(",", ".")
    else:
        s = s.replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return None


def iau_records(html):
    p = Tables()
    p.feed(html)
    out = {}
    for t in p.tables:
        if not t:
            continue
        title = t[0][0].lower().strip(" *")
        if title not in WANT:
            continue
        fid, sex = WANT[title]
        for row in t[2:]:
            if len(row) < 9:
                continue
            cat, status, mark, athlete = row[0], row[1], row[2], row[3]
            if status.lower() in ("no record", "n.a.") or not mark or mark.upper() == "N.A.":
                continue
            c = "overall" if not re.fullmatch(r"\d+", cat) else cat
            if c == "overall" and not re.search(r"WR|WBP", cat):
                continue        # continental records: not tracked by GOMU
            out[(fid, sex, c)] = dict(mark=num(mark), raw=mark, athlete=athlete, country=row[4],
                                      venue=row[6], date=row[8], label=cat)
    return out


def ours():
    ath = {a["id"]: a for a in csv.DictReader(open(ROOT / "data/athletes.csv", encoding="utf-8"))}
    best = {}
    for m in csv.DictReader(open(ROOT / "data/marks.csv", encoding="utf-8")):
        if m["format"] not in ("48h", "6d") or m["status"] in ("Pending", "pre-GOMU"):
            continue
        a = ath[m["athlete"]]
        km = float(m["mark"].split()[0]) * (1.609344 if m["mark"].endswith("mi") else 1)
        cats = []
        if m["overall"] == "Y":
            cats.append("overall")
        # age group needs a full birth date and start date; a year alone can be ambiguous
        if len(a["dob"]) == 10 and len(m["start"]) == 10:
            y, mo, d = map(int, a["dob"].split("-"))
            sy, smo, sd = map(int, m["start"].split("-"))
            age = sy - y - ((smo, sd) < (mo, d))
            if age >= 35:
                cats.append(str(age // 5 * 5))
        for c in cats:
            k = (m["format"], m["sex"], c)
            if k not in best or km > best[k][0]:
                best[k] = (km, a["name"])
    return best


def main():
    html = Path(sys.argv[1]).read_text(encoding="utf-8") if len(sys.argv) > 1 else \
        urllib.request.urlopen(URL, timeout=30).read().decode("utf-8", "replace")
    m = re.search(r"IAU Records \(updated on (.+?)\)", html, re.S)
    print(f"IAU records page: updated {re.sub(r'<[^>]+>|\s+', ' ', m[1]).strip() if m else '(date not found)'}\n")
    iau, mine = iau_records(html), ours()
    if not iau:
        print("Could not find the 48h/6-day tables — the page layout may have changed.")
        return 2
    diffs = 0
    for k in sorted(iau, key=lambda k: (k[0], k[1], k[2] != "overall", k[2].zfill(3))):
        r = iau[k]
        o = mine.get(k)
        if r["mark"] is None:
            print(f"? {k}: could not read mark {r['raw']!r}"); diffs += 1
        elif not o or abs(o[0] - r["mark"]) > 0.002:
            diffs += 1
            print(f"NEW  {k[0]} {k[1]}{'' if k[2] == 'overall' else k[2]} {r['label']}: IAU has "
                  f"{r['mark']:.3f} km {r['athlete']} ({r['country']}), {r['venue']}, {r['date']}"
                  f" — ours: {f'{o[0]:.3f} km {o[1]}' if o else 'none'}")
    for k in sorted(set(mine) - set(iau)):
        print(f"ONLY OURS {k}: {mine[k][0]:.3f} km {mine[k][1]}"); diffs += 1
    print(f"\n{diffs} difference(s).")
    return 1 if diffs else 0


if __name__ == "__main__":
    sys.exit(main())
