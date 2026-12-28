/* =========================================================
   Lightweight Pure-SVG Charts (Zero dependencies, offline-ready)
   ========================================================= */

window.AppCharts = (function () {
  const S = window.AppState;

  function renderDonut(segments, centerLabel) {
    const clean = segments.filter((s) => s.value > 0);
    const total = clean.reduce((acc, s) => acc + s.value, 0);

    if (total <= 0) {
      return '<div class="empty-state" style="padding:14px;">Δεν υπάρχουν ακόμα δεδομένα κόστους για γράφημα.</div>';
    }

    const size = 156;
    const strokeWidth = 24;
    const radius = (size - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;

    const circles = clean.map((seg) => {
      const pct = seg.value / total;
      const dash = pct * circumference;
      const circle = `
        <circle
          cx="${size / 2}"
          cy="${size / 2}"
          r="${radius}"
          fill="transparent"
          stroke="${seg.color}"
          stroke-width="${strokeWidth}"
          stroke-dasharray="${dash.toFixed(2)} ${(circumference - dash).toFixed(2)}"
          stroke-dashoffset="${(-offset).toFixed(2)}"
          transform="rotate(-90 ${size / 2} ${size / 2})"
        />
      `;
      offset += dash;
      return circle;
    }).join('');

    const legend = clean.map((seg) => {
      const pct = Math.round((seg.value / total) * 100);
      return `
        <div class="legend-item">
          <div class="legend-left">
            <span class="legend-dot" style="background:${seg.color};"></span>
            <span>${S.escapeHtml(seg.label)}</span>
          </div>
          <strong>${S.formatMoney(seg.value)} <span style="color:var(--ink-muted); font-weight:500;">(${pct}%)</span></strong>
        </div>
      `;
    }).join('');

    return `
      <div class="donut-wrap">
        <div style="position:relative; width:${size}px; height:${size}px; flex-shrink:0;">
          <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
            <circle cx="${size / 2}" cy="${size / 2}" r="${radius}" fill="transparent" stroke="#e2e8f0" stroke-width="${strokeWidth}" />
            ${circles}
          </svg>
          <div style="position:absolute; inset:0; display:flex; flex-direction:column; align-items:center; justify-content:center; text-align:center; pointer-events:none;">
            <span style="font-size:0.7rem; color:var(--ink-muted); font-weight:600;">${S.escapeHtml(centerLabel || 'Σύνολο')}</span>
            <strong style="font-size:0.95rem;">${S.formatMoney(total)}</strong>
          </div>
        </div>
        <div class="donut-legend">${legend}</div>
      </div>
    `;
  }

  function renderHorizontalBars(items) {
    if (!items || !items.length) {
      return '<div class="empty-state" style="padding:14px;">Δεν υπάρχουν δεδομένα για εμφάνιση.</div>';
    }
    const maxVal = Math.max(...items.map((i) => i.value), 1);
    return `
      <div class="chart-row">
        ${items.map((item) => {
          const pct = Math.max(2, Math.round((item.value / maxVal) * 100));
          return `
            <div class="bar-item">
              <div class="bar-head">
                <span>${S.escapeHtml(item.label)}</span>
                <span>${S.escapeHtml(item.displayValue || S.formatMoney(item.value))}</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${pct}%; background:${item.color || '#2563eb'};"></div>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  return {
    renderDonut,
    renderHorizontalBars
  };
})();
