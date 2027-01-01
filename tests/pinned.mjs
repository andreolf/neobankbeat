/* Sponsored roles at the top of the jobs board. Which ones show today is
   decided here, apart from the builder, so it can be tested without pulling
   66 careers APIs. A bad entry is reported and skipped: one typo must not stop
   the daily refresh. */
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const clean = u => String(u || '').trim().replace(/[?#].*$/, '').replace(/\/+$/, '');

export function activePins(pins, jobs, today) {
  const rows = [], problems = [];
  for (const p of pins || []) {
    const name = p?.role || JSON.stringify(p);
    if (!p?.role || !DAY.test(p.from || '') || !DAY.test(p.until || '') || p.from > p.until) { problems.push(`${name}: needs role, from and until (YYYY-MM-DD, in order)`); continue; }
    if (today < p.from || today > p.until) continue;
    const id = clean(p.role).match(/\/jobs\/j\/([^/]+)$/)?.[1];
    const job = jobs.find(j => (id ? j.id === id : j.url === p.role || clean(j.url) === clean(p.role)));
    if (!job) { problems.push(`${name}: not on the board today, closed or mistyped`); continue; }
    if (!rows.some(r => r.job === job)) rows.push({ job, until: p.until });
  }
  return { rows, problems };
}

/* one group per employer and end date, in the order listed: the group is what
   gets counted as seen, so three roles are one view and not three */
export function pinGroups(rows) {
  const out = [];
  for (const r of rows) {
    const g = out.find(x => x.company === r.job.company && x.until === r.until);
    if (g) g.jobs.push(r.job); else out.push({ company: r.job.company, until: r.until, jobs: [r.job] });
  }
  return out;
}
