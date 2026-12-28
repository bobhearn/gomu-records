{
const D = window.GOMU;
const F = Object.fromEntries(D.formats.map(f => [f.id, f]));
const A = D.athletes, M = D.marks;
const app = document.getElementById('app');
const MON = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
const SEX = {W: 'Women', M: 'Men'};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const fold = s => s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const pd = s => s ? {y: +s.slice(0,4), m: +s.slice(5,7) - 1, d: +s.slice(8,10)} : null;

function dates(m) {
  const a = pd(m.start), b = pd(m.end);
  if (!a) return '';
  if (m.start.length === 4) return m.start;                 // historical marks: year only
  if (m.start.length === 7) return `${MON[a.m]} ${a.y}`;    // or month and year
  if (!b) return `${a.d} ${MON[a.m]} ${a.y}`;
  if (a.y !== b.y) return `${a.d} ${MON[a.m]} ${a.y} – ${b.d} ${MON[b.m]} ${b.y}`;
  if (a.m !== b.m) return `${a.d} ${MON[a.m]} – ${b.d} ${MON[b.m]} ${a.y}`;
  return a.d === b.d ? `${a.d} ${MON[a.m]} ${a.y}` : `${a.d}–${b.d} ${MON[a.m]} ${a.y}`;
}
const born = a => a.dob ? (a.dob.length === 4 ? a.dob : (p => `${p.d} ${MON[p.m]} ${p.y}`)(pd(a.dob))) : '';
const catLabel = (f, sex, cat) => cat === 'overall'
  ? (f.kind === 'standard' ? `${f.ratified_by} ${f.overall_label}` : 'WR')
  : `${sex}${cat}`;
const progHref = (fid, sex, cat) => `#prog-${fid}-${sex}-${cat}`;
const agesHref = (fid, sex) => `#ages-${fid}-${sex}`;
const CHART_ICON = '<svg viewBox="0 0 20 20" width="24" height="24" aria-hidden="true"><path d="M2 17.5h16" stroke="currentColor" stroke-width="1.6" fill="none"/><rect x="3.5" y="5" width="3" height="11" rx=".5"/><rect x="8.5" y="8" width="3" height="8" rx=".5"/><rect x="13.5" y="11" width="3" height="5" rx=".5"/></svg>';
const athLink = id => `<a href="#athlete-${esc(id)}">${esc(A[id].name)}</a>`;
// m.wb: an Initial age-group record that was only a pre-GOMU world best overall
// place, linked to the race's DUV results where known
const venue = m => m.duv_event ? `<a class="race" href="https://statistik.d-u-v.org/getresultevent.php?event=${encodeURIComponent(m.duv_event)}" target="_blank" rel="noopener" title="Race results on DUV">${esc(m.venue)}</a>` : esc(m.venue);
const status = (m, overall) => { const s = overall && m.wb ? 'pre-GOMU' : m.status; return `<span class="st ${esc(s)}">${esc(s)}</span>`; };
const surface = m => `${esc(m.surface || '')}${m.split ? ' <span class="split">split</span>' : ''}`;
const markCells = (f, m, ref = '') => f.measure === 'distance'
  ? `<td class="n">${esc(m.km)}${ref}</td><td class="n">${esc(m.mi)}</td>`
  : `<td class="n">${esc(m.time)}${ref}</td>`;
const markHead = f => f.measure === 'distance' ? '<th class="n">km</th><th class="n">mi</th>' : '<th class="n">Time</th>';
const markText = (f, m) => f.measure === 'distance' ? `${m.km} km · ${m.mi} mi` : m.time;
// footnotes: a mark's notes, numbered per table and listed under it
let noteList = [];
const noteRef = m => { const n = m.notes; if (!n) return ''; let k = noteList.indexOf(n); if (k < 0) k = noteList.push(n) - 1; return `<sup class="fn" title="${esc(n)}">${k + 1}</sup>`; };
const notesHtml = () => { const h = noteList.length ? `<ol class="notes">${noteList.map(n => `<li>${esc(n)}</li>`).join('')}</ol>` : ''; noteList = []; return h; };
const wrap = (t, title, note = '', cls = '') => `<div class="scroll"><table class="rec ${cls}">${t.replace('<thead>', `<thead><tr class="ttl"><th colspan="20"><span>${title}</span>${note ? `<small>${note}</small>` : ''}</th></tr>`)}</table></div>`;

/* ---------- standard records ---------- */
function stdTable(f, sex) {
  const rows = D.tables[`${f.id}/${sex}`];
  if (!rows) return '';
  let body = '';
  for (const r of rows) {
    const lab = catLabel(f, sex, r.cat);
    const ovr = r.cat === 'overall' ? ' ovr' : '';
    const cat = `<td class="cat"><a href="${progHref(f.id, sex, r.cat)}" title="Record progression">${esc(lab)}</a></td>`;
    if (!r.current.length) {
      body += `<tr class="none${ovr}">${cat}<td colspan="${f.measure === 'distance' ? 10 : 9}">No record</td></tr>`;
    }
    for (const id of r.current) body += stdRow(f, M[id], cat, ovr);
    for (const id of r.pending) body += stdRow(f, M[id], `<td class="cat">${esc(lab)}</td>`, ' pend');
  }
  const note = (f.ratified_by === 'IAU' ? 'GOMU follows IAU ratification' : 'Ratified by GOMU') + (f.age_groups === 'Y' ? '' : ' · no age-group records');
  const chartBtn = f.age_groups === 'Y' ? `<a class="chartbtn" href="${agesHref(f.id, sex)}" title="Chart of the records across age groups" aria-label="Chart of ${esc(f.name)} ${SEX[sex]} records across age groups">${CHART_ICON}</a>` : '';
  return `<div class="anchor" id="std-${f.id}-${sex}"></div>` + wrap(`<thead><tr><th>Category</th>${markHead(f)}<th>Athlete</th><th>Nat.</th><th>Born</th><th class="n">Age</th><th>Place</th><th>Dates</th><th>Surface</th><th>Status</th></tr></thead><tbody>${body}</tbody>`,
    `<a href="${progHref(f.id, sex, 'overall')}">${esc(f.name)} ${SEX[sex]}</a>${chartBtn}`, note, sex) + notesHtml();
}
function stdRow(f, m, cat, cls) {
  const a = A[m.a];
  return `<tr class="${cls}">${cat}${markCells(f, m, noteRef(m))}<td class="ath">${athLink(m.a)}</td><td>${esc(m.country)}</td><td class="nw">${esc(born(a))}</td><td class="n">${m.age ?? ''}</td><td>${venue(m)}</td><td class="nw">${esc(dates(m))}</td><td>${surface(m)}</td><td>${status(m)}</td></tr>`;
}
function standard(jump) {
  const fs = D.formats.filter(f => f.kind === 'standard');
  const idx = ['Time', 'Distance'].map(g => `<span><b>${g === 'Time' ? 'Timed' : 'Distance'}</b> ${fs.filter(f => f.group === g).map(f => `<a href="#std-${f.id}">${esc(f.name)}</a>`).join(' · ')}</span>`).join('');
  app.innerHTML = `<div class="hero" style="background-image:url(img/band-standard.jpg)"><h1>Standard multi-day world records</h1></div>
  <p class="lede">Overall and age-group records for each standard format. Click a category for its record progression, or an athlete for all their marks.</p>
  <p class="printonly">Updated ${esc(D.updated)}.</p>
  <nav class="index">${idx}</nav>
  <nav class="index ages"><span><b>All records for one age group</b></span>${ageNav('')}</nav>` +
  fs.map(f => `<section class="fmt" id="std-${f.id}">${stdTable(f, 'W')}${stdTable(f, 'M')}</section>`).join('');
  if (jump) document.getElementById(jump)?.scrollIntoView();
}

/* ---------- non-standard marks ---------- */
function nonstandard(jump) {
  const fs = D.formats.filter(f => f.kind === 'nonstandard');
  const groups = ['Days', 'Miles', 'Kilometers'];
  app.innerHTML = `<div class="hero" style="background-image:url(img/band-nonstandard.jpg)"><h1>Non-standard multi-day marks</h1></div>
  <p class="lede">Best marks at every day, every 100 miles and every 100 km not covered by a standard record. Click a sex label for that mark's progression.</p>
  <p class="printonly">Updated ${esc(D.updated)}.</p>
  <nav class="index">${groups.map(g => `<a href="#ns-${g.toLowerCase()}">${g}</a>`).join('')}</nav>` +
  groups.map(g => {
    const gf = fs.filter(f => f.group === g);
    const meas = gf[0].measure;
    let body = '';
    gf.forEach((f, k) => {
      const rs = ['M', 'W'].flatMap(sex => (D.tables[`${f.id}/${sex}`] || []).flatMap(r =>
        [...r.current.map(id => [sex, M[id], '']), ...r.pending.map(id => [sex, M[id], ' pend'])]));
      rs.forEach(([sex, m, cls], i) => {
        body += `<tr class="s${sex}${cls}${i === 0 ? ' grp' : ''}"${i === 0 ? ` id="${f.id}"` : ''}>${i === 0 ? `<td class="cat" rowspan="${rs.length}">${esc(f.name)}</td>` : ''}
          <td class="sx"><a class="sx-${sex}" href="${progHref(f.id, sex, 'overall')}" title="Progression">${sex}</a></td>${markCells(f, m, noteRef(m))}
          <td class="ath">${athLink(m.a)}</td><td>${esc(m.country)}</td><td class="n">${m.age ?? ''}</td><td>${venue(m)}</td><td class="nw">${esc(dates(m))}</td><td>${surface(m)}</td><td>${status(m)}</td></tr>`;
      });
    });
    return `<section class="fmt" id="ns-${g.toLowerCase()}">` +
      wrap(`<thead><tr><th>Mark at</th><th></th>${markHead(gf[0])}<th>Athlete</th><th>Nat.</th><th class="n">Age</th><th>Place</th><th>Dates</th><th>Surface</th><th>Status</th></tr></thead><tbody>${body}</tbody>`,
        `Marks at every ${g === 'Days' ? 'day' : g === 'Miles' ? '100 miles' : '100 km'}`, 'Ratified by GOMU', 'grouped') + notesHtml() + '</section>';
  }).join('');
  if (jump) document.getElementById(jump)?.scrollIntoView();
}

/* ---------- one age group across all formats ---------- */
const ageHref = (sex, cat) => `#age-${sex}${cat}`;
function ageCats(sex) {
  const cs = new Set();
  for (const [k, rows] of Object.entries(D.tables)) if (k.endsWith('/' + sex)) rows.forEach(r => r.cat !== 'overall' && cs.add(+r.cat));
  return [...cs].sort((a, b) => a - b).map(String);
}
const ageNav = (cur) => ['W', 'M'].map(sex => `<span class="sx-${sex}"><b>${SEX[sex]}</b> ${ageCats(sex).map(c =>
  sex + c === cur ? `<b class="on">${sex}${c}</b>` : `<a href="${ageHref(sex, c)}">${sex}${c}</a>`).join(' · ')}</span>`).join('');
function ageGroup(sex, cat) {
  const fs = D.formats.filter(f => f.kind === 'standard' && f.age_groups === 'Y');
  if (!ageCats(sex).includes(cat)) return notFound();
  let body = '';
  for (const f of fs) {
    const r = (D.tables[`${f.id}/${sex}`] || []).find(r => r.cat === cat);
    const fmt = `<td class="nw fmtl"><a href="${progHref(f.id, sex, cat)}" title="Record progression">${esc(f.name)}</a></td>`;
    if (!r || !r.current.length) body += `<tr class="none">${fmt}<td colspan="7" class="mute">No record yet</td></tr>`;
    for (const id of (r ? r.current : [])) body += ageRow(f, M[id], fmt, '');
    for (const id of (r ? r.pending : [])) body += ageRow(f, M[id], `<td class="nw fmtl mute">${esc(f.name)}</td>`, ' pend');
  }
  app.innerHTML = `<p class="crumb"><a href="#standard">Standard records</a></p>
  <div class="head"><h1>${SEX[sex]} ${esc(cat)}–${+cat + 4}: all records</h1></div>
  <nav class="index ages">${ageNav(sex + cat)}</nav>
  <p class="note">The current record in each standard format for this age group, by age on the first day of the race. Click a format for its progression.</p>
  <section class="fmt">` + wrap(`<thead><tr><th>Format</th><th class="n">Mark</th><th>Athlete</th><th>Nat.</th><th class="n">Age</th><th>Place</th><th>Dates</th><th>Status</th></tr></thead><tbody>${body}</tbody>`,
    `${SEX[sex]} ${esc(cat)}–${+cat + 4}`, 'records in every standard format', sex) + notesHtml() + '</section>';
}
function ageRow(f, m, fmt, cls) {
  return `<tr class="${cls}">${fmt}<td class="n nw">${esc(markText(f, m))}${noteRef(m)}</td><td class="ath">${athLink(m.a)}</td><td>${esc(m.country)}</td><td class="n">${m.age ?? ''}</td><td>${venue(m)}</td><td class="nw">${esc(dates(m))}</td><td>${status(m)}</td></tr>`;
}

/* ---------- athlete ---------- */
function athlete(id) {
  const a = A[id];
  if (!a) return notFound();
  const ms = a.marks.map(i => M[i]).sort((x, y) => F[x.f].order - F[y.f].order || (x.start || '').localeCompare(y.start || ''));
  const held = ms.reduce((n, m) => n + (m.holds ? m.holds.length : 0), 0);
  const countries = [...new Set(ms.map(m => m.country))].join(', ');
  const rows = ms.map(m => {
    const f = F[m.f];
    const cats = [];
    if (m.overall) cats.push('overall');
    const hist = m.status === 'pre-GOMU';   // historical marks count only toward the world record progression
    if (!hist && f.age_groups === 'Y' && m.ag != null) cats.push(String(m.ag));
    const holds = new Set((m.holds || []).map(h => h.split('/')[2]));
    const lab = c => hist || (c === 'overall' && m.wb) ? 'world best' : catLabel(f, m.sex, c);
    // a pending mark names the records it would set, linked to their tables
    const catHtml = m.status === 'Pending' ? cats.map(c => `<a class="old" href="${progHref(m.f, m.sex, c)}">${esc(lab(c))}</a>`).join(' ') + ' <span class="mute">pending</span>' :
      cats.map(c => holds.has(c) ? `<a class="held" href="${progHref(m.f, m.sex, c)}">${esc(lab(c))}</a>` :
        `<a class="old" href="${progHref(m.f, m.sex, c)}">${esc(lab(c))}</a>`).join(' ');
    const fmtHref = f.kind === 'standard' ? `#std-${f.id}-${m.sex}` : `#${f.id}`;
    return `<tr class="${m.status === 'Pending' ? 'pend' : ''}"><td class="nw fmtl"><a href="${fmtHref}" title="Current records for this format">${esc(f.kind === 'standard' ? f.name : 'Mark at ' + f.name)}</a></td><td class="nw">${catHtml}</td>
      <td class="n nw">${esc(markText(f, m))}${noteRef(m)}</td><td class="n">${m.age ?? ''}</td><td>${venue(m)}</td><td class="nw">${esc(dates(m))}</td><td>${surface(m)}</td><td>${status(m)}</td></tr>`;
  }).join('');
  const duvIds = (a.duv || '').split(/\s+/).filter(Boolean);
  const duv = duvIds.length ? duvIds.map((d, i) => `<a href="https://statistik.d-u-v.org/getresultperson.php?runner=${encodeURIComponent(d)}" target="_blank" rel="noopener">${i ? 'DUV (second entry)' : 'DUV results'} ↗</a>`).join('') : '<span>DUV profile not yet linked</span>';
  app.innerHTML = `<p class="crumb"><a href="#standard">Records</a></p>
  <div class="head"><h1>${esc(a.name)}</h1><div><div class="big">${held}</div><div class="mute">current record${held === 1 ? '' : 's'}</div></div></div>
  <p class="facts"><span><b>${esc(countries || a.country)}</b></span><span>${SEX[a.sex]}</span>${a.dob ? `<span>Born <b>${esc(born(a))}</b></span>` : ''}${duv}</p>
  <section class="fmt">` +
  wrap(`<thead><tr><th>Format</th><th>Records</th><th class="n">Mark</th><th class="n">Age</th><th>Place</th><th>Dates</th><th>Surface</th><th>Status</th></tr></thead><tbody>${rows}</tbody>`,
    'Marks', 'bold = current record · plain = superseded', a.sex) + notesHtml() + '</section>';
}

/* ---------- progression ---------- */
function progression(fid, sex, cat) {
  const f = F[fid], ids = D.progressions[`${fid}/${sex}/${cat}`];
  if (!f) return notFound();
  const list = (ids || []).map(i => M[i]);
  const back = f.kind === 'standard' ? `#std-${fid}` : `#ns-${f.group.toLowerCase()}`;
  const others = f.kind === 'standard' ? (D.tables[`${fid}/${sex}`] || []).map(r =>
    r.cat === cat ? `<b>${esc(catLabel(f, sex, r.cat))}</b>` : `<a href="${progHref(fid, sex, r.cat)}">${esc(catLabel(f, sex, r.cat))}</a>`).join(' · ') : '';
  const other = sex === 'W' ? 'M' : 'W';
  const cur = list[list.length - 1];
  const rows = list.slice().reverse().map((m, i, arr) => {
    const prev = arr[i + 1];
    let imp = '';
    if (prev) imp = f.measure === 'distance' ? `+${(m.km - prev.km).toFixed(3)} km · +${(m.mi - prev.mi).toFixed(3)} mi` : `−${dur(secs(prev.time) - secs(m.time))}`;
    return `<tr class="${i === 0 ? 'ovr' : ''}" data-k="${arr.length - 1 - i}"><td class="nw">${esc(dates(m))}</td>${markCells(f, m, noteRef(m))}<td class="n mute nw">${imp}</td><td class="ath">${athLink(m.a)}</td><td>${esc(m.country)}</td><td class="n">${m.age ?? ''}</td><td>${venue(m)}</td><td>${status(m, cat === 'overall')}</td></tr>`;
  }).join('');
  // pending claims that would beat the current record: shown first, set apart, not counted in the progression
  const pendIds = ((D.tables[`${fid}/${sex}`] || []).find(r => r.cat === cat) || {}).pending || [];
  const pendRows = pendIds.map(i => M[i]).map(m => `<tr class="pend"><td class="nw">${esc(dates(m))}</td>${markCells(f, m, noteRef(m))}<td></td><td class="ath">${athLink(m.a)}</td><td>${esc(m.country)}</td><td class="n">${m.age ?? ''}</td><td>${venue(m)}</td><td>${status(m)}</td></tr>`).join('');
  app.innerHTML = `<p class="crumb"><a href="${back}">${f.kind === 'standard' ? 'Standard records' : 'Non-standard marks'}</a></p>
  <div class="head"><h1>${esc(f.kind === 'standard' ? f.name : 'Mark at ' + f.name)} ${SEX[sex]}: ${esc(cat === 'overall' && f.kind !== 'standard' ? 'best mark' : catLabel(f, sex, cat))}</h1>
  ${cur ? `<div><div class="big">${esc(f.measure === 'distance' ? cur.km + ' km' : cur.time)}</div>${f.measure === 'distance' ? `<div class="big2">${esc(cur.mi)} mi</div>` : ''}<div class="mute">${esc(A[cur.a].name)}, ${esc(dates(cur))}</div></div>` : ''}</div>
  <p class="facts">${others ? `<span class="sx-${sex}">${others}</span>` : ''}<a class="sx-${other}" href="${progHref(fid, other, cat)}">${SEX[other]}</a>${f.kind === 'standard' && cat !== 'overall' ? `<a class="sx-${sex}" href="${ageHref(sex, cat)}">All ${sex}${esc(cat)} records</a>` : ''}${f.kind === 'standard' && f.age_groups === 'Y' ? `<a class="sx-${sex}" href="${agesHref(fid, sex)}">Chart across age groups</a>` : ''}</p>
  <p class="note">Progression of ratified records, newest first.${list.some((m, i) => i && (m.start || '') < (list[i - 1].start || '')) ? ' Records are in the order they were ratified, which here differs from the order they were run: see the notes.' : ''}${list.some(m => m.status === 'pre-GOMU' || (cat === 'overall' && m.wb)) ? ' Marks labelled pre-GOMU were world records before GOMU began keeping records. Most come from the progressions compiled by Davy Crockett (<a href="https://ultrarunninghistory.com" target="_blank" rel="noopener">ultrarunninghistory.com</a>); marks from the 1800s are in miles and dated only to the month or year. Others are GOMU initial age-group records that had already lost the overall record when GOMU began.' : ''}${list.some(m => m.status === 'Initial') ? ` ${cat !== 'overall' ? 'Age-group history begins with the' : 'Marks labelled Initial are the'} best marks known when GOMU began keeping records, based largely on data obtained from statisticians Andy Milroy and Sahishnu Szczesiul.` : cat !== 'overall' ? ' Age-group history begins with the best marks known when GOMU began keeping records.' : ''}</p>` +
  (cat === 'overall' && f.kind === 'standard' && list.length > 1 ? `<div class="pchart"><svg id="pchart" role="img" aria-label="Step chart of the world record over time"></svg><div class="ctip" hidden></div></div>` : '') +
  (rows ? `<section class="fmt">${wrap(`<thead><tr><th>Dates</th>${markHead(f)}<th class="n">Improvement</th><th>Athlete</th><th>Nat.</th><th class="n">Age</th><th>Place</th><th>Status</th></tr></thead><tbody>${pendRows}${rows}</tbody>`, 'Record progression', pendRows ? 'newest first · pending claims at the top, in grey' : 'newest first', sex)}${notesHtml()}</section>` : '<p>No ratified record in this category yet.</p>');
  progChart(list, f, sex, pendIds.map(i => M[i]));
}
// put the label where the line can't be: a rising record line leaves the lower right and upper left of any point empty
const placeTip = (tip, px, y, W, rising) => {
  const w = tip.offsetWidth, h = tip.offsetHeight, g = 12;
  const opts = rising ? [[px + g, y + g], [px - g - w, y - g - h], [px + g, y - g - h], [px - g - w, y + g]]
                      : [[px + g, y - g - h], [px - g - w, y + g], [px + g, y + g], [px - g - w, y - g - h]];
  const [l, t] = opts.find(([l, t]) => l >= 0 && l + w <= W && t >= -20) || opts[0];
  tip.style.left = Math.min(Math.max(l, 0), W - w) + 'px'; tip.style.top = t + 'px';
};
/* step chart of an overall world record progression */
let chartDraw = null;
const chartRO = new ResizeObserver(() => chartDraw && chartDraw());
function progChart(list, f, sex, pend = []) {
  const svg = document.getElementById('pchart');
  if (!svg) { chartDraw = null; return; }
  const dist = f.measure === 'distance';
  const yr = m => { const [y, mo] = (m.start || '').split('-').map(Number); return y + (mo ? (mo - 1) / 12 : .5); };
  // a mark ratified late, after a later-run mark, is plotted from its ratification
  const yr2 = (m, i) => i && m.ratified && (m.start || '') < (list[i - 1].start || '') ? yr({ start: m.ratified }) : yr(m);
  const pts = list.map((m, i) => [yr2(m, i), dist ? +m.km : secs(m.time) / 86400]);
  const ppts = pend.map(m => [yr(m), dist ? +m.km : secs(m.time) / 86400]);
  const now = new Date().getFullYear() + new Date().getMonth() / 12;
  chartDraw = () => {
    const W = svg.clientWidth, H = svg.clientHeight, pl = 50, pr = 14, pt = 12, pb = 26;
    let x0 = Math.floor(Math.min(...pts.map(p => p[0])) / 10) * 10;
    let lo = Math.min(...pts.concat(ppts).map(p => p[1])), hi = Math.max(...pts.concat(ppts).map(p => p[1]));
    const span = Math.max(hi - lo, dist ? 10 : .5); lo -= span * (ppts.length && !dist ? .3 : .08); hi += span * (ppts.length && dist ? .3 : .08);
    const X = v => pl + (v - x0) / (now - x0) * (W - pl - pr), Y = v => pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb);
    const nice = r => [1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find(n => r / n <= 6) || 1000;
    const ys = dist ? nice(hi - lo) : Math.max(1, Math.round(nice(hi - lo)));
    let g = '';
    for (let v = Math.ceil(lo / ys) * ys; v <= hi; v += ys) g += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${pl - 6}" y="${Y(v) + 4}" text-anchor="end">${dist ? v + ' km' : v + 'd'}</text>`;
    const xs = (now - x0) > 80 ? 20 : (now - x0) > 30 ? 10 : 5;
    for (let v = Math.ceil(x0 / xs) * xs; v <= now; v += xs) if (W > 460 || v % (xs * 2) === 0) g += `<text x="${X(v)}" y="${H - 6}" text-anchor="middle">${v}</text>`;
    let d = `M${X(pts[0][0])},${Y(pts[0][1])}`;
    for (let i = 1; i < pts.length; i++) d += `H${X(pts[i][0])}V${Y(pts[i][1])}`;
    d += `H${X(now)}`;
    g += `<path d="${d}" class="line"/>` + pts.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="3.2"/>`).join('');
    // one invisible band per record, covering the time it stood, for the hover label
    // pending claims: a grey point with a dashed rise from the line, not part of the progression
    const pendSvg = ppts.map((p, j) => { const cur = pts.filter(q => q[0] <= p[0]).pop() || pts[0];
      return `<path class="pline" d="M${X(p[0])},${Y(cur[1])}V${Y(p[1])}"/><circle class="pdot" cx="${X(p[0])}" cy="${Y(p[1])}" r="4.5"/><rect class="hit" data-p="${j}" x="${X(p[0]) - 9}" y="${Y(p[1]) - 9}" width="18" height="18"/>`; }).join('');
    g += `<path class="hl" d=""/>` + pts.map((p, i) => { const x1 = X(p[0]), x2 = X(i + 1 < pts.length ? pts[i + 1][0] : now), y = Y(p[1]);
      return `<rect class="hit" data-i="${i}" x="${x1 - 6}" y="${y - 10}" width="${Math.max(x2 - x1, 0) + 12}" height="20"/>`; }).join('');
    svg.innerHTML = g + pendSvg;
    svg._seg = i => { const x1 = X(pts[i][0]), x2 = X(i + 1 < pts.length ? pts[i + 1][0] : now), y = Y(pts[i][1]); return [x1, x2, y]; };
  };
  const tip = svg.parentNode.querySelector('.ctip');
  const show = e => {
    const pr = e.target.closest && e.target.closest('rect.hit[data-p]');
    if (pr) { const m = pend[+pr.dataset.p]; svg.querySelector('.hl')?.setAttribute('d', ''); document.querySelectorAll('.rec tr.hov').forEach(t => t.classList.remove('hov'));
      tip.innerHTML = `<b>${esc(D.athletes[m.a].name)}</b> · pending<br>${esc(dist ? `${m.km} km · ${m.mi} mi` : m.time)}<br><span>${esc(dates(m))}</span>`; tip.hidden = false;
      const box = svg.getBoundingClientRect(), py = +pr.getAttribute('y') + 9, pxx = +pr.getAttribute('x') + 9;
      // beside the point, on the side away from the edge, its bottom level with the point so it stays clear of the line below (or above, for times)
      const w = tip.offsetWidth, h = tip.offsetHeight, l = pxx + 14 + w <= box.width ? pxx + 14 : pxx - 14 - w;
      tip.style.left = Math.max(l, 0) + 'px'; tip.style.top = Math.max(dist ? py - h + 10 : py - 10, 0) + 'px'; return; }
    const r = e.target.closest && e.target.closest('rect.hit[data-i]');
    document.querySelectorAll('.rec tr.hov').forEach(t => t.classList.remove('hov'));
    if (!r) { tip.hidden = true; svg.querySelector('.hl')?.setAttribute('d', ''); return; }
    document.querySelector(`.rec tr[data-k="${r.dataset.i}"]`)?.classList.add('hov');
    const m = list[+r.dataset.i], [x1, x2, y] = svg._seg(+r.dataset.i);
    svg.querySelector('.hl').setAttribute('d', `M${x1},${y}H${x2}`);
    tip.innerHTML = `<b>${esc(D.athletes[m.a].name)}</b><br>${esc(dist ? `${m.km} km · ${m.mi} mi` : m.time)}<br><span>${esc(dates(m))}</span>`;
    tip.hidden = false;
    const box = svg.getBoundingClientRect(), px = (e.clientX ?? (box.left + (x1 + x2) / 2)) - box.left;
    placeTip(tip, px, y, box.width, dist);
  };
  svg.onpointermove = show; svg.onpointerdown = show;
  svg.onpointerleave = () => { document.querySelectorAll('.rec tr.hov').forEach(t => t.classList.remove('hov')); tip.hidden = true; svg.querySelector('.hl')?.setAttribute('d', ''); };
  svg.style.setProperty('--sx', `var(--ttl${sex})`);
  chartRO.observe(svg); chartDraw();
}
const secs = t => { const m = t.match(/(?:(\d+)d )?(\d+):(\d+):(\d+)/); return ((+(m[1] || 0) * 24 + +m[2]) * 60 + +m[3]) * 60 + +m[4]; };
const dur = s => { const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), x = s % 60;
  return (d ? d + 'd ' : '') + [h, m, x].map(v => String(v).padStart(2, '0')).join(':'); };

/* ---------- one format's records across the age groups ---------- */
function agesChart(fid, sex) {
  const f = F[fid];
  if (!f || f.kind !== 'standard' || f.age_groups !== 'Y') return notFound();
  const other = sex === 'W' ? 'M' : 'W';
  const dist = f.measure === 'distance';
  const val = m => dist ? +m.km : secs(m.time) / 86400;
  // the current record (best of any ties) and pending claims for each age group, both sexes
  const series = s => (D.tables[`${fid}/${s}`] || []).filter(r => r.cat !== 'overall').map(r => ({cat: r.cat,
    rec: r.current.map(i => M[i])[0] || null, pend: r.pending.map(i => M[i])}));
  const ovr = s => ((D.tables[`${fid}/${s}`] || []).find(r => r.cat === 'overall') || {current: []}).current.map(i => M[i])[0];
  const S = {[sex]: series(sex), [other]: series(other)};
  const cats = [...new Set([...S.W, ...S.M].map(r => +r.cat))].sort((a, b) => a - b).map(String);
  const fmts = D.formats.filter(x => x.kind === 'standard' && x.age_groups === 'Y');
  app.innerHTML = `<p class="crumb"><a href="#std-${fid}">Standard records</a></p>
  <div class="head"><h1>${esc(f.name)} ${SEX[sex]}: records by age group</h1></div>
  <p class="facts"><span class="sx-${sex}">${fmts.map(x => x.id === fid ? `<b>${esc(x.name)}</b>` : `<a href="${agesHref(x.id, sex)}">${esc(x.name)}</a>`).join(' · ')}</span><a class="sx-${other}" href="${agesHref(fid, other)}">${SEX[other]}</a></p>
  <p class="note">The current ${f.ratified_by === 'IAU' ? '' : 'GOMU '}record for each age group, with ${SEX[other].toLowerCase()}'s records in grey for comparison and the overall record as a dashed line. ${dist ? 'Higher is better.' : 'Faster times are higher.'} Hollow points are pending claims. Click a point for that age group's progression.</p>
  <div class="pchart achart"><svg id="achart" role="img" aria-label="${esc(f.name)} ${SEX[sex]} records by age group"></svg><div class="ctip" hidden></div></div>
  <div class="akey"><span class="k me"><i></i>${SEX[sex]}</span><span class="k them"><i></i>${SEX[other]}</span><span class="k ov"><i></i>Overall record</span><span class="k pd"><i></i>Pending</span></div>
  <section class="fmt">${stdTable(f, sex)}</section>`;
  const svg = document.getElementById('achart'), tip = svg.parentNode.querySelector('.ctip');
  const pts = [];   // every drawn point, for hover: [x, y, mark, sex, cat, pending]
  chartDraw = () => {
    const W = svg.clientWidth, H = svg.clientHeight, pl = 54, pr = 14, pt = 14, pb = 28;
    const vals = [sex, other].flatMap(s => [...S[s].flatMap(r => [r.rec, ...r.pend]), ovr(s)]).filter(Boolean).map(val);
    let lo = Math.min(...vals), hi = Math.max(...vals);
    const span = Math.max(hi - lo, dist ? 10 : .5); lo -= span * .06; hi += span * .06;
    const step = (W - pl - pr) / cats.length;
    // times run downward so that better marks sit higher, as they do for distances
    const X = c => pl + (cats.indexOf(c) + .5) * step, Y = v => pt + (dist ? 1 - (v - lo) / (hi - lo) : (v - lo) / (hi - lo)) * (H - pt - pb);
    const nice = r => [.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500].find(n => r / n <= 6) || 1000;
    const ys = nice(hi - lo);
    let g = '';
    for (let v = Math.ceil(lo / ys) * ys; v <= hi; v += ys) g += `<line x1="${pl}" x2="${W - pr}" y1="${Y(v)}" y2="${Y(v)}" class="grid"/><text x="${pl - 6}" y="${Y(v) + 4}" text-anchor="end">${dist ? v + ' km' : v + ' days'}</text>`;
    cats.forEach(c => g += `<text x="${X(c)}" y="${H - 8}" text-anchor="middle">${W < 520 ? c : sex + c}</text>`);
    pts.length = 0;
    // other sex first, underneath; then this sex on top
    for (const s of [other, sex]) {
      const cls = s === sex ? 'me' : 'them', o = ovr(s);
      if (o) g += `<line class="ovl ${cls}" x1="${pl}" x2="${W - pr}" y1="${Y(val(o))}" y2="${Y(val(o))}"/>` +
        (s === sex ? `<text class="ovt" x="${W - pr}" y="${Y(val(o)) - 6}" text-anchor="end">Overall ${esc(dist ? o.km + ' km' : o.time)}</text>` : '');
      const rs = S[s].filter(r => r.rec && cats.includes(r.cat));
      // join neighbouring age groups only; a missing group breaks the line
      let d = '';
      rs.forEach((r, i) => { const adj = i && cats.indexOf(r.cat) === cats.indexOf(rs[i - 1].cat) + 1; d += `${adj ? 'L' : 'M'}${X(r.cat)},${Y(val(r.rec))}`; });
      g += `<path class="aline ${cls}" d="${d}"/>`;
      for (const r of S[s]) {
        for (const m of r.pend) { pts.push([X(r.cat), Y(val(m)), m, s, r.cat, true]); g += `<circle class="apend ${cls}" cx="${X(r.cat)}" cy="${Y(val(m))}" r="${s === sex ? 5 : 4}"/>`; }
        if (r.rec) { pts.push([X(r.cat), Y(val(r.rec)), r.rec, s, r.cat, false]); g += `<circle class="adot ${cls}" cx="${X(r.cat)}" cy="${Y(val(r.rec))}" r="${s === sex ? 5.5 : 4}"/>`; }
      }
    }
    svg.innerHTML = g + '<circle class="aring" r="9" cx="-99" cy="-99"/>';
  };
  const near = e => { const b = svg.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top;
    let best = null, bd = 26 * 26;
    // this sex wins ties, so its point is picked when the two overlap
    for (const p of pts) { const dd = (p[0] - x) ** 2 + (p[1] - y) ** 2 - (p[3] === sex ? 40 : 0); if (dd < bd) { bd = dd; best = p; } }
    return best; };
  const show = e => {
    const p = near(e), ring = svg.querySelector('.aring');
    if (!p) { tip.hidden = true; ring.setAttribute('cx', -99); svg.style.cursor = ''; return; }
    const [x, y, m, s, c, pend] = p;
    ring.setAttribute('cx', x); ring.setAttribute('cy', y); ring.setAttribute('class', 'aring ' + (s === sex ? 'me' : 'them'));
    svg.style.cursor = 'pointer';
    tip.innerHTML = `<b>${esc(s + c)}${pend ? ' · pending' : ''}</b><br>${esc(dist ? `${m.km} km · ${m.mi} mi` : m.time)}<br>${esc(A[m.a].name)}${m.age != null ? `, ${m.age}` : ''}<br><span>${esc(dates(m))}</span>`;
    tip.hidden = false;
    const W = svg.clientWidth, w = tip.offsetWidth, h = tip.offsetHeight;
    tip.style.left = (x + 14 + w <= W ? x + 14 : Math.max(x - 14 - w, 0)) + 'px';
    tip.style.top = Math.max(y - h / 2, -10) + 'px';
  };
  svg.onpointermove = show;
  svg.onpointerleave = () => { tip.hidden = true; svg.querySelector('.aring')?.setAttribute('cx', -99); };
  svg.onclick = e => { const p = near(e); if (p) location.hash = progHref(fid, p[3], p[4]); };
  svg.style.setProperty('--sx', `var(--ttl${sex})`); document.querySelector('.akey').style.setProperty('--ttlCur', `var(--ttl${sex})`);
  chartRO.observe(svg); chartDraw();
}

function notFound() { app.innerHTML = '<h1>Not found</h1><p><a href="#standard">Back to the records</a></p>'; }

/* ---------- routing ---------- */
function route() {
  const h = decodeURIComponent(location.hash.slice(1)) || 'standard';
  let m, tab = 'standard';
  if (h === 'standard') standard();
  else if ((m = h.match(/^std-(.+)$/))) standard(h);
  else if (h === 'nonstandard') { tab = 'nonstandard'; nonstandard(); }
  else if ((m = h.match(/^ns-(days|miles|kilometers)$/))) { tab = 'nonstandard'; nonstandard(h); }
  else if (/^ns-\d+(d|mi|km)$/.test(h) && F[h]) { tab = 'nonstandard'; nonstandard(h); }
  else if ((m = h.match(/^athlete-(.+)$/))) { tab = ''; athlete(m[1]); }
  else if ((m = h.match(/^age-([WM])(\d+)$/))) ageGroup(m[1], m[2]);
  else if ((m = h.match(/^ages-(.+)-([WM])$/))) agesChart(m[1], m[2]);
  else if ((m = h.match(/^prog-(.+)-([WM])-(overall|\d+)$/))) { tab = F[m[1]]?.kind === 'nonstandard' ? 'nonstandard' : 'standard'; progression(m[1], m[2], m[3]); }
  else notFound();
  document.querySelectorAll('.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tab));
  if (!/^(std|ns)-/.test(h)) window.scrollTo(0, 0);
}
addEventListener('hashchange', route);
/* ---------- gomu.org menu ---------- */
{
  const nav = document.getElementById('sitenav'), btn = document.querySelector('.menu-btn');
  nav.innerHTML = '<ul>' + (window.GOMU_MENU || []).map(([t, h, sub]) => `<li${sub ? ' class="has-sub"' : ''}><a href="${esc(h)}">${esc(t)}</a>` +
    (sub ? `<button class="sub-btn" aria-label="${esc(t)} submenu" aria-expanded="false"></button><ul>` + sub.map(([t2, h2]) => `<li><a href="${esc(h2)}">${esc(t2)}</a></li>`).join('') + '</ul>' : '') + '</li>').join('') + '</ul>';
  btn.addEventListener('click', () => { const o = nav.classList.toggle('open'); btn.setAttribute('aria-expanded', o); });
  nav.addEventListener('click', e => {
    const b = e.target.closest('.sub-btn');
    if (b) { const li = b.parentElement; const o = li.classList.toggle('open'); b.setAttribute('aria-expanded', o); return; }
    if (e.target.closest('a[href^="#"]')) { nav.classList.remove('open'); nav.querySelectorAll('li.open').forEach(li => li.classList.remove('open')); }
  });
  document.addEventListener('click', e => { if (!e.target.closest('#sitenav')) nav.querySelectorAll('li.open').forEach(li => li.classList.remove('open')); });
}

document.getElementById('updated').textContent = `Updated ${D.updated}.`;
route();

/* ---------- search ---------- */
const q = document.getElementById('q'), hits = document.getElementById('hits');
// other names an athlete raced or is known under (aliases in athletes.csv) also find them
const idx = Object.entries(A).map(([id, a]) => ({id, a, t: fold(a.name + ' ' + (a.aka || '')).split(/[^a-z0-9]+/).filter(Boolean)}));
let sel = 0;
function search() {
  const terms = fold(q.value).split(/[^a-z0-9]+/).filter(Boolean);
  if (!terms.length) { hits.hidden = true; return; }
  const res = idx.filter(x => terms.every(t => x.t.some(w => w.startsWith(t)))).slice(0, 12);
  sel = 0;
  hits.innerHTML = res.length ? res.map((x, i) => `<li><a href="#athlete-${esc(x.id)}" class="${i ? '' : 'sel'}"><span>${esc(x.a.name)}</span><small>${esc(x.a.country)} · ${x.a.marks.length} mark${x.a.marks.length === 1 ? '' : 's'}</small></a></li>`).join('')
    : '<li><a><span class="mute">No athlete found</span></a></li>';
  hits.hidden = false;
}
q.addEventListener('input', search);
q.addEventListener('keydown', e => {
  const as = [...hits.querySelectorAll('a[href]')];
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault(); if (!as.length) return;
    sel = (sel + (e.key === 'ArrowDown' ? 1 : as.length - 1)) % as.length;
    as.forEach((a, i) => a.classList.toggle('sel', i === sel));
  } else if (e.key === 'Enter' && as[sel]) { location.hash = as[sel].getAttribute('href'); q.value = ''; hits.hidden = true; q.blur(); }
  else if (e.key === 'Escape') { hits.hidden = true; }
});
hits.addEventListener('click', e => { if (e.target.closest('a[href]')) { q.value = ''; hits.hidden = true; } });
document.addEventListener('click', e => { if (!e.target.closest('.search')) hits.hidden = true; });
}
