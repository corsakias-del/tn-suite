/* =========================================================
   Print Engine — 4 Dedicated A4 Print Reports:
   1. income       : Πληρωμές Εσόδων Έργου
   2. transactions : Όλες οι Συναλλαγές (Έσοδα, Έξοδα, Βοηθοί)
   3. diary        : Ημερολόγιο Εργασιών (ΑΥΣΤΗΡΑ ΧΩΡΙΣ ΠΟΣΑ)
   4. all          : Πλήρης Φάκελος Έργου
   ========================================================= */

window.AppPrint = (function () {
  const S = window.AppState;

  function buildHeader(project, badgeTitle, includeBudget) {
    return `
      <div class="print-header">
        <div>
          <h1>${S.escapeHtml(project.name)}</h1>
          <div class="print-meta">Ημερομηνία εκτύπωσης: ${S.formatDateGR(S.todayISO())}</div>
        </div>
        <div class="print-badge">${badgeTitle}</div>
      </div>

      <div class="print-project-box">
        <div><strong>Εργοδότης:</strong> ${S.escapeHtml(project.employer || '—')}</div>
        <div><strong>Τοποθεσία:</strong> ${S.escapeHtml(project.location || '—')}</div>
        <div><strong>Ημερομηνία Έναρξης:</strong> ${S.formatDateGR(project.startDate)}</div>
        ${includeBudget
          ? `<div><strong>Προϋπολογισμός:</strong> ${project.budget != null ? S.formatMoney(project.budget) : '—'}</div>`
          : `<div><strong>Ημέρες Εργασίας:</strong> ${S.getProjectWorkDaysCount(project)}</div>`}
      </div>
    `;
  }

  function buildDiarySection(project) {
    const dates = Object.keys(project.diaryDays || {})
      .filter((k) => {
        const d = project.diaryDays[k];
        return d && (d.logged || (d.tasks && d.tasks.length > 0) || (d.helpers && d.helpers.length > 0));
      })
      .sort((a, b) => a.localeCompare(b));

    if (!dates.length) {
      return `
        <div class="print-section">
          <h2>Ημερολόγιο Εργασιών (Χωρίς Ποσά)</h2>
          <p>Δεν υπάρχουν καταχωρημένες εργασίες.</p>
        </div>
      `;
    }

    return `
      <div class="print-section print-section-breakable">
        <h2>Ημερολόγιο Εργασιών (Χωρίς Ποσά)</h2>
        <table class="print-table print-table-compact">
          <thead>
            <tr>
              <th style="width:78px;">Ημ/νία</th>
              <th>Εργασίες που Εκτελέστηκαν</th>
              <th style="width:145px;">Βοηθοί</th>
            </tr>
          </thead>
          <tbody>
            ${dates.map((dKey) => {
              const d = project.diaryDays[dKey];
              const tasksStr = (d.tasks || []).map((t) => S.escapeHtml(t)).join(', ') || '—';
              const helpersStr = (d.helpers || [])
                .map((h) => S.escapeHtml(h.helperName) + (h.factor === 0.5 ? ' (½)' : ''))
                .join(', ') || '—';
              return `
                <tr>
                  <td class="single-line">${S.formatDateGR(dKey)}</td>
                  <td class="single-line">${tasksStr}</td>
                  <td class="single-line">${helpersStr}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function buildIncomeSection(project, stats) {
    const incomes = stats.visibleTransactions
      .filter((t) => t.kind === 'income')
      .sort((a, b) => a.date.localeCompare(b.date));
    const hasWh = (Number(stats.totalWithholding) || 0) > 0;

    return `
      <div class="print-section print-section-breakable">
        <h2>Πληρωμές &amp; Έσοδα Έργου</h2>
        ${incomes.length === 0 ? '<p>Δεν υπάρχουν καταχωρημένες πληρωμές εσόδων.</p>' : `
          <table class="print-table print-table-compact">
            <thead>
              <tr>
                <th style="width:74px;">Ημ/νία</th>
                <th style="width:68px;">Είδος</th>
                <th style="width:68px;">Τρόπος</th>
                <th style="width:64px;">ΦΠΑ</th>
                ${hasWh ? '<th class="num" style="width:66px;">Παρακρ.</th>' : ''}
                <th>Σχόλιο</th>
                <th class="num" style="width:82px;">Ποσό</th>
              </tr>
            </thead>
            <tbody>
              ${incomes.map((tx) => {
                const su = S.getSubUnitLabel(project, tx.subUnitId);
                const whAmt = S.computeTxWithholding ? S.computeTxWithholding(tx) : 0;
                return `
                <tr>
                  <td class="single-line">${S.formatDateGR(tx.date)}</td>
                  <td class="single-line">${S.PAYMENT_STATUSES[tx.paymentStatus] || '—'}</td>
                  <td class="single-line">${S.PAYMENT_METHODS[tx.paymentMethod] || '—'}</td>
                  <td class="single-line">${tx.vatIncluded ? 'Με ΦΠΑ' : 'Χωρίς'}</td>
                  ${hasWh ? `<td class="num single-line">${whAmt > 0 ? S.formatMoney(whAmt) : '—'}</td>` : ''}
                  <td class="single-line">${su ? `<strong>[${S.escapeHtml(su)}]</strong> ` : ''}${S.escapeHtml(tx.description || '—')}</td>
                  <td class="num single-line"><strong>${S.formatMoney(tx.amount)}</strong></td>
                </tr>
              `;
              }).join('')}
            </tbody>
          </table>
        `}

        ${stats.subUnitStats && stats.subUnitStats.length > 0 ? `
          <h2 style="margin-top:14px;">Υπόλοιπα ανά Ιδιοκτήτη / Τμήμα</h2>
          <table class="print-table print-table-compact">
            <thead>
              <tr>
                <th>Τμήμα / Ιδιοκτήτης</th>
                <th class="num" style="width:95px;">Τιμή Υποέργου</th>
                <th class="num" style="width:95px;">Εισπράξεις</th>
                <th class="num" style="width:95px;">Υπόλοιπο</th>
              </tr>
            </thead>
            <tbody>
              ${stats.subUnitStats.map((u) => `
                <tr>
                  <td class="single-line">${S.escapeHtml(u.label)}${u.ownerName ? ' — ' + S.escapeHtml(u.ownerName) : ''}</td>
                  <td class="num single-line">${u.budget != null ? S.formatMoney(u.budget) : '—'}</td>
                  <td class="num single-line">${S.formatMoney(u.income)}</td>
                  <td class="num single-line"><strong>${u.remaining != null ? S.formatMoney(u.remaining) : '—'}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : ''}

        <div class="print-summary-grid ${hasWh ? 'cols-4' : ''}">
          <div class="print-summary-box">
            <span>Σύνολο Εισπράξεων</span>
            <strong>${S.formatMoney(stats.totalIncome)}</strong>
          </div>
          <div class="print-summary-box">
            <span>Καθαρό / ΦΠΑ</span>
            <strong>${S.formatMoney(stats.totalIncomeNet)} / ${S.formatMoney(stats.totalIncomeVat)}</strong>
          </div>
          ${hasWh ? `
            <div class="print-summary-box">
              <span>Σύνολο Παρακράτησης (3%)</span>
              <strong>${S.formatMoney(stats.totalWithholding)}</strong>
              <span style="margin-top:2px;">Εισπρακτέο: ${S.formatMoney(stats.totalIncomeAfterWithholding)}</span>
            </div>
          ` : ''}
          <div class="print-summary-box">
            <span>Υπόλοιπο Προϋπολογισμού</span>
            <strong>${stats.remainingFromBudget != null ? S.formatMoney(stats.remainingFromBudget) : '—'}</strong>
          </div>
        </div>
      </div>
    `;
  }

  function buildAllTransactionsSection(project, stats) {
    const txs = stats.visibleTransactions.slice().sort((a, b) => a.date.localeCompare(b.date));
    const hasWh = (Number(stats.totalWithholding) || 0) > 0;

    // Group by date so EVERY date strictly occupies 1 compact single-line row
    const byDateMap = new Map();
    txs.forEach((tx) => {
      const dk = tx.date || '—';
      if (!byDateMap.has(dk)) byDateMap.set(dk, []);
      byDateMap.get(dk).push(tx);
    });
    const dateGroups = Array.from(byDateMap.entries()).sort((a, b) => a[0].localeCompare(b[0]));

    function shortMethod(m) {
      if (m === 'bank') return 'Τράπ.';
      if (m === 'pos_iris') return 'POS';
      return 'Μετρ.';
    }

    return `
      <div class="print-section print-section-breakable">
        <h2>Όλες οι Συναλλαγές (1 σειρά ανά ημερομηνία)</h2>
        ${dateGroups.length === 0 ? '<p>Δεν υπάρχουν συναλλαγές.</p>' : `
          <table class="print-table print-table-compact">
            <thead>
              <tr>
                <th style="width:74px;">Ημ/νία</th>
                <th style="width:66px;">Τύπος</th>
                <th style="width:175px;">Κατηγορία / Λεπτομέρειες</th>
                <th>Περιγραφή / Σχόλιο</th>
                <th class="num" style="width:86px;">Ποσό</th>
              </tr>
            </thead>
            <tbody>
              ${dateGroups.map(([dk, list]) => {
                if (list.length === 1) {
                  const tx = list[0];
                  const whAmt = S.computeTxWithholding ? S.computeTxWithholding(tx) : 0;
                  const detail = tx.kind === 'income'
                    ? `${S.PAYMENT_STATUSES[tx.paymentStatus] || ''} • ${shortMethod(tx.paymentMethod)} • ${tx.vatIncluded ? 'ΦΠΑ' : 'Άνευ'}${whAmt > 0 ? ' • Παρ.3%' : ''}`
                    : `${S.EXPENSE_CATEGORIES[tx.expenseCategory] || 'Λοιπά'}`;
                  return `
                    <tr>
                      <td class="single-line">${S.formatDateGR(dk)}</td>
                      <td class="single-line">${tx.kind === 'income' ? 'Έσοδο' : 'Έξοδο'}</td>
                      <td class="single-line">${S.escapeHtml(detail)}</td>
                      <td class="single-line">${S.escapeHtml(tx.description || '—')}</td>
                      <td class="num single-line"><strong>${tx.kind === 'income' ? '+' : '−'}${S.formatMoney(tx.amount)}</strong></td>
                    </tr>
                  `;
                }
                // Multiple entries on the exact same date -> compact 1-line summary per date
                const hasInc = list.some((t) => t.kind === 'income');
                const hasExp = list.some((t) => t.kind === 'expense');
                const typeLbl = hasInc && hasExp ? 'Εσ. & Εξ.' : (hasInc ? `Έσοδα (${list.length})` : `Έξοδα (${list.length})`);
                const netDay = list.reduce((sum, t) => sum + (t.kind === 'income' ? (Number(t.amount) || 0) : -(Number(t.amount) || 0)), 0);
                const detailParts = list.map((t) => {
                  const sign = t.kind === 'income' ? '+' : '−';
                  const lbl = t.kind === 'income'
                    ? (S.PAYMENT_STATUSES[t.paymentStatus] || 'Έσοδο')
                    : (S.EXPENSE_CATEGORIES[t.expenseCategory] || 'Έξοδο');
                  return `${lbl} ${sign}${S.formatMoney(t.amount)}`;
                });
                const descParts = list.map((t) => (t.description || '').trim()).filter(Boolean);
                return `
                  <tr>
                    <td class="single-line">${S.formatDateGR(dk)}</td>
                    <td class="single-line">${typeLbl}</td>
                    <td class="single-line">${S.escapeHtml(detailParts.join(' | '))}</td>
                    <td class="single-line">${S.escapeHtml(descParts.join(' · ') || '—')}</td>
                    <td class="num single-line"><strong>${netDay >= 0 ? '+' : '−'}${S.formatMoney(Math.abs(netDay))}</strong></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        `}

        ${stats.helperStats.length > 0 ? `
          <h2 style="margin-top:14px;">Αμοιβές Βοηθών</h2>
          <table class="print-table print-table-compact">
            <thead>
              <tr>
                <th>Βοηθός</th>
                <th class="num" style="width:90px;">Ημέρες</th>
                <th class="num" style="width:100px;">Σύνολο</th>
              </tr>
            </thead>
            <tbody>
              ${stats.helperStats.map((h) => `
                <tr>
                  <td class="single-line">${S.escapeHtml(h.name)}</td>
                  <td class="num single-line">${h.days}</td>
                  <td class="num single-line"><strong>${S.formatMoney(h.totalPaid)}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : ''}

        <div class="print-summary-grid ${hasWh ? 'cols-4' : ''}">
          <div class="print-summary-box">
            <span>Σύνολο Εσόδων</span>
            <strong>${S.formatMoney(stats.totalIncome)}</strong>
          </div>
          ${hasWh ? `
            <div class="print-summary-box">
              <span>Σύνολο Παρακράτησης</span>
              <strong>${S.formatMoney(stats.totalWithholding)}</strong>
            </div>
          ` : ''}
          <div class="print-summary-box">
            <span>Σύνολο Εξόδων (+Βοηθοί)</span>
            <strong>${S.formatMoney(stats.totalAllExpenses)}</strong>
          </div>
          <div class="print-summary-box">
            <span>Καθαρό Αποτέλεσμα</span>
            <strong>${S.formatMoney(stats.netResult)}</strong>
          </div>
        </div>
      </div>
    `;
  }

  function buildNotesSection(project) {
    const notes = project.notes || [];
    if (!notes.length) return '';
    const labels = { next_time: 'Next Time', reminder: 'Υπενθύμιση', note: 'Σημείωση' };
    return `
      <div class="print-section">
        <h2>Σημειώσεις &amp; Εκκρεμότητες</h2>
        <table class="print-table">
          <thead>
            <tr>
              <th style="width:40px;">#</th>
              <th style="width:110px;">Τύπος</th>
              <th>Περιγραφή</th>
              <th style="width:95px;">Κατάσταση</th>
            </tr>
          </thead>
          <tbody>
            ${notes.map((n, idx) => `
              <tr>
                <td>${idx + 1}</td>
                <td>${labels[n.type] || n.type}</td>
                <td>${S.escapeHtml(n.text)}</td>
                <td>${n.done ? '✓ Ολοκληρώθηκε' : '☐ Εκκρεμεί'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function resolveMaterialCategory(m, catalogByCode, catalogByDesc) {
    if (m.category && m.category.trim() && m.category !== 'Χειροκίνητο') {
      return m.category.trim();
    }
    const code = (m.catalogCode || '').trim().toUpperCase();
    if (code && catalogByCode.has(code)) return catalogByCode.get(code);
    const descNorm = (m.description || '').trim().toLowerCase();
    if (descNorm && catalogByDesc.has(descNorm)) return catalogByDesc.get(descNorm);

    // Smart Greek electrical keyword fallback
    if (/καλωδ|nym|nya|nyy|utp|coax|tv\b|h07|h05|ευκαμπ|μονοκλ|j-y\(st\)|liyy/.test(descNorm)) return '01. Καλώδια & Αγωγοί';
    if (/σωλην|κουβιδ|σπιραλ|καναλ|καμπυλ|μουφ|στηριγμ|κολαρ|ταπ/.test(descNorm)) return '02. Σωλήνες & Κανάλια';
    if (/κυτι|κουτι|πινακ|box|χωνευτ|διακλαδ|στεγαν/.test(descNorm)) return '03. Κυτία & Πίνακες';
    if (/ασφαλ|ρελε|διαρρο|ραγο|μπαρ|mcb|rcd|rcbo|spd|αντικεραυν|διακοπτ.*φορτ|ενδεικτ/.test(descNorm)) return '04. Ραγοϋλικό & Προστασία';
    if (/πριζ|διακοπτ|πλαισ|μηχανισμ|dimmer|μπουτον|αλε|κομιτατερ/.test(descNorm)) return '05. Πρίζες & Διακόπτες';
    if (/φωτ|led|spot|σποτ|ταινι|λαμπ|τροφοδοτ|ντουι|απλικ|προβολ/.test(descNorm)) return '06. Φωτισμός & LED';
    if (/γειωσ|ηλεκτροδ|χαλκ|κλεμ|ακροδεκτ|σφιγκτ|θεμελιακ|wago/.test(descNorm)) return '07. Γείωση & Συνδετήρες';
    return '08. Λοιπά Υλικά';
  }

  function buildMaterialsSection(project) {
    const mats = project.materials || [];
    if (!mats.length) {
      return `
        <div class="print-section">
          <h2>Αναφορά Υλικών Έργου</h2>
          <p>Δεν υπάρχουν καταχωρημένα υλικά.</p>
        </div>
      `;
    }

    // Build quick lookup from Master Catalog so every item resolves to its exact category
    const catalogByCode = new Map();
    const catalogByDesc = new Map();
    const catItems = (S.get() && S.get().materialCatalog && S.get().materialCatalog.items) || [];
    catItems.forEach((it) => {
      if (!it || !it.category) return;
      if (it.code) catalogByCode.set(String(it.code).trim().toUpperCase(), it.category.trim());
      if (it.description) catalogByDesc.set(String(it.description).trim().toLowerCase(), it.category.trim());
    });

    let edraNet = 0, emporosNet = 0, totalGross = 0;
    const catMap = new Map();

    mats.forEach((m) => {
      const q = Number(m.qty) || 0;
      const rn = q * (Number(m.unitNetPrice) || 0);
      const rg = q * (Number(m.unitGrossPrice) || 0);
      if (m.origin === 'edra' || m.origin === 'return_to_edra') edraNet += rn;
      else emporosNet += rn;
      totalGross += rg;

      const catName = resolveMaterialCategory(m, catalogByCode, catalogByDesc);
      if (!catMap.has(catName)) {
        catMap.set(catName, { category: catName, items: new Map(), netTotal: 0, grossTotal: 0 });
      }
      const cg = catMap.get(catName);
      cg.netTotal += rn;
      cg.grossTotal += rg;

      const itemKey = (m.catalogCode ? m.catalogCode.trim().toUpperCase() : (m.description || '').trim().toLowerCase()) + '|' + (m.unit || '').trim().toLowerCase();
      if (!cg.items.has(itemKey)) {
        cg.items.set(itemKey, {
          code: m.catalogCode || '',
          description: m.description || 'Υλικό',
          unit: m.unit || 'ΤΕΜ',
          qty: 0,
          netTotal: 0,
          grossTotal: 0
        });
      }
      const agg = cg.items.get(itemKey);
      agg.qty += q;
      agg.netTotal += rn;
      agg.grossTotal += rg;
    });

    const sortedCategories = Array.from(catMap.values()).sort((a, b) => a.category.localeCompare(b.category, 'el'));
    const fmtQty = (q) => Number.isInteger(q) ? String(q) : q.toFixed(2).replace(/\.?0+$/, '');

    const categoryRowsHtml = [];
    sortedCategories.forEach((cg) => {
      const itemList = Array.from(cg.items.values())
        .filter((it) => Math.abs(it.qty) > 0.0001 || Math.abs(it.netTotal) > 0.005)
        .sort((a, b) => b.netTotal - a.netTotal);
      if (!itemList.length) return;
      categoryRowsHtml.push(`
        <tr class="print-cat-header">
          <td colspan="3">${S.escapeHtml(cg.category)} (${itemList.length} είδη)</td>
          <td class="num">${S.formatMoney(cg.netTotal)}</td>
          <td class="num">${S.formatMoney(cg.grossTotal)}</td>
        </tr>
      `);
      itemList.forEach((it) => {
        const avgNet = it.qty !== 0 ? (it.netTotal / it.qty) : 0;
        categoryRowsHtml.push(`
          <tr>
            <td class="single-line">${S.escapeHtml(it.description)}${it.code ? ' [' + S.escapeHtml(it.code) + ']' : ''}</td>
            <td class="num single-line"><strong>${fmtQty(it.qty)} ${S.escapeHtml(it.unit)}</strong></td>
            <td class="num single-line">${avgNet.toFixed(2)} €</td>
            <td class="num single-line"><strong>${S.formatMoney(it.netTotal)}</strong></td>
            <td class="num single-line">${S.formatMoney(it.grossTotal)}</td>
          </tr>
        `);
      });
    });

    return `
      <div class="print-section print-section-breakable">
        <h2>Συγκεντρωτικά Υλικά ανά Κατηγορία &amp; Ποσότητες</h2>
        <table class="print-table print-table-compact">
          <thead>
            <tr>
              <th>Είδος / Κωδικός</th>
              <th class="num" style="width:76px;">Ποσότητα</th>
              <th class="num" style="width:66px;">Τιμή Καθ.</th>
              <th class="num" style="width:82px;">Σύνολο Καθ.</th>
              <th class="num" style="width:82px;">Με ΦΠΑ</th>
            </tr>
          </thead>
          <tbody>
            ${categoryRowsHtml.join('')}
          </tbody>
        </table>

        <div class="print-summary-grid">
          <div class="print-summary-box">
            <span>Σύνολο Από Έδρα (Καθ.)</span>
            <strong>${S.formatMoney(edraNet)}</strong>
          </div>
          <div class="print-summary-box">
            <span>Σύνολο Από Έμπορο (Καθ.)</span>
            <strong>${S.formatMoney(emporosNet)}</strong>
          </div>
          <div class="print-summary-box">
            <span>Γενικό Σύνολο (Καθ. / Με ΦΠΑ)</span>
            <strong>${S.formatMoney(edraNet + emporosNet)} / ${S.formatMoney(totalGross)}</strong>
          </div>
        </div>
      </div>

      <div class="print-section print-section-breakable">
        <h2>Αναλυτικές Κινήσεις Υλικών (1 σειρά ανά κίνηση)</h2>
        <table class="print-table print-table-compact">
          <thead>
            <tr>
              <th style="width:66px;">Ημ/νία</th>
              <th style="width:64px;">Προέλ.</th>
              <th>Υλικό / Κωδικός</th>
              <th class="num" style="width:66px;">Ποσότ.</th>
              <th class="num" style="width:62px;">Τιμή</th>
              <th class="num" style="width:76px;">Καθαρό</th>
              <th class="num" style="width:76px;">Με ΦΠΑ</th>
            </tr>
          </thead>
          <tbody>
            ${mats.map((m) => {
              const q = Number(m.qty) || 0;
              const rn = q * (Number(m.unitNetPrice) || 0);
              const rg = q * (Number(m.unitGrossPrice) || 0);
              const origLabel = m.origin === 'return_to_edra'
                ? 'Επιστρ.'
                : (m.origin === 'edra' ? 'Έδρα' : 'Έμπορος');
              return `
                <tr>
                  <td class="single-line">${S.formatDateGR(m.date)}</td>
                  <td class="single-line">${origLabel}</td>
                  <td class="single-line">${S.escapeHtml(m.description)}${m.catalogCode ? ' [' + S.escapeHtml(m.catalogCode) + ']' : ''}</td>
                  <td class="num single-line">${fmtQty(q)} ${S.escapeHtml(m.unit || '')}</td>
                  <td class="num single-line">${(Number(m.unitNetPrice) || 0).toFixed(2)}€</td>
                  <td class="num single-line"><strong>${S.formatMoney(rn)}</strong></td>
                  <td class="num single-line">${S.formatMoney(rg)}</td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      </div>
    `;
  }

  function buildOrderSection(project) {
    const order = project.materialOrder || { items: [], aneuChecked: false, aneuText: '' };
    const items = order.items || [];
    const showAneu = Boolean(order.aneuChecked && (order.aneuText || '').trim());

    return `
      <div class="print-header" style="margin-bottom:12px;">
        <div>
          <h1 style="margin:0 0 2px; font-size:15pt;">ΠΑΡΑΓΓΕΛΙΑ ΥΛΙΚΩΝ</h1>
          <div class="print-meta">Ημερομηνία: <strong>${S.formatDateGR(S.todayISO())}</strong></div>
        </div>
        <div class="print-badge">${items.length} είδη</div>
      </div>

      <div class="print-section print-section-breakable">
        ${(order.supplierName || order.deliveryNote) ? `
          <div style="margin-bottom:10px; font-size:9.5pt;">
            ${order.supplierName ? `<strong>Προς:</strong> ${S.escapeHtml(order.supplierName)} &nbsp;&nbsp;` : ''}
            ${order.deliveryNote ? `<strong>Σημείωση:</strong> ${S.escapeHtml(order.deliveryNote)}` : ''}
          </div>
        ` : ''}
        ${items.length === 0 ? '<p>Δεν υπάρχουν είδη στην παραγγελία.</p>' : `
          <table class="print-table print-table-compact">
            <thead>
              <tr>
                <th style="width:36px;">#</th>
                <th>Περιγραφή Υλικού</th>
                <th class="num" style="width:110px;">Ποσότητα</th>
              </tr>
            </thead>
            <tbody>
              ${items.map((it, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td>
                    ${it.code ? `<strong>[${S.escapeHtml(it.code)}]</strong> ` : ''}${S.escapeHtml(it.description)}
                    ${it.note ? `<div style="font-size:8pt; color:#333;">${S.escapeHtml(it.note)}</div>` : ''}
                  </td>
                  <td class="num"><strong>${it.qty} ${S.escapeHtml(it.unit || '')}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `}
        ${showAneu ? `
          <div style="margin-top:14px; padding:9px 12px; border:2px solid #000; border-radius:4px; font-size:10.5pt; font-weight:700;">
            ✓ ${S.escapeHtml(order.aneuText.trim())}
          </div>
        ` : ''}
      </div>
    `;
  }

  function buildSocketsSheetReport(project, sheetId) {
    const RS = window.RenderSockets;
    if (!RS) return '<p>Μη διαθέσιμη ενότητα επιμέτρησης.</p>';
    const socketData = RS.ensureSocketData(project);
    const sheet = (socketData.sheets || []).find((s) => s.id === sheetId) || socketData.sheets[0];
    if (!sheet) return '<p>Δεν βρέθηκε υπολίστα.</p>';

    const st = RS.computeSheetStats(sheet);
    const allRooms = sheet.rooms || [];
    // Include rooms that have at least 1 quantity > 0 (or all rooms if none have qty yet)
    const activeRoomIndices = [];
    for (let r = 0; r < allRooms.length; r++) {
      let hasAny = st.mechByRoom[r] > 0 || st.frameSlotsByRoom[r] > 0;
      if (!hasAny) {
        hasAny = (sheet.customItems || []).some((ci) => (Number(ci.quantities && ci.quantities[r]) || 0) > 0);
      }
      if (hasAny) activeRoomIndices.push(r);
    }
    const cols = activeRoomIndices.length > 0 ? activeRoomIndices : allRooms.map((_, i) => i);

    const rowsHtml = [];
    RS.STANDARD_GROUPS.forEach((g) => {
      const nonZero = g.items.filter((it) => (st.rowTotals[it.key] || 0) > 0);
      if (!nonZero.length) return;
      rowsHtml.push(`<tr class="print-group-row"><td colspan="${cols.length + 2}">${g.title}</td></tr>`);
      nonZero.forEach((it) => {
        rowsHtml.push(`
          <tr>
            <td>${S.escapeHtml(it.label)}</td>
            ${cols.map((rIdx) => {
              const v = RS.getQty(sheet.quantities, it.key, rIdx);
              return `<td class="num">${v || ''}</td>`;
            }).join('')}
            <td class="num"><strong>${st.rowTotals[it.key]}</strong></td>
          </tr>
        `);
      });
      if (g.id === 'misc' && st.totalMechanisms > 0) {
        rowsHtml.push(`
          <tr class="print-total-row">
            <td>Σύνολο Μηχανισμών</td>
            ${cols.map((rIdx) => `<td class="num">${st.mechByRoom[rIdx] || ''}</td>`).join('')}
            <td class="num">${st.totalMechanisms}</td>
          </tr>
        `);
      }
      if (g.id === 'frames' && st.totalFrameSlots > 0) {
        rowsHtml.push(`
          <tr class="print-total-row">
            <td>Θέσεις Πλαισίων (Έλεγχος)</td>
            ${cols.map((rIdx) => `<td class="num">${st.frameSlotsByRoom[rIdx] || ''}</td>`).join('')}
            <td class="num">${st.totalFrameSlots} ${st.totalMechanisms === st.totalFrameSlots ? '✓' : '(!)'}</td>
          </tr>
        `);
      }
    });

    const nonZeroCustom = (sheet.customItems || []).filter((ci) => (ci.label || '').trim() && (st.customTotals[ci.id] || 0) > 0);
    if (nonZeroCustom.length > 0) {
      rowsHtml.push(`<tr class="print-group-row"><td colspan="${cols.length + 2}">ΕΠΙΠΛΕΟΝ ΥΛΙΚΑ</td></tr>`);
      nonZeroCustom.forEach((ci) => {
        rowsHtml.push(`
          <tr>
            <td>${S.escapeHtml(ci.label.trim())}</td>
            ${cols.map((rIdx) => {
              const v = Number(ci.quantities && ci.quantities[rIdx]) || 0;
              return `<td class="num">${v || ''}</td>`;
            }).join('')}
            <td class="num"><strong>${st.customTotals[ci.id]}</strong></td>
          </tr>
        `);
      });
    }

    return `
      <div class="print-sockets-compact">
        <div class="print-header">
          <div>
            <h1>Επιμέτρηση Πριζών &amp; Διακοπτών — ${S.escapeHtml(sheet.name)}</h1>
            <div class="print-meta">Τομπούδης Νεκτάριος • Ηλεκτρολόγος Μηχανικός Τ.Ε. • Τηλ: 6939403195</div>
          </div>
          <div class="print-badge">${S.formatDateGR(sheet.date || S.todayISO())}</div>
        </div>
        <div class="print-project-box">
          <div><strong>Έργο:</strong> ${S.escapeHtml(project.name)}</div>
          <div><strong>Υπολίστα / Τμήμα:</strong> ${S.escapeHtml(sheet.name)}</div>
          ${project.employer ? `<div><strong>Εργοδότης:</strong> ${S.escapeHtml(project.employer)}</div>` : ''}
          ${socketData.seriesNote ? `<div><strong>Σειρά / Χρώμα:</strong> ${S.escapeHtml(socketData.seriesNote)}</div>` : ''}
        </div>
        ${rowsHtml.length === 0 ? '<p>Δεν υπάρχουν υλικά με ποσότητα &gt; 0.</p>' : `
          <table class="print-table">
            <thead>
              <tr>
                <th>Τύπος Υλικού</th>
                ${cols.map((rIdx) => `<th class="num">${S.escapeHtml(allRooms[rIdx])}</th>`).join('')}
                <th class="num">Σύνολο</th>
              </tr>
            </thead>
            <tbody>${rowsHtml.join('')}</tbody>
          </table>
        `}
      </div>
    `;
  }

  function buildSocketsAllReport(project) {
    const RS = window.RenderSockets;
    if (!RS) return '<p>Μη διαθέσιμη ενότητα επιμέτρησης.</p>';
    const socketData = RS.ensureSocketData(project);
    const agg = RS.computeProjectAggregate(socketData);
    const activeSheets = (socketData.sheets || []).filter((sh) => {
      const st = agg.perSheetTotals[sh.id];
      const hasCustom = (sh.customItems || []).some((ci) => (ci.label || '').trim() && (st.customTotals[ci.id] || 0) > 0);
      return st.totalMechanisms > 0 || st.totalFrameSlots > 0 || hasCustom;
    });

    const rowsHtml = [];
    RS.STANDARD_GROUPS.forEach((g) => {
      const nonZero = g.items.filter((it) => (agg.stdTotals[it.key] || 0) > 0);
      if (!nonZero.length) return;
      rowsHtml.push(`<tr class="print-group-row"><td colspan="${activeSheets.length + 2}">${g.title}</td></tr>`);
      nonZero.forEach((it) => {
        rowsHtml.push(`
          <tr>
            <td>${S.escapeHtml(it.label)}</td>
            ${activeSheets.map((sh) => {
              const v = agg.perSheetTotals[sh.id].rowTotals[it.key] || 0;
              return `<td class="num">${v || ''}</td>`;
            }).join('')}
            <td class="num"><strong>${agg.stdTotals[it.key]}</strong></td>
          </tr>
        `);
      });
      if (g.id === 'misc' && agg.totalMechanisms > 0) {
        rowsHtml.push(`
          <tr class="print-total-row">
            <td>Σύνολο Μηχανισμών</td>
            ${activeSheets.map((sh) => `<td class="num">${agg.perSheetTotals[sh.id].totalMechanisms || ''}</td>`).join('')}
            <td class="num">${agg.totalMechanisms}</td>
          </tr>
        `);
      }
      if (g.id === 'frames' && agg.totalFrameSlots > 0) {
        rowsHtml.push(`
          <tr class="print-total-row">
            <td>Θέσεις Πλαισίων (Έλεγχος)</td>
            ${activeSheets.map((sh) => `<td class="num">${agg.perSheetTotals[sh.id].totalFrameSlots || ''}</td>`).join('')}
            <td class="num">${agg.totalFrameSlots} ${agg.totalMechanisms === agg.totalFrameSlots ? '✓' : '(!)'}</td>
          </tr>
        `);
      }
    });

    if (agg.customList.length > 0) {
      rowsHtml.push(`<tr class="print-group-row"><td colspan="${activeSheets.length + 2}">ΕΠΙΠΛΕΟΝ ΥΛΙΚΑ</td></tr>`);
      agg.customList.forEach((ci) => {
        rowsHtml.push(`
          <tr>
            <td>${S.escapeHtml(ci.label)}</td>
            ${activeSheets.map((sh) => `<td class="num">${ci.perSheet[sh.id] || ''}</td>`).join('')}
            <td class="num"><strong>${ci.total}</strong></td>
          </tr>
        `);
      });
    }

    return `
      <div class="print-sockets-compact">
        <div class="print-header">
          <div>
            <h1>Συνολική Επιμέτρηση Πριζών &amp; Διακοπτών</h1>
            <div class="print-meta">Τομπούδης Νεκτάριος • Ηλεκτρολόγος Μηχανικός Τ.Ε. • Τηλ: 6939403195</div>
          </div>
          <div class="print-badge">ΣΥΝΟΛΟ ΕΡΓΟΥ</div>
        </div>
        <div class="print-project-box">
          <div><strong>Έργο:</strong> ${S.escapeHtml(project.name)}</div>
          <div><strong>Ημερομηνία:</strong> ${S.formatDateGR(S.todayISO())}</div>
          ${project.employer ? `<div><strong>Εργοδότης:</strong> ${S.escapeHtml(project.employer)}</div>` : ''}
          ${socketData.seriesNote ? `<div><strong>Σειρά / Χρώμα:</strong> ${S.escapeHtml(socketData.seriesNote)}</div>` : ''}
        </div>
        ${rowsHtml.length === 0 ? '<p>Δεν υπάρχουν υλικά με ποσότητα &gt; 0.</p>' : `
          <table class="print-table">
            <thead>
              <tr>
                <th>Τύπος Υλικού</th>
                ${activeSheets.map((sh) => `<th class="num">${S.escapeHtml(sh.name)}</th>`).join('')}
                <th class="num">ΣΥΝΟΛΟ</th>
              </tr>
            </thead>
            <tbody>${rowsHtml.join('')}</tbody>
          </table>
        `}
      </div>
    `;
  }

  function buildGeekSection(project, stats) {
    const ms = stats.microscope;
    const myDailyWage = stats.workDays > 0 ? ms.extremeNetProfit / stats.workDays : 0;
    const swStats = (window.RenderMicroscope && typeof window.RenderMicroscope.computeSwitchLightingAnalytics === 'function')
      ? window.RenderMicroscope.computeSwitchLightingAnalytics(project)
      : null;

    function renderPrintBarsTable(rows, col1Title, col2Title) {
      if (!rows || !rows.length) return '<p style="font-size:8.5pt; color:#64748b;">Δεν υπάρχουν δεδομένα.</p>';
      const maxVal = Math.max(...rows.map((r) => r.value || 0), 1);
      return `
        <table class="print-table print-table-compact">
          <thead>
            <tr>
              <th style="width:42%;">${col1Title}</th>
              <th style="width:36%;">Γράφημα</th>
              <th class="num" style="width:22%;">${col2Title}</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r) => {
              const pct = Math.max(2, Math.round(((r.value || 0) / maxVal) * 100));
              return `
                <tr>
                  <td class="single-line">${S.escapeHtml(r.label)}</td>
                  <td>
                    <div class="print-bar-track">
                      <div class="print-bar-fill" style="width:${pct}%; background:${r.color || '#2563eb'};"></div>
                    </div>
                  </td>
                  <td class="num single-line"><strong>${S.escapeHtml(r.displayValue)}</strong></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      `;
    }

    const catList = ms.materialsByCategory || [];
    const catTotalNet = catList.reduce((acc, c) => acc + c.netTotal, 0);
    const catColors = ['#2563eb', '#f59e0b', '#10b981', '#7c3aed', '#e11d48', '#0891b2', '#ea580c', '#64748b'];
    const catBarRows = catList.map((c, idx) => {
      const pct = catTotalNet > 0 ? ((c.netTotal / catTotalNet) * 100).toFixed(1) : '0.0';
      return {
        label: `${c.category} (${c.itemCount} είδη)`,
        value: c.netTotal,
        displayValue: `${S.formatMoney(c.netTotal)} (${pct}%)`,
        color: catColors[idx % catColors.length]
      };
    });

    const finRows = [
      { label: 'Συνολικά Έσοδα', value: stats.totalIncome, displayValue: S.formatMoney(stats.totalIncome), color: '#059669' },
      { label: `Υλικά Έργου (${ms.includeMaterialsInExtreme ? (ms.materialsPriceMode === 'gross' ? 'Με ΦΠΑ' : 'Καθαρά') : 'Εξαιρούνται'})`, value: ms.materialsCostForExtreme, displayValue: S.formatMoney(ms.materialsCostForExtreme), color: '#0891b2' },
      { label: 'Καταχωρημένα Έξοδα + Βοηθοί', value: stats.totalAllExpenses, displayValue: S.formatMoney(stats.totalAllExpenses), color: '#e11d48' },
      { label: 'Κρυφά Έξοδα (km / φθορά / καφέδες)', value: ms.totalMicroscopeHiddenCost, displayValue: S.formatMoney(ms.totalMicroscopeHiddenCost), color: '#f59e0b' },
      { label: 'Ακραίο Καθαρό Κέρδος', value: Math.max(0, ms.extremeNetProfit), displayValue: S.formatMoney(ms.extremeNetProfit), color: ms.extremeNetProfit >= 0 ? '#2563eb' : '#e11d48' }
    ];

    return `
      <div class="print-section print-section-breakable">
        <h2>🤓 Geek Info — Οικονομική &amp; Τεχνική Ακτινογραφία</h2>
        <div class="print-summary-grid cols-4">
          <div class="print-summary-box">
            <span>Ακραίο Καθαρό Κέρδος</span>
            <strong>${S.formatMoney(ms.extremeNetProfit)}</strong>
            <span>Ημερομίσθιο: ${S.formatMoney(myDailyWage)}/ημ.</span>
          </div>
          <div class="print-summary-box">
            <span>Πραγματικό Ωρομίσθιο</span>
            <strong>${S.formatMoney(ms.realHourlyWage)}/ώρα</strong>
            <span>${ms.totalHoursInvested.toFixed(1)} ώρες (με οδήγηση)</span>
          </div>
          <div class="print-summary-box">
            <span>Μετακίνηση &amp; Φθορά</span>
            <strong>${S.formatMoney(ms.commuteFuelCost + ms.vehicleWearCost)}</strong>
            <span>${ms.totalRoundTripKm} km • ${ms.totalDrivingHours.toFixed(1)} ώρ. τιμόνι</span>
          </div>
          <div class="print-summary-box">
            <span>Υλικά / Έσοδα &amp; Καφέδες</span>
            <strong>${ms.materialsVsRevenuePct.toFixed(1)}%</strong>
            <span>Καφέδες/κρυφά: ${S.formatMoney(ms.coffeesCost + ms.customExtrasCost)}</span>
          </div>
        </div>
        <div style="margin-top:10px;">
          ${renderPrintBarsTable(finRows, 'Οικονομική Σύγκριση (Έσοδα vs Κόστη)', 'Ποσό (€)')}
        </div>
      </div>

      <div class="print-section print-section-breakable">
        <h2>📦 Κατηγορίες Υλικών που Χρησιμοποιήθηκαν (${S.formatMoney(catTotalNet)} καθ.)</h2>
        ${renderPrintBarsTable(catBarRows, 'Κατηγορία Υλικών', 'Καθαρή Αξία (%)')}
      </div>

      ${swStats ? `
        <div class="print-section print-section-breakable">
          <h2>🔌 Πρίζες, Διακόπτες &amp; Λοιπό Διακοπτικό Υλικό (${swStats.totalMechanisms} μηχανισμοί • ${swStats.framesCount} πλαίσια)</h2>
          ${renderPrintBarsTable(swStats.switchgearBars, 'Ομάδα Διακοπτικού Υλικού', 'Ποσότητα')}
        </div>

        <div class="print-section print-section-breakable">
          <h2>💡 Συγκριτικό: Διακόπτες vs Φωτιστικά ${swStats.switchesCount > 0 && swStats.totalLighting > 0 ? `(Αναλογία ${swStats.lightsPerSwitch.toFixed(2)} φωτιστικά/διακόπτη)` : ''}</h2>
          ${renderPrintBarsTable(swStats.compareBars, 'Κατηγορία', 'Πλήθος')}
        </div>
      ` : ''}
    `;
  }

  function printReport(project, mode, opts) {
    const sheet = document.getElementById('print-sheet');
    if (!sheet || !project) return;
    const stats = S.computeProjectStats(project);

    let html = '';
    if (mode === 'sockets_sheet') {
      html = buildSocketsSheetReport(project, opts && opts.sheetId);
    } else if (mode === 'sockets_all') {
      html = buildSocketsAllReport(project);
    } else if (mode === 'geek') {
      html = buildHeader(project, 'Geek Info Έργου', true) + buildGeekSection(project, stats);
    } else if (mode === 'income') {
      html = buildHeader(project, 'Πληρωμές Εσόδων', true) + buildIncomeSection(project, stats);
    } else if (mode === 'transactions') {
      html = buildHeader(project, 'Όλες οι Συναλλαγές', true) + buildAllTransactionsSection(project, stats);
    } else if (mode === 'materials') {
      html = buildHeader(project, 'Αναφορά Υλικών Έργου', true) + buildMaterialsSection(project);
    } else if (mode === 'order') {
      // Order print: STRICTLY NO project title, employer, location, or budget — ONLY date & items (+ optional "Άνευ...")
      html = buildOrderSection(project);
    } else if (mode === 'diary') {
      // STRICTLY NO MONETARY AMOUNTS (even budget is omitted!)
      html = buildHeader(project, 'Ημερολόγιο Εργασιών', false) + buildDiarySection(project);
    } else {
      html = buildHeader(project, 'Πλήρης Φάκελος Έργου', true)
        + buildDiarySection(project)
        + buildMaterialsSection(project)
        + buildNotesSection(project)
        + buildIncomeSection(project, stats)
        + buildAllTransactionsSection(project, stats);
    }

    html += `
      <div class="print-footer">
        <span>${mode === 'order' ? 'Παραγγελία Υλικών' : 'Ημερολόγιο Έργου'}</span>
        <span>${mode === 'order' ? S.formatDateGR(S.todayISO()) : (S.escapeHtml(project.name) + ' • ' + S.formatDateGR(S.todayISO()))}</span>
      </div>
    `;

    sheet.innerHTML = html;
    sheet.setAttribute('aria-hidden', 'false');

    setTimeout(() => {
      window.print();
      sheet.setAttribute('aria-hidden', 'true');
    }, 80);
  }

  return { printReport };
})();
