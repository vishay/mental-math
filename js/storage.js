/* Numera — Persistent Storage & Analytics Engine */
window.Numera = window.Numera || {};

(function (N) {
  const STORAGE_KEY = 'numera_state_v1';

  const DEFAULT_SETTINGS = {
    mode: 'sprint',          // 'sprint' | 'precision' | 'zen' | 'daily'
    sprintDuration: 60,      // seconds: 30 | 60 | 120
    precisionCount: 20,      // questions: 10 | 20 | 50
    difficulty: 'steady',    // 'warmup' | 'steady' | 'sharp' | 'grandmaster' | 'adaptive'
    ops: ['add', 'sub', 'mul', 'div'],
    autoSubmit: true,
    showKeypad: false,
    soundEnabled: true,
    theme: 'light',          // 'light' | 'dark'
    customEnabled: false,
    custom: {
      addMax: 100,
      subMax: 100,
      mulAMax: 12,
      mulBMax: 12,
      divMaxB: 12,
      divMaxQ: 12,
      sqMax: 20,
      pctMaxBase: 400
    }
  };

  const OP_LIST = ['add', 'sub', 'mul', 'div', 'sq', 'pct'];

  function createEmptyOpStats() {
    const out = {};
    OP_LIST.forEach((op) => {
      out[op] = { attempts: 0, correct: 0, totalMs: 0, recent: [] };
    });
    return out;
  }

  function createEmptyMemoryStats() {
    return {
      digitForwardBest: 0,
      digitReverseBest: 0,
      patternBest: 0,
      patternSeqBest: 0,
      chimpBest: 0,
      runs: 0,
      totalXp: 0,
      recent: []
    };
  }

  function createDefaultState() {
    return {
      version: 1,
      settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
      xp: 0,
      adaptiveLevel: 2.0,   // 1.0 (Warm-up) .. 4.5 (Grandmaster)
      bestSprint: {},       // e.g. { '60_steady': 34 }
      bestSprintOverall: 0,
      bestStreak: 0,
      streak: {
        current: 0,
        lastDate: null
      },
      dailyLog: {},         // 'YYYY-MM-DD' -> { solved, correct, sessions }
      dailyWorkoutDone: {}, // 'YYYY-MM-DD' -> { score, accuracy, totalMs }
      opStats: createEmptyOpStats(),
      memoryStats: createEmptyMemoryStats(),
      sessions: []          // newest first, capped at 100
    };
  }

  function localDateKey(date = new Date()) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function prevDateKey(dateKey) {
    const [y, m, d] = dateKey.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() - 1);
    return localDateKey(dt);
  }

  function mergeDefaults(target, fallback) {
    const out = Object.assign({}, fallback, target || {});
    out.settings = Object.assign(
      {},
      DEFAULT_SETTINGS,
      (target && target.settings) || {}
    );
    out.settings.custom = Object.assign(
      {},
      DEFAULT_SETTINGS.custom,
      (target && target.settings && target.settings.custom) || {}
    );
    out.opStats = Object.assign(createEmptyOpStats(), (target && target.opStats) || {});
    OP_LIST.forEach((op) => {
      out.opStats[op] = Object.assign(
        { attempts: 0, correct: 0, totalMs: 0, recent: [] },
        out.opStats[op] || {}
      );
    });
    out.memoryStats = Object.assign(createEmptyMemoryStats(), (target && target.memoryStats) || {});
    out.memoryStats.recent = Array.isArray(out.memoryStats.recent) ? out.memoryStats.recent : [];
    out.streak = Object.assign({ current: 0, lastDate: null }, (target && target.streak) || {});
    out.bestSprint = Object.assign({}, (target && target.bestSprint) || {});
    out.dailyLog = Object.assign({}, (target && target.dailyLog) || {});
    out.dailyWorkoutDone = Object.assign({}, (target && target.dailyWorkoutDone) || {});
    out.sessions = Array.isArray(target && target.sessions) ? target.sessions : [];
    return out;
  }

  let state = createDefaultState();

  function load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state = mergeDefaults(parsed, createDefaultState());
      }
    } catch (_) {
      state = createDefaultState();
    }
    return state;
  }

  function save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      // Storage unavailable (private mode or quota)
    }
  }

  function getState() {
    return state;
  }

  function updateSettings(patch) {
    state.settings = Object.assign({}, state.settings, patch);
    save();
  }

  function updateCustomSettings(patch) {
    state.settings.custom = Object.assign({}, state.settings.custom, patch);
    save();
  }

  function getEffectiveStreak() {
    if (!state.streak.lastDate) return 0;
    const today = localDateKey();
    const yesterday = prevDateKey(today);
    if (state.streak.lastDate === today || state.streak.lastDate === yesterday) {
      return state.streak.current;
    }
    return 0;
  }

  function touchDailyStreak() {
    const today = localDateKey();
    const yesterday = prevDateKey(today);
    if (state.streak.lastDate === today) return;
    if (state.streak.lastDate === yesterday) {
      state.streak.current = (state.streak.current || 0) + 1;
    } else {
      state.streak.current = 1;
    }
    state.streak.lastDate = today;
  }

  function getLevelInfo(xp = state.xp) {
    // Progressive curve: level L starts at 100 * (L-1)^1.55 approx
    let level = 1;
    let threshold = 0;
    let step = 120;
    while (xp >= threshold + step) {
      threshold += step;
      level += 1;
      step = Math.round(120 + (level - 1) * 65);
    }
    const inLevel = xp - threshold;
    return {
      level,
      xp,
      inLevel,
      needed: step,
      pct: Math.min(100, Math.round((inLevel / step) * 100))
    };
  }

  function getRankTitle(level) {
    if (level < 3) return 'Apprentice';
    if (level < 6) return 'Calculator';
    if (level < 10) return 'Sharp Mind';
    if (level < 15) return 'Strategist';
    if (level < 22) return 'Virtuoso';
    return 'Grandmaster';
  }

  function recordSession(summary) {
    const today = localDateKey();
    const attempts = summary.history || [];
    const total = attempts.length;
    const correctCount = attempts.filter((h) => h.correct).length;
    const totalMs = attempts.reduce((acc, h) => acc + (h.ms || 0), 0);
    const avgMs = total > 0 ? Math.round(totalMs / total) : 0;
    const accuracy = total > 0 ? Math.round((correctCount / total) * 100) : 0;
    const ppm = summary.elapsedMs > 0
      ? Math.round((correctCount / (summary.elapsedMs / 60000)) * 10) / 10
      : 0;

    // XP formula: reward accuracy, volume, streaks, and completing daily
    let xpGained = correctCount * 8 + Math.min(summary.bestStreak || 0, 20) * 3;
    if (accuracy >= 95 && total >= 10) xpGained += 25;
    if (summary.mode === 'daily') xpGained += 40;
    state.xp = (state.xp || 0) + xpGained;

    // Best streak
    if ((summary.bestStreak || 0) > (state.bestStreak || 0)) {
      state.bestStreak = summary.bestStreak;
    }

    // Personal best check
    let isNewBest = false;
    if (summary.mode === 'sprint' && total > 0) {
      const key = `${summary.duration}_${summary.difficulty}`;
      const prev = state.bestSprint[key] || 0;
      if (correctCount > prev) {
        state.bestSprint[key] = correctCount;
        isNewBest = prev > 0 || correctCount >= 5;
      }
      if (correctCount > (state.bestSprintOverall || 0)) {
        state.bestSprintOverall = correctCount;
      }
    }

    // Daily log & streak
    if (total > 0) {
      touchDailyStreak();
      const dl = state.dailyLog[today] || { solved: 0, correct: 0, sessions: 0 };
      dl.solved += total;
      dl.correct += correctCount;
      dl.sessions += 1;
      state.dailyLog[today] = dl;
    }

    if (summary.mode === 'daily' && total > 0) {
      state.dailyWorkoutDone[today] = {
        score: correctCount,
        total,
        accuracy,
        totalMs: summary.elapsedMs
      };
    }

    // Per-operation stats
    attempts.forEach((h) => {
      const op = h.op;
      if (!state.opStats[op]) {
        state.opStats[op] = { attempts: 0, correct: 0, totalMs: 0, recent: [] };
      }
      const st = state.opStats[op];
      st.attempts += 1;
      if (h.correct) st.correct += 1;
      st.totalMs += h.ms || 0;
      st.recent.push({ c: h.correct ? 1 : 0, ms: h.ms || 0 });
      if (st.recent.length > 30) st.recent.shift();
    });

    // Save adaptive level
    if (typeof summary.adaptiveLevel === 'number') {
      state.adaptiveLevel = Math.max(1.0, Math.min(4.5, Number(summary.adaptiveLevel.toFixed(2))));
    }

    // Save session entry
    if (total > 0) {
      state.sessions.unshift({
        id: Date.now(),
        ts: new Date().toISOString(),
        date: today,
        mode: summary.mode,
        trickId: summary.trickId || null,
        duration: summary.duration || null,
        difficulty: summary.difficulty,
        ops: summary.ops || [],
        total,
        correct: correctCount,
        accuracy,
        avgMs,
        elapsedMs: summary.elapsedMs || totalMs,
        ppm,
        bestStreak: summary.bestStreak || 0,
        xpGained
      });
      if (state.sessions.length > 100) state.sessions.length = 100;
    }

    save();
    return {
      xpGained,
      isNewBest,
      accuracy,
      avgMs,
      ppm,
      correctCount,
      total
    };
  }

  function getTotals() {
    let attempts = 0;
    let correct = 0;
    let totalMs = 0;
    OP_LIST.forEach((op) => {
      const s = state.opStats[op];
      if (!s) return;
      attempts += s.attempts;
      correct += s.correct;
      totalMs += s.totalMs;
    });
    const accuracy = attempts > 0 ? Math.round((correct / attempts) * 100) : 0;
    const avgMs = attempts > 0 ? Math.round(totalMs / attempts) : 0;
    const todayLog = state.dailyLog[localDateKey()] || { solved: 0, correct: 0, sessions: 0 };
    return {
      attempts,
      correct,
      accuracy,
      avgMs,
      todaySolved: todayLog.solved,
      todayCorrect: todayLog.correct,
      streak: getEffectiveStreak(),
      bestStreak: state.bestStreak || 0,
      bestSprintOverall: state.bestSprintOverall || 0
    };
  }

  function getWeakestOp() {
    let bestCandidate = null;
    let worstScore = Infinity;
    OP_LIST.forEach((op) => {
      const st = state.opStats[op];
      if (!st || st.attempts < 3) return;
      const sample = st.recent.length >= 3 ? st.recent : null;
      const acc = sample
        ? sample.reduce((a, b) => a + b.c, 0) / sample.length
        : st.correct / st.attempts;
      const avgMs = sample
        ? sample.reduce((a, b) => a + b.ms, 0) / sample.length
        : st.totalMs / st.attempts;
      // Lower score = weaker (heavily penalize low accuracy, moderately penalize slow speed)
      const mastery = acc * 100 - Math.min(40, Math.max(0, (avgMs - 2000) / 150));
      if (mastery < worstScore) {
        worstScore = mastery;
        bestCandidate = {
          op,
          accuracy: Math.round(acc * 100),
          avgMs: Math.round(avgMs),
          attempts: st.attempts
        };
      }
    });
    return bestCandidate;
  }

  function recordMemoryRun({ game, variant = 'default', score = 0, xpGained = 0, detail = '' }) {
    const today = localDateKey();
    if (!state.memoryStats) state.memoryStats = createEmptyMemoryStats();
    const ms = state.memoryStats;

    let bestKey = 'digitForwardBest';
    if (game === 'digit' && variant === 'reverse') bestKey = 'digitReverseBest';
    else if (game === 'digit') bestKey = 'digitForwardBest';
    else if (game === 'pattern' && variant === 'sequence') bestKey = 'patternSeqBest';
    else if (game === 'pattern') bestKey = 'patternBest';
    else if (game === 'chimp') bestKey = 'chimpBest';

    const prevBest = ms[bestKey] || 0;
    const isNewBest = score > prevBest && score > 0;
    if (score > prevBest) ms[bestKey] = score;

    ms.runs = (ms.runs || 0) + 1;
    ms.totalXp = (ms.totalXp || 0) + xpGained;
    state.xp = (state.xp || 0) + xpGained;

    if (score > 0 || xpGained > 0) {
      touchDailyStreak();
      const dl = state.dailyLog[today] || { solved: 0, correct: 0, sessions: 0 };
      dl.sessions += 1;
      dl.memoryRuns = (dl.memoryRuns || 0) + 1;
      state.dailyLog[today] = dl;
    }

    ms.recent.unshift({
      ts: new Date().toISOString(),
      date: today,
      game,
      variant,
      score,
      detail,
      xpGained
    });
    if (ms.recent.length > 30) ms.recent.length = 30;

    save();
    return {
      isNewBest,
      prevBest,
      best: ms[bestKey],
      xpGained
    };
  }

  function clearAllData() {
    const theme = state.settings.theme;
    const soundEnabled = state.settings.soundEnabled;
    state = createDefaultState();
    state.settings.theme = theme;
    state.settings.soundEnabled = soundEnabled;
    save();
    return state;
  }

  load();

  N.storage = {
    OP_LIST,
    DEFAULT_SETTINGS,
    localDateKey,
    load,
    save,
    getState,
    updateSettings,
    updateCustomSettings,
    getEffectiveStreak,
    getLevelInfo,
    getRankTitle,
    recordSession,
    recordMemoryRun,
    getTotals,
    getWeakestOp,
    clearAllData
  };
})(window.Numera);
