/* =========================================================
   Tab 3: Ανάλυση Έργου (Σοβαρά Δεδομένα + 4 Εντολές Print)
   ========================================================= */

window.RenderAnalysis = (function () {
  const S = window.AppState;
  let txFilter = 'all'; // 'all' | 'income' | 'expense' | 'pending_vb'
  let subUnitFilter = 'all'; // 'all' | '__general__' | subUnitId

  function render(container, project) {
    const stats = S.computeProjectStats(project);
    const subUnits = project.subUnits || [];
    if (subUnitFilter !== 'all' && subUnitFilter !== '__general__' && !subUnits.some((u) => u.id === subUnitFilter)) {
      subUnitFilter = 'all';
    }

    const budgetPct = stats.budget && stats.budget > 0
      ? Math.min(100, Math.round((stats.totalIncome / stats.budget) * 100))
      : 0;

    const filteredTxs = stats.visibleTransactions.filter((tx) => {
      if (txFilter === 'income' && tx.kind !== 'income') return false;
      if (txFilter === 'expense' && tx.kind !== 'expense') return false;
      if (txFilter === 'pending_vb' && tx.syncStatus !== 'pending_visionboard') return false;
      if (subUnitFilter === '__general__' && tx.subUnitId) return false;
      if (subUnitFilter !== 'all' && subUnitFilter !== '__general__' && tx.subUnitId !== subUnitFilter) return false;
      return true;
    });

    container.innerHTML = `
      <!-- Print Suite (All 4 requested Print Commands) -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">🖨️ Εκτυπώσεις Έργου</h2>
            <p class="card-subtitle">Επιλέξτε ακριβώς ποια αναφορά θέλετε να εκτυπώσετε ή να αποθηκεύσετε σε PDF</p>
          </div>
          <button type="button" id="analysis-add-amount" class="btn btn-amber btn-sm">+ Νέο Ποσό</button>
        </div>

        <div class="print-grid">
          <button type="button" class="btn btn-outline" data-print-mode="income">
            🖨️ Πληρωμές Εσόδων
          </button>
          <button type="button" class="btn btn-outline" data-print-mode="transactions">
            🖨️ Όλες οι Συναλλαγές
          </button>
          <button type="button" class="btn btn-outline" data-print-mode="diary">
            🖨️ Ημερολόγιο (Χωρίς Ποσά)
          </button>
          <button type="button" class="btn btn-primary" data-print-mode="all">
            🖨️ Print Όλα
          </button>
          <button type="button" id="analysis-copy-client-summary" class="btn btn-emerald" title="Αντιγραφή καθαρής σύνοψης υπολοίπου για αποστολή σε πελάτη (Viber/WhatsApp) — χωρίς δικά σου κόστη">
            📲 Σύνοψη Viber/SMS
          </button>
        </div>
      </section>

      <!-- Main Financial KPIs -->
      <div class="grid-4" style="margin-bottom:14px;">
        <div class="kpi-card">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <div class="kpi-label">Προϋπολογισμός</div>
            <button type="button" id="analysis-edit-budget" class="btn btn-outline btn-xs" style="padding:2px 7px; font-size:0.7rem;" title="Αλλαγή προϋπολογισμού / στοιχείων έργου">✎ Αλλαγή</button>
          </div>
          <div class="kpi-value">${stats.budget != null ? S.formatMoney(stats.budget) : '—'}</div>
          ${stats.budget != null ? `
            <div class="progress-track"><div class="progress-fill" style="width:${budgetPct}%;"></div></div>
            <div class="kpi-sub">Εισπράχθηκε ${budgetPct}%</div>
          ` : '<div class="kpi-sub">Χωρίς ορισμένο προϋπολογισμό</div>'}
        </div>

        <div class="kpi-card">
          <div class="kpi-label">Σύνολο Εσόδων</div>
          <div class="kpi-value text-emerald">${S.formatMoney(stats.totalIncome)}</div>
          <div class="kpi-sub">
            Καθαρό: ${S.formatMoney(stats.totalIncomeNet)} • ΦΠΑ: ${S.formatMoney(stats.totalIncomeVat)}
            ${stats.totalWithholding > 0 ? `<br/>Παρακράτηση 3%: <strong>${S.formatMoney(stats.totalWithholding)}</strong>` : ''}
          </div>
        </div>

        <div class="kpi-card">
          <div class="kpi-label">Υπόλοιπο Είσπραξης</div>
          <div class="kpi-value ${stats.remainingFromBudget != null && stats.remainingFromBudget > 0 ? 'text-amber' : 'text-emerald'}">
            ${stats.remainingFromBudget != null ? S.formatMoney(stats.remainingFromBudget) : '—'}
          </div>
          <div class="kpi-sub">Μετρητά: ${S.formatMoney(stats.incomeByMethod.cash)} • Τράπ/POS: ${S.formatMoney(stats.incomeByMethod.bank + stats.incomeByMethod.pos_iris)}</div>
        </div>

        <div class="kpi-card">
          <div class="kpi-label">Ακραίο Καθαρό Κέρδος</div>
          <div class="kpi-value ${stats.microscope.extremeNetProfit >= 0 ? 'text-emerald' : 'text-rose'}">${S.formatMoney(stats.microscope.extremeNetProfit)}</div>
          <div class="kpi-sub">
            Υλικά: ${S.formatMoney(stats.microscope.materialsCostForExtreme + stats.expenseByCategory.materials)} • Έξοδα+Βοηθ.: ${S.formatMoney(stats.totalAllExpenses - stats.expenseByCategory.materials)} • Geek: ${S.formatMoney(stats.microscope.totalMicroscopeHiddenCost)}
          </div>
        </div>
      </div>

      <!-- Sub-Units / Owners Balances Card (shown when owners OR independent extra debts exist) -->
      ${((stats.subUnitStats && stats.subUnitStats.length > 0) || (stats.extraDebtsSummary && stats.extraDebtsSummary.totalCount > 0)) ? `
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">👥 Υπόλοιπα ανά Ιδιοκτήτη / Τμήμα (Υποέργα)</h2>
              <p class="card-subtitle">Αναλυτική εικόνα εισπράξεων &amp; υπολοίπου λογαριασμού ανά εγκατάσταση — οι <strong>Πρόσθετες Οφειλές</strong> εμφανίζονται ξεχωριστά (εκτός κύριου έργου)</p>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" id="analysis-open-extradebts" class="btn btn-amber btn-xs">💳 Οφειλές${stats.extraDebtsSummary && stats.extraDebtsSummary.totalOpen > 0 ? ' (' + S.formatMoney(stats.extraDebtsSummary.totalOpen) + ')' : ''}</button>
              <button type="button" id="analysis-manage-subunits" class="btn btn-outline btn-xs">✎ Διαχείριση Ιδιοκτητών</button>
            </div>
          </div>
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Τμήμα / Ιδιοκτήτης</th>
                  <th class="num">Τιμή Υποέργου</th>
                  <th class="num">Εισπράξεις</th>
                  <th class="num">Υπόλοιπο Λογαριασμού</th>
                  <th class="num">💳 Πρόσθετες Οφειλές<div style="font-size:0.66rem; font-weight:500; color:var(--ink-muted);">εκτός κύριου έργου</div></th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                <tr style="background:#fffbeb;">
                  <td>
                    <span class="pill pill-amber" style="font-size:0.74rem;">👑 MASTER / ΕΡΓΟΛΑΒΟΣ</span>
                    <div style="font-size:0.78rem; color:var(--ink-secondary); margin-top:3px;">${S.escapeHtml(project.employer || 'Κύριο Έργο')}</div>
                  </td>
                  <td class="num">${stats.budget != null ? S.formatMoney(stats.budget) : '—'}</td>
                  <td class="num text-emerald"><strong>${S.formatMoney(stats.visibleTransactions.filter((t) => t.kind === 'income' && !t.subUnitId).reduce((a, t) => a + (Number(t.amount) || 0), 0))}</strong></td>
                  <td class="num text-amber">
                    <strong>${stats.remainingFromBudget != null ? S.formatMoney(stats.remainingFromBudget) : '—'}</strong>
                    <div style="font-size:0.7rem; color:var(--ink-muted);">Συνολικό έργου</div>
                  </td>
                  <td class="num">
                    ${stats.extraDebtsSummary && stats.extraDebtsSummary.master.openAmount > 0
                      ? `<strong style="color:#b45309;">${S.formatMoney(stats.extraDebtsSummary.master.openAmount)}</strong><div style="font-size:0.68rem; color:var(--ink-muted);">${stats.extraDebtsSummary.master.openCount} ανοιχτ.</div>`
                      : '<span style="color:var(--ink-muted);">—</span>'}
                    ${stats.extraDebtsSummary && stats.extraDebtsSummary.master.paidAmount > 0
                      ? `<div style="font-size:0.68rem; color:var(--emerald);">✓ ${S.formatMoney(stats.extraDebtsSummary.master.paidAmount)}</div>`
                      : ''}
                  </td>
                  <td class="num">
                    <button type="button" class="btn btn-amber btn-xs" data-an-su-filter="__general__">Φίλτρο</button>
                  </td>
                </tr>
                ${(stats.subUnitStats || []).map((u) => `
                  <tr>
                    <td>
                      <strong>${S.escapeHtml(u.label)}</strong>
                      ${u.ownerName ? `<div style="font-size:0.78rem; color:var(--ink-secondary);">${S.escapeHtml(u.ownerName)}${u.phone ? ' • ' + S.escapeHtml(u.phone) : ''}</div>` : ''}
                      ${u.notes ? `<div style="font-size:0.74rem; color:var(--ink-muted);">${S.escapeHtml(u.notes)}</div>` : ''}
                    </td>
                    <td class="num">${u.budget != null ? S.formatMoney(u.budget) : '—'}</td>
                    <td class="num text-emerald"><strong>${S.formatMoney(u.income)}</strong></td>
                    <td class="num ${u.remaining != null && u.remaining > 0 ? 'text-amber' : 'text-emerald'}">
                      <strong>${u.remaining != null ? S.formatMoney(u.remaining) : '—'}</strong>
                    </td>
                    <td class="num">
                      ${u.extraOpen > 0
                        ? `<strong style="color:#b45309;">${S.formatMoney(u.extraOpen)}</strong><div style="font-size:0.68rem; color:var(--ink-muted);">${u.extraOpenCount} ανοιχτ.</div>`
                        : '<span style="color:var(--ink-muted);">—</span>'}
                      ${u.extraPaid > 0
                        ? `<div style="font-size:0.68rem; color:var(--emerald);">✓ ${S.formatMoney(u.extraPaid)}</div>`
                        : ''}
                    </td>
                    <td class="num">
                      <button type="button" class="btn btn-outline btn-xs" data-an-su-filter="${u.id}">Φίλτρο</button>
                    </td>
                  </tr>
                `).join('')}
                ${((stats.extraDebtsSummary && stats.extraDebtsSummary.customGroups) || []).map((cg) => `
                  <tr style="background:#f8fafc;">
                    <td>
                      <strong>${S.escapeHtml(cg.label)}</strong>
                      <div style="font-size:0.72rem; color:var(--ink-muted);">Ανεξάρτητος υπόχρεος (μόνο πρόσθετες οφειλές)</div>
                    </td>
                    <td class="num" style="color:var(--ink-muted);">—</td>
                    <td class="num" style="color:var(--ink-muted);">—</td>
                    <td class="num" style="color:var(--ink-muted);">—</td>
                    <td class="num">
                      ${cg.openAmount > 0
                        ? `<strong style="color:#b45309;">${S.formatMoney(cg.openAmount)}</strong><div style="font-size:0.68rem; color:var(--ink-muted);">${cg.openCount} ανοιχτ.</div>`
                        : '<span style="color:var(--ink-muted);">—</span>'}
                      ${cg.paidAmount > 0
                        ? `<div style="font-size:0.68rem; color:var(--emerald);">✓ ${S.formatMoney(cg.paidAmount)}</div>`
                        : ''}
                    </td>
                    <td class="num"></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </section>
      ` : `
        <div class="card" style="padding:10px 14px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <span style="font-size:0.82rem; color:var(--ink-secondary);">
            Έχει το κτίριο ξεχωριστούς ιδιοκτήτες / εγκαταστάσεις; Ορίστε υποκατηγορίες για ξεχωριστό υπόλοιπο &amp; σημειώσεις.
          </span>
          <button type="button" id="analysis-manage-subunits" class="btn btn-outline btn-xs">👥 + Ιδιοκτήτες / Τμήματα</button>
        </div>
      `}

      <!-- Breakdown: Expenses by Category (incl. Materials Tab + Geek Hidden Costs) & Payment Methods -->
      <div class="grid-2">
        <section class="card">
          <h3 class="card-title" style="margin-bottom:10px;">Ανάλυση Κόστους Έργου (Υλικά + Έξοδα + Βοηθοί + Geek)</h3>
          <table class="data-table">
            <tbody>
              <tr>
                <td>📦 Υλικά Έργου <span style="font-size:0.74rem; color:var(--ink-muted);">(από καρτέλα Υλικά: ${stats.microscope.materialsPriceMode === 'gross' ? 'Με ΦΠΑ' : 'Καθαρή'})</span></td>
                <td class="num"><strong>${S.formatMoney(stats.microscope.materialsCostForExtreme)}</strong></td>
              </tr>
              <tr>
                <td>🧾 Χειροκίνητα Έξοδα Υλικών (Ποσά)</td>
                <td class="num"><strong>${S.formatMoney(stats.expenseByCategory.materials)}</strong></td>
              </tr>
              <tr>
                <td>⛽ Καύσιμα (Ποσά)</td>
                <td class="num"><strong>${S.formatMoney(stats.expenseByCategory.fuels)}</strong></td>
              </tr>
              <tr>
                <td>🛠️ Εργαλεία - Αναλώσιμα</td>
                <td class="num"><strong>${S.formatMoney(stats.expenseByCategory.tools_consumables)}</strong></td>
              </tr>
              <tr>
                <td>⚡ Λοιπά <span style="font-size:0.75rem; color:var(--amber-dark);">(→ Vision Board)</span></td>
                <td class="num"><strong>${S.formatMoney(stats.expenseByCategory.other)}</strong></td>
              </tr>
              <tr>
                <td>👷 Αμοιβές Βοηθών (${stats.helperStats.length})</td>
                <td class="num"><strong>${S.formatMoney(stats.totalHelperCost)}</strong></td>
              </tr>
              <tr style="background:#fffbeb;">
                <td>🤓 Κρυφά Geek <span style="font-size:0.73rem; color:var(--ink-muted);">(km/καύσιμα ${S.formatMoney(stats.microscope.commuteFuelCost)} + φθορά ${S.formatMoney(stats.microscope.vehicleWearCost)} + καφέδες/άλλα ${S.formatMoney(stats.microscope.coffeesCost + stats.microscope.customExtrasCost)})</span></td>
                <td class="num text-amber"><strong>${S.formatMoney(stats.microscope.totalMicroscopeHiddenCost)}</strong></td>
              </tr>
              <tr style="background:var(--surface-alt);">
                <td><strong>Γενικό Σύνολο Κόστους (με Υλικά &amp; Geek)</strong></td>
                <td class="num text-rose"><strong>${S.formatMoney(stats.totalAllExpenses + stats.microscope.materialsCostForExtreme + stats.microscope.totalMicroscopeHiddenCost)}</strong></td>
              </tr>
              <tr style="background:#ecfdf5;">
                <td><strong>💰 Ακραίο Καθαρό Κέρδος (Έσοδα − Όλα τα Κόστη)</strong></td>
                <td class="num ${stats.microscope.extremeNetProfit >= 0 ? 'text-emerald' : 'text-rose'}"><strong>${S.formatMoney(stats.microscope.extremeNetProfit)}</strong></td>
              </tr>
            </tbody>
          </table>
        </section>

        <section class="card">
          <h3 class="card-title" style="margin-bottom:10px;">Εισπράξεις ανά Τρόπο &amp; Κατάσταση Sync</h3>
          <table class="data-table" style="margin-bottom:12px;">
            <tbody>
              <tr>
                <td>💵 Μετρητά</td>
                <td class="num"><strong>${S.formatMoney(stats.incomeByMethod.cash)}</strong></td>
              </tr>
              <tr>
                <td>🏦 Τράπεζα</td>
                <td class="num"><strong>${S.formatMoney(stats.incomeByMethod.bank)}</strong></td>
              </tr>
              <tr>
                <td>💳 POS / IRIS</td>
                <td class="num"><strong>${S.formatMoney(stats.incomeByMethod.pos_iris)}</strong></td>
              </tr>
            </tbody>
          </table>

          <div class="sync-banner">
            <strong>Συγχρονισμός Vision Board 2027 &amp; Πορτοφόλι μου:</strong><br/>
            • Εκκρεμή «Λοιπά» για Γρήγορη Καταχώρηση Vision Board: <strong>${stats.pendingVisionBoardCount}</strong><br/>
            • Εργασίες Ημερολογίου χωρίς ποσό: <strong>Δεν στέλνονται</strong> στο Vision Board.<br/>
            • Καταχωρήσεις από «Πορτοφόλι μου»: εμφανίζονται εδώ μόλις ολοκληρωθούν στο Vision Board.
          </div>
        </section>
      </div>

      <!-- Transactions Ledger -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Συναλλαγές Έργου (${filteredTxs.length})</h2>
            <p class="card-subtitle">Πλήρες ιστορικό εσόδων και εξόδων</p>
          </div>
          <div class="seg-group" style="max-width:440px;">
            <button type="button" class="btn btn-xs ${txFilter === 'all' ? 'btn-primary' : 'btn-outline'}" data-tx-filter="all">Όλα</button>
            <button type="button" class="btn btn-xs ${txFilter === 'income' ? 'btn-emerald' : 'btn-outline'}" data-tx-filter="income">Έσοδα</button>
            <button type="button" class="btn btn-xs ${txFilter === 'expense' ? 'btn-rose' : 'btn-outline'}" data-tx-filter="expense">Έξοδα</button>
            <button type="button" class="btn btn-xs ${txFilter === 'pending_vb' ? 'btn-amber' : 'btn-outline'}" data-tx-filter="pending_vb">Εκκρεμή VB (${stats.pendingVisionBoardCount})</button>
          </div>
        </div>

        ${subUnits.length > 0 ? `
          <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-bottom:10px;">
            <span style="font-size:0.78rem; color:var(--ink-muted); font-weight:600;">Τμήμα / Ιδιοκτήτης:</span>
            <button type="button" class="btn btn-xs ${subUnitFilter === 'all' ? 'btn-primary' : 'btn-outline'}" data-an-su-filter="all">Όλα</button>
            <button type="button" class="btn btn-xs ${subUnitFilter === '__general__' ? 'btn-amber' : 'btn-outline'}" data-an-su-filter="__general__">👑 Master / Εργολάβος</button>
            ${subUnits.map((u) => `
              <button type="button" class="btn btn-xs ${subUnitFilter === u.id ? 'btn-primary' : 'btn-outline'}" data-an-su-filter="${u.id}">
                👤 ${S.escapeHtml(u.label)}
              </button>
            `).join('')}
          </div>
        ` : ''}

        ${filteredTxs.length === 0 ? `
          <div class="empty-state">Δεν υπάρχουν συναλλαγές σε αυτή την προβολή.</div>
        ` : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Ημερομηνία</th>
                  <th>Τύπος &amp; Λεπτομέρειες</th>
                  <th>Σχόλιο</th>
                  <th>Sync</th>
                  <th class="num">Ποσό</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${filteredTxs.map((tx) => {
                  const syncBadge = window.SyncBridge.getStatusLabel(tx);
                  const suLabel = S.getSubUnitLabel(project, tx.subUnitId);
                  const details = tx.kind === 'income'
                    ? `${S.PAYMENT_STATUSES[tx.paymentStatus] || ''} • ${S.PAYMENT_METHODS[tx.paymentMethod] || ''} • ${tx.vatIncluded ? 'Με ΦΠΑ' : 'Χωρίς ΦΠΑ'}`
                    : `${S.EXPENSE_CATEGORIES[tx.expenseCategory] || 'Λοιπά'}`;
                  return `
                    <tr>
                      <td style="white-space:nowrap;">${S.formatDateGR(tx.date)}</td>
                      <td>
                        <span class="pill ${tx.kind === 'income' ? 'pill-green' : 'pill-rose'}">
                          ${tx.kind === 'income' ? 'Έσοδο' : 'Έξοδο'}
                        </span>
                        ${suLabel
                          ? `<span class="pill pill-violet" style="margin-left:4px; font-size:0.72rem;">👤 ${S.escapeHtml(suLabel)}</span>`
                          : (subUnits.length > 0 ? '<span class="pill pill-amber" style="margin-left:4px; font-size:0.72rem;">👑 Master / Εργολάβος</span>' : '')}
                        <div style="font-size:0.78rem; color:var(--ink-secondary); margin-top:3px;">${S.escapeHtml(details)}</div>
                      </td>
                      <td>${S.escapeHtml(tx.description || '—')}</td>
                      <td>
                        <span class="pill ${syncBadge.cls}" style="font-size:0.72rem;">${syncBadge.text}</span>
                        ${tx.syncStatus === 'pending_visionboard'
                          ? `<div style="margin-top:4px;"><button type="button" class="btn btn-outline btn-xs" data-complete-vb="${tx.id}">✓ Ολοκληρώθηκε στο VB</button></div>`
                          : ''}
                      </td>
                      <td class="num" style="font-weight:700; white-space:nowrap;">
                        <span class="${tx.kind === 'income' ? 'text-emerald' : 'text-rose'}">
                          ${tx.kind === 'income' ? '+' : '−'}${S.formatMoney(tx.amount)}
                        </span>
                      </td>
                      <td class="num">
                        <button type="button" class="btn btn-danger-soft btn-xs" data-del-tx="${tx.id}" title="Διαγραφή">✕</button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>
    `;

    // Bind Print Buttons
    container.querySelectorAll('[data-print-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.getAttribute('data-print-mode');
        window.AppPrint.printReport(project, mode);
      });
    });

    const copySummaryBtn = container.querySelector('#analysis-copy-client-summary');
    if (copySummaryBtn) {
      copySummaryBtn.addEventListener('click', () => {
        const lines = [];
        lines.push(`📋 Οικονομική Ενημέρωση Έργου: ${project.name}`);
        if (project.employer) lines.push(`Πελάτης / Εργοδότης: ${project.employer}`);
        lines.push(`Ημερομηνία: ${S.formatDateGR(S.todayISO())}`);
        lines.push('────────────────────');
        if (stats.budget != null) lines.push(`• Συμφωνημένος Προϋπολογισμός: ${S.formatMoney(stats.budget)}`);
        lines.push(`• Συνολικές Εισπράξεις: ${S.formatMoney(stats.totalIncome)}`);
        if (stats.remainingFromBudget != null) {
          lines.push(`• Υπόλοιπο Κύριου Έργου: ${S.formatMoney(Math.max(0, stats.remainingFromBudget))}`);
        }
        if (stats.subUnitStats && stats.subUnitStats.length > 0) {
          const withBal = stats.subUnitStats.filter((u) => u.budget != null || u.income > 0 || u.extraOpen > 0);
          if (withBal.length > 0) {
            lines.push('');
            lines.push('👥 Ανάλυση ανά Τμήμα / Ιδιοκτήτη:');
            withBal.forEach((u) => {
              const title = `${u.label}${u.ownerName ? ' (' + u.ownerName + ')' : ''}`;
              const parts = [];
              if (u.budget != null) parts.push(`Υποέργο ${S.formatMoney(u.budget)}`);
              if (u.income > 0) parts.push(`Εισπρ. ${S.formatMoney(u.income)}`);
              if (u.remaining != null) parts.push(`Υπόλ. ${S.formatMoney(Math.max(0, u.remaining))}`);
              if (u.extraOpen > 0) parts.push(`Πρόσθετα +${S.formatMoney(u.extraOpen)}`);
              lines.push(`  - ${title}: ${parts.join(' | ')}`);
            });
          }
        }
        const openExtras = (project.extraDebts || []).filter((d) => d && d.status !== 'paid' && Number(d.amount) > 0);
        if (openExtras.length > 0) {
          lines.push('');
          lines.push('💳 Εκκρεμείς Πρόσθετες Εργασίες / Οφειλές (εκτός κύριου έργου):');
          openExtras.forEach((d) => {
            lines.push(`  - ${d.title}${d.debtorLabel ? ' [' + d.debtorLabel + ']' : ''}: ${S.formatMoney(d.amount)}`);
          });
        }
        lines.push('────────────────────');
        lines.push('Νεκτάριος Τομπούδης • Ηλεκτρολογικές Εγκαταστάσεις');
        const msg = lines.join('\n');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(msg)
            .then(() => window.App.toast('📲 Αντιγράφηκε καθαρή σύνοψη (χωρίς δικά σου κόστη) — έτοιμη για Viber/WhatsApp!'))
            .catch(() => prompt('Αντιγράψτε το κείμενο για αποστολή:', msg));
        } else {
          prompt('Αντιγράψτε το κείμενο για αποστολή:', msg);
        }
      });
    }

    container.querySelector('#analysis-add-amount').addEventListener('click', () => {
      window.AppModals.openAmountModal();
    });

    const editBudBtn = container.querySelector('#analysis-edit-budget');
    if (editBudBtn) {
      editBudBtn.addEventListener('click', () => window.AppModals.openProjectModal(project));
    }

    const extraBtn = container.querySelector('#analysis-open-extradebts');
    if (extraBtn) {
      extraBtn.addEventListener('click', () => window.AppModals.openExtraDebtsModal(project));
    }

    const suBtn = container.querySelector('#analysis-manage-subunits');
    if (suBtn) {
      suBtn.addEventListener('click', () => window.AppModals.openSubUnitsModal(project));
    }

    container.querySelectorAll('[data-an-su-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        subUnitFilter = btn.getAttribute('data-an-su-filter');
        window.App.render();
      });
    });

    // Filter buttons
    container.querySelectorAll('[data-tx-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        txFilter = btn.getAttribute('data-tx-filter');
        window.App.render();
      });
    });

    // Complete Vision Board pending item
    container.querySelectorAll('[data-complete-vb]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const txId = btn.getAttribute('data-complete-vb');
        window.SyncBridge.markVisionBoardProcessed(project, txId);
        window.App.render();
        window.App.toast('Σημειώθηκε ως ολοκληρωμένο στο Vision Board');
      });
    });

    // Delete transaction (with tombstone so Cloud Sync never resurrects it)
    container.querySelectorAll('[data-del-tx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!confirm('Να διαγραφεί αυτή η συναλλαγή;')) return;
        const txId = btn.getAttribute('data-del-tx');
        project.transactions = (project.transactions || []).filter((t) => t.id !== txId);
        S.markDeleted(txId, project);
        window.SyncBridge.removeTransactionFromQueue(txId);
        S.persist();
        window.App.render();
        window.App.toast('Η συναλλαγή διαγράφηκε');
      });
    });
  }

  return { render };
})();
