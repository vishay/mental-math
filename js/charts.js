/* Numera — Lightweight Inline SVG Charts */
window.Numera = window.Numera || {};

(function (N) {
  function esc(str) {
    return String(str).replace(/[&<>"']/g, (m) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[m]));
  }

  // Per-question response time bar chart for Session Summary
  function renderResponseBars(history) {
    if (!history || history.length === 0) {
      return '<div class="chart-empty">No responses recorded yet.</div>';
    }
    const width = 640;
    const height = 148;
    const padL = 36;
    const padR = 12;
    const padT = 16;
    const padB = 24;
    const innerW = width - padL - padR;
    const innerH = height - padT - padB;

    const maxMs = Math.max(2000, ...history.map((h) => h.ms || 0));
    const avgMs = history.reduce((a, b) => a + (b.ms || 0), 0) / history.length;
    const n = history.length;
    const gap = Math.min(4, Math.max(1, Math.floor(innerW / (n * 5))));
    const barW = Math.max(4, (innerW - gap * (n - 1)) / n);

    const avgY = padT + innerH - Math.min(1, avgMs / maxMs) * innerH;
    const maxSec = (maxMs / 1000).toFixed(1) + 's';
    const avgSec = (avgMs / 1000).toFixed(1) + 's';

    let bars = '';
    history.forEach((h, i) => {
      const ratio = Math.min(1, Math.max(0.06, (h.ms || 0) / maxMs));
      const bh = ratio * innerH;
      const x = padL + i * (barW + gap);
      const y = padT + innerH - bh;
      const cls = !h.correct
        ? 'bar-miss'
        : h.ms <= avgMs * 0.85
          ? 'bar-fast'
          : h.ms >= avgMs * 1.4
            ? 'bar-slow'
            : 'bar-ok';
      const title = `#${i + 1} ${h.display} = ${h.answer} · ${(h.ms / 1000).toFixed(2)}s · ${h.correct ? 'Correct' : 'Missed'}`;
      bars += `<rect class="chart-bar ${cls}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${bh.toFixed(1)}" rx="${Math.min(4, barW / 2)}"><title>${esc(title)}</title></rect>`;
    });

    return `
      <svg class="svg-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Response times per question">
        <line class="chart-grid" x1="${padL}" y1="${padT}" x2="${width - padR}" y2="${padT}" />
        <line class="chart-grid" x1="${padL}" y1="${padT + innerH}" x2="${width - padR}" y2="${padT + innerH}" />
        <text class="chart-axis" x="${padL - 6}" y="${padT + 4}" text-anchor="end">${maxSec}</text>
        <text class="chart-axis" x="${padL - 6}" y="${padT + innerH + 4}" text-anchor="end">0s</text>
        ${bars}
        <line class="chart-avg" x1="${padL}" y1="${avgY.toFixed(1)}" x2="${width - padR}" y2="${avgY.toFixed(1)}" />
        <text class="chart-avg-label" x="${width - padR}" y="${Math.max(11, avgY - 4).toFixed(1)}" text-anchor="end">avg ${avgSec}</text>
        <text class="chart-axis" x="${padL}" y="${height - 5}">Q1</text>
        <text class="chart-axis" x="${width - padR}" y="${height - 5}" text-anchor="end">Q${n}</text>
      </svg>
    `;
  }

  // Session trend line/area chart for Progress View
  function renderTrendChart(sessions, metric = 'ppm') {
    const data = (sessions || []).slice(0, 20).reverse();
    if (data.length < 2) {
      return '<div class="chart-empty">Complete at least 2 sessions to unlock your trend curve.</div>';
    }

    const width = 640;
    const height = 180;
    const padL = 42;
    const padR = 16;
    const padT = 18;
    const padB = 28;
    const innerW = width - padL - padR;
    const innerH = height - padT - padB;

    const vals = data.map((s) => (metric === 'accuracy' ? s.accuracy : s.ppm));
    const rawMax = Math.max(...vals);
    const maxVal = metric === 'accuracy' ? 100 : Math.max(10, Math.ceil(rawMax / 5) * 5);
    const minVal = metric === 'accuracy' ? Math.max(0, Math.floor((Math.min(...vals) - 10) / 10) * 10) : 0;
    const span = Math.max(1, maxVal - minVal);

    const pts = data.map((s, i) => {
      const v = vals[i];
      const x = padL + (i / (data.length - 1)) * innerW;
      const y = padT + innerH - ((v - minVal) / span) * innerH;
      return { x, y, v, s };
    });

    const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const areaD = `${lineD} L${pts[pts.length - 1].x.toFixed(1)},${(padT + innerH).toFixed(1)} L${pts[0].x.toFixed(1)},${(padT + innerH).toFixed(1)} Z`;

    const midVal = Math.round((maxVal + minVal) / 2);
    const unit = metric === 'accuracy' ? '%' : '/m';

    const dots = pts.map((p) => {
      const label = `${p.s.date} · ${p.s.mode} · ${p.v}${unit}`;
      return `<circle class="trend-dot" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="3.5"><title>${esc(label)}</title></circle>`;
    }).join('');

    return `
      <svg class="svg-chart" viewBox="0 0 ${width} ${height}" role="img" aria-label="Session trend">
        <defs>
          <linearGradient id="numeraAreaGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.22" />
            <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.01" />
          </linearGradient>
        </defs>
        <line class="chart-grid" x1="${padL}" y1="${padT}" x2="${width - padR}" y2="${padT}" />
        <line class="chart-grid" x1="${padL}" y1="${padT + innerH / 2}" x2="${width - padR}" y2="${padT + innerH / 2}" />
        <line class="chart-grid" x1="${padL}" y1="${padT + innerH}" x2="${width - padR}" y2="${padT + innerH}" />
        <text class="chart-axis" x="${padL - 8}" y="${padT + 4}" text-anchor="end">${maxVal}${unit}</text>
        <text class="chart-axis" x="${padL - 8}" y="${padT + innerH / 2 + 4}" text-anchor="end">${midVal}${unit}</text>
        <text class="chart-axis" x="${padL - 8}" y="${padT + innerH + 4}" text-anchor="end">${minVal}${unit}</text>
        <path class="trend-area" d="${areaD}" fill="url(#numeraAreaGrad)" />
        <path class="trend-line" d="${lineD}" />
        ${dots}
        <text class="chart-axis" x="${padL}" y="${height - 8}">Earlier</text>
        <text class="chart-axis" x="${width - padR}" y="${height - 8}" text-anchor="end">Latest</text>
      </svg>
    `;
  }

  // Last 28 days activity grid
  function renderActivityHeatmap(dailyLog) {
    const today = new Date();
    const cells = [];
    for (let i = 27; i >= 0; i--) {
      const dt = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      const key = N.storage.localDateKey(dt);
      const entry = dailyLog[key];
      const solved = entry ? (entry.solved || 0) : 0;
      const memRuns = entry ? (entry.memoryRuns || 0) : 0;
      const score = solved + memRuns * 10;
      let level = 0;
      if (score >= 80) level = 4;
      else if (score >= 40) level = 3;
      else if (score >= 15) level = 2;
      else if (score >= 1) level = 1;
      const parts = [];
      if (solved > 0 || memRuns === 0) parts.push(`${solved} solved`);
      if (memRuns > 0) parts.push(`${memRuns} memory`);
      const label = `${dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}: ${parts.join(', ')}`;
      cells.push(`<span class="heat-cell lvl-${level}" title="${esc(label)}" aria-label="${esc(label)}"></span>`);
    }
    return `<div class="heat-grid">${cells.join('')}</div>`;
  }

  N.charts = {
    renderResponseBars,
    renderTrendChart,
    renderActivityHeatmap
  };
})(window.Numera);
