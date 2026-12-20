/* Numera — Problem Generator, Daily Seed & Adaptive Difficulty */
window.Numera = window.Numera || {};

(function (N) {
  const OP_META = {
    add: { label: 'Add', symbol: '+' },
    sub: { label: 'Subtract', symbol: '−' },
    mul: { label: 'Multiply', symbol: '×' },
    div: { label: 'Divide', symbol: '÷' },
    sq:  { label: 'Squares', symbol: 'x²' },
    pct: { label: 'Percent', symbol: '%' }
  };

  // Seeded PRNG (mulberry32) for deterministic Daily Workout
  function makeRng(seedStr) {
    if (!seedStr) return Math.random;
    let h = 2166136261 >>> 0;
    for (let i = 0; i < seedStr.length; i++) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return function () {
      h += 0x6d2b79f5;
      let t = Math.imul(h ^ (h >>> 15), 1 | h);
      t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randInt(min, max, rng) {
    const r = rng || Math.random;
    return min + Math.floor(r() * (max - min + 1));
  }

  function pick(arr, rng) {
    const r = rng || Math.random;
    return arr[Math.floor(r() * arr.length)];
  }

  // Presets mapped from level name or numeric adaptive level (1..4)
  function getRanges(difficulty, customEnabled, custom) {
    if (customEnabled && custom) {
      return {
        add: [2, Math.max(5, custom.addMax)],
        sub: [2, Math.max(5, custom.subMax)],
        mulA: [2, Math.max(3, custom.mulAMax)],
        mulB: [2, Math.max(3, custom.mulBMax)],
        divB: [2, Math.max(3, custom.divMaxB)],
        divQ: [2, Math.max(3, custom.divMaxQ)],
        sq: [2, Math.max(5, custom.sqMax)],
        sqrtProb: 0.35,
        pctSet: [10, 20, 25, 50, 15, 30, 5, 75],
        pctBaseMult: Math.max(2, Math.floor(custom.pctMaxBase / 20))
      };
    }

    const tier = typeof difficulty === 'number'
      ? Math.max(1, Math.min(4, Math.round(difficulty)))
      : ({ warmup: 1, steady: 2, sharp: 3, grandmaster: 4 }[difficulty] || 2);

    if (tier === 1) {
      return {
        add: [2, 30],
        sub: [2, 30],
        mulA: [2, 9],
        mulB: [2, 9],
        divB: [2, 9],
        divQ: [2, 9],
        sq: [2, 12],
        sqrtProb: 0.25,
        pctSet: [10, 25, 50, 20],
        pctBaseMult: [2, 12], // * 10 or * 20
        pctUnit: 20
      };
    }
    if (tier === 2) {
      return {
        add: [8, 99],
        sub: [8, 99],
        mulA: [2, 12],
        mulB: [2, 15],
        divB: [2, 12],
        divQ: [2, 12],
        sq: [3, 18],
        sqrtProb: 0.35,
        pctSet: [10, 15, 20, 25, 50, 30],
        pctBaseMult: [2, 15],
        pctUnit: 20
      };
    }
    if (tier === 3) {
      return {
        add: [25, 299],
        sub: [25, 299],
        mulA: [6, 19],
        mulB: [6, 29],
        divB: [3, 16],
        divQ: [4, 24],
        sq: [6, 29],
        sqrtProb: 0.4,
        pctSet: [5, 10, 15, 20, 25, 30, 40, 60, 75, 80],
        pctBaseMult: [3, 25],
        pctUnit: 20
      };
    }
    // tier 4: Grandmaster
    return {
      add: [100, 999],
      sub: [100, 999],
      mulA: [11, 49],
      mulB: [11, 89],
      divB: [6, 24],
      divQ: [8, 45],
      sq: [11, 65],
      sqrtProb: 0.4,
      pctSet: [5, 12, 15, 18, 25, 35, 45, 65, 75, 85],
      pctBaseMult: [4, 40],
      pctUnit: 20
    };
  }

  function expectedMsForOp(op, difficulty) {
    const base = { add: 2600, sub: 3200, mul: 3400, div: 3600, sq: 3800, pct: 4600 }[op] || 3200;
    const mult = { warmup: 0.85, steady: 1.0, sharp: 1.35, grandmaster: 1.85 }[difficulty] || 1.0;
    return Math.round(base * mult);
  }

  function generateCore(op, ranges, rng) {
    if (op === 'add') {
      const a = randInt(ranges.add[0], ranges.add[1], rng);
      const b = randInt(ranges.add[0], ranges.add[1], rng);
      return { op, a, b, answer: a + b, display: `${a} + ${b}` };
    }

    if (op === 'sub') {
      let a = randInt(ranges.sub[0], ranges.sub[1], rng);
      let b = randInt(ranges.sub[0], ranges.sub[1], rng);
      if (a < b) [a, b] = [b, a];
      if (a === b) a += randInt(2, 12, rng);
      return { op, a, b, answer: a - b, display: `${a} − ${b}` };
    }

    if (op === 'mul') {
      const a = randInt(ranges.mulA[0], ranges.mulA[1], rng);
      const b = randInt(ranges.mulB[0], ranges.mulB[1], rng);
      return { op, a, b, answer: a * b, display: `${a} × ${b}` };
    }

    if (op === 'div') {
      const b = randInt(ranges.divB[0], ranges.divB[1], rng);
      const q = randInt(ranges.divQ[0], ranges.divQ[1], rng);
      const a = b * q;
      return { op, a, b, answer: q, display: `${a} ÷ ${b}` };
    }

    if (op === 'sq') {
      const isSqrt = (rng || Math.random)() < (ranges.sqrtProb || 0.35);
      const n = randInt(ranges.sq[0], ranges.sq[1], rng);
      if (isSqrt) {
        const sq = n * n;
        return { op, subtype: 'sqrt', a: sq, b: 0, answer: n, display: `√${sq}` };
      }
      return { op, subtype: 'square', a: n, b: 2, answer: n * n, display: `${n}²` };
    }

    if (op === 'pct') {
      const pct = pick(ranges.pctSet, rng);
      // Guarantee clean integer answer!
      let unit = 20;
      if (pct % 50 === 0) unit = 2;
      else if (pct % 25 === 0) unit = 4;
      else if (pct % 20 === 0) unit = 5;
      else if (pct % 10 === 0) unit = 10;
      else if (pct % 5 === 0) unit = 20;
      else unit = 100;

      const multRange = Array.isArray(ranges.pctBaseMult) ? ranges.pctBaseMult : [2, ranges.pctBaseMult];
      let minM = multRange[0];
      let maxM = multRange[1];
      // Adjust scale so base stays friendly & readable (e.g. 40..600)
      if (unit === 100) { minM = 1; maxM = 6; }
      else if (unit === 2) { minM = 12; maxM = 99; }
      else if (unit === 4) { minM = 6; maxM = 60; }
      else if (unit === 5) { minM = 4; maxM = 50; }
      else if (unit === 10) { minM = 3; maxM = 40; }

      const base = unit * randInt(minM, maxM, rng);
      const answer = Math.round((pct * base) / 100);
      return { op, a: pct, b: base, answer, display: `${pct}% of ${base}` };
    }

    return generateCore('add', ranges, rng);
  }

  function generateTrickProblem(trickId, rng) {
    if (trickId === 'mult11') {
      const n = randInt(12, 89, rng);
      const flip = (rng || Math.random)() < 0.5;
      const a = flip ? 11 : n;
      const b = flip ? n : 11;
      return { op: 'mul', a, b, answer: n * 11, display: `${a} × ${b}` };
    }
    if (trickId === 'sq5') {
      const tens = randInt(1, 9, rng);
      const n = tens * 10 + 5;
      return { op: 'sq', subtype: 'square', a: n, b: 2, answer: n * n, display: `${n}²` };
    }
    if (trickId === 'pct15') {
      const base = 20 * randInt(2, 24, rng);
      return { op: 'pct', a: 15, b: base, answer: Math.round(base * 0.15), display: `15% of ${base}` };
    }
    if (trickId === 'mult5') {
      const use25 = (rng || Math.random)() < 0.45;
      if (use25) {
        const n = 4 * randInt(4, 29, rng);
        return { op: 'mul', a: n, b: 25, answer: n * 25, display: `${n} × 25` };
      }
      const n = 2 * randInt(7, 49, rng);
      return { op: 'mul', a: n, b: 5, answer: n * 5, display: `${n} × 5` };
    }
    if (trickId === 'near100') {
      const a = randInt(89, 99, rng);
      const b = randInt(89, 99, rng);
      return { op: 'mul', a, b, answer: a * b, display: `${a} × ${b}` };
    }
    if (trickId === 'round_sub') {
      const b = randInt(1, 8, rng) * 10 + pick([7, 8, 9], rng);
      const a = b + randInt(14, 95, rng);
      return { op: 'sub', a, b, answer: a - b, display: `${a} − ${b}` };
    }
    if (trickId === 'diff_sq') {
      const mid = pick([10, 12, 15, 20, 25, 30, 40, 50], rng);
      const d = pick([1, 2, 3, 4], rng);
      const a = mid - d;
      const b = mid + d;
      return { op: 'mul', a, b, answer: a * b, display: `${a} × ${b}` };
    }
    if (trickId === 'sq_base') {
      const base = pick([20, 30, 40, 50, 60], rng);
      const d = pick([-4, -3, -2, -1, 1, 2, 3, 4], rng);
      const n = base + d;
      return { op: 'sq', subtype: 'square', a: n, b: 2, answer: n * n, display: `${n}²` };
    }
    return null;
  }

  function createProblem(opts) {
    const {
      ops = ['add', 'sub', 'mul', 'div'],
      difficulty = 'steady',
      adaptiveLevel = 2.0,
      customEnabled = false,
      custom = null,
      trickId = null,
      rng = null,
      recentKeys = []
    } = opts || {};

    const activeOps = ops.length > 0 ? ops : ['add', 'sub', 'mul', 'div'];
    const diffParam = difficulty === 'adaptive' ? adaptiveLevel : difficulty;
    const ranges = getRanges(diffParam, customEnabled && !trickId, custom);

    let candidate = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      if (trickId) {
        candidate = generateTrickProblem(trickId, rng);
      } else {
        const op = pick(activeOps, rng);
        candidate = generateCore(op, ranges, rng);
      }
      if (!candidate) break;
      if (!recentKeys.includes(candidate.display)) break;
    }

    if (candidate) {
      candidate.expectedMs = expectedMsForOp(
        candidate.op,
        typeof diffParam === 'number'
          ? (['warmup', 'steady', 'sharp', 'grandmaster'][Math.max(0, Math.min(3, Math.round(diffParam) - 1))])
          : diffParam
      );
      candidate.hint = N.hints.getHint(candidate);
    }
    return candidate;
  }

  // Build deterministic 18-question Daily Workout: Warm-up (5) -> Core (9) -> Boss (4)
  function buildDailyQueue(dateKey) {
    const rng = makeRng(`numera-daily-${dateKey}`);
    const queue = [];
    const seen = [];

    const stages = [
      { label: 'Warm-up', count: 5, ops: ['add', 'sub', 'mul'], difficulty: 'warmup' },
      { label: 'Core Drill', count: 9, ops: ['add', 'sub', 'mul', 'div', 'pct'], difficulty: 'steady' },
      { label: 'Boss Round', count: 4, ops: ['mul', 'div', 'sq', 'pct'], difficulty: 'sharp' }
    ];

    stages.forEach((stage) => {
      for (let i = 0; i < stage.count; i++) {
        const p = createProblem({
          ops: stage.ops,
          difficulty: stage.difficulty,
          rng,
          recentKeys: seen
        });
        p.stage = stage.label;
        seen.push(p.display);
        if (seen.length > 6) seen.shift();
        queue.push(p);
      }
    });

    return queue;
  }

  function updateAdaptiveLevel(currentLevel, isCorrect, ms, expectedMs) {
    let next = currentLevel;
    if (isCorrect) {
      if (ms < expectedMs * 0.75) next += 0.14;
      else if (ms < expectedMs * 1.15) next += 0.07;
      else next += 0.02;
    } else {
      next -= 0.24;
    }
    return Math.max(1.0, Math.min(4.5, Number(next.toFixed(2))));
  }

  N.problems = {
    OP_META,
    createProblem,
    buildDailyQueue,
    updateAdaptiveLevel,
    expectedMsForOp
  };
})(window.Numera);
