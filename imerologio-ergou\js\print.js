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
      <div class="print-section">
        <h2>Ημερολόγιο Εργασιών (Χωρίς Ποσά)</h2>
        <table class="print-table">
          <thead>
            <tr>
              <th style="width:110px;">Ημερομηνία</th>
              <th>Εργασίες που Εκτελέστηκαν</th>
              <th style="width:180px;">Βοηθοί</th>
            </tr>
          </thead>
          <tbody>
            ${dates.map((dKey) => {
              const d = project.diaryDays[dKey];
              const tasksStr = (d.tasks || []).map((t) => S.escapeHtml(t)).join(', ') || '—';
              const helpersStr = (d.helpers || [])
                .map((h) => S.escapeHtml(h.helperName) + (h.factor === 0.5 ? ' (½ μέρα)' : ''))
                .join(', ') || '—';
              return `
                <tr>
                  <td>${S.formatDateGR(dKey)}</td>
                  <td>${tasksStr}</td>
                  <td>${helpersStr}</td>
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

    return `
      <div class="print-section">
        <h2>Πληρωμές &amp; Έσοδα Έργου</h2>
        ${incomes.length === 0 ? '<p>Δεν υπάρχουν καταχωρημένες πληρωμές εσόδων.</p>' : `
          <table class="print-table">
            <thead>
              <tr>
                <th>Ημερομηνία</th>
                <th>Είδος</th>
                <th>Τρόπος</th>
                <th>ΦΠΑ</th>
                <th>Σχόλιο</th>
                <th class="num">Ποσό</th>
              </tr>
            </thead>
            <tbody>
              ${incomes.map((tx) => {
                const su = S.getSubUnitLabel(project, tx.subUnitId);
                return `
                <tr>
                  <td>${S.formatDateGR(tx.date)}</td>
                  <td>${S.PAYMENT_STATUSES[tx.paymentStatus] || '—'}</td>
                  <td>${S.PAYMENT_METHODS[tx.paymentMethod] || '—'}</td>
                  <td>${tx.vatIncluded ? 'Με ΦΠΑ (24%)' : 'Χωρίς ΦΠΑ'}</td>
                  <td>${su ? `<strong>[${S.escapeHtml(su)}]</strong> ` : ''}${S.escapeHtml(tx.description || '—')}</td>
                  <td class="num"><strong>${S.formatMoney(tx.amount)}</strong></td>
                </tr>
              `;
              }).join('')}
            </tbody>
          </table>
        `}

        ${stats.subUnitStats && stats.subUnitStats.length > 0 ? `
          <h2 style="margin-top:14px;">Υπόλοιπα ανά Ιδιοκτήτη / Τμήμα</h2>
          <table class="print-table">
            <thead>
              <tr>
                <th>Τμήμα / Ιδιοκτήτης</th>
                <th class="num">Τιμή Υποέργου</th>
                <th class="num">Εισπράξεις</th>
                <th class="num">Υπόλοιπο</th>
              </tr>
            </thead>
            <tbody>
              ${stats.subUnitStats.map((u) => `
                <tr>
                  <td>${S.escapeHtml(u.label)}${u.ownerName ? ' — ' + S.escapeHtml(u.ownerName) : ''}</td>
                  <td class="num">${u.budget != null ? S.formatMoney(u.budget) : '—'}</td>
                  <td class="num">${S.formatMoney(u.income)}</td>
                  <td class="num"><strong>${u.remaining != null ? S.formatMoney(u.remaining) : '—'}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : ''}

        <div class="print-summary-grid">
          <div class="print-summary-box">
            <span>Σύνολο Εισπράξεων</span>
            <strong>${S.formatMoney(stats.totalIncome)}</strong>
          </div>
          <div class="print-summary-box">
            <span>Καθαρό / ΦΠΑ</span>
            <strong>${S.formatMoney(stats.totalIncomeNet)} / ${S.formatMoney(stats.totalIncomeVat)}</strong>
          </div>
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

    return `
      <div class="print-section">
        <h2>Όλες οι Συναλλαγές (Έσοδα &amp; Έξοδα)</h2>
        ${txs.length === 0 ? '<p>Δεν υπάρχουν συναλλαγές.</p>' : `
          <table class="print-table">
            <thead>
              <tr>
                <th>Ημερομηνία</th>
                <th>Τύπος</th>
                <th>Κατηγορία / Λεπτομέρειες</th>
                <th>Σχόλιο</th>
                <th class="num">Ποσό</th>
              </tr>
            </thead>
            <tbody>
              ${txs.map((tx) => {
                const detail = tx.kind === 'income'
                  ? `${S.PAYMENT_STATUSES[tx.paymentStatus] || ''} • ${S.PAYMENT_METHODS[tx.paymentMethod] || ''} • ${tx.vatIncluded ? 'Με ΦΠΑ' : 'Χωρίς ΦΠΑ'}`
                  : `${S.EXPENSE_CATEGORIES[tx.expenseCategory] || 'Λοιπά'}`;
                return `
                  <tr>
                    <td>${S.formatDateGR(tx.date)}</td>
                    <td>${tx.kind === 'income' ? 'Έσοδο' : 'Έξοδο'}</td>
                    <td>${S.escapeHtml(detail)}</td>
                    <td>${S.escapeHtml(tx.description || '—')}</td>
                    <td class="num"><strong>${tx.kind === 'income' ? '+' : '−'}${S.formatMoney(tx.amount)}</strong></td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        `}

        ${stats.helperStats.length > 0 ? `
          <h2 style="margin-top:14px;">Αμοιβές Βοηθών</h2>
          <table class="print-table">
            <thead>
              <tr>
                <th>Βοηθός</th>
                <th class="num">Ημέρες</th>
                <th class="num">Σύνολο</th>
              </tr>
            </thead>
            <tbody>
              ${stats.helperStats.map((h) => `
                <tr>
                  <td>${S.escapeHtml(h.name)}</td>
                  <td class="num">${h.days}</td>
                  <td class="num"><strong>${S.formatMoney(h.totalPaid)}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        ` : ''}

        <div class="print-summary-grid">
          <div class="print-summary-box">
            <span>Σύνολο Εσόδων</span>
            <strong>${S.formatMoney(stats.totalIncome)}</strong>
          </div>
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
    let edraNet = 0, emporosNet = 0, totalGross = 0;
    mats.forEach((m) => {
      const q = Number(m.qty) || 0;
      const rn = q * (Number(m.unitNetPrice) || 0);
      const rg = q * (Number(m.unitGrossPrice) || 0);
      if (m.origin === 'edra' || m.origin === 'return_to_edra') edraNet += rn;
      else emporosNet += rn;
      totalGross += rg;
    });
    return `
      <div class="print-section">
        <h2>Αναφορά Υλικών Έργου (Από Έδρα, Από Έμπορο &amp; Επιστροφές)</h2>
        <table class="print-table">
          <thead>
            <tr>
              <th>Ημ/νία</th>
              <th>Προέλευση</th>
              <th>Υλικό / Κωδικός</th>
              <th class="num">Ποσότητα</th>
              <th class="num">Τιμή Καθ.</th>
              <th class="num">Σύνολο Καθ.</th>
              <th class="num">Με ΦΠΑ</th>
            </tr>
          </thead>
          <tbody>
            ${mats.map((m) => {
              const q = Number(m.qty) || 0;
              const rn = q * (Number(m.unitNetPrice) || 0);
              const rg = q * (Number(m.unitGrossPrice) || 0);
              const origLabel = m.origin === 'return_to_edra'
                ? 'Επιστροφή Έδρα'
                : (m.origin === 'edra' ? 'Από Έδρα' : 'Από Έμπορο');
              return `
                <tr>
                  <td>${S.formatDateGR(m.date)}</td>
                  <td>${origLabel}</td>
                  <td>${S.escapeHtml(m.description)}${m.catalogCode ? ' [' + S.escapeHtml(m.catalogCode) + ']' : ''}</td>
                  <td class="num">${q} ${S.escapeHtml(m.unit || '')}</td>
                  <td class="num">${(Number(m.unitNetPrice) || 0).toFixed(2)} €</td>
                  <td class="num"><strong>${S.formatMoney(rn)}</strong></td>
                  <td class="num">${S.formatMoney(rg)}</td>
                </tr>
              `;
            }).join('')}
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
    `;
  }

  function buildOrderSection(project) {
    const order = project.materialOrder || { items: [], aneuChecked: false, aneuText: '' };
    const items = order.items || [];
    const showAneu = Boolean(order.aneuChecked && (order.aneuText || '').trim());

    return `
      <div class="print-section">
        <h2>Λίστα Παραγγελίας Υλικών</h2>
        ${(order.supplierName || order.deliveryNote) ? `
          <div style="margin-bottom:10px; font-size:9.5pt;">
            ${order.supplierName ? `<strong>Προς Έμπορο:</strong> ${S.escapeHtml(order.supplierName)} &nbsp;&nbsp;` : ''}
            ${order.deliveryNote ? `<strong>Σημείωση:</strong> ${S.escapeHtml(order.deliveryNote)}` : ''}
          </div>
        ` : ''}
        ${items.length === 0 ? '<p>Δεν υπάρχουν είδη στην παραγγελία.</p>' : `
          <table class="print-table">
            <thead>
              <tr>
                <th style="width:45px;">#</th>
                <th>Περιγραφή Υλικού</th>
                <th class="num" style="width:130px;">Ποσότητα</th>
              </tr>
            </thead>
            <tbody>
              ${items.map((it, idx) => `
                <tr>
                  <td>${idx + 1}</td>
                  <td>
                    ${it.code ? `<strong>[${S.escapeHtml(it.code)}]</strong> ` : ''}${S.escapeHtml(it.description)}
                    ${it.note ? `<div style="font-size:8.5pt; color:#475569;">${S.escapeHtml(it.note)}</div>` : ''}
                  </td>
                  <td class="num"><strong>${it.qty} ${S.escapeHtml(it.unit || '')}</strong></td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `}
        ${showAneu ? `
          <div style="margin-top:16px; padding:10px 14px; border:2px solid #0f172a; border-radius:6px; font-size:11pt; font-weight:700;">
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

  function printReport(project, mode, opts) {
    const sheet = document.getElementById('print-sheet');
    if (!sheet || !project) return;
    const stats = S.computeProjectStats(project);

    let html = '';
    if (mode === 'sockets_sheet') {
      html = buildSocketsSheetReport(project, opts && opts.sheetId);
    } else if (mode === 'sockets_all') {
      html = buildSocketsAllReport(project);
    } else if (mode === 'income') {
      html = buildHeader(project, 'Πληρωμές Εσόδων', true) + buildIncomeSection(project, stats);
    } else if (mode === 'transactions') {
      html = buildHeader(project, 'Όλες οι Συναλλαγές', true) + buildAllTransactionsSection(project, stats);
    } else if (mode === 'materials') {
      html = buildHeader(project, 'Αναφορά Υλικών Έργου', true) + buildMaterialsSection(project);
    } else if (mode === 'order') {
      // Order print: NO budget/prices, shows "Άνευ..." ONLY if ticked
      html = buildHeader(project, 'Παραγγελία Υλικών', false) + buildOrderSection(project);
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
        <span>Ημερολόγιο Έργου</span>
        <span>${S.escapeHtml(project.name)} • ${S.formatDateGR(S.todayISO())}</span>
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
