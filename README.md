# GOMU records

The records live in three CSV files; everything on the website is generated from them.

| File | One row per | Notes |
|---|---|---|
| `data/athletes.csv` | athlete | `id` is used in marks.csv. `duv_id` is the number in a DUV `getresultperson.php?runner=` link; if DUV has the athlete twice (as with Kouros, listed under GRE and AUS), give both separated by a space. |
| `data/marks.csv` | ratified (or pending) mark | Never delete a superseded record: add the new one and the old one moves into the progression. |
| `data/formats.csv` | format / checkpoint | Standard formats and every non-standard checkpoint. `ratified_by` = IAU for formats where GOMU follows IAU; `age_groups` = N for formats without age-group records. To drop a format entirely, delete its line and its marks. |

## How GOMU ratifies marks

A mark is ratified on a record application with supporting evidence, except for two cases: marks set at a GOMU World Championship and splits within records ratified by the IAU, such as four days in a 6-day race or 300 km in a 48-hour race. Once ratified by the IAU and certified lap splits are available, they are considered valid. The spreadsheet's old "IAU split" status is recorded here as `GOMU`.

## What belongs in the tables

Only three kinds of marks go into `marks.csv`:

- marks ratified by GOMU, or by IAU for 48 hours and 6 days;
- GOMU's `Initial` marks, the best marks known when GOMU began keeping records, based largely on data obtained from statisticians Andy Milroy and Sahishnu Szczesiul;
- `pre-GOMU` historical marks from before modern record-keeping, such as Davy Crockett's progressions.

DUV is for cross-checking only (dates, venues, birth dates, and athlete IDs). Its all-time lists include marks that were never ratified or could not be, so a mark is never added just because DUV ranks it as a best.

## Adding a record

Add one line to `marks.csv`:

- `format` — e.g. `6d`, `1000mi`, `ns-7d`, `ns-700mi`, `ns-1100km`
- `sex` — `W` or `M`; `athlete` — an id from athletes.csv (add the athlete first if new)
- `mark` — for timed formats, the distance in the unit the race measured it: `436.371` (km) or `807 mi`. The other unit is shown converted and rounded down to 3 places; time for distance formats (`10d 10:30:36`)
- Pending claims that would beat the current record are listed in grey at the top of a progression, outside the progression itself: no improvement figure and no point on the chart.
- `status` — `pre-GOMU`, `Initial`, `GOMU`, `IAU` or `Pending`. `pre-GOMU` is a historical world record from Davy Crockett's progressions; it counts only toward the overall world record progression, never toward age groups. An `Initial` mark that is also marked overall but had already lost the overall record when GOMU began (Schwerk's 3100-mile marks, for example) stays `Initial` as an age-group record and is shown as pre-GOMU, a world best, in the overall progression; the build works this out, and its `start` may be just `YYYY` or `YYYY-MM`
- `overall` — `Y` if it is (or was) an overall record. Age-group records need nothing extra: the age group comes from the athlete's date of birth and the start date.
- `country` (at the time of the race), `venue`, `start`, `end` (YYYY-MM-DD), `surface` (road/track/indoor), `split` (`Y` for an intermediate mark in a longer race)
- optional: `duv_event`, `ratified` (date; in an overall progression a mark sorts by this date instead of its start, so a mark ratified late follows a lesser, later mark that was ratified first, as with Rex and Eckert at 6 days), `source` (internal: where the mark came from; not shown on the site), `notes` (shown on the site as a footnote to the mark)

One line covers every table the mark belongs in: a 46-year-old's world record is automatically also the W45 record.
To ratify a pending mark, change `Pending` to `GOMU`.

## Building

    python3 scripts/build.py     # checks the data, writes site/data.js and build_report.md

Then open `site/index.html` to preview (it works straight from the folder; no server needed).
To print or save a PDF, use the browser's Print on the Standard or Non-standard page. Pushing to `main` on GitHub builds and publishes the site automatically
(Settings → Pages → Source: GitHub Actions).

## IAU check

    python scripts/iau_check.py

Compares IAU's 48h and 6-day records with ours and lists differences. It also runs every Monday on GitHub;
a failed run means there is something to review.

## Race links

`duv_event` in `data/marks.csv` is the DUV event ID of the race; the site links each mark's place to that race's results. For a split, it is the DUV split event when DUV has one for that distance, otherwise the full race. Marks from the 1800s, and a few races DUV doesn't have yet, have none.

## DUV check

Every Monday, `scripts/duv_check.py` reads DUV's rankings for this year and last year at 72 hours, 10 days, 1000 km and 1000 miles, and lists the best mark in each category that beats the current GOMU record, overall or in its age group, or would be the first in an age group. If it finds any, the run fails, so GitHub emails you; the run's summary page has the list, with links to DUV. Nothing changes by itself: a mark goes into `marks.csv` only once ratified. To stop a mark being reported (one you have dealt with or decided against), add its DUV event and runner ids to `data/duv_ignore.csv`. Run it any time from the repository's Actions tab ("Run workflow"), or locally with `python scripts/duv_check.py 2025 2026`.

## Links into the site

`#standard`, `#std-6d`, `#nonstandard`, `#ns-miles`, `#athlete-rex-stine`, `#prog-48h-W-overall`, `#prog-6d-M-60`
