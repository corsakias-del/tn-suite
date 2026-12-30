/* =========================================================
   Tab: Υλικά Έργου (Από Έδρα / Από Έμπορο + Excel Βάση Τιμών)
   - Standalone reference report (no cashflow double-counting)
   - Live smart fuzzy suggestions + learned Alias memory
   - 100% offline .xlsx / .csv catalog update (latest price wins)
   ========================================================= */

window.RenderMaterials = (function () {
  const S = window.AppState;
  const MC = window.MaterialCatalog;

  let originDraft = 'edra'; // 'edra' | 'emporos'
  let priceInputMode = 'net'; // 'net' | 'gross'
  let originFilter = 'all'; // 'all' | 'edra' | 'emporos'
  let subUnitFilter = 'all';
  let matchedCatalogItem = null;
  let typedQueryAtMatch = '';

  function checkCatalogFreshness(catalog) {
    if (!catalog || !catalog.updatedAt) {
      return { isStale: false, reason: '' };
    }
    const now = new Date();
    const updated = new Date(catalog.updatedAt + 'T12:00:00');
    if (isNaN(updated.getTime())) return { isStale: false, reason: '' };
    const diffDays = Math.floor((now.getTime() - updated.getTime()) / (1000 * 60 * 60 * 24));
    const yearChanged = updated.getFullYear() < now.getFullYear();
    if (yearChanged) {
      return {
        isStale: true,
        reason: `Η βάση τιμών είναι από το ${updated.getFullYear()} (αλλαγή έτους) — προτείνεται ενημέρωση Excel για νέα υλικά.`
      };
    }
    if (diffDays > 90) {
      return {
        isStale: true,
        reason: `Έχουν περάσει ${diffDays} ημέρες (> 1 τρίμηνο) από την τελευταία ενημέρωση της βάσης τιμών.`
      };
    }
    return { isStale: false, reason: '' };
  }

  function render(container, project) {
    if (!Array.isArray(project.materials)) project.materials = [];
    const st = S.get();
    const catalog = st.materialCatalog || { sourceFile: '', updatedAt: '', items: [] };
    const aliases = st.materialAliases || {};
    const subUnits = project.subUnits || [];

    if (subUnitFilter !== 'all' && subUnitFilter !== '__general__' && !subUnits.some((u) => u.id === subUnitFilter)) {
      subUnitFilter = 'all';
    }

    const filteredMaterials = project.materials.filter((m) => {
      if (originFilter === 'pending_price' && !m.pendingPrice) return false;
      if (originFilter === 'edra' && m.origin !== 'edra') return false;
      if (originFilter === 'emporos' && m.origin !== 'emporos') return false;
      if (originFilter === 'return_to_edra' && m.origin !== 'return_to_edra') return false;
      if (subUnitFilter === '__general__' && m.subUnitId) return false;
      if (subUnitFilter !== 'all' && subUnitFilter !== '__general__' && m.subUnitId !== subUnitFilter) return false;
      return true;
    });
    const pendingPriceCount = project.materials.filter((m) => m.pendingPrice).length;
    const returnCount = project.materials.filter((m) => m.origin === 'return_to_edra').length;

    // Compute totals (all project materials; returns have negative qty so they automatically reduce project net cost!)
    let edraNet = 0, edraGross = 0, emporosNet = 0, emporosGross = 0;
    project.materials.forEach((m) => {
      const qty = Number(m.qty) || 0;
      const netTotal = qty * (Number(m.unitNetPrice) || 0);
      const grossTotal = qty * (Number(m.unitGrossPrice) || 0);
      if (m.origin === 'edra' || m.origin === 'return_to_edra') {
        edraNet += netTotal;
        edraGross += grossTotal;
      } else {
        emporosNet += netTotal;
        emporosGross += grossTotal;
      }
    });
    const totalNet = edraNet + emporosNet;
    const totalGross = edraGross + emporosGross;

    const aliasEntries = Object.entries(aliases);
    const freshness = checkCatalogFreshness(catalog);
    const allCatalogCategories = Array.from(new Set(
      (catalog.items || []).map((x) => x && x.category).filter(Boolean)
        .concat((project.materials || []).map((m) => m && m.category).filter(Boolean))
    )).sort((a, b) => a.localeCompare(b, 'el'));

    container.innerHTML = `
      ${freshness.isStale ? `
        <div class="card card-highlight-amber" style="padding:10px 14px; margin-bottom:12px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <div style="font-size:0.83rem; color:#92400e;">
            <strong>⚠️ Ενημέρωση Βάσης Τιμών:</strong> ${S.escapeHtml(freshness.reason)}
            <span style="display:block; font-size:0.76rem; color:var(--ink-secondary);">Τα ήδη καταχωρημένα υλικά κρατούν κλειδωμένη την τιμή της στιγμής που μπήκαν.</span>
          </div>
        </div>
      ` : ''}
      <!-- Top Summary KPIs (Reference Report) -->
      <div class="grid-3" style="margin-bottom:14px;">
        <div class="kpi-card">
          <div class="kpi-label">🏠 Υλικά Από Έδρα</div>
          <div class="kpi-value text-primary">${S.formatMoney(edraNet)}</div>
          <div class="kpi-sub">Με ΦΠΑ 24%: <strong>${S.formatMoney(edraGross)}</strong></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">🏪 Υλικά Από Έμπορο</div>
          <div class="kpi-value text-amber">${S.formatMoney(emporosNet)}</div>
          <div class="kpi-sub">Με ΦΠΑ 24%: <strong>${S.formatMoney(emporosGross)}</strong></div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">📦 Σύνολο Υλικών (Αναφορά)</div>
          <div class="kpi-value text-emerald">${S.formatMoney(totalNet)}</div>
          <div class="kpi-sub">Με ΦΠΑ 24%: <strong>${S.formatMoney(totalGross)}</strong> • ${project.materials.length} εγγραφές</div>
        </div>
      </div>

      <!-- Add Material Form with Smart Excel Matching -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">📦 Εισαγωγή Υλικού προς το Έργο</h2>
            <p class="card-subtitle">Πληκτρολογήστε περιγραφικά (π.χ. <em>«3x2,5 νυμ»</em>) ή κωδικό — προτείνονται αυτόματα τιμές από το Excel (ή βάλτε χειροκίνητα)</p>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" id="mat-browse-catalog" class="btn btn-outline btn-xs">🔍 Κατάλογος (${catalog.items.length})</button>
            <button type="button" id="mat-print-btn" class="btn btn-outline btn-xs">🖨️ Print Υλικών</button>
          </div>
        </div>

        <form id="form-add-material">
          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label">Προέλευση Υλικού</label>
              <div class="seg-group">
                <button type="button" class="seg-btn ${originDraft === 'edra' ? 'is-active' : ''}" data-mat-origin="edra">🏠 Από Έδρα</button>
                <button type="button" class="seg-btn ${originDraft === 'emporos' ? 'is-active' : ''}" data-mat-origin="emporos">🏪 Από Έμπορο</button>
              </div>
            </div>
            <div class="form-row">
              <label class="form-label" for="mat-date">Ημερομηνία Μεταφοράς</label>
              <input id="mat-date" type="date" class="form-input" value="${S.todayISO()}" />
            </div>
          </div>

          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="mat-category">Κατηγορία Υλικού (φιλτράρει &amp; τις προτάσεις)</label>
              <select id="mat-category" class="form-select">
                <option value="">Όλες οι κατηγορίες (αυτόματη αντιστοίχιση)</option>
                ${allCatalogCategories.map((c) => `<option value="${S.escapeHtml(c)}">${S.escapeHtml(c)}</option>`).join('')}
              </select>
            </div>
            <div class="form-row" style="position:relative;">
              <label class="form-label" for="mat-desc">Υλικό / Περιγραφή ή Κωδικός *</label>
              <input id="mat-desc" class="form-input" autocomplete="off" required placeholder="π.χ. καλώδιο 3x1,5 νυμ, πρίζα σούκο, K028..." />
            </div>
          </div>
          <div id="mat-matched-pill" style="margin-bottom:6px;"></div>
          <!-- Live Smart Suggestions from Excel -->
          <div id="mat-suggestions" style="margin-bottom:8px; display:flex; flex-direction:column; gap:6px;"></div>

          <div class="form-grid-2">
            <div style="display:grid; grid-template-columns: 1fr 110px; gap:8px;">
              <div class="form-row">
                <label class="form-label" for="mat-qty">Ποσότητα *</label>
                <input id="mat-qty" type="number" step="0.01" min="0.01" class="form-input" required placeholder="π.χ. 50" value="1" />
              </div>
              <div class="form-row">
                <label class="form-label" for="mat-unit">Μ.Μ.</label>
                <input id="mat-unit" class="form-input" placeholder="ΤΕΜ / ΜΕΤ" value="ΤΕΜ" />
              </div>
            </div>

            <div class="form-row">
              <label class="form-label" for="mat-price">
                Τιμή Μονάδας (€) —
                <button type="button" id="mat-toggle-price-mode" class="btn btn-outline btn-xs" style="margin-left:4px; padding:1px 6px;">
                  ${priceInputMode === 'net' ? 'Καθαρή (προ ΦΠΑ)' : 'Με ΦΠΑ (24%)'} ⇄
                </button>
              </label>
              <input id="mat-price" type="number" step="0.0001" min="0" class="form-input" placeholder="0.00 (αυτόματα από Excel ή χειροκίνητα)" />
            </div>
          </div>

          <div class="form-grid-2">
            ${subUnits.length > 0 ? `
              <div class="form-row">
                <label class="form-label" for="mat-subunit">Master / Εργολάβος ή Ιδιοκτήτης / Τμήμα</label>
                <select id="mat-subunit" class="form-select" style="font-weight:600;">
                  <option value="">👑 Master / Εργολάβος</option>
                  ${subUnits.map((u) => `<option value="${u.id}">👤 ${S.escapeHtml(u.label)}${u.ownerName ? ' — ' + S.escapeHtml(u.ownerName) : ''}</option>`).join('')}
                </select>
              </div>
            ` : ''}
            <div class="form-row">
              <label class="form-label" for="mat-note">Σημείωση (προαιρετικό)</label>
              <input id="mat-note" class="form-input" placeholder="π.χ. Κουζίνα, 2η μεταφορά..." />
            </div>
          </div>

          <div style="display:flex; flex-wrap:wrap; gap:14px; align-items:center; margin-bottom:10px; font-size:0.82rem; font-weight:600;">
            <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer; color:#92400e;">
              <input id="mat-pending-price" type="checkbox" />
              ⏳ Δεν βρέθηκε / Εκκρεμεί τιμή (θα οριστεί αργότερα)
            </label>
            <div style="display:inline-flex; align-items:center; gap:6px;">
              <label for="mat-manual-code" style="color:var(--ink-secondary); white-space:nowrap;">Κωδ. Εμπόρου (προαιρ. αντιστοίχιση):</label>
              <input id="mat-manual-code" class="form-input" style="width:130px; padding:4px 8px; font-size:0.82rem;" placeholder="π.χ. K028" />
            </div>
          </div>

          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <span style="font-size:0.76rem; color:var(--ink-muted);">
              Ενημερώνει <strong>αυτόματα την Αποθήκη Έδρας</strong> βάσει προέλευσης — δεν διπλοχρεώνει τα έξοδα Vision Board.
            </span>
            <button type="submit" class="btn btn-primary">+ Καταχώρηση Υλικού</button>
          </div>
        </form>
      </section>

      <!-- Project Materials Table -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Αναφορά Υλικών Έργου (${filteredMaterials.length})</h2>
            <p class="card-subtitle">Όλα τα υλικά που μεταφέρθηκαν στο έργο με ποσότητες και κλειδωμένες τιμές</p>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            <label class="btn btn-emerald btn-xs" style="cursor:pointer;" title="Εισάγει ΜΟΝΟ τις γραμμές με Ποσότητα > 0 από έτοιμο Excel έργου (π.χ. παλιότερη καταμέτρηση)">
              📥 Εισαγωγή Λίστας Έργου (.xlsx/.csv)
              <input id="mat-import-project-excel" type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden />
            </label>
            <button type="button" class="btn btn-xs ${originFilter === 'all' ? 'btn-primary' : 'btn-outline'}" data-mat-orig-filter="all">Όλα</button>
            <button type="button" class="btn btn-xs ${originFilter === 'edra' ? 'btn-primary' : 'btn-outline'}" data-mat-orig-filter="edra">🏠 Από Έδρα</button>
            <button type="button" class="btn btn-xs ${originFilter === 'emporos' ? 'btn-primary' : 'btn-outline'}" data-mat-orig-filter="emporos">🏪 Από Έμπορο</button>
            ${returnCount > 0 ? `<button type="button" class="btn btn-xs ${originFilter === 'return_to_edra' ? 'btn-emerald' : 'btn-outline'}" data-mat-orig-filter="return_to_edra">↩️ Επιστροφές (${returnCount})</button>` : ''}
            ${pendingPriceCount > 0 ? `<button type="button" class="btn btn-xs ${originFilter === 'pending_price' ? 'btn-amber' : 'btn-outline'}" data-mat-orig-filter="pending_price">⏳ Εκκρεμή Τιμής (${pendingPriceCount})</button>` : ''}
            ${project.materials.some((m) => m.catalogCode) ? '<button type="button" id="mat-refresh-prices" class="btn btn-outline btn-xs" title="Ενημέρωση μόνο εκκρεμών/ξεκλείδωτων υλικών (ή επιλογή ανανέωσης κλειδωμένων)">🔄 Έλεγχος Τιμών Βάσης</button>' : ''}
          </div>
        </div>
        <div style="font-size:0.76rem; color:var(--ink-secondary); background:#ecfdf5; border:1px solid #a7f3d0; border-radius:8px; padding:7px 10px; margin-bottom:10px;">
          <strong>📥 Εισαγωγή Λίστας Έργου από Excel:</strong> Χρησιμοποιήστε το για να φέρετε έτοιμη καταμέτρηση υλικών (π.χ. παλιότερο αρχείο έργου). Διαβάζει <strong>ΜΟΝΟ όσες γραμμές έχουν Ποσότητα &gt; 0</strong> και τις περνάει στο <strong>τρέχον έργο</strong> με τιμές της πιο πρόσφατης βάσης (κλειδωμένες 🔒).
        </div>

        ${subUnits.length > 0 ? `
          <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-bottom:10px;">
            <span style="font-size:0.78rem; color:var(--ink-muted); font-weight:600;">Τμήμα:</span>
            <button type="button" class="btn btn-xs ${subUnitFilter === 'all' ? 'btn-primary' : 'btn-outline'}" data-mat-su-filter="all">Όλα</button>
            <button type="button" class="btn btn-xs ${subUnitFilter === '__general__' ? 'btn-amber' : 'btn-outline'}" data-mat-su-filter="__general__">👑 Master / Εργολάβος</button>
            ${subUnits.map((u) => `
              <button type="button" class="btn btn-xs ${subUnitFilter === u.id ? 'btn-primary' : 'btn-outline'}" data-mat-su-filter="${u.id}">
                👤 ${S.escapeHtml(u.label)}
              </button>
            `).join('')}
          </div>
        ` : ''}

        ${filteredMaterials.length === 0 ? `
          <div class="empty-state">Δεν έχουν καταχωρηθεί υλικά σε αυτή την προβολή.</div>
        ` : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Ημ/νία</th>
                  <th>Προέλευση</th>
                  <th>Υλικό / Αντιστοίχιση Excel</th>
                  <th class="num">Ποσότητα</th>
                  <th class="num">Τιμή Καθ.</th>
                  <th class="num">Σύνολο Καθ.</th>
                  <th class="num">Με ΦΠΑ</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${filteredMaterials.map((m) => {
                  const qty = Number(m.qty) || 0;
                  const rowNet = qty * (Number(m.unitNetPrice) || 0);
                  const rowGross = qty * (Number(m.unitGrossPrice) || 0);
                  const suLabel = S.getSubUnitLabel(project, m.subUnitId);
                  return `
                    <tr style="${m.origin === 'return_to_edra' ? 'background:#ecfdf5;' : ''}">
                      <td style="white-space:nowrap;">${S.formatDateGR(m.date)}</td>
                      <td>
                        <span class="pill ${m.origin === 'return_to_edra' ? 'pill-green' : (m.origin === 'edra' ? 'pill-blue' : 'pill-amber')}">
                          ${m.origin === 'return_to_edra' ? '↩️ Επιστροφή Έδρα' : (m.origin === 'edra' ? '🏠 Έδρα' : '🏪 Έμπορος')}
                        </span>
                      </td>
                      <td>
                        <strong>${S.escapeHtml(m.description)}</strong>
                        ${suLabel
                          ? `<span class="pill pill-violet" style="margin-left:4px; font-size:0.7rem;">👤 ${S.escapeHtml(suLabel)}</span>`
                          : (subUnits.length > 0 ? '<span class="pill pill-amber" style="margin-left:4px; font-size:0.7rem;">👑 Master</span>' : '')}
                        ${m.pendingPrice
                          ? '<div style="margin-top:3px;"><span class="pill pill-amber" style="font-size:0.72rem;">⏳ Εκκρεμεί τιμή / αντιστοίχιση</span> <button type="button" class="btn btn-outline btn-xs" data-resolve-mat="' + m.id + '">🔗 Ορισμός Τιμής</button></div>'
                          : (m.catalogCode
                            ? `<div style="font-size:0.74rem; color:var(--emerald);">🔒 [${S.escapeHtml(m.catalogCode)}]: ${S.escapeHtml(m.catalogDesc || '')} ${m.priceMonthYear ? '(' + S.escapeHtml(m.priceMonthYear) + ')' : ''} ${m.priceLockedAt ? '• Κλειδώθηκε ' + S.formatDateGR(m.priceLockedAt) : ''}</div>`
                            : '<div style="font-size:0.73rem; color:var(--ink-muted);">🔒 Χειροκίνητη τιμή' + (m.priceLockedAt ? ' (' + S.formatDateGR(m.priceLockedAt) + ')' : '') + '</div>')}
                        ${m.note ? `<div style="font-size:0.74rem; color:var(--ink-secondary);">📝 ${S.escapeHtml(m.note)}</div>` : ''}
                      </td>
                      <td class="num" style="white-space:nowrap;"><strong>${qty}</strong> ${S.escapeHtml(m.unit || '')}</td>
                      <td class="num" style="white-space:nowrap;">${(Number(m.unitNetPrice) || 0).toFixed(2)} €</td>
                      <td class="num" style="white-space:nowrap;"><strong>${S.formatMoney(rowNet)}</strong></td>
                      <td class="num" style="white-space:nowrap; color:var(--ink-secondary);">${S.formatMoney(rowGross)}</td>
                      <td class="num" style="white-space:nowrap;">
                        <button type="button" class="btn btn-outline btn-xs" data-edit-mat="${m.id}" title="Επεξεργασία ημερομηνίας, ποσότητας ή τιμής">✎</button>
                        ${m.origin !== 'return_to_edra' && qty > 0 ? `<button type="button" class="btn btn-outline btn-xs" data-return-mat="${m.id}" title="Επιστροφή περίσσιου υλικού στην Αποθήκη Έδρας">↩️</button>` : ''}
                        <button type="button" class="btn btn-danger-soft btn-xs" data-del-mat="${m.id}" title="Διαγραφή">✕</button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>

      <!-- Excel Price Base & Alias Memory Manager -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">📊 Βάση Τιμών Excel (Master Τιμοκατάλογος) &amp; Μνήμη Αντιστοιχίσεων</h2>
            <p class="card-subtitle">
              Ενεργή βάση: <strong>${S.escapeHtml(catalog.sourceFile || 'Καμία')}</strong> •
              <strong>${catalog.items.length}</strong> είδη •
              Ενημέρωση: ${S.escapeHtml(catalog.updatedAt || '—')}
            </p>
          </div>
          <label class="btn btn-primary btn-sm" style="cursor:pointer;" title="Ενημερώνει ΜΟΝΟ τον γενικό τιμοκατάλογο προτάσεων (π.χ. Basi_Timon_2026_v29.xlsx) — ΔΕΝ προσθέτει υλικά στο έργο">
            📂 Ενημέρωση Βάσης Τιμών (Master Excel)
            <input id="mat-upload-excel" type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden />
          </label>
        </div>

        <div style="font-size:0.79rem; color:var(--ink-secondary); background:#eff6ff; border:1px solid #bfdbfe; border-radius:8px; padding:8px 10px; margin-bottom:10px;">
          <strong>📂 Ενημέρωση Βάσης Τιμών (Master Excel):</strong> Εδώ ανεβάζετε τη νεότερη <code>Basi_Timon_2026_vXX.xlsx</code>. Ενημερώνει <strong>ΜΟΝΟ τον τιμοκατάλογο προτάσεων</strong> (κρατάει την πιο πρόσφατη τιμή ανά κωδικό) για <strong>μελλοντικές καταχωρήσεις</strong>. <u>Δεν</u> περνάει ποσότητες στο έργο και <u>δεν</u> πειράζει τις ήδη κλειδωμένες τιμές των υλικών σας!
        </div>

        ${aliasEntries.length > 0 ? `
          <div style="margin-top:8px; padding-top:10px; border-top:1px solid var(--border);">
            <div style="font-weight:700; font-size:0.82rem; margin-bottom:6px;">Αποθηκευμένες Αντιστοιχίσεις (Μνήμη Alias: ${aliasEntries.length})</div>
            <div class="pill-list">
              ${aliasEntries.map(([aliasKey, code]) => `
                <span class="pill pill-slate">
                  «${S.escapeHtml(aliasKey)}» → <strong>${S.escapeHtml(code)}</strong>
                  <button type="button" class="pill-remove" data-del-alias="${S.escapeHtml(aliasKey)}" title="Αφαίρεση αντιστοίχισης">×</button>
                </span>
              `).join('')}
            </div>
          </div>
        ` : ''}
      </section>
    `;

    // Origin toggle
    container.querySelectorAll('[data-mat-origin]').forEach((btn) => {
      btn.addEventListener('click', () => {
        originDraft = btn.getAttribute('data-mat-origin');
        container.querySelectorAll('[data-mat-origin]').forEach((b) => {
          b.classList.toggle('is-active', b.getAttribute('data-mat-origin') === originDraft);
        });
      });
    });

    // Price mode toggle (net vs gross)
    const priceInput = container.querySelector('#mat-price');
    const toggleModeBtn = container.querySelector('#mat-toggle-price-mode');
    toggleModeBtn.addEventListener('click', () => {
      priceInputMode = priceInputMode === 'net' ? 'gross' : 'net';
      toggleModeBtn.textContent = (priceInputMode === 'net' ? 'Καθαρή (προ ΦΠΑ)' : 'Με ΦΠΑ (24%)') + ' ⇄';
      if (matchedCatalogItem) {
        priceInput.value = priceInputMode === 'net'
          ? matchedCatalogItem.netPrice.toFixed(4)
          : matchedCatalogItem.grossPrice.toFixed(4);
      }
    });

    // Live Smart Suggestions while typing (filtered by selected category if any)
    const catSelect = container.querySelector('#mat-category');
    const descInput = container.querySelector('#mat-desc');
    const unitInput = container.querySelector('#mat-unit');
    const suggBox = container.querySelector('#mat-suggestions');
    const matchedPillBox = container.querySelector('#mat-matched-pill');

    function updateMatchedPill() {
      if (!matchedCatalogItem) {
        matchedPillBox.innerHTML = '';
        return;
      }
      matchedPillBox.innerHTML = `
        <span class="pill pill-green" style="font-size:0.78rem;">
          ✓ Αντιστοιχίστηκε: [${S.escapeHtml(matchedCatalogItem.code)}] ${S.escapeHtml(matchedCatalogItem.description)}
          • Καθαρή: ${matchedCatalogItem.netPrice.toFixed(2)} € (Με ΦΠΑ: ${matchedCatalogItem.grossPrice.toFixed(2)} €)
          <button type="button" class="pill-remove" id="btn-clear-mat-match" title="Αποσύνδεση">×</button>
        </span>
      `;
      const clr = matchedPillBox.querySelector('#btn-clear-mat-match');
      if (clr) {
        clr.addEventListener('click', () => {
          matchedCatalogItem = null;
          updateMatchedPill();
        });
      }
    }

    function applyCatalogMatch(item, rawQuery) {
      matchedCatalogItem = item;
      typedQueryAtMatch = rawQuery || descInput.value.trim();
      unitInput.value = item.unit || 'ΤΕΜ';
      if (catSelect && item.category) catSelect.value = item.category;
      priceInput.value = priceInputMode === 'net'
        ? item.netPrice.toFixed(4)
        : item.grossPrice.toFixed(4);
      suggBox.innerHTML = '';
      updateMatchedPill();
    }

    function refreshSuggestions() {
      const q = descInput.value.trim();
      const chosenCat = catSelect ? catSelect.value : '';
      const pool = chosenCat ? catalog.items.filter((x) => x.category === chosenCat) : catalog.items;
      if (q.length < 2 && !chosenCat) {
        suggBox.innerHTML = '';
        return;
      }
      const matches = q.length >= 1
        ? MC.suggestMatches(q, pool, aliases, 6)
        : pool.slice(0, 6).map((item) => ({ item, isAliasMatch: false }));
      if (matches.length === 0) {
        suggBox.innerHTML = '<div style="font-size:0.78rem; color:var(--ink-muted); padding:4px 2px;">Δεν βρέθηκε πρόταση σε αυτή την κατηγορία — δοκιμάστε «Όλες οι κατηγορίες» ή βάλτε τιμή χειροκίνητα.</div>';
        return;
      }
      suggBox.innerHTML = matches.map((m, idx) => `
        <div class="check-item" style="padding:8px 10px; align-items:center; background:${m.isAliasMatch ? '#ecfdf5' : '#f8fafc'}; border-color:${m.isAliasMatch ? '#6ee7b7' : 'var(--border-strong)'};">
          <div class="check-body">
            <div style="font-weight:700; font-size:0.84rem;">
              ${m.isAliasMatch ? '<span class="pill pill-green" style="padding:1px 6px; font-size:0.68rem; margin-right:4px;">★ Μνήμη</span>' : ''}
              <span style="color:var(--primary);">[${S.escapeHtml(m.item.code)}]</span>
              ${S.escapeHtml(m.item.description)}
            </div>
            <div class="check-meta">
              <span>${S.escapeHtml(m.item.category)}</span>
              ${m.item.monthYear ? `<span>• 📅 ${S.escapeHtml(m.item.monthYear)}</span>` : ''}
              <span>• Καθαρή: <strong>${m.item.netPrice.toFixed(2)} €/${S.escapeHtml(m.item.unit)}</strong></span>
              <span>• Με ΦΠΑ: ${m.item.grossPrice.toFixed(2)} €</span>
            </div>
          </div>
          <button type="button" class="btn btn-emerald btn-xs" data-pick-sugg="${idx}">✓ Επιλογή</button>
        </div>
      `).join('');

      suggBox.querySelectorAll('[data-pick-sugg]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = Number(btn.getAttribute('data-pick-sugg'));
          if (matches[i]) {
            if (!descInput.value.trim()) descInput.value = matches[i].item.description;
            applyCatalogMatch(matches[i].item, descInput.value.trim());
          }
        });
      });
    }

    descInput.addEventListener('input', refreshSuggestions);
    if (catSelect) catSelect.addEventListener('change', refreshSuggestions);

    // Manual Catalog Browser Modal
    container.querySelector('#mat-browse-catalog').addEventListener('click', () => {
      const categories = Array.from(new Set(catalog.items.map((i) => i.category).filter(Boolean)));
      let catFilter = 'all';
      let searchQ = descInput.value.trim();

      function renderBrowser(dialog) {
        const list = catalog.items.filter((it) => {
          if (catFilter !== 'all' && it.category !== catFilter) return false;
          if (searchQ) {
            const hay = MC.normalizeText(`${it.code} ${it.description} ${it.note} ${it.category}`);
            const toks = MC.normalizeText(searchQ).split(/\s+/).filter(Boolean);
            return toks.every((t) => hay.includes(t));
          }
          return true;
        }).slice(0, 60);

        dialog.innerHTML = `
          <div class="modal-header">
            <h2>🔍 Κατάλογος Βάσης Τιμών (${catalog.items.length} είδη)</h2>
            <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
          </div>
          <div class="form-grid-2" style="margin-bottom:10px;">
            <input id="cat-search-inp" class="form-input" placeholder="Αναζήτηση κωδικού ή περιγραφής..." value="${S.escapeHtml(searchQ)}" />
            <select id="cat-group-sel" class="form-select">
              <option value="all">Όλες οι κατηγορίες</option>
              ${categories.map((c) => `<option value="${S.escapeHtml(c)}" ${catFilter === c ? 'selected' : ''}>${S.escapeHtml(c)}</option>`).join('')}
            </select>
          </div>
          <div class="check-list" style="max-height:360px; overflow-y:auto;">
            ${list.length === 0 ? '<div class="empty-state">Δεν βρέθηκαν είδη.</div>' : list.map((it) => `
              <div class="check-item" style="align-items:center; padding:8px 10px;">
                <div class="check-body">
                  <div style="font-weight:700; font-size:0.84rem;">
                    <span style="color:var(--primary);">[${S.escapeHtml(it.code)}]</span> ${S.escapeHtml(it.description)}
                  </div>
                  <div class="check-meta">
                    <span>Καθαρή: <strong>${it.netPrice.toFixed(2)} €/${S.escapeHtml(it.unit)}</strong></span>
                    <span>• Με ΦΠΑ: ${it.grossPrice.toFixed(2)} €</span>
                    ${it.monthYear ? `<span>• ${S.escapeHtml(it.monthYear)}</span>` : ''}
                  </div>
                </div>
                <button type="button" class="btn btn-emerald btn-xs" data-browser-pick="${S.escapeHtml(it.code)}">Επιλογή</button>
              </div>
            `).join('')}
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" data-close-modal>Κλείσιμο</button>
          </div>
        `;

        dialog.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', window.AppModals.close));
        const sInp = dialog.querySelector('#cat-search-inp');
        sInp.addEventListener('input', () => {
          searchQ = sInp.value;
          renderBrowser(dialog);
          const nextInp = dialog.querySelector('#cat-search-inp');
          if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(searchQ.length, searchQ.length); }
        });
        dialog.querySelector('#cat-group-sel').addEventListener('change', (ev) => {
          catFilter = ev.target.value;
          renderBrowser(dialog);
        });
        dialog.querySelectorAll('[data-browser-pick]').forEach((b) => {
          b.addEventListener('click', () => {
            const code = b.getAttribute('data-browser-pick');
            const found = catalog.items.find((x) => x.code === code);
            if (found) {
              const prevTyped = descInput.value.trim();
              if (!prevTyped) descInput.value = found.description;
              applyCatalogMatch(found, prevTyped || found.description);
              window.AppModals.close();
            }
          });
        });
      }

      window.AppModals.open('', renderBrowser);
    });

    // Submit Material Entry
    container.querySelector('#form-add-material').addEventListener('submit', (e) => {
      e.preventDefault();
      const desc = descInput.value.trim();
      const qty = Number(container.querySelector('#mat-qty').value) || 0;
      const unit = container.querySelector('#mat-unit').value.trim() || 'ΤΕΜ';
      const rawPrice = Number(priceInput.value) || 0;
      const date = container.querySelector('#mat-date').value || S.todayISO();
      const note = container.querySelector('#mat-note').value.trim();
      const suEl = container.querySelector('#mat-subunit');
      const isPendingChecked = container.querySelector('#mat-pending-price').checked;
      const manualSupplierCode = container.querySelector('#mat-manual-code').value.trim();

      if (!desc || !(qty > 0)) return;

      // If user typed a supplier code directly, look it up in Excel catalog (NEVER creates a new Excel row!)
      let resolvedMatch = matchedCatalogItem;
      if (!resolvedMatch && manualSupplierCode) {
        const normManual = MC.normalizeText(manualSupplierCode);
        resolvedMatch = catalog.items.find((x) => MC.normalizeText(x.code) === normManual) || null;
      }

      const vatRate = (resolvedMatch && resolvedMatch.vatRate) || 0.24;
      let effectiveRawPrice = rawPrice;
      if (effectiveRawPrice <= 0 && resolvedMatch && !isPendingChecked) {
        effectiveRawPrice = priceInputMode === 'gross' ? resolvedMatch.grossPrice : resolvedMatch.netPrice;
      }

      let unitNetPrice = effectiveRawPrice;
      let unitGrossPrice = effectiveRawPrice * (1 + vatRate);
      if (priceInputMode === 'gross') {
        unitGrossPrice = effectiveRawPrice;
        unitNetPrice = effectiveRawPrice / (1 + vatRate);
      }

      const pendingPrice = isPendingChecked || (!resolvedMatch && effectiveRawPrice <= 0);
      const linkedCode = resolvedMatch ? resolvedMatch.code : manualSupplierCode;
      const linkedDesc = resolvedMatch ? resolvedMatch.description : '';
      const linkedMonthYear = resolvedMatch ? resolvedMatch.monthYear : '';

      // Learn Alias mapping: description -> supplier code (existing or typed supplier code)
      if (linkedCode) {
        const phraseToLearn = typedQueryAtMatch || desc;
        const normKey = MC.normalizeText(phraseToLearn);
        const normCode = MC.normalizeText(linkedCode);
        if (normKey && normKey.length >= 2 && normKey !== normCode) {
          if (!st.materialAliases) st.materialAliases = {};
          st.materialAliases[normKey] = linkedCode;
        }
      }

      const newMat = {
        id: S.uid('mat'),
        date,
        origin: originDraft,
        category: (catSelect && catSelect.value) || (resolvedMatch && resolvedMatch.category) || '',
        description: desc,
        qty,
        unit,
        unitNetPrice: Math.round(unitNetPrice * 10000) / 10000,
        unitGrossPrice: Math.round(unitGrossPrice * 10000) / 10000,
        vatRate,
        pendingPrice,
        priceLocked: !pendingPrice,
        priceLockedAt: !pendingPrice ? S.todayISO() : '',
        priceSourceFile: resolvedMatch ? (catalog.sourceFile || '') : '',
        catalogCode: linkedCode,
        catalogDesc: linkedDesc,
        priceMonthYear: linkedMonthYear,
        subUnitId: suEl ? suEl.value : '',
        note,
        createdAt: new Date().toISOString()
      };
      project.materials.unshift(newMat);

      matchedCatalogItem = null;
      typedQueryAtMatch = '';
      S.persist();
      if (window.TNSync && typeof window.TNSync.syncImerologioMaterialChange === 'function') {
        window.TNSync.syncImerologioMaterialChange(project, 'add', newMat);
      }
      window.App.render();
      window.App.toast('Το υλικό καταχωρήθηκε & ενημερώθηκε αυτόματα η Αποθήκη ✓');
    });

    // Filters
    container.querySelectorAll('[data-mat-orig-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        originFilter = btn.getAttribute('data-mat-orig-filter');
        window.App.render();
      });
    });
    container.querySelectorAll('[data-mat-su-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        subUnitFilter = btn.getAttribute('data-mat-su-filter');
        window.App.render();
      });
    });

    // Price Snapshot Protection: NEVER overwrite locked historical prices unless explicitly confirmed!
    const refreshBtn = container.querySelector('#mat-refresh-prices');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', () => {
        const unlocked = project.materials.filter((m) => m.catalogCode && (m.pendingPrice || m.priceLocked === false));
        const lockedCount = project.materials.filter((m) => m.catalogCode && m.priceLocked !== false && !m.pendingPrice).length;
        let includeLocked = false;
        if (unlocked.length === 0 && lockedCount > 0) {
          includeLocked = confirm(
            `Όλα τα ${lockedCount} υλικά του έργου έχουν κλειδωμένη ιστορική τιμή της στιγμής που μπήκαν.\n\n` +
            `Θέλετε σίγουρα να ενημερώσετε τις τιμές τους από την τρέχουσα βάση (${catalog.sourceFile || 'Excel'});`
          );
          if (!includeLocked) return;
        }
        let updated = 0;
        project.materials.forEach((m) => {
          if (!m.catalogCode) return;
          if (!includeLocked && m.priceLocked !== false && !m.pendingPrice) return;
          const catItem = catalog.items.find((x) => x.code === m.catalogCode);
          if (catItem) {
            m.unitNetPrice = catItem.netPrice;
            m.unitGrossPrice = catItem.grossPrice;
            m.priceMonthYear = catItem.monthYear;
            m.pendingPrice = false;
            m.priceLocked = true;
            m.priceLockedAt = S.todayISO();
            m.priceSourceFile = catalog.sourceFile || '';
            updated++;
          }
        });
        S.persist();
        window.App.render();
        window.App.toast(updated > 0 ? `Ενημερώθηκαν & κλειδώθηκαν τιμές σε ${updated} υλικά` : 'Δεν υπήρχαν υλικά προς ενημέρωση');
      });
    }

    // Print Materials Report
    container.querySelector('#mat-print-btn').addEventListener('click', () => {
      window.AppPrint.printReport(project, 'materials');
    });

    // Resolve pending price item manually (or by picking from updated catalog)
    container.querySelectorAll('[data-resolve-mat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-resolve-mat');
        const mat = project.materials.find((x) => x.id === id);
        if (!mat) return;
        const sugg = MC.suggestMatches(mat.description, catalog.items, aliases, 5);
        window.AppModals.open(`
          <div class="modal-header">
            <h2>🔗 Ορισμός Τιμής / Αντιστοίχιση</h2>
            <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
          </div>
          <div style="font-weight:700; margin-bottom:10px;">${S.escapeHtml(mat.description)} (${mat.qty} ${S.escapeHtml(mat.unit)})</div>
          ${sugg.length > 0 ? `
            <div style="font-size:0.82rem; font-weight:600; margin-bottom:6px;">Προτάσεις από το τρέχον Excel:</div>
            <div class="check-list" style="margin-bottom:12px;">
              ${sugg.map((s, idx) => `
                <div class="check-item" style="align-items:center; padding:8px;">
                  <div class="check-body">
                    <div style="font-weight:700; font-size:0.84rem;">[${S.escapeHtml(s.item.code)}] ${S.escapeHtml(s.item.description)}</div>
                    <div class="check-meta">Καθαρή: <strong>${s.item.netPrice.toFixed(2)} €</strong> • Με ΦΠΑ: ${s.item.grossPrice.toFixed(2)} €</div>
                  </div>
                  <button type="button" class="btn btn-emerald btn-xs" data-pick-res="${idx}">✓ Επιλογή</button>
                </div>
              `).join('')}
            </div>
          ` : '<div style="font-size:0.82rem; color:var(--ink-muted); margin-bottom:10px;">Δεν βρέθηκε πρόταση στο Excel.</div>'}
          <form id="resolve-manual-form">
            <div class="form-grid-2">
              <div class="form-row">
                <label class="form-label" for="res-net-price">Καθαρή Τιμή Μονάδας (€) — χειροκίνητα</label>
                <input id="res-net-price" type="number" step="0.0001" min="0" class="form-input" placeholder="π.χ. 1.25" value="${mat.unitNetPrice > 0 ? mat.unitNetPrice : ''}" />
              </div>
              <div class="form-row">
                <label class="form-label" for="res-supplier-code">Αντιστοίχιση με Κωδικό Εμπόρου (Alias)</label>
                <input id="res-supplier-code" class="form-input" placeholder="π.χ. K028 (χωρίς νέα θέση στο Excel)" value="${S.escapeHtml(mat.catalogCode || '')}" />
              </div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
              <button type="submit" class="btn btn-primary">Αποθήκευση</button>
            </div>
          </form>
        `, (dialog) => {
          dialog.querySelectorAll('[data-pick-res]').forEach((b) => {
            b.addEventListener('click', () => {
              const item = sugg[Number(b.getAttribute('data-pick-res'))].item;
              mat.unitNetPrice = item.netPrice;
              mat.unitGrossPrice = item.grossPrice;
              mat.catalogCode = item.code;
              mat.catalogDesc = item.description;
              mat.priceMonthYear = item.monthYear;
              mat.pendingPrice = false;
              const normKey = MC.normalizeText(mat.description);
              if (normKey && normKey.length >= 2) {
                if (!st.materialAliases) st.materialAliases = {};
                st.materialAliases[normKey] = item.code;
              }
              S.persist();
              window.AppModals.close();
              window.App.render();
              window.App.toast('Αντιστοιχίστηκε & αποθηκεύτηκε στη Μνήμη!');
            });
          });
          dialog.querySelector('#resolve-manual-form').addEventListener('submit', (ev) => {
            ev.preventDefault();
            const npRaw = dialog.querySelector('#res-net-price').value.trim();
            const codeRaw = dialog.querySelector('#res-supplier-code').value.trim();
            let np = npRaw === '' ? NaN : Number(npRaw);

            if (codeRaw) {
              mat.catalogCode = codeRaw;
              const found = catalog.items.find((x) => MC.normalizeText(x.code) === MC.normalizeText(codeRaw));
              if (found) {
                mat.catalogDesc = found.description;
                mat.priceMonthYear = found.monthYear;
                if (isNaN(np) || np <= 0) np = found.netPrice;
              }
              const normKey = MC.normalizeText(mat.description);
              if (normKey && normKey.length >= 2) {
                if (!st.materialAliases) st.materialAliases = {};
                st.materialAliases[normKey] = codeRaw;
              }
            }

            if (!isNaN(np) && np > 0) {
              mat.unitNetPrice = Math.round(np * 10000) / 10000;
              mat.unitGrossPrice = Math.round(np * (1 + (mat.vatRate || 0.24)) * 10000) / 10000;
              mat.pendingPrice = false;
            }
            S.persist();
            window.AppModals.close();
            window.App.render();
            window.App.toast(codeRaw ? `Αποθηκεύτηκε αντιστοίχιση → ${codeRaw}` : 'Η τιμή αποθηκεύτηκε');
          });
        });
      });
    });

    // Edit material row (preserve / adjust original date, qty, price, origin, note)
    container.querySelectorAll('[data-edit-mat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-edit-mat');
        const mat = project.materials.find((x) => x.id === id);
        if (!mat) return;
        window.AppModals.open(`
          <div class="modal-header">
            <h2>✎ Επεξεργασία Υλικού Έργου</h2>
            <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
          </div>
          <form id="mat-edit-form">
            <div class="form-row">
              <label class="form-label" for="ed-mat-desc">Περιγραφή *</label>
              <input id="ed-mat-desc" class="form-input" value="${S.escapeHtml(mat.description || '')}" required />
            </div>
            <div class="form-grid-2">
              <div class="form-row">
                <label class="form-label" for="ed-mat-date">Ημερομηνία Εισαγωγής</label>
                <input id="ed-mat-date" type="date" class="form-input" value="${S.escapeHtml(mat.date || '')}" />
              </div>
              <div class="form-row">
                <label class="form-label" for="ed-mat-origin">Προέλευση</label>
                <select id="ed-mat-origin" class="form-select">
                  <option value="edra" ${mat.origin === 'edra' ? 'selected' : ''}>🏠 Από Έδρα</option>
                  <option value="emporos" ${mat.origin === 'emporos' ? 'selected' : ''}>🏪 Από Έμπορο</option>
                  <option value="return_to_edra" ${mat.origin === 'return_to_edra' ? 'selected' : ''}>↩️ Επιστροφή Έδρα</option>
                </select>
              </div>
            </div>
            <div class="form-grid-2">
              <div class="form-row">
                <label class="form-label" for="ed-mat-qty">Ποσότητα (${S.escapeHtml(mat.unit || 'ΤΕΜ')})</label>
                <input id="ed-mat-qty" type="number" step="0.01" class="form-input" value="${Number(mat.qty) || 0}" required />
              </div>
              <div class="form-row">
                <label class="form-label" for="ed-mat-net">Τιμή Καθαρή (€)</label>
                <input id="ed-mat-net" type="number" step="0.0001" min="0" class="form-input" value="${Number(mat.unitNetPrice) || 0}" />
              </div>
            </div>
            <div class="form-row">
              <label class="form-label" for="ed-mat-cat">Κατηγορία Υλικού</label>
              <select id="ed-mat-cat" class="form-select">
                <option value="">(Αυτόματη από Βάση)</option>
                ${allCatalogCategories.map((c) => `<option value="${S.escapeHtml(c)}" ${mat.category === c ? 'selected' : ''}>${S.escapeHtml(c)}</option>`).join('')}
              </select>
            </div>
            <div class="form-row">
              <label class="form-label" for="ed-mat-note">Σημείωση</label>
              <input id="ed-mat-note" class="form-input" value="${S.escapeHtml(mat.note || '')}" />
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
              <button type="submit" class="btn btn-primary">Αποθήκευση</button>
            </div>
          </form>
        `, (dialog) => {
          dialog.querySelector('#mat-edit-form').addEventListener('submit', (ev) => {
            ev.preventDefault();
            const net = Number(dialog.querySelector('#ed-mat-net').value) || 0;
            const vatRate = Number(mat.vatRate) || 0.24;
            mat.description = dialog.querySelector('#ed-mat-desc').value.trim() || mat.description;
            mat.date = dialog.querySelector('#ed-mat-date').value || mat.date;
            mat.origin = dialog.querySelector('#ed-mat-origin').value;
            mat.category = dialog.querySelector('#ed-mat-cat').value || mat.category || '';
            mat.qty = Number(dialog.querySelector('#ed-mat-qty').value) || 0;
            mat.unitNetPrice = Math.round(net * 10000) / 10000;
            mat.unitGrossPrice = Math.round(net * (1 + vatRate) * 10000) / 10000;
            mat.note = dialog.querySelector('#ed-mat-note').value.trim();
            mat.updatedAt = new Date().toISOString();
            S.persist();
            if (window.TNSync && typeof window.TNSync.syncImerologioMaterialChange === 'function') {
              window.TNSync.syncImerologioMaterialChange(project, 'edit', mat);
            }
            window.AppModals.close();
            window.App.render();
            window.App.toast('Το υλικό & η Αποθήκη ενημερώθηκαν ✓');
          });
        });
      });
    });

    // Return surplus material from Project back to Warehouse (Αποθήκη Έδρας)
    container.querySelectorAll('[data-return-mat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-return-mat');
        const mat = project.materials.find((x) => x.id === id);
        if (!mat) return;
        window.AppModals.open(`
          <div class="modal-header">
            <div>
              <h2>↩️ Επιστροφή Υλικού στην Αποθήκη Έδρας</h2>
              <div style="font-size:0.78rem; color:var(--ink-muted);">${S.escapeHtml(mat.description)} (αρχική ποσότητα: ${mat.qty} ${S.escapeHtml(mat.unit || '')})</div>
            </div>
            <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
          </div>
          <form id="mat-return-form">
            <div class="form-grid-2">
              <div class="form-row">
                <label class="form-label" for="ret-qty">Ποσότητα που Επιστρέφει (${S.escapeHtml(mat.unit || 'ΤΕΜ')}) *</label>
                <input id="ret-qty" type="number" step="0.01" min="0.01" max="${mat.qty}" class="form-input" required placeholder="π.χ. 20" autofocus />
              </div>
              <div class="form-row">
                <label class="form-label" for="ret-date">Ημερομηνία Επιστροφής</label>
                <input id="ret-date" type="date" class="form-input" value="${S.todayISO()}" />
              </div>
            </div>
            <div class="form-row">
              <label class="form-label" for="ret-note">Σημείωση (προαιρετικό)</label>
              <input id="ret-note" class="form-input" placeholder="π.χ. Περίσσεψε από 2ο όροφο" />
            </div>
            <div style="font-size:0.78rem; color:#065f46; background:#ecfdf5; border:1px solid #a7f3d0; border-radius:8px; padding:8px 10px;">
              Μειώνει αυτόματα το κόστος υλικών αυτού του έργου και προστίθεται αυτόματα (+) στην <strong>Αποθήκη Έδρας</strong> στον συγχρονισμό!
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
              <button type="submit" class="btn btn-emerald">↩️ Καταχώρηση Επιστροφής</button>
            </div>
          </form>
        `, (dialog) => {
          dialog.querySelector('#mat-return-form').addEventListener('submit', (ev) => {
            ev.preventDefault();
            const rQty = Number(dialog.querySelector('#ret-qty').value) || 0;
            const rDate = dialog.querySelector('#ret-date').value || S.todayISO();
            const rNote = dialog.querySelector('#ret-note').value.trim();
            if (!(rQty > 0)) return;
            const retMat = {
              id: S.uid('matret'),
              date: rDate,
              origin: 'return_to_edra',
              returnedFromId: mat.id,
              category: mat.category || '',
              description: mat.description,
              qty: -Math.abs(rQty),
              unit: mat.unit || 'ΤΕΜ',
              unitNetPrice: mat.unitNetPrice || 0,
              unitGrossPrice: mat.unitGrossPrice || 0,
              vatRate: mat.vatRate || 0.24,
              pendingPrice: false,
              priceLocked: true,
              priceLockedAt: rDate,
              catalogCode: mat.catalogCode || '',
              catalogDesc: mat.catalogDesc || '',
              priceMonthYear: mat.priceMonthYear || '',
              subUnitId: mat.subUnitId || '',
              note: rNote || 'Επιστροφή περίσσιου υλικού στην Αποθήκη Έδρας',
              createdAt: new Date().toISOString()
            };
            project.materials.unshift(retMat);
            S.recordHistory(project, 'Επιστροφή στην Αποθήκη', `${mat.description}`, `+${rQty} ${mat.unit || ''} στην Έδρα`, rNote);
            S.persist();
            if (window.TNSync && typeof window.TNSync.syncImerologioMaterialChange === 'function') {
              window.TNSync.syncImerologioMaterialChange(project, 'return', retMat);
            }
            window.AppModals.close();
            window.App.render();
            window.App.toast(`Καταχωρήθηκε επιστροφή +${rQty} ${mat.unit || ''} & ενημερώθηκε η Αποθήκη ✓`);
          });
        });
      });
    });

    // Delete material row (with tombstone so Cloud Sync never resurrects it + sync removal to Αποθήκη)
    container.querySelectorAll('[data-del-mat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-mat');
        const removedMat = project.materials.find((m) => m.id === id) || { id };
        project.materials = project.materials.filter((m) => m.id !== id);
        S.markDeleted(id, project);
        S.persist();
        if (window.TNSync && typeof window.TNSync.syncImerologioMaterialChange === 'function') {
          window.TNSync.syncImerologioMaterialChange(project, 'delete', removedMat);
        }
        window.App.render();
      });
    });

    // Import Project Materials List from Excel (.xlsx / .csv) — imports ONLY rows with qty > 0
    container.querySelector('#mat-import-project-excel').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const rows = await MC.parseProjectMaterialsFile(file);
        if (!rows.length) {
          window.App.toast('Δεν βρέθηκαν γραμμές με Ποσότητα > 0 στο αρχείο');
          return;
        }
        window.AppModals.open(`
          <div class="modal-header">
            <div>
              <h2>📥 Εισαγωγή Υλικών Έργου από Excel</h2>
              <div style="font-size:0.78rem; color:var(--ink-muted);">${S.escapeHtml(file.name)} • Βρέθηκαν <strong>${rows.length}</strong> είδη με Ποσότητα &gt; 0</div>
            </div>
            <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
          </div>
          <form id="mat-imp-prj-form">
            <div class="form-grid-2">
              <div class="form-row">
                <label class="form-label" for="imp-prj-origin">Προέλευση Υλικών</label>
                <select id="imp-prj-origin" class="form-select">
                  <option value="edra">🏠 Από Έδρα</option>
                  <option value="emporos">🏪 Από Έμπορο</option>
                </select>
              </div>
              <div class="form-row">
                <label class="form-label" for="imp-prj-date">Ημερομηνία</label>
                <input id="imp-prj-date" type="date" class="form-input" value="${S.todayISO()}" />
              </div>
            </div>
            <div class="form-row">
              <label style="display:inline-flex; align-items:center; gap:7px; font-size:0.84rem; font-weight:600; cursor:pointer;">
                <input id="imp-use-latest-base" type="checkbox" checked />
                Χρήση τιμών από την πιο πρόσφατη Βάση Τιμών (${S.escapeHtml(catalog.sourceFile || 'τρέχουσα')}) όπου υπάρχει κωδικός — και κλείδωμα 🔒
              </label>
            </div>
            <div style="max-height:190px; overflow-y:auto; border:1px solid var(--border); border-radius:8px; padding:8px; background:var(--surface-alt); font-size:0.8rem; margin-bottom:10px;">
              ${rows.slice(0, 20).map((r) => `
                <div style="padding:2px 0; border-bottom:1px dashed var(--border);">
                  <strong>${r.qty} ${S.escapeHtml(r.unit)}</strong> — ${r.code ? '[' + S.escapeHtml(r.code) + '] ' : ''}${S.escapeHtml(r.description)}
                </div>
              `).join('')}
              ${rows.length > 20 ? `<div style="margin-top:4px; color:var(--ink-muted);">… και ακόμα ${rows.length - 20} είδη</div>` : ''}
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
              <button type="submit" class="btn btn-emerald">📥 Εισαγωγή ${rows.length} Υλικών στο Έργο</button>
            </div>
          </form>
        `, (dialog) => {
          dialog.querySelector('#mat-imp-prj-form').addEventListener('submit', (ev) => {
            ev.preventDefault();
            const impOrigin = dialog.querySelector('#imp-prj-origin').value;
            const impDate = dialog.querySelector('#imp-prj-date').value || S.todayISO();
            const useLatest = dialog.querySelector('#imp-use-latest-base').checked;

            const byCode = {};
            (catalog.items || []).forEach((it) => {
              if (it.code) byCode[String(it.code).trim().toUpperCase()] = it;
            });

            let matchedLatestCount = 0;
            rows.forEach((r) => {
              const cat = r.code ? byCode[String(r.code).trim().toUpperCase()] : null;
              const pickCat = useLatest && cat;
              if (pickCat) matchedLatestCount++;
              const vatRate = (pickCat ? cat.vatRate : r.vatRate) || 0.24;
              const netP = pickCat ? Number(cat.netPrice) : Number(r.fallbackNet || 0);
              const grossP = pickCat ? Number(cat.grossPrice) : (r.fallbackGross > 0 ? Number(r.fallbackGross) : netP * (1 + vatRate));
              const isPend = !(netP > 0);

              project.materials.unshift({
                id: S.uid('mat'),
                date: impDate,
                origin: impOrigin,
                description: pickCat ? cat.description : r.description,
                qty: r.qty,
                unit: (pickCat && cat.unit) || r.unit || 'ΤΕΜ',
                unitNetPrice: Math.round(netP * 10000) / 10000,
                unitGrossPrice: Math.round(grossP * 10000) / 10000,
                vatRate,
                pendingPrice: isPend,
                priceLocked: !isPend,
                priceLockedAt: !isPend ? impDate : '',
                priceSourceFile: pickCat ? (catalog.sourceFile || '') : file.name,
                catalogCode: r.code || '',
                catalogDesc: pickCat ? cat.description : r.description,
                priceMonthYear: (pickCat && cat.monthYear) || '',
                subUnitId: '',
                note: r.note || '',
                createdAt: new Date().toISOString()
              });
            });

            S.recordHistory(project, 'Εισαγωγή Υλικών από Excel', file.name, `${rows.length} είδη (${matchedLatestCount} με τιμή πρόσφατης βάσης)`, '');
            S.persist();
            if (window.TNSync && typeof window.TNSync.syncImerologioMaterialChange === 'function') {
              window.TNSync.syncImerologioMaterialChange(project, 'import', null);
            }
            window.AppModals.close();
            window.App.render();
            window.App.toast(`Εισήχθησαν ${rows.length} υλικά στο έργο & ενημερώθηκε η Αποθήκη ✓`);
          });
        });
      } catch (err) {
        console.error(err);
        window.App.toast('Σφάλμα ανάγνωσης λίστας έργου: ' + (err.message || ''));
      } finally {
        e.target.value = '';
      }
    });

    // Upload new Excel (.xlsx / .csv) 100% Offline!
    container.querySelector('#mat-upload-excel').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const isCsv = file.name.toLowerCase().endsWith('.csv');
        const parsedItems = isCsv
          ? await MC.parseCsvFile(file, 'Μυλωνάς')
          : await MC.parseXlsxFile(file, 'Μυλωνάς');

        if (!parsedItems.length) {
          window.App.toast('Δεν βρέθηκαν γραμμές υλικών στο αρχείο Excel');
          return;
        }

        const prevExcelFile = catalog.sourceFile || '—';
        const merged = MC.mergeCatalogItems(catalog.items, parsedItems);
        st.materialCatalog = {
          sourceFile: file.name,
          updatedAt: S.todayISO(),
          items: merged.items
        };
        S.recordGlobalHistory('Βάση Τιμών Excel', prevExcelFile, file.name, `+${merged.addedCount} νέα, ${merged.updatedCount} ενημερώσεις`);
        S.persist();
        window.App.render();
        window.App.toast(`Ενημερώθηκε η βάση! +${merged.addedCount} νέα, ${merged.updatedCount} ενημερώσεις (${merged.items.length} σύνολο)`);
      } catch (err) {
        console.error(err);
        window.App.toast('Σφάλμα ανάγνωσης Excel: ' + (err.message || 'Μη έγκυρο αρχείο'));
      }
    });

    // Delete alias (with tombstone so Cloud Sync never resurrects it)
    container.querySelectorAll('[data-del-alias]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-del-alias');
        if (st.materialAliases) delete st.materialAliases[key];
        S.markDeleted('alias:' + key);
        S.persist();
        window.App.render();
      });
    });
  }

  return { render };
})();
