/* build-report.mjs — generates the monthly "State of Neobanks" report as
   print-designed HTML (fixed A4 pages), rendered to PDF with headless Chrome.
   run: node build-report.mjs   → writes ../reports/report-src.html

   A published edition is a dated snapshot: the PDF readers downloaded says
   "data as of 5 July 2026" and counts 357 neobanks. Reading live data.json here
   meant any later rebuild silently rewrote those figures to today's totals while
   keeping the July label — the web edition drifted to 368 against a PDF that
   still said 357. So each edition pins its own data, committed alongside it.

   Next month: set ED_SLUG and ASOF below, drop a fresh data-snapshot.json in
   report/<slug>/ (cp data.json), then rerun. The month name, the edition
   number and the edition compared against are read off disk — they used to be
   typed in alongside, and the log naming the comparison edition sat two
   editions stale because one of them moved without the others.            */
import fs from 'node:fs';
import path from 'node:path';
import { FOOTER_HTML, NAV_LINKS } from './footer.mjs';
import { withCrumbs } from './meta.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

/* ── edition constants ─────────────────────────────────────────── */
const ED_SLUG = '2027-01';
const ASOF = 'data as of 1 January 2027';

/* Every edition that has pinned its data, oldest first. An edition is a
   directory under report/ holding its own data-snapshot.json — the same
   register the sitemap reads — so its number and its predecessor follow from
   where it sits in that list rather than being typed in. */
const EDITIONS = fs.readdirSync(path.join(ROOT, 'report'), { withFileTypes: true })
  .filter(d => d.isDirectory() && /^\d{4}-\d{2}$/.test(d.name)
    && fs.existsSync(path.join(ROOT, 'report', d.name, 'data-snapshot.json')))
  .map(d => d.name).sort();
const monthName = slug => new Date(`${slug}-01T00:00:00Z`)
  .toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' });
const IDX = EDITIONS.indexOf(ED_SLUG);
if (IDX < 0) {
  console.error(`report/${ED_SLUG}/data-snapshot.json is missing — run: mkdir -p report/${ED_SLUG} && cp data.json report/${ED_SLUG}/data-snapshot.json`);
  process.exit(1);
}
const edNo = i => `№ ${String(i + 1).padStart(2, '0')}`;
const MONTH = `${monthName(ED_SLUG)} ${ED_SLUG.slice(0, 4)}`;
/* the month after this edition — the outlook chapter and the "next edition"
   note used to type it, and both still said September in the October edition */
const NEXT_SLUG = (() => { const [y, m] = ED_SLUG.split('-').map(Number); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; })();
const NEXT_MONTH = `${monthName(NEXT_SLUG)} ${NEXT_SLUG.slice(0, 4)}`;
const EDITION = edNo(IDX);
const PREV_SLUG = IDX > 0 ? EDITIONS[IDX - 1] : null;

const SNAPSHOT = path.join(ROOT, 'report', ED_SLUG, 'data-snapshot.json');
const DATA_SRC = SNAPSHOT;
const SNAP = JSON.parse(fs.readFileSync(DATA_SRC, 'utf8'));
const E = SNAP.entities;
/* The snapshot's own graveyard is the record of deaths. A name that left the
   active list without entering it was renamed or merged, not shut down —
   September's edition counted Sling Money's rebrand to Morse as a death. */
const GRAVE = new Set((SNAP.graveyard || []).map(g => g.name));
console.log(`edition ${ED_SLUG}: ${E.length} entities from ${path.relative(ROOT, DATA_SRC)}`);

/* ── previous edition, for month-over-month deltas ─────────────────
   A prior snapshot committed under report/<slug>/ lets this edition report
   real deltas. № 01 had no predecessor and P stays null (rows fall back to —). */
const EDITION_PREV = PREV_SLUG ? edNo(IDX - 1) : null;
const PREV_MONTH = PREV_SLUG ? monthName(PREV_SLUG) : null;
const PREV_SRC = PREV_SLUG ? path.join(ROOT, 'report', PREV_SLUG, 'data-snapshot.json') : null;
const P = PREV_SRC ? JSON.parse(fs.readFileSync(PREV_SRC, 'utf8')).entities : null;
const cntBy = (arr, fn) => arr.filter(fn).length;
const delta = (now, prev) => prev == null ? '—' : now - prev > 0 ? `+${now - prev}` : now - prev < 0 ? `${now - prev}` : '±0';
const prevN = P ? P.length : null;
const prevCat = c => P ? cntBy(P, e => e.category === c) : null;
const nowNames = new Set(E.map(e => e.name)), prevNames = P ? new Set(P.map(e => e.name)) : new Set();
const added = P ? E.filter(e => !prevNames.has(e.name)).map(e => e.name).sort() : [];
const removed = P ? P.filter(e => !nowNames.has(e.name)).map(e => e.name).sort() : [];
/* name the edition actually compared against — this said 2026-07 for two
   editions running, because it was written as a literal and the constant above
   moved without it. A log line that lies about its own source is worse than no
   log line: it is the thing you check the numbers against. */
if (P) console.log(`month-over-month vs ${path.basename(path.dirname(PREV_SRC))}: ${prevN} → ${E.length} (+${added.length} / -${removed.length})`);

const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ── stats ─────────────────────────────────────────────────────── */
const N = E.length;
const byCat = { traditional: [], hybrid: [], 'web3-native': [] };
E.forEach(e => byCat[e.category].push(e));
const T = byCat.traditional.length, H = byCat.hybrid.length, W = byCat['web3-native'].length;

const years = {};
E.forEach(e => { const y = e.founded < 2010 ? 2009 : e.founded; years[y] = (years[y] || 0) + 1; });
const yearArr = Object.entries(years).map(([y, n]) => [Number(y), n]).sort((a, b) => a[0] - b[0]);

const REGIONS = ['Europe', 'Asia', 'North America', 'Latin America', 'Africa', 'MENA', 'Oceania'];
const regCount = Object.fromEntries(REGIONS.map(r => [r, E.filter(e => e.active_regions.includes(r)).length]));
const regByCat = Object.fromEntries(REGIONS.map(r => [r, {
  T: E.filter(e => e.active_regions.includes(r) && e.category === 'traditional').length,
  H: E.filter(e => e.active_regions.includes(r) && e.category === 'hybrid').length,
  W: E.filter(e => e.active_regions.includes(r) && e.category === 'web3-native').length,
}]));

const cust = {};
E.forEach(e => cust[e.custody] = (cust[e.custody] || 0) + 1);
const regTypes = Object.entries(E.reduce((m, e) => (m[e.regulation_type] = (m[e.regulation_type] || 0) + 1, m), {})).sort((a, b) => b[1] - a[1]);
const licBanks = cntBy(E, e => e.regulation_type === 'Licensed bank');
const partnerBanks = cntBy(E, e => e.regulation_type === 'Partner-bank model');
const f2025 = cntBy(E, e => e.founded === 2025);
const peakYr = [...yearArr].filter(([y]) => y >= 2010).sort((a, b) => b[1] - a[1])[0]; /* [year, count] of the founding peak */

const stables = E.filter(e => e.stablecoins).length;
const stByCat = { T: byCat.traditional.filter(e => e.stablecoins).length, H: byCat.hybrid.filter(e => e.stablecoins).length, W: byCat['web3-native'].filter(e => e.stablecoins).length };
const noKyc = E.filter(e => e.kyc === 'No');
const noKycCards = noKyc.filter(e => e.card_network).map(e => e.name);
const cardOnly = E.filter(e => e.kyc === 'Card only').length;
const visa = E.filter(e => e.card_network?.includes('Visa')).length;
const mc = E.filter(e => e.card_network?.includes('MC')).length;
const noCard = E.filter(e => !e.card_network || e.card_network === '—').length;
const cashback = E.filter(e => e.cashback).length;
const yieldN = E.filter(e => e.yield).length;
const termsN = E.filter(e => e.terms_url).length;
const xN = E.filter(e => e.x_handle).length;

const niches = Object.entries(E.reduce((m, e) => { if (e.audience !== 'general') m[e.audience] = (m[e.audience] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]);
const nOf = k => niches.find(([n]) => n === k)?.[1] ?? 0; /* count for one named niche */
const nicheTotal = niches.reduce((s, [, n]) => s + n, 0);
/* Figures that used to be typed into the prose. Nubank's sat at "131M" in
   three places for a month after the dataset moved to 139M; the niche share
   printed 33% beside a table on the same page saying 34%. */
const nubankM = E.find(e => e.name === 'Nubank')?.reported_users?.value_millions ?? null;
const stTradPct = (stByCat.T / T * 100).toFixed(1);

const topUsers = E.filter(e => e.reported_users?.value_millions)
  .sort((a, b) => b.reported_users.value_millions - a.reported_users.value_millions).slice(0, 20);

const w2020s = E.filter(e => e.category === 'web3-native' && e.founded >= 2020).length;
const all2020s = E.filter(e => e.founded >= 2020).length;
const cohortPct = (d, fn) => { const c = E.filter(e => e.founded >= d && e.founded < d + 10); return c.length ? Math.round(c.filter(fn).length / c.length * 100) : 0; };
const sc2020pct = cohortPct(2020, e => /self-custod/i.test(e.custody || '')), sc2010pct = cohortPct(2010, e => /self-custod/i.test(e.custody || ''));
/* typed figures went stale one by one (2.7%, "a quarter of the peak", "two MPC
   entries"), so the prose reads them from here */
const stTpct = (stByCat.T / T * 100).toFixed(1);
const SC = a => cntBy(a, e => /self-custod/i.test(e.custody || '') && !/^Mixed/.test(e.custody));
const scNow = SC(E), scPrev = P ? SC(P) : null, wPrev = prevCat('web3-native');
const MPCn = cust['MPC self-custodial'] || 0;
const WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const word = k => WORD[k] ?? String(k);
/* months since the edition compared against: one is a normal month */
const GAP = PREV_SLUG ? (+ED_SLUG.slice(0, 4) - +PREV_SLUG.slice(0, 4)) * 12 + +ED_SLUG.slice(5) - +PREV_SLUG.slice(5) : 1;
/* owners, pinned with the edition like the data */
const OWN_SRC = path.join(ROOT, 'report', ED_SLUG, 'owners-snapshot.json');
const OWNERS = fs.existsSync(OWN_SRC) ? JSON.parse(fs.readFileSync(OWN_SRC, 'utf8')) : null;
const w2020pct = Math.round(w2020s / all2020s * 100), w2010pct = cohortPct(2010, e => e.category === 'web3-native');

/* ── palette / css ─────────────────────────────────────────────── */
const CSS = `
@page{size:A4;margin:0}
*{box-sizing:border-box;margin:0;padding:0}
:root{--bg:#0A0A10;--panel:#12121A;--panel2:#171722;--line:#23232F;--text:#EDEDF2;--muted:#9E9EAE;--dim:#828292;--t:#89B0FF;--h:#D075FF;--w:#BAF24A;--acc:#FF5C16}
body{font-family:'Space Grotesk',system-ui,sans-serif;background:#333;color:var(--text)}
.page{width:210mm;height:297mm;background:var(--bg);position:relative;overflow:hidden;page-break-after:always;padding:20mm 18mm 16mm}
.pfoot{position:absolute;left:18mm;right:18mm;bottom:8mm;display:flex;justify-content:space-between;font-family:'Noto Sans Mono',monospace;font-size:7.5pt;color:var(--dim);border-top:.4pt solid var(--line);padding-top:3mm}
.pfoot b{color:var(--muted);font-weight:500}
.eyebrow{font-family:'Noto Sans Mono',monospace;font-size:8pt;letter-spacing:2.5px;text-transform:uppercase;color:var(--acc);margin-bottom:6mm}
.eyebrow::before{content:"—— "}
h1{font-size:26pt;letter-spacing:-1px;line-height:1.1;margin-bottom:6mm}
h1 em{font-style:normal;color:var(--acc)}
h2{font-size:15pt;letter-spacing:-.3px;margin:7mm 0 3.5mm}
h3{font-size:11pt;margin:5mm 0 2.5mm}
p{font-size:9.6pt;line-height:1.62;color:#C9C9D4;margin-bottom:3.4mm}
p b,li b{color:var(--text)}
ul,ol{margin:0 0 3.5mm 5mm}
li{font-size:9.6pt;line-height:1.6;color:#C9C9D4;margin-bottom:1.6mm}
table{width:100%;border-collapse:collapse;margin:2mm 0 4mm;font-size:8.6pt}
th{font-family:'Noto Sans Mono',monospace;font-size:7pt;letter-spacing:1px;text-transform:uppercase;color:var(--dim);text-align:left;padding:1.8mm 2mm;border-bottom:.5pt solid var(--line)}
td{padding:1.7mm 2mm;border-bottom:.4pt solid var(--line);color:#C9C9D4;vertical-align:top}
td:first-child{color:var(--text)}
.mono{font-family:'Noto Sans Mono',monospace}
.statrow{display:flex;gap:6mm;margin:5mm 0}
.stat{flex:1;background:var(--panel);border:.5pt solid var(--line);border-radius:3mm;padding:5mm}
.stat .n{font-family:'Noto Sans Mono',monospace;font-size:20pt;font-weight:700;letter-spacing:-1px}
.stat .l{font-family:'Noto Sans Mono',monospace;font-size:6.6pt;color:var(--dim);letter-spacing:1.4px;text-transform:uppercase;margin-top:1.4mm}
.ct{color:var(--t)}.ch{color:var(--h)}.cw{color:var(--w)}.ca{color:var(--acc)}
.callout{background:var(--panel);border:.5pt solid var(--line);border-left:1mm solid var(--acc);border-radius:2.5mm;padding:4mm 5mm;margin:4mm 0}
.callout .k{font-family:'Noto Sans Mono',monospace;font-size:6.8pt;letter-spacing:1.6px;text-transform:uppercase;color:var(--acc);display:block;margin-bottom:1.6mm}
.callout p{margin:0;font-size:9pt}
.quote{font-size:13pt;line-height:1.5;color:var(--text);border-left:1mm solid var(--acc);padding-left:5mm;margin:6mm 0}
a{color:var(--acc);text-decoration:none}
.chartbox{background:var(--panel);border:.5pt solid var(--line);border-radius:3mm;padding:5mm;margin:4mm 0}
.chartbox .ct2{font-family:'Noto Sans Mono',monospace;font-size:7.4pt;letter-spacing:1.4px;text-transform:uppercase;color:var(--muted);margin-bottom:3.5mm}
.src{font-family:'Noto Sans Mono',monospace;font-size:6.8pt;color:var(--dim);margin-top:2.5mm}
.toc td{padding:2.1mm 2mm;font-size:10pt}
.toc .pg{font-family:'Noto Sans Mono',monospace;color:var(--acc);text-align:right}
.cover{display:flex;flex-direction:column;justify-content:space-between}
.bigbar{position:absolute;left:0;right:0;bottom:0;height:5mm;display:flex}
.applist td{font-size:7.4pt;padding:1.1mm 1.6mm;line-height:1.3}
.applist th{font-size:6.4pt;padding:1.4mm 1.6mm}
.two{columns:2;column-gap:7mm}
.two p{break-inside:avoid-column}
.findnum{font-family:'Noto Sans Mono',monospace;font-size:22pt;font-weight:700;color:var(--acc);line-height:1}
.finding{display:flex;gap:5mm;margin-bottom:5.5mm}
.finding p{margin:0;font-size:9.2pt}
.finding h3{margin:0 0 1.5mm}
.reflist li{font-size:8.6pt;margin-bottom:2.2mm;color:var(--muted)}
.reflist b{color:var(--text)}
`;

/* ── svg chart helpers ─────────────────────────────────────────── */
function hbar(rows, { width = 640, barH = 22, gap = 10, labelW = 150, color = '#FF5C16', valFmt = v => v } = {}) {
  const max = Math.max(...rows.map(r => r[1]));
  const h = rows.length * (barH + gap);
  const items = rows.map(([label, v, c], i) => {
    const y = i * (barH + gap);
    const w = Math.max(3, (v / max) * (width - labelW - 70));
    return `<text x="${labelW - 8}" y="${y + barH / 2 + 4}" text-anchor="end" font-family="Noto Sans Mono,monospace" font-size="11" fill="#8A8A9A">${esc(label)}</text>
<rect x="${labelW}" y="${y}" width="${w}" height="${barH}" rx="3" fill="${c || color}"/>
<text x="${labelW + w + 8}" y="${y + barH / 2 + 4}" font-family="Noto Sans Mono,monospace" font-size="12" font-weight="bold" fill="#EDEDF2">${valFmt(v)}</text>`;
  }).join('\n');
  return `<svg viewBox="0 0 ${width} ${h}" width="100%" xmlns="http://www.w3.org/2000/svg">${items}</svg>`;
}

function vbars(pairs, { width = 660, height = 210, color = '#FF5C16', highlight = {} } = {}) {
  const max = Math.max(...pairs.map(p => p[1]));
  const bw = width / pairs.length;
  const items = pairs.map(([label, v], i) => {
    const bh = Math.max(2, (v / max) * (height - 46));
    const x = i * bw;
    return `<rect x="${x + 2}" y="${height - 28 - bh}" width="${bw - 4}" height="${bh}" rx="2.5" fill="${highlight[label] || color}"/>
<text x="${x + bw / 2}" y="${height - 34 - bh}" text-anchor="middle" font-family="Noto Sans Mono,monospace" font-size="10.5" fill="#EDEDF2">${v}</text>
<text x="${x + bw / 2}" y="${height - 12}" text-anchor="middle" font-family="Noto Sans Mono,monospace" font-size="9" fill="#828292">${esc(label)}</text>`;
  }).join('\n');
  return `<svg viewBox="0 0 ${width} ${height}" width="100%" xmlns="http://www.w3.org/2000/svg">${items}</svg>`;
}

function donut(segs, { size = 190, hole = 62, legendX = 230 } = {}) {
  const total = segs.reduce((s, x) => s + x[1], 0);
  const cx = size / 2, cy = size / 2, r = size / 2 - 4;
  let a0 = -Math.PI / 2, paths = '';
  segs.forEach(([label, v, color]) => {
    const a1 = a0 + (v / total) * Math.PI * 2;
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const x0 = cx + r * Math.cos(a0), y0 = cy + r * Math.sin(a0);
    const x1 = cx + r * Math.cos(a1), y1 = cy + r * Math.sin(a1);
    paths += `<path d="M${cx},${cy} L${x0.toFixed(1)},${y0.toFixed(1)} A${r},${r} 0 ${large} 1 ${x1.toFixed(1)},${y1.toFixed(1)} Z" fill="${color}"/>`;
    a0 = a1;
  });
  const legend = segs.map(([label, v, color], i) =>
    `<rect x="${legendX}" y="${28 + i * 34}" width="14" height="14" rx="3" fill="${color}"/>
<text x="${legendX + 22}" y="${40 + i * 34}" font-family="Noto Sans Mono,monospace" font-size="13" fill="#EDEDF2">${esc(label)}</text>
<text x="${legendX + 22}" y="${56 + i * 34}" font-family="Noto Sans Mono,monospace" font-size="11" fill="#8A8A9A">${v} · ${(v / total * 100).toFixed(1)}%</text>`).join('');
  return `<svg viewBox="0 0 480 ${size + 10}" width="78%" xmlns="http://www.w3.org/2000/svg">${paths}<circle cx="${cx}" cy="${cy}" r="${hole}" fill="#12121A"/><text x="${cx}" y="${cy + 6}" text-anchor="middle" font-family="Noto Sans Mono,monospace" font-size="22" font-weight="bold" fill="#EDEDF2">${total}</text>${legend}</svg>`;
}

/* ── page machinery ────────────────────────────────────────────── */
const pages = [];
let tocEntries = [];
function page(html, { footer = true, cls = '' } = {}) {
  pages.push({ html, footer, cls });
  return pages.length;             // 1-based page number
}
function chapter(title) { tocEntries.push([title, pages.length + 1]); }

const catbar = `<div class="bigbar"><div style="flex:${T};background:var(--t)"></div><div style="flex:${H};background:var(--h)"></div><div style="flex:${W};background:var(--w)"></div></div>`;

/* ═══ COVER ═══ */
page(`
<div style="height:100%;display:flex;flex-direction:column;justify-content:space-between">
  <div style="display:flex;justify-content:space-between;align-items:center">
    <div class="mono" style="font-size:14pt;font-weight:700">neobank<span class="ca">beat</span></div>
    <div class="mono" style="font-size:8pt;color:var(--dim);border:.5pt solid var(--line);border-radius:99px;padding:2mm 5mm">monthly report · ${EDITION}</div>
  </div>
  <div>
    <div class="mono" style="font-size:9pt;letter-spacing:3px;color:var(--acc);text-transform:uppercase;margin-bottom:8mm">—— ${MONTH}</div>
    <div style="font-size:44pt;font-weight:700;letter-spacing:-2.5px;line-height:1.02">the state of<br><span class="ca">neobanks</span></div>
    <p style="font-size:12pt;color:var(--muted);margin-top:8mm;max-width:130mm">${N} verified-active digital banks, measured — custody, licenses, cards, stablecoins, geography and the fine print. Compiled from the open neobankbeat dataset.</p>
  </div>
  <div>
    <div class="statrow">
      <div class="stat"><div class="n">${N}</div><div class="l">verified active</div></div>
      <div class="stat"><div class="n ct">${T}</div><div class="l">traditional</div></div>
      <div class="stat"><div class="n ch">${H}</div><div class="l">hybrid crypto</div></div>
      <div class="stat"><div class="n cw">${W}</div><div class="l">web3-native</div></div>
    </div>
    <div class="mono" style="font-size:8pt;color:var(--dim)">${ASOF} · neobankbeat.com · open data, MIT</div>
  </div>
</div>${catbar}`, { footer: false });

/* ═══ COLOPHON / ABOUT ═══ */
page(`
<div class="eyebrow">about this report</div>
<h1>Counting survivors,<br>not press releases</h1>
<p>The State of Neobanks is a monthly measurement of the digital banking industry, produced from the <b>neobankbeat open dataset</b> — a hand-verified directory of every neobank we can confirm as currently operating. Defunct entities are removed, not averaged in; unverifiable fields are left empty, never estimated. What follows describes the industry that exists, not the one that was announced.</p>
<h2>What counts as a neobank here</h2>
<p>A consumer- or SMB-facing, digital-first money app offering everyday banking — an account or balance, usually a card, payments — without a branch network. Three structural waves qualify: <b class="ct">traditional</b> fiat challengers, <b class="ch">hybrid</b> apps holding fiat and custodial crypto together, and <b class="cw">web3-native</b> self-custodial apps where the user holds the keys. Pure infrastructure (BaaS, issuer-processors), superapp payment features without banking ambition, and anything we cannot verify as live are excluded.</p>
<h2>Method in brief</h2>
<ul>
<li><b>Sources:</b> regulatory registers (ESMA, EBA, FCA, NMLS, national registers), audited filings and IR disclosures, official terms-of-service documents, and provider websites.</li>
<li><b>Verification tiers:</b> ${termsN} of ${N} entities carry verified legal-document links; ${xN} carry verified official X handles. Fields that fail verification are null.</li>
<li><b>Reproducibility:</b> every figure in this report can be recomputed from <span class="mono">neobankbeat.com/data.json</span> (MIT license). The report itself is generated from that file.</li>
<li><b>Independence:</b> no affiliate links, and nobody can pay to be listed, ranked or mentioned here. The jobs board and newsletter may carry placements, always labelled as sponsored; they never touch the data. Errors are fixed in the open on GitHub.</li>
</ul>
<div class="callout"><span class="k">citation</span><p>"neobankbeat, The State of Neobanks — ${MONTH} (${EDITION}), ${ASOF}." Link: <a href="https://www.neobankbeat.com/report/">neobankbeat.com/report</a></p></div>
<p style="color:var(--dim);font-size:8.6pt">Figures are compiled from public sources for comparison and research, and are not financial advice. Cashback and yield figures are "up to" headline rates that change constantly — always confirm with the issuer. © ${MONTH.split(' ')[1]} neobankbeat · Francesco Andreoli · MIT.</p>`);

/* ═══ TOC (placeholder — filled after all pages exist) ═══ */
const TOC_IDX = page(`__TOC__`);

/* ═══ EXEC SUMMARY ═══ */
chapter('Executive summary');
page(`
<div class="eyebrow">executive summary</div>
<h1>Ten numbers that define<br>the industry right now</h1>
<div class="statrow">
  <div class="stat"><div class="n ca">${f2025}</div><div class="l">survivors founded 2025 (vs ${peakYr[1]} in ${peakYr[0]})</div></div>
  <div class="stat"><div class="n ca">${sc2020pct}%</div><div class="l">of the 2020s cohort is self-custodial</div></div>
  <div class="stat"><div class="n ca">${stTradPct}%</div><div class="l">of traditional neobanks support stablecoins</div></div>
</div>
<div class="statrow">
  <div class="stat"><div class="n">${Math.round(licBanks / N * 100)}%</div><div class="l">are actually licensed banks</div></div>
  <div class="stat"><div class="n">${Math.round(nicheTotal / N * 100)}%</div><div class="l">serve a named niche audience</div></div>
  <div class="stat"><div class="n">${noKyc.length}</div><div class="l">usable with no KYC at all</div></div>
</div>
<p>The founding boom that created this industry is over: among today's survivors, new-neobank formation peaked at <b>${peakYr[1]} in ${peakYr[0]}</b> and has collapsed to ${f2025} in 2025, ${f2025 / peakYr[1] < .29 ? 'about a quarter' : 'about a third'} of the peak. What replaced volume is structural change — the marginal new neobank is dramatically more likely to be <b>self-custodial</b> (${sc2020pct}% of the 2020s cohort vs ${sc2010pct}% of the 2010s), more likely to be <b>niche-first</b>, and near-certain to touch <b>stablecoins</b>.</p>
<p>Meanwhile the industry's centre of gravity sits where the marketing isn't: <b>Latin America, Africa and Asia grow the giants</b> (${esc(topUsers[0].name)}'s ${topUsers[0].reported_users.value_millions}M and Nubank's ${nubankM}M lead markets most Western apps never entered), while Europe hosts the greatest density of players (${regCount['Europe']} active). And beneath everything runs the report's core tension: only <b>${(licBanks / N * 100).toFixed(0)}% of neobanks are licensed banks</b> — the remaining <b>${N - licBanks}</b> rest on partner banks, e-money safeguarding, crypto licenses, or no custodian at all. The gap between what apps imply and what their legal structure delivers remains the industry's biggest consumer risk, and its least covered story.</p>
<div class="callout"><span class="k">the one-sentence take</span><p>Banking's interesting boundary is no longer bank vs fintech — it is custodial vs self-custodial. The newest cohort leans across it, but the line did not move this time: ${scNow} self-custodial apps now, ${scPrev ?? '—'} in ${PREV_MONTH}.</p></div>`);

/* ═══ MONTH-OVER-MONTH METRICS (executive summary) ═══ */
const selfNow = (cust['Self-custodial'] || 0) + (cust['MPC self-custodial'] || 0);
const licPrev = P ? cntBy(P, e => e.regulation_type === 'Licensed bank') : null;
const partnerPrev = P ? cntBy(P, e => e.regulation_type === 'Partner-bank model') : null;
const selfPrev = P ? cntBy(P, e => e.custody === 'Self-custodial' || e.custody === 'MPC self-custodial') : null;
const stPrev = P ? cntBy(P, e => e.stablecoins) : null;
const noKycPrev = P ? cntBy(P, e => e.kyc === 'No') : null;
const tri = (t, h, w) => `${t} / ${h} / ${w}`;
/* Comparable whenever the previous snapshot classified every entity — true
   since № 02. The "n/a — coverage was backfilled" footnote described № 02 vs
   № 01 only, and kept printing for two more editions after it stopped being true. */
const regComparable = !!P && P.every(e => e.regulation_type);
const nichePrev = P && P.every(e => e.audience) ? cntBy(P, e => e.audience !== 'general') : null;
const deaths = removed.filter(n => GRAVE.has(n));
const renamed = removed.filter(n => !GRAVE.has(n));
/* The wave sentence used to be prose — "hybrid and web3-native both grew
   faster than traditional" — written for one month and printed in every one
   after, true or not. Now it says what the deltas say. */
const mixSentence = (() => {
  if (!P) return '';
  const waves = [['traditional', T - prevCat('traditional')], ['hybrid', H - prevCat('hybrid')], ['web3-native', W - prevCat('web3-native')]];
  const fmt = d => (d > 0 ? `+${d}` : d < 0 ? `${d}` : '±0');
  if (waves.every(([, d]) => d === 0)) return 'The wave split did not move.';
  const [lead, ...rest] = [...waves].sort((a, b) => b[1] - a[1]);
  const tail = `stablecoin support ${fmt(stables - stPrev)}.`;
  /* only name a leader when there is one — a +1/+1 tie is not "moved most" */
  if (lead[1] === rest[0][1]) return `By wave: ${waves.map(([k, d]) => `${k} ${fmt(d)}`).join(', ')}; ${tail}`;
  return `By wave, ${lead[0]} moved most (${fmt(lead[1])}), ${rest.map(([k, d]) => `${k} ${fmt(d)}`).join(', ')}; ${tail}`;
})();
const shownNames = ns => ns.length > 14 ? `${ns.slice(0, 14).join(', ')} <span style="color:#9a9aa5">+${ns.length - 14} more</span>` : ns.join(', ');
page(`
<div class="eyebrow">executive summary · what changed since ${EDITION_PREV}</div>
<h1>${MONTH.split(' ')[0]} in deltas</h1>
<p>This edition reports the headline metrics <b>against ${PREV_MONTH}</b>. Net, the dataset moved from <b>${prevN ?? '—'}</b> to <b>${N}</b> verified-active neobanks — <b>${added.length} added</b> and <b>${removed.length} removed</b>${deaths.length ? ` (${deaths.length} closed${renamed.length ? `, ${renamed.length} renamed` : ''})` : renamed.length ? ` (renamed, not closed)` : ''}. ${mixSentence}</p>
<table>
<tr><th scope="col">metric</th><th scope="col">${MONTH.split(' ')[0].toLowerCase()}</th><th scope="col">${PREV_MONTH.toLowerCase()}</th><th scope="col">Δ</th><th scope="col">definition</th></tr>
<tr><td>Verified-active neobanks</td><td class="mono">${N}</td><td class="mono">${prevN ?? '—'}</td><td class="mono">${delta(N, prevN)}</td><td>live and onboarding</td></tr>
<tr><td>— traditional / hybrid / web3-native</td><td class="mono">${tri(T, H, W)}</td><td class="mono">${P ? tri(prevCat('traditional'), prevCat('hybrid'), prevCat('web3-native')) : '—'}</td><td class="mono">${P ? tri(delta(T, prevCat('traditional')), delta(H, prevCat('hybrid')), delta(W, prevCat('web3-native'))) : '—'}</td><td>wave split</td></tr>
<tr><td>Stablecoin support</td><td class="mono">${stables} (${(stables / N * 100).toFixed(0)}%)</td><td class="mono">${stPrev ?? '—'}</td><td class="mono">${delta(stables, stPrev)}</td><td>any verified support</td></tr>
<tr><td>Licensed banks${regComparable ? '' : '<sup>¹</sup>'}</td><td class="mono">${licBanks} (${(licBanks / N * 100).toFixed(0)}%)</td><td class="mono">${regComparable ? licPrev : '—'}</td><td class="mono">${regComparable ? delta(licBanks, licPrev) : 'n/a'}</td><td>charter holders</td></tr>
<tr><td>Partner-bank (BaaS) model${regComparable ? '' : '<sup>¹</sup>'}</td><td class="mono">${partnerBanks}</td><td class="mono">${regComparable ? partnerPrev : '—'}</td><td class="mono">${regComparable ? delta(partnerBanks, partnerPrev) : 'n/a'}</td><td>rent a charter</td></tr>
<tr><td>Self-custodial (incl. MPC)</td><td class="mono">${selfNow}</td><td class="mono">${selfPrev ?? '—'}</td><td class="mono">${delta(selfNow, selfPrev)}</td><td>no custodian exists</td></tr>
<tr><td>No-KYC apps</td><td class="mono">${noKyc.length}</td><td class="mono">${noKycPrev ?? '—'}</td><td class="mono">${delta(noKyc.length, noKycPrev)}</td><td>zero identity checks</td></tr>
<tr><td>Niche-first neobanks</td><td class="mono">${nicheTotal} (${(nicheTotal / N * 100).toFixed(0)}%)</td><td class="mono">${nichePrev ?? '—'}</td><td class="mono">${delta(nicheTotal, nichePrev)}</td><td>named audience</td></tr>
<tr><td>Largest reported user base</td><td class="mono">${topUsers[0].name} · ${topUsers[0].reported_users.value_millions}M</td><td class="mono">—</td><td class="mono">—</td><td>self-reported</td></tr>
</table>
${regComparable ? '' : `<p style="font-size:9px;color:#9a9aa5;margin:5px 0 0;line-height:1.45">¹ Regulation-type coverage was expanded and backfilled since ${EDITION_PREV}, so these two rows are not month-over-month comparable — the shift reflects more complete classification, not net industry movement. Category, stablecoin, self-custody and KYC deltas track real additions and removals.</p>`}
<div class="callout"><span class="k">what moved</span><p><b>${added.length} added · ${removed.length} removed</b> since ${EDITION_PREV}. The full births-and-deaths list — with the cause behind every removal — is on the next page.</p></div>`);

/* ═══ THE GRAVEYARD — who died this month, and why ═══
   Per-entity detail is edition-specific and sourced (see the references page and
   each profile); a removed name without an entry falls back to the generic line. */
const DEATH_DETAIL = {
  'Juno':      { mode: 'rail', meta: 'US · crypto-friendly checking + savings', why: `Collateral damage in the 2024 Synapse/Evolve collapse: when Evolve Bank lost access to Synapse's ledger, customer funds froze across 50+ fintechs (~$95M went missing industry-wide). Juno wound down its Treasury account and pivoted to on-chain.` },
  'Kard':      { mode: 'rail', meta: 'FR · family & teen banking', why: `Its e-money provider terminated the contract, leaving no rail to operate on — the company went into liquidation.` },
  'Fi Money':  { mode: 'rail', meta: 'IN · savings app · 3.5M users · ~$169M raised', why: `Partner Federal Bank ended the relationship (11 Mar 2026) amid the RBI's tightening of bank–fintech tie-ups and thin unit economics; 3.5M customers were redirected to the bank's own app as Fi pivoted to AI.` },
  'Pomelo':    { mode: 'acq', meta: 'US · remittance + credit card, Philippines corridor', why: `Acquired by Zepz (WorldRemit / Sendwave) in Jan 2026; the product was paused during integration and the team folded in — an exit, not a failure.` },
  'Z1':        { mode: 'acq', meta: 'BR · teen neobank', why: `Absorbed by crypto neobank NG.CASH; the Z1 brand was retired.` },
  'Will Bank': { mode: 'reg', meta: 'BR · digital bank', why: `Liquidated by Brazil's Central Bank (Jan 2026) — nominally for breaching Mastercard obligations, but tied to the collapse of the Banco Master conglomerate (a severe liquidity crisis and an ~R$11.5B fraud probe) that felled several linked institutions.` },
  'Copper':    { mode: 'rail', meta: 'US · teen banking', why: `Shut its bank accounts and debit cards on 13 May 2024, a day's notice, when Synapse — the middleware between it and Evolve Bank — collapsed. It lives on as a rewards app; the promised family-banking relaunch never came.` },
  'Charlie':   { mode: 'wound', meta: 'US · banking for the 62+', why: `The program closed on 22 January 2026 after 45 days' notice; accounts and cards at Sutton Bank were shut and Social Security deposits had to be redirected. No public reason was given.` },
  'Ellevest':  { mode: 'wound', meta: 'US · women-first investing + banking', why: `Left consumer banking and robo-advice in 2025 — Betterment took ~70,000 investing accounts, Ellevest kept only $500K+ wealth clients, and the cash accounts were not carried over.` },
  'Greenwood': { mode: 'wound', meta: 'US · banking for Black + Latino communities', why: `Closed every account on 19 November 2026, five weeks after telling members, as its Coastal Community Bank program ended. Nothing transferred automatically; members were invited to open an account with DreamFi, a separate company. No reason was given.` },
  'MoCaFi':    { mode: 'wound', meta: 'US · public-sector disbursement banking', why: `Filed for Chapter 7 liquidation in March 2026. Its founder said the loss of a major programme central to revenue left no credible path to continue as a going concern.` },
  'ueno bank': { mode: 'reg', meta: 'PY · digital bank · ~3M customers', why: `Paraguay's central bank opened resolution proceedings on 2 November 2026 after adjustments left its solvency ratio below half the legal minimum. Accounts were frozen; deposits are being repaid through the guarantee fund and moved to other banks.` },
  'Buenbit':   { mode: 'acq', meta: 'AR · stablecoin exchange + card', why: `Acquired by Nexo (announced 11 December 2025) and renamed Nexo Argentina in a one-to-one transition; the Buenbit brand was retired and its domain forwards to Nexo.` },
  'Payy':      { mode: 'wound', meta: 'Global · ZK-private stablecoin wallet + card', why: `A bridge exploit drained about $1.83M in USDC on 24 September 2026 and froze the network and cards. Payy opened a 30-day claims window on 13 October and said the wallet would shut permanently when it closed.` },
  'Gnosis Pay': { mode: 'wound', meta: 'EU/UK · self-custodial Visa card on a Safe', why: `Told cardholders on 21 September 2026 that the consumer card and web app stop on 20 December 2026, after repositioning as white-label card infrastructure. Funds stay in each user's own Safe.` },
  'Cypher':    { mode: 'acq', meta: 'Global · multichain wallet card', why: `Acquired by Nium (8 July 2026) and wound down rather than migrated: cards were cancelled on 8 August and the platform closed on 6 September 2026, taking the white-label Moonwell and Osmosis cards with it.` },
  '1inch Card': { mode: 'wound', meta: 'Global · wallet-linked debit card', why: `1inch said in October 2026 that the card is being wound down: applications are closed and holders were told to move balances out by 18 December 2026. No reason was given.` },
};
const DEATH_MODES = [
  ['rail', '#FF6B6B', 'A partner or rail collapsed beneath them', 'the defining risk of the rent-a-charter model: you die when your sponsor does'],
  ['acq', '#FFC24A', 'Acquired &amp; switched off', 'not a failure so much as consolidation — the users move, the brand does not'],
  ['reg', '#89B0FF', 'Liquidated by the regulator', 'the rarest and most abrupt: the licence is pulled and the doors shut'],
  ['wound', '#B8B8C4', 'Wound down by the company', 'no rail pulled out and no buyer took it: the company closed the product itself'],
];
const deathBlock = DEATH_MODES.map(([m, col, label, gloss]) => {
  const ds = deaths.filter(n => DEATH_DETAIL[n]?.mode === m);
  if (!ds.length) return '';
  return `<h2 style="color:${col};margin:16px 0 3px">${label}</h2>
<p style="font-size:8.4pt;color:var(--dim);margin:0 0 8px">${gloss}</p>` +
    ds.map(n => `<p style="margin:0 0 7px"><b>${esc(n)}</b> <span class="mono" style="font-size:8.2pt;color:var(--dim)">${DEATH_DETAIL[n].meta}</span><br>${DEATH_DETAIL[n].why}</p>`).join('\n');
}).join('\n');
const otherDeaths = deaths.filter(n => !DEATH_DETAIL[n]);
page(`
<div class="eyebrow">${PREV_MONTH} → ${MONTH.split(' ')[0]} · the graveyard</div>
<h1>${deaths.length ? `Why ${deaths.length} neobank${deaths.length === 1 ? '' : 's'} died` : 'Nobody died this month'}</h1>
<p>A directory is only as honest as its removals. ${deaths.length
  ? `The ${deaths.length} that left the active list since ${EDITION_PREV}, and why:`
  : `No neobank left the active list since ${EDITION_PREV}.`}${renamed.length
  ? ` ${renamed.map(esc).join(', ')} ${renamed.length === 1 ? 'was' : 'were'} renamed or merged rather than shut down, so ${renamed.length === 1 ? 'it is' : 'they are'} recorded as a change of name, not a death.`
  : ''}</p>
${deathBlock}
${otherDeaths.length ? `<p style="margin:0 0 9px"><b>Also delisted:</b> ${otherDeaths.map(esc).join(', ')} — see the changelog for each.</p>` : ''}
<p style="font-size:8.4pt;color:var(--dim);margin-top:10px">The running log is the public <a href="https://www.neobankbeat.com/changelog/">changelog</a>, and the deeper pattern is dissected in <a href="https://www.neobankbeat.com/blog/why-neobanks-die/">"why neobanks die"</a> and the deposit-risk essay <a href="https://www.neobankbeat.com/blog/who-holds-your-money/">"who actually holds your money?"</a></p>`);

/* ═══ NEW ARRIVALS + LIVE-PLATFORM CTAs ═══ */
/* Described from the arrivals themselves. The fixed line here claimed every
   month's intake was "heavier on hybrid and web3-native, stablecoin-first" —
   October's four are three traditional and one web3-native. */
const arrivalSentence = (() => {
  const A = E.filter(e => added.includes(e.name));
  if (!A.length) return '';
  const c = k => A.filter(e => e.category === k).length;
  const parts = [['traditional', c('traditional')], ['hybrid', c('hybrid')], ['web3-native', c('web3-native')]]
    .filter(([, n]) => n).map(([k, n]) => `${n} ${k}`);
  const st = A.filter(e => e.stablecoins).length, ni = A.filter(e => e.audience && e.audience !== 'general').length;
  return ` Of the ${A.length}: ${parts.join(', ')}; ${st} support${st === 1 ? 's' : ''} stablecoins; ${ni} serve${ni === 1 ? 's' : ''} a named audience.`;
})();
page(`
<div class="eyebrow">${PREV_MONTH} → ${MONTH.split(' ')[0]} · new arrivals</div>
<h1>${added.length} arrived ${GAP > 1 ? `since ${PREV_MONTH}` : 'this month'}</h1>
<p>Verified additions since ${EDITION_PREV} — community-submitted or found in our discovery sweep, then checked before listing.${arrivalSentence}</p>
<p class="mono" style="font-size:9.5pt;line-height:1.85;color:var(--muted)">${added.map(esc).join('  ·  ')}</p>
<div class="callout"><span class="k">this PDF is a snapshot — the platform isn't</span><p style="line-height:1.95;margin:0">Every figure here is live and updated continuously. Explore all ${N}:<br>
▸ <a href="https://www.neobankbeat.com/">the directory</a> · <a href="https://www.neobankbeat.com/map/">world map by country</a> · <a href="https://www.neobankbeat.com/database/">sortable database</a> · <a href="https://www.neobankbeat.com/matrix/">feature matrix</a><br>
▸ <a href="https://www.neobankbeat.com/changelog/">the changelog</a> — every add &amp; death as it happens · <a href="https://www.neobankbeat.com/blog/">the blog</a> — a deep dive per chapter<br>
▸ machine-readable: <a href="https://www.neobankbeat.com/data.json">data.json</a> · <a href="https://www.neobankbeat.com/mcp/">MCP server</a> — point your AI assistant at it</p></div>`);

/* ═══ TEN FINDINGS (2pp) ═══ */
chapter('The ten findings');
const FINDINGS = [
  ['The founding boom is over', `Foundings among survivors: ${peakYr[1]} (${peakYr[0]}, the peak) → ${years[2023]} (2023) → ${years[2024]} (2024) → ${years[2025]} (2025). "Another challenger bank" stopped being fundable around 2022; what raises now is niche underwriting edges and stablecoin-native architecture.`],
  [`${w2020pct}% of the new generation is web3-native`, `${w2020s} of ${all2020s} survivors founded in the 2020s (${w2020pct}%) are web3-native, vs ${w2010pct}% of the 2010s cohort. But the wave itself is no longer growing: ${W} active now, ${wPrev ?? '—'} in ${PREV_MONTH}, after several self-custodial cards closed.`],
  [`Stablecoins: ${Math.round(stByCat.W / W * 100)}% / ${Math.round(stByCat.H / H * 100)}% / ${(stByCat.T / T * 100).toFixed(1)}%`, `All ${W} web3-native and ${stByCat.H} of ${H} hybrids support stablecoins — but only ${stByCat.T} of ${T} traditional neobanks do. That ${stTpct}% is either a ceiling or the floor of the next migration. We think floor.`],
  [`Only ${Math.round(licBanks / N * 100)}% are licensed banks`, `${licBanks} of ${N} hold a charter. The rest: ${regTypes.find(r=>r[0]==='Partner-bank model')?.[1] ?? 20} partner-bank models, ${regTypes.find(r=>r[0]==='E-money institution')?.[1] ?? 8} e-money institutions, ${regTypes.find(r=>r[0]==='Self-custodial software')?.[1] ?? 39} self-custodial software, and a long unclassifiable tail. Deposit insurance is rarer than landing pages suggest.`],
  ['Cards are universal; the economics aren\u2019t', `${N - noCard} of ${N} issue a card (${visa} Visa, ${mc} Mastercard programmes). ${cashback} advertise cashback, ${yieldN} offer yield — nearly all behind "up to" tiers. Interchange-only economics are visibly straining.`],
  ['Europe has the density, the South has the giants', `Active presence: Europe ${regCount['Europe']}, Asia ${regCount['Asia']}, North America ${regCount['North America']}, LatAm ${regCount['Latin America']}, Africa ${regCount['Africa']}. But the two largest customer bases, PhonePe and WeBank, are both in Asia.`],
  ['One in three picks an audience first', `${nicheTotal} of ${N} serve a named niche — SMB (${nOf('SMB & startups')}), underbanked (${nOf('underbanked')}), freelancers (${nOf('freelancers & creators')}), gen z (${nOf('gen z & students')}), immigrants (${nOf('immigrants & migrants')}), kids (${nOf('gen alpha · kids & family')}), faith-based (${nOf('faith-based')}) and a dozen more. "Right bank for someone" beats "better bank for everyone".`],
  ['No-KYC stays a rounding error — by design', `${noKyc.length} of ${N} are usable with no identity check at all; all are self-custodial wallets; none issues a card without KYC. The line is structural, not cultural.`],
  ['Legal-link hygiene is poor', `Official terms documents verifiable for only ${termsN} of ${N} even after our audit for the first edition repaired 60 dead legal links and removed 53. For an industry holding money, basic document hygiene remains weak.`],
  ['The categories are dissolving', `Traditional players add stablecoin rails; web3-native apps acquire e-money licenses and IBANs. Our own three-way classification gets harder to maintain each quarter — which is itself the finding.`],
];
page(`
<div class="eyebrow">the ten findings</div>
<h1>What the data says</h1>
${FINDINGS.slice(0, 5).map(([t, b], i) => `<div class="finding"><div class="findnum">${String(i + 1).padStart(2, '0')}</div><div><h3>${esc(t)}</h3><p>${b}</p></div></div>`).join('')}`);
page(`
<div class="eyebrow">the ten findings · continued</div>
<div style="height:10mm"></div>
${FINDINGS.slice(5).map(([t, b], i) => `<div class="finding"><div class="findnum">${String(i + 6).padStart(2, '0')}</div><div><h3>${esc(t)}</h3><p>${b}</p></div></div>`).join('')}
<div class="callout"><span class="k">reproduce any of this</span><p>Every number above is a few lines of code against neobankbeat.com/data.json — schema in Appendix B.</p></div>`);

/* ── part divider helper ── */
function divider(num, title, sub, quote) {
  page(`
<div style="height:100%;display:flex;flex-direction:column;justify-content:center">
  <div class="mono" style="font-size:60pt;font-weight:700;color:var(--panel2);line-height:1">${num}</div>
  <div class="mono" style="font-size:9pt;letter-spacing:3px;color:var(--acc);text-transform:uppercase;margin:4mm 0 3mm">—— part ${num}</div>
  <div style="font-size:30pt;font-weight:700;letter-spacing:-1.5px;line-height:1.1">${title}</div>
  <p style="font-size:11pt;color:var(--muted);margin-top:5mm;max-width:120mm">${sub}</p>
  <div class="quote" style="margin-top:14mm;max-width:140mm">${quote}</div>
</div>${catbar}`, { footer: false });
}

divider('01', 'The landscape', 'Taxonomy, history and formation: what a neobank is today, where today\u2019s industry came from, and why the founding boom ended.',
  'The interesting boundary is no longer bank vs. fintech — it is custodial vs. self-custodial.');

/* ═══ CH: THE THREE WAVES ═══ */
chapter('The three waves');
page(`
<div class="eyebrow">chapter 1 · taxonomy</div>
<h1>The three waves</h1>
<p>"Neobank" is one word covering three different machines. The differences — who holds the money, what can freeze it, what insures it — matter more than any feature comparison, so this taxonomy underpins every page that follows.</p>
<div class="chartbox"><div class="ct2">${N} neobanks by wave</div>${donut([['traditional', T, '#89B0FF'], ['hybrid', H, '#D075FF'], ['web3-native', W, '#BAF24A']])}</div>
<h3><span class="ct">Wave one — traditional (${T})</span></h3>
<p>Fiat money, custodial accounts, a card, and a regulatory wrapper that permits holding customer funds. From Simple and Nubank through the London cluster to today's licensed digital banks across the Gulf and Asia. Contains all the giants.</p>
<h3><span class="ch">Wave two — hybrid (${H})</span></h3>
<p>Fiat plus custodial crypto in one app, arriving ~2017 from two directions: banking apps adding trading (Revolut, Cash App) and exchanges adding cards (Crypto.com, Coinbase, Binance). One counterparty holds everything.</p>
<h3><span class="cw">Wave three — web3-native (${W})</span></h3>
<p>Self-custodial apps where the user holds the keys and the company holds nothing: wallets that grew cards (MetaMask, Phantom), and card programmes built on smart accounts (EtherFi Cash, Ready, Solid). No deposit, no deposit insurance, no custodian to fail. The card is the weak link: four self-custodial cards closed in the second half of 2026 (Gnosis Pay, Payy, Cypher and the 1inch Card).</p>`);

page(`
<div class="eyebrow">chapter 1 · taxonomy</div>
<h2>Same word, different machines</h2>
<table>
<tr><th scope="col"></th><th scope="col">traditional</th><th scope="col">hybrid</th><th scope="col">web3-native</th></tr>
<tr><td>Who holds funds</td><td>Bank or partner bank</td><td>The company (fiat + crypto)</td><td>The user (keys)</td></tr>
<tr><td>Balance is</td><td>Fiat deposit</td><td>Fiat + custodial crypto</td><td>Stablecoins / crypto</td></tr>
<tr><td>Deposit insurance</td><td>Usually (direct or pass-through)</td><td>Fiat sometimes; crypto never</td><td>None — no deposit exists</td></tr>
<tr><td>Main failure mode</td><td>Bank failure / ledger gaps</td><td>Custodian failure</td><td>Key loss, issuer or contract risk</td></tr>
<tr><td>KYC</td><td>Always</td><td>Always</td><td>Card-only or none</td></tr>
<tr><td>Stablecoin support</td><td>${stByCat.T} of ${T} (${(stByCat.T / T * 100).toFixed(1)}%)</td><td>${stByCat.H} of ${H} (${Math.round(stByCat.H / H * 100)}%)</td><td>${W} of ${W} (100%)</td></tr>
<tr><td>Archetypes</td><td>Nubank, Chime, Monzo</td><td>Revolut, Cash App, Crypto.com</td><td>MetaMask, Phantom, EtherFi Cash</td></tr>
</table>
<h2>Era mix: where each wave was born</h2>
<div class="chartbox"><div class="ct2">category share of surviving foundings, by decade</div>
${(() => { const era = (lo, hi, c) => E.filter(e => e.founded >= lo && e.founded <= hi && (!c || e.category === c)).length;
  return hbar([
  [`pre-2010 (${era(0, 2009)})`, era(0, 2009), '#89B0FF'],
  [`2010s · trad (${era(2010, 2019)})`, era(2010, 2019, 'traditional'), '#89B0FF'],
  ['2010s · hybrid', era(2010, 2019, 'hybrid'), '#D075FF'],
  ['2010s · web3', era(2010, 2019, 'web3-native'), '#BAF24A'],
  [`2020s · trad (${era(2020, 2029)})`, era(2020, 2029, 'traditional'), '#89B0FF'],
  ['2020s · hybrid', era(2020, 2029, 'hybrid'), '#D075FF'],
  ['2020s · web3', era(2020, 2029, 'web3-native'), '#BAF24A'],
], { labelW: 190 }); })()}
<div class="src">survivors only — defunct entities excluded by design · source: neobankbeat dataset, ${MONTH}</div></div>
<p>The 2010s produced a traditional-wave industry with a hybrid fringe. The 2020s cohort is a different animal: <b>web3-native is its second-largest wave</b>, larger than hybrid.</p>`);

/* ═══ GLOSSARY ═══ */
chapter('Glossary: how to read this report');
page(`
<div class="eyebrow">definitions</div>
<h1>Twelve terms, precisely</h1>
<table>
<tr><th scope="col">term</th><th scope="col">as used in this report</th></tr>
<tr><td>Neobank</td><td>Digital-first consumer/SMB money app: account or balance + payments, usually a card, no branch network</td></tr>
<tr><td>Verified-active</td><td>We can confirm the product is live and onboarding today; defunct or paused entities are removed</td></tr>
<tr><td>Custodial</td><td>The company (or its partner bank) legally holds customer funds</td></tr>
<tr><td>Self-custodial</td><td>The user holds the keys; the company cannot move or freeze the balance</td></tr>
<tr><td>MPC self-custody</td><td>Key split via multi-party computation — self-custody without a single seed phrase</td></tr>
<tr><td>Licensed bank</td><td>Holds a banking charter; deposits sit on its own balance sheet with direct deposit insurance</td></tr>
<tr><td>Partner-bank model</td><td>Unlicensed app fronting a chartered bank; insurance applies pass-through, contingent on accurate ledgers</td></tr>
<tr><td>E-money institution</td><td>EU/UK license to issue e-money; funds safeguarded in segregated accounts, not deposit-insured</td></tr>
<tr><td>CASP</td><td>Crypto-Asset Service Provider authorised under MiCA; passports across EU/EEA</td></tr>
<tr><td>Stablecoin support</td><td>Any verified support: balances, transfer rails, funding a card, or on/off-ramps</td></tr>
<tr><td>KYC: card only</td><td>The wallet is permissionless; identity is required only to obtain the card</td></tr>
<tr><td>"Up to" rate</td><td>Headline cashback/yield gated by tiers, staking, subscriptions or balances — not the typical rate</td></tr>
</table>
<p style="color:var(--dim)">Wave colours used throughout: <span class="ct">■ traditional</span> · <span class="ch">■ hybrid</span> · <span class="cw">■ web3-native</span>. Orange marks findings and editorial emphasis.</p>`);

/* ═══ CH: FOUNDING WAVES ═══ */
chapter('Founding waves');
page(`
<div class="eyebrow">chapter 2 · formation</div>
<h1>The boom, measured<br>from its survivors</h1>
<div class="chartbox"><div class="ct2">surviving neobanks by founding year ("<2010" pooled)</div>
${vbars(yearArr.map(([y, n]) => [y === 2009 ? '<10' : String(y).slice(2), n]), { highlight: { '19': '#FF5C16' } })}
<div class="src">n=${N} · survivorship-filtered: this is when today's industry was born, not gross founding activity · neobankbeat dataset</div></div>
<p>Read this chart carefully: it under-counts early years (more time to die) and the last two (not yet surfaced). Even so, the shape is unmistakable — a build through the mid-2010s, the <b>2018–19 peak (${years[2018] + years[2019]} survivors in two years)</b>, a COVID dip, the 2021 bull-market echo (${years[2021]}), then contraction to <b>${years[2025]} verified from 2025</b>.</p>
<p>Three eras explain it. <b>2013–2016:</b> smartphone banking becomes viable; the archetypes launch. <b>2017–2021:</b> venture abundance funds a challenger for every country and demographic; BaaS makes launching one a procurement decision. <b>2022→:</b> rates rise, fintech funding halves and halves again, and the marginal pitch shifts from "bank, but nicer" to products with a structural edge — underwriting a niche, or removing the custodian entirely.</p>
<div class="callout"><span class="k">what to watch</span><p>The 2025–26 cohort surfacing over coming months skews heavily web3-native and stablecoin-first in our intake pipeline — next editions will quantify it.</p></div>`);

/* ═══ CH: HISTORY TIMELINE (2pp) ═══ */
chapter('A short history, 2009–2026');
page(`
<div class="eyebrow">chapter 3 · history</div>
<h1>Seventeen years in<br>one timeline</h1>
<table>
<tr><th scope="col">year</th><th scope="col">what happened</th><th scope="col">why it mattered</th></tr>
<tr><td class="mono">2009–13</td><td>Simple, Moven, GoBank; Fidor in Germany</td><td>Proved a bank could live in an app — mostly on partner charters</td></tr>
<tr><td class="mono">2013–15</td><td>Nubank founded; UK mints Atom, Tandem, Monzo, Starling licenses</td><td>The two enduring models appear: LatAm scale and UK charter-first</td></tr>
<tr><td class="mono">2016–17</td><td>N26 gets a full license; Revolut adds crypto; Crypto.com & exchange cards</td><td>Wave two begins — fiat and custodial crypto in one app</td></tr>
<tr><td class="mono">2018–19</td><td>Peak formation: ${E.filter(e => e.founded === 2018 || e.founded === 2019).length} of today's survivors founded in 24 months</td><td>BaaS turns launching a neobank into a procurement decision</td></tr>
<tr><td class="mono">2020</td><td>COVID; Kakaobank/jiban giants scale; Australia's Xinja collapses</td><td>First proof that licenses without economics don't survive</td></tr>
<tr><td class="mono">2021</td><td>Bull-market echo cohort (${years[2021]} survivors); Nubank IPO at ~$41B</td><td>The category gets a public-market benchmark</td></tr>
<tr><td class="mono">2022</td><td>Rates rise; funding halves; FTX fails</td><td>Custody stops being a philosophical question</td></tr>
<tr><td class="mono">2023</td><td>Gnosis Pay ships the first self-custodial Visa card at scale</td><td>Wave three gets its archetype: smart account + card rails</td></tr>
<tr><td class="mono">2024</td><td>Synapse collapse strands partner-bank customers; MiCA phases in</td><td>The pass-through model's weakest joint fails in public</td></tr>
<tr><td class="mono">2025</td><td>GENIUS Act; FDIC recordkeeping rule; wallet-card wave (MetaMask, Phantom)</td><td>Stablecoins become supervised instruments; wallets become neobanks</td></tr>
<tr><td class="mono">2026</td><td>MiCA's transition ends (1 July); Capital One buys Brex, Lloyds buys Curve; Gnosis Pay closes its consumer card</td><td>Incumbents buy in, and wave three learns that a card needs a business model</td></tr>
</table>
<p style="color:var(--dim)">Deeper cuts on each era: the blog series at <a href="https://www.neobankbeat.com/blog/">neobankbeat.com/blog</a>, starting with "the three waves of neobanks".</p>`);
page(`
<div class="eyebrow">chapter 3 · history</div>
<h2>The graveyard as evidence</h2>
<p>This dataset's defining choice is survivorship: we track who is alive, and remove who is not. But the removals teach as much as the roster. Four failure archetypes recur:</p>
<h3>License without economics</h3>
<p>Xinja (Australia) returned its license and customer deposits in 2020; Volt followed in 2022. Both were fully licensed and adequately capitalised — the model failed on cost of funds vs. cost of growth, not on regulation. Contrast Up, which thrived inside Bendigo's charter, and Judo, which found profit in SMB lending: same market, different unit economics.</p>
<h3>Middleware collapse</h3>
<p>Synapse (2024) was infrastructure, not a neobank — which is exactly why its bankruptcy stranded end users of apps that were "FDIC-insured" in marketing copy. Insurance protects against bank failure, not against the ledger between you and the bank going dark. The FDIC's recordkeeping rule is the regulatory scar tissue.</p>
<h3>Growth-stage abandonment</h3>
<p>Dozens of 2018–21 vintage niche apps quietly sunset after Series A: the audience was real, the CAC advantage was real, but the deposit base needed to fund the roadmap never arrived. This is the tail our monthly removals mostly consist of.</p>
<h3>Crypto contagion</h3>
<p>Custodial crypto neobanks whose balance sheets or user trust didn't survive 2022 (and whose users learned the difference between an account and a claim). The lasting effect shows up in this report as wave three's growth: the market's answer to custodial failure was less custody.</p>
<div class="callout"><span class="k">the meta-lesson</span><p>No failure archetype involves the product being bad. Neobanks die of balance-sheet physics, middleware, and funding weather — which is why this report spends its pages on custody, licenses and economics rather than app-store screenshots.</p></div>`);

divider('02', 'The machinery', 'Custody, licenses, cards, stablecoins and identity: the five systems underneath every neobank, and who actually holds the money.',
  'Feature comparisons are entertainment; custody comparisons are due diligence.');

/* ═══ CH: CUSTODY ═══ */
chapter('The custody spectrum');
page(`
<div class="eyebrow">chapter 4 · custody</div>
<h1>Who actually holds<br>the money</h1>
<div class="chartbox"><div class="ct2">custody model across ${N} neobanks</div>
${hbar([
  ['Custodial', cust['Custodial'] || 0, '#89B0FF'],
  ['Self-custodial', cust['Self-custodial'] || 0, '#BAF24A'],
  ['MPC self-custodial', cust['MPC self-custodial'] || 0, '#BAF24A'],
  ['Mixed', cust['Mixed (fiat custodial + self-custody crypto)'] || 0, '#D075FF'],
], { labelW: 190 })}
<div class="src">neobankbeat dataset, ${MONTH}</div></div>
<p><b>${cust['Custodial']} of ${N}</b> neobanks are custodial — a company (or its partner bank) holds the balance, and everything about your protection depends on which legal wrapper that company wears (next chapter). The <b>${(cust['Self-custodial'] || 0) + (cust['MPC self-custodial'] || 0)} self-custodial</b> apps invert the model: keys with the user, meaning bankruptcy-remoteness by construction — a wallet balance was never part of anyone's estate.</p>
<p>The ${word(MPCn)} MPC entries (threshold cryptography instead of a seed phrase) and the single mixed-mode entry are small in count but directionally important: they're attempts to keep self-custody's guarantees while fixing its unforgiving UX — the recovery problem is where this whole segment wins or dies.</p>
<h2>Why custody is the report's spine</h2>
<p>Every consumer question about a neobank — is my money safe, can it freeze, what happens in a bankruptcy, who can see my transactions — resolves through custody before it resolves through anything else. Feature comparisons are entertainment; custody comparisons are due diligence. It's why the directory puts the custody spectrum above the fold, and why this report keeps returning to one number: the share of the industry where <b>there is no custodian at all</b> — currently ${(((cust['Self-custodial'] || 0) + (cust['MPC self-custodial'] || 0)) / N * 100).toFixed(1)}%${P ? `, against ${(scPrev / P.length * 100).toFixed(1)}% in ${PREV_MONTH}` : ''}.</p>`);

/* ═══ CH: REGULATION (2pp) ═══ */
chapter('Regulation & licenses');
page(`
<div class="eyebrow">chapter 5 · regulation</div>
<h1>The license behind<br>the landing page</h1>
<div class="chartbox"><div class="ct2">regulatory posture across ${N} neobanks</div>
${hbar(regTypes.slice(0, 9).map(([k, v]) => [k.length > 26 ? k.slice(0, 25) + '…' : k, v]), { labelW: 210 })}
<div class="src">derived classification from registers, filings and terms documents · neobankbeat dataset</div></div>
<p>The single most consequential split in the dataset. <b>${licBanks} licensed banks</b> hold deposits directly with direct deposit-scheme protection. <b>${regTypes.find(r => r[0] === 'Partner-bank model')?.[1]} partner-bank models</b> are technology companies fronting someone else's charter — protected on a pass-through basis <i>if the ledgers mapping customers to funds are intact</i>, which is precisely what failed in the 2024 Synapse collapse. <b>E-money and payment institutions</b> safeguard funds but carry no deposit insurance at all. <b>Self-custodial software</b> sits largely outside intermediary regulation — there's nothing held to regulate.</p>
<p>The large "unclassified" block is honest, not lazy: many apps' public materials do not state their arrangement precisely enough to classify without guessing, and we don't guess. That this block exists at all is itself a finding about industry disclosure.</p>`);
page(`
<div class="eyebrow">chapter 5 · regulation</div>
<h2>The rulebooks that changed the game</h2>
<h3>MiCA (EU, phased 2024–25)</h3>
<p>One rulebook for crypto services across 27 markets. CASP authorisation passports the whole EU/EEA — among tracked neobanks, Crypto.com, Coinbase, OKX, Bitpanda and Kraken's Krak operate under it. The e-money-token rules made compliant euro stablecoins (EURe, EURC) the legally clean settlement asset for European crypto cards, and pushed non-compliant issuance off European venues. Grandfathering windows have been expiring country by country through 2025–26; "operating under transitional measures" is a weaker claim than a register entry — ESMA's register is public, and every relevant directory profile links it.</p>
<h3>GENIUS Act (US, July 2025)</h3>
<p>A federal regime for payment stablecoins: full reserves, audits, redemption rights. It turned the largest stablecoins from regulatory grey zones into supervised instruments — the precondition for traditional neobanks (and their partner banks) to touch stablecoin rails at all. The ${stTpct}% traditional-wave adoption figure in this report is best read as the starting line of the post-GENIUS migration, not its result.</p>
<h3>FDIC recordkeeping rule (US, 2025)</h3>
<p>The direct regulatory answer to Synapse: custodial deposit accounts must maintain ledgers that let the FDIC identify beneficial owners in a failure. It hardens the pass-through model's weakest joint — the bookkeeping between app and bank.</p>
<div class="callout"><span class="k">the consumer takeaway</span><p>Five questions before depositing: Who legally holds my money? Which insurance scheme, and does it cover <i>me</i>? Is there middleware between app and bank? What happens to the crypto side? Where does the yield come from?</p></div>`);

page(`
<div class="eyebrow">chapter 5 · regulation</div>
<h2>"Is my money protected?" — the honest flowchart</h2>
<table>
<tr><th scope="col">if the app is a…</th><th scope="col">your money is…</th><th scope="col">protected by…</th><th scope="col">the catch</th></tr>
<tr><td>Licensed bank</td><td>A deposit on its balance sheet</td><td>Deposit scheme, directly (FDIC / FSCS / national DGS)</td><td>Coverage limits per depositor; crypto side never covered</td></tr>
<tr><td>Partner-bank app</td><td>A deposit at someone else's bank</td><td>Same schemes, pass-through</td><td>Contingent on accurate app↔bank ledgers — the Synapse failure mode</td></tr>
<tr><td>E-money institution</td><td>E-money, safeguarded 1:1</td><td>Segregation, not insurance</td><td>In insolvency you're in an administration queue, not a payout schedule</td></tr>
<tr><td>Crypto custodian / CASP</td><td>A claim on the custodian</td><td>MiCA conduct & prudential rules (EU)</td><td>No deposit insurance anywhere; bankruptcy makes you a creditor</td></tr>
<tr><td>Self-custodial app</td><td>In your own wallet</td><td>Mathematics and your own opsec</td><td>No one to call: key loss, contract and issuer risk are yours</td></tr>
</table>
<h2>Regulation by wave</h2>
<div class="chartbox"><div class="ct2">dominant postures inside each wave</div>
${hbar([
  ['trad · licensed bank', byCat.traditional.filter(e => e.regulation_type === 'Licensed bank').length, '#89B0FF'],
  ['trad · partner-bank', byCat.traditional.filter(e => e.regulation_type === 'Partner-bank model').length, '#89B0FF'],
  ['hybrid · CASP/VASP', byCat.hybrid.filter(e => /casp|vasp|crypto/i.test(e.regulation_type)).length, '#D075FF'],
  ['hybrid · licensed/EMI', byCat.hybrid.filter(e => /Licensed bank|E-money/.test(e.regulation_type)).length, '#D075FF'],
  ['web3 · self-cust. software', byCat['web3-native'].filter(e => /self-custodial/i.test(e.regulation_type)).length, '#BAF24A'],
  ['web3 · EMI partner rails', byCat['web3-native'].filter(e => /E-money|partner/i.test(e.regulation_type)).length, '#BAF24A'],
], { labelW: 230 })}
<div class="src">selected postures — full distribution on the chapter's opening chart · neobankbeat dataset</div></div>
<p>Each wave found its wrapper: charters and sponsors for wave one, crypto authorisations for wave two, and for wave three a split personality — unregulated software at the wallet layer, regulated e-money partners exactly where the card touches fiat. The perimeter is precise even when the marketing isn't.</p>`);

/* ═══ CH: CARDS & ECONOMICS ═══ */
chapter('Cards & economics');
page(`
<div class="eyebrow">chapter 6 · cards</div>
<h1>The plastic layer</h1>
<div class="statrow">
  <div class="stat"><div class="n">${N - noCard}</div><div class="l">issue a card</div></div>
  <div class="stat"><div class="n">${visa}</div><div class="l">visa programmes</div></div>
  <div class="stat"><div class="n">${mc}</div><div class="l">mastercard programmes</div></div>
  <div class="stat"><div class="n">${noCard}</div><div class="l">no card / wallet-only</div></div>
</div>
<p>${((N - noCard) / N * 100).toFixed(0)}% of the industry issues a card — the near-universal bridge between any funding model and the world's terminals. The duopoly splits the market almost evenly (some programmes issue on both networks), with network choice driven by BIN-sponsor availability per market rather than ideology.</p>
<h2>Rewards economics</h2>
<div class="chartbox"><div class="ct2">monetisation surfaces across ${N} neobanks</div>
${hbar([
  ['advertise cashback', cashback],
  ['offer yield', yieldN],
  ['support stablecoins', stables],
  ['verified terms link', termsN],
], { labelW: 190 })}
<div class="src">headline claims, not effective rates · neobankbeat dataset</div></div>
<p>${cashback} programmes advertise cashback and ${yieldN} advertise yield — figures that deserve their permanent asterisk: nearly all are <b>"up to" rates</b> gated behind subscription tiers, staking requirements, token lockups or balance minimums. The pattern across waves is consistent: interchange alone no longer funds a free account, so monetisation has moved to subscriptions, FX spread, yield share and — in the crypto waves — token economics. When a card pays 4% back, the sustainable question is always: from what?</p>`);

page(`
<div class="eyebrow">chapter 6 · cards</div>
<h2>Network split by wave</h2>
<div class="chartbox"><div class="ct2">card programmes by network and wave</div>
${hbar([
  ['trad · Visa', byCat.traditional.filter(e => e.card_network?.includes('Visa')).length, '#89B0FF'],
  ['trad · Mastercard', byCat.traditional.filter(e => e.card_network?.includes('MC')).length, '#89B0FF'],
  ['hybrid · Visa', byCat.hybrid.filter(e => e.card_network?.includes('Visa')).length, '#D075FF'],
  ['hybrid · Mastercard', byCat.hybrid.filter(e => e.card_network?.includes('MC')).length, '#D075FF'],
  ['web3 · Visa', byCat['web3-native'].filter(e => e.card_network?.includes('Visa')).length, '#BAF24A'],
  ['web3 · Mastercard', byCat['web3-native'].filter(e => e.card_network?.includes('MC')).length, '#BAF24A'],
], { labelW: 210 })}
<div class="src">programmes issuing on both networks counted in each · neobankbeat dataset</div></div>
<p>The interesting row is the bottom pair: <b>the card networks are the reason wave three exists as a consumer product.</b> A self-custodial balance is an island until a BIN sponsor connects it to 130M+ terminals — and both networks, having watched wallets accumulate users, now compete for exactly these programmes (including direct USDC settlement with crypto-native issuers). The duopoly's neutrality between waves is one of the industry's least appreciated structural facts.</p>
<h2>Anatomy of a "free" account</h2>
<table>
<tr><th scope="col">revenue line</th><th scope="col">who pays</th><th scope="col">where it shows in the data</th></tr>
<tr><td>Interchange</td><td>Merchants, per swipe</td><td>${N - noCard} card programmes — the default engine</td></tr>
<tr><td>Subscriptions</td><td>Users, monthly</td><td>premium tiers gating the best of ${cashback} cashback offers</td></tr>
<tr><td>FX & spread</td><td>Travellers, remitters, traders</td><td>crypto conversion spreads across the ${H + W} crypto-touching apps</td></tr>
<tr><td>Yield share</td><td>Balance float / DeFi protocols</td><td>${yieldN} yield offers — margin lives between earned and passed-through</td></tr>
<tr><td>Token economics</td><td>Token holders</td><td>staking-gated tiers (CRO archetype) in the hybrid wave</td></tr>
<tr><td>Credit</td><td>Borrowers</td><td>the endgame: every giant in Ch. 9 lends or is building lending</td></tr>
</table>`);

/* ═══ CH: STABLECOINS ═══ */
chapter('Stablecoins');
page(`
<div class="eyebrow">chapter 7 · stablecoins</div>
<h1>The ${stTpct}% that will<br>define the decade</h1>
<div class="chartbox"><div class="ct2">stablecoin support by wave</div>
${hbar([
  [`web3-native (${W})`, stByCat.W, '#BAF24A'],
  [`hybrid (${H})`, stByCat.H, '#D075FF'],
  [`traditional (${T})`, stByCat.T, '#89B0FF'],
], { labelW: 190, valFmt: v => v })}
<div class="src">any stablecoin support: balances, rails, cards or transfers · neobankbeat dataset</div></div>
<p>Adoption is total in wave three (100%), near-total in wave two (${Math.round(stByCat.H / H * 100)}%) — and <b>${stTpct}% in the wave that has the users</b>. That asymmetry is the most important strategic fact in this report. Stablecoin capability is table stakes where it's easy and existential where it's hard: a traditional neobank adding stablecoin rails must answer custody, licensing, accounting and banking-partner questions that a wallet never faces.</p>
<p>Why we read ${stTpct}% as a floor: GENIUS and MiCA turned the instruments into supervised, fully-reserved assets; the card networks now settle directly in USDC with crypto-native issuers; and the commercial prize — instant, global, programmable dollars attached to existing user bases of tens of millions — is the largest unclaimed feature in consumer fintech. Each traditional player that flips the switch moves more users onto stablecoin rails in a week than the web3-native wave has acquired in total. <i>(Reading, not fact — flagged accordingly.)</i></p>
<div class="callout"><span class="k">watch next month</span><p>We track announcements vs verified launches separately — the gap between "plans stablecoin support" press releases and live rails is where this migration's real pace shows.</p></div>`);

page(`
<div class="eyebrow">chapter 7 · stablecoins</div>
<h2>The instruments, sorted by rulebook</h2>
<table>
<tr><th scope="col">instrument</th><th scope="col">regime</th><th scope="col">role in the neobank stack</th></tr>
<tr><td>USDC</td><td>GENIUS-aligned (US); MiCA EMT via EU entity</td><td>Default settlement asset for compliant card programmes; direct network settlement live</td></tr>
<tr><td>USDT</td><td>Offshore; delisted from MiCA-regulated EU venues</td><td>Still the emerging-market street dollar — dominant in the LatAm/Africa dollar-account apps</td></tr>
<tr><td>EURe / EURC</td><td>MiCA e-money tokens</td><td>The legally clean euro rail — EURe settled Gnosis Pay's consumer card until it closed on 20 December 2026</td></tr>
<tr><td>PYUSD, bank coins</td><td>GENIUS-era issuance</td><td>Distribution plays: existing fintech user bases handed a native dollar token</td></tr>
<tr><td>Yield-bearing dollars (sUSDe et al.)</td><td>Varies; generally not "payment stablecoins"</td><td>The yield engine behind several web3-native cards — highest yield, most moving parts</td></tr>
</table>
<h2>What stablecoins actually fix</h2>
<p>Strip the ideology and stablecoins solve four concrete product problems visible across the dataset: <b>weekend money</b> (24/7 settlement vs banking hours), <b>cross-border payroll and remittance</b> (the immigrant-banking niche is converging on stablecoin rails from both directions), <b>inflation refuge</b> (the LatAm dollar-account category — DolarApp, El Dorado, Lemon — is functionally a stablecoin wrapper with a card), and <b>programmability</b> (spending rules enforced by contract rather than policy, which is also what makes agent wallets possible).</p>
<p>What they don't fix: deposit insurance (a stablecoin is a claim on reserves, not an insured deposit), and consumer-grade recovery (still the UX frontier of chapter 4). The honest framing for a neobank user: stablecoins trade bank-failure risk and border friction for issuer risk and key management. Different risks — not no risks.</p>`);

/* ═══ CH: KYC ═══ */
chapter('KYC & the permissionless edge');
page(`
<div class="eyebrow">chapter 8 · identity</div>
<h1>The ${noKyc.length} apps that<br>never ask your name</h1>
<p>Exactly <b>${noKyc.length} of ${N}</b> tracked neobanks operate without identity checks — ${(noKyc.length / N * 100).toFixed(1)}% of the industry. All are self-custodial. ${noKycCards.length ? `Only ${noKycCards.map(esc).join(' and ')} also ${noKycCards.length > 1 ? 'sell' : 'sells'} a card.` : 'None issues a card without KYC.'} A further <b>${cardOnly}</b> are "card-only" KYC: permissionless wallet, identified cardholder.</p>
<table>
<tr><th scope="col">app</th><th scope="col">hq</th><th scope="col">est.</th><th scope="col">what it is</th></tr>
${noKyc.map(e => `<tr><td>${esc(e.name)}</td><td>${esc(e.hq)}</td><td>${e.founded}</td><td>${esc((e.note || '').length > 80 ? (e.note || '').slice(0, 79).replace(/\s+\S*$/, '') + '…' : (e.note || ''))}</td></tr>`).join('\n')}
</table>
<p>The line is structural: KYC obligations attach to regulated intermediaries — entities holding, transmitting or exchanging customer funds. Pure software that never touches funds is largely outside that perimeter; everything touching fiat (cards, IBANs, ramps) is inside it, no exceptions that survive contact with a card network. The honest use cases are undocumented populations, capital-controlled economies, privacy-principled users accepting the trade-offs, and — increasingly — software agents that can hold a key but cannot pass a selfie check.</p>`);

page(`
<div class="eyebrow">chapter 8 · identity</div>
<h2>The customer that can't pass KYC:<br>software</h2>
<p>The strangest implication of the permissionless segment isn't human privacy — it's that <b>software agents are becoming account holders</b>. An AI agent can generate a key, hold a stablecoin balance in a smart account, and spend against contract-enforced limits. It cannot photograph a passport. Every regulated onboarding flow in the other ${N - noKyc.length} neobanks is, by construction, closed to it.</p>
<p>This is why the no-KYC column matters beyond its ${(noKyc.length / N * 100).toFixed(1)}% share: it is the only corner of the industry where machine customers are structurally possible today. The building blocks are already in the dataset — self-custodial smart accounts (chapter 4), programmable spending permissions, stablecoin settlement (chapter 7), and card rails that terminate in an identified human sponsor while the wallet itself stays permissionless.</p>
<div class="callout"><span class="k">our reading — flagged as speculation</span><p>Agent payments will force the first serious rethink of "know your customer" since its inception: the useful question becomes "know your <i>controller</i>" — which human or entity is accountable for a key — and the first mainstream controversy is likelier to involve an agent's spending than a human's privacy.</p></div>
<h2>Where the line will move</h2>
<p>Two pressures point in opposite directions. Regulators keep extending the perimeter (MiCA's transfer-rule requirements, travel-rule enforcement) — pushing identification deeper into crypto rails. Meanwhile passkey wallets and account abstraction keep lowering the cost of being permissionless. The dataset's card-only KYC bucket (${cardOnly} apps) is where the two forces currently settle: identity where fiat touches, freedom where it doesn't. Expect that bucket, not the pure no-KYC one, to grow.</p>`);

divider('03', 'The map', 'Scale, geography and niches: where the users are, how seven regional playbooks differ, and why a third of the industry picks an audience before a product.',
  'Scale in this industry has never been won on interface polish — it is won on distribution the incumbents didn\u2019t have.');

/* ═══ CH: SCALE ═══ */
chapter('Scale: the user league table');
page(`
<div class="eyebrow">chapter 9 · scale</div>
<h1>Where the users are</h1>
<div class="chartbox"><div class="ct2">largest reported user bases (millions, self-reported metrics vary)</div>
${hbar(topUsers.slice(0, 14).map(e => [e.name, e.reported_users.value_millions,
  e.category === 'traditional' ? '#89B0FF' : e.category === 'hybrid' ? '#D075FF' : '#BAF24A']),
  { labelW: 170, valFmt: v => v + 'M' })}
<div class="src">mixed metrics: customers, MAU, wallets, accounts — each figure cites its source in the directory · colours = wave</div></div>
<p>The league table is an emerging-market story with a North American accent. <b>${esc(topUsers[0].name)} (${topUsers[0].reported_users.value_millions}M)</b> leads the industry outright; Nubank (${nubankM}M), bKash, OPay, GCash, PalmPay, Maya and TymeBank fill the top tier from Asia, Africa and Latin America. The largest Western players — Cash App, Revolut, Chime — are giants by revenue but mid-table by user count.</p>
<p>Caveat that matters: metrics are self-reported and heterogeneous (customers ≠ MAU ≠ registered wallets), so treat this as magnitude, not ranking. Each figure links to its filing or disclosure in the directory — the standard we'd like the industry itself to adopt.</p>`);

page(`
<div class="eyebrow">chapter 9 · scale</div>
<h2>Five giants, five different machines</h2>
<table>
<tr><th scope="col">giant</th><th scope="col">reported</th><th scope="col">the machine underneath</th></tr>
${topUsers.slice(0, 5).map(e => `<tr><td><b>${esc(e.name)}</b><br><span class="mono" style="color:var(--dim);font-size:7pt">${esc(e.hq)} · est. ${e.founded}</span></td><td class="mono">${e.reported_users.value_millions}M<br><span style="color:var(--dim);font-size:7pt">${esc(e.reported_users.metric || 'users')}</span></td><td>${esc(({
  'Nubank': 'A licensed bank that made credit cards the wedge into three underbanked markets, then cross-sold everything. The proof that neobanking scales to nine figures profitably.',
  'WeBank': 'Distribution-native: born inside the Tencent ecosystem, lending-led, and by most measures the most profitable digital bank on earth.',
  'bKash': 'Mobile money that grew into the default financial rail of Bangladesh — agent network first, app second, bank charter via BRAC.',
  'OPay': 'Agent-and-QR playbook in Nigeria: payments density first, then wallets, then everything else. The African volume champion.',
  'GCash': 'The Philippines\u2019 wallet-turned-bank inside a telco ecosystem — remittances, payments and now credit for a diaspora-driven economy.',
})[e.name] || (e.note || '').slice(0, 160))}</td></tr>`).join('\n')}
</table>
<p>Notice what's absent: not one of the five is a 2010s Western app-first challenger, and not one grew primarily on cashback. All five compounded on <b>distribution the incumbents didn't have</b> — credit access, super-app ecosystems, agent networks, telco channels. Scale in this industry has never been won on interface polish; it is won on being the first workable financial rail for a population that lacked one.</p>
<div class="callout"><span class="k">the western counter-model</span><p>Revolut (${E.find(e => e.name === 'Revolut')?.reported_users?.value_millions}M) is the exception that tests the rule — scaled across 35+ countries on product breadth and FX, now converting that base onto its own banking licenses. Whether breadth can compound like distribution is the most interesting open experiment in wave two.</p></div>`);

/* ═══ CH: OWNERSHIP — first in № 06, drawn from the owners pinned with the edition ═══ */
if (OWNERS) {
  const kind = e => OWNERS[e.name] || OWNERS._answers?.[e.name] || /acquired by/i.test(e.funding || '') ? 'group'
    : e.funding_stage === 'Public' ? 'listed' : (e.investors || []).length ? 'backed' : 'none';
  const k = E.reduce((m, e) => { const x = kind(e); m[x] = (m[x] || 0) + 1; return m; }, {});
  chapter('Who owns the neobanks');
  page(`
<div class="eyebrow">chapter 9 · ownership · new in this edition</div>
<h1>The challengers are<br>being bought</h1>
<div class="chartbox"><div class="ct2">who is behind ${N} neobanks</div>
${hbar([
    ['Part of a larger group', k.group || 0, '#FF5C16'],
    ['Listed on its own', k.listed || 0, '#89B0FF'],
    ['Named outside investors', k.backed || 0, '#D075FF'],
    ['No owner or investor on record', k.none || 0, '#55555F'],
  ], { labelW: 230 })}
<div class="src">each neobank counted once, in the first row that fits · last row means our record names nobody, not that nobody exists · neobankbeat dataset, ${MONTH}</div></div>
<p><b>${k.group} of ${N}</b> neobanks we track belong to a larger company. Some were born that way: Marcus at Goldman Sachs, Openbank at Santander, Sony Bank at Sony Financial Group. Others were challengers first, and 2026 added several.</p>
<h2>Some that changed hands in 2026</h2>
<table>
<tr><th scope="col">neobank</th><th scope="col">buyer</th><th scope="col">when</th><th scope="col">what it was</th></tr>
<tr><td>Pomelo</td><td>Zepz</td><td class="mono">January</td><td>US credit card that sends money home; paused and folded in</td></tr>
<tr><td>Step</td><td>Beast Industries</td><td class="mono">February</td><td>US teen banking; the buyer is MrBeast's company</td></tr>
<tr><td>Brex</td><td>Capital One</td><td class="mono">April</td><td>US corporate cards and banking for startups</td></tr>
<tr><td>Zengo</td><td>eToro</td><td class="mono">April</td><td>Self-custodial wallet without a seed phrase</td></tr>
<tr><td>Curve</td><td>Lloyds Bank</td><td class="mono">May</td><td>UK app that puts every card into one</td></tr>
<tr><td>Cypher</td><td>Nium</td><td class="mono">July</td><td>Crypto card, switched off within two months</td></tr>
<tr><td>Bluevine</td><td>Valley National</td><td class="mono">agreed Sept</td><td>US small-business banking; not completed yet</td></tr>
</table>
<p>Look at the buyers. Two of the largest banks in the US and the UK bought apps built to replace them. For a customer, the useful question after a sale is not the brand but the wrapper: whether the account, the licence and the insurer stay the same.</p>
<div class="callout"><span class="k">look one up</span><p>Every profile now has an ownership page, for example <a href="https://www.neobankbeat.com/n/brex/who-owns/">neobankbeat.com/n/brex/who-owns</a>. Sources for each sale are company announcements, SEC filings and Companies House.</p></div>`);
}

/* ═══ CH: GEOGRAPHY — overview + 7 region pages ═══ */
chapter('Geography: seven regional markets');
page(`
<div class="eyebrow">chapter 10 · geography</div>
<h1>Seven markets,<br>seven playbooks</h1>
<div class="chartbox"><div class="ct2">active presence by region (multi-region players counted in each)</div>
${hbar(REGIONS.map(r => [r, regCount[r]]), { labelW: 170 })}
<div class="src">presence ≠ headquarters — Wise alone is active in six regions · neobankbeat dataset</div></div>
<p>Europe's ${regCount['Europe']} is a density record, not a size one: dozens of players per market, aggressive passporting, and the world's most active license regimes. Asia's ${regCount['Asia']} mixes licensed digital banks (Korea, Singapore, Hong Kong, the Philippines) with wallet giants that became banks in all but name. The following pages profile each region: its model, its champions, and the number that tells its story.</p>
<p style="color:var(--dim)">Regional pages list a representative selection; the full per-country view lives in the interactive <a href="https://www.neobankbeat.com/map/">world map</a> at neobankbeat.com.</p>`);

const REGION_COPY = {
  'Europe': ['License-dense, margin-thin', 'The deepest bench of licensed digital banks (Monzo, Starling, bunq, N26) plus the EMI capital of the world. MiCA has made it the clearest jurisdiction for crypto neobanks; profitability, not regulation, is the binding constraint. Watch: euro-stablecoin card programmes scaling under the EMT regime.'],
  'Asia': ['Licensed giants & superapp gravity', 'KakaoBank and Toss Bank turned messaging distribution into top-tier banks; Singapore and Hong Kong minted purpose-built digital licenses (GXS, MariBank, ZA, Mox); the Philippines and Indonesia run wallet-first (GCash, Maya, DANA). The scale ceiling here is national population, and it is high.'],
  'North America': ['Partner-bank capital of the world', 'The US model: tech company in front, sponsor bank behind — Chime, Current, Dave, Mercury. That is changing: Chime agreed to buy its sponsor bank, Nubank and Revolut hold conditional approvals for charters of their own, and Capital One bought Brex. Canada runs a small licensed cluster (EQ, Neo, KOHO, Wealthsimple).'],
  'Latin America': ['The Nubank effect', `The region that proved neobanking at civilisational scale: Nubank (${nubankM}M), Mercado Pago, PicPay, PagBank, plus strong national champions (Ualá, Klar, Stori, Nequi, Daviplata). Default-yield accounts are table stakes; dollar-stablecoin demand (DolarApp, El Dorado, Lemon) is the fastest-moving frontier.`],
  'Africa': ['Payments first, banking second', 'Agent networks and mobile money built the rails; neobanking is being layered on top. Nigeria is the epicentre — OPay and PalmPay at mass scale, Moniepoint as SMB backbone, Kuda on a microfinance license. TymeBank (SA) proved kiosk+app hybrid onboarding; francophone West Africa (Djamo, Wave) is the next density play.'],
  'MENA': ['Regulator-minted digital banks', 'The Gulf hands out purpose-built licenses (D360, Vision Bank, Zand, Wio, stc bank) with sovereign capital behind them; Egypt banks the informal economy (Khazna, MNT-Halan, Telda); Türkiye runs bank-backed super-wallets (Enpara, Papara). Islamic digital banking is the structural niche with global export potential.'],
  'Oceania': ['Small market, sharp lessons', 'Australia\'s neobank experiment consolidated hard (Up thriving inside Bendigo; Judo profitable in SMB lending; Volt and Xinja gone) — proof that licenses without unit economics don\'t survive. NZ\'s Hnry exports the most interesting freelancer-banking model anywhere.'],
};
for (const r of REGIONS) {
  const list = E.filter(e => e.active_regions.includes(r));
  const named = list.filter(e => e.reported_users?.value_millions).sort((a, b) => b.reported_users.value_millions - a.reported_users.value_millions).slice(0, 8);
  const fill = list.filter(e => !named.includes(e)).slice(0, 16 - named.length);
  const show = [...named, ...fill];
  const [tag, copy] = REGION_COPY[r];
  page(`
<div class="eyebrow">chapter 10 · geography</div>
<h1>${r}</h1>
<div class="statrow">
  <div class="stat"><div class="n">${regCount[r]}</div><div class="l">active neobanks</div></div>
  <div class="stat"><div class="n ct">${regByCat[r].T}</div><div class="l">traditional</div></div>
  <div class="stat"><div class="n ch">${regByCat[r].H}</div><div class="l">hybrid</div></div>
  <div class="stat"><div class="n cw">${regByCat[r].W}</div><div class="l">web3-native</div></div>
</div>
<h3>${tag}</h3>
<p>${copy}</p>
<table class="applist">
<tr><th scope="col">selected players</th><th scope="col">hq</th><th scope="col">est.</th><th scope="col">custody</th><th scope="col">regulation</th></tr>
${show.map(e => `<tr><td>${esc(e.name)}</td><td>${esc(e.hq)}</td><td>${e.founded}</td><td>${esc(e.custody.split(' ')[0])}</td><td>${esc(e.regulation_type)}</td></tr>`).join('\n')}
</table>
<p style="color:var(--dim);font-size:8pt">selection = largest reported user bases + representative sample · full list in Appendix A and at neobankbeat.com/?map=${({'Europe':'EU','Asia':'AS','North America':'NA','Latin America':'LA','Africa':'AF','MENA':'ME','Oceania':'OC'})[r]}</p>`);
}

/* ═══ CH: NICHES ═══ */
chapter('The niche wave');
page(`
<div class="eyebrow">chapter 11 · niches</div>
<h1>One in three picks<br>an audience first</h1>
<div class="chartbox"><div class="ct2">${nicheTotal} niche-first neobanks by audience</div>
${hbar(niches.slice(0, 10).map(([k, v]) => [k.length > 24 ? k.slice(0, 23) + '…' : k, v]), { labelW: 210 })}
<div class="src">audience as positioned by the provider · neobankbeat dataset</div></div>
<p>The niche wave is the industry's quiet consensus that "better bank for everyone" is over as a venture pitch. Three structural reasons: <b>acquisition cost</b> (communities beat ad auctions), <b>genuinely different product surface</b> (Sharia compliance, freelancer tax filing, parental controls are products, not skins), and <b>underwriting edge</b> (serving the niche <i>is</i> the moat — Zolve underwrites new US arrivals on home-country credit history that generic banks can't read).</p>
<p>The three niches we'd watch hardest: <b>faith-based</b> (${nOf('faith-based')} tracked, from UK startups to Gulf licensed banks — a structurally underserved market measured in hundreds of millions), <b>immigrant banking</b> (${nOf('immigrants & migrants')} tracked — a remittance business wearing a checking account, converging fast with stablecoin rails), and <b>kids & family</b> (${nOf('gen alpha · kids & family')} tracked — a two-decade customer-acquisition play whose retention thesis remains unproven).</p>`);

page(`
<div class="eyebrow">chapter 11 · niches</div>
<h2>The full niche map</h2>
<table>
<tr><th scope="col">audience</th><th scope="col">n</th><th scope="col">representative players</th><th scope="col">the structural edge</th></tr>
${niches.map(([k, v]) => {
  const ex = E.filter(e => e.audience === k).slice(0, 3).map(e => e.name).join(', ');
  const edges = {
    'SMB & freelancers': 'Invoicing, tax and lending are the product; the account is the wedge',
    'underbanked': 'First-rail economics — no incumbent to displace',
    'freelancers & gig workers': 'Income smoothing and tax automation generic banks can\u2019t price',
    'gen z & students': 'CAC via social distribution; monetisation bet deferred to graduation',
    'immigrants & expats': 'Cross-border credit-history portability; converging with stablecoin rails',
    'kids & families': 'Two-decade LTV thesis; parental controls as the actual product',
    'faith-based': 'Compliance (Sharia screening) is binary — you serve it or you don\u2019t',
    'travelers & nomads': 'Multi-currency and FX margin; thinnest moat of the set',
    'creators & influencers': 'Revenue-stream underwriting off platform APIs',
    'crypto natives': 'Self-custody and onchain yield as default expectations',
  };
  return `<tr><td>${esc(k)}</td><td class="mono">${v}</td><td>${esc(ex)}</td><td>${esc(edges[k] || 'Audience-specific underwriting or compliance edge')}</td></tr>`;
}).join('\n')}
</table>
<p style="color:var(--dim);font-size:8.4pt">representative players = first entries per niche in the dataset; full filterable lists at neobankbeat.com/?niche=…</p>`);

/* ═══ CH: TRANSPARENCY ═══ */
chapter('Transparency & link rot');
page(`
<div class="eyebrow">chapter 12 · hygiene</div>
<h1>The industry's broken<br>paper trail</h1>
<div class="statrow">
  <div class="stat"><div class="n">714</div><div class="l">outbound urls audited</div></div>
  <div class="stat"><div class="n ca">113</div><div class="l">legal links found dead</div></div>
  <div class="stat"><div class="n">60</div><div class="l">repaired to live documents</div></div>
  <div class="stat"><div class="n">53</div><div class="l">removed as unresolvable</div></div>
</div>
<p>Before the first edition, in July 2026, we audited every outbound URL — official sites, terms of service, privacy policies, registers. The result is a small case study in industry hygiene: <b>113 legal-document links returned hard 404s</b>. Sixty could be repaired by locating the moved document on the same domain; fifty-three resolve nowhere we could verify, and were removed under our no-guessed-links rule.</p>
<p>Why it matters beyond pedantry: the terms document is where the actual custody and insurance arrangement lives — the difference between "FDIC insured" as legal fact and as vibe. An industry that moves its legal documents without redirects, or removes them entirely, is an industry whose fine print effectively expires. Of ${N} tracked entities, only <b>${termsN} currently carry a verified, live terms link</b>.</p>
<div class="callout"><span class="k">a standing offer</span><p>Any neobank that maintains stable, linkable legal documents gets them verified in the directory within days — issue templates at github.com/andreolf/neobankbeat.</p></div>`);

/* ═══ CH: FUTURE NARRATIVES ═══ */
chapter('Future narratives');
page(`
<div class="eyebrow">chapter 13 · future narratives</div>
<h1>The stories that will<br>write the next editions</h1>
<p>Everything before this page is measurement. This chapter is the map of narratives we expect to shape the dataset over the next 24 months — each paired, in the table overleaf, with the signal that will tell us whether it's real. All of it is editorial judgment; treat accordingly.</p>
<h3>01 · Agentic commerce: the customer that is software</h3>
<p>AI agents are acquiring the ability to hold value and spend it — self-custodial smart accounts, contract-enforced spending limits, and machine-payable HTTP (the x402 pattern: a server answers <span class="mono">402 Payment Required</span>, the agent pays in stablecoins, the resource unlocks). This creates a customer category that cannot pass a selfie check but can transact millions of times a day. The first neobank-shaped products for machines — balances, limits, statements, controls, but for a fleet of agents — are a matter of quarters, not years. The strategic question for every custodial player: your compliance stack is built to identify humans; who underwrites a language model with a wallet?</p>
<h3>02 · Stablecoin payroll and the invisible dollar account</h3>
<p>The LatAm dollar-account apps proved demand for holding wages in digital dollars. The next step is upstream: salaries, contractor payouts and creator earnings settling directly in stablecoins, with the neobank reduced to a beautiful interface over a token balance. Remittance-heavy corridors (the immigrant-banking niche of chapter 11) get there first because the pain is measured in percentage points per transfer.</p>
<h3>03 · Tokenized deposits: the empire banks back</h3>
<p>The incumbent answer to stablecoins is not "no" — it is deposits that settle like tokens while remaining insured bank money. If tokenized-deposit networks reach consumer rails, the neat stablecoin-vs-deposit boundary this report relies on starts to blur, and wave one gets a path to programmable money that never leaves the regulated perimeter.</p>`);
page(`
<div class="eyebrow">chapter 13 · future narratives</div>
<h3>04 · The neobank as protocol</h3>
<p>Wave three's logical endpoint: the "account" is a smart contract standard, cards and IBANs are interchangeable modules from regulated partners, and the app is just one of many front-ends. Gnosis Pay chose this path outright: it closed its own consumer card in December 2026 to supply the rail to others. If that pattern spreads, this directory's unit of analysis shifts from companies to <i>stacks</i>.</p>
<h3>05 · AI-native banking: the interface dissolves</h3>
<p>Chat-first money management is the shallow version. The deep version is delegation: an agent that idles your balance into yield, times FX, disputes fees and switches providers — the neobank's relationship moving from "user opens app" to "agent negotiates with API". Loyalty, the industry's scarcest asset, becomes a parameter in someone else's optimiser.</p>
<h3>06 · Identity without documents</h3>
<p>Passkeys killed the password; zero-knowledge credentials aim at the passport upload — proving "over 18, sanctioned-list-clear, EU resident" without revealing anything else. If regulators accept selective disclosure, the KYC/no-KYC binary of chapter 8 becomes a spectrum, and the card-only bucket becomes the default architecture.</p>
<table>
<tr><th scope="col">narrative</th><th scope="col">the signal we'll track in this dataset</th><th scope="col">status, ${MONTH.toLowerCase()}</th></tr>
<tr><td>Agentic commerce</td><td>First entities with agent-specific products; x402-payable services</td><td>precursors only (${noKyc.length} no-KYC self-custodial apps)</td></tr>
<tr><td>Stablecoin payroll</td><td>Payroll/payout features in the immigrant &amp; freelancer niches</td><td>early (${niches.find(n=>/immigrant/i.test(n[0]))?.[1] ?? 9} immigrant-focused players)</td></tr>
<tr><td>Tokenized deposits</td><td>Licensed banks (${licBanks} tracked) shipping token-settled consumer money</td><td>pilots, no consumer rails yet</td></tr>
<tr><td>Neobank as protocol</td><td>Multiple front-ends sharing one card/account rail</td><td>early: Gnosis Pay moved from its own card to white-label</td></tr>
<tr><td>AI-native banking</td><td>Agent/automation features as primary interface</td><td>chat assistants only</td></tr>
<tr><td>Identity without documents</td><td>First zk-credential onboarding accepted by a card programme</td><td>not yet observed</td></tr>
</table>
<div class="callout"><span class="k">how to read this chapter</span><p>Narratives are hypotheses, not findings. Each future edition re-scores this table — publicly, against the same signals — so being wrong will at least be legible.</p></div>`);

/* ═══ CH: OUTLOOK ═══ */
chapter('Outlook & watchlist');
page(`
<div class="eyebrow">chapter 14 · outlook</div>
<h1>What we're watching<br>into ${monthName(NEXT_SLUG)}</h1>
<h3>01 · 18 January: the US stablecoin law takes effect</h3>
<p>The GENIUS Act applies from 18 January 2027. The OCC's and FDIC's rules are final; the Treasury's main rule was still pending in mid-December, and no issuer held a licence then. Only ${stByCat.T} of ${T} traditional neobanks support stablecoins today. If the law matters to them, that is the number that moves.</p>
<h3>02 · Three apps trying to become American banks</h3>
<p>Nubank has to fund its US bank by the end of January and open it by the end of July. Chime expects to own Stride, the bank behind it, by June. Revolut aims to open during 2027. All three still need regulators to finish saying yes, and we expect at least one date to slip. <i>(Our reading.)</i></p>
<h3>03 · Europe after the transition</h3>
<p>MiCA's transition ended on 1 July 2026: a crypto firm serving EU customers now needs its own authorisation. Register entries beat press releases.</p>
<h3>04 · Cards for people who hold their own keys</h3>
<p>Four closed in half a year, for different reasons: a hack, a sale, a change of strategy, and one that gave none. We think they shared one problem: a card costs money to run, and few people used it. Watch who issues the next one, and who pays for it. <i>(Our reading.)</i></p>
<h3>05 · More neobanks changing hands</h3>
<p>Valley National expects to complete its purchase of Bluevine in early 2027. Banks used to copy neobanks. In 2026 they started buying them (see chapter 9).</p>
<div class="callout"><span class="k">next edition</span><p>The State of Neobanks — ${NEXT_MONTH} ships early next month: same method, fresh data, deltas tracked against this edition.${GAP > 1 ? ' There was no December edition, so this one covers two months.' : ''} Subscribe at neobankbeat.substack.com.</p></div>`);

/* ═══ CH: METHOD IN FULL ═══ */
chapter('Method, in full');
page(`
<div class="eyebrow">chapter 15 · method</div>
<h1>How the sausage<br>is measured</h1>
<h3>Inclusion pipeline</h3>
<ol>
<li><b>Intake:</b> candidates arrive via public GitHub issue templates, our own monitoring, and reader submissions to the newsletter.</li>
<li><b>Liveness check:</b> product must be verifiably live and onboarding — an app-store listing with recent releases, a working sign-up, or a register entry plus active status. Waitlists and "coming soon" don't count.</li>
<li><b>Scope check:</b> consumer/SMB money app with everyday-banking ambition. We exclude pure infrastructure (BaaS, issuer-processors), trading-only apps, and superapp payment features without a banking surface.</li>
<li><b>Field verification:</b> each field is sourced independently — registers for licenses, terms documents for custody arrangements, filings for user counts. Unverifiable fields stay null.</li>
<li><b>Continuous review:</b> link-rot audits (chapter 12), monthly liveness re-checks on a rotating cohort, and removal on confirmed shutdown.</li>
</ol>
<h3>Known limitations — read before quoting</h3>
<ul>
<li><b>Survivorship by design:</b> founding-year charts describe today's industry's origins, not historical founding rates.</li>
<li><b>Presence ≠ market share:</b> regional counts weight Wise's six-region footprint equally with a single-country app.</li>
<li><b>Self-reported scale:</b> user figures mix customers, MAU and registered wallets; we preserve each source's metric rather than harmonising by guesswork.</li>
<li><b>Classification judgment:</b> wave and regulation labels involve edge calls (chapter 1's "categories are dissolving" finding cuts both ways). Disagreements are adjudicated in public via GitHub issues.</li>
<li><b>Coverage bias:</b> English-language and register-covered markets surface faster; we assume undercounting in Central Asia, francophone Africa and parts of LatAm.</li>
</ul>
<div class="callout"><span class="k">corrections</span><p>Found an error? File a data-fix issue at github.com/andreolf/neobankbeat — corrections land in the dataset within days and in the next month's edition, credited.</p></div>`);

/* ═══ APPENDIX A: full directory ═══ */
chapter('Appendix A — the full directory');
const sorted = [...E].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
const PER = 34;
for (let i = 0; i < sorted.length; i += PER) {
  const chunk = sorted.slice(i, i + PER);
  page(`
<div class="eyebrow">appendix a · all ${N} tracked neobanks (${i + 1}–${Math.min(i + PER, N)})</div>
<table class="applist">
<tr><th scope="col">name</th><th scope="col">wave</th><th scope="col">hq</th><th scope="col">est.</th><th scope="col">custody</th><th scope="col">stables</th><th scope="col">kyc</th></tr>
${chunk.map(e => `<tr><td>${esc(e.name)}</td><td><span class="${e.category === 'traditional' ? 'ct' : e.category === 'hybrid' ? 'ch' : 'cw'}">${e.category === 'traditional' ? 'T' : e.category === 'hybrid' ? 'H' : 'W'}</span></td><td>${esc(e.hq)}</td><td>${e.founded}</td><td>${esc(e.custody.split(' ')[0])}</td><td>${e.stablecoins ? 'yes' : '—'}</td><td>${esc(e.kyc)}</td></tr>`).join('\n')}
</table>`);
}

/* ═══ APPENDIX B: schema ═══ */
chapter('Appendix B — dataset & schema');
page(`
<div class="eyebrow">appendix b · reproducibility</div>
<h1>The dataset behind<br>every number</h1>
<p>Everything in this report derives from <span class="mono">neobankbeat.com/data.json</span> — the machine-readable export of the neobankbeat directory (MIT license). Key fields:</p>
<table>
<tr><th scope="col">field</th><th scope="col">meaning</th></tr>
<tr><td class="mono">category</td><td>traditional · hybrid · web3-native (the three waves)</td></tr>
<tr><td class="mono">custody</td><td>Custodial · Self-custodial · MPC self-custodial · Mixed</td></tr>
<tr><td class="mono">regulation_type</td><td>derived: Licensed bank, Partner-bank model, E-money institution, MiCA CASP (EU), Self-custodial software, …</td></tr>
<tr><td class="mono">kyc</td><td>Yes · No · Card only (permissionless wallet, identified cardholder)</td></tr>
<tr><td class="mono">stablecoins</td><td>any verified stablecoin support: balances, rails, cards or transfers</td></tr>
<tr><td class="mono">cashback / yield</td><td>headline "up to" rates as advertised — not effective rates</td></tr>
<tr><td class="mono">active_regions / countries</td><td>verified operating footprint (presence, not HQ)</td></tr>
<tr><td class="mono">reported_users</td><td>self-reported scale with metric and as-of date; each figure cites its source</td></tr>
<tr><td class="mono">terms_url / privacy_url / x_handle</td><td>verified links only — nulls mean unverifiable, never unknown-guessed</td></tr>
</table>
<p>Update cadence: continuous, in the open. Corrections via GitHub issues (data-fix template) are typically resolved within days. The static profile pages at <span class="mono">/n/</span> and comparisons at <span class="mono">/vs/</span> regenerate from the same file, so site, dataset and report cannot drift apart.</p>`);

/* ═══ REFERENCES ═══ */
chapter('References');
page(`
<div class="eyebrow">references & further reading</div>
<h1>Sources</h1>
<ol class="reflist">
<li><b>neobankbeat dataset</b> — neobankbeat.com/data.json (primary source for all figures; MIT)</li>
<li><b>ESMA — Markets in Crypto-Assets Regulation (MiCA)</b>, incl. the public CASP register — esma.europa.eu/esmas-activities/digital-finance-and-innovation/markets-crypto-assets-regulation-mica</li>
<li><b>European Banking Authority — Payment institutions & EMI registers</b> — eba.europa.eu</li>
<li><b>UK Financial Conduct Authority — Financial Services Register</b> — register.fca.org.uk</li>
<li><b>US FDIC — deposit insurance & the custodial-account recordkeeping rule (12 CFR Part 375)</b> — fdic.gov</li>
<li><b>GENIUS Act of 2025</b> (Guiding and Establishing National Innovation for U.S. Stablecoins) — congress.gov</li>
<li><b>NMLS Consumer Access</b> (US state money-transmitter licenses) — nmlsconsumeraccess.org</li>
<li><b>SEC EDGAR</b> — public filings for listed neobanks (Nubank, SoFi, Chime, Dave, MoneyLion et al.) — sec.gov/edgar</li>
<li><b>World Bank — Global Findex Database</b> (banked/unbanked adults) — worldbank.org/globalfindex</li>
<li><b>Bank for International Settlements</b> — research on stablecoins & digital payments — bis.org</li>
<li><b>Citi GPS — stablecoin market scenarios to 2030</b> — citigroup.com/global/insights</li>
<li><b>Company disclosures</b> — investor-relations pages and annual reports as linked per-entity in the directory (Nubank IR, Block/Cash App, Revolut annual report, Kaspi.kz, KakaoBank, TymeBank, bKash/BRAC, Opera/OPay et al.)</li>
<li><b>Court records, In re Synapse Financial Technologies</b> (C.D. Cal. Bankr., 2024) and contemporaneous coverage — for the pass-through insurance discussion</li>
<li><b>neobankbeat blog</b> — long-form companions to each chapter — neobankbeat.com/blog</li>
</ol>
<p style="color:var(--dim);font-size:8.6pt">Where a chapter states an interpretation rather than a measurement (marked "our reading" or "speculative"), it is the publisher's editorial judgment, not a sourced fact.</p>`);

/* ═══ BACK COVER ═══ */
page(`
<div style="height:100%;display:flex;flex-direction:column;justify-content:space-between">
  <div></div>
  <div style="text-align:center">
    <div class="mono" style="font-size:26pt;font-weight:700">neobank<span class="ca">beat</span></div>
    <p style="margin-top:6mm;color:var(--muted)">who watches the neobanks?</p>
    <p style="color:var(--dim);font-size:9pt;margin-top:10mm">directory · <a href="https://www.neobankbeat.com/">neobankbeat.com</a><br>live dashboards · <a href="https://www.neobankbeat.com/map/">map</a> · <a href="https://www.neobankbeat.com/database/">database</a> · <a href="https://www.neobankbeat.com/matrix/">matrix</a> · <a href="https://www.neobankbeat.com/changelog/">changelog</a><br>newsletter · neobankbeat.substack.com<br>open data · github.com/andreolf/neobankbeat</p>
  </div>
  <div class="mono" style="font-size:8pt;color:var(--dim);text-align:center">the state of neobanks · ${MONTH} · ${EDITION} · © neobankbeat, MIT — cite freely with attribution</div>
</div>${catbar}`, { footer: false });

/* ── assemble TOC ── */
const tocHtml = `
<div class="eyebrow">contents</div>
<h1>In this edition</h1>
<table class="toc">
${tocEntries.map(([t, p]) => `<tr><td><a href="#pg-${p}" style="color:inherit">${esc(t)}</a></td><td class="pg"><a href="#pg-${p}">${String(p).padStart(2, '0')}</a></td></tr>`).join('\n')}
</table>
<p style="color:var(--dim);margin-top:8mm">Entries are clickable — they jump to the chapter, in this PDF and in the web edition. Charts are generated from the dataset at build time.</p>`;
pages[TOC_IDX - 1].html = tocHtml;

/* ── render ── */
const body = pages.map((p, i) => `<section class="page ${p.cls}" id="pg-${i + 1}">${p.html}
${p.footer ? `<div class="pfoot"><span><b>the state of neobanks</b> · ${MONTH.toLowerCase()} · ${EDITION}</span><span>neobankbeat.com · ${String(i + 1).padStart(2, '0')} / ${pages.length}</span></div>` : ''}</section>`).join('\n');

const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<title>The State of Neobanks — ${MONTH} · neobankbeat</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@400;500;700&family=Noto+Sans+Mono:wght@400;500;700&display=swap" rel="stylesheet">
<style>${CSS}</style>
</head>
<body>
${body}
</body>
</html>`;

fs.mkdirSync(path.join(ROOT, 'reports'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'reports', 'report-src.html'), html);

/* ── web edition: free preview (first chapters) at /report/<slug>/ ───
   the rest is gated: subscribe on substack → the PDF download starts.
   truncation happens at build time so the locked chapters never ship
   in the HTML (view-source clean).                                    */
const FREE_CHAPTERS = 6;                                     // through "A short history" — the opening third
const PDF_URL = `/reports/dl-vq3x8k/state-of-neobanks-${ED_SLUG}.pdf`;
const gatePage = tocEntries[FREE_CHAPTERS][1];               // first locked page
const chapterStarts = new Map(tocEntries.map(([t, p], i) => [p, { t, i }]));
/* In the PDF every chapter opens a printed page, so a per-page <h1> is right
   there. The web edition is one continuous document, where eight <h1>s leave a
   screen reader with eight competing document titles and no hierarchy to skim.
   Headings shift down one level here only — the PDF markup above is untouched —
   and WEBCSS restores the type scale, so the page looks identical. */
const demote = (h) => h
  .replace(/<(\/?)h3\b/g, '<$1h4')
  .replace(/<(\/?)h2\b/g, '<$1h3')
  .replace(/<(\/?)h1\b/g, '<$1h2');

let webSections = pages.map((p, i) => ({ ...p, no: i + 1 }))
  .filter(p => p.footer && p.no !== TOC_IDX && p.no < gatePage)
  .map(p => {
    const ch = chapterStarts.get(p.no);
    return `<section class="wsec"${ch ? ` id="ch${ch.i}"` : ''}>${demote(p.html)}</section>`;
  }).join('\n');
/* the cover title becomes the page's single h1; its own two subsections come
   back up to h2 so the first chapter does not jump h1 → h3 */
const coverEnd = webSections.indexOf('</section>');
webSections = webSections.slice(0, coverEnd).replace(/<(\/?)h2\b/g, '<$1h1').replace(/<(\/?)h3\b/g, '<$1h2')
  + webSections.slice(coverEnd);
const lockedChapters = tocEntries.slice(FREE_CHAPTERS).map(([t]) => t);

const WEBCSS = `
body{background:var(--bg);-webkit-font-smoothing:antialiased}
footer{border-top:1px solid var(--line);margin-top:56px;padding:26px 20px}
.fwrap{max-width:960px;margin:0 auto;display:flex;gap:14px;flex-wrap:wrap;align-items:center;font-family:'Noto Sans Mono',monospace;font-size:11px;color:var(--dim,#6b6b7a)}
.fwrap a{color:var(--muted);text-decoration:none}
.fwrap a:hover{color:var(--acc)}
.wsite{background:var(--bg,#0A0A10);border-bottom:1px solid var(--line)}
.wsitein{max-width:960px;margin:0 auto;padding:10px 20px;display:flex;gap:16px;align-items:center;flex-wrap:wrap}
.wsitein a{font-family:'Noto Sans Mono',monospace;font-size:11px;letter-spacing:.5px;color:var(--muted);text-decoration:none}
.wsitein a:hover{color:var(--text)}
.wsitein a.on{color:var(--acc)}
.chlbl{font-family:'Noto Sans Mono',monospace;font-size:9.5px;letter-spacing:1.2px;text-transform:uppercase;color:var(--dim,#6b6b7a);margin-right:2px}
.wtop{position:sticky;top:0;z-index:9;background:rgba(10,10,16,.92);backdrop-filter:blur(8px);border-bottom:1px solid var(--line)}
.wtopin{max-width:960px;margin:0 auto;padding:10px 20px;display:flex;gap:14px;align-items:center;overflow-x:auto;white-space:nowrap;scrollbar-width:none}
.wtopin::-webkit-scrollbar{display:none}
.wtopin .logo{font-family:'Noto Sans Mono',monospace;font-weight:700;font-size:13px;color:var(--text);text-decoration:none;margin-right:6px}
.wtopin a.chl{font-family:'Noto Sans Mono',monospace;font-size:10.5px;letter-spacing:.5px;color:var(--muted);text-decoration:none;padding:4px 8px;border-radius:6px}
.wtopin a.chl:hover{color:var(--text);background:var(--panel2)}
.whero{max-width:960px;margin:0 auto;padding:64px 20px 34px}
.whero .badge{display:inline-block;font-family:'Noto Sans Mono',monospace;font-size:10.5px;letter-spacing:1.5px;text-transform:uppercase;color:var(--muted);border:1px solid var(--line);border-radius:99px;padding:5px 13px;margin-bottom:20px}
.whero .big{font-size:clamp(34px,7vw,58px);font-weight:700;letter-spacing:-2px;line-height:1.03}
.whero .big em{font-style:normal;color:var(--acc)}
.wcta{display:flex;gap:10px;flex-wrap:wrap;margin-top:22px}
.wcta a{font-family:'Noto Sans Mono',monospace;font-size:12px;text-decoration:none;border-radius:8px;padding:10px 16px;border:1px solid var(--line);color:var(--text)}
.wcta a.pri{background:var(--acc);border-color:var(--acc);color:#0A0A10;font-weight:700}
.wsec{max-width:960px;margin:0 auto;padding:44px 20px;border-bottom:1px solid var(--line);opacity:0;transform:translateY(14px);transition:opacity .5s ease,transform .5s ease}
.wsec.in{opacity:1;transform:none}
/* headings sit one level lower here than in the PDF (see demote() above), so the
   type scale is re-pinned to the level each heading now occupies */
.wsec h1,.wsec h2{font-size:clamp(22px,4vw,30px);letter-spacing:-1px;line-height:1.1;margin-bottom:6mm}
.wsec h3{font-size:15pt;letter-spacing:-.3px;margin:7mm 0 3.5mm}
.wsec h4{font-size:11pt;margin:5mm 0 2.5mm}
.wsec .finding h4{margin:0 0 1.5mm}
.wsec h1 em,.wsec h2 em{font-style:normal;color:var(--acc)}
.wsec p,.wsec li{font-size:15px}
.wsec table{font-size:13px}
.wsec th{font-size:10px}
.wsec .statrow{flex-wrap:wrap}
.wsec .stat{min-width:130px}
.wfoot{max-width:960px;margin:0 auto;padding:40px 20px;color:var(--dim);font-family:'Noto Sans Mono',monospace;font-size:11px}
.wtopin a.chl.lk{opacity:.45}
.wfade{max-width:960px;margin:-170px auto 0;height:170px;background:linear-gradient(to bottom,transparent,var(--bg) 78%);position:relative;pointer-events:none}
.wgate{max-width:760px;margin:0 auto 60px;padding:34px 30px;background:var(--panel);border:1px solid var(--acc);border-radius:16px;position:relative}
.wgate .k{font-family:'Noto Sans Mono',monospace;font-size:10px;letter-spacing:2px;text-transform:uppercase;color:var(--acc)}
.wgate h2{font-size:clamp(21px,3.4vw,27px);margin:10px 0 8px;letter-spacing:-.5px}
.wgate p{color:var(--muted);font-size:14.5px;margin:0 0 10px}
.wlocked{columns:2;gap:22px;margin:14px 0 18px;padding:0;list-style:none}
.wlocked li{font-family:'Noto Sans Mono',monospace;font-size:11.5px;color:var(--dim);padding:4px 0;break-inside:avoid}
.wlocked li::before{content:"🔒 ";font-size:10px}
.wgate .alt{font-family:'Noto Sans Mono',monospace;font-size:11.5px;color:var(--dim);margin-top:10px}
.wgate .alt a{color:var(--acc)}
.nbform{display:flex;gap:8px;margin:8px 0 8px}
.nbform input{flex:1;min-width:0;background:var(--bg);border:1px solid var(--line);border-radius:8px;color:var(--text);font-family:'Noto Sans Mono',monospace;font-size:13px;padding:11px 14px}
.nbform input::placeholder{color:var(--dim)}
.nbform input:focus{outline:none;border-color:var(--acc)}
.nbform button{font-family:'Noto Sans Mono',monospace;font-weight:700;font-size:13px;background:var(--acc);color:#0A0A10;border:none;border-radius:8px;padding:11px 20px;cursor:pointer;white-space:nowrap}
.nbform button:hover{filter:brightness(1.12)}
.nbnote{font-family:'Noto Sans Mono',monospace;font-size:10.5px;color:var(--dim);margin:0 0 4px}
@media(max-width:480px){.nbform{flex-direction:column}}
.wgate.done .lockedui{display:none}
.wgate.done.keepform .lockedui{display:block}
.wgate .doneui{display:none}
.wgate.done .doneui{display:block}
/* Substack's embed doesn't reflow below ~420px, so small screens get our own
   form → their responsive subscribe page, prefilled. */
/* the embed can't reflow below ~420px — narrow screens render it at 480px
   scaled down to fit (see fit() below): visible, tappable, stays on-page */
.doneui .big{font-size:21px;font-weight:700;margin:8px 0}
@media(max-width:720px){.two{columns:1}.wsec table{display:block;overflow-x:auto}.statrow{gap:3mm}.wlocked{columns:1}}
`;

const webHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>The State of Neobanks — ${MONTH} · web edition · neobankbeat</title>
<meta name="description" content="The State of Neobanks ${MONTH}: opening chapters free online. ${N} verified-active neobanks measured on custody, licenses, cards and stablecoins.">
<link rel="canonical" href="https://www.neobankbeat.com/report/${ED_SLUG}/">
<meta name="theme-color" content="#0A0A10">
<meta property="og:type" content="article">
<meta property="og:site_name" content="neobankbeat">
<meta property="og:title" content="The State of Neobanks — ${MONTH} · web edition">
<meta property="og:description" content="The opening chapters free online. Full ${pages.length}-page designed PDF free for newsletter subscribers.">
<meta property="og:url" content="https://www.neobankbeat.com/report/${ED_SLUG}/">
<meta property="og:image" content="https://www.neobankbeat.com/report/cover-${ED_SLUG}.png">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:image" content="https://www.neobankbeat.com/report/cover-${ED_SLUG}.png">
<link rel="icon" href="/favicon.ico" sizes="64x64">
<link rel="icon" type="image/png" href="/favicon.png" sizes="64x64">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="preload" href="/fonts/space-grotesk.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/noto-sans-mono.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/fonts/fonts.css">
<script defer src="/_vercel/insights/script.js"></script>
<script defer src="/track.js"></script>
<script async src="https://www.googletagmanager.com/gtag/js?id=G-E3KE01L5DL"></script>
<script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag("js",new Date());(function(){var s=screen.width+"x"+screen.height,go=function(){gtag("config","G-E3KE01L5DL")};if(navigator.webdriver||/^(800x600|1280x1200|1366x1366|1280x1600|1024x1024)$/.test(s))return;if(s=="1920x1080"&&/Linux/.test(navigator.platform)&&!/Android/.test(navigator.userAgent)&&!document.referrer){var e=["pointermove","keydown","wheel","touchstart"],h=function(){e.forEach(function(n){removeEventListener(n,h,true)});go()};e.forEach(function(n){addEventListener(n,h,true)});return}go()})()</script>
<script type="application/ld+json">
${JSON.stringify(withCrumbs({ '@context': 'https://schema.org', '@type': 'Report', name: `The State of Neobanks — ${MONTH}`, url: `https://www.neobankbeat.com/report/${ED_SLUG}/`, datePublished: '2026-08-13', publisher: { '@type': 'Organization', name: 'neobankbeat', url: 'https://www.neobankbeat.com' }, isAccessibleForFree: 'False', hasPart: { '@type': 'WebPageElement', isAccessibleForFree: 'True', cssSelector: '.wsec' }, description: `Monthly report on ${N} verified-active neobanks: custody, licenses, cards, stablecoins, geography and niches. First ${FREE_CHAPTERS} chapters free online; full PDF free for newsletter subscribers.` }, ['report', 'https://www.neobankbeat.com/report/'], [MONTH, `https://www.neobankbeat.com/report/${ED_SLUG}/`]))}
</script>
<style>${CSS}${WEBCSS}</style>
</head>
<body>
<nav class="wsite" aria-label="Primary"><div class="wsitein">
  <a class="logo" href="/">neobank<span style="color:var(--acc)">beat</span></a>
${NAV_LINKS.map(([href, label]) => `  <a${href === '/report/' ? ' class="on"' : ''} href="${href}">${label}</a>`).join('\n')}
</div></nav>
<nav class="wtop" aria-label="Chapters"><div class="wtopin">
  <span class="chlbl">chapters</span>
  ${tocEntries.map(([t], i) => i < FREE_CHAPTERS
    ? `<a class="chl" href="#ch${i}">${esc(t.replace(/ — .*| &.*|:.*/, ''))}</a>`
    : `<a class="chl lk" href="#gate" title="subscribe to unlock">🔒 ${esc(t.replace(/ — .*| &.*|:.*/, ''))}</a>`).join('')}
</div></nav>
<div class="whero">
  <span class="badge">monthly report · ${EDITION} · ${MONTH} · web edition</span>
  <div class="big">the state of <em>neobanks</em></div>
  <p style="font-size:17px;color:var(--muted);max-width:640px;margin-top:16px">${N} verified-active digital banks, measured — custody, licenses, cards, stablecoins, geography and the fine print. The opening third is free below; the full ${pages.length}-page designed PDF is free for subscribers. ${ASOF}.</p>
  <div class="wcta">
    <a class="pri" href="#gate">get the full PDF — free →</a>
    <a href="/data.json">raw data</a>
  </div>
</div>
${webSections}
<div class="wfade"></div>
<div class="wgate" id="gate">
  <div class="lockedui">
    <span class="k">the subscriber edition</span>
    <h2>You've read the opening third. Unlock the other ${lockedChapters.length} chapters.</h2>
    <p>Subscribe to the (free) newsletter and the full ${pages.length}-page designed PDF downloads <b>instantly, right here</b> — plus every monthly edition lands in your inbox. No spam, no paid tier.</p>
    <ul class="wlocked">
${lockedChapters.map(t => `      <li>${esc(t)}</li>`).join('\n')}
    </ul>
    <div id="sswrap" style="max-width:480px;margin:0 auto;overflow:hidden">
      <iframe loading="lazy" sandbox="allow-scripts allow-same-origin allow-forms" src="https://neobankbeat.substack.com/embed" title="Subscribe to the neobankbeat newsletter" id="ssembed" style="width:100%;max-width:480px;height:150px;border:1px solid var(--line);border-radius:12px;background:#fff;display:block;margin:0 auto;filter:invert(.92) hue-rotate(180deg)" frameborder="0" scrolling="no"></iframe>
    </div>
    <p class="nbnote" style="margin-top:10px;text-align:center">free · via Substack · hit subscribe — your download starts as you finish</p>
    <button id="dlready" style="display:none;margin:12px auto 0;font-family:'Noto Sans Mono',monospace;font-size:14px;font-weight:700;background:var(--acc);color:#0A0A10;border:none;border-radius:10px;padding:13px 24px;cursor:pointer">✓ subscribed — download the report ↓</button>
    <p class="alt" style="text-align:center">already subscribed, or the box didn't load? <a href="#" id="haveit">just download →</a></p>
  </div>
  <div class="doneui">
    <span class="k">✓ thanks</span>
    <div class="big">Your download is starting…</div>
    <p>If it didn't, <a href="${PDF_URL}" download rel="nofollow" style="color:var(--acc)">download the PDF directly</a>. Not subscribed yet? Use the box above — the ${NEXT_MONTH.split(' ')[0]} edition ships there.</p>
  </div>
</div>
<div class="wfoot">© neobankbeat · MIT — cite freely with attribution · <a href="/" style="color:var(--acc)">directory</a> · <a href="/blog/" style="color:var(--acc)">blog</a> · <a href="/faq/" style="color:var(--acc)">faq</a> · <a href="/glossary/" style="color:var(--acc)">glossary</a> · <a href="/investors/" style="color:var(--acc)">investors</a> · <a href="https://neobankbeat.substack.com" style="color:var(--acc)">newsletter</a></div>
<script>
/* gate: no server. The visitor subscribes in Substack's own embed (reliable —
   it carries the session), inline, no redirect. A cross-origin iframe still
   fires load on navigation, and the embed navigates when the form actually
   submits — so the 2nd load event IS the subscribe click; typing never
   triggers anything. The embed stays visible so Substack's own confirmation
   message isn't yanked away. */
(function(){
  const KEY='nbbReport${ED_SLUG}',gate=document.getElementById('gate');
  const dl=()=>{const a=document.createElement('a');a.href='${PDF_URL}';a.download='';document.body.appendChild(a);a.click();a.remove();};
  const unlock=(auto,keepForm)=>{if(gate.classList.contains('done'))return;gate.classList.add('done');if(keepForm)gate.classList.add('keepform');
    try{localStorage.setItem(KEY,'1')}catch(_){}
    if(auto!==false)setTimeout(dl,500);};
  try{if(localStorage.getItem(KEY))gate.classList.add('done');}catch(_){}
  const fr=document.getElementById('ssembed');let loads=0;
  if(fr)fr.addEventListener('load',()=>{
    loads++;if(loads<2)return;
    try{window.nbevt&&nbevt('report_subscribe',{edition:'${ED_SLUG}'})}catch(_){}
    unlock(true,true);
  });
  /* the embed submits via XHR (no navigation), so reveal an explicit download
     button once focus enters it — nothing auto-fires while typing */
  const ready=document.getElementById('dlready');
  /* once subscribing has started inside the embed, the first interaction back
     with the page (click / scroll / mouse away) means they're done in the box
     — start the download. Capture is guaranteed by the real embed, so a rare
     early fire is harmless. Typing keeps focus + pointer inside the iframe,
     so nothing fires mid-type. */
  let armedAt=0;
  window.addEventListener('blur',()=>{setTimeout(()=>{
    if(document.activeElement===fr&&!armedAt){armedAt=Date.now();
      if(ready)ready.style.display='block';}
  },0);});
  const finish=minDwell=>()=>{
    if(!armedAt||Date.now()-armedAt<minDwell)return;
    /* these listeners keep firing after the unlock (every mousemove); count the subscribe once */
    if(window.__nbSubSent)return;window.__nbSubSent=1;
    try{window.nbevt&&nbevt('report_subscribe',{edition:'${ED_SLUG}',via:'auto'})}catch(_){}
    unlock(true,true);
  };
  window.addEventListener('focus',finish(6000));
  window.addEventListener('mousedown',finish(6000));
  window.addEventListener('wheel',finish(6000),{passive:true});
  window.addEventListener('touchstart',finish(6000),{passive:true});
  window.addEventListener('mousemove',finish(10000));
  if(ready)ready.addEventListener('click',()=>{
    try{window.nbevt&&nbevt('report_subscribe',{edition:'${ED_SLUG}',via:'button'})}catch(_){}
    unlock(true);
  });
  document.getElementById('haveit').addEventListener('click',e=>{e.preventDefault();unlock(true);});
  /* small screens: our form → Substack's responsive subscribe page, prefilled */
  /* narrow screens: render the embed at 480px and scale to fit the wrapper */
  const wrap=document.getElementById('sswrap');
  const fit=()=>{
    if(!wrap||!fr)return;
    const w=wrap.clientWidth;if(!w)return;
    if(w>=480){fr.style.width='100%';fr.style.transform='';wrap.style.height='';return}
    const s=w/480;
    fr.style.width='480px';fr.style.transformOrigin='0 0';fr.style.transform='scale('+s+')';
    wrap.style.height=Math.ceil(150*s)+'px';
  };
  fit();window.addEventListener('resize',fit);window.addEventListener('load',fit);
})();
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
document.querySelectorAll('.wsec').forEach(s => io.observe(s));
const cu = new IntersectionObserver(es => es.forEach(e => {
  if (!e.isIntersecting) return; cu.unobserve(e.target);
  const el = e.target, raw = el.textContent, m = raw.match(/^([\\d.]+)(.*)$/); if (!m) return;
  const target = parseFloat(m[1]), dec = (m[1].split('.')[1] || '').length, suf = m[2], t0 = performance.now();
  const step = now => { const k = Math.min(1, (now - t0) / 900), v = target * (1 - Math.pow(1 - k, 3));
    el.textContent = v.toFixed(dec) + suf; if (k < 1) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}), { rootMargin: '0px 0px -10% 0px' });
document.querySelectorAll('.stat .n').forEach(s => cu.observe(s));
</script>
${FOOTER_HTML}
</body>
</html>`;
/* A closed neobank may be mentioned as closed, never as a living example: №
   05's wave-three archetypes were two cards already on their way out. */
{
  const quiet = pages.map((p, i) => [i + 1, p.html.replace(/<[^>]+>/g, ' ')]).filter(([, h]) => !/clos|shut|wound|graveyard|died|changed hands/i.test(h));
  for (const [no, h] of quiet) for (const g of GRAVE) if (g.length > 4 && !nowNames.has(g) && h.includes(` ${g}`)) console.warn(`  !! page ${no} names ${g}, which is in the graveyard`);
}
fs.mkdirSync(path.join(ROOT, 'report', ED_SLUG), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'report', ED_SLUG, 'index.html'), webHtml);
console.log(`web edition written · report/${ED_SLUG}/`);

/* the landing page's list of editions, and the homepage link to the newest.
   Typed by hand they went stale: in January the page still said "inside the
   august edition" and the homepage still sent people to July. */
{
  const long = s => `${monthName(s)} ${s.slice(0, 4)}`;
  const cards = [...EDITIONS].reverse().map((s, i) => {
    const count = JSON.parse(fs.readFileSync(path.join(ROOT, 'report', s, 'data-snapshot.json'), 'utf8')).entities.length;
    const newest = i === 0;
    return `    <li><a href="/report/${s}/" aria-label="Read ${long(s)} online"><img src="/report/cover-${s}.png" alt="" width="794" height="1123" loading="lazy"></a><b>${long(s)}${newest ? ' <span class="new">new</span>' : ''}</b><span class="sub">${edNo(EDITIONS.length - 1 - i)} · ${count} neobanks</span><span class="act"><a href="/report/${s}/">read</a>${newest ? '<a href="#gate">get PDF</a>' : `<a href="/reports/dl-vq3x8k/state-of-neobanks-${s}.pdf" rel="nofollow">PDF</a>`}</span></li>`;
  }).join('\n');
  const rep = (file, re, to) => {
    const p = path.join(ROOT, file), t = fs.readFileSync(p, 'utf8');
    if (!re.test(t)) { console.error(`✗ ${file}: the place for the editions is missing`); process.exit(1); }
    fs.writeFileSync(p, t.replace(re, () => to));
  };
  rep('report/index.html', /<!-- editions:start[\s\S]*?<!-- editions:end -->/, `<!-- editions:start (written by tests/build-report.mjs) -->\n  <ul class="edgrid">\n${cards}\n  </ul>\n  <!-- editions:end -->`);
  const last = EDITIONS[EDITIONS.length - 1];
  rep('index.html', /<a href="[^"]*" data-latest-report>[^<]*<\/a>/, `<a href="/report/${last}/" data-latest-report>${long(last).toLowerCase()} · read online</a>`);
}

/* overflow checker: run headless Chrome --dump-dom on this file and grep <title> */
const checkHtml = html.replace('</body>', `<script>
window.addEventListener('load', () => setTimeout(() => {
  const bad = [...document.querySelectorAll('.page')]
    .map((p, i) => [i + 1, p.scrollHeight - p.clientHeight])
    .filter(([, d]) => d > 2).map(([n, d]) => 'p' + n + '+' + d + 'px');
  document.title = 'OVERFLOW: ' + (bad.length ? bad.join(' ') : 'none');
}, 300));
</script></body>`);
fs.writeFileSync(path.join(ROOT, 'reports', 'report-check.html'), checkHtml);
console.log(`report-src.html written · ${pages.length} pages`);
