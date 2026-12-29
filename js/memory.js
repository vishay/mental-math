/* Numera — Memory Lab (Digit Span, Pattern Grid, Chimp Test) */
window.Numera = window.Numera || {};

(function (N) {
  const { storage, audio } = N;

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

  function randInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  const MAX_LIVES = 3;

  const GAME_META = {
    digit: {
      title: 'Digit Span',
      desc: 'Digits flash one at a time. Recall them in order — or reverse them to train working memory.',
      unit: 'digits',
      startLabel: 'Start Digit Span'
    },
    pattern: {
      title: 'Pattern Grid',
      desc: 'Watch tiles light up on the grid, then tap them back. Grids grow larger as your streak climbs.',
      unit: 'tiles',
      startLabel: 'Start Pattern Grid'
    },
    chimp: {
      title: 'Chimp Test',
      desc: 'Memorize where each number sits. Tapping 1 hides the rest — tap the remaining tiles in ascending order.',
      unit: 'numbers',
      startLabel: 'Start Chimp Test'
    }
  };

  const SPEED_MS = {
    steady: 900,
    brisk: 600,
    flash: 400
  };

  let selectedGame = 'digit';
  let digitDir = 'forward';     // 'forward' | 'reverse'
  let digitSpeed = 'steady';    // 'steady' | 'brisk' | 'flash'
  let patternMode = 'cluster';  // 'cluster' | 'sequence'

  let run = null;
  let timers = [];
  let initialized = false;

  function schedule(fn, ms) {
    const id = setTimeout(() => {
      timers = timers.filter((t) => t !== id);
      fn();
    }, ms);
    timers.push(id);
    return id;
  }

  function clearTimers() {
    timers.forEach((id) => clearTimeout(id));
    timers = [];
  }

  function setStatus(text, tone = '') {
    const el = $('#mem-status');
    if (!el) return;
    el.textContent = text;
    el.className = 'mem-status' + (tone ? ` is-${tone}` : '');
  }

  function renderLives() {
    const el = $('#mem-lives');
    if (!el || !run) return;
    let html = '';
    for (let i = 0; i < MAX_LIVES; i++) {
      html += `<span class="mem-life ${i < run.lives ? 'is-full' : ''}" aria-hidden="true"></span>`;
    }
    el.innerHTML = html;
    el.setAttribute('aria-label', `${run.lives} lives remaining`);
  }

  function renderBestTiles() {
    const ms = storage.getState().memoryStats || {};
    const dBest = Math.max(ms.digitForwardBest || 0, ms.digitReverseBest || 0);
    const pBest = Math.max(ms.patternBest || 0, ms.patternSeqBest || 0);
    const cBest = ms.chimpBest || 0;

    const dEl = $('#mem-best-digit');
    const pEl = $('#mem-best-pattern');
    const cEl = $('#mem-best-chimp');
    if (dEl) dEl.textContent = dBest > 0 ? `${dBest} digits` : '—';
    if (pEl) pEl.textContent = pBest > 0 ? `${pBest} tiles` : '—';
    if (cEl) cEl.textContent = cBest > 0 ? `${cBest} nums` : '—';

    const dSub = $('#mem-best-digit-sub');
    if (dSub) {
      dSub.textContent = `Fwd ${ms.digitForwardBest || '—'} · Rev ${ms.digitReverseBest || '—'}`;
    }
    const pSub = $('#mem-best-pattern-sub');
    if (pSub) {
      pSub.textContent = `Cluster ${ms.patternBest || '—'} · Seq ${ms.patternSeqBest || '—'}`;
    }
    const cSub = $('#mem-best-chimp-sub');
    if (cSub) {
      cSub.textContent = `${ms.runs || 0} total runs`;
    }
  }

  function syncSetupUI() {
    $$('#mem-game-selector .seg-btn').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.game === selectedGame);
    });
    $('#mem-opts-digit').classList.toggle('hidden', selectedGame !== 'digit');
    $('#mem-opts-pattern').classList.toggle('hidden', selectedGame !== 'pattern');
    $('#mem-opts-chimp').classList.toggle('hidden', selectedGame !== 'chimp');

    $$('#mem-digit-dir .chip-sm').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.dir === digitDir);
    });
    $$('#mem-digit-speed .chip-sm').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.speed === digitSpeed);
    });
    $$('#mem-pattern-mode .chip-sm').forEach((b) => {
      b.classList.toggle('is-active', b.dataset.pmode === patternMode);
    });

    const meta = GAME_META[selectedGame];
    $('#mem-game-title').textContent = meta.title;
    $('#mem-game-desc').textContent = meta.desc;
    $('#btn-mem-start').textContent = meta.startLabel;
  }

  function showPanel(panel) {
    $('#mem-setup-panel').classList.toggle('hidden', panel !== 'setup');
    $('#mem-arena-panel').classList.toggle('hidden', panel !== 'arena');
    $('#mem-summary-panel').classList.toggle('hidden', panel !== 'summary');
  }

  function render() {
    if (!initialized) init();
    renderBestTiles();
    if (!run) {
      syncSetupUI();
      showPanel('setup');
    }
  }

  function leave() {
    clearTimers();
    run = null;
  }

  function finishRun(aborted = false) {
    clearTimers();
    if (!run) return;
    const finished = run;
    run = null;

    if (aborted) {
      showPanel('setup');
      syncSetupUI();
      renderBestTiles();
      return;
    }

    audio.finish();

    let variant = 'default';
    let detail = '';
    let scoreLabel = '';
    if (finished.game === 'digit') {
      variant = finished.dir;
      scoreLabel = finished.bestReached > 0 ? `${finished.bestReached} digits` : '0 digits';
      detail = `${finished.dir === 'reverse' ? 'Reverse' : 'Forward'} · ${finished.speed}`;
    } else if (finished.game === 'pattern') {
      variant = finished.pmode;
      scoreLabel = finished.bestReached > 0 ? `${finished.bestReached} tiles` : '0 tiles';
      detail = finished.pmode === 'sequence' ? 'Sequence' : 'Cluster';
    } else {
      scoreLabel = finished.bestReached > 0 ? `${finished.bestReached} numbers` : '0 numbers';
      detail = 'Ascending order';
    }

    const xpGained = finished.clears * 12 + finished.bestReached * 4;
    const rec = storage.recordMemoryRun({
      game: finished.game,
      variant,
      score: finished.bestReached,
      xpGained,
      detail
    });

    $('#mem-sum-badge').textContent = rec.isNewBest ? 'NEW PERSONAL BEST' : `${GAME_META[finished.game].title.toUpperCase()} COMPLETE`;
    $('#mem-sum-badge').classList.toggle('is-best', rec.isNewBest);
    $('#mem-sum-score').textContent = scoreLabel;
    $('#mem-sum-clears').textContent = finished.clears;
    $('#mem-sum-xp').textContent = `+${rec.xpGained}`;
    $('#mem-sum-best').textContent = rec.best > 0 ? `${rec.best}` : '—';
    $('#mem-sum-sub').textContent = `${detail} · ${finished.clears} round${finished.clears === 1 ? '' : 's'} cleared`;

    renderBestTiles();
    showPanel('summary');
  }

  function startRun(gameOverride) {
    clearTimers();
    if (gameOverride) selectedGame = gameOverride;
    audio.start();

    run = {
      game: selectedGame,
      dir: digitDir,
      speed: digitSpeed,
      pmode: patternMode,
      lives: MAX_LIVES,
      clears: 0,
      bestReached: 0,
      level: selectedGame === 'digit' ? 4 : selectedGame === 'pattern' ? 3 : 4,
      phase: 'idle',
      sequence: [],
      expected: [],
      typed: '',
      picked: [],
      gridSize: 3,
      hiddenNumbers: false,
      nextNum: 1
    };

    showPanel('arena');
    renderLives();

    if (run.game === 'digit') {
      $('#mem-hud-title').textContent = `Digit Span · ${run.dir === 'reverse' ? 'Reverse' : 'Forward'}`;
      startDigitRound();
    } else if (run.game === 'pattern') {
      $('#mem-hud-title').textContent = `Pattern Grid · ${run.pmode === 'sequence' ? 'Sequence' : 'Cluster'}`;
      startPatternRound();
    } else {
      $('#mem-hud-title').textContent = 'Chimp Test';
      startChimpRound();
    }
  }

  /* ==================== DIGIT SPAN ==================== */
  function generateDigitSequence(len) {
    const seq = [];
    for (let i = 0; i < len; i++) {
      let d = randInt(0, 9);
      // Avoid triple repeats and immediate duplicates when possible for cleaner recall
      if (i > 0 && d === seq[i - 1]) {
        d = (d + randInt(1, 9)) % 10;
      }
      seq.push(d);
    }
    return seq;
  }

  function startDigitRound() {
    if (!run || run.game !== 'digit') return;
    clearTimers();
    run.phase = 'showing';
    run.sequence = generateDigitSequence(run.level);
    run.expected = run.dir === 'reverse' ? run.sequence.slice().reverse() : run.sequence.slice();
    run.typed = '';

    $('#mem-hud-level').textContent = `${run.level} digits`;
    renderLives();
    setStatus('Watch closely…');

    const stage = $('#mem-stage');
    stage.innerHTML = `
      <div class="mem-digit-wrap">
        <div class="mem-digit-box" id="mem-digit-box">
          <span class="mem-digit-ready">Ready</span>
        </div>
        <div class="mem-dots" id="mem-digit-dots">
          ${run.sequence.map((_, i) => `<span class="mem-dot" data-idx="${i}"></span>`).join('')}
        </div>
        <div class="mem-digit-slots hidden" id="mem-digit-slots"></div>
        <div class="mem-keypad hidden" id="mem-keypad" aria-label="Number keypad">
          <button class="key-btn" data-mkey="7">7</button>
          <button class="key-btn" data-mkey="8">8</button>
          <button class="key-btn" data-mkey="9">9</button>
          <button class="key-btn" data-mkey="4">4</button>
          <button class="key-btn" data-mkey="5">5</button>
          <button class="key-btn" data-mkey="6">6</button>
          <button class="key-btn" data-mkey="1">1</button>
          <button class="key-btn" data-mkey="2">2</button>
          <button class="key-btn" data-mkey="3">3</button>
          <button class="key-btn key-fn" data-mkey="back" aria-label="Backspace">⌫</button>
          <button class="key-btn" data-mkey="0">0</button>
          <button class="key-btn key-enter" data-mkey="enter" aria-label="Submit">↵</button>
        </div>
      </div>
    `;

    const stepMs = SPEED_MS[run.speed] || 900;
    const gapMs = Math.max(120, Math.round(stepMs * 0.22));
    const showMs = stepMs - gapMs;

    const showNext = (idx) => {
      if (!run || run.game !== 'digit' || run.phase !== 'showing') return;
      const box = $('#mem-digit-box');
      if (!box) return;

      if (idx >= run.sequence.length) {
        enterDigitRecall();
        return;
      }

      const dots = $$('#mem-digit-dots .mem-dot');
      dots.forEach((d, i) => d.classList.toggle('is-active', i === idx));
      dots.forEach((d, i) => d.classList.toggle('is-done', i < idx));

      box.innerHTML = `<span class="mem-digit-char is-pop">${run.sequence[idx]}</span>`;
      audio.tick();

      schedule(() => {
        if (!run || run.game !== 'digit' || run.phase !== 'showing') return;
        const b = $('#mem-digit-box');
        if (b) b.innerHTML = '';
        schedule(() => showNext(idx + 1), gapMs);
      }, showMs);
    };

    schedule(() => showNext(0), 550);
  }

  function enterDigitRecall() {
    if (!run || run.game !== 'digit') return;
    run.phase = 'input';
    run.typed = '';
    setStatus(
      run.dir === 'reverse'
        ? `Type all ${run.level} digits in REVERSE order`
        : `Type all ${run.level} digits in order`
    );

    $('#mem-digit-box').classList.add('hidden');
    $('#mem-digit-dots').classList.add('hidden');
    const slots = $('#mem-digit-slots');
    slots.classList.remove('hidden');
    renderDigitSlots();

    const kp = $('#mem-keypad');
    kp.classList.remove('hidden');
    $$('#mem-keypad .key-btn').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        const k = btn.dataset.mkey;
        if (k === 'back') handleDigitBackspace();
        else if (k === 'enter') submitDigitAnswer();
        else handleDigitInput(k);
      });
    });
  }

  function renderDigitSlots(reveal = false) {
    const slots = $('#mem-digit-slots');
    if (!slots || !run) return;
    const html = run.expected.map((exp, i) => {
      const ch = run.typed[i] !== undefined ? run.typed[i] : '';
      let cls = 'mem-slot';
      if (reveal) {
        cls += ch === String(exp) ? ' is-ok' : ' is-wrong';
      } else if (i === run.typed.length) {
        cls += ' is-caret';
      } else if (ch !== '') {
        cls += ' is-filled';
      }
      const display = reveal ? (ch === String(exp) ? ch : `<span class="mem-slot-exp">${exp}</span>`) : ch;
      return `<div class="${cls}">${display}</div>`;
    }).join('');
    slots.innerHTML = html;
  }

  function handleDigitInput(d) {
    if (!run || run.game !== 'digit' || run.phase !== 'input') return;
    if (run.typed.length >= run.expected.length) return;
    run.typed += d;
    audio.click();
    renderDigitSlots(false);
    if (run.typed.length === run.expected.length) {
      schedule(() => submitDigitAnswer(), 120);
    }
  }

  function handleDigitBackspace() {
    if (!run || run.game !== 'digit' || run.phase !== 'input') return;
    if (run.typed.length === 0) return;
    run.typed = run.typed.slice(0, -1);
    renderDigitSlots(false);
  }

  function submitDigitAnswer() {
    if (!run || run.game !== 'digit' || run.phase !== 'input') return;
    run.phase = 'feedback';
    const expectedStr = run.expected.join('');
    const ok = run.typed === expectedStr;
    renderDigitSlots(true);

    if (ok) {
      run.clears += 1;
      run.bestReached = Math.max(run.bestReached, run.level);
      audio.correct(run.clears);
      setStatus(`Correct! Moving to ${run.level + 1} digits…`, 'ok');
      run.level += 1;
      schedule(() => startDigitRound(), 950);
    } else {
      run.lives -= 1;
      renderLives();
      audio.wrong();
      if (run.lives <= 0) {
        setStatus(`Expected ${expectedStr} — run over`, 'wrong');
        schedule(() => finishRun(false), 1500);
      } else {
        setStatus(`Expected ${expectedStr} — ${run.lives} ${run.lives === 1 ? 'life' : 'lives'} left`, 'wrong');
        schedule(() => startDigitRound(), 1600);
      }
    }
  }

  /* ==================== PATTERN GRID ==================== */
  function patternGridSize(count) {
    if (count <= 4) return 3;
    if (count <= 8) return 4;
    return 5;
  }

  function startPatternRound() {
    if (!run || run.game !== 'pattern') return;
    clearTimers();
    const count = run.level;
    const size = patternGridSize(count);
    const totalCells = size * size;
    run.gridSize = size;
    run.picked = [];
    run.phase = 'showing';

    const indices = shuffle(Array.from({ length: totalCells }, (_, i) => i)).slice(0, count);
    run.sequence = indices;

    $('#mem-hud-level').textContent = `${count} tiles · ${size}×${size}`;
    renderLives();
    setStatus(run.pmode === 'sequence' ? 'Watch the sequence…' : 'Memorize the lit tiles…');

    const stage = $('#mem-stage');
    stage.innerHTML = `
      <div class="mem-grid mem-grid-pattern" id="mem-grid" style="--grid-size: ${size}">
        ${Array.from({ length: totalCells }, (_, i) =>
          `<button class="mem-tile" data-idx="${i}" aria-label="Tile ${i + 1}"></button>`
        ).join('')}
      </div>
    `;

    const tiles = $$('#mem-grid .mem-tile');
    tiles.forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        handlePatternPick(Number(btn.dataset.idx));
      });
    });

    if (run.pmode === 'cluster') {
      schedule(() => {
        if (!run || run.game !== 'pattern' || run.phase !== 'showing') return;
        run.sequence.forEach((i) => {
          if (tiles[i]) tiles[i].classList.add('is-lit');
        });
        audio.tick();
        const holdMs = Math.min(2000, 950 + count * 110);
        schedule(() => {
          if (!run || run.game !== 'pattern' || run.phase !== 'showing') return;
          tiles.forEach((t) => t.classList.remove('is-lit'));
          run.phase = 'input';
          setStatus(`Tap all ${count} tiles`);
        }, holdMs);
      }, 450);
    } else {
      const flashStep = (step) => {
        if (!run || run.game !== 'pattern' || run.phase !== 'showing') return;
        if (step >= run.sequence.length) {
          run.phase = 'input';
          setStatus(`Repeat the ${count}-tile sequence in order`);
          return;
        }
        const idx = run.sequence[step];
        const tile = tiles[idx];
        if (tile) {
          tile.classList.add('is-lit');
          audio.tick();
          schedule(() => {
            if (tile) tile.classList.remove('is-lit');
            schedule(() => flashStep(step + 1), 160);
          }, 480);
        }
      };
      schedule(() => flashStep(0), 500);
    }
  }

  function handlePatternPick(idx) {
    if (!run || run.game !== 'pattern' || run.phase !== 'input') return;
    if (run.picked.includes(idx)) return;
    const tiles = $$('#mem-grid .mem-tile');
    const tile = tiles[idx];
    if (!tile) return;

    if (run.pmode === 'cluster') {
      if (run.sequence.includes(idx)) {
        run.picked.push(idx);
        tile.classList.add('is-picked');
        audio.correct(run.picked.length);
        const rem = run.sequence.length - run.picked.length;
        if (rem === 0) {
          run.phase = 'feedback';
          run.clears += 1;
          run.bestReached = Math.max(run.bestReached, run.level);
          setStatus(`Cleared! Moving to ${run.level + 1} tiles…`, 'ok');
          run.level = Math.min(14, run.level + 1);
          schedule(() => startPatternRound(), 850);
        } else {
          setStatus(`${rem} left`);
        }
      } else {
        run.phase = 'feedback';
        tile.classList.add('is-wrong');
        run.sequence.forEach((i) => {
          if (!run.picked.includes(i) && tiles[i]) tiles[i].classList.add('is-missed');
        });
        run.lives -= 1;
        renderLives();
        audio.wrong();
        if (run.lives <= 0) {
          setStatus('Run over', 'wrong');
          schedule(() => finishRun(false), 1200);
        } else {
          setStatus(`Wrong tile — ${run.lives} ${run.lives === 1 ? 'life' : 'lives'} left`, 'wrong');
          schedule(() => startPatternRound(), 1200);
        }
      }
    } else {
      const expectedIdx = run.sequence[run.picked.length];
      if (idx === expectedIdx) {
        run.picked.push(idx);
        tile.classList.add('is-picked');
        tile.textContent = String(run.picked.length);
        audio.correct(run.picked.length);
        if (run.picked.length === run.sequence.length) {
          run.phase = 'feedback';
          run.clears += 1;
          run.bestReached = Math.max(run.bestReached, run.level);
          setStatus(`Perfect! Moving to ${run.level + 1} tiles…`, 'ok');
          run.level = Math.min(14, run.level + 1);
          schedule(() => startPatternRound(), 850);
        }
      } else {
        run.phase = 'feedback';
        tile.classList.add('is-wrong');
        run.sequence.forEach((cellIdx, order) => {
          const t = tiles[cellIdx];
          if (t && !run.picked.includes(cellIdx)) {
            t.classList.add('is-missed');
            t.textContent = String(order + 1);
          }
        });
        run.lives -= 1;
        renderLives();
        audio.wrong();
        if (run.lives <= 0) {
          setStatus('Run over', 'wrong');
          schedule(() => finishRun(false), 1350);
        } else {
          setStatus(`Out of order — ${run.lives} ${run.lives === 1 ? 'life' : 'lives'} left`, 'wrong');
          schedule(() => startPatternRound(), 1350);
        }
      }
    }
  }

  /* ==================== CHIMP TEST ==================== */
  function startChimpRound() {
    if (!run || run.game !== 'chimp') return;
    clearTimers();
    const cols = 5;
    const rows = 4;
    const total = cols * rows;
    const count = Math.min(16, run.level);
    run.phase = 'input';
    run.nextNum = 1;
    run.hiddenNumbers = false;

    const slots = shuffle(Array.from({ length: total }, (_, i) => i)).slice(0, count);
    const numMap = {};
    slots.forEach((cellIdx, i) => {
      numMap[cellIdx] = i + 1;
    });
    run.numMap = numMap;

    $('#mem-hud-level').textContent = `${count} numbers`;
    renderLives();
    setStatus('Tap 1 to begin — remaining numbers will hide');

    const stage = $('#mem-stage');
    stage.innerHTML = `
      <div class="mem-grid mem-grid-chimp" id="mem-grid" style="--grid-size: ${cols}">
        ${Array.from({ length: total }, (_, i) => {
          const n = numMap[i];
          if (!n) return `<div class="mem-chimp-empty" aria-hidden="true"></div>`;
          return `<button class="mem-tile mem-chimp-tile" data-idx="${i}" data-num="${n}">${n}</button>`;
        }).join('')}
      </div>
    `;

    $$('#mem-grid .mem-chimp-tile').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        handleChimpPick(Number(btn.dataset.idx), Number(btn.dataset.num), btn);
      });
    });
  }

  function handleChimpPick(idx, num, btn) {
    if (!run || run.game !== 'chimp' || run.phase !== 'input') return;
    if (btn.classList.contains('is-cleared')) return;

    if (num === run.nextNum) {
      audio.correct(run.nextNum);
      btn.classList.add('is-cleared');
      btn.classList.remove('is-concealed');
      btn.textContent = '';

      if (num === 1 && !run.hiddenNumbers) {
        run.hiddenNumbers = true;
        setStatus('Tap the rest in ascending order');
        $$('#mem-grid .mem-chimp-tile').forEach((t) => {
          if (!t.classList.contains('is-cleared')) {
            t.classList.add('is-concealed');
            t.textContent = '';
          }
        });
      }

      run.nextNum += 1;
      if (run.nextNum > Math.min(16, run.level)) {
        run.phase = 'feedback';
        run.clears += 1;
        run.bestReached = Math.max(run.bestReached, run.level);
        setStatus(`Cleared ${run.level}! Next round: ${Math.min(16, run.level + 1)} numbers…`, 'ok');
        run.level = Math.min(16, run.level + 1);
        schedule(() => startChimpRound(), 750);
      }
    } else {
      run.phase = 'feedback';
      audio.wrong();
      btn.classList.remove('is-concealed');
      btn.classList.add('is-wrong');
      btn.textContent = String(num);
      $$('#mem-grid .mem-chimp-tile').forEach((t) => {
        if (!t.classList.contains('is-cleared')) {
          t.classList.remove('is-concealed');
          t.textContent = t.dataset.num;
          if (Number(t.dataset.num) === run.nextNum) t.classList.add('is-missed');
        }
      });
      run.lives -= 1;
      renderLives();
      if (run.lives <= 0) {
        setStatus(`Missed ${run.nextNum} — run over`, 'wrong');
        schedule(() => finishRun(false), 1300);
      } else {
        setStatus(`Expected ${run.nextNum} — ${run.lives} ${run.lives === 1 ? 'life' : 'lives'} left`, 'wrong');
        schedule(() => startChimpRound(), 1300);
      }
    }
  }

  /* ==================== INIT & EVENTS ==================== */
  function init() {
    if (initialized) return;
    initialized = true;

    $$('#mem-game-selector .seg-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedGame = btn.dataset.game;
        audio.click();
        syncSetupUI();
      });
    });

    $$('#mem-digit-dir .chip-sm').forEach((btn) => {
      btn.addEventListener('click', () => {
        digitDir = btn.dataset.dir;
        audio.click();
        syncSetupUI();
      });
    });

    $$('#mem-digit-speed .chip-sm').forEach((btn) => {
      btn.addEventListener('click', () => {
        digitSpeed = btn.dataset.speed;
        audio.click();
        syncSetupUI();
      });
    });

    $$('#mem-pattern-mode .chip-sm').forEach((btn) => {
      btn.addEventListener('click', () => {
        patternMode = btn.dataset.pmode;
        audio.click();
        syncSetupUI();
      });
    });

    $('#btn-mem-start').addEventListener('click', () => startRun());
    $('#btn-mem-stop').addEventListener('click', () => finishRun(true));
    $('#btn-mem-again').addEventListener('click', () => startRun(selectedGame));
    $('#btn-mem-back').addEventListener('click', () => {
      showPanel('setup');
      syncSetupUI();
      renderBestTiles();
    });

    document.addEventListener('keydown', (e) => {
      if (!run) return;
      if (!$('#view-memory').classList.contains('is-active')) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        finishRun(true);
        return;
      }
      if (run.game === 'digit' && run.phase === 'input') {
        if (e.key >= '0' && e.key <= '9') {
          e.preventDefault();
          handleDigitInput(e.key);
        } else if (e.key === 'Backspace') {
          e.preventDefault();
          handleDigitBackspace();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          submitDigitAnswer();
        }
      }
    });
  }

  N.memory = {
    render,
    leave,
    startRun
  };
})(window.Numera);
