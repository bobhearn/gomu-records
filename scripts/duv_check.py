#!/usr/bin/env python3
"""Look for DUV results that would be new GOMU records at 72h, 10d, 1000 km and 1000 mi.

    python scripts/duv_check.py              # this year and last year
    python scripts/duv_check.py 2024 2025    # chosen years

Reads DUV's yearly rankings (statistik.d-u-v.org) and compares each mark with
the current records in site/data.js, overall and by age group. A mark that
beats a record, or would be the first in an age group, is reported for review:
it becomes a record only once GOMU ratifies it (see README). Nothing is
changed automatically. Exit code 1 means there is something to review.

Marks already in data/marks.csv (pending ones included) are not reported, nor
are marks listed in data/duv_ignore.csv, nor tiny timing differences between
DUV and a record that the same athlete holds.
"""
import csv
import json
import re
import sys
import time
import urllib.request
from datetime import date
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DUV = "https://statistik.d-u-v.org/"
LIST = DUV + "getintbestlist.php?dist={dist}&year={year}&gender={sex}&cat=all&nat=all&label=&hili=none&tt=netto&language=EN"
FORMATS = {"72h": "72h", "10d": "10d", "1000km": "1000km", "1000mi": "1000mi"}   # our id -> DUV's
SAME_ATHLETE_SLACK_KM = 0.01     # DUV and our figure for the same mark may differ this much
SAME_ATHLETE_SLACK_SEC = 60


class Rows(HTMLParser):
    """Collect each table row's cell texts and the runner and event ids it links to."""

    def __init__(self):
        super().__init__()
        self.rows, self.row, self.cell = [], None, None

    def handle_starttag(self, tag, attrs):
        if tag == "tr":
            self.row = {"cells": [], "runner": "", "event": ""}
        elif tag == "td" and self.row is not None:
            self.cell = []
        elif tag == "a" and self.row is not None:
            href = dict(attrs).get("href") or ""
            for key in ("runner", "event"):
                m = re.search(key + r"=(\d+)", href)
                if m:
                    self.row[key] = m.group(1)

    def handle_endtag(self, tag):
        if tag == "td" and self.cell is not None and self.row is not None:
            self.row["cells"].append(re.sub(r"\s+", " ", "".join(self.cell)).replace("\xa0", " ").strip())
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.rows.append(self.row)
            self.row = None

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)


def secs(t):
    m = re.fullmatch(r"(?:(\d+)d )?(\d+):(\d\d):(\d\d)", t.strip())
    return None if not m else int(m.group(1) or 0) * 86400 + int(m.group(2)) * 3600 + int(m.group(3)) * 60 + int(m.group(4))


def parse_list(html):
    """DUV ranking rows as dicts. Time lists (1000 km, 1000 mi) have one more column than distance lists."""
    p = Rows()
    p.feed(html)
    out = []
    for r in p.rows:
        c = r["cells"]
        if len(c) < 11 or not r["runner"]:
            continue
        perf = c[1]
        if perf.endswith(" km"):
            o, val, shown = 0, float(perf[:-3]), perf
        elif perf.endswith(" h") and secs(perf[:-2]) is not None:
            o, val, shown = 1, -secs(perf[:-2]), perf[:-2]   # negated so that larger is always better
        else:
            continue
        if len(c) < 11 + o:
            continue
        out.append(dict(val=val, shown=shown, flags=c[3 + o], name=c[4 + o], nat=c[5 + o], dob=c[6 + o],
                        cat=c[7 + o], date=c[9 + o], venue=c[10 + o], runner=r["runner"], event=r["event"]))
    return out


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": "GOMU records check (github.com/bobhearn/gomu-records)"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return resp.read().decode("utf-8", "replace")


def load_site():
    text = (ROOT / "site" / "data.js").read_text(encoding="utf-8")
    return json.loads(text[text.index("{"):text.rindex("}") + 1])


def value(m):
    return float(m["km"]) if "km" in m else -secs(m["time"])


def main(years):
    G = load_site()
    marks, athletes = G["marks"], G["athletes"]
    duv_of = {aid: set((a.get("duv") or "").split()) for aid, a in athletes.items()}
    ignore = set()
    p = ROOT / "data" / "duv_ignore.csv"
    if p.exists():
        for r in csv.DictReader(p.open(encoding="utf-8")):
            ignore.add((r["duv_event"].strip(), r["duv_runner"].strip()))

    found = []
    for fid, dist in FORMATS.items():
        for sex in ("W", "M"):
            rows = {r["cat"]: r for r in G["tables"].get(f"{fid}/{sex}", [])}
            ours = [m for m in marks if m["f"] == fid and m["sex"] == sex]
            for year in years:
                html = fetch(LIST.format(dist=dist, year=year, sex=sex))
                time.sleep(1)
                for x in parse_list(html):
                    if (x["val"] > 0) != fid.endswith(("h", "d")):   # a distance list for 72h/10d, a time list otherwise
                        continue
                    x["ignored"] = (x["event"], x["runner"]) in ignore
                    slack = SAME_ATHLETE_SLACK_KM if x["val"] > 0 else SAME_ATHLETE_SLACK_SEC
                    # already in our data (any status), allowing for small differences in the figures
                    if any(x["runner"] in duv_of[m["a"]] and abs(value(m) - x["val"]) <= slack for m in ours):
                        continue
                    m = re.fullmatch(r"[WM](\d\d)", x["cat"])
                    cats = ["overall"] + ([m.group(1)] if m and int(m.group(1)) >= 35 else [])
                    for cat in cats:
                        row = rows.get(cat)
                        cur = [marks[i] for i in (row["current"] if row else [])]
                        if cur and x["val"] <= value(cur[0]):
                            continue
                        if cat == "overall" and not cur:
                            continue
                        found.append((fid, sex, cat, x, cur[0] if cur else None))

    # Report only the best candidate in each category: a lesser one is no record either way,
    # and a category whose best candidate is on the ignore list has nothing new.
    best = {}
    for f in found:
        k = f[:3]
        if k not in best or f[3]["val"] > best[k][3]["val"]:
            best[k] = f
    found = [f for f in best.values() if not f[3]["ignored"]]
    if not found:
        print(f"DUV check ({', '.join(map(str, years))}): nothing new. 72h, 10d, 1000 km and 1000 mi checked.")
        return 0
    print(f"# DUV check: {len(found)} possible record(s) to review\n")
    print("Each is a DUV result that beats the current GOMU record, or would be the first in its age group. "
          "It becomes a record only once ratified (GOMU World Championship marks need no application). "
          "To stop a mark being reported, add its DUV event and runner ids to data/duv_ignore.csv.\n")
    print("| Event | Category | Athlete | Mark | Current record | Date | Race | DUV ids (event, runner) |")
    print("|---|---|---|---|---|---|---|---|")
    for fid, sex, cat, x, cur in found:
        catname = "overall" if cat == "overall" else f"{sex}{cat}"
        flags = f" ({x['flags']})" if x["flags"] else ""
        if cur:
            curtxt = f"{athletes[cur['a']]['name']}: {cur['km'] + ' km' if 'km' in cur else cur['time']} ({cur['start'][:4]})"
        else:
            curtxt = "none yet"
        race = f"[{x['venue']}]({DUV}getresultevent.php?event={x['event']})"
        who = f"[{x['name']}]({DUV}getresultperson.php?runner={x['runner']}), {x['nat']}"
        print(f"| {fid} | {catname} | {who} | {x['shown']}{flags} | {curtxt} | {x['date']} | {race} | {x['event']}, {x['runner']} |")
    print("\nFlags: S = split from a longer race, I = indoor, T = track.")
    return 1


if __name__ == "__main__":
    this = date.today().year
    years = [int(a) for a in sys.argv[1:]] or [this - 1, this]
    sys.exit(main(years))
