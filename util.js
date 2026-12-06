/* Shared helpers: escaping, weight maths, scoring rules. No dependencies. */
(function (g) {
  'use strict';

  const esc = (s) =>
    String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
  const letter = (i) => String.fromCharCode(65 + i);
  const initials = (name) =>
    String(name || '?').trim().split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase() || '?';

  let uidN = 0;
  const uid = () => 'c' + Date.now().toString(36) + (uidN++).toString(36);

  /** Split `total` across `values` in proportion, as integers that sum exactly to `total`. */
  function allocate(values, total) {
    total = total == null ? 100 : total;
    if (!values.length) return [];
    const v = values.map((x) => Math.max(0, Number(x) || 0));
    const sum = v.reduce((a, b) => a + b, 0);
    const raw = sum > 0 ? v.map((x) => (x / sum) * total) : v.map(() => total / v.length);
    const out = raw.map(Math.floor);
    let left = total - out.reduce((a, b) => a + b, 0);
    const order = raw.map((r, i) => [r - out[i], i]).sort((a, b) => b[0] - a[0]);
    for (let k = 0; left > 0; k++, left--) out[order[k % order.length][1]]++;
    return out;
  }

  // Rubric score s (1-5) earns weight * s / 5, so all 5s = 100 and all 1s = 20.
  function weightedTotal(criteria, scores) {
    let t = 0;
    criteria.forEach((c) => {
      const s = scores[c.id];
      t += (Number(c.weight) || 0) * ((s ? s.score : 1) / 5);
    });
    return Math.round(t * 10) / 10;
  }

  const THRESHOLDS = { strong: 75, pass: 55 };

  /** Strong Match: >= 75 and no must-have below 3. Pass: < 55 or any must-have scored 1. Else Partial. */
  function recommend(criteria, scores, total) {
    const must = criteria.filter((c) => c.tier === 'must').map((c) => (scores[c.id] ? scores[c.id].score : 1));
    const minMust = must.length ? Math.min.apply(null, must) : 5;
    if (total >= THRESHOLDS.strong && minMust >= 3) return { label: 'Strong Match', tone: 'good' };
    if (total < THRESHOLDS.pass || minMust <= 1) return { label: 'Pass', tone: 'bad' };
    return { label: 'Partial Match', tone: 'warn' };
  }

  const scoreTone = (s) => (s >= 4 ? 'good' : s === 3 ? 'warn' : 'bad');

  g.Util = { esc, clamp, letter, initials, uid, allocate, weightedTotal, recommend, scoreTone, THRESHOLDS };
})(window);
