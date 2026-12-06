/* App: state, rendering and events for the three steps. */
(function () {
  'use strict';
  const U = window.Util;
  const SAMPLES = window.SAMPLES;
  const AI = window.AI;
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = U.esc;

  const GENERIC_RUBRIC = {
    1: 'No evidence on the resume',
    2: 'Adjacent or passing mention only',
    3: 'Meets the bar with some direct evidence',
    4: 'Clear, repeated evidence with results',
    5: 'Exceeds the bar with quantified, sustained evidence'
  };
  const ICON_LOCK = '<svg class="ico" viewBox="0 0 20 20" aria-hidden="true"><rect x="4.5" y="9" width="11" height="8" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M7 9V6.5a3 3 0 016 0V9" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';
  const ICON_ARROW = '<svg class="ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M4 10h11M11 5l5 5-5 5" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const MIN_RESUME_CHARS = 60;

  const state = {
    step: 1,
    brief: '',
    sampleKey: null,
    scorecard: null,
    locked: false,
    candidates: [{ name: '', text: '' }],
    results: null,
    showInputs: true,
    engine: 'demo',
    claudeAvailable: false,
    claudeChecking: false,
    busy: null,
    abort: null,
    openRubrics: new Set(),
    qsOpen: true,
    jdOpen: true,
    dragId: null
  };
  let readyP = Promise.resolve();

  /* ---------- small UI helpers ---------- */
  let toastT;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastT);
    toastT = setTimeout(() => t.classList.remove('show'), 2600);
  }

  function showBanner(n, msg, actions) {
    const el = $('#banner' + n);
    actions = actions || [];
    el.innerHTML = `<span>${esc(msg)}</span><span class="banner-actions">${actions.map((a, i) => `<button type="button" class="btn btn-secondary btn-sm" data-i="${i}">${esc(a.label)}</button>`).join('')}</span>`;
    el.hidden = false;
    el.onclick = (e) => {
      const b = e.target.closest('button[data-i]');
      if (b) { hideBanner(n); actions[+b.dataset.i].fn(); }
    };
  }
  function hideBanner(n) {
    const el = $('#banner' + n);
    el.hidden = true;
    el.innerHTML = '';
  }

  function fail(n, err, retry, extra) {
    if (err && err.code === 'cancelled') { toast('Cancelled'); return; }
    const actions = [];
    if (err && err.code !== 'engine_empty') {
      if (state.engine === 'claude') actions.push({ label: 'Use Demo engine instead', fn: () => { setEngine('demo'); retry(); } });
      actions.push({ label: 'Try again', fn: retry });
    }
    (extra || []).forEach((x) => actions.push(x));
    showBanner(n, AI.describeError(err), actions);
  }

  let busyTimer;
  function setBusy(kind, label) {
    state.busy = kind;
    clearInterval(busyTimer);
    ['#busy1', '#busy3'].forEach((s) => { $(s).hidden = true; });
    ['#generate', '#loadSample', '#loadSample2', '#loadResumes', '#evaluate', '#addCand', '#clearCands'].forEach((s) => { $(s).disabled = !!kind; });
    $('#brief').disabled = !!kind;
    if (!kind) { updateEvalBtn(); return; }
    const panel = kind === 'generate' ? $('#busy1') : $('#busy3');
    const t0 = Date.now();
    const tick = () => { $('.busy-text', panel).textContent = `${label} ${Math.round((Date.now() - t0) / 1000)}s`; };
    panel.hidden = false;
    tick();
    busyTimer = setInterval(tick, 1000);
  }

  /* ---------- navigation ---------- */
  const reachable = (n) => n === 1 || (n === 2 && !!state.scorecard) || (n === 3 && state.locked);

  function goStep(n, focus) {
    if (!reachable(n)) return;
    state.step = n;
    [1, 2, 3].forEach((i) => { $('#step' + i).hidden = i !== n; });
    if (n === 1) renderStep1();
    if (n === 2) renderStep2();
    if (n === 3) renderStep3();
    renderStepper();
    window.scrollTo(0, 0);
    if (focus !== false) { const h = $('#h' + n); if (h) h.focus({ preventScroll: true }); }
  }

  function renderStepper() {
    $$('.step-item').forEach((li, idx) => {
      const n = idx + 1;
      const btn = $('.step-btn', li);
      const done = (n === 1 && !!state.scorecard) || (n === 2 && state.locked) || (n === 3 && !!state.results);
      li.classList.toggle('active', state.step === n);
      li.classList.toggle('done', done && state.step !== n);
      btn.disabled = !reachable(n);
      if (state.step === n) btn.setAttribute('aria-current', 'step'); else btn.removeAttribute('aria-current');
      $('.step-dot', li).textContent = done && state.step !== n ? '✓' : String(n);
    });
  }

  /* ---------- AI engine status ---------- */
  function setEngine(e) { state.engine = e; renderAIStatus(); }

  function renderAIStatus() {
    const el = $('#aiStatus');
    if (state.claudeAvailable) {
      el.innerHTML = `<span class="ai-label">AI</span><div class="seg-ctl" role="radiogroup" aria-label="AI engine">
        <button type="button" role="radio" aria-checked="${state.engine === 'claude'}" data-engine="claude">Claude</button>
        <button type="button" role="radio" aria-checked="${state.engine === 'demo'}" data-engine="demo" title="Offline keyword matching, not AI. Use it if Claude is slow.">Demo engine</button></div>`;
    } else if (state.claudeChecking) {
      el.innerHTML = '<span class="pill pill-muted"><span class="spinner spinner-sm" aria-hidden="true"></span>Connecting to Claude…</span>';
    } else {
      el.innerHTML = '<span class="pill pill-muted" title="Claude is only available when this page is opened from its shared Claude link on claude.ai. On other hosts or offline, results come from a built-in keyword-matching engine so the full flow still works.">Demo engine · keyword matching, no AI connected</span>';
    }
  }

  function initAI() {
    renderAIStatus();
    if (window.claude && typeof window.claude.use === 'function') {
      state.claudeChecking = true;
      renderAIStatus();
      readyP = AI.init().then((fn) => {
        state.claudeChecking = false;
        state.claudeAvailable = !!fn;
        state.engine = fn ? 'claude' : 'demo';
        renderAIStatus();
      });
    }
  }

  /* ---------- step 1: brief ---------- */
  const wordCount = (s) => (s.trim() ? s.trim().split(/\s+/).length : 0);

  function renderStep1() {
    $('#brief').value = state.brief;
    updateBriefMeta();
    $('#regenNote').hidden = !state.scorecard;
  }
  function updateBriefMeta() {
    const w = wordCount(state.brief);
    $('#briefCount').textContent = w + (w === 1 ? ' word' : ' words');
  }
  function loadSample(key) {
    const s = SAMPLES[key];
    state.sampleKey = key;
    state.brief = s.brief;
    $('#brief').value = s.brief;
    updateBriefMeta();
    hideBanner(1);
    toast('Loaded sample brief: ' + s.label);
  }

  async function generate() {
    hideBanner(1);
    const brief = $('#brief').value.trim();
    if (brief.length < 40) {
      showBanner(1, 'Paste a longer brief first (a few sentences), or load the sample.', [{ label: 'Load Sample Brief', fn: () => loadSample('sales') }]);
      return;
    }
    state.brief = brief;
    await readyP;
    const engine = state.engine;
    const ctl = new AbortController();
    state.abort = ctl;
    setBusy('generate', engine === 'claude' ? 'Claude is reading the brief…' : 'Demo engine is parsing the brief…');
    try {
      const sc = await AI.generate(brief, { engine, signal: ctl.signal });
      state.scorecard = sc;
      state.locked = false;
      state.results = null;
      state.showInputs = true;
      state.openRubrics.clear();
      setBusy(null);
      goStep(2);
    } catch (err) {
      setBusy(null);
      fail(1, err, generate);
    } finally {
      state.abort = null;
    }
  }

  /* ---------- step 2: scorecard ---------- */
  const sumW = (list) => list.reduce((a, c) => a + (Number(c.weight) || 0), 0);
  const byId = (id) => state.scorecard.criteria.find((c) => c.id === id);
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');

  function critCard(c) {
    const dis = state.locked ? 'disabled' : '';
    const open = state.openRubrics.has(c.id);
    const rub = [1, 2, 3, 4, 5].map((l) => `<div class="rub-row"><span class="rub-lvl rub-${l}" aria-hidden="true">${l}</span><textarea class="rub-text" data-lvl="${l}" rows="2" ${dis} aria-label="Rubric level ${l} for ${esc(c.name)}">${esc(c.rubric[l])}</textarea></div>`).join('');
    return `<article class="crit" data-id="${c.id}" data-tier="${c.tier}">
      <div class="crit-row">
        <span class="grip" draggable="true" title="Drag to the other column" aria-hidden="true">⋮⋮</span>
        <input class="crit-name" type="text" maxlength="80" value="${esc(c.name)}" ${dis} aria-label="Criterion name">
        <label class="weight"><input class="crit-weight" type="number" min="0" max="100" step="1" value="${c.weight}" ${dis} aria-label="Weight percent for ${esc(c.name)}"><span aria-hidden="true">%</span></label>
      </div>
      <input class="crit-slider" type="range" min="0" max="100" step="1" value="${c.weight}" ${dis} aria-label="Weight slider for ${esc(c.name)}">
      <textarea class="crit-desc" rows="2" ${dis} aria-label="What to look for">${esc(c.description)}</textarea>
      <div class="crit-actions">
        <button type="button" class="btn btn-link btn-sm" data-act="rubric" aria-expanded="${open}">${open ? 'Hide rubric' : 'Show 1–5 rubric'}</button>
        ${c.origin === 'jd' ? '<span class="pill-jd" title="The brief did not say this; it was added because the role needs it">Added from role expectations</span>' : ''}
        <span class="spacer"></span>
        <button type="button" class="btn btn-link btn-sm" data-act="move">${c.tier === 'must' ? 'Move to Nice-to-Have' : 'Move to Must-Have'}</button>
        <button type="button" class="btn btn-link btn-sm danger" data-act="delete">Remove</button>
      </div>
      <div class="rubric" ${open ? '' : 'hidden'}>${rub}</div>
    </article>`;
  }

  function renderStep2() {
    const sc = state.scorecard;
    $('#step2').classList.toggle('locked-ui', state.locked);
    $('#lockedBanner').hidden = !state.locked;
    $('#roleTitle').value = sc.roleTitle;
    $('#roleTitle').disabled = state.locked;
    $('#roleSummary').textContent = sc.summary || '';
    const qs = sc.openQuestions || [];
    const det = $('#openQs');
    det.hidden = !qs.length;
    det.open = state.qsOpen;
    $('#openQsTitle').textContent = `Confirm with the hiring manager (${qs.length})`;
    $('#openQsList').innerHTML = qs.map((q) => `<li>${esc(q)}</li>`).join('');
    const jd = sc.jd;
    const jdp = $('#jdPanel');
    jdp.hidden = !jd;
    if (jd) {
      jdp.open = state.jdOpen;
      $('#jdOverview').textContent = jd.overview || '';
      $('#jdOwns').innerHTML = (jd.owns || []).map((x) => `<li>${esc(x)}</li>`).join('');
      $('#jdSuccess').innerHTML = (jd.success || []).map((x) => `<li>${esc(x)}</li>`).join('');
    }
    renderCriteria();
    updateWeightUI();
  }

  function renderCriteria() {
    const sc = state.scorecard;
    $('#listMust').innerHTML = sc.criteria.filter((c) => c.tier === 'must').map(critCard).join('');
    $('#listNice').innerHTML = sc.criteria.filter((c) => c.tier === 'nice').map(critCard).join('');
  }

  function updateWeightUI() {
    const sc = state.scorecard;
    const total = sumW(sc.criteria);
    const badge = $('#totalBadge');
    badge.className = 'badge ' + (total === 100 ? 'badge-good' : total > 100 ? 'badge-bad' : 'badge-warn');
    badge.textContent = total === 100 ? 'Total 100%' : total > 100 ? `Total ${total}% (${total - 100} over)` : `Total ${total}% (${100 - total} left)`;

    const denom = Math.max(100, total);
    const segs = sc.criteria.filter((c) => c.weight > 0).map((c) => `<span class="seg seg-${c.tier}" style="width:${((c.weight / denom) * 100).toFixed(2)}%" title="${esc(c.name)}: ${c.weight}%"></span>`);
    if (total < 100) segs.push(`<span class="seg seg-empty" style="width:${(((100 - total) / denom) * 100).toFixed(2)}%"></span>`);
    const bar = $('#weightBar');
    bar.innerHTML = segs.join('');
    bar.classList.toggle('over', total > 100);

    const must = sc.criteria.filter((c) => c.tier === 'must');
    const nice = sc.criteria.filter((c) => c.tier === 'nice');
    const mw = sumW(must);
    const nw = sumW(nice);
    $('#mustMeta').textContent = `${plural(must.length, 'criterion').replace('criterions', 'criteria')} · ${mw}%`;
    $('#niceMeta').textContent = `${plural(nice.length, 'criterion').replace('criterions', 'criteria')} · ${nw}%`;
    $('#weightLegend').innerHTML = `<span><i class="dot dot-must"></i>Must-Haves ${mw}%</span><span><i class="dot dot-nice"></i>Nice-to-Haves ${nw}%</span>`;

    const emptyName = sc.criteria.some((c) => !String(c.name).trim());
    const hint = $('#lockHint');
    const btn = $('#lockBtn');
    let msg;
    let cls;
    let ok = false;
    if (state.locked) { msg = 'Scorecard is locked.'; cls = 'ok'; ok = true; }
    else if (!sc.criteria.length) { msg = 'Add at least one criterion.'; cls = 'bad'; }
    else if (emptyName) { msg = 'Give every criterion a name.'; cls = 'bad'; }
    else if (total !== 100) { msg = `Weights total ${total}%. Auto-balance or adjust to reach 100%.`; cls = total > 100 ? 'bad' : 'warn'; }
    else { msg = 'Ready to lock: weights total 100%.'; cls = 'ok'; ok = true; }
    hint.textContent = msg;
    hint.className = 'lock-hint ' + cls;
    btn.disabled = !ok;
    btn.innerHTML = state.locked ? 'Go to Candidates ' + ICON_ARROW : 'Lock Scorecard ' + ICON_LOCK;
  }

  function addCriterion(tier) {
    const c = { id: U.uid(), name: 'New criterion', description: 'What to look for on a resume.', tier, weight: 5, rubric: Object.assign({}, GENERIC_RUBRIC) };
    state.scorecard.criteria.push(c);
    renderCriteria();
    updateWeightUI();
    const input = $(`.crit[data-id="${c.id}"] .crit-name`);
    if (input) { input.focus(); input.select(); }
  }

  function autoBalance() {
    const sc = state.scorecard;
    const w = U.allocate(sc.criteria.map((c) => c.weight), 100);
    sc.criteria.forEach((c, i) => { c.weight = w[i]; });
    renderCriteria();
    updateWeightUI();
    toast('Weights balanced to 100%');
  }

  function lock() {
    if (state.locked) { goStep(3); return; }
    if ($('#lockBtn').disabled) return;
    state.scorecard.criteria.forEach((c) => { c.name = c.name.trim(); });
    state.locked = true;
    goStep(3);
    toast('Scorecard locked');
  }

  /* ---------- step 3: candidates ---------- */
  const hasText = (c) => c.text.trim().length >= MIN_RESUME_CHARS;
  const activeCandidates = () => state.candidates.filter(hasText);

  function renderStep3() {
    const sc = state.scorecard;
    const must = sc.criteria.filter((c) => c.tier === 'must').length;
    $('#lockChip').innerHTML = `<span class="chip-pill">Scorecard locked</span><span>${esc(sc.roleTitle)} · ${must} must-haves · ${sc.criteria.length - must} nice-to-haves · weights total 100%</span><button type="button" class="btn btn-link btn-sm" id="editScorecard">View scorecard</button>`;
    renderCandidates();
    renderResults();
  }

  function renderCandidates() {
    const compact = !!state.results && !state.showInputs;
    $('#inputsWrap').hidden = compact;
    const sum = $('#candSummary');
    sum.hidden = !compact;
    if (compact) {
      sum.innerHTML = state.results.items.map((it, i) => `<span class="chip-pill">${esc(U.letter(i))} · ${esc(it.name)}</span>`).join('') + '<button type="button" class="btn btn-secondary btn-sm" id="editResumes">Edit resumes</button>';
      return;
    }
    $('#candGrid').innerHTML = state.candidates.map((cd, i) => `<div class="card cand" data-i="${i}">
      <div class="cand-head"><span class="avatar" aria-hidden="true">${U.letter(i)}</span>
        <input class="cand-name" type="text" maxlength="60" value="${esc(cd.name)}" placeholder="Candidate ${U.letter(i)} name (optional)" aria-label="Candidate ${U.letter(i)} name">
        ${state.candidates.length > 1 ? '<button type="button" class="btn btn-link btn-sm danger" data-act="remove-cand">Remove</button>' : ''}</div>
      <textarea class="textarea cand-text" placeholder="Paste the resume for candidate ${U.letter(i)}…" aria-label="Resume text for candidate ${U.letter(i)}">${esc(cd.text)}</textarea>
      <div class="field-foot muted"><span class="wc">${wordCount(cd.text)} words</span></div>
    </div>`).join('');
    $('#addCand').hidden = state.candidates.length >= 3;
    updateEvalBtn();
  }

  function updateEvalBtn() {
    $('#evaluate').disabled = !!state.busy || !activeCandidates().length;
  }

  function applyResumes(list, label) {
    state.candidates = JSON.parse(JSON.stringify(list));
    state.results = null;
    state.showInputs = true;
    hideBanner(3);
    renderStep3();
    renderStepper();
    toast('Loaded ' + plural(list.length, 'sample resume') + ' for ' + label);
  }

  // Sample resumes must fit the brief: a built-in set when one matches, otherwise Claude writes them for this role.
  async function loadResumes() {
    hideBanner(3);
    const sc = state.scorecard;
    const key = state.sampleKey || sc.sampleSet;
    const set = key && window.RESUME_SETS[key];
    if (set && (state.sampleKey || state.engine !== 'claude')) { applyResumes(set.resumes, set.label); return; }
    await readyP;
    if (state.engine === 'claude') {
      const ctl = new AbortController();
      state.abort = ctl;
      setBusy('evaluate', 'Claude is writing sample resumes…');
      try {
        const list = await AI.sampleResumes(sc, { signal: ctl.signal });
        setBusy(null);
        applyResumes(list, sc.roleTitle);
      } catch (err) {
        setBusy(null);
        fail(3, err, loadResumes, set ? [{ label: 'Use built-in samples', fn: () => applyResumes(set.resumes, set.label) }] : []);
      } finally {
        state.abort = null;
      }
      return;
    }
    showBanner(3, 'The Demo engine only has built-in sample resumes for roles that match its templates: growth and performance marketing, enterprise B2B sales and backend engineering. Paste your own resumes' + (state.claudeAvailable ? ', or switch to Claude to write samples for this role.' : '.'),
      state.claudeAvailable ? [{ label: 'Switch to Claude', fn: () => { setEngine('claude'); loadResumes(); } }] : []);
  }

  const sigOf = (criteria, cands) => JSON.stringify([criteria.map((c) => [c.id, c.name, c.tier, c.weight, c.rubric]), cands.map((c) => c.text)]);

  async function evaluate() {
    hideBanner(3);
    const used = activeCandidates().map((c) => ({ name: c.name, text: c.text }));
    if (!used.length) { showBanner(3, 'Paste at least one resume (a few lines) to evaluate.', []); return; }
    const sc = state.scorecard;
    await readyP;
    const engine = state.engine;
    const ctl = new AbortController();
    state.abort = ctl;
    setBusy('evaluate', engine === 'claude' ? `Claude is scoring ${plural(used.length, 'resume')}…` : 'Demo engine is matching keywords…');
    try {
      const items = await AI.evaluate(sc, used, { engine, signal: ctl.signal });
      const criteria = JSON.parse(JSON.stringify(sc.criteria));
      items.forEach((it) => {
        it.total = Math.round(U.weightedTotal(criteria, it.scores));
        it.rec = U.recommend(criteria, it.scores, it.total);
        it.rationale = it.rationale || `${it.rec.label}: weighted score ${it.total} out of 100.`;
      });
      state.results = { criteria, roleTitle: sc.roleTitle, items, engine, sig: sigOf(criteria, used) };
      state.showInputs = false;
      setBusy(null);
      renderStep3();
      renderStepper();
      window.scrollTo(0, 0);
    } catch (err) {
      setBusy(null);
      fail(3, err, evaluate);
    } finally {
      state.abort = null;
    }
  }

  function updateStale() {
    const note = $('#staleNote');
    if (!note || !state.results) return;
    note.hidden = state.results.sig === sigOf(state.scorecard.criteria, activeCandidates());
  }

  function renderResults() {
    const wrap = $('#resultsWrap');
    const R = state.results;
    if (!R) { wrap.innerHTML = ''; return; }
    const items = R.items;
    const cols = items.length;
    const best = Math.max.apply(null, items.map((i) => i.total));
    const topCount = items.filter((i) => i.total === best).length;
    const who = R.engine === 'claude' ? 'Claude' : 'the Demo engine (keyword matching, not AI)';

    const cards = items.map((it, i) => `<article class="card sc-card">
      <div class="sc-top"><span class="avatar" aria-hidden="true">${esc(U.initials(it.name))}</span><div><div class="sc-name">${esc(it.name)}</div><div class="sc-sub">Candidate ${U.letter(i)}</div></div>${items.length > 1 && topCount === 1 && it.total === best ? '<span class="top-tag">Top score</span>' : ''}</div>
      <div class="sc-score"><b>${it.total}</b><span>/ 100</span></div>
      <div class="meter" aria-hidden="true"><i class="tone-${it.rec.tone}" style="width:${it.total}%"></i></div>
      <div><span class="badge badge-${it.rec.tone}">${esc(it.rec.label)}</span></div>
      <p class="sc-why">${esc(it.rationale)}</p>
    </article>`).join('');

    const head = items.map((it) => `<th scope="col"><div class="cand-th"><span class="avatar" aria-hidden="true">${esc(U.initials(it.name))}</span>${esc(it.name)}</div></th>`).join('');
    const row = (c) => `<tr><th scope="row" class="sticky crit-cell">${esc(c.name)}<small>${c.weight}% of score</small></th>${items.map((it) => {
      const s = it.scores[c.id];
      const tone = U.scoreTone(s.score);
      const pts = ((c.weight * s.score) / 5).toFixed(1);
      return `<td class="t-${tone}" title="${s.score}/5 × ${c.weight}% = ${pts} points"><div class="cell"><span class="chip tone-${tone}">${s.score}/5</span><span class="evidence">${esc(s.evidence)}</span></div></td>`;
    }).join('')}</tr>`;
    const group = (tier, label) => {
      const list = R.criteria.filter((c) => c.tier === tier);
      if (!list.length) return '';
      return `<tr class="group"><th colspan="${cols + 1}">${label} · ${sumW(list)}% of score</th></tr>` + list.map(row).join('');
    };
    const listRow = (label, key, none) => `<tr><th scope="row" class="sticky row-label">${label}</th>${items.map((it) => `<td>${it[key].length ? `<ul class="list">${it[key].map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : `<span class="list-none">${none}</span>`}</td>`).join('')}</tr>`;

    wrap.innerHTML = `
      <div class="prov"><h2>Results</h2><div class="prov-meta"><span>Scored by ${esc(who)}</span></div></div>
      <div id="staleNote" class="banner banner-warn" hidden>The scorecard or resumes changed since this evaluation. Run Evaluate Candidates again to refresh it.</div>
      <div class="score-cards">${cards}</div>
      <div class="cmp-scroll"><table class="cmp">
        <thead><tr><th class="sticky" scope="col">Criteria</th>${head}</tr></thead>
        <tbody>
          ${group('must', 'Must-Haves')}
          ${group('nice', 'Nice-to-Haves')}
          <tr class="group"><th colspan="${cols + 1}">Summary</th></tr>
          ${listRow('Strengths', 'strengths', 'No standout strengths found.')}
          ${listRow('Gaps', 'gaps', 'No gaps against the scorecard.')}
          <tr><th scope="row" class="sticky row-label">Weighted score</th>${items.map((it) => `<td><div class="cell"><span><b style="font:800 24px var(--font-display)">${it.total}</b> <span class="muted">/ 100</span></span></div></td>`).join('')}</tr>
          <tr><th scope="row" class="sticky row-label">Recommendation</th>${items.map((it) => `<td><span class="badge badge-${it.rec.tone}">${esc(it.rec.label)}</span></td>`).join('')}</tr>
        </tbody>
      </table></div>
      <div class="legend">
        <span>Score = sum of weight × rating ÷ 5.</span>
        <span><b>Strong Match</b>: 75+ and no must-have below 3.</span>
        <span><b>Pass</b>: under 55, or any must-have rated 1.</span>
        <span><b>Partial Match</b>: everything between.</span>
      </div>
      <p class="legend">Scores support the recruiter's judgment. A person makes the hiring decision.</p>
      <div class="res-actions">
        <button type="button" class="btn btn-secondary" id="copySummary">Copy summary</button>
        <button type="button" class="btn btn-ghost" id="editResumes2">Edit resumes and re-run</button>
      </div>`;
    updateStale();
  }

  function summaryText() {
    const R = state.results;
    let t = `${R.roleTitle}: candidate comparison (scored by ${R.engine === 'claude' ? 'Claude' : 'Demo engine'})\n`;
    t += 'Weights: ' + R.criteria.map((c) => `${c.name} ${c.weight}%`).join('; ') + '\n\n';
    R.items.forEach((it) => {
      t += `${it.name}: ${it.total}/100, ${it.rec.label}\n`;
      if (it.strengths.length) t += `  Strengths: ${it.strengths.join('; ')}\n`;
      if (it.gaps.length) t += `  Gaps: ${it.gaps.join('; ')}\n`;
      t += '\n';
    });
    return t.trim();
  }

  /* ---------- start over ---------- */
  let soTimer;
  function disarmStartOver() {
    const b = $('#startOver');
    delete b.dataset.armed;
    b.textContent = 'Start over';
    clearTimeout(soTimer);
  }
  function startOver() {
    const b = $('#startOver');
    if (!b.dataset.armed) {
      b.dataset.armed = '1';
      b.textContent = 'Click again to reset';
      soTimer = setTimeout(disarmStartOver, 3000);
      return;
    }
    disarmStartOver();
    if (state.abort) state.abort.abort();
    Object.assign(state, { brief: '', sampleKey: null, scorecard: null, locked: false, candidates: [{ name: '', text: '' }], results: null, showInputs: true });
    state.openRubrics.clear();
    [1, 2, 3].forEach(hideBanner);
    setBusy(null);
    goStep(1);
    toast('Reset');
  }

  /* ---------- events ---------- */
  $('#stepper').addEventListener('click', (e) => {
    const b = e.target.closest('.step-btn');
    if (b && !b.disabled) goStep(+b.dataset.step);
  });
  $('#aiStatus').addEventListener('click', (e) => {
    const b = e.target.closest('[data-engine]');
    if (b) setEngine(b.dataset.engine);
  });
  $('#startOver').addEventListener('click', startOver);
  document.addEventListener('click', (e) => {
    const c = e.target.closest('[data-cancel]');
    if (c && state.abort) state.abort.abort();
  });

  // step 1
  $('#brief').addEventListener('input', (e) => {
    state.brief = e.target.value;
    if (state.sampleKey && state.brief !== SAMPLES[state.sampleKey].brief) state.sampleKey = null;
    updateBriefMeta();
  });
  $('#loadSample').addEventListener('click', () => loadSample('sales'));
  $('#loadSample2').addEventListener('click', () => loadSample('backend'));
  $('#generate').addEventListener('click', generate);

  // step 2
  const s2 = $('#step2');
  s2.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'roleTitle') { state.scorecard.roleTitle = t.value; return; }
    const card = t.closest('.crit');
    if (!card) return;
    const c = byId(card.dataset.id);
    if (!c) return;
    if (t.classList.contains('crit-name')) { c.name = t.value; updateWeightUI(); }
    else if (t.classList.contains('crit-desc')) c.description = t.value;
    else if (t.classList.contains('rub-text')) c.rubric[t.dataset.lvl] = t.value;
    else if (t.classList.contains('crit-weight')) {
      c.weight = U.clamp(Math.round(Number(t.value) || 0), 0, 100);
      $('.crit-slider', card).value = c.weight;
      updateWeightUI();
    } else if (t.classList.contains('crit-slider')) {
      c.weight = Number(t.value);
      $('.crit-weight', card).value = c.weight;
      updateWeightUI();
    }
  });
  s2.addEventListener('change', (e) => {
    const t = e.target;
    if (t.classList.contains('crit-weight')) {
      const c = byId(t.closest('.crit').dataset.id);
      if (c) t.value = c.weight;
    }
  });
  s2.addEventListener('click', (e) => {
    const addBtn = e.target.closest('[data-add]');
    if (addBtn) { addCriterion(addBtn.dataset.add); return; }
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const card = b.closest('.crit');
    const c = card && byId(card.dataset.id);
    if (!c) return;
    if (b.dataset.act === 'rubric') {
      const panel = $('.rubric', card);
      panel.hidden = !panel.hidden;
      if (panel.hidden) state.openRubrics.delete(c.id); else state.openRubrics.add(c.id);
      b.setAttribute('aria-expanded', String(!panel.hidden));
      b.textContent = panel.hidden ? 'Show 1–5 rubric' : 'Hide rubric';
    } else if (b.dataset.act === 'move') {
      c.tier = c.tier === 'must' ? 'nice' : 'must';
      renderCriteria();
      updateWeightUI();
      toast(`Moved "${c.name}" to ${c.tier === 'must' ? 'Must-Haves' : 'Nice-to-Haves'}`);
    } else if (b.dataset.act === 'delete') {
      state.scorecard.criteria = state.scorecard.criteria.filter((x) => x.id !== c.id);
      renderCriteria();
      updateWeightUI();
      toast(`Removed "${c.name}"`);
    }
  });
  $('#openQs').addEventListener('toggle', (e) => { state.qsOpen = e.target.open; });
  $('#jdPanel').addEventListener('toggle', (e) => { state.jdOpen = e.target.open; });
  $('#autoBalance').addEventListener('click', autoBalance);
  $('#lockBtn').addEventListener('click', lock);
  $('#backTo1').addEventListener('click', () => goStep(1));
  $('#unlockBtn').addEventListener('click', () => { state.locked = false; renderStep2(); renderStepper(); toast('Scorecard unlocked'); });

  // drag a card by its grip into the other column
  s2.addEventListener('dragstart', (e) => {
    const grip = e.target.closest && e.target.closest('.grip');
    const card = grip && grip.closest('.crit');
    if (!card || state.locked) { e.preventDefault(); return; }
    state.dragId = card.dataset.id;
    card.classList.add('dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', card.dataset.id);
    if (e.dataTransfer.setDragImage) e.dataTransfer.setDragImage(card, 24, 24);
  });
  s2.addEventListener('dragend', () => {
    state.dragId = null;
    $$('.crit.dragging').forEach((el) => el.classList.remove('dragging'));
    $$('.col-list').forEach((l) => l.classList.remove('drop'));
  });
  $$('.col-list').forEach((list) => {
    list.addEventListener('dragover', (e) => { if (state.dragId) { e.preventDefault(); list.classList.add('drop'); } });
    list.addEventListener('dragleave', (e) => { if (!list.contains(e.relatedTarget)) list.classList.remove('drop'); });
    list.addEventListener('drop', (e) => {
      e.preventDefault();
      list.classList.remove('drop');
      const c = state.dragId && byId(state.dragId);
      if (c && c.tier !== list.dataset.tier) {
        c.tier = list.dataset.tier;
        renderCriteria();
        updateWeightUI();
        toast(`Moved "${c.name}" to ${c.tier === 'must' ? 'Must-Haves' : 'Nice-to-Haves'}`);
      }
    });
  });

  // step 3
  $('#candGrid').addEventListener('input', (e) => {
    const card = e.target.closest('.cand');
    if (!card) return;
    const cd = state.candidates[+card.dataset.i];
    if (e.target.classList.contains('cand-name')) cd.name = e.target.value;
    else if (e.target.classList.contains('cand-text')) {
      cd.text = e.target.value;
      $('.wc', card).textContent = wordCount(cd.text) + ' words';
    }
    updateEvalBtn();
    updateStale();
  });
  $('#candGrid').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act="remove-cand"]');
    if (!b) return;
    state.candidates.splice(+b.closest('.cand').dataset.i, 1);
    if (!state.candidates.length) state.candidates.push({ name: '', text: '' });
    renderCandidates();
    updateStale();
  });
  $('#loadResumes').addEventListener('click', loadResumes);
  $('#addCand').addEventListener('click', () => {
    if (state.candidates.length < 3) { state.candidates.push({ name: '', text: '' }); renderCandidates(); }
  });
  $('#clearCands').addEventListener('click', () => {
    state.candidates = [{ name: '', text: '' }];
    state.results = null;
    state.showInputs = true;
    renderStep3();
    renderStepper();
  });
  $('#evaluate').addEventListener('click', evaluate);
  $('#step3').addEventListener('click', (e) => {
    const id = e.target.id;
    if (id === 'editScorecard') goStep(2);
    else if (id === 'editResumes' || id === 'editResumes2') {
      state.showInputs = true;
      renderCandidates();
      window.scrollTo(0, 0);
    } else if (id === 'copySummary') {
      const text = summaryText();
      const done = () => toast('Summary copied');
      const failed = () => toast('Could not copy. Your browser blocked clipboard access.');
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, failed);
        else failed();
      } catch (err) { failed(); }
    }
  });

  /* ---------- boot ---------- */
  initAI();
  goStep(1, false);
})();
