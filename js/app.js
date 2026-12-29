/* Numera — Main Application Controller */
(function (N) {
  const { storage, audio, problems, hints, charts } = N;

  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function esc(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[m]));
  }

  let currentView = 'setup';
  let trendMetric = 'ppm';
  let reviewFilter = 'all';
  let toastTimer = null;

  // Active session runtime state
  let session = null;
  let lastSummary = null;
  let lastLaunchConfig = null;
  let timerInterval = null;
  let advanceTimeout = null;
  let feedbackTimer = null;

  function showToast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2400);
  }

  function applyTheme(theme) {
    const t = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    $('#icon-moon').classList.toggle('hidden', t === 'dark');
    $('#icon-sun').classList.toggle('hidden', t !== 'dark');
  }

  function applySound(enabled) {
    audio.setEnabled(enabled);
    $('#icon-sound-on').classList.toggle('hidden', !enabled);
    $('#icon-sound-off').classList.toggle('hidden', enabled);
  }

  function switchView(view) {
    if (currentView === 'memory' && view !== 'memory' && N.memory) {
      N.memory.leave();
    }
    currentView = view;
    $$('.view').forEach((v) => v.classList.remove('is-active'));
    const target = $(`#view-${view}`);
    if (target) target.classList.add('is-active');

    // Keep nav tab highlight synced
    $$('.nav-tab').forEach((t) => {
      const active = t.dataset.nav === view || (view === 'summary' && t.dataset.nav === 'setup');
      t.classList.toggle('is-active', active);
    });

    // Hide topbar nav subtly during active session for max focus? Keep clean, just disable nav tabs
    const isSession = view === 'session';
    $('.nav-tabs').style.visibility = isSession ? 'hidden' : 'visible';

    if (view === 'setup') renderSetup();
    if (view === 'memory' && N.memory) N.memory.render();
    if (view === 'progress') renderProgress();
    if (view === 'tricks') renderTricks();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  /* ==================== SETUP VIEW ==================== */
  function syncSettingsUI() {
    const s = storage.getState().settings;

    // Mode
    $$('#mode-selector .seg-btn').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === s.mode));
    $('#sub-sprint').classList.toggle('hidden', s.mode !== 'sprint');
    $('#sub-precision').classList.toggle('hidden', s.mode !== 'precision');
    $('#sub-zen').classList.toggle('hidden', s.mode !== 'zen');

    $$('#sub-sprint .chip-sm').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.duration) === s.sprintDuration));
    $$('#sub-precision .chip-sm').forEach((b) => b.classList.toggle('is-active', Number(b.dataset.count) === s.precisionCount));

    // Difficulty
    $$('#difficulty-selector .pill').forEach((b) => b.classList.toggle('is-active', b.dataset.diff === s.difficulty));
    const adaptiveLbl = $('#adaptive-readout');
    if (s.difficulty === 'adaptive') {
      const lvl = storage.getState().adaptiveLevel || 2.0;
      const tierNames = ['Warm-up', 'Steady', 'Sharp', 'Grandmaster'];
      const name = tierNames[Math.max(0, Math.min(3, Math.round(lvl) - 1))];
      adaptiveLbl.textContent = `Current: ${name} (${lvl.toFixed(1)})`;
    } else {
      adaptiveLbl.textContent = '';
    }

    // Operations
    $$('#ops-selector .op-chip').forEach((b) => b.classList.toggle('is-active', s.ops.includes(b.dataset.op)));

    // Toggles
    $('#toggle-auto-submit').checked = Boolean(s.autoSubmit);
    $('#toggle-keypad').checked = Boolean(s.showKeypad);
    $('#toggle-custom').checked = Boolean(s.customEnabled);

    // Custom numbers
    Object.keys(s.custom).forEach((k) => {
      const input = $(`#c-${k}`);
      if (input) input.value = s.custom[k];
    });
  }

  function renderSetup() {
    syncSettingsUI();
    const st = storage.getState();
    const totals = storage.getTotals();
    const lvlInfo = storage.getLevelInfo(st.xp);

    $('#stat-streak').textContent = totals.streak;
    $('#stat-today').textContent = totals.todaySolved;
    $('#stat-best-sprint').textContent = totals.bestSprintOverall > 0 ? totals.bestSprintOverall : '—';
    $('#stat-rank').textContent = `Lv ${lvlInfo.level} · ${storage.getRankTitle(lvlInfo.level)}`;
    $('#xp-fill').style.width = `${lvlInfo.pct}%`;

    // Daily workout status
    const todayKey = storage.localDateKey();
    const dailyDone = st.dailyWorkoutDone[todayKey];
    const dailyCard = $('#daily-card');
    if (dailyDone) {
      dailyCard.classList.add('is-done');
      $('#daily-badge').textContent = 'DAILY COMPLETE';
      $('#daily-title').textContent = `Completed: ${dailyDone.score}/${dailyDone.total} (${dailyDone.accuracy}%)`;
      $('#daily-meta').textContent = 'Come back tomorrow for a fresh set — or replay to beat your time.';
      $('#btn-start-daily').textContent = 'Replay Daily';
    } else {
      dailyCard.classList.remove('is-done');
      $('#daily-badge').textContent = 'DAILY WORKOUT';
      $('#daily-title').textContent = "Today's 3-Stage Circuit";
      $('#daily-meta').textContent = '18 problems · Warm-up → Core → Boss Round · +40 bonus XP';
      $('#btn-start-daily').textContent = 'Start Daily';
    }

    // Weakest op button
    const weakest = storage.getWeakestOp();
    const weakBtn = $('#btn-train-weakest');
    if (weakest) {
      const meta = problems.OP_META[weakest.op];
      weakBtn.textContent = `Train weakest (${meta.label} · ${weakest.accuracy}%)`;
      weakBtn.dataset.op = weakest.op;
      weakBtn.classList.remove('hidden');
    } else {
      weakBtn.classList.add('hidden');
    }
  }

  /* ==================== SESSION ENGINE ==================== */
  function startSession(overrideConfig) {
    clearTimers();
    const s = storage.getState().settings;
    const cfg = Object.assign({
      mode: s.mode,
      duration: s.sprintDuration,
      targetCount: s.precisionCount,
      difficulty: s.difficulty,
      ops: s.ops.slice(),
      customEnabled: s.customEnabled,
      custom: Object.assign({}, s.custom),
      trickId: null,
      trickTitle: null,
      fixedQueue: null,
      labelOverride: null,
      isRetry: false
    }, overrideConfig || {});

    if (cfg.ops.length === 0) cfg.ops = ['add', 'sub', 'mul', 'div'];
    if (!cfg.isRetry && !cfg.fixedQueue) {
      lastLaunchConfig = Object.assign({}, cfg, { fixedQueue: null });
    }

    let queue = null;
    if (cfg.mode === 'daily') {
      queue = problems.buildDailyQueue(storage.localDateKey());
      cfg.targetCount = queue.length;
    } else if (Array.isArray(cfg.fixedQueue) && cfg.fixedQueue.length > 0) {
      queue = cfg.fixedQueue.map((p) => Object.assign({}, p));
      cfg.targetCount = queue.length;
    }

    session = {
      config: cfg,
      queue,
      queueIdx: 0,
      current: null,
      recentKeys: [],
      typed: '',
      history: [],
      streak: 0,
      bestStreak: 0,
      adaptiveLevel: storage.getState().adaptiveLevel || 2.0,
      startTime: performance.now(),
      questionStart: performance.now(),
      paused: false,
      pauseStartedAt: 0,
      totalPausedMs: 0,
      locked: false,
      hintShown: false,
      lastTickSec: -1
    };

    // Setup HUD & Keypad
    const modeLabel = cfg.labelOverride || (cfg.mode === 'daily'
      ? 'Daily Workout'
      : cfg.mode === 'sprint'
        ? `Sprint · ${cfg.duration}s`
        : cfg.mode === 'precision'
          ? `Precision · ${cfg.targetCount}Q`
          : 'Zen Mode');
    $('#hud-mode').textContent = modeLabel;
    $('#pause-overlay').classList.add('hidden');
    $('#keypad').classList.toggle('hidden', !s.showKeypad && window.innerWidth > 640);
    // On small touch devices, show keypad by default unless explicitly unchecked after toggling
    if (window.matchMedia('(pointer: coarse)').matches && window.innerWidth <= 640) {
      $('#keypad').classList.remove('hidden');
    }

    $('#session-tip').textContent = s.autoSubmit
      ? 'Type digits to answer — exact matches advance automatically.'
      : 'Type digits and press Enter to check your answer.';

    $('#btn-hint').classList.toggle('hidden', cfg.mode === 'sprint');

    switchView('session');
    audio.start();
    nextQuestion();
    updateHud();
    timerInterval = setInterval(onTimerTick, 100);
  }

  function clearTimers() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    if (advanceTimeout) {
      clearTimeout(advanceTimeout);
      advanceTimeout = null;
    }
    if (feedbackTimer) {
      clearTimeout(feedbackTimer);
      feedbackTimer = null;
    }
  }

  function getElapsedMs() {
    if (!session) return 0;
    const now = session.paused ? session.pauseStartedAt : performance.now();
    return Math.max(0, now - session.startTime - session.totalPausedMs);
  }

  function formatTime(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const m = Math.floor(totalSec / 60);
    const s = totalSec % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function onTimerTick() {
    if (!session || session.paused) return;
    updateHud();
    if (session.config.mode === 'sprint') {
      const remMs = session.config.duration * 1000 - getElapsedMs();
      const remSec = Math.ceil(remMs / 1000);
      if (remSec <= 5 && remSec > 0 && remSec !== session.lastTickSec) {
        session.lastTickSec = remSec;
        audio.tick();
      }
      if (remMs <= 0) {
        finishSession();
      }
    }
  }

  function updateHud() {
    if (!session) return;
    const elapsed = getElapsedMs();
    const timerEl = $('#hud-timer');
    const progEl = $('#session-progress');

    if (session.config.mode === 'sprint') {
      const totalMs = session.config.duration * 1000;
      const rem = Math.max(0, totalMs - elapsed);
      timerEl.textContent = formatTime(rem);
      timerEl.classList.toggle('is-urgent', rem <= 6000 && rem > 0);
      progEl.style.width = `${Math.min(100, (elapsed / totalMs) * 100)}%`;
    } else if (session.config.mode === 'precision' || session.config.mode === 'daily') {
      const done = session.history.length;
      const total = session.config.targetCount;
      timerEl.textContent = `${Math.min(done + 1, total)} / ${total}`;
      timerEl.classList.remove('is-urgent');
      progEl.style.width = `${Math.min(100, (done / total) * 100)}%`;
    } else {
      // Zen
      const secs = Math.floor(elapsed / 1000);
      timerEl.textContent = `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`;
      timerEl.classList.remove('is-urgent');
      progEl.style.width = '100%';
    }

    const correctCount = session.history.filter((h) => h.correct).length;
    $('#hud-score').textContent = `${correctCount} solved`;

    const streakEl = $('#hud-streak');
    if (session.streak >= 2) {
      streakEl.classList.remove('hidden');
      streakEl.querySelector('span').textContent = session.streak;
    } else {
      streakEl.classList.add('hidden');
    }

    const stageEl = $('#hud-stage');
    if (session.current && session.current.stage) {
      stageEl.textContent = session.current.stage;
      stageEl.classList.remove('hidden');
    } else {
      stageEl.classList.add('hidden');
    }
  }

  function renderProblemDisplay(el, p) {
    const opSymbols = { add: '+', sub: '−', mul: '×', div: '÷' };
    if (opSymbols[p.op]) {
      el.innerHTML =
        `<div class="problem-stack">` +
          `<span class="problem-op" aria-hidden="true"></span>` +
          `<span class="problem-num">${esc(String(p.a))}</span>` +
          `<span class="problem-op">${opSymbols[p.op]}</span>` +
          `<span class="problem-num">${esc(String(p.b))}</span>` +
        `</div>`;
      return;
    }
    if (p.op === 'pct') {
      el.innerHTML =
        `<div class="problem-stack">` +
          `<span class="problem-op" aria-hidden="true"></span>` +
          `<span class="problem-num">${esc(String(p.a))}%</span>` +
          `<span class="problem-op problem-op-word">of</span>` +
          `<span class="problem-num">${esc(String(p.b))}</span>` +
        `</div>`;
      return;
    }
    el.innerHTML = `<div class="problem-single">${esc(p.display)}</div>`;
  }

  function nextQuestion() {
    if (!session) return;
    let p = null;
    if (session.queue) {
      if (session.queueIdx >= session.queue.length) {
        finishSession();
        return;
      }
      p = session.queue[session.queueIdx++];
    } else {
      p = problems.createProblem({
        ops: session.config.ops,
        difficulty: session.config.difficulty,
        adaptiveLevel: session.adaptiveLevel,
        customEnabled: session.config.customEnabled,
        custom: session.config.custom,
        trickId: session.config.trickId,
        recentKeys: session.recentKeys
      });
    }

    session.current = p;
    session.recentKeys.push(p.display);
    if (session.recentKeys.length > 5) session.recentKeys.shift();
    session.typed = '';
    session.locked = false;
    session.hintShown = false;
    session.questionStart = performance.now();

    const pd = $('#problem-display');
    renderProblemDisplay(pd, p);
    pd.classList.remove('is-pop');
    void pd.offsetWidth;
    pd.classList.add('is-pop');

    $('#answer-value').textContent = '';
    const box = $('#answer-box');
    box.classList.remove('is-correct', 'is-wrong');
    box.classList.add('is-active');
    $('#live-hint').classList.add('hidden');
    updateHud();
  }

  function showFloatFeedback(text, isWrong = false) {
    const el = $('#feedback-float');
    el.textContent = text;
    el.classList.toggle('is-wrong', isWrong);
    el.classList.add('is-show');
    clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => el.classList.remove('is-show'), 650);
  }

  function showLiveHint() {
    if (!session || !session.current || session.config.mode === 'sprint') return;
    const h = session.current.hint || hints.getHint(session.current);
    if (!h) return;
    session.hintShown = true;
    $('#live-hint-title').textContent = h.title;
    $('#live-hint-steps').innerHTML = h.steps.map((step) => `<div>${esc(step)}</div>`).join('');
    $('#live-hint').classList.remove('hidden');
  }

  function handleDigit(d) {
    if (!session || session.paused || session.locked || !session.current) return;
    if (session.typed.length >= 8) return;
    if (d === '-' && session.typed.length > 0) return;

    session.typed += d;
    $('#answer-value').textContent = session.typed;

    const autoSubmit = storage.getState().settings.autoSubmit;
    if (autoSubmit && session.typed === String(session.current.answer)) {
      resolveAttempt(true, false);
    }
  }

  function handleBackspace() {
    if (!session || session.paused || session.locked) return;
    session.typed = session.typed.slice(0, -1);
    $('#answer-value').textContent = session.typed;
  }

  function handleSubmit() {
    if (!session || session.paused || session.locked || !session.current) return;
    if (session.typed === '' || session.typed === '-') return;
    const isCorrect = Number(session.typed) === session.current.answer;
    resolveAttempt(isCorrect, false);
  }

  function handleSkip() {
    if (!session || session.paused || session.locked || !session.current) return;
    resolveAttempt(false, true);
  }

  function resolveAttempt(isCorrect, skipped) {
    if (!session || session.locked || !session.current) return;
    session.locked = true;
    const ms = Math.max(80, Math.round(performance.now() - session.questionStart));
    const p = session.current;
    const userVal = skipped ? 'skipped' : session.typed;

    // Adaptive level update
    session.adaptiveLevel = problems.updateAdaptiveLevel(
      session.adaptiveLevel,
      isCorrect,
      ms,
      p.expectedMs || 3200
    );

    session.history.push({
      op: p.op,
      a: p.a,
      b: p.b,
      subtype: p.subtype || null,
      display: p.display,
      answer: p.answer,
      userAnswer: userVal,
      correct: isCorrect,
      skipped,
      ms,
      hintUsed: session.hintShown,
      hint: p.hint || hints.getHint(p),
      expectedMs: p.expectedMs || 3200
    });

    const box = $('#answer-box');
    if (isCorrect) {
      session.streak += 1;
      if (session.streak > session.bestStreak) session.bestStreak = session.streak;
      box.classList.add('is-correct');
      audio.correct(session.streak);
      const label = session.streak >= 5
        ? `${session.streak} streak! · ${(ms / 1000).toFixed(1)}s`
        : `+1 · ${(ms / 1000).toFixed(1)}s`;
      showFloatFeedback(label, false);
      advanceTimeout = setTimeout(() => {
        checkAdvance();
      }, 115);
    } else {
      session.streak = 0;
      box.classList.add('is-wrong');
      audio.wrong();
      showFloatFeedback(skipped ? `Skipped · Answer: ${p.answer}` : `Answer: ${p.answer}`, true);

      // In Zen mode show the hint briefly for learning before advancing
      const delay = session.config.mode === 'sprint' ? 320 : (session.config.mode === 'zen' ? 1100 : 620);
      if (session.config.mode === 'zen') showLiveHint();
      advanceTimeout = setTimeout(() => {
        checkAdvance();
      }, delay);
    }
    updateHud();
  }

  function checkAdvance() {
    if (!session) return;
    if ((session.config.mode === 'precision' || session.config.mode === 'daily') &&
        session.history.length >= session.config.targetCount) {
      finishSession();
    } else {
      nextQuestion();
    }
  }

  function togglePause(forceState) {
    if (!session) return;
    const nextPaused = typeof forceState === 'boolean' ? forceState : !session.paused;
    if (nextPaused === session.paused) return;
    session.paused = nextPaused;
    if (nextPaused) {
      session.pauseStartedAt = performance.now();
      $('#pause-overlay').classList.remove('hidden');
    } else {
      const delta = performance.now() - session.pauseStartedAt;
      session.totalPausedMs += delta;
      session.questionStart += delta;
      $('#pause-overlay').classList.add('hidden');
    }
  }

  function finishSession(quitWithoutReview = false) {
    if (!session) return;
    const elapsedMs = getElapsedMs();
    const sCopy = session;
    session = null;
    clearTimers();
    $('#pause-overlay').classList.add('hidden');

    if (quitWithoutReview || sCopy.history.length === 0) {
      switchView('setup');
      return;
    }

    audio.finish();

    const stats = storage.recordSession({
      mode: sCopy.config.mode,
      trickId: sCopy.config.trickId,
      duration: sCopy.config.duration,
      difficulty: sCopy.config.difficulty,
      ops: sCopy.config.ops,
      history: sCopy.history,
      elapsedMs,
      bestStreak: sCopy.bestStreak,
      adaptiveLevel: sCopy.adaptiveLevel
    });

    lastSummary = {
      config: sCopy.config,
      history: sCopy.history,
      elapsedMs,
      bestStreak: sCopy.bestStreak,
      stats
    };

    reviewFilter = 'all';
    renderSummary();
    switchView('summary');
  }

  /* ==================== SUMMARY VIEW ==================== */
  function renderSummary() {
    if (!lastSummary) return;
    const { config, history, stats, bestStreak } = lastSummary;
    const modeLabel = config.isRetry
      ? 'Retry Missed Complete'
      : config.mode === 'daily'
        ? 'Daily Workout Complete'
        : config.trickTitle
          ? `${config.trickTitle} Complete`
          : config.mode === 'sprint'
            ? `Sprint (${config.duration}s) Complete`
            : config.mode === 'precision'
              ? `Precision (${config.targetCount}Q) Complete`
              : 'Zen Session Complete';

    $('#sum-eyebrow').textContent = modeLabel;
    $('#sum-score').textContent = stats.correctCount;
    $('#sum-unit').textContent = `of ${stats.total} correct`;
    $('#sum-xp').textContent = `+${stats.xpGained} XP`;
    $('#sum-best-badge').classList.toggle('hidden', !stats.isNewBest);

    $('#sum-acc').textContent = `${stats.accuracy}%`;
    $('#sum-avg').textContent = `${(stats.avgMs / 1000).toFixed(1)}s`;
    $('#sum-ppm').textContent = `${stats.ppm}/m`;
    $('#sum-streak').textContent = bestStreak;

    const missedCount = history.filter((h) => !h.correct).length;
    const retryBtn = $('#btn-retry-missed');
    retryBtn.classList.toggle('hidden', missedCount === 0);
    retryBtn.textContent = `Retry Missed (${missedCount})`;

    $('#sum-chart').innerHTML = charts.renderResponseBars(history);
    renderReviewList();
  }

  function renderReviewList() {
    if (!lastSummary) return;
    $$('#review-filter .seg-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.filter === reviewFilter);
    });

    let items = lastSummary.history.slice();
    if (reviewFilter === 'missed') {
      items = items.filter((h) => !h.correct);
    } else if (reviewFilter === 'slow') {
      items = items.slice().sort((a, b) => b.ms - a.ms).slice(0, 8);
    }

    const wrap = $('#review-list');
    if (items.length === 0) {
      wrap.innerHTML = `<div class="chart-empty">${reviewFilter === 'missed' ? 'Clean sweep! Zero missed questions.' : 'No questions to display.'}</div>`;
      return;
    }

    wrap.innerHTML = items.map((h) => {
      const hintObj = h.hint || hints.getHint(h);
      const userText = h.correct
        ? ''
        : (h.skipped ? ' · Skipped' : ` · You typed ${esc(h.userAnswer)}`);
      return `
        <div class="review-item ${h.correct ? '' : 'is-miss'}">
          <div class="review-row">
            <div class="review-eq">${esc(h.display)} = ${esc(h.answer)}</div>
            <div class="review-meta">
              <span>${(h.ms / 1000).toFixed(2)}s${userText}</span>
              <span class="review-badge ${h.correct ? 'ok' : 'miss'}">${h.correct ? 'Correct' : 'Missed'}</span>
            </div>
          </div>
          ${hintObj ? `<div class="review-hint"><strong>${esc(hintObj.title)}:</strong> ${hintObj.steps.map(esc).join(' ')}</div>` : ''}
        </div>
      `;
    }).join('');
  }

  /* ==================== PROGRESS VIEW ==================== */
  function renderProgress() {
    const st = storage.getState();
    const totals = storage.getTotals();

    $('#prog-total').textContent = totals.attempts;
    $('#prog-acc').textContent = totals.attempts > 0 ? `${totals.accuracy}%` : '—';
    $('#prog-streak').textContent = `${totals.streak}d`;
    $('#prog-best').textContent = totals.bestSprintOverall > 0 ? totals.bestSprintOverall : '—';

    $$('#trend-metric .seg-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.metric === trendMetric);
    });
    $('#prog-trend-chart').innerHTML = charts.renderTrendChart(st.sessions, trendMetric);

    // Heatmap
    const activeDays = Object.values(st.dailyLog).filter((d) => (d.solved || 0) > 0 || (d.memoryRuns || 0) > 0).length;
    $('#prog-days-active').textContent = `${activeDays} active day${activeDays === 1 ? '' : 's'}`;
    $('#prog-heatmap').innerHTML = charts.renderActivityHeatmap(st.dailyLog);

    // Memory Lab Records
    const memGrid = $('#prog-memory-grid');
    if (memGrid) {
      const ms = st.memoryStats || {};
      const dBest = Math.max(ms.digitForwardBest || 0, ms.digitReverseBest || 0);
      const pBest = Math.max(ms.patternBest || 0, ms.patternSeqBest || 0);
      const cBest = ms.chimpBest || 0;
      memGrid.innerHTML = `
        <div class="mem-prog-item">
          <div class="mem-prog-label">Digit Span</div>
          <div class="mem-prog-val">${dBest > 0 ? dBest + ' digits' : '—'}</div>
          <div class="mem-prog-sub">Fwd ${ms.digitForwardBest || '—'} · Rev ${ms.digitReverseBest || '—'}</div>
        </div>
        <div class="mem-prog-item">
          <div class="mem-prog-label">Pattern Grid</div>
          <div class="mem-prog-val">${pBest > 0 ? pBest + ' tiles' : '—'}</div>
          <div class="mem-prog-sub">Cluster ${ms.patternBest || '—'} · Seq ${ms.patternSeqBest || '—'}</div>
        </div>
        <div class="mem-prog-item">
          <div class="mem-prog-label">Chimp Test</div>
          <div class="mem-prog-val">${cBest > 0 ? cBest + ' nums' : '—'}</div>
          <div class="mem-prog-sub">${ms.runs || 0} total run${ms.runs === 1 ? '' : 's'}</div>
        </div>
      `;
    }

    // Mastery Grid
    const masteryHtml = storage.OP_LIST.map((op) => {
      const meta = problems.OP_META[op];
      const s = st.opStats[op] || { attempts: 0, correct: 0, totalMs: 0 };
      const acc = s.attempts > 0 ? Math.round((s.correct / s.attempts) * 100) : null;
      const avg = s.attempts > 0 ? (s.totalMs / s.attempts / 1000).toFixed(1) + 's' : '—';
      const fillClass = acc === null ? '' : (acc < 70 ? 'is-low' : acc < 86 ? 'is-mid' : '');
      return `
        <button class="mastery-card" data-drill-op="${op}">
          <div class="mastery-top">
            <span class="mastery-op"><span class="mastery-sym">${meta.symbol}</span>${meta.label}</span>
            <span class="mastery-acc">${acc !== null ? acc + '%' : 'New'}</span>
          </div>
          <div class="mastery-bar">
            <div class="mastery-fill ${fillClass}" style="width: ${acc !== null ? acc : 0}%"></div>
          </div>
          <div class="mastery-meta">
            <span>${s.attempts} solved</span>
            <span>avg ${avg}</span>
          </div>
        </button>
      `;
    }).join('');
    $('#mastery-grid').innerHTML = masteryHtml;

    // Bind quick drill buttons
    $$('#mastery-grid .mastery-card').forEach((btn) => {
      btn.addEventListener('click', () => {
        const op = btn.dataset.drillOp;
        startSession({
          mode: 'precision',
          targetCount: 15,
          ops: [op],
          labelOverride: `${problems.OP_META[op].label} Drill · 15Q`
        });
      });
    });

    // Recent sessions table
    const wrap = $('#history-wrap');
    if (st.sessions.length === 0) {
      wrap.innerHTML = '<div class="chart-empty">No sessions yet. Complete your first drill to start tracking history.</div>';
      return;
    }
    const rows = st.sessions.slice(0, 15).map((ses) => {
      const dateStr = new Date(ses.ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const modeName = ses.mode === 'daily' ? 'Daily' : ses.mode.charAt(0).toUpperCase() + ses.mode.slice(1);
      return `
        <tr>
          <td>${esc(dateStr)}</td>
          <td>${esc(modeName)}</td>
          <td>${ses.correct}/${ses.total}</td>
          <td>${ses.accuracy}%</td>
          <td>${ses.ppm}/m</td>
          <td>${(ses.avgMs / 1000).toFixed(1)}s</td>
          <td>+${ses.xpGained}</td>
        </tr>
      `;
    }).join('');
    wrap.innerHTML = `
      <table class="history-table">
        <thead>
          <tr><th>Date</th><th>Mode</th><th>Score</th><th>Acc</th><th>Pace</th><th>Avg</th><th>XP</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;
  }

  /* ==================== TRICKS VIEW ==================== */
  function renderTricks() {
    const grid = $('#tricks-grid');
    grid.innerHTML = hints.TRICKS_LIBRARY.map((t) => `
      <article class="card trick-card">
        <div>
          <span class="trick-tag">${esc(t.tag)}</span>
          <h3 class="trick-title">${esc(t.title)}</h3>
          <p class="trick-summary">${esc(t.summary)}</p>
          <div class="trick-formula">${esc(t.formula)}</div>
          <div class="trick-example">
            <div><strong>${esc(t.example.q)}</strong></div>
            ${t.example.steps.map((st) => `<div>→ ${esc(st)}</div>`).join('')}
          </div>
        </div>
        <button class="btn btn-secondary btn-sm" data-trick-id="${esc(t.id)}">Drill 10 questions</button>
      </article>
    `).join('');

    $$('#tricks-grid [data-trick-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.trickId;
        const trick = hints.TRICKS_LIBRARY.find((x) => x.id === id);
        startSession({
          mode: 'precision',
          targetCount: 10,
          trickId: id,
          trickTitle: trick ? trick.title : 'Trick Drill',
          labelOverride: 'Trick Drill · 10Q'
        });
      });
    });
  }

  /* ==================== EVENT WIRING ==================== */
  function bindEvents() {
    // Nav
    $$('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (session) return;
        audio.click();
        switchView(btn.dataset.nav);
      });
    });

    // Sound & Theme
    $('#btn-sound').addEventListener('click', () => {
      const next = !storage.getState().settings.soundEnabled;
      storage.updateSettings({ soundEnabled: next });
      applySound(next);
      if (next) audio.click();
      showToast(next ? 'Sound on' : 'Sound muted');
    });

    $('#btn-theme').addEventListener('click', () => {
      const cur = storage.getState().settings.theme;
      const next = cur === 'dark' ? 'light' : 'dark';
      storage.updateSettings({ theme: next });
      applyTheme(next);
      audio.click();
    });

    // Mode selector
    $$('#mode-selector .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        storage.updateSettings({ mode: btn.dataset.mode });
        audio.click();
        syncSettingsUI();
      });
    });

    $$('#sub-sprint .chip-sm').forEach((btn) => {
      btn.addEventListener('click', () => {
        storage.updateSettings({ sprintDuration: Number(btn.dataset.duration) });
        audio.click();
        syncSettingsUI();
      });
    });

    $$('#sub-precision .chip-sm').forEach((btn) => {
      btn.addEventListener('click', () => {
        storage.updateSettings({ precisionCount: Number(btn.dataset.count) });
        audio.click();
        syncSettingsUI();
      });
    });

    // Difficulty
    $$('#difficulty-selector .pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        storage.updateSettings({ difficulty: btn.dataset.diff });
        audio.click();
        syncSettingsUI();
      });
    });

    // Operations (at least 1 must remain active)
    $$('#ops-selector .op-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        const op = btn.dataset.op;
        const cur = storage.getState().settings.ops.slice();
        const idx = cur.indexOf(op);
        if (idx >= 0) {
          if (cur.length === 1) {
            showToast('Keep at least one operation active.');
            return;
          }
          cur.splice(idx, 1);
        } else {
          cur.push(op);
        }
        storage.updateSettings({ ops: cur });
        audio.click();
        syncSettingsUI();
      });
    });

    // Train weakest
    $('#btn-train-weakest').addEventListener('click', (e) => {
      const op = e.currentTarget.dataset.op;
      if (!op) return;
      startSession({
        mode: 'precision',
        targetCount: 15,
        ops: [op],
        labelOverride: `Focus: ${problems.OP_META[op].label}`
      });
    });

    // Custom ranges
    $('#toggle-custom').addEventListener('change', (e) => {
      storage.updateSettings({ customEnabled: e.target.checked });
      if (e.target.checked) $('#custom-drawer').open = true;
    });

    Object.keys(storage.DEFAULT_SETTINGS.custom).forEach((k) => {
      const input = $(`#c-${k}`);
      if (!input) return;
      input.addEventListener('change', () => {
        const val = Math.max(Number(input.min) || 1, Math.min(Number(input.max) || 9999, Number(input.value) || 10));
        input.value = val;
        storage.updateCustomSettings({ [k]: val });
      });
    });

    // Options
    $('#toggle-auto-submit').addEventListener('change', (e) => {
      storage.updateSettings({ autoSubmit: e.target.checked });
    });
    $('#toggle-keypad').addEventListener('change', (e) => {
      storage.updateSettings({ showKeypad: e.target.checked });
    });

    // Start buttons
    $('#btn-start').addEventListener('click', () => startSession());
    $('#btn-start-daily').addEventListener('click', () => startSession({ mode: 'daily' }));

    // Active session controls
    $('#btn-pause').addEventListener('click', () => togglePause(true));
    $('#btn-resume').addEventListener('click', () => togglePause(false));
    $('#btn-pause-end').addEventListener('click', () => finishSession(false));
    $('#btn-pause-quit').addEventListener('click', () => finishSession(true));
    $('#btn-finish-early').addEventListener('click', () => finishSession(false));
    $('#btn-hint').addEventListener('click', () => showLiveHint());
    $('#btn-skip').addEventListener('click', () => handleSkip());
    $('#btn-submit-manual').addEventListener('click', () => handleSubmit());

    // On-screen keypad
    $$('#keypad .key-btn').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const k = btn.dataset.key;
        if (k === 'back') handleBackspace();
        else if (k === 'enter') handleSubmit();
        else handleDigit(k);
      });
    });

    // Summary controls
    $('#btn-play-again').addEventListener('click', () => {
      if (lastLaunchConfig) startSession(lastLaunchConfig);
      else startSession();
    });
    $('#btn-retry-missed').addEventListener('click', () => {
      if (!lastSummary) return;
      const missed = lastSummary.history.filter((h) => !h.correct).map((h) => ({
        op: h.op,
        a: h.a,
        b: h.b,
        subtype: h.subtype,
        display: h.display,
        answer: h.answer,
        expectedMs: h.expectedMs,
        hint: h.hint
      }));
      if (missed.length === 0) return;
      startSession({
        mode: 'precision',
        fixedQueue: missed,
        targetCount: missed.length,
        isRetry: true,
        labelOverride: `Retry Missed · ${missed.length}Q`
      });
    });
    $('#btn-back-setup').addEventListener('click', () => switchView('setup'));

    $$('#review-filter .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        reviewFilter = btn.dataset.filter;
        renderReviewList();
      });
    });

    // Progress controls
    $$('#trend-metric .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        trendMetric = btn.dataset.metric;
        renderProgress();
      });
    });

    $('#btn-reset-data').addEventListener('click', () => {
      if (window.confirm('Reset all local Numera progress, streaks, and session history?')) {
        storage.clearAllData();
        renderProgress();
        renderSetup();
        showToast('All local data cleared.');
      }
    });

    // Global Keyboard Handler
    document.addEventListener('keydown', (e) => {
      const tag = (e.target && e.target.tagName) || '';
      const isFormInput = tag === 'INPUT' || tag === 'TEXTAREA';

      if (currentView === 'setup' && !isFormInput && (e.code === 'Space' || e.key === 'Enter')) {
        if (e.target && e.target.closest('button, summary, details')) return;
        e.preventDefault();
        startSession();
        return;
      }

      if (currentView !== 'session' || !session) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        togglePause();
        return;
      }

      if (session.paused) {
        if (e.key === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          togglePause(false);
        }
        return;
      }

      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === '-') {
        e.preventDefault();
        handleDigit('-');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        handleSkip();
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        showLiveHint();
      }
    });
  }

  function init() {
    const s = storage.getState().settings;
    applyTheme(s.theme);
    applySound(s.soundEnabled);
    bindEvents();
    renderSetup();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window.Numera);
