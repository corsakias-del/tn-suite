/* =========================================================
   Tab: «Geek Info»
   Extreme micro-details: commute km, fuel consumption, service wear,
   daily coffees, project materials cost in Extreme Profit,
   Material Category charts, Switches/Sockets breakdown,
   Switches vs Lighting comparison & A4 Print Report
   ========================================================= */

window.RenderMicroscope = (function () {
  const S = window.AppState;

  const CAT_COLORS = ['#2563eb', '#f59e0b', '#10b981', '#7c3aed', '#e11d48', '#0891b2', '#ea580c', '#64748b'];
  const LIGHTING_RE = /φωτ|σποτ|spot|led|απλικ|πλαφον|προβολ|λαμπ|ταινι|exit|κρεμαστ|κρυφ|ντουι/i;
  const SOCKET_RE = /πριζ|σουκο|schuko/i;
  const SWITCH_RE = /διακοπτ|dimmer|μπουτον|αλερετουρ/i;

  function computeSwitchLightingAnalytics(project) {
    const m = Object.assign(S.createEmptyMicroscope(), (project && project.microscope) || {});
    const RS = window.RenderSockets;
    let switchesCount = 0;
    let switchCircuits = 0;
    let socketsCount = 0;
    let netTelCount = 0;
    let tvCount = 0;
    let miscSwitchgearCount = 0;
    let framesCount = 0;
    let frameSlots = 0;
    let totalMechanisms = 0;
    let lightingFromSockets = 0;
    let lightingFromMaterials = 0;
    const lightingBreakdown = [];
    const topSocketItems = [];

    if (RS && project && project.socketSheets && Array.isArray(project.socketSheets.sheets) && project.socketSheets.sheets.length > 0) {
      const agg = RS.computeProjectAggregate(project.socketSheets);
      const st = agg.stdTotals || {};
      totalMechanisms = agg.totalMechanisms || 0;
      frameSlots = agg.totalFrameSlots || 0;

      const swSimple = st.sw_simple || 0;
      const swDouble = st.sw_double || 0;
      const swAlerEnd = st.sw_aler_end || 0;
      const swAlerMid = st.sw_aler_mid || 0;
      const swAlerDbl = st.sw_aler_dbl || 0;
      switchesCount = swSimple + swDouble + swAlerEnd + swAlerMid + swAlerDbl;
      switchCircuits = swSimple + (swDouble * 2) + swAlerEnd + swAlerMid + (swAlerDbl * 2) + (st.misc_push || 0);

      socketsCount = (st.sk_schuko || 0) + (st.sk_schuko_lid || 0);
      netTelCount = (st.net_single || 0) + (st.net_double || 0) + (st.tel_single || 0);
      tvCount = (st.tv_simple || 0) + (st.tv_term || 0) + (st.tv_pass || 0);
      miscSwitchgearCount = (st.misc_bell || 0) + (st.misc_shutter || 0) + (st.misc_awning || 0) + (st.misc_push || 0);
      framesCount = (st.fr_1 || 0) + (st.fr_2h || 0) + (st.fr_2v || 0) + (st.fr_3h || 0) + (st.fr_3v || 0) + (st.fr_4h || 0) + (st.fr_4v || 0);

      // Standard non-zero top items (excluding frames for mechanism detail list)
      (RS.STANDARD_GROUPS || []).forEach((g) => {
        if (g.isFrame) return;
        g.items.forEach((it) => {
          const v = st[it.key] || 0;
          if (v > 0) topSocketItems.push({ label: it.label, qty: v, group: g.title });
        });
      });

      // Custom items: classify lighting vs extra sockets vs extra switches vs other switchgear
      (agg.customList || []).forEach((ci) => {
        const lbl = (ci.label || '').trim();
        const qty = Number(ci.total) || 0;
        if (!lbl || qty <= 0) return;
        if (LIGHTING_RE.test(lbl)) {
          lightingFromSockets += qty;
          lightingBreakdown.push({ label: lbl, qty });
        } else if (SOCKET_RE.test(lbl)) {
          socketsCount += qty;
          topSocketItems.push({ label: lbl, qty, group: 'ΠΡΙΖΕΣ' });
        } else if (SWITCH_RE.test(lbl)) {
          switchesCount += qty;
          switchCircuits += qty;
          topSocketItems.push({ label: lbl, qty, group: 'ΔΙΑΚΟΠΤΕΣ' });
        } else {
          miscSwitchgearCount += qty;
          topSocketItems.push({ label: lbl, qty, group: 'ΕΠΙΠΛΕΟΝ' });
        }
      });
    }

    // Also scan project materials for lighting fixtures (pcs only, skip cable/strip meters)
    (project && project.materials || []).forEach((mat) => {
      const q = Number(mat.qty) || 0;
      if (!(q > 0)) return;
      const unit = String(mat.unit || '').toUpperCase();
      if (unit === 'ΜΕΤ' || unit === 'M' || unit === 'Μ') return;
      const desc = String(mat.description || '');
      if (/ραγολυχν|ενδεικτ|πινακ/i.test(desc)) return; // Skip DIN-rail panel indicator LEDs
      const cat = S.resolveMaterialCategory ? S.resolveMaterialCategory(mat) : '';
      if (cat.includes('Φωτισμ') || LIGHTING_RE.test(desc)) {
        lightingFromMaterials += q;
        lightingBreakdown.push({ label: desc, qty: q });
      }
    });

    const manualLighting = Math.max(0, Number(m.manualLightingCount) || 0);
    const totalLighting = lightingFromSockets + lightingFromMaterials + manualLighting;

    const switchgearBars = [
      { label: 'Πρίζες Σούκο / Ισχύος', value: socketsCount, displayValue: `${socketsCount} τεμ.`, color: '#2563eb' },
      { label: 'Διακόπτες Φωτισμού', value: switchesCount, displayValue: `${switchesCount} τεμ.`, color: '#f59e0b' },
      { label: 'Πλαίσια (όλα τα μεγέθη)', value: framesCount, displayValue: `${framesCount} τεμ. (${frameSlots} θέσεις)`, color: '#7c3aed' },
      { label: 'Δίκτυο (UTP) & Τηλέφωνο', value: netTelCount, displayValue: `${netTelCount} τεμ.`, color: '#0891b2' },
      { label: 'Τηλεόραση (TV-SAT)', value: tvCount, displayValue: `${tvCount} τεμ.`, color: '#10b981' },
      { label: 'Λοιπό Διακοπτικό (Παντζούρια / Τέντες / Μπουτόν / Άλλα)', value: miscSwitchgearCount, displayValue: `${miscSwitchgearCount} τεμ.`, color: '#e11d48' }
    ].filter((b) => b.value > 0);

    const compareBars = [
      { label: 'Διακόπτες (μηχανισμοί)', value: switchesCount, displayValue: `${switchesCount} τεμ.`, color: '#f59e0b' },
      { label: 'Πλήκτρα / Γραμμές Διακοπτών', value: switchCircuits, displayValue: `${switchCircuits} γραμμές`, color: '#ea580c' },
      { label: 'Φωτιστικά / Σημεία Φωτισμού', value: totalLighting, displayValue: `${totalLighting} τεμ.`, color: '#10b981' }
    ];

    const lightsPerSwitch = switchesCount > 0 ? (totalLighting / switchesCount) : 0;

    return {
      switchesCount,
      switchCircuits,
      socketsCount,
      netTelCount,
      tvCount,
      miscSwitchgearCount,
      framesCount,
      frameSlots,
      totalMechanisms,
      lightingFromSockets,
      lightingFromMaterials,
      manualLighting,
      totalLighting,
      lightsPerSwitch,
      lightingBreakdown,
      topSocketItems: topSocketItems.sort((a, b) => b.qty - a.qty).slice(0, 8),
      switchgearBars,
      compareBars
    };
  }

  function render(container, project) {
    if (!project.microscope) {
      project.microscope = S.createEmptyMicroscope();
    }
    const m = project.microscope;
    const stats = S.computeProjectStats(project);
    const ms = stats.microscope;
    const swStats = computeSwitchLightingAnalytics(project);

    const costSegments = [
      { label: `Υλικά Έργου (${ms.materialsPriceMode === 'gross' ? 'Με ΦΠΑ' : 'Καθαρή'})`, value: ms.materialsCostForExtreme, color: '#0891b2' },
      { label: 'Καταχωρημένα Έξοδα (Ποσά)', value: stats.totalExpenses, color: '#e11d48' },
      { label: 'Αμοιβές Βοηθών', value: stats.totalHelperCost, color: '#2563eb' },
      { label: 'Καύσιμα Μετακίνησης (Υπολ.)', value: ms.commuteFuelCost, color: '#f59e0b' },
      { label: 'Φθορά Σέρβις Οχήματος', value: ms.vehicleWearCost, color: '#7c3aed' },
      { label: 'Καφέδες & Μικροέξοδα', value: ms.coffeesCost + ms.customExtrasCost, color: '#10b981' }
    ];

    const helperBars = stats.helperStats.map((h) => ({
      label: `${h.name} (${h.days} ${h.days === 1 ? 'ημέρα' : 'ημέρες'})`,
      value: h.totalPaid,
      displayValue: S.formatMoney(h.totalPaid),
      color: '#059669'
    }));

    // Daily net earnings for the owner (Ακραίο Καθαρό Κέρδος / Ημέρες Εργασίας)
    const myDailyWage = stats.workDays > 0 ? ms.extremeNetProfit / stats.workDays : 0;

    // Income vs Materials vs Official Expenses vs Hidden vs Net comparison bars
    const summaryBars = [
      { label: 'Συνολικά Έσοδα', value: stats.totalIncome, displayValue: S.formatMoney(stats.totalIncome), color: '#059669' },
      {
        label: ms.includeMaterialsInExtreme
          ? `Υλικά Έργου (${ms.materialsPriceMode === 'gross' ? 'Με ΦΠΑ' : 'Καθαρά'})`
          : 'Υλικά Έργου (Εξαιρούνται — Άνευ Υλικών)',
        value: ms.materialsCostForExtreme,
        displayValue: S.formatMoney(ms.materialsCostForExtreme),
        color: '#0891b2'
      },
      { label: 'Καταχωρημένα Έξοδα + Βοηθοί', value: stats.totalAllExpenses, displayValue: S.formatMoney(stats.totalAllExpenses), color: '#e11d48' },
      { label: 'Κρυφά Μικροέξοδα (km/φθορά/καφέδες)', value: ms.totalMicroscopeHiddenCost, displayValue: S.formatMoney(ms.totalMicroscopeHiddenCost), color: '#f59e0b' },
      { label: 'Ακραίο Καθαρό στο Χέρι', value: Math.max(0, ms.extremeNetProfit), displayValue: S.formatMoney(ms.extremeNetProfit), color: ms.extremeNetProfit >= 0 ? '#2563eb' : '#e11d48' }
    ];

    // Material Categories Donut & Bars
    const catList = ms.materialsByCategory || [];
    const catTotalNet = catList.reduce((acc, c) => acc + c.netTotal, 0);
    const catDonutSegments = catList.map((c, idx) => ({
      label: c.category,
      value: c.netTotal,
      color: CAT_COLORS[idx % CAT_COLORS.length]
    }));
    const catBars = catList.map((c, idx) => {
      const pct = catTotalNet > 0 ? ((c.netTotal / catTotalNet) * 100).toFixed(1) : '0.0';
      return {
        label: `${c.category} (${c.itemCount} είδη)`,
        value: c.netTotal,
        displayValue: `${S.formatMoney(c.netTotal)} (${pct}%)`,
        color: CAT_COLORS[idx % CAT_COLORS.length]
      };
    });

    // Work Task Distribution (which of the 14 diary tasks took the most days!)
    const taskCounts = {};
    Object.values(project.diaryDays || {}).forEach((d) => {
      (d.tasks || []).forEach((t) => {
        taskCounts[t] = (taskCounts[t] || 0) + 1;
      });
    });
    const taskBars = Object.entries(taskCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, cnt]) => ({
        label: name,
        value: cnt,
        displayValue: `${cnt} ${cnt === 1 ? 'ημέρα' : 'ημέρες'}`,
        color: '#7c3aed'
      }));

    container.innerHTML = `
      <!-- Extreme KPI Summary -->
      <div class="card card-highlight-amber" style="margin-bottom:14px;">
        <div class="card-header" style="margin-bottom:10px; display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:10px;">
          <div>
            <h2 class="card-title">🤓 Geek Info Έργου</h2>
            <p class="card-subtitle">Για να το πάμε στα άκρα: υλικά, κατηγορίες, διακοπτικό, χιλιόμετρα, φθορά σέρβις, καφές &amp; βοηθοί (βάσει <strong>${stats.workDays}</strong> ημερών εργασίας)</p>
          </div>
          <button type="button" id="btn-print-geek" class="btn btn-primary btn-sm">🖨️ Εκτύπωση Geek Info (A4)</button>
        </div>

        <div class="grid-4">
          <div class="kpi-card">
            <div class="kpi-label">Σύνολο Χιλιομέτρων</div>
            <div class="kpi-value">${ms.totalRoundTripKm.toLocaleString('el-GR')} km</div>
            <div class="kpi-sub">${m.distanceKm || 0} km × 2 × ${stats.workDays} μέρες</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-label">Μετακίνηση + Φθορά</div>
            <div class="kpi-value text-amber">${S.formatMoney(ms.commuteFuelCost + ms.vehicleWearCost)}</div>
            <div class="kpi-sub">Καύσιμο: ${S.formatMoney(ms.commuteFuelCost)} • Φθορά: ${S.formatMoney(ms.vehicleWearCost)}</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-label">Καφέδες &amp; Μικροέξοδα</div>
            <div class="kpi-value text-primary">${S.formatMoney(ms.coffeesCost + ms.customExtrasCost)}</div>
            <div class="kpi-sub">${ms.totalCoffees} καφέδες (${S.formatMoney(ms.coffeesCost)})</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-label">Ακραίο Καθαρό Κέρδος</div>
            <div class="kpi-value ${ms.extremeNetProfit >= 0 ? 'text-emerald' : 'text-rose'}">${S.formatMoney(ms.extremeNetProfit)}</div>
            <div class="kpi-sub">
              ${ms.includeMaterialsInExtreme && ms.materialsCostForExtreme > 0
                ? `Έχουν αφαιρεθεί υλικά: −${S.formatMoney(ms.materialsCostForExtreme)}${ms.totalMicroscopeHiddenCost > 0 ? ` &amp; κρυφά: −${S.formatMoney(ms.totalMicroscopeHiddenCost)}` : ''}<br/>`
                : (ms.totalMicroscopeHiddenCost > 0 ? `Έχουν αφαιρεθεί κρυφά: −${S.formatMoney(ms.totalMicroscopeHiddenCost)}<br/>` : '')}
              ${stats.workDays > 0 ? `<strong>Δικό σου ημερομίσθιο (μετά όλα τα έξοδα): ${S.formatMoney(myDailyWage)}/ημ.</strong>` : `Μετά από ${S.formatMoney(ms.totalMicroscopeHiddenCost)} κρυφά έξοδα`}
            </div>
          </div>
        </div>

        <!-- 4 New Extreme Metrics Row -->
        <div class="grid-4" style="margin-top:10px;">
          <div class="kpi-card">
            <div class="kpi-label">⏱️ Χαμένος Χρόνος στο Τιμόνι</div>
            <div class="kpi-value text-amber">${ms.totalDrivingHours.toFixed(1)} ώρες</div>
            <div class="kpi-sub">${m.commuteMinutesOneWay || 0} λεπτά × 2 × ${stats.workDays} ημ. (~${ms.drivingWorkDays.toFixed(1)} εργάσιμες)</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-label">⚡ Πραγματικό Ωρομίσθιό σου</div>
            <div class="kpi-value ${ms.realHourlyWage >= 0 ? 'text-emerald' : 'text-rose'}">${S.formatMoney(ms.realHourlyWage)}/ώρα</div>
            <div class="kpi-sub">Σε ${ms.totalHoursInvested.toFixed(1)} σύνολο ωρών (εργασία + οδήγηση)</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-label">📊 Υλικά (Έδρα vs Έσοδα)</div>
            <div class="kpi-value text-primary">${ms.materialsVsRevenuePct.toFixed(1)}%</div>
            <div class="kpi-sub">Από Έδρα: <strong>${S.formatMoney(ms.materialsEdraNet)}</strong> (${ms.edraVsRevenuePct.toFixed(1)}%) • Σύνολο: ${S.formatMoney(ms.materialsTotalNet)}</div>
          </div>

          <div class="kpi-card">
            <div class="kpi-label">☕ Δείκτης Καφέδων &amp; Κρυφών</div>
            <div class="kpi-value text-rose">${ms.hiddenVsProfitPct.toFixed(1)}%</div>
            <div class="kpi-sub">Καφέδες/μικροέξοδα: ${ms.coffeesAndExtrasPct.toFixed(1)}% του καθ. κέρδους</div>
          </div>
        </div>
      </div>

      <!-- NEW: Material Categories Chart + Switches/Sockets & Switches vs Lighting -->
      <div class="grid-2" style="margin-bottom:14px;">
        <section class="card">
          <h3 class="card-title" style="margin-bottom:4px;">📦 Κατηγορίες Υλικών που Χρησιμοποιήθηκαν</h3>
          <p class="card-subtitle" style="margin-bottom:12px;">Κόστος (καθαρή αξία) &amp; ποσοστό ανά κατηγορία υλικού από την καρτέλα Υλικά</p>
          ${catList.length === 0 ? '<div class="empty-state" style="padding:14px;">Δεν υπάρχουν καταχωρημένα υλικά στο έργο.</div>' : `
            ${window.AppCharts.renderDonut(catDonutSegments, 'Υλικά (Καθ.)')}
            <div style="margin-top:14px;">
              ${window.AppCharts.renderHorizontalBars(catBars)}
            </div>
          `}
        </section>

        <section class="card">
          <h3 class="card-title" style="margin-bottom:4px;">🔌 Πρίζες, Διακόπτες &amp; Λοιπό Διακοπτικό Υλικό</h3>
          <p class="card-subtitle" style="margin-bottom:12px;">
            Σύνολο από καρτέλα «Πρίζες-Διακ.»: <strong>${swStats.totalMechanisms}</strong> μηχανισμοί • <strong>${swStats.framesCount}</strong> πλαίσια (${swStats.frameSlots} θέσεις)
          </p>
          ${swStats.switchgearBars.length === 0
            ? '<div class="empty-state" style="padding:14px;">Δεν υπάρχουν καταχωρημένες ποσότητες στην καρτέλα «Πρίζες-Διακ.».</div>'
            : window.AppCharts.renderHorizontalBars(swStats.switchgearBars)}

          <hr style="border:none; border-top:1px solid var(--border); margin:14px 0 12px;" />

          <h3 class="card-title" style="margin-bottom:4px;">💡 Συγκριτικό: Διακόπτες vs Φωτιστικά</h3>
          <p class="card-subtitle" style="margin-bottom:10px;">
            ${swStats.switchesCount > 0 && swStats.totalLighting > 0
              ? `Αναλογία: <strong>${swStats.lightsPerSwitch.toFixed(2)} φωτιστικά / διακόπτη</strong>`
              : 'Αυτόματος υπολογισμός από «Πρίζες-Διακ.», «Υλικά (Φωτισμός)» &amp; προαιρετικό πλήθος φωτιστικών'}
          </p>
          ${window.AppCharts.renderHorizontalBars(swStats.compareBars)}

          <div style="margin-top:10px; padding:8px 10px; border-radius:8px; background:var(--surface-alt); display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px; font-size:0.8rem;">
            <span>Επιπλέον φωτιστικά (αν τα έφερε ο πελάτης):</span>
            <div style="display:flex; align-items:center; gap:6px;">
              <input id="ms-manual-lights" type="number" step="1" min="0" class="form-input" style="width:76px; padding:4px 8px; font-size:0.84rem;" value="${m.manualLightingCount || 0}" />
              <button type="button" id="ms-save-lights-btn" class="btn btn-outline btn-xs">ΟΚ</button>
            </div>
          </div>
          ${swStats.lightingBreakdown.length > 0 ? `
            <div style="margin-top:8px; font-size:0.76rem; color:var(--ink-muted);">
              Εντοπισμένα φωτιστικά: ${swStats.lightingBreakdown.slice(0, 6).map((x) => `${S.escapeHtml(x.label)} (${x.qty})`).join(' · ')}
            </div>
          ` : ''}
        </section>
      </div>

      <div class="grid-2">
        <!-- Commute, Vehicle Wear & Materials Toggle Calculator -->
        <section class="card">
          <h3 class="card-title" style="margin-bottom:10px;">⚙️ Υπολογισμός Υλικών στο «Ακραίο Κέρδος»</h3>
          <div style="background:var(--surface-alt); border:1px solid var(--border); border-radius:10px; padding:10px 12px; margin-bottom:14px;">
            <label style="display:flex; align-items:center; gap:8px; font-size:0.85rem; font-weight:700; cursor:pointer; margin-bottom:8px;">
              <input id="ms-inc-mats" type="checkbox" ${ms.includeMaterialsInExtreme ? 'checked' : ''} style="width:16px; height:16px;" />
              Να αφαιρείται το κόστος Υλικών (καρτέλα Υλικά) από το Ακραίο Καθαρό Κέρδος
            </label>
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; font-size:0.8rem;">
              <span>Αποτίμηση υλικών:</span>
              <select id="ms-mats-mode" class="form-select" style="width:auto; padding:4px 8px; font-size:0.82rem;" ${!ms.includeMaterialsInExtreme ? 'disabled' : ''}>
                <option value="net" ${ms.materialsPriceMode === 'net' ? 'selected' : ''}>Καθαρή αξία άνευ ΦΠΑ (${S.formatMoney(ms.materialsTotalNet)})</option>
                <option value="gross" ${ms.materialsPriceMode === 'gross' ? 'selected' : ''}>Με ΦΠΑ 24% (${S.formatMoney(ms.materialsTotalGross)})</option>
              </select>
            </div>
          </div>

          <h3 class="card-title" style="margin-bottom:12px;">🚗 Μετακινήσεις &amp; Αναλογία Φθοράς</h3>
          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="ms-dist">Απόσταση από Έδρα (km, απλή διαδρομή)</label>
              <input id="ms-dist" type="number" step="0.5" min="0" class="form-input" value="${m.distanceKm}" />
            </div>
            <div class="form-row">
              <label class="form-label" for="ms-drive-min">Χρόνος Διαδρομής (λεπτά, απλή)</label>
              <input id="ms-drive-min" type="number" step="5" min="0" class="form-input" value="${m.commuteMinutesOneWay != null ? m.commuteMinutesOneWay : 20}" />
            </div>
            <div class="form-row">
              <label class="form-label" for="ms-work-hrs">Ώρες Εργασίας / Ημέρα</label>
              <input id="ms-work-hrs" type="number" step="0.5" min="1" class="form-input" value="${m.workHoursPerDay != null ? m.workHoursPerDay : 8}" />
            </div>
            <div class="form-row">
              <label class="form-label" for="ms-cons">Κατανάλωση Οχήματος (L / 100 km)</label>
              <input id="ms-cons" type="number" step="0.1" min="0" class="form-input" value="${m.fuelConsumptionPer100}" />
            </div>
            <div class="form-row">
              <label class="form-label" for="ms-fuel">Τιμή Καυσίμου (€ / L)</label>
              <input id="ms-fuel" type="number" step="0.01" min="0" class="form-input" value="${m.fuelPricePerLiter}" />
            </div>
            <div class="form-row">
              <label class="form-label" for="ms-serv-cost">Κόστος Σέρβις (€)</label>
              <input id="ms-serv-cost" type="number" step="1" min="0" class="form-input" value="${m.serviceCost}" />
            </div>
            <div class="form-row">
              <label class="form-label" for="ms-serv-km">Περίοδος Σέρβις (κάθε km)</label>
              <input id="ms-serv-km" type="number" step="500" min="0" class="form-input" value="${m.serviceIntervalKm}" />
            </div>
            <div class="form-row">
              <label class="form-label">Αναλογία Φθοράς / km</label>
              <div class="form-input" style="background:var(--surface-alt); font-weight:700;">
                ${ms.wearPerKm.toFixed(4)} € / km (${ms.commuteFuelLiters.toFixed(1)} L σύνολο)
              </div>
            </div>
          </div>

          <hr style="border:none; border-top:1px solid var(--border); margin:10px 0 12px;" />
          <h3 class="card-title" style="margin-bottom:10px;">☕ Καφέδες &amp; Καθημερινά</h3>
          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="ms-coffees">Καφέδες την ημέρα</label>
              <input id="ms-coffees" type="number" step="1" min="0" class="form-input" value="${m.coffeesPerDay}" />
            </div>
            <div class="form-row">
              <label class="form-label" for="ms-coffee-price">Τιμή ανά καφέ (€)</label>
              <input id="ms-coffee-price" type="number" step="0.1" min="0" class="form-input" value="${m.coffeePrice}" />
            </div>
          </div>
          <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
            <button type="button" id="ms-save-btn" class="btn btn-primary btn-sm">Αποθήκευση &amp; Ενημέρωση Υπολογισμών</button>
            <span id="ms-autosave-hint" style="font-size:0.75rem; color:var(--emerald); font-weight:600;">✓ Αποθηκεύονται αυτόματα για το έργο «${S.escapeHtml(project.name)}»</span>
          </div>
        </section>

        <!-- Custom "Extreme" Details -->
        <section class="card">
          <h3 class="card-title" style="margin-bottom:4px;">⚡ Άλλες «Ακραίες» Λεπτομέρειες</h3>
          <p class="card-subtitle" style="margin-bottom:12px;">Διόδια, parking, κολατσιό, νερά, φθορά εργαλείων — ό,τι δεν αξίζει αλλά θέλετε να μετράει!</p>

          <form id="ms-custom-form" style="margin-bottom:12px;">
            <div class="form-row">
              <input id="ms-ex-label" class="form-input" placeholder="π.χ. Διόδια / Κολατσιό / Parking" required />
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <input id="ms-ex-amount" type="number" step="0.1" min="0" class="form-input" style="width:120px;" placeholder="Ποσό €" required />
              <select id="ms-ex-mode" class="form-select" style="flex:1; min-width:140px;">
                <option value="per_day">Ανά ημέρα εργασίας (×${stats.workDays})</option>
                <option value="once">Εφάπαξ για το έργο</option>
              </select>
              <button type="submit" class="btn btn-amber btn-sm">+ Προσθήκη</button>
            </div>
          </form>

          ${(!m.customExtras || m.customExtras.length === 0) ? `
            <div class="empty-state" style="padding:16px;">Δεν έχετε προσθέσει επιπλέον λεπτομέρειες ακόμα.</div>
          ` : `
            <div class="check-list">
              ${m.customExtras.map((ex, i) => {
                const total = ex.mode === 'per_day' ? (Number(ex.amount) || 0) * stats.workDays : (Number(ex.amount) || 0);
                return `
                  <div class="check-item" style="align-items:center;">
                    <span class="item-num">#${i + 1}</span>
                    <div class="check-body">
                      <div style="font-weight:600;">${S.escapeHtml(ex.label)}</div>
                      <div class="check-meta">
                        ${S.formatMoney(ex.amount)} ${ex.mode === 'per_day' ? `× ${stats.workDays} μέρες` : '(εφάπαξ)'}
                      </div>
                    </div>
                    <strong>${S.formatMoney(total)}</strong>
                    <button type="button" class="btn btn-danger-soft btn-xs" data-del-extra="${ex.id}">✕</button>
                  </div>
                `;
              }).join('')}
            </div>
          `}
        </section>
      </div>

      <!-- Charts + Helper Payouts + Observations Counter -->
      <div class="grid-2">
        <section class="card">
          <h3 class="card-title" style="margin-bottom:12px;">📊 Κατανομή Πραγματικού Κόστους (Γράφημα)</h3>
          ${window.AppCharts.renderDonut(costSegments, 'Συνολικό Κόστος')}
        </section>

        <section class="card">
          <h3 class="card-title" style="margin-bottom:12px;">👷 Πόσα Πήρε ο Κάθε Βοηθός</h3>
          ${window.AppCharts.renderHorizontalBars(helperBars)}
          ${stats.helperStats.length > 0 ? `
            <div style="margin-top:10px; padding-top:8px; border-top:1px solid var(--border); display:flex; justify-content:space-between; font-size:0.86rem;">
              <span>Σύνολο αμοιβών βοηθών:</span>
              <strong>${S.formatMoney(stats.totalHelperCost)}</strong>
            </div>
          ` : ''}
        </section>
      </div>

      <!-- Extra Visual Analytics: Net Cashflow Comparison + Task Days Breakdown -->
      <div class="grid-2">
        <section class="card">
          <h3 class="card-title" style="margin-bottom:12px;">⚖️ Έσοδα vs Υλικά vs Έξοδα vs Κρυφά vs Καθαρό</h3>
          ${window.AppCharts.renderHorizontalBars(summaryBars)}
          ${stats.workDays > 0 ? `
            <div style="margin-top:10px; padding-top:8px; border-top:1px solid var(--border); display:flex; justify-content:space-between; font-size:0.86rem;">
              <span>💰 Πραγματικό δικό σου ημερομίσθιο (${stats.workDays} ημ.):</span>
              <strong class="${myDailyWage >= 0 ? 'text-emerald' : 'text-rose'}">${S.formatMoney(myDailyWage)} / ημέρα</strong>
            </div>
          ` : ''}
        </section>

        <section class="card">
          <h3 class="card-title" style="margin-bottom:12px;">🔧 Ποιες Εργασίες Έφαγαν τις Περισσότερες Μέρες</h3>
          ${window.AppCharts.renderHorizontalBars(taskBars)}
        </section>
      </div>

      <!-- Observations & Notes Activity Stats -->
      <section class="card">
        <h3 class="card-title" style="margin-bottom:12px;">🗒️ Μετρητής Παρατηρήσεων &amp; Καταγραφών</h3>
        <div class="grid-4">
          <div class="kpi-card">
            <div class="kpi-label">Σύνολο Παρατηρήσεων</div>
            <div class="kpi-value">${stats.notesStats.total}</div>
            <div class="kpi-sub">✓ ${stats.notesStats.done} ολοκληρωμένες • ${stats.notesStats.pending} εκκρεμείς</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Σημειώσεις Ελεύθ. Κειμένου</div>
            <div class="kpi-value">${stats.notesStats.byType.note}</div>
            <div class="kpi-sub">Καταγραφές στην καρτέλα Σημειώσεις</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Υπενθυμίσεις &amp; Next Time</div>
            <div class="kpi-value">${stats.notesStats.byType.reminder + stats.notesStats.byType.next_time}</div>
            <div class="kpi-sub">${stats.notesStats.byType.reminder} υπενθυμίσεις • ${stats.notesStats.byType.next_time} Next Time</div>
          </div>
          <div class="kpi-card">
            <div class="kpi-label">Φωτογραφίες / Φάκελοι</div>
            <div class="kpi-value">${stats.notesStats.photos}</div>
            <div class="kpi-sub">Ημέρες ημερολογίου: ${stats.workDays}</div>
          </div>
        </div>
      </section>
    `;

    function collectMicroscopeInputs() {
      m.includeMaterialsInExtreme = container.querySelector('#ms-inc-mats').checked;
      m.materialsPriceMode = container.querySelector('#ms-mats-mode').value === 'gross' ? 'gross' : 'net';
      m.manualLightingCount = Math.max(0, Number(container.querySelector('#ms-manual-lights').value) || 0);
      m.distanceKm = Number(container.querySelector('#ms-dist').value) || 0;
      m.commuteMinutesOneWay = Number(container.querySelector('#ms-drive-min').value) || 0;
      m.workHoursPerDay = Number(container.querySelector('#ms-work-hrs').value) || 8;
      m.fuelConsumptionPer100 = Number(container.querySelector('#ms-cons').value) || 0;
      m.fuelPricePerLiter = Number(container.querySelector('#ms-fuel').value) || 0;
      m.serviceCost = Number(container.querySelector('#ms-serv-cost').value) || 0;
      m.serviceIntervalKm = Number(container.querySelector('#ms-serv-km').value) || 0;
      m.coffeesPerDay = Number(container.querySelector('#ms-coffees').value) || 0;
      m.coffeePrice = Number(container.querySelector('#ms-coffee-price').value) || 0;
      m.updatedAt = Date.now();
      project.updatedAt = new Date().toISOString();
    }

    function saveMicroscopeInputs(showToast) {
      collectMicroscopeInputs();
      S.persist();
      window.App.render();
      if (showToast !== false) window.App.toast('Οι υπολογισμοί του Geek Info αποθηκεύτηκαν για το έργο');
    }

    // Auto-save every Geek Info input immediately for this specific project (even if user switches tabs without pressing Save!)
    const autoSaveIds = [
      '#ms-dist', '#ms-drive-min', '#ms-work-hrs', '#ms-cons', '#ms-fuel',
      '#ms-serv-cost', '#ms-serv-km', '#ms-coffees', '#ms-coffee-price', '#ms-manual-lights'
    ];
    autoSaveIds.forEach((sel) => {
      const el = container.querySelector(sel);
      if (!el) return;
      el.addEventListener('input', () => {
        collectMicroscopeInputs();
        S.persist();
        const hint = container.querySelector('#ms-autosave-hint');
        if (hint) hint.textContent = '✓ Αποθηκεύτηκε αυτόματα για «' + project.name + '»';
      });
      el.addEventListener('change', () => {
        saveMicroscopeInputs(false);
      });
    });

    container.querySelector('#btn-print-geek').addEventListener('click', () => {
      collectMicroscopeInputs();
      S.persist();
      window.AppPrint.printReport(project, 'geek');
    });
    container.querySelector('#ms-inc-mats').addEventListener('change', () => saveMicroscopeInputs(false));
    container.querySelector('#ms-mats-mode').addEventListener('change', () => saveMicroscopeInputs(false));
    container.querySelector('#ms-save-lights-btn').addEventListener('click', () => saveMicroscopeInputs(true));
    container.querySelector('#ms-save-btn').addEventListener('click', () => saveMicroscopeInputs(true));

    // Add custom extreme extra
    container.querySelector('#ms-custom-form').addEventListener('submit', (e) => {
      e.preventDefault();
      collectMicroscopeInputs();
      const label = container.querySelector('#ms-ex-label').value.trim();
      const amount = Number(container.querySelector('#ms-ex-amount').value) || 0;
      const mode = container.querySelector('#ms-ex-mode').value;
      if (!label) return;
      if (!Array.isArray(m.customExtras)) m.customExtras = [];
      m.customExtras.push({ id: S.uid('ex'), label, amount, mode, updatedAt: new Date().toISOString() });
      m.updatedAt = Date.now();
      project.updatedAt = new Date().toISOString();
      S.persist();
      window.App.render();
      window.App.toast(`Προστέθηκε: ${label}`);
    });

    // Delete custom extra (with tombstone so Cloud Sync never resurrects it)
    container.querySelectorAll('[data-del-extra]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-extra');
        m.customExtras = (m.customExtras || []).filter((x) => x.id !== id);
        m.updatedAt = Date.now();
        S.markDeleted(id, project);
        S.persist();
        window.App.render();
      });
    });
  }

  return { render, computeSwitchLightingAnalytics };
})();
