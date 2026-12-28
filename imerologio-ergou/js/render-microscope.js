/* =========================================================
   Tab: «Geek Info»
   Extreme micro-details: commute km, fuel consumption, service wear,
   daily coffees, custom extreme costs, helper payouts & observation stats
   ========================================================= */

window.RenderMicroscope = (function () {
  const S = window.AppState;

  function render(container, project) {
    if (!project.microscope) {
      project.microscope = S.createEmptyMicroscope();
    }
    const m = project.microscope;
    const stats = S.computeProjectStats(project);
    const ms = stats.microscope;

    const costSegments = [
      { label: 'Κανονικά Έξοδα (Υλικά/Λοιπά)', value: stats.totalExpenses, color: '#e11d48' },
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

    // Income vs Costs vs Hidden vs Net comparison bars
    const summaryBars = [
      { label: 'Συνολικά Έσοδα', value: stats.totalIncome, displayValue: S.formatMoney(stats.totalIncome), color: '#059669' },
      { label: 'Επίσημα Έξοδα + Βοηθοί', value: stats.totalAllExpenses, displayValue: S.formatMoney(stats.totalAllExpenses), color: '#e11d48' },
      { label: 'Κρυφά Μικροέξοδα (km/φθορά/καφέδες)', value: ms.totalMicroscopeHiddenCost, displayValue: S.formatMoney(ms.totalMicroscopeHiddenCost), color: '#f59e0b' },
      { label: 'Ακραίο Καθαρό στο Χέρι', value: Math.max(0, ms.extremeNetProfit), displayValue: S.formatMoney(ms.extremeNetProfit), color: ms.extremeNetProfit >= 0 ? '#2563eb' : '#e11d48' }
    ];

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
        <div class="card-header" style="margin-bottom:10px;">
          <div>
            <h2 class="card-title">🤓 Geek Info Έργου</h2>
            <p class="card-subtitle">Για να το πάμε στα άκρα: κάθε χιλιόμετρο, φθορά σέρβις, καφές, αμοιβή βοηθού &amp; παρατήρηση (βάσει <strong>${stats.workDays}</strong> ημερών εργασίας στο ημερολόγιο)</p>
          </div>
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
              ${stats.workDays > 0 ? `<strong>Δικό σου ημερομίσθιο: ${S.formatMoney(myDailyWage)}/ημ.</strong>` : `Μετά από ${S.formatMoney(ms.totalMicroscopeHiddenCost)} κρυφά έξοδα`}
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

      <div class="grid-2">
        <!-- Commute & Vehicle Wear Calculator -->
        <section class="card">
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
          <button type="button" id="ms-save-btn" class="btn btn-primary btn-sm">Αποθήκευση &amp; Ενημέρωση Υπολογισμών</button>
        </section>

        <!-- Custom "Extreme" Details -->
        <section class="card">
          <h3 class="card-title" style="margin-bottom:4px;">⚡ Άλλες «Ακραίες» Λεπτομέρειες</h3>
          <p class="card-subtitle" style="margin-bottom:12px;">Διόδια, parking, κολατσιό, νερά, φθορά εργαλείων — ό,τι δεν αξίζει αλλά θέλετε να μετράει!</p>

          <form id="ms-custom-form" style="margin-bottom:12px;">
            <div class="form-row">
              <input id="ms-ex-label" class="form-input" placeholder="π.χ. Διόδια Αττικής Οδού / Κολατσιό / Parking" required />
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
          <h3 class="card-title" style="margin-bottom:12px;">⚖️ Έσοδα vs Έξοδα vs Κρυφά vs Καθαρό</h3>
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
            <div class="kpi-sub">Καταγραφές στην καρτέλα 2</div>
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

    function saveMicroscopeInputs() {
      m.distanceKm = Number(container.querySelector('#ms-dist').value) || 0;
      m.commuteMinutesOneWay = Number(container.querySelector('#ms-drive-min').value) || 0;
      m.workHoursPerDay = Number(container.querySelector('#ms-work-hrs').value) || 8;
      m.fuelConsumptionPer100 = Number(container.querySelector('#ms-cons').value) || 0;
      m.fuelPricePerLiter = Number(container.querySelector('#ms-fuel').value) || 0;
      m.serviceCost = Number(container.querySelector('#ms-serv-cost').value) || 0;
      m.serviceIntervalKm = Number(container.querySelector('#ms-serv-km').value) || 0;
      m.coffeesPerDay = Number(container.querySelector('#ms-coffees').value) || 0;
      m.coffeePrice = Number(container.querySelector('#ms-coffee-price').value) || 0;
      S.persist();
      window.App.render();
      window.App.toast('Οι υπολογισμοί του Geek Info ενημερώθηκαν');
    }

    container.querySelector('#ms-save-btn').addEventListener('click', saveMicroscopeInputs);

    // Add custom extreme extra
    container.querySelector('#ms-custom-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const label = container.querySelector('#ms-ex-label').value.trim();
      const amount = Number(container.querySelector('#ms-ex-amount').value) || 0;
      const mode = container.querySelector('#ms-ex-mode').value;
      if (!label) return;
      if (!Array.isArray(m.customExtras)) m.customExtras = [];
      m.customExtras.push({ id: S.uid('ex'), label, amount, mode });
      S.persist();
      window.App.render();
      window.App.toast(`Προστέθηκε: ${label}`);
    });

    // Delete custom extra
    container.querySelectorAll('[data-del-extra]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-extra');
        m.customExtras = (m.customExtras || []).filter((x) => x.id !== id);
        S.persist();
        window.App.render();
      });
    });
  }

  return { render };
})();
