/* =========================================================
   Αποθήκη Έδρας — Main UI Controller (Tabs, Modals, Print, CSV)
   ========================================================= */

window.ApothikiApp = (function () {
  const S = window.ApothikiState;
  const Xlsx = window.ApothikiXlsx;
  const SStore = window.ApothikiStorage;
  const Scanner = window.ApothikiScanner;

  let stockSearch = '';
  let stockCatFilter = 'all';
  let stockStatusFilter = 'all'; // 'all' | 'active' | 'low' | 'pos' | 'price_changed'
  let stockSortMode = 'category'; // 'category' (stable, never jumps!) | 'active_first'
  let ledgerTypeFilter = 'all';
  let ledgerSearch = '';
  let receiveDestination = 'warehouse'; // 'warehouse' | 'direct_project' | 'return_from_project'
  let receiveProjectName = '';

  function toast(msg) {
    const c = document.getElementById('toast-container');
    if (!c) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    c.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 2900);
  }

  /* ---------------- Modal Helpers ---------------- */
  function openModal(html, onMount) {
    const root = document.getElementById('modal-root');
    const dialog = document.getElementById('modal-dialog');
    dialog.innerHTML = html;
    root.hidden = false;
    document.body.style.overflow = 'hidden';
    dialog.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', closeModal));
    if (typeof onMount === 'function') onMount(dialog);
  }

  function closeModal() {
    const root = document.getElementById('modal-root');
    const dialog = document.getElementById('modal-dialog');
    root.hidden = true;
    dialog.innerHTML = '';
    document.body.style.overflow = '';
  }

  document.addEventListener('click', (e) => {
    if (e.target === document.getElementById('modal-root')) closeModal();
  });
  document.addEventListener('keydown', (e) => {
    const root = document.getElementById('modal-root');
    if (e.key === 'Escape' && root && !root.hidden) closeModal();
  });

  /* ---------------- Add / Movement Modal ---------------- */
  function getAllWarehouseCategories() {
    const st = S.get();
    const set = new Set(['Γενικά Υλικά']);
    ((st.catalog && st.catalog.items) || []).forEach((c) => { if (c && c.category) set.add(c.category); });
    (st.items || []).forEach((it) => { if (it && it.category) set.add(it.category); });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'el'));
  }

  function openAddMovementModal(prefillItem) {
    const st = S.get();
    const catalogItems = (st.catalog && st.catalog.items) || [];
    const allCats = getAllWarehouseCategories();
    const initCat = (prefillItem && prefillItem.category) || '';
    let pickedCat = null;

    openModal(`
      <div class="modal-header">
        <div>
          <h2>${prefillItem ? '➕ Νέα Κίνηση Υλικού' : '➕ Προσθήκη Υλικού / Κίνησης Αποθήκης'}</h2>
          <div style="font-size:0.78rem; color:var(--ink-muted);">Γράψτε ελεύθερα ή επιλέξτε από τη Βάση Τιμών (${catalogItems.length} είδη)</div>
        </div>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>

      <form id="ap-add-form">
        <div id="ap-similar-box" style="margin-bottom:8px;"></div>
        <div class="form-row">
          <label class="form-label" for="ap-desc">Περιγραφή Υλικού ή Κωδικός *</label>
          <input id="ap-desc" class="form-input" autocomplete="off" required value="${S.escapeHtml(prefillItem ? prefillItem.description : '')}" placeholder="π.χ. NYM 3x1.5, K028, πρίζα σούκο..." />
          <div id="ap-sugg-box" class="sugg-list"></div>
        </div>

        <div class="form-grid-2">
          <div class="form-row">
            <label class="form-label" for="ap-code">Κωδικός Εμπόρου (προαιρ.)</label>
            <input id="ap-code" class="form-input" value="${S.escapeHtml(prefillItem ? prefillItem.code : '')}" placeholder="π.χ. K028" />
          </div>
          <div class="form-row">
            <label class="form-label" for="ap-cat">Κατηγορία Υλικού</label>
            <select id="ap-cat" class="form-select">
              <option value="">— Επιλέξτε κατηγορία —</option>
              ${allCats.map((c) => `<option value="${S.escapeHtml(c)}" ${initCat === c ? 'selected' : ''}>${S.escapeHtml(c)}</option>`).join('')}
              <option value="__new__">➕ Νέα κατηγορία…</option>
            </select>
            <input id="ap-cat-custom" class="form-input" style="margin-top:6px; display:none;" placeholder="Όνομα νέας κατηγορίας..." />
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-row">
            <label class="form-label" for="ap-type">Τύπος Κίνησης *</label>
            <select id="ap-type" class="form-select">
              <option value="invoice_in">📥 Εισαγωγή από Τιμολόγιο (+)</option>
              <option value="manual_in">➕ Χειροκίνητη Προσθήκη στην Έδρα (+)</option>
              <option value="project_return_in">↩️ Επιστροφή από Έργο στην Αποθήκη (+)</option>
              <option value="direct_to_project">🚚 Τιμολόγιο Απευθείας σε Έργο (+ &amp; άμεση αφαίρεση)</option>
              <option value="manual_out">📤 Εξαγωγή Εκτός Έργου (−)</option>
              <option value="project_edra_out">🏗️ Μεταφορά σε Έργο από Έδρα (−)</option>
              <option value="mytimologio_out">🔧 Κατανάλωση Βλάβης / myTimologio (−)</option>
              <option value="set_balance">⚖️ Ορισμός Ακριβούς Τελικού Υπολοίπου (=)</option>
            </select>
          </div>
          <div style="display:grid; grid-template-columns: 1fr 90px; gap:8px;">
            <div class="form-row">
              <label class="form-label" for="ap-qty">Ποσότητα *</label>
              <input id="ap-qty" type="number" step="0.01" class="form-input" required placeholder="π.χ. 100" />
            </div>
            <div class="form-row">
              <label class="form-label" for="ap-unit">Μ.Μ.</label>
              <input id="ap-unit" class="form-input" value="${S.escapeHtml(prefillItem ? prefillItem.unit : 'ΤΕΜ')}" />
            </div>
          </div>
        </div>

        <div class="form-grid-2">
          <div class="form-row">
            <label class="form-label" for="ap-price">Ενδεικτική Καθαρή Τιμή (€)</label>
            <input id="ap-price" type="number" step="0.0001" min="0" class="form-input" value="${prefillItem && prefillItem.unitNetPrice ? prefillItem.unitNetPrice : ''}" placeholder="0.00" />
          </div>
          <div class="form-row">
            <label class="form-label" for="ap-date">Ημερομηνία</label>
            <input id="ap-date" type="date" class="form-input" value="${S.todayISO()}" />
          </div>
        </div>

        <div class="form-row">
          <label class="form-label" for="ap-note">Σημείωση / Τιμολόγιο / Έργο</label>
          <input id="ap-note" class="form-input" placeholder="π.χ. Τιμ. #1245 Μυλωνάς / Αρχική καταγραφή" />
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
          <button type="submit" class="btn btn-primary">Αποθήκευση Κίνησης</button>
        </div>
      </form>
    `, (dialog) => {
      const descInp = dialog.querySelector('#ap-desc');
      const codeInp = dialog.querySelector('#ap-code');
      const catSel = dialog.querySelector('#ap-cat');
      const catCustomInp = dialog.querySelector('#ap-cat-custom');
      const unitInp = dialog.querySelector('#ap-unit');
      const priceInp = dialog.querySelector('#ap-price');
      const suggBox = dialog.querySelector('#ap-sugg-box');
      const simBox = dialog.querySelector('#ap-similar-box');
      let pickedExistingItemId = prefillItem ? prefillItem.id : '';

      function refreshSimilarBanner() {
        if (!simBox || !S.findSimilarWarehouseItems) return;
        const dVal = descInp.value.trim();
        const cVal = codeInp.value.trim();
        if (dVal.length < 2 && cVal.length < 2) { simBox.innerHTML = ''; return; }
        // Auto-suggest category when user hasn't picked one manually
        if (S.suggestCategoryFromText && (!catSel.value || catSel.value === 'Γενικά Υλικά')) {
          const sCat = S.suggestCategoryFromText(dVal, cVal);
          if (sCat && Array.from(catSel.options).some((o) => o.value === sCat)) {
            catSel.value = sCat;
          }
        }
        const m = S.findSimilarWarehouseItems({ code: cVal, description: dVal, unit: unitInp.value.trim() });
        if (m.status === 'exact' && m.exactMatch) {
          const r = m.exactMatch.row;
          simBox.innerHTML = `
            <div style="background:#ecfdf5; border:1px solid #6ee7b7; color:#065f46; border-radius:9px; padding:7px 10px; font-size:0.78rem; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
              <span>✅ <strong>Αυτόματος συμψηφισμός</strong> με υπάρχον: <strong>${r.item.code ? '[' + S.escapeHtml(r.item.code) + '] ' : ''}${S.escapeHtml(r.item.description)}</strong> (Υπόλ: <strong>${S.formatQty(r.balance)} ${S.escapeHtml(r.item.unit)}</strong>)</span>
            </div>`;
        } else if (m.status === 'similar_confirm' && m.similarMatches.length > 0) {
          const top = m.similarMatches[0];
          const r = top.row;
          simBox.innerHTML = `
            <div style="background:#fffbeb; border:1px solid #fcd34d; color:#92400e; border-radius:9px; padding:7px 10px; font-size:0.78rem; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
              <span>🔍 <strong>Παρόμοιο είδος στην Αποθήκη:</strong> ${r.item.code ? '[' + S.escapeHtml(r.item.code) + '] ' : ''}${S.escapeHtml(r.item.description)} (Υπόλ: ${S.formatQty(r.balance)} ${S.escapeHtml(r.item.unit)} • ${S.escapeHtml((top.diffReasons || []).join(', '))})</span>
              <button type="button" id="ap-use-similar" class="btn btn-amber btn-xs">🔗 Χρήση &amp; Συμπλήρωση</button>
            </div>`;
          const uBtn = simBox.querySelector('#ap-use-similar');
          if (uBtn) {
            uBtn.addEventListener('click', () => {
              const real = S.ensureRealItemFromRow(r);
              pickedExistingItemId = real ? real.id : '';
              descInp.value = r.item.description;
              codeInp.value = r.item.code || codeInp.value;
              if (r.item.category && Array.from(catSel.options).some((o) => o.value === r.item.category)) catSel.value = r.item.category;
              unitInp.value = r.item.unit || unitInp.value;
              if (r.item.unitNetPrice > 0) priceInp.value = Number(r.item.unitNetPrice).toFixed(4);
              suggBox.innerHTML = '';
              refreshSimilarBanner();
            });
          }
        } else {
          simBox.innerHTML = '';
        }
      }

      catSel.addEventListener('change', () => {
        catCustomInp.style.display = catSel.value === '__new__' ? 'block' : 'none';
        if (catSel.value === '__new__') catCustomInp.focus();
      });

      codeInp.addEventListener('input', () => { pickedExistingItemId = ''; refreshSimilarBanner(); });

      descInp.addEventListener('input', () => {
        pickedExistingItemId = '';
        refreshSimilarBanner();
        const q = descInp.value.trim();
        if (q.length < 2) { suggBox.innerHTML = ''; return; }
        const chosenFilter = (catSel.value && catSel.value !== '__new__') ? catSel.value : '';
        const pool = chosenFilter ? catalogItems.filter((c) => c.category === chosenFilter) : catalogItems;
        const hits = Xlsx.suggestCatalog(q, pool.length ? pool : catalogItems, 5);
        if (!hits.length) { suggBox.innerHTML = ''; return; }
        suggBox.innerHTML = hits.map((it, idx) => `
          <div class="sugg-item">
            <div style="font-size:0.8rem;">
              <strong>[${S.escapeHtml(it.code)}]</strong> ${S.escapeHtml(it.description)}
              <div style="color:var(--ink-muted); font-size:0.74rem;">${S.escapeHtml(it.category || '')} • ${Number(it.netPrice || 0).toFixed(2)} €/${S.escapeHtml(it.unit)}</div>
            </div>
            <button type="button" class="btn btn-emerald btn-xs" data-pick-cat="${idx}">Επιλογή</button>
          </div>
        `).join('');
        suggBox.querySelectorAll('[data-pick-cat]').forEach((b) => {
          b.addEventListener('click', () => {
            pickedCat = hits[Number(b.getAttribute('data-pick-cat'))];
            descInp.value = pickedCat.description;
            codeInp.value = pickedCat.code || '';
            if (pickedCat.category) {
              catSel.value = pickedCat.category;
              catCustomInp.style.display = 'none';
            }
            unitInp.value = pickedCat.unit || 'ΤΕΜ';
            priceInp.value = Number(pickedCat.netPrice || 0).toFixed(4);
            suggBox.innerHTML = '';
          });
        });
      });

      dialog.querySelector('#ap-add-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const desc = descInp.value.trim();
        const code = codeInp.value.trim();
        const cat = catSel.value === '__new__' ? catCustomInp.value.trim() : catSel.value.trim();
        const type = dialog.querySelector('#ap-type').value;
        const qty = Number(dialog.querySelector('#ap-qty').value);
        const unit = unitInp.value.trim() || 'ΤΕΜ';
        const price = Number(priceInp.value) || 0;
        const date = dialog.querySelector('#ap-date').value || S.todayISO();
        const note = dialog.querySelector('#ap-note').value.trim();

        if (!desc || isNaN(qty)) return;

        let item = null;
        if (pickedExistingItemId) {
          item = S.get().items.find((x) => x.id === pickedExistingItemId) || null;
        }
        if (!item && S.findSimilarWarehouseItems) {
          const simCheck = S.findSimilarWarehouseItems({ code, description: desc, unit });
          if (simCheck.status === 'similar_confirm' && simCheck.similarMatches.length > 0) {
            const top = simCheck.similarMatches[0];
            const r = top.row;
            const diffs = (top.diffReasons || []).join(', ');
            const mergeYes = confirm(
              `Βρέθηκε παρόμοιο είδος στην Αποθήκη:\n` +
              `${r.item.code ? '[' + r.item.code + '] ' : ''}${r.item.description} (Υπόλοιπο: ${S.formatQty(r.balance)} ${r.item.unit})\n` +
              `Διαφορά: ${diffs}\n\n` +
              `Πατήστε OK για ΣΥΜΨΗΦΙΣΜΟ / συμπλήρωση ποσότητας στο υπάρχον είδος,\n` +
              `ή Άκυρο για καταχώρηση ως ΝΕΟ ξεχωριστό είδος.`
            );
            if (mergeYes) {
              item = S.ensureRealItemFromRow(r);
              if (item && !item.code && code) item.code = code;
            }
          }
        }
        if (!item) {
          item = S.findOrCreateItem({
            code,
            description: desc,
            category: cat || (pickedCat && pickedCat.category) || (S.suggestCategoryFromText ? S.suggestCategoryFromText(desc, code) : ''),
            unit,
            unitNetPrice: price
          });
        }

        if (type === 'set_balance') {
          S.setDirectBalance(item.id, qty, note || `Ορισμός υπολοίπου σε ${S.formatQty(qty)}`);
        } else if (type === 'direct_to_project') {
          S.receiveDirectToProject({
            itemId: item.id,
            qty,
            date,
            projectName: note || 'Έργο',
            sourceApp: 'apothiki',
            note: 'Απευθείας τιμολόγιο/παράδοση σε έργο'
          });
          S.persist();
        } else {
          const isOut = type === 'manual_out' || type === 'project_edra_out' || type === 'mytimologio_out';
          const delta = isOut ? -Math.abs(qty) : Math.abs(qty);
          S.addMovement({ itemId: item.id, type, qtyDelta: delta, date, sourceApp: 'apothiki', note });
          S.persist();
        }

        closeModal();
        render();
        toast('Η κίνηση αποθηκεύτηκε!');
      });
    });
  }

  /* ---------------- Photo / Camera Quick Material Capture & Similar-Item Confirmation Modal ---------------- */
  function openPhotoMaterialConfirmModal(detected) {
    const allCats = getAllWarehouseCategories();
    const initDesc = String((detected && detected.description) || '').trim();
    const initCode = String((detected && detected.code) || '').trim();
    const initBarcode = String((detected && detected.barcode) || '').trim();
    const initUnit = String((detected && detected.unit) || 'ΤΕΜ').trim() || 'ΤΕΜ';
    const initPrice = Number((detected && detected.unitNetPrice) || 0);
    const suggestedCat = String((detected && detected.category) || '').trim() ||
      (S.suggestCategoryFromText ? S.suggestCategoryFromText(initDesc, initCode) : '');
    if (suggestedCat && !allCats.includes(suggestedCat)) allCats.unshift(suggestedCat);
    const thumb = (detected && detected.photoThumb) || '';
    const methodBadge = (detected && detected.methodLabel) || '📸 Φωτογραφία';

    openModal(`
      <div class="modal-header">
        <div>
          <h2>📸 Γρήγορη Παραλαβή με Φωτογραφία</h2>
          <div style="font-size:0.78rem; color:var(--ink-muted);">${S.escapeHtml(methodBadge)} • Έλεγχος βασικών στοιχείων &amp; ποσότητα (πάει Προς Έλεγχο, ΟΧΙ αμέσως στην Αποθήκη)</div>
        </div>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>

      <form id="ph-confirm-form">
        <div id="ph-basic-check" style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; padding:7px 10px; margin-bottom:10px; border-radius:9px; background:var(--surface-alt); border:1px solid var(--border); font-size:0.76rem;"></div>

        <div style="display:flex; gap:12px; align-items:flex-start; margin-bottom:10px; flex-wrap:wrap;">
          ${thumb ? `<img src="${thumb}" alt="Φωτό υλικού" style="width:92px; height:92px; object-fit:cover; border-radius:10px; border:1px solid var(--border-strong); flex-shrink:0;" />` : ''}
          <div style="flex:1; min-width:210px;">
            <div class="form-row" style="margin-bottom:8px;">
              <label class="form-label" for="ph-desc">Περιγραφή Υλικού *</label>
              <input id="ph-desc" class="form-input" required value="${S.escapeHtml(initDesc)}" placeholder="π.χ. Μικροαυτόματος Hager C16 / Καλώδιο NYA 1.5" />
            </div>
            <div class="form-grid-2">
              <div class="form-row" style="margin-bottom:0;">
                <label class="form-label" for="ph-code">Κωδικός (αν υπάρχει)</label>
                <input id="ph-code" class="form-input" value="${S.escapeHtml(initCode)}" placeholder="π.χ. MCN116" />
              </div>
              <div class="form-row" style="margin-bottom:0;">
                <label class="form-label" for="ph-cat">Κατηγορία ${suggestedCat ? '<span style="color:#047857;font-weight:700;">(💡 Πρόταση)</span>' : ''}</label>
                <select id="ph-cat" class="form-select">
                  <option value="">— Επιλογή κατηγορίας —</option>
                  ${allCats.map((c) => `<option value="${S.escapeHtml(c)}" ${suggestedCat === c ? 'selected' : ''}>${S.escapeHtml(c)}</option>`).join('')}
                  <option value="__new__">➕ Νέα κατηγορία…</option>
                </select>
                <input id="ph-cat-custom" class="form-input" style="margin-top:5px; display:none;" placeholder="Όνομα νέας κατηγορίας..." />
              </div>
            </div>
          </div>
        </div>

        <div id="ph-match-box" style="margin-bottom:10px;"></div>

        <div class="card card-highlight-amber" style="padding:10px 12px; margin-bottom:10px;">
          <div class="form-grid-2">
            <div class="form-row" style="margin-bottom:0;">
              <label class="form-label" for="ph-qty">Ποσότητα (χειροκίνητα) *</label>
              <input id="ph-qty" type="number" step="0.01" min="0.01" required class="form-input" style="font-size:1.2rem; font-weight:800; text-align:center;" placeholder="π.χ. 10" />
            </div>
            <div style="display:grid; grid-template-columns: 1fr 1fr; gap:8px;">
              <div class="form-row" style="margin-bottom:0;">
                <label class="form-label" for="ph-unit">Μονάδα</label>
                <input id="ph-unit" class="form-input" value="${S.escapeHtml(initUnit)}" />
              </div>
              <div class="form-row" style="margin-bottom:0;">
                <label class="form-label" for="ph-price">Τιμή Καθ. (€)</label>
                <input id="ph-price" type="number" step="0.0001" min="0" class="form-input" value="${initPrice > 0 ? initPrice : ''}" placeholder="0.00" />
              </div>
            </div>
          </div>
          <div style="margin-top:8px; display:flex; gap:12px; flex-wrap:wrap; align-items:center; font-size:0.8rem;">
            <label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer; font-weight:700;">
              <input type="radio" name="ph-qty-mode" value="add" checked /> ➕ Προσθήκη (+)
            </label>
            <label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer; font-weight:700;">
              <input type="radio" name="ph-qty-mode" value="set_balance" /> ⚖️ Νέο Σύνολο (=)
            </label>
          </div>
          <div style="margin-top:7px; font-size:0.76rem; color:#92400e;">
            ⏳ <strong>Δεν μπαίνει αμέσως στο υπόλοιπο Αποθήκης</strong> — αποθηκεύεται στη λίστα <strong>«Προς Παραλαβή»</strong> για τελικό έλεγχο &amp; επιβεβαίωση σε επόμενο χρόνο.
          </div>
        </div>

        <div class="modal-footer" style="justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
          <button type="submit" class="btn btn-emerald" style="font-weight:800; padding:9px 16px;">📥 1-Κλικ Καταχώρηση Προς Έλεγχο</button>
        </div>
      </form>
    `, (dialog) => {
      const descEl = dialog.querySelector('#ph-desc');
      const codeEl = dialog.querySelector('#ph-code');
      const catEl = dialog.querySelector('#ph-cat');
      const catCustomEl = dialog.querySelector('#ph-cat-custom');
      const qtyEl = dialog.querySelector('#ph-qty');
      const unitEl = dialog.querySelector('#ph-unit');
      const priceEl = dialog.querySelector('#ph-price');
      const matchBox = dialog.querySelector('#ph-match-box');
      const basicCheckEl = dialog.querySelector('#ph-basic-check');

      let selectedTargetId = '';
      let createAsNew = false;

      function getPhQtyMode() {
        const checked = dialog.querySelector('input[name="ph-qty-mode"]:checked');
        return (checked && checked.value === 'set_balance') ? 'set_balance' : 'add';
      }

      function refreshBasicCheck() {
        if (!basicCheckEl) return;
        const hasDesc = descEl.value.trim().length >= 2;
        const hasCode = codeEl.value.trim().length >= 1;
        const hasCat = Boolean((catEl.value === '__new__' ? catCustomEl.value.trim() : catEl.value.trim()));
        const qVal = Number(qtyEl.value) || 0;
        const hasQty = qVal > 0;
        const mode = getPhQtyMode();
        const modePrefix = mode === 'set_balance' ? '=' : '+';
        basicCheckEl.innerHTML = `
          <strong style="color:var(--ink-secondary);">Βασικά στοιχεία:</strong>
          <span class="pill ${hasDesc ? 'pill-green' : 'pill-rose'}">${hasDesc ? '✅ Περιγραφή' : '⚠️ Περιγραφή'}</span>
          <span class="pill ${hasCode ? 'pill-green' : 'pill-slate'}">${hasCode ? '✅ Κωδικός' : '⚪ Χωρίς κωδικό'}</span>
          <span class="pill ${hasCat ? 'pill-green' : 'pill-slate'}">${hasCat ? '✅ Κατηγορία' : '⚪ Χωρίς κατηγορία'}</span>
          <span class="pill ${hasQty ? 'pill-green' : 'pill-amber'}">${hasQty ? '✅ ' + (mode === 'set_balance' ? 'Νέο σύνολο: =' : 'Προσθήκη: +') + S.formatQty(qVal) : '✏️ Δώστε ποσότητα (' + modePrefix + ')'}</span>
        `;
      }

      catEl.addEventListener('change', () => {
        catCustomEl.style.display = catEl.value === '__new__' ? 'block' : 'none';
        if (catEl.value === '__new__') catCustomEl.focus();
        refreshBasicCheck();
      });
      catCustomEl.addEventListener('input', refreshBasicCheck);

      function refreshMatchUI() {
        const d = descEl.value.trim();
        const c = codeEl.value.trim();
        const u = unitEl.value.trim();
        if (!catEl.value && S.suggestCategoryFromText) {
          const autoCat = S.suggestCategoryFromText(d, c);
          if (autoCat && Array.from(catEl.options).some((o) => o.value === autoCat)) catEl.value = autoCat;
        }
        refreshBasicCheck();
        const qNum = Number(qtyEl.value) || 0;
        const qMode = getPhQtyMode();
        const m = S.findSimilarWarehouseItems({ code: c, barcode: initBarcode, description: d, unit: u });
        if (m.status === 'exact' && m.exactMatch) {
          const r = m.exactMatch.row;
          if (!createAsNew) selectedTargetId = r.item.id;
          const previewBal = qNum > 0
            ? (qMode === 'set_balance'
              ? `${S.formatQty(r.balance)} → <strong>=${S.formatQty(qNum)} ${S.escapeHtml(r.item.unit)}</strong> (Νέο σύνολο)`
              : `${S.formatQty(r.balance)} → <strong>${S.formatQty(r.balance + qNum)} ${S.escapeHtml(r.item.unit)}</strong> (+${S.formatQty(qNum)})`)
            : `<strong>${S.formatQty(r.balance)} ${S.escapeHtml(r.item.unit)}</strong>`;
          matchBox.innerHTML = `
            <div style="background:#ecfdf5; border:1px solid #6ee7b7; border-radius:10px; padding:8px 10px; font-size:0.78rem; color:#065f46;">
              ✅ <strong>Υπάρχει ήδη στην Αποθήκη (${S.escapeHtml(m.exactMatch.reason)}):</strong> ${r.item.code ? '[' + S.escapeHtml(r.item.code) + '] ' : ''}${S.escapeHtml(r.item.description)} • Υπόλ: ${previewBal}
            </div>`;
        } else if (m.status === 'similar_confirm' && m.similarMatches.length > 0) {
          const top = m.similarMatches[0];
          const r = top.row;
          matchBox.innerHTML = `
            <div style="background:#fffbeb; border:1px solid #fcd34d; border-radius:10px; padding:8px 10px; font-size:0.78rem; color:#92400e;">
              🔍 <strong>Βρέθηκε παρόμοιο στην Αποθήκη:</strong> ${r.item.code ? '[' + S.escapeHtml(r.item.code) + '] ' : ''}${S.escapeHtml(r.item.description)} (Υπόλ: ${S.formatQty(r.balance)} ${S.escapeHtml(r.item.unit)} • ${S.escapeHtml((top.diffReasons || []).join(', '))}) — θα σας ζητήσει επιβεβαίωση στον τελικό έλεγχο.
            </div>`;
        } else {
          selectedTargetId = '';
          matchBox.innerHTML = `<div style="font-size:0.76rem; color:var(--ink-muted); padding:2px 2px;">🆕 Νέο είδος — θα προστεθεί στην Αποθήκη μόνο μετά τον τελικό έλεγχο.</div>`;
        }
      }

      descEl.addEventListener('input', refreshMatchUI);
      codeEl.addEventListener('input', refreshMatchUI);
      unitEl.addEventListener('input', refreshMatchUI);
      qtyEl.addEventListener('input', refreshMatchUI);
      dialog.querySelectorAll('input[name="ph-qty-mode"]').forEach((rad) => {
        rad.addEventListener('change', refreshMatchUI);
      });
      refreshMatchUI();
      setTimeout(() => { if (qtyEl) qtyEl.focus(); }, 60);

      // Primary 1-Click Submit -> ALWAYS queues into «Προς Παραλαβή / Έλεγχο» (NEVER updates warehouse stock directly!)
      dialog.querySelector('#ph-confirm-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const desc = descEl.value.trim();
        const code = codeEl.value.trim();
        const catVal = catEl.value === '__new__' ? catCustomEl.value.trim() : catEl.value.trim();
        const qty = Number(qtyEl.value);
        const qtyMode = getPhQtyMode();
        const unit = unitEl.value.trim() || 'ΤΕΜ';
        const price = Number(priceEl.value) || 0;
        if (!desc || !(qty > 0)) return;

        S.enqueuePendingReceipt({
          code,
          barcode: initBarcode,
          description: desc,
          category: catVal || (S.suggestCategoryFromText ? S.suggestCategoryFromText(desc, code) : ''),
          qty,
          qtyMode,
          unit,
          unitNetPrice: price,
          source: 'photo_vision',
          photoThumb: thumb,
          targetItemId: (!createAsNew && selectedTargetId) ? selectedTargetId : '',
          forceNew: createAsNew,
          note: `${methodBadge} • ${qtyMode === 'set_balance' ? 'Νέο σύνολο (=)' : 'Προσθήκη (+)'} • Προς έλεγχο`
        });
        closeModal();
        render();
        toast(`📥 Μπήκε «Προς Έλεγχο» (${desc} · ${qtyMode === 'set_balance' ? '=' : '+'}${S.formatQty(qty)} ${unit}) — δεν προστέθηκε ακόμα στην Αποθήκη!`);
      });
    });
  }

  /* ---------------- Edit Item & Direct Quantity Modal ---------------- */
  function openEditItemModal(row) {
    const it = S.ensureRealItemFromRow(row) || row.item;
    const allCats = getAllWarehouseCategories();
    if (it.category && !allCats.includes(it.category)) allCats.push(it.category);
    openModal(`
      <div class="modal-header">
        <div>
          <h2>✎ Επεξεργασία Είδους &amp; Ποσότητας</h2>
          <div style="font-size:0.78rem; color:var(--ink-muted);">${S.escapeHtml(it.code ? '[' + it.code + '] ' : '')}${S.escapeHtml(it.description)}</div>
        </div>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>

      <form id="ap-edit-item-form">
        <div class="card card-highlight-amber" style="padding:10px 12px; margin-bottom:12px;">
          <div class="form-grid-2">
            <div class="form-row" style="margin-bottom:0;">
              <label class="form-label" for="ed-bal">Τρέχον Ενδεικτικό Υπόλοιπο (${S.escapeHtml(it.unit)})</label>
              <input id="ed-bal" type="number" step="0.01" class="form-input" style="font-weight:800;" value="${row.balance}" />
            </div>
            <div class="form-row" style="margin-bottom:0;">
              <label class="form-label" for="ed-bal-note">Αιτιολογία Διόρθωσης (αν αλλάξει)</label>
              <input id="ed-bal-note" class="form-input" placeholder="π.χ. Γρήγορη ματιά ραφιού" />
            </div>
          </div>
        </div>

        <div class="form-row">
          <label class="form-label" for="ed-desc">Περιγραφή *</label>
          <input id="ed-desc" class="form-input" required value="${S.escapeHtml(it.description)}" />
        </div>
        <div class="form-grid-2">
          <div class="form-row">
            <label class="form-label" for="ed-code">Κωδικός</label>
            <input id="ed-code" class="form-input" value="${S.escapeHtml(it.code || '')}" />
          </div>
          <div class="form-row">
            <label class="form-label" for="ed-cat">Κατηγορία Υλικού</label>
            <select id="ed-cat" class="form-select">
              ${allCats.map((c) => `<option value="${S.escapeHtml(c)}" ${it.category === c ? 'selected' : ''}>${S.escapeHtml(c)}</option>`).join('')}
              <option value="__new__">➕ Νέα κατηγορία…</option>
            </select>
            <input id="ed-cat-custom" class="form-input" style="margin-top:6px; display:none;" placeholder="Όνομα νέας κατηγορίας..." />
          </div>
        </div>
        <div class="form-grid-2">
          <div class="form-row">
            <label class="form-label" for="ed-unit">Μονάδα Μέτρησης</label>
            <input id="ed-unit" class="form-input" value="${S.escapeHtml(it.unit || 'ΤΕΜ')}" />
          </div>
          <div class="form-row">
            <label class="form-label" for="ed-price">Ενδεικτική Καθαρή Τιμή (€)</label>
            <input id="ed-price" type="number" step="0.0001" min="0" class="form-input" value="${it.unitNetPrice || 0}" />
          </div>
        </div>
        <div class="form-row">
          <label class="form-label" for="ed-min">Όριο Ειδοποίησης Χαμηλού Αποθέματος (0 = μόνο ≤ 0)</label>
          <input id="ed-min" type="number" step="1" min="0" class="form-input" value="${it.minThreshold || 0}" />
        </div>

        <div class="modal-footer" style="justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" id="ed-delete-item" class="btn btn-danger-soft btn-sm">🗑️ Διαγραφή</button>
            <button type="button" id="ed-open-variants" class="btn btn-outline btn-sm">🎨 Υποείδη${(it.variants && it.variants.length) ? ` (${it.variants.length})` : ''}</button>
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
            <button type="submit" class="btn btn-primary">Αποθήκευση</button>
          </div>
        </div>
      </form>
    `, (dialog) => {
      dialog.querySelector('#ed-open-variants').addEventListener('click', () => {
        closeModal();
        const latestRow = S.computeStock().rows.find((r) => r.item.id === it.id) || row;
        openVariantsModal(latestRow);
      });
      dialog.querySelector('#ed-delete-item').addEventListener('click', () => {
        if (!confirm(`Να διαγραφεί το είδος «${it.description}» και όλες οι κινήσεις του;`)) return;
        S.deleteItem(it.id);
        closeModal();
        render();
        toast('Το είδος διαγράφηκε');
      });

      const edCatSel = dialog.querySelector('#ed-cat');
      const edCatCustom = dialog.querySelector('#ed-cat-custom');
      edCatSel.addEventListener('change', () => {
        edCatCustom.style.display = edCatSel.value === '__new__' ? 'block' : 'none';
        if (edCatSel.value === '__new__') edCatCustom.focus();
      });

      dialog.querySelector('#ap-edit-item-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const prevPrice = Number(it.unitNetPrice) || 0;
        const newPrice = Number(dialog.querySelector('#ed-price').value) || 0;
        it.description = dialog.querySelector('#ed-desc').value.trim() || it.description;
        it.code = dialog.querySelector('#ed-code').value.trim();
        it.category = (edCatSel.value === '__new__' ? edCatCustom.value.trim() : edCatSel.value.trim()) || 'Γενικά Υλικά';
        it.unit = dialog.querySelector('#ed-unit').value.trim() || 'ΤΕΜ';
        if (newPrice > 0 && Math.abs(newPrice - prevPrice) >= 0.0001) {
          const cmp = S.comparePrice(prevPrice, newPrice);
          if (cmp.dir === 'up' || cmp.dir === 'down') {
            it.previousUnitNetPrice = prevPrice;
            it.priceTrend = cmp.dir;
            it.priceChangedAt = S.todayISO();
          } else if (cmp.dir === 'same') {
            it.previousUnitNetPrice = prevPrice;
            it.priceTrend = 'same';
            it.priceChangedAt = S.todayISO();
          } else {
            it.priceTrend = 'new';
          }
        }
        it.unitNetPrice = newPrice;
        it.minThreshold = Number(dialog.querySelector('#ed-min').value) || 0;
        it.updatedAt = new Date().toISOString();

        const prevY = window.scrollY;
        const targetBal = Number(dialog.querySelector('#ed-bal').value);
        const balNote = dialog.querySelector('#ed-bal-note').value.trim();
        if (!isNaN(targetBal) && Math.abs(targetBal - row.balance) >= 0.0001) {
          S.setDirectBalance(it.id, targetBal, balNote);
        } else {
          S.persist();
        }
        closeModal();
        render();
        window.scrollTo(0, prevY);
        toast('Οι αλλαγές αποθηκεύτηκαν!');
      });
    });
  }

  /* ---------------- Generic Variants / Sub-items Modal (Colors, Finishes, Types) ---------------- */
  function openVariantsModal(row, opts) {
    const it = S.ensureRealItemFromRow(row) || row.item;
    const totalBal = Math.round((Number(row.balance) || 0) * 1000) / 1000;
    const incomingHint = (opts && Number(opts.incomingQty) > 0) ? Number(opts.incomingQty) : 0;
    const isMeterUnit = /^μ$|^m$|^μετρ|^met/i.test(String(it.unit || '').trim());
    const stepButtons = isMeterUnit ? [100, 50, 10] : [10, 5, 1];
    let draft = Array.isArray(it.variants)
      ? it.variants.map((v) => ({
          label: String(v.label || ''),
          qty: Number(v.qty) || 0,
          color: v.color || '#64748b',
          minThreshold: Math.max(0, Number(v.minThreshold) || 0),
          desiredOrderQty: Math.max(0, Number(v.desiredOrderQty) || 0)
        }))
      : [];

    function drawModal() {
      const assigned = Math.round(draft.reduce((s, v) => s + (Number(v.qty) || 0), 0) * 1000) / 1000;
      const unassigned = Math.round((totalBal - assigned) * 1000) / 1000;

      function formatRemBadge(rem) {
        if (rem > 0.001) return `<span style="color:#b45309; font-weight:800;">⚪ Απομένει για κατανομή: ${S.formatQty(rem)} ${S.escapeHtml(it.unit)}</span>`;
        if (rem < -0.001) return `<span style="color:#be123c; font-weight:800;">⚠️ Υπέρβαση κατά +${S.formatQty(Math.abs(rem))} ${S.escapeHtml(it.unit)}!</span>`;
        return `<span style="color:#047857; font-weight:800;">✅ Όλα κατανεμημένα (0 υπόλοιπο)</span>`;
      }

      openModal(`
        <div class="modal-header">
          <div>
            <h2>🎨 Υποείδη / Παραλλαγές — Κατανομή</h2>
            <div style="font-size:0.78rem; color:var(--ink-muted);">${S.escapeHtml(it.code ? '[' + it.code + '] ' : '')}${S.escapeHtml(it.description)}</div>
          </div>
          <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
        </div>

        ${incomingHint > 0 ? `
          <div style="background:#eff6ff; border:1px solid #93c5fd; color:#1e40af; border-radius:9px; padding:8px 10px; font-size:0.78rem; margin-bottom:9px;">
            📥 Μόλις παραλήφθηκαν <strong>+${S.formatQty(incomingHint)} ${S.escapeHtml(it.unit)}</strong> χωρίς χρώμα/υποείδος — μοιράστε τα στα παρακάτω υποείδη (με τα κουμπιά ή γράφοντας απευθείας).
          </div>
        ` : ''}

        <div class="card card-highlight-amber" style="padding:10px 12px; margin-bottom:10px; display:flex; flex-wrap:wrap; gap:8px; justify-content:space-between; align-items:center; font-size:0.82rem;">
          <div>Σύνολο Είδους: <strong>${S.formatQty(totalBal)} ${S.escapeHtml(it.unit)}</strong> • Κατανεμημένα: <strong id="var-live-assigned">${S.formatQty(assigned)}</strong></div>
          <div id="var-live-rem">${formatRemBadge(unassigned)}</div>
        </div>

        <div style="margin-bottom:10px;">
          <div style="font-size:0.74rem; color:var(--ink-muted); margin-bottom:5px;">Γρήγορα Πρότυπα &amp; Μοίρασμα:</div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            <button type="button" class="btn btn-outline btn-xs" data-var-preset="wires">🔌 Χρώματα Καλωδίων</button>
            <button type="button" class="btn btn-outline btn-xs" data-var-preset="switches">🎛️ Χρώματα Διακοπτικού</button>
            <button type="button" class="btn btn-outline btn-xs" data-var-preset="lighting">💡 Θερμοκρασίες LED</button>
            ${draft.length >= 2 && unassigned > 0.001 ? `<button type="button" id="var-split-even" class="btn btn-amber btn-xs" title="Μοιράζει ισόποσα το υπόλοιπο (${S.formatQty(unassigned)}) στα ${draft.length} υποείδη">⚖️ Ισόποσο μοίρασμα (+${S.formatQty(unassigned)})</button>` : ''}
          </div>
        </div>

        <div id="var-rows" style="display:grid; gap:7px; max-height:300px; overflow-y:auto; margin-bottom:10px;">
          ${draft.length === 0
            ? '<div style="padding:14px; text-align:center; color:var(--ink-muted); font-size:0.82rem; border:1px dashed var(--border); border-radius:10px;">Δεν έχουν οριστεί υποείδη ακόμα. Επιλέξτε πρότυπο παραπάνω ή προσθέστε ελεύθερα παρακάτω.</div>'
            : draft.map((v, idx) => `
              <div style="display:flex; flex-direction:column; gap:5px; padding:7px 9px; border:1px solid var(--border); border-radius:9px; background:var(--bg-subtle, #f8fafc);" data-var-idx="${idx}">
                <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                  <input type="color" data-var-color="${idx}" value="${S.escapeHtml(v.color || '#64748b')}" style="width:26px; height:26px; border:none; background:none; padding:0; cursor:pointer; flex-shrink:0;" title="Χρώμα ετικέτας" />
                  <input type="text" data-var-label="${idx}" class="form-input" style="flex:1; min-width:95px; padding:5px 8px; font-size:0.84rem;" value="${S.escapeHtml(v.label)}" placeholder="Όνομα υποείδους..." />
                  <div style="display:inline-flex; align-items:center; gap:3px;" title="Υπόλοιπο υποείδους">
                    <span style="font-size:0.7rem; color:var(--ink-muted);">Ποσ:</span>
                    <input type="number" step="0.01" min="0" data-var-qty="${idx}" class="form-input" style="width:74px; padding:5px 7px; font-weight:800; text-align:right; font-size:0.84rem;" value="${v.qty}" />
                  </div>
                  <div style="display:inline-flex; align-items:center; gap:3px;" title="Ελάχιστο όριο χαμηλού αποθέματος για αυτό το υποείδος (0 = ανενεργό)">
                    <span style="font-size:0.7rem; color:#be123c; font-weight:700;">Όριο:</span>
                    <input type="number" step="1" min="0" data-var-min="${idx}" class="form-input" style="width:66px; padding:5px 6px; font-weight:700; text-align:right; font-size:0.82rem; border-color:${(Number(v.minThreshold) || 0) > 0 && v.qty <= (Number(v.minThreshold) || 0) ? '#f43f5e' : 'var(--border-strong)'};" value="${Number(v.minThreshold) || 0}" placeholder="0" />
                  </div>
                  <span style="font-size:0.72rem; color:var(--ink-muted);">${S.escapeHtml(it.unit)}</span>
                  <button type="button" class="btn btn-danger-soft btn-xs" data-var-del="${idx}" title="Αφαίρεση υποείδους">✕</button>
                </div>
                <div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap; padding-left:32px;">
                  ${stepButtons.map((stVal) => `<button type="button" class="btn btn-outline btn-xs" style="padding:2px 7px; font-size:0.72rem;" data-var-step="${idx}" data-step="${stVal}" title="Προσθήκη +${stVal} ${S.escapeHtml(it.unit)}">+${stVal}</button>`).join('')}
                  <button type="button" class="btn btn-outline btn-xs" style="padding:2px 7px; font-size:0.72rem; ${unassigned > 0.001 ? '' : 'display:none;'}" data-var-dump="${idx}" title="Βάλε όλο το εναπομείναν υπόλοιπο σε αυτό το υποείδος">+Υπόλ. (${S.formatQty(Math.max(0, unassigned))})</button>
                </div>
              </div>
            `).join('')}
        </div>

        <form id="var-add-form" style="display:flex; gap:6px; margin-bottom:12px; flex-wrap:wrap;">
          <input id="var-new-color" type="color" value="#3b82f6" style="width:36px; height:36px; border:1px solid var(--border); border-radius:8px; padding:2px; background:#fff; cursor:pointer;" title="Χρώμα" />
          <input id="var-new-label" class="form-input" style="flex:1; min-width:120px;" placeholder="+ Νέο υποείδος (π.χ. Καφέ, Ανθρακί, 16A...)" />
          <input id="var-new-qty" type="number" step="0.01" min="0" class="form-input" style="width:74px;" placeholder="Ποσ." />
          <input id="var-new-min" type="number" step="1" min="0" class="form-input" style="width:70px;" placeholder="Όριο" title="Ελάχιστο όριο υποείδους" />
          <button type="submit" class="btn btn-outline btn-sm">+ Προσθήκη</button>
        </form>

        <label style="display:flex; align-items:center; gap:8px; font-size:0.78rem; color:var(--ink-secondary); margin-bottom:12px; cursor:pointer;">
          <input type="checkbox" id="var-sync-total" ${assigned > 0 && Math.abs(assigned - totalBal) > 0.001 && totalBal === 0 ? 'checked' : ''} />
          <span>Ενημέρωση και του συνολικού υπολοίπου του είδους στο άθροισμα των υποειδών (<strong id="var-live-sync-sum">${S.formatQty(assigned)}</strong> ${S.escapeHtml(it.unit)})</span>
        </label>

        <div class="modal-footer" style="justify-content:space-between;">
          <span style="font-size:0.74rem; color:var(--ink-muted);">Οι αυτόματες εισαγωγές PDF μένουν στο 1 γονικό είδος χωρίς διπλοεγγραφές.</span>
          <div style="display:flex; gap:8px;">
            <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
            <button type="button" id="var-save-btn" class="btn btn-primary">✓ Αποθήκευση Υποειδών</button>
          </div>
        </div>
      `, (dialog) => {
        function syncInputsIntoDraft() {
          dialog.querySelectorAll('[data-var-idx]').forEach((rowEl) => {
            const i = Number(rowEl.getAttribute('data-var-idx'));
            if (!draft[i]) return;
            const cEl = rowEl.querySelector(`[data-var-color="${i}"]`);
            const lEl = rowEl.querySelector(`[data-var-label="${i}"]`);
            const qEl = rowEl.querySelector(`[data-var-qty="${i}"]`);
            const mEl = rowEl.querySelector(`[data-var-min="${i}"]`);
            if (cEl) draft[i].color = cEl.value;
            if (lEl) draft[i].label = lEl.value;
            if (qEl) draft[i].qty = Math.max(0, Number(qEl.value) || 0);
            if (mEl) draft[i].minThreshold = Math.max(0, Number(mEl.value) || 0);
          });
        }

        function updateLiveSummary() {
          syncInputsIntoDraft();
          const curAss = Math.round(draft.reduce((s, v) => s + (Number(v.qty) || 0), 0) * 1000) / 1000;
          const curRem = Math.round((totalBal - curAss) * 1000) / 1000;
          const assEl = dialog.querySelector('#var-live-assigned');
          const remEl = dialog.querySelector('#var-live-rem');
          const sumEl = dialog.querySelector('#var-live-sync-sum');
          if (assEl) assEl.textContent = S.formatQty(curAss);
          if (remEl) remEl.innerHTML = formatRemBadge(curRem);
          if (sumEl) sumEl.textContent = S.formatQty(curAss);
          dialog.querySelectorAll('[data-var-dump]').forEach((db) => {
            if (curRem > 0.001) {
              db.style.display = '';
              db.textContent = `+Υπόλ. (${S.formatQty(curRem)})`;
            } else {
              db.style.display = 'none';
            }
          });
          const splitBtn = dialog.querySelector('#var-split-even');
          if (splitBtn) {
            if (curRem > 0.001) {
              splitBtn.style.display = '';
              splitBtn.textContent = `⚖️ Ισόποσο μοίρασμα (+${S.formatQty(curRem)})`;
            } else {
              splitBtn.style.display = 'none';
            }
          }
        }

        // Live recalculation on every keystroke without losing input focus!
        dialog.querySelectorAll('[data-var-qty]').forEach((inp) => {
          inp.addEventListener('input', updateLiveSummary);
        });

        // Quick +step buttons (+100/+50/+10 for meters, +10/+5/+1 for pcs)
        dialog.querySelectorAll('[data-var-step]').forEach((btn) => {
          btn.addEventListener('click', () => {
            syncInputsIntoDraft();
            const idx = Number(btn.getAttribute('data-var-step'));
            const stVal = Number(btn.getAttribute('data-step')) || 0;
            if (draft[idx] && stVal > 0) {
              draft[idx].qty = Math.round(((Number(draft[idx].qty) || 0) + stVal) * 1000) / 1000;
              const qEl = dialog.querySelector(`[data-var-qty="${idx}"]`);
              if (qEl) qEl.value = draft[idx].qty;
              updateLiveSummary();
            }
          });
        });

        // Even split of remaining unassigned across all listed variants
        const splitEvenBtn = dialog.querySelector('#var-split-even');
        if (splitEvenBtn) {
          splitEvenBtn.addEventListener('click', () => {
            syncInputsIntoDraft();
            const n = draft.length;
            if (n < 2) return;
            const curAss = draft.reduce((s, v) => s + (Number(v.qty) || 0), 0);
            const rem = Math.round((totalBal - curAss) * 1000) / 1000;
            if (!(rem > 0.001)) return;
            const each = Math.floor((rem / n) * 100) / 100;
            let left = Math.round((rem - each * n) * 100) / 100;
            draft.forEach((v, i) => {
              const add = each + (i === 0 ? left : 0);
              v.qty = Math.round(((Number(v.qty) || 0) + add) * 1000) / 1000;
            });
            drawModal();
          });
        }

        dialog.querySelectorAll('[data-var-preset]').forEach((btn) => {
          btn.addEventListener('click', () => {
            syncInputsIntoDraft();
            const key = btn.getAttribute('data-var-preset');
            const preset = (S.VARIANT_PRESETS && S.VARIANT_PRESETS[key]) || [];
            const existing = new Set(draft.map((v) => Xlsx.normalizeText(v.label)));
            preset.forEach((p) => {
              if (!existing.has(Xlsx.normalizeText(p.label))) {
                draft.push({ label: p.label, qty: 0, color: p.color, minThreshold: 0, desiredOrderQty: 0 });
                existing.add(Xlsx.normalizeText(p.label));
              }
            });
            drawModal();
          });
        });

        dialog.querySelectorAll('[data-var-dump]').forEach((btn) => {
          btn.addEventListener('click', () => {
            syncInputsIntoDraft();
            const idx = Number(btn.getAttribute('data-var-dump'));
            const curAssigned = draft.reduce((s, v) => s + (Number(v.qty) || 0), 0);
            const rem = Math.max(0, Math.round((totalBal - curAssigned) * 1000) / 1000);
            if (draft[idx] && rem > 0) {
              draft[idx].qty = Math.round(((Number(draft[idx].qty) || 0) + rem) * 1000) / 1000;
              const qEl = dialog.querySelector(`[data-var-qty="${idx}"]`);
              if (qEl) qEl.value = draft[idx].qty;
              updateLiveSummary();
            }
          });
        });

        dialog.querySelectorAll('[data-var-del]').forEach((btn) => {
          btn.addEventListener('click', () => {
            syncInputsIntoDraft();
            const idx = Number(btn.getAttribute('data-var-del'));
            draft.splice(idx, 1);
            drawModal();
          });
        });

        dialog.querySelector('#var-add-form').addEventListener('submit', (e) => {
          e.preventDefault();
          syncInputsIntoDraft();
          const lbl = dialog.querySelector('#var-new-label').value.trim();
          if (!lbl) return;
          const col = dialog.querySelector('#var-new-color').value || '#64748b';
          const q = Math.max(0, Number(dialog.querySelector('#var-new-qty').value) || 0);
          const minT = Math.max(0, Number(dialog.querySelector('#var-new-min') && dialog.querySelector('#var-new-min').value) || 0);
          draft.push({ label: lbl, qty: q, color: col, minThreshold: minT, desiredOrderQty: 0 });
          drawModal();
        });

        dialog.querySelector('#var-save-btn').addEventListener('click', () => {
          syncInputsIntoDraft();
          const syncTot = Boolean(dialog.querySelector('#var-sync-total') && dialog.querySelector('#var-sync-total').checked);
          S.setItemVariants(it.id, draft, syncTot);
          closeModal();
          render();
          toast(`Αποθηκεύτηκαν ${draft.filter((v) => v.label.trim()).length} υποείδη για «${it.description}»!`);
        });
      });
    }

    drawModal();
  }

  /* ---------------- Print & CSV Export ---------------- */
  function printStockReport() {
    const stock = S.computeStock();
    const sheet = document.getElementById('print-sheet');
    if (!sheet) return;

    sheet.innerHTML = `
      <div class="print-header">
        <div>
          <h1>Αποθήκη Έδρας — Ενδεικτικό Υπόλοιπο Υλικών</h1>
          <div class="print-meta">Ημερομηνία εκτύπωσης: ${S.formatDateGR(S.todayISO())} • ΝΤ Web Suite — Νεκτάριος Τομπούδης</div>
        </div>
        <div class="print-badge">ΕΝΔΕΙΚΤΙΚΗ ΕΙΚΟΝΑ</div>
      </div>
      <div class="print-disclaimer">
        <strong>⚠️ ΣΗΜΕΙΩΣΗ:</strong> Τα παρακάτω υπόλοιπα είναι <strong>ενδεικτικά</strong> (υπολογίζονται από εισαγωγές τιμολογίων, μεταφορές «Από Έδρα» και καταγεγραμμένες εργασίες) και <strong>δεν αντιστοιχούν σε πραγματική φυσική απογραφή</strong>.
      </div>
      ${stock.rows.length === 0 ? '<p>Δεν υπάρχουν καταγεγραμμένα είδη.</p>' : `
        <table class="print-table">
          <thead>
            <tr>
              <th>Κωδικός</th>
              <th>Περιγραφή Υλικού</th>
              <th>Μ.Μ.</th>
              <th class="num">Εισαγ. (+)</th>
              <th class="num">Έργα/Εργ. (−)</th>
              <th class="num">Ενδ. Υπόλοιπο</th>
              <th class="num">Ενδ. Αξία Καθ.</th>
            </tr>
          </thead>
          <tbody>
            ${stock.rows.map((r) => `
              <tr>
                <td>${S.escapeHtml(r.item.code || '—')}</td>
                <td>${S.escapeHtml(r.item.description)}</td>
                <td>${S.escapeHtml(r.item.unit)}</td>
                <td class="num">${S.formatQty(r.inQty)}</td>
                <td class="num">${S.formatQty(r.projectOutQty + r.timologioOutQty + r.manualOutQty)}</td>
                <td class="num"><strong>${S.formatQty(r.balance)}</strong></td>
                <td class="num">${S.formatMoney(r.indicativeValueNet)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `}
      <div class="print-footer">
        <span>Αποθήκη Έδρας (Ενδεικτικό)</span>
        <span>Ενδεικτική Καθαρή Αξία Θετικού Αποθέματος: ${S.formatMoney(stock.totalPositiveValueNet)}</span>
      </div>
    `;
    sheet.setAttribute('aria-hidden', 'false');
    setTimeout(() => {
      window.print();
      sheet.setAttribute('aria-hidden', 'true');
    }, 80);
  }

  function exportStockCsv() {
    const stock = S.computeStock();
    const rows = [
      ['Κωδικός', 'Περιγραφή', 'Κατηγορία', 'Μ.Μ.', 'Εισαγωγές (+)', 'Έργα (Από Έδρα)', 'myTimologio', 'Χειροκ. Εξαγωγές', 'Διορθώσεις', 'Ενδεικτικό Υπόλοιπο', 'Τιμή Καθ. (€)', 'Ενδ. Αξία Καθ. (€)']
    ];
    stock.rows.forEach((r) => {
      rows.push([
        r.item.code || '',
        r.item.description,
        r.item.category || '',
        r.item.unit,
        r.inQty,
        r.projectOutQty,
        r.timologioOutQty,
        r.manualOutQty,
        r.manualAdjQty,
        r.balance,
        r.item.unitNetPrice || 0,
        Math.round(r.indicativeValueNet * 100) / 100
      ]);
    });
    const csv = '\uFEFF' + rows.map((r) => r.map((c) => `"${String(c == null ? '' : c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Apothiki_Edras_${S.todayISO()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    toast('Κατέβηκε το Excel CSV!');
  }

  /* ---------------- Tab 1: Stock Overview ---------------- */
  function renderStockTab(main) {
    const stock = S.computeStock();
    const categories = Array.from(new Set(stock.rows.map((r) => r.item.category).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'el'));

    const priceChangedCount = stock.rows.filter((r) => r.item.priceTrend === 'up' || r.item.priceTrend === 'down').length;
    const filtered = stock.rows.filter((r) => {
      if (stockCatFilter !== 'all' && r.item.category !== stockCatFilter) return false;
      if (stockStatusFilter === 'mine' && r.isCatalogBase) return false;
      if (stockStatusFilter === 'active' && r.balance === 0 && r.movementCount === 0) return false;
      if (stockStatusFilter === 'low' && !r.isLow) return false;
      if (stockStatusFilter === 'pos' && !(r.balance > 0)) return false;
      if (stockStatusFilter === 'price_changed' && r.item.priceTrend !== 'up' && r.item.priceTrend !== 'down') return false;
      if (stockSearch) {
        const hay = Xlsx.normalizeText(`${r.item.code} ${r.item.description} ${r.item.category}`);
        const toks = Xlsx.normalizeText(stockSearch).split(/\s+/).filter(Boolean);
        return toks.every((t) => hay.includes(t));
      }
      return true;
    });
    if (stockSortMode === 'active_first') {
      filtered.sort((a, b) => {
        const aAct = (a.balance !== 0 || a.movementCount > 0) ? 0 : 1;
        const bAct = (b.balance !== 0 || b.movementCount > 0) ? 0 : 1;
        if (aAct !== bAct) return aAct - bAct;
        const cCmp = String(a.item.category || '').localeCompare(String(b.item.category || ''), 'el');
        if (cCmp !== 0) return cCmp;
        return String(a.item.description || '').localeCompare(String(b.item.description || ''), 'el');
      });
    }

    main.innerHTML = `
      <!-- KPIs -->
      <div class="grid-4">
        <div class="kpi-card">
          <div class="kpi-label">Λίστα Βάσης Υλικών</div>
          <div class="kpi-value text-primary">${stock.totalItems}</div>
          <div class="kpi-sub">Με κίνηση / ≠0: <strong>${stock.activeCount}</strong> είδη</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Ενδεικτική Αξία (Καθ.)</div>
          <div class="kpi-value text-emerald">${S.formatMoney(stock.totalPositiveValueNet)}</div>
          <div class="kpi-sub">Μόνο για θετικά υπόλοιπα (&gt; 0)</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Χαμηλό / Αρνητικό</div>
          <div class="kpi-value ${stock.lowOrNegCount > 0 ? 'text-rose' : 'text-emerald'}">${stock.lowOrNegCount}</div>
          <div class="kpi-sub">Κάτω από το όριο σας ή &lt; 0</div>
        </div>
        <div class="kpi-card">
          <div class="kpi-label">Καταγεγραμμένες Κινήσεις</div>
          <div class="kpi-value">${stock.totalMovements}</div>
          <div class="kpi-sub">Μετράει από <strong>${S.formatDateGR(S.get().syncCutoffDate || '2026-12-12')}</strong>${S.get().settings && S.get().settings.autoYearlyReset !== false ? ' • 1/1 αυτόμ.' : ''}</div>
        </div>
      </div>

      <!-- Filters & Stock Table -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">📦 Υπόλοιπα Αποθήκης (${filtered.length} από ${stock.totalItems})</h2>
            <p class="card-subtitle">Όλα τα υλικά της Βάσης Τιμών με αρχική ποσότητα <strong>0</strong> — ενημερώνονται με <strong>+1/−1/✎</strong>, PDF τιμολόγιο ή νέα κίνηση</p>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" id="st-photo-add" class="btn btn-amber btn-xs" title="Εισαγωγή υλικού από κάμερα ή φωτογραφία με Gemini AI / OCR">📸 Φωτό Υλικού${(S.get().settings && S.get().settings.geminiApiKey) ? ' (AI ✓)' : ''}</button>
            <button type="button" id="st-add-new" class="btn btn-primary btn-xs">+ Νέο Υλικό / Κίνηση</button>
            <button type="button" id="st-reset-period" class="btn btn-outline btn-xs" title="Μηδενισμός παλιών εξαγωγών/αρνητικών &amp; ρύθμιση ετήσιου μηδενισμού 1 Ιανουαρίου">🔄 Μηδενισμός</button>
            <button type="button" id="st-export-csv" class="btn btn-outline btn-xs">📊 Excel CSV</button>
          </div>
        </div>

        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
          <input id="st-search" class="form-input" style="flex:1; min-width:200px;" placeholder="Αναζήτηση κωδικού ή περιγραφής..." value="${S.escapeHtml(stockSearch)}" />
          <select id="st-cat" class="form-select" style="width:auto; min-width:170px;">
            <option value="all">Όλες οι κατηγορίες</option>
            ${categories.map((c) => `<option value="${S.escapeHtml(c)}" ${stockCatFilter === c ? 'selected' : ''}>${S.escapeHtml(c)}</option>`).join('')}
          </select>
          <select id="st-sort" class="form-select" style="width:auto; min-width:155px;" title="Σειρά εμφάνισης">
            <option value="category" ${stockSortMode === 'category' ? 'selected' : ''}>📌 Σταθερή (Α–Ω)</option>
            <option value="active_first" ${stockSortMode === 'active_first' ? 'selected' : ''}>⬆️ Ενεργά πρώτα</option>
          </select>
          <div style="display:flex; gap:4px; flex-wrap:wrap;">
            <button type="button" class="btn btn-xs ${stockStatusFilter === 'all' ? 'btn-primary' : 'btn-outline'}" data-st-status="all">Όλα (${stock.totalItems})</button>
            <button type="button" class="btn btn-xs ${stockStatusFilter === 'mine' ? 'btn-primary' : 'btn-outline'}" data-st-status="mine" title="Όλα τα υλικά που έχετε προσθέσει/χρησιμοποιήσει στην Αποθήκη (ακόμα και με υπόλοιπο 0)">📦 Τα είδη μου (${stock.myItemsCount})</button>
            <button type="button" class="btn btn-xs ${stockStatusFilter === 'active' ? 'btn-primary' : 'btn-outline'}" data-st-status="active">Με κίνηση (${stock.activeCount})</button>
            <button type="button" class="btn btn-xs ${stockStatusFilter === 'pos' ? 'btn-emerald' : 'btn-outline'}" data-st-status="pos">✓ Θετικά</button>
            <button type="button" class="btn btn-xs ${stockStatusFilter === 'low' ? 'btn-amber' : 'btn-outline'}" data-st-status="low">⚠️ Χαμηλό / &lt;0</button>
            ${priceChangedCount > 0 ? `<button type="button" class="btn btn-xs ${stockStatusFilter === 'price_changed' ? 'btn-primary' : 'btn-outline'}" data-st-status="price_changed">📈 Μεταβολές τιμών (${priceChangedCount})</button>` : ''}
          </div>
        </div>

        ${filtered.length === 0 ? `
          <div class="empty-state">
            ${stock.totalItems === 0
              ? 'Η αποθήκη είναι ακόμα άδεια. Πατήστε <strong>«+ Νέο Υλικό / Κίνηση»</strong> ή πηγαίνετε στην καρτέλα <strong>«🔄 Εισαγωγές &amp; Σύνδεση»</strong> για να φορτώσετε τιμολόγια Excel ή υλικά από το Ημερολόγιο Έργου!'
              : 'Δεν βρέθηκαν υλικά με αυτά τα φίλτρα.'}
          </div>
        ` : `
          <div class="stock-mobile-sticky-bar" aria-hidden="true">
            <span>📦 Υλικό / Περιγραφή (${filtered.length})</span>
            <span>Ενδ. Υπόλοιπο</span>
          </div>
          <div class="stock-table-wrap">
            <table class="data-table stock-table">
              <thead>
                <tr>
                  <th>Υλικό / Κωδικός</th>
                  <th class="num">Εισαγ. (+)</th>
                  <th class="num">Έργα / myTim. (−)</th>
                  <th class="num">Ενδ. Υπόλοιπο</th>
                  <th class="num">Ενδ. Αξία</th>
                  <th class="num">Γρήγορη Επεξεργασία</th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map((r) => {
                  const totalOut = r.projectOutQty + r.timologioOutQty + r.manualOutQty;
                  const balPill = r.balance < 0 ? 'pill-rose' : (r.isLow ? 'pill-amber' : (r.balance > 0 ? 'pill-green' : 'pill-slate'));
                  const vSum = S.computeVariantsSummary(r.item, r.balance);
                  const pThrRow = Number(r.item.minThreshold) || 0;
                  const anyVarThr = vSum.variants.some((v) => (Number(v.minThreshold) || 0) > 0);
                  const variantsChipsHtml = vSum.hasVariants ? `
                    <div style="display:flex; flex-wrap:wrap; gap:4px; margin-top:5px;">
                      ${vSum.variants.filter((v) => v.qty > 0 || (Number(v.minThreshold) || 0) > 0 || vSum.variants.length <= 6).map((v) => {
                        const vThr = (Number(v.minThreshold) || 0) > 0 ? Number(v.minThreshold) : (!anyVarThr && pThrRow > 0 ? pThrRow : 0);
                        const vIsLow = vThr > 0 && (Number(v.qty) || 0) <= vThr;
                        return `
                        <button type="button" data-variants-item="${r.item.id}" style="display:inline-flex; align-items:center; gap:4px; padding:1px 7px; border-radius:999px; border:1px solid ${vIsLow ? '#f43f5e' : 'rgba(100,116,139,0.28)'}; background:${vIsLow ? '#fff1f2' : '#fff'}; font-size:0.7rem; font-weight:700; color:${vIsLow ? '#be123c' : '#334155'}; cursor:pointer;" title="${vIsLow ? '🚨 Χαμηλό απόθεμα υποείδους! Όριο: ' + S.formatQty(vThr) + ' — κλικ για επεξεργασία' : (vThr > 0 ? 'Όριο: ' + S.formatQty(vThr) + ' — κλικ για επεξεργασία υποειδών' : 'Κλικ για επεξεργασία υποειδών')}">
                          <span style="width:8px; height:8px; border-radius:50%; background:${S.escapeHtml(v.color || '#64748b')}; border:1px solid rgba(0,0,0,0.2); display:inline-block;"></span>
                          ${S.escapeHtml(v.label)}: ${S.formatQty(v.qty)}${vIsLow ? ' ⚠️' : ''}
                        </button>
                      `;
                      }).join('')}
                      ${Math.abs(vSum.unassigned) > 0.001 ? `
                        <button type="button" data-variants-item="${r.item.id}" style="display:inline-flex; align-items:center; gap:3px; padding:1px 7px; border-radius:999px; border:1px dashed ${vSum.unassigned > 0 ? '#f59e0b' : '#f43f5e'}; background:${vSum.unassigned > 0 ? '#fffbeb' : '#fff1f2'}; font-size:0.7rem; font-weight:700; color:${vSum.unassigned > 0 ? '#92400e' : '#be123c'}; cursor:pointer;" title="Ποσότητα χωρίς επιλεγμένο υποείδος — κλικ για κατανομή">
                          ⚪ Αταξινόμητο: ${S.formatQty(vSum.unassigned)}
                        </button>
                      ` : ''}
                    </div>
                  ` : '';
                  return `
                    <tr>
                      <td class="st-col-desc">
                        <div style="font-weight:700;">
                          ${r.item.code ? `<span style="color:var(--primary);">[${S.escapeHtml(r.item.code)}]</span> ` : ''}
                          ${S.escapeHtml(r.item.description)}
                        </div>
                        <div style="font-size:0.74rem; color:var(--ink-muted); display:flex; flex-wrap:wrap; align-items:center; gap:5px; margin-top:2px;">
                          <span>${S.escapeHtml(r.item.category || '')}${r.item.unitNetPrice > 0 ? ` • ${Number(r.item.unitNetPrice).toFixed(2)} €/${S.escapeHtml(r.item.unit)}` : ''}${r.item.minThreshold > 0 ? ` • Όριο: ${r.item.minThreshold}` : ''}</span>
                          ${(r.item.priceTrend === 'up' || r.item.priceTrend === 'down' || r.item.priceTrend === 'same') && Number(r.item.previousUnitNetPrice) > 0
                            ? S.formatPriceTrendBadge(r.item.previousUnitNetPrice, r.item.unitNetPrice, { compact: true })
                            : ''}
                        </div>
                        ${variantsChipsHtml}
                      </td>
                      <td class="num text-emerald st-col-in">+${S.formatQty(r.inQty)}</td>
                      <td class="num text-amber st-col-out">−${S.formatQty(totalOut)}</td>
                      <td class="num st-col-bal">
                        <span class="pill ${balPill}" style="font-size:0.84rem; padding:3px 10px;">
                          ${S.formatQty(r.balance)} ${S.escapeHtml(r.item.unit)}
                        </span>
                      </td>
                      <td class="num st-col-val" style="color:var(--ink-secondary);">${S.formatMoney(r.indicativeValueNet)}</td>
                      <td class="st-col-mobile-stats">
                        <span class="text-emerald">Εισ: <strong>+${S.formatQty(r.inQty)}</strong></span>
                        <span class="text-amber">Εξ: <strong>−${S.formatQty(totalOut)}</strong></span>
                        <span style="color:var(--ink-secondary); margin-left:auto;">Αξία: <strong>${S.formatMoney(r.indicativeValueNet)}</strong></span>
                      </td>
                      <td class="num st-col-actions">
                        <div class="qty-controls">
                          <button type="button" class="btn btn-outline btn-xs" data-step-item="${r.item.id}" data-step-delta="-1" title="Αφαίρεση 1">−1</button>
                          <button type="button" class="btn btn-outline btn-xs" data-step-item="${r.item.id}" data-step-delta="1" title="Προσθήκη 1">+1</button>
                          <button type="button" class="btn ${vSum.hasVariants ? 'btn-amber' : 'btn-outline'} btn-xs" data-variants-item="${r.item.id}" title="Υποείδη / Παραλλαγές (χρώματα, τύποι)">🎨${vSum.hasVariants ? ' ' + vSum.variants.length : ''}</button>
                          <button type="button" class="btn btn-outline btn-xs" data-edit-item="${r.item.id}" title="Ορισμός ποσότητας / Επεξεργασία">✎ Ορισμός</button>
                        </div>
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

    main.querySelector('#st-photo-add').addEventListener('click', () => {
      S.get().activeTab = 'receive';
      render();
      setTimeout(() => {
        const camBtn = document.getElementById('photo-cam-start-btn');
        if (camBtn) camBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 60);
    });
    main.querySelector('#st-add-new').addEventListener('click', () => openAddMovementModal(null));
    main.querySelector('#st-reset-period').addEventListener('click', () => openResetPeriodModal());
    main.querySelector('#st-export-csv').addEventListener('click', exportStockCsv);

    const searchEl = main.querySelector('#st-search');
    searchEl.addEventListener('input', () => {
      stockSearch = searchEl.value;
      render();
      const next = document.getElementById('st-search');
      if (next) { next.focus(); next.setSelectionRange(stockSearch.length, stockSearch.length); }
    });

    main.querySelector('#st-cat').addEventListener('change', (e) => {
      stockCatFilter = e.target.value;
      render();
    });

    const sortEl = main.querySelector('#st-sort');
    if (sortEl) {
      sortEl.addEventListener('change', (e) => {
        stockSortMode = e.target.value;
        render();
      });
    }

    main.querySelectorAll('[data-st-status]').forEach((b) => {
      b.addEventListener('click', () => {
        stockStatusFilter = b.getAttribute('data-st-status');
        render();
      });
    });

    main.querySelectorAll('[data-step-item]').forEach((b) => {
      b.addEventListener('click', () => {
        const prevY = window.scrollY;
        const id = b.getAttribute('data-step-item');
        const delta = Number(b.getAttribute('data-step-delta'));
        const row = stock.rows.find((r) => r.item.id === id);
        const realItem = row ? S.ensureRealItemFromRow(row) : null;
        if (!realItem) return;
        S.addMovement({
          itemId: realItem.id,
          type: delta > 0 ? 'manual_in' : 'manual_out',
          qtyDelta: delta,
          date: S.todayISO(),
          sourceApp: 'apothiki',
          note: 'Γρήγορη προσαρμογή ±1'
        });
        S.persist();
        render();
        window.scrollTo(0, prevY);
      });
    });

    main.querySelectorAll('[data-edit-item]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.getAttribute('data-edit-item');
        const row = stock.rows.find((r) => r.item.id === id);
        if (row) openEditItemModal(row);
      });
    });

    main.querySelectorAll('[data-variants-item]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.getAttribute('data-variants-item');
        const row = stock.rows.find((r) => r.item.id === id);
        if (row) openVariantsModal(row);
      });
    });
  }

  /* ---------------- Tab 2: Receive via Photo AI Vision & Live QR/Barcode ---------------- */
  function renderReceiveTab(main) {
    const st = S.get();
    const pending = st.pendingReceipts || [];
    const apiKey = (st.settings && st.settings.geminiApiKey) || '';

    main.innerHTML = `
      <div class="grid-2">
        <!-- A. Live QR / Barcode Scanner -->
        <section class="card">
          <h2 class="card-title">📲 1. Σκανάρισμα QR / Barcode (100% Offline)</h2>
          <p class="card-subtitle" style="margin-bottom:10px;">
            Σκανάρετε Barcode ή QR κουτιού/ετικέτας με την κάμερα του κινητού — την 1η φορά συνδέεται με το είδος, από τη 2η αναγνωρίζεται ακαριαία!
          </p>

          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
            <button type="button" id="qr-start-btn" class="btn btn-primary btn-sm">📷 Άνοιγμα Κάμερας QR/Barcode</button>
            <button type="button" id="qr-stop-btn" class="btn btn-outline btn-sm" hidden>⏹ Διακοπή Κάμερας</button>
          </div>

          <div id="qr-video-wrap" hidden style="margin-bottom:10px; border-radius:10px; overflow:hidden; background:#000; position:relative;">
            <video id="qr-video" playsinline muted style="width:100%; max-height:260px; object-fit:cover; display:block;"></video>
          </div>
          <div id="qr-status" style="font-size:0.78rem; color:var(--ink-secondary); margin-bottom:10px;"></div>

          <form id="qr-manual-form" style="display:flex; gap:6px;">
            <input id="qr-manual-input" class="form-input" style="flex:1;" placeholder="Ή πληκτρολογήστε / σκανάρετε (USB scanner) Barcode / Κωδικό..." />
            <button type="submit" class="btn btn-outline btn-sm">+ Προσθήκη</button>
          </form>
        </section>

        <!-- B. In-App Camera Capture, Photo Upload & Invoices (PDF / Photo / Excel) -->
        <section class="card">
          <h2 class="card-title">📸 2. Φωτογράφιση Υλικού &amp; Τιμολόγια (PDF / Φωτό / Excel)</h2>
          <p class="card-subtitle" style="margin-bottom:10px;">
            <strong>Όλοι οι τρόποι παραλαβής σε 1 σημείο:</strong> κάμερα/φωτό υλικού, <strong>PDF</strong>, <strong>Φωτό Τιμολογίου</strong> ή <strong>Excel (.xlsx/.csv)</strong>!
          </p>

          <div style="display:flex; gap:7px; flex-wrap:wrap; margin-bottom:10px;">
            <button type="button" id="photo-cam-start-btn" class="btn btn-emerald btn-sm">📸 Κάμερα (Εντός Εφαρμογής)</button>
            <label class="btn btn-amber btn-sm" style="cursor:pointer;">
              🖼️ Φωτογραφία Υλικού
              <input id="photo-gallery-input" type="file" accept="image/*" hidden />
            </label>
            <label class="btn btn-primary btn-sm" style="cursor:pointer;">
              📄 Τιμολόγιο PDF (.pdf)
              <input id="invoice-pdf-input" type="file" accept=".pdf,application/pdf" hidden />
            </label>
            <label class="btn btn-outline btn-sm" style="cursor:pointer;">
              🧾 Φωτό Τιμολογίου
              <input id="invoice-photo-input" type="file" accept="image/*" hidden />
            </label>
            <label class="btn btn-emerald btn-sm" style="cursor:pointer;" title="Εισαγωγή αγορών/τιμολογίου από Excel (.xlsx / .csv)">
              📊 Excel Τιμολογίου (.xlsx)
              <input id="invoice-excel-input" type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden />
            </label>
            <input id="photo-vision-input" type="file" accept="image/*" capture="environment" hidden />
          </div>

          <details style="font-size:0.78rem; margin-bottom:8px; background:var(--surface-alt); border:1px solid var(--border); border-radius:8px; padding:6px 10px;">
            <summary style="cursor:pointer; font-weight:700; color:#92400e;">🚚 Επιλογή για Excel: Παράδοση απευθείας σε έργο (προαιρετικό)</summary>
            <div style="margin-top:7px; display:flex; flex-direction:column; gap:6px;">
              <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer; font-weight:600;">
                <input id="rec-inv-direct-chk" type="checkbox" />
                Είσοδος τιμολογίου Excel (+) &amp; άμεση αφαίρεση (−) προς έργο
              </label>
              <input id="rec-inv-prj-name" class="form-input" placeholder="Όνομα έργου (μόνο αν τικάρατε απευθείας σε έργο)" />
            </div>
          </details>

          <div id="photo-cam-wrap" hidden style="margin-bottom:10px; border-radius:10px; overflow:hidden; background:#000; border:2px solid var(--primary);">
            <video id="photo-cam-video" playsinline muted style="width:100%; max-height:290px; object-fit:cover; display:block;"></video>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px 10px; background:#0f172a;">
              <button type="button" id="photo-cam-snap-btn" class="btn btn-emerald btn-sm" style="flex:1;">📸 Λήψη Φωτογραφίας</button>
              <button type="button" id="photo-cam-stop-btn" class="btn btn-outline btn-sm" style="color:#fff; border-color:rgba(255,255,255,0.25);">✕ Κλείσιμο</button>
            </div>
          </div>
          <div id="photo-vision-status" style="font-size:0.8rem; color:var(--ink-secondary); margin-bottom:10px;"></div>

          <details style="font-size:0.8rem; background:var(--surface-alt); border:1px solid var(--border); border-radius:8px; padding:8px 10px;">
            <summary style="cursor:pointer; font-weight:700; color:var(--ink-secondary);">
              🔑 Gemini Flash API Key (AI Όραση) ${apiKey ? `<span class="pill pill-green" style="margin-left:6px;">✓ Ενεργό${st.settings && st.settings.geminiModel ? ' (' + S.escapeHtml(st.settings.geminiModel) + ')' : ' (Auto Flash)'} • ☁️ Sync</span>` : '<span class="pill pill-amber" style="margin-left:6px;">Μόνο OCR (χωρίς AI Key)</span>'}
            </summary>
            <div style="margin-top:8px;">
              <p style="margin:0 0 6px; font-size:0.75rem; color:var(--ink-muted);">
                Επιλέγει <strong>αυτόματα το νεότερο διαθέσιμο Gemini Flash</strong> (<code>gemini-3.8-flash</code> / <code>gemini-3-flash</code> / <code>flash-latest</code>) για Φωτό Υλικού &amp; Τιμολόγια. <strong>☁️ Συγχρονίζεται αυτόματα &amp; ιδιωτικά</strong> με το Cloud Sync μεταξύ υπολογιστή και κινητού!
              </p>
              <div style="display:flex; gap:6px;">
                <input id="gemini-key-input" type="password" class="form-input" value="${S.escapeHtml(apiKey)}" placeholder="AIza..." />
                <button type="button" id="gemini-key-save" class="btn btn-primary btn-xs">Αποθήκευση &amp; Sync</button>
              </div>
            </div>
          </details>
        </section>
      </div>

      <!-- C. Pending Receipts Queue («Προς Παραλαβή») -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">📥 Λίστα Υλικών Προς Παραλαβή (${pending.length})</h2>
            <p class="card-subtitle">Ελέγξτε κωδικό, περιγραφή, ποσότητα &amp; τιμή, επιλέξτε προορισμό και πατήστε <strong>✓ Παραλαβή</strong></p>
          </div>
          ${pending.length > 0 ? `
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" id="rcp-clear-all" class="btn btn-danger-soft btn-sm">🗑️ Διαγραφή Όλων</button>
              <button type="button" id="rcp-confirm-all" class="btn btn-emerald btn-sm">✓ Επιβεβαίωση Όλων (${pending.length})</button>
            </div>
          ` : ''}
        </div>

        <div class="card card-highlight-amber" style="padding:10px 12px; margin-bottom:12px;">
          <div class="form-grid-2">
            <div class="form-row" style="margin-bottom:0;">
              <label class="form-label" for="rcp-dest">Προορισμός Παραλαβής</label>
              <select id="rcp-dest" class="form-select">
                <option value="warehouse" ${receiveDestination === 'warehouse' ? 'selected' : ''}>📦 Παραλαβή στην Αποθήκη Έδρας (+)</option>
                <option value="direct_project" ${receiveDestination === 'direct_project' ? 'selected' : ''}>🚚 Απευθείας σε Έργο (Είσοδος + Άμεση Αφαίρεση)</option>
                <option value="return_from_project" ${receiveDestination === 'return_from_project' ? 'selected' : ''}>↩️ Επιστροφή από Έργο στην Αποθήκη (+)</option>
              </select>
            </div>
            <div class="form-row" style="margin-bottom:0;">
              <label class="form-label" for="rcp-prj-name">Όνομα Έργου (για Απευθείας σε Έργο ή Επιστροφή)</label>
              <input id="rcp-prj-name" class="form-input" value="${S.escapeHtml(receiveProjectName)}" placeholder="π.χ. Όνομα Έργου / Πελάτη" />
            </div>
          </div>
        </div>

        ${pending.length === 0 ? `
          <div class="empty-state">
            Η λίστα «Προς Παραλαβή» είναι άδεια. Σκανάρετε ένα QR/Barcode ή βγάλτε φωτογραφία υλικού παραπάνω!
          </div>
        ` : (() => {
          const priceStats = { up: 0, down: 0, same: 0, newPrice: 0 };
          const allCats = getAllWarehouseCategories();
          const enriched = pending.map((rec) => {
            const ref = S.getReferencePrice(rec);
            const cmp = S.comparePrice(ref.price, rec.unitNetPrice);
            if (cmp.dir === 'up') priceStats.up++;
            else if (cmp.dir === 'down') priceStats.down++;
            else if (cmp.dir === 'same') priceStats.same++;
            else if (cmp.dir === 'new') priceStats.newPrice++;
            const matchInfo = S.findSimilarWarehouseItems ? S.findSimilarWarehouseItems(rec) : { status: 'new', exactMatch: null, similarMatches: [] };
            return { rec, ref, cmp, matchInfo };
          });
          const summaryHtml = (priceStats.up + priceStats.down + priceStats.same + priceStats.newPrice > 0) ? `
            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; padding:8px 12px; margin-bottom:10px; border-radius:10px; background:var(--surface-alt); border:1px solid var(--border); font-size:0.8rem;">
              <strong style="color:var(--ink-secondary);">📊 Σύγκριση Τιμών (με Αποθήκη / Βάση):</strong>
              ${priceStats.up > 0 ? `<span class="pill pill-rose">⬆️ Αυξήσεις: ${priceStats.up}</span>` : ''}
              ${priceStats.down > 0 ? `<span class="pill pill-green">⬇️ Μειώσεις: ${priceStats.down}</span>` : ''}
              ${priceStats.same > 0 ? `<span class="pill pill-slate">＝ Ίδιες: ${priceStats.same}</span>` : ''}
              ${priceStats.newPrice > 0 ? `<span class="pill pill-blue">🆕 Νέες: ${priceStats.newPrice}</span>` : ''}
            </div>
          ` : '';
          return summaryHtml + `
          <div style="display:flex; flex-direction:column; gap:10px;">
            ${enriched.map(({ rec, ref, matchInfo }) => {
              const trendBadge = S.formatPriceTrendBadge(ref.price, rec.unitNetPrice);
              const curCat = rec.category || (S.suggestCategoryFromText ? S.suggestCategoryFromText(rec.description, rec.code) : '');
              const catsForRow = curCat && !allCats.includes(curCat) ? [curCat, ...allCats] : allCats;
              const isSetTotal = rec.qtyMode === 'set_balance';
              const qAmt = Number(rec.qty) || 0;
              let reconHtml = '';
              if (matchInfo.status === 'exact' && matchInfo.exactMatch) {
                const r = matchInfo.exactMatch.row;
                reconHtml = isSetTotal
                  ? `<div style="margin-top:6px; font-size:0.74rem; padding:4px 8px; border-radius:7px; background:#eff6ff; border:1px solid #93c5fd; color:#1e40af;">
                      ⚖️ <strong>Νέο Σύνολο</strong> → ${r.item.code ? '[' + S.escapeHtml(r.item.code) + '] ' : ''}${S.escapeHtml(r.item.description)} (Υπόλ: ${S.formatQty(r.balance)} → <strong>=${S.formatQty(qAmt)} ${S.escapeHtml(r.item.unit)}</strong>)
                    </div>`
                  : `<div style="margin-top:6px; font-size:0.74rem; padding:4px 8px; border-radius:7px; background:#ecfdf5; border:1px solid #a7f3d0; color:#065f46;">
                      ✅ <strong>Προσθήκη (+${S.formatQty(qAmt)})</strong> → ${r.item.code ? '[' + S.escapeHtml(r.item.code) + '] ' : ''}${S.escapeHtml(r.item.description)} (Υπόλ: ${S.formatQty(r.balance)} → <strong>${S.formatQty(r.balance + qAmt)} ${S.escapeHtml(r.item.unit)}</strong>)
                    </div>`;
              } else if (matchInfo.status === 'similar_confirm' && matchInfo.similarMatches.length > 0) {
                const top = matchInfo.similarMatches[0];
                const r = top.row;
                const isMerged = rec.targetItemId === r.item.id && !rec.forceNew;
                const isNew = Boolean(rec.forceNew);
                reconHtml = `<div style="margin-top:6px; font-size:0.74rem; padding:6px 8px; border-radius:7px; background:#fffbeb; border:1px solid #fcd34d; color:#92400e; display:flex; flex-wrap:wrap; justify-content:space-between; align-items:center; gap:6px;">
                  <span>⚠️ <strong>Παρόμοιο είδος:</strong> ${r.item.code ? '[' + S.escapeHtml(r.item.code) + '] ' : ''}${S.escapeHtml(r.item.description)} (Υπόλ: ${S.formatQty(r.balance)} ${S.escapeHtml(r.item.unit)} • <em>${S.escapeHtml((top.diffReasons || []).join(', '))}</em>)</span>
                  <span style="display:flex; gap:5px; flex-wrap:wrap;">
                    <button type="button" class="btn btn-xs ${isMerged ? 'btn-emerald' : 'btn-outline'}" data-rcp-merge="${rec.id}" data-target-id="${S.escapeHtml(r.item.id)}">${isMerged ? '✓ Θα συγχωνευτεί' : (isSetTotal ? '🔗 Ορισμός (=' + S.formatQty(qAmt) + ')' : '🔗 Συγχώνευση (+' + S.formatQty(qAmt) + ')')}</button>
                    <button type="button" class="btn btn-xs ${isNew ? 'btn-primary' : 'btn-outline'}" data-rcp-forcenew="${rec.id}">${isNew ? '✓ Ως νέο είδος' : '🆕 Νέο είδος'}</button>
                  </span>
                </div>`;
              }
              return `
              <div class="card" style="padding:12px; margin-bottom:0; background:var(--surface-alt);">
                <div style="display:flex; gap:12px; flex-wrap:wrap; align-items:flex-start;">
                  ${rec.photoThumb ? `<img src="${rec.photoThumb}" alt="Φωτό υλικού" style="width:74px; height:74px; object-fit:cover; border-radius:8px; border:1px solid var(--border-strong); flex-shrink:0;" />` : ''}
                  <div style="flex:1; min-width:220px;">
                    <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:6px; align-items:center;">
                      <span class="pill ${rec.source === 'barcode_scan' ? 'pill-blue' : (rec.source === 'pdf_invoice' ? 'pill-amber' : 'pill-violet')}">
                        ${rec.source === 'barcode_scan' ? '📲 QR/Barcode' : (rec.source === 'pdf_invoice' ? '📄 Τιμολόγιο PDF' : (rec.source === 'invoice_photo' ? '🧾 Φωτό Τιμολογίου' : '📸 Φωτογραφία'))}
                      </span>
                      <button type="button" class="pill ${isSetTotal ? 'pill-blue' : 'pill-green'}" data-rcp-qtymode="${rec.id}" style="cursor:pointer; border:none;" title="Κλικ για εναλλαγή μεταξύ Προσθήκης (+) και Νέου Συνόλου (=)">
                        ${isSetTotal ? '⚖️ Νέο Σύνολο (=)' : '➕ Προσθήκη (+)'}
                      </button>
                      ${rec.barcode ? `<span class="pill pill-slate">BC: ${S.escapeHtml(rec.barcode.slice(0, 22))}</span>` : ''}
                      ${trendBadge}
                      <span style="font-size:0.74rem; color:var(--ink-muted);">${S.formatDateGR(rec.createdAt)}</span>
                    </div>
                    <div class="rcp-desc-row">
                      <span class="rcp-mini-lbl">Περιγραφή Υλικού</span>
                      <input class="form-input rcp-desc-input" data-rcp-field="description" data-rcp-id="${rec.id}" value="${S.escapeHtml(rec.description)}" placeholder="Περιγραφή / Τύπος υλικού" />
                    </div>
                    <div class="rcp-meta-grid">
                      <div>
                        <span class="rcp-mini-lbl">Κωδικός</span>
                        <input class="form-input" data-rcp-field="code" data-rcp-id="${rec.id}" value="${S.escapeHtml(rec.code)}" placeholder="Κωδικός" style="padding:5px 7px; font-size:0.82rem; width:100%;" />
                      </div>
                      <div>
                        <span class="rcp-mini-lbl">Ποσότητα</span>
                        <input type="number" step="0.01" min="0.01" class="form-input" data-rcp-field="qty" data-rcp-id="${rec.id}" value="${rec.qty}" style="padding:5px 7px; font-size:0.84rem; text-align:center; font-weight:700; width:100%;" />
                      </div>
                      <div>
                        <span class="rcp-mini-lbl">Μ.Μ.</span>
                        <input class="form-input" data-rcp-field="unit" data-rcp-id="${rec.id}" value="${S.escapeHtml(rec.unit)}" placeholder="Μ.Μ." style="padding:5px 7px; font-size:0.82rem; width:100%;" />
                      </div>
                      <div>
                        <span class="rcp-mini-lbl">Τιμή Μον. (€ καθ.)</span>
                        <input type="number" step="0.01" min="0" class="form-input" data-rcp-field="unitNetPrice" data-rcp-id="${rec.id}" value="${Number(rec.unitNetPrice) || 0}" placeholder="€ καθ." title="Καθαρή τιμή μονάδας (€)" style="padding:5px 7px; font-size:0.82rem; text-align:right; width:100%;" />
                      </div>
                    </div>
                    <div style="margin-top:5px; display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                      <select class="form-select" data-rcp-field="category" data-rcp-id="${rec.id}" style="width:auto; max-width:240px; padding:3px 7px; font-size:0.75rem;">
                        <option value="">Κατηγορία (αυτόματη)</option>
                        ${catsForRow.map((c) => `<option value="${S.escapeHtml(c)}" ${curCat === c ? 'selected' : ''}>${S.escapeHtml(c)}</option>`).join('')}
                      </select>
                    </div>
                    ${reconHtml}
                  </div>
                  <div style="display:flex; gap:6px; align-items:center;">
                    ${rec.photoThumb && apiKey ? `<button type="button" class="btn btn-outline btn-xs" data-rcp-ai="${rec.id}" title="Ανάλυση φωτογραφίας με Gemini AI">🤖 AI</button>` : ''}
                    <button type="button" class="btn btn-emerald btn-xs" data-rcp-confirm="${rec.id}">✓ Παραλαβή</button>
                    <button type="button" class="btn btn-danger-soft btn-xs" data-rcp-del="${rec.id}" title="Αφαίρεση">✕</button>
                  </div>
                </div>
              </div>
            `;
            }).join('')}
          </div>`;
        })()}
      </section>
    `;

    // Bind destination & project name
    main.querySelector('#rcp-dest').addEventListener('change', (e) => { receiveDestination = e.target.value; });
    main.querySelector('#rcp-prj-name').addEventListener('input', (e) => { receiveProjectName = e.target.value; });

    // Save & auto-detect newest active Gemini Flash model for this API key (and sync privately via Cloud Sync!)
    main.querySelector('#gemini-key-save').addEventListener('click', async () => {
      const btn = main.querySelector('#gemini-key-save');
      const val = main.querySelector('#gemini-key-input').value.trim();
      const curSt = S.get();
      if (!curSt.settings) curSt.settings = {};
      curSt.settings.geminiApiKey = val;
      curSt.settings.geminiModel = '';
      curSt.settings.geminiApiKeyUpdatedAt = new Date().toISOString();
      if (val && navigator.onLine !== false && Scanner.discoverGeminiFlashModels) {
        if (btn) { btn.disabled = true; btn.textContent = '⏳ Έλεγχος…'; }
        const models = await Scanner.discoverGeminiFlashModels(val);
        if (models && models.length > 0) {
          curSt.settings.geminiModel = models[0];
          S.persist();
          render();
          toast(`✓ Gemini API Key ΟΚ (${models[0]}) & συγχρονίζεται με κινητό!`);
          return;
        }
      }
      S.persist();
      render();
      toast(val ? 'Το Gemini API Key αποθηκεύτηκε & συγχρονίζεται (Auto Flash)!' : 'Το Gemini API Key αφαιρέθηκε');
    });

    // Live QR/Barcode Camera Scanner
    const startBtn = main.querySelector('#qr-start-btn');
    const stopBtn = main.querySelector('#qr-stop-btn');
    const videoWrap = main.querySelector('#qr-video-wrap');
    const videoEl = main.querySelector('#qr-video');
    const qrStatus = main.querySelector('#qr-status');

    function handleDetectedCode(rawVal) {
      const m = Scanner.matchScannedCode(rawVal);
      if (!m) return;
      S.enqueuePendingReceipt({
        code: m.code,
        barcode: m.barcode,
        description: m.description,
        qty: 1,
        unit: m.unit,
        unitNetPrice: m.unitNetPrice,
        source: 'barcode_scan',
        note: m.matched ? 'Αυτόματη αναγνώριση QR/Barcode' : 'Νέο Barcode (θα αποθηκευτεί με την παραλαβή)'
      });
      render();
      toast(m.matched ? `Αναγνωρίστηκε: ${m.description}` : `Σκαναρίστηκε νέο Barcode: ${rawVal}`);
    }

    startBtn.addEventListener('click', () => {
      videoWrap.hidden = false;
      stopBtn.hidden = false;
      qrStatus.textContent = 'Στρέψτε την κάμερα σε Barcode ή QR…';
      Scanner.startLiveQrScanner(
        videoEl,
        (rawVal) => handleDetectedCode(rawVal),
        (errMsg) => {
          videoWrap.hidden = true;
          stopBtn.hidden = true;
          qrStatus.textContent = '⚠️ ' + errMsg;
        }
      );
    });

    stopBtn.addEventListener('click', () => {
      Scanner.stopCamera();
      videoWrap.hidden = true;
      stopBtn.hidden = true;
      qrStatus.textContent = '';
    });

    // Manual Barcode / USB Scanner input
    main.querySelector('#qr-manual-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = main.querySelector('#qr-manual-input');
      const val = inp.value.trim();
      if (!val) return;
      inp.value = '';
      handleDetectedCode(val);
    });

    // Shared Credit-vs-Cash Invoice Payment-Terms Router (used by BOTH PDF & Gemini Invoice Photo!)
    function routeInvoicePaymentMeta(meta, fileName, sourceLabel) {
      let balMsg = '';
      if (!meta || !window.TNSync) return balMsg;
      const isCredit = meta.paymentTerms === 'credit';
      const isPaidNow = meta.paymentTerms === 'cash' || meta.paymentTerms === 'card' || meta.paymentTerms === 'bank';
      const hasAccBal = Number(meta.accountBalance) > 0;
      const hasInvTot = Number(meta.invoiceTotal) > 0;
      const srcTag = sourceLabel || 'PDF';

      if (isCredit) {
        if ((hasAccBal || hasInvTot) && typeof window.TNSync.recordSupplierInvoiceBalance === 'function') {
          const balRec = window.TNSync.recordSupplierInvoiceBalance({
            supplier: meta.supplier,
            balance: hasAccBal ? meta.accountBalance : 0,
            invoiceTotal: hasInvTot ? meta.invoiceTotal : 0,
            paymentTerms: 'credit',
            invoiceDate: meta.invoiceDate,
            invoiceNo: meta.invoiceNo,
            note: `Επί Πιστώσει • ${srcTag}: ${fileName}`,
            sourceApp: 'apothiki'
          });
          if (balRec && balRec._syncStatus === 'unchanged') {
            balMsg = ` • 💰 Επί Πιστώσει (${meta.supplier}): ήδη ενημερωμένο στις Υποχρεώσεις (${S.formatMoney(balRec.balance)})`;
          } else if (balRec && balRec._syncStatus === 'older_ignored') {
            balMsg = ` • ℹ️ Παλαιότερο τιμολόγιο ${meta.supplier} (κρατήθηκε νεότερο υπόλοιπο)`;
          } else if (balRec && balRec._syncStatus === 'added') {
            balMsg = ` • 🔔 Επί Πιστώσει → Υποχρεώσεις: +${S.formatMoney(meta.invoiceTotal)} στον ${meta.supplier} (νέο υπόλ. ${S.formatMoney(balRec.balance)})`;
          } else if (balRec) {
            balMsg = ` • 🔔 Επί Πιστώσει → Υποχρεώσεις & Cloud: ${meta.supplier} ${S.formatMoney(balRec.balance)}`;
          }
        }
      } else if (isPaidNow && hasInvTot) {
        if (typeof window.TNSync.pushPaidInvoiceToVisionBoardQuick === 'function') {
          window.TNSync.pushPaidInvoiceToVisionBoardQuick({
            supplier: meta.supplier,
            invoiceNo: meta.invoiceNo,
            invoiceTotal: meta.invoiceTotal,
            paymentMethod: meta.paymentMethodLabel || 'Μετρητά',
            date: meta.invoiceDate,
            note: `${srcTag} Αποθήκης: ${fileName}`
          });
          balMsg = ` • ⚡ ${meta.paymentMethodLabel || 'Πληρωμένο'} (${S.formatMoney(meta.invoiceTotal)}) → στάλθηκε στη Γρήγορη VB για επιβεβαίωση`;
        }
        if (hasAccBal && typeof window.TNSync.recordSupplierInvoiceBalance === 'function') {
          window.TNSync.recordSupplierInvoiceBalance({
            supplier: meta.supplier,
            balance: meta.accountBalance,
            invoiceDate: meta.invoiceDate,
            invoiceNo: meta.invoiceNo,
            note: `${srcTag}: ${fileName}`,
            sourceApp: 'apothiki'
          });
        }
      } else if (hasAccBal && typeof window.TNSync.recordSupplierInvoiceBalance === 'function') {
        const balRec = window.TNSync.recordSupplierInvoiceBalance({
          supplier: meta.supplier,
          balance: meta.accountBalance,
          invoiceDate: meta.invoiceDate,
          invoiceNo: meta.invoiceNo,
          note: `${srcTag}: ${fileName}`,
          sourceApp: 'apothiki'
        });
        if (balRec && balRec._syncStatus === 'unchanged') {
          balMsg = ` • 💰 Υπόλοιπο ${meta.supplier} (${S.formatMoney(meta.accountBalance)}) ήδη ενημερωμένο στις Υποχρεώσεις`;
        } else if (balRec && balRec._syncStatus === 'older_ignored') {
          balMsg = ` • ℹ️ Παλαιότερο τιμολόγιο ${meta.supplier} (κρατήθηκε νεότερο υπόλοιπο)`;
        } else if (balRec) {
          balMsg = ` • 🔔 Υποχρεώσεις & Cloud Sync: ${meta.supplier} ${S.formatMoney(meta.accountBalance)}`;
        }
      }
      return balMsg;
    }

    // Duplicate Invoice Guard (checks importedInvoices history + pendingReceipts + past movements!)
    function findDuplicateInvoice(meta, fileName) {
      const st = S.get();
      if (!st) return null;
      const fnRaw = String(fileName || '').trim();
      const fnNorm = Xlsx.normalizeText(fnRaw);
      const invNoRaw = String((meta && meta.invoiceNo) || '').trim();
      const invNoNorm = Xlsx.normalizeText(invNoRaw);
      const supNorm = Xlsx.normalizeText((meta && meta.supplier) || '');

      // 1. Check recorded importedInvoices log
      const hist = Array.isArray(st.importedInvoices) ? st.importedInvoices : [];
      const hitHist = hist.find((h) => {
        if (!h) return false;
        const hInv = Xlsx.normalizeText(h.invoiceNo || '');
        const hSup = Xlsx.normalizeText(h.supplier || '');
        const hFn = Xlsx.normalizeText(h.fileName || '');
        if (invNoNorm && invNoNorm.length >= 3 && hInv === invNoNorm && (!supNorm || !hSup || hSup === supNorm)) return true;
        if (fnNorm && fnNorm.length >= 5 && hFn === fnNorm) return true;
        return false;
      });
      if (hitHist) {
        return {
          where: 'Αποθήκη',
          when: hitHist.at ? String(hitHist.at).slice(0, 10) : (hitHist.invoiceDate || ''),
          label: hitHist.invoiceNo ? `${hitHist.supplier ? hitHist.supplier + ' ' : ''}${hitHist.invoiceNo}` : (hitHist.fileName || fnRaw)
        };
      }

      // 2. Check current pendingReceipts queue (already waiting for review!)
      const pendingHit = (st.pendingReceipts || []).find((pr) => {
        const n = Xlsx.normalizeText((pr && pr.note) || '');
        if (!n) return false;
        if (fnNorm && fnNorm.length >= 5 && n.includes(fnNorm)) return true;
        if (invNoNorm && invNoNorm.length >= 4 && n.includes(invNoNorm)) return true;
        return false;
      });
      if (pendingHit) {
        return { where: 'λίστα «Προς Παραλαβή»', when: '', label: invNoRaw || fnRaw };
      }

      // 3. Check historical movements (catches older invoices imported before v3.7!)
      const mvHit = (st.movements || []).find((mv) => {
        if (!mv) return false;
        const n = Xlsx.normalizeText((mv.note || '') + ' ' + (mv.sourceRef || ''));
        if (!n) return false;
        if (fnNorm && fnNorm.length >= 5 && n.includes(fnNorm)) return true;
        if (invNoNorm && invNoNorm.length >= 4 && n.includes(invNoNorm)) return true;
        return false;
      });
      if (mvHit) {
        return { where: 'ιστορικό κινήσεων Αποθήκης', when: mvHit.date || '', label: invNoRaw || fnRaw };
      }
      return null;
    }

    function recordImportedInvoice(meta, fileName, itemsCount) {
      const st = S.get();
      if (!st) return;
      if (!Array.isArray(st.importedInvoices)) st.importedInvoices = [];
      const invNo = String((meta && meta.invoiceNo) || '').trim();
      const supplier = String((meta && meta.supplier) || '').trim();
      const key = Xlsx.normalizeText(`${supplier}|${invNo || fileName || ''}`) || ('inv_' + Date.now());
      const now = new Date().toISOString();
      const existing = st.importedInvoices.find((x) => x && x.id === key);
      if (existing) {
        existing.at = now;
        existing.updatedAt = now;
        existing.itemsCount = itemsCount || existing.itemsCount || 0;
      } else {
        st.importedInvoices.unshift({
          id: key,
          fileName: String(fileName || '').trim(),
          supplier,
          invoiceNo: invNo,
          invoiceDate: (meta && meta.invoiceDate) || S.todayISO(),
          itemsCount: itemsCount || 0,
          at: now,
          updatedAt: now
        });
        if (st.importedInvoices.length > 200) st.importedInvoices = st.importedInvoices.slice(0, 200);
      }
      S.persist();
    }

    // PDF Invoice Import (Gemini AI PDF Vision OR 100% Offline PDF text extractor) + Live Progress Bar!
    const photoStatus = main.querySelector('#photo-vision-status');
    let scanProgTimer = null;
    let scanProgVal = 0;
    function stopScanProgress() {
      if (scanProgTimer) { clearInterval(scanProgTimer); scanProgTimer = null; }
    }
    function setScanProgress(pct, label, creepMax) {
      stopScanProgress();
      scanProgVal = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
      const drawBar = (v, txt) => {
        if (!photoStatus) return;
        const barCol = v >= 100 ? '#10b981' : 'linear-gradient(90deg,#0ea5e9,#10b981)';
        photoStatus.innerHTML = `
          <div style="background:#f8fafc;border:1px solid #cbd5e1;border-radius:10px;padding:8px 10px;margin-top:4px;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;font-size:0.8rem;font-weight:700;color:#0f172a;margin-bottom:5px;">
              <span>${S.escapeHtml(txt)}</span>
              <span style="color:#0284c7;font-variant-numeric:tabular-nums;">${v}%</span>
            </div>
            <div style="height:8px;border-radius:999px;background:#e2e8f0;overflow:hidden;">
              <div style="height:100%;width:${v}%;background:${barCol};border-radius:999px;transition:width 0.25s ease;"></div>
            </div>
          </div>
        `;
      };
      drawBar(scanProgVal, label);
      if (creepMax && creepMax > scanProgVal) {
        scanProgTimer = setInterval(() => {
          if (scanProgVal < creepMax) {
            scanProgVal = Math.min(creepMax, scanProgVal + (scanProgVal < creepMax - 8 ? 3 : 1));
            drawBar(scanProgVal, label);
          } else {
            stopScanProgress();
          }
        }, 420);
      }
    }

    const getLiveApiKey = () => String((S.get().settings && S.get().settings.geminiApiKey) || '').trim();
    main.querySelector('#invoice-pdf-input').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const liveKey = getLiveApiKey();
      setScanProgress(8, `📄 Ανάγνωση PDF τιμολογίου «${file.name}»…`, 28);
      try {
        const res = await Scanner.analyzeInvoicePdf(file, liveKey, (pct, msg, creepTo) => {
          setScanProgress(pct, msg, creepTo);
        });
        stopScanProgress();
        const meta = res.invoiceMeta || null;
        const balMsg = routeInvoicePaymentMeta(meta, file.name, 'PDF');
        if (res.items && res.items.length > 0) {
          const dupHit = findDuplicateInvoice(meta, file.name);
          if (dupHit) {
            const whenTxt = dupHit.when ? ` (${dupHit.when})` : '';
            const proceedDup = confirm(
              `⚠️ Προσοχή — Πιθανή Διπλοεισαγωγή Τιμολογίου!\n\n` +
              `Το τιμολόγιο «${dupHit.label}» υπάρχει ήδη (${dupHit.where}${whenTxt}).\n` +
              `Το υπόλοιπο προμηθευτή ελέγχθηκε/ενημερώθηκε αυτόματα.\n\n` +
              `Θέλετε παρ' όλα αυτά να ξαναπροστεθούν τα ${res.items.length} υλικά του στη λίστα «Προς Παραλαβή»;\n` +
              `(Πατήστε Ακύρωση για να ΜΗΝ γίνει διπλοεισαγωγή υλικών.)`
            );
            if (!proceedDup) {
              recordImportedInvoice(meta, file.name, res.items.length);
              photoStatus.textContent = `ℹ️ Το τιμολόγιο «${file.name}» είχε ήδη εισαχθεί — ΔΕΝ ξαναπροστέθηκαν υλικά.${balMsg}`;
              toast(`✓ Αποφεύχθηκε διπλοεισαγωγή υλικών${balMsg}`);
              return;
            }
          }
          const invTag = meta && meta.invoiceNo ? ` • ${meta.invoiceNo}` : '';
          res.items.forEach((d) => {
            S.enqueuePendingReceipt({
              code: d.code,
              barcode: '',
              description: d.description,
              qty: d.qty,
              unit: d.unit,
              unitNetPrice: d.unitNetPrice,
              source: 'pdf_invoice',
              note: `${res.method === 'gemini_pdf' ? 'PDF AI' : 'PDF Offline'}${invTag} • ${file.name}`
            });
          });
          recordImportedInvoice(meta, file.name, res.items.length);
          render();
          toast(`✓ Εντοπίστηκαν ${res.items.length} υλικά από το PDF «${file.name}» → Προς Παραλαβή!${balMsg}`);
        } else {
          // NEVER insert the PDF filename itself as a material item!
          photoStatus.textContent = (liveKey
            ? `⚠️ Δεν εντοπίστηκαν γραμμές υλικών στο «${file.name}» — ελέγξτε αν το PDF είναι καθαρό.`
            : `⚠️ Το «${file.name}» δεν περιείχε αναγνώσιμο πίνακα κειμένου (πιθανώς σκαναρισμένη εικόνα). Για σκαναρισμένα PDF βάλτε προαιρετικά Gemini API Key ή ανεβάστε το ως φωτογραφία.`) + balMsg;
          toast(balMsg ? `Ενημερώθηκε υπόλοιπο προμηθευτή${balMsg}` : 'Δεν εντοπίστηκαν υλικά στο PDF (δεν προστέθηκε το αρχείο ως είδος).');
        }
      } catch (err) {
        stopScanProgress();
        photoStatus.textContent = '⚠️ Σφάλμα PDF: ' + (err.message || '');
      } finally {
        stopScanProgress();
        e.target.value = '';
      }
    });

    // Shared Single-Material Photo Processor (In-app Camera OR Gallery Upload -> Gemini AI Vision / Barcode / Free OCR -> Confirmation Modal!)
    async function processMaterialPhotoData(fileOrDataUrl, sourceLabel) {
      if (!fileOrDataUrl) return;
      const liveKey = getLiveApiKey();
      setScanProgress(15, '⏳ Προετοιμασία φωτογραφίας υλικού…');
      try {
        const aiJpeg = await Scanner.resizeImageToJpeg(fileOrDataUrl, 1280, 0.84);
        const thumbJpeg = await Scanner.resizeImageToJpeg(fileOrDataUrl, 360, 0.75);

        // Layer 1: Instant Offline Barcode/QR inside photo (used directly if no Gemini API key, or attached as barcode hint when Gemini is active)
        setScanProgress(30, '🔎 Έλεγχος Barcode / QR…');
        const codes = await Scanner.detectBarcodeInImageDataUrl(aiJpeg);
        if (codes.length > 0 && !liveKey) {
          const m = Scanner.matchScannedCode(codes[0]);
          stopScanProgress();
          photoStatus.textContent = '';
          openPhotoMaterialConfirmModal({
            code: m.code,
            barcode: m.barcode,
            description: m.matched ? m.description : '',
            unit: m.unit,
            unitNetPrice: m.unitNetPrice,
            photoThumb: thumbJpeg,
            methodLabel: '📲 QR/Barcode από Φωτογραφία'
          });
          return;
        }

        // Layer 2: Gemini AI Vision ALWAYS runs first when API key is configured & online
        let aiFallbackNote = '';
        if (liveKey && navigator.onLine !== false) {
          const activeMod = (S.get().settings && S.get().settings.geminiModel) || 'Gemini Flash';
          setScanProgress(45, `🤖 Ανάγνωση υλικού με ${activeMod}…`, 92);
          try {
            const detected = await Scanner.analyzePhotoWithGemini(aiJpeg, liveKey, 'photo');
            stopScanProgress();
            const usedModel = (S.get().settings && S.get().settings.geminiModel) || 'Gemini Flash';
            if (detected.length === 1) {
              photoStatus.textContent = '';
              openPhotoMaterialConfirmModal(Object.assign({}, detected[0], {
                barcode: codes[0] || '',
                photoThumb: thumbJpeg,
                methodLabel: `🤖 Gemini AI (${usedModel})`
              }));
              return;
            } else if (detected.length > 1) {
              detected.forEach((d) => {
                S.enqueuePendingReceipt({
                  code: d.code,
                  barcode: codes[0] || '',
                  description: d.description,
                  category: d.category || '',
                  qty: d.qty,
                  unit: d.unit,
                  unitNetPrice: d.unitNetPrice,
                  source: 'photo_vision',
                  photoThumb: thumbJpeg,
                  note: `Gemini AI (${usedModel} • πολλαπλά είδη)`
                });
              });
              render();
              toast(`🤖 Gemini AI εντόπισε ${detected.length} υλικά → Προς Παραλαβή!`);
              return;
            }
          } catch (aiErr) {
            aiFallbackNote = (aiErr && aiErr.message) ? aiErr.message : 'Αποτυχία AI';
            photoStatus.textContent = `⚠️ ${aiFallbackNote} — δοκιμή ενσωματωμένου OCR…`;
          }
        }

        // Layer 3: Built-in FREE OCR (Greek + English, ZERO API key needed!)
        let ocrHit = null;
        if (navigator.onLine !== false && Scanner.analyzePhotoWithOcr) {
          setScanProgress(10, '🔎 Ανάγνωση κειμένου/κωδικού από φωτογραφία (OCR)…');
          try {
            ocrHit = await Scanner.analyzePhotoWithOcr(aiJpeg, (pct) => {
              setScanProgress(Math.max(10, pct), '🔎 Ανάγνωση φωτογραφίας (OCR)…');
            });
          } catch (ocrErr) {
            ocrHit = null;
          }
          stopScanProgress();
        }

        photoStatus.textContent = aiFallbackNote ? `ℹ️ Gemini: ${aiFallbackNote}` : '';
        openPhotoMaterialConfirmModal({
          code: (ocrHit && ocrHit.code) || codes[0] || '',
          barcode: codes[0] || '',
          description: (ocrHit && ocrHit.description) || '',
          category: (ocrHit && ocrHit.category) || '',
          unit: (ocrHit && ocrHit.unit) || 'ΤΕΜ',
          unitNetPrice: (ocrHit && ocrHit.unitNetPrice) || 0,
          photoThumb: thumbJpeg,
          methodLabel: ocrHit && (ocrHit.description || ocrHit.code) ? '🔎 OCR Φωτογραφίας' : (sourceLabel || '📸 Φωτογραφία Υλικού')
        });
      } catch (err) {
        photoStatus.textContent = '⚠️ Σφάλμα εικόνας: ' + (err.message || '');
      }
    }

    // In-App Live Photo Camera controls
    const photoCamStart = main.querySelector('#photo-cam-start-btn');
    const photoCamWrap = main.querySelector('#photo-cam-wrap');
    const photoCamVideo = main.querySelector('#photo-cam-video');
    const photoCamSnap = main.querySelector('#photo-cam-snap-btn');
    const photoCamStop = main.querySelector('#photo-cam-stop-btn');

    if (photoCamStart) {
      photoCamStart.addEventListener('click', async () => {
        photoStatus.textContent = '⏳ Άνοιγμα κάμερας…';
        photoCamWrap.hidden = false;
        const okCam = await Scanner.startPhotoCamera(photoCamVideo, (errMsg) => {
          photoCamWrap.hidden = true;
          photoStatus.textContent = '⚠️ ' + errMsg + ' — άνοιγμα συσκευής κάμερας…';
          const fallbackInp = main.querySelector('#photo-vision-input');
          if (fallbackInp) fallbackInp.click();
        });
        if (okCam) photoStatus.textContent = '📸 Στρέψτε την κάμερα στο υλικό/ετικέτα και πατήστε «Λήψη Φωτογραφίας»!';
      });
    }
    if (photoCamStop) {
      photoCamStop.addEventListener('click', () => {
        Scanner.stopCamera();
        photoCamWrap.hidden = true;
        photoStatus.textContent = '';
      });
    }
    if (photoCamSnap) {
      photoCamSnap.addEventListener('click', async () => {
        const snapDataUrl = Scanner.capturePhotoFromVideo(photoCamVideo, 1400, 0.86);
        Scanner.stopCamera();
        photoCamWrap.hidden = true;
        if (snapDataUrl) await processMaterialPhotoData(snapDataUrl, '📸 Κάμερα εντός εφαρμογής');
      });
    }

    // Shared Invoice Photo Handler (multi-line invoice photo)
    async function processInvoicePhotoFile(file) {
      if (!file) return;
      const liveKey = getLiveApiKey();
      setScanProgress(15, '⏳ Προετοιμασία φωτογραφίας τιμολογίου (υψηλή ανάλυση)…');
      try {
        const aiJpeg = await Scanner.resizeImageToJpeg(file, 1800, 0.88);
        const thumbJpeg = await Scanner.resizeImageToJpeg(file, 360, 0.72);
        if (liveKey && navigator.onLine !== false) {
          setScanProgress(38, '🤖 Ανάγνωση γραμμών τιμολογίου & υπολοίπου με Gemini AI…', 93);
          try {
            const detected = await Scanner.analyzePhotoWithGemini(aiJpeg, liveKey, 'invoice');
            setScanProgress(100, `✅ Ολοκληρώθηκε η ανάγνωση (${detected.length} υλικά)!`);
            const invMeta = detected && detected.invoiceMeta ? detected.invoiceMeta : null;
            const balMsg = routeInvoicePaymentMeta(invMeta, file.name, 'Φωτό Τιμολ.');
            if (detected.length > 0) {
              const dupHit = findDuplicateInvoice(invMeta, file.name);
              if (dupHit) {
                const whenTxt = dupHit.when ? ` (${dupHit.when})` : '';
                const proceedDup = confirm(
                  `⚠️ Προσοχή — Πιθανή Διπλοεισαγωγή Τιμολογίου!\n\n` +
                  `Το τιμολόγιο «${dupHit.label}» υπάρχει ήδη (${dupHit.where}${whenTxt}).\n` +
                  `Το υπόλοιπο προμηθευτή ελέγχθηκε/ενημερώθηκε αυτόματα.\n\n` +
                  `Θέλετε παρ' όλα αυτά να ξαναπροστεθούν τα ${detected.length} υλικά του στη λίστα «Προς Παραλαβή»;\n` +
                  `(Πατήστε Ακύρωση για να ΜΗΝ γίνει διπλοεισαγωγή υλικών.)`
                );
                if (!proceedDup) {
                  recordImportedInvoice(invMeta, file.name, detected.length);
                  photoStatus.textContent = `ℹ️ Το τιμολόγιο «${dupHit.label}» είχε ήδη εισαχθεί — ΔΕΝ ξαναπροστέθηκαν υλικά.${balMsg}`;
                  toast(`✓ Αποφεύχθηκε διπλοεισαγωγή υλικών${balMsg}`);
                  return;
                }
              }
              const invTag = invMeta && invMeta.invoiceNo ? ` • ${invMeta.invoiceNo}` : '';
              detected.forEach((d) => {
                S.enqueuePendingReceipt({
                  code: d.code,
                  barcode: '',
                  description: d.description,
                  category: d.category || '',
                  qty: d.qty,
                  unit: d.unit,
                  unitNetPrice: d.unitNetPrice,
                  source: 'invoice_photo',
                  photoThumb: thumbJpeg,
                  note: (d.matchedCatalog ? 'AI Vision + Βάση Τιμών' : 'AI Vision') + invTag + ` • ${file.name}`
                });
              });
              recordImportedInvoice(invMeta, file.name, detected.length);
              render();
              toast(`AI εντόπισε ${detected.length} υλικά → Προς Παραλαβή!${balMsg}`);
              return;
            } else if (balMsg) {
              render();
              toast(`Ενημερώθηκαν στοιχεία τιμολογίου${balMsg}`);
              return;
            }
          } catch (aiErr) {
            photoStatus.textContent = '⚠️ ' + aiErr.message + ' — η φωτό μπήκε στην ουρά Προς Παραλαβή.';
          }
        }
        S.enqueuePendingReceipt({
          code: '',
          barcode: '',
          description: `Τιμολόγιο (${file.name})`,
          qty: 1,
          unit: 'ΤΕΜ',
          source: 'invoice_photo',
          photoThumb: thumbJpeg,
          note: liveKey ? 'Αναμονή ανάλυσης / χειροκίνητη συμπλήρωση' : 'Βάλτε Gemini API Key για αυτόματη ανάγνωση τιμολογίου ή συμπληρώστε χειροκίνητα'
        });
        render();
        toast('Η φωτογραφία τιμολογίου προστέθηκε στη λίστα «Προς Παραλαβή»!');
      } catch (err) {
        photoStatus.textContent = '⚠️ Σφάλμα εικόνας: ' + (err.message || '');
      }
    }

    main.querySelector('#photo-gallery-input').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      await processMaterialPhotoData(f, '🖼️ Εισαγωγή Φωτογραφίας');
      e.target.value = '';
    });
    main.querySelector('#invoice-photo-input').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      await processInvoicePhotoFile(f);
      e.target.value = '';
    });
    const invExcelInp = main.querySelector('#invoice-excel-input');
    if (invExcelInp) {
      invExcelInp.addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const rows = await Xlsx.parseInvoiceRows(file);
          if (!rows.length) {
            toast('Δεν βρέθηκαν γραμμές με Ποσότητα > 0 στο Excel');
            return;
          }
          const dirChk = main.querySelector('#rec-inv-direct-chk');
          const dirPrjEl = main.querySelector('#rec-inv-prj-name');
          const isDirect = Boolean(dirChk && dirChk.checked);
          const directPrj = dirPrjEl ? dirPrjEl.value.trim() : '';
          let added = 0;
          let skipped = 0;
          rows.forEach((r) => {
            const item = S.findOrCreateItem({
              code: r.code,
              description: r.description,
              category: r.category,
              unit: r.unit,
              unitNetPrice: r.unitNetPrice
            });
            const refBase = `invoice_xlsx:${file.name}:${r.rowNum}:${r.code || Xlsx.normalizeText(r.description)}`;
            if (isDirect) {
              const res = S.receiveDirectToProject({
                itemId: item.id,
                qty: r.qty,
                date: S.todayISO(),
                projectName: directPrj || file.name,
                sourceApp: 'excel_invoice',
                sourceRefBase: refBase,
                note: `Excel: ${file.name}`
              });
              if (res.addedIn || res.addedOut) added++;
              else skipped++;
            } else {
              const mv = S.addMovement({
                itemId: item.id,
                type: 'invoice_in',
                qtyDelta: r.qty,
                date: S.todayISO(),
                sourceApp: 'excel_invoice',
                sourceRef: refBase,
                note: `Τιμολόγιο Excel: ${file.name}`
              });
              if (mv) added++;
              else skipped++;
            }
          });
          S.persist();
          render();
          toast(isDirect
            ? `Απευθείας σε έργο: +${added} είσοδος & άμεση αφαίρεση (${skipped} ήδη υπάρχουσες)`
            : `Εισήχθησαν +${added} υλικά από Excel τιμολόγιο (${skipped} ήδη υπάρχουσες)`);
        } catch (err) {
          console.error(err);
          toast('Σφάλμα ανάγνωσης Excel: ' + (err.message || ''));
        } finally {
          e.target.value = '';
        }
      });
    }
    main.querySelector('#photo-vision-input').addEventListener('change', async (e) => {
      const f = e.target.files && e.target.files[0];
      await processMaterialPhotoData(f, '📸 Κάμερα συσκευής');
      e.target.value = '';
    });

    const clearAllBtn = main.querySelector('#rcp-clear-all');
    if (clearAllBtn) {
      clearAllBtn.addEventListener('click', () => {
        if (!confirm(`Σίγουρα θέλετε να διαγράψετε όλα τα ${pending.length} εκκρεμή υλικά από τη λίστα «Προς Παραλαβή»;`)) return;
        S.clearAllPendingReceipts();
        render();
        toast('Καθαρίστηκαν όλα τα εκκρεμή υλικά παραλαβής');
      });
    }

    // Inline edits on pending receipts
    main.querySelectorAll('[data-rcp-field]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const id = inp.getAttribute('data-rcp-id');
        const field = inp.getAttribute('data-rcp-field');
        const rec = (st.pendingReceipts || []).find((r) => r.id === id);
        if (!rec) return;
        rec[field] = field === 'qty'
          ? (Number(inp.value) || 1)
          : (field === 'unitNetPrice' ? (Number(inp.value) || 0) : inp.value.trim());
        S.persist();
        if (field === 'unitNetPrice' || field === 'code' || field === 'description' || field === 'unit' || field === 'qty') render();
      });
    });

    // Toggle Add (+) vs Set New Total (=) on any pending row
    main.querySelectorAll('[data-rcp-qtymode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-rcp-qtymode');
        const rec = (st.pendingReceipts || []).find((r) => r.id === id);
        if (!rec) return;
        rec.qtyMode = rec.qtyMode === 'set_balance' ? 'add' : 'set_balance';
        S.persist();
        render();
      });
    });

    // Toggle merge-with-similar vs force-new on pending rows with differences
    main.querySelectorAll('[data-rcp-merge]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-rcp-merge');
        const targetId = btn.getAttribute('data-target-id');
        const rec = (st.pendingReceipts || []).find((r) => r.id === id);
        if (!rec) return;
        rec.targetItemId = targetId;
        rec.forceNew = false;
        S.persist();
        render();
      });
    });
    main.querySelectorAll('[data-rcp-forcenew]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-rcp-forcenew');
        const rec = (st.pendingReceipts || []).find((r) => r.id === id);
        if (!rec) return;
        rec.targetItemId = '';
        rec.forceNew = true;
        S.persist();
        render();
      });
    });

    // Retry AI analysis on queued thumbnail
    main.querySelectorAll('[data-rcp-ai]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-rcp-ai');
        const liveKey = getLiveApiKey();
        const rec = (st.pendingReceipts || []).find((r) => r.id === id);
        if (!rec || !rec.photoThumb || !liveKey) return;
        btn.disabled = true;
        btn.textContent = '⏳';
        try {
          const detected = await Scanner.analyzePhotoWithGemini(rec.photoThumb, liveKey);
          if (detected.length > 0) {
            rec.code = detected[0].code || rec.code;
            rec.description = detected[0].description || rec.description;
            rec.qty = detected[0].qty || rec.qty;
            rec.unit = detected[0].unit || rec.unit;
            rec.unitNetPrice = detected[0].unitNetPrice || rec.unitNetPrice;
            for (let i = 1; i < detected.length; i++) {
              S.enqueuePendingReceipt({ ...detected[i], source: 'photo_vision', photoThumb: rec.photoThumb });
            }
            S.persist();
            render();
            toast(`AI αναγνώρισε ${detected.length} είδη!`);
          }
        } catch (err) {
          toast('Σφάλμα AI: ' + err.message);
          render();
        }
      });
    });

    // Confirm single receipt (asks for confirmation if similar item has a difference & user hasn't chosen yet!)
    main.querySelectorAll('[data-rcp-confirm]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-rcp-confirm');
        const rec = (st.pendingReceipts || []).find((r) => r.id === id);
        if (!rec) return;
        let targetItemId = rec.targetItemId || '';
        let forceNew = Boolean(rec.forceNew);
        if (!targetItemId && !forceNew && S.findSimilarWarehouseItems) {
          const m = S.findSimilarWarehouseItems(rec);
          if (m.status === 'similar_confirm' && m.similarMatches.length > 0) {
            const top = m.similarMatches[0];
            const r = top.row;
            const okMerge = confirm(
              `Βρέθηκε παρόμοιο είδος στην Αποθήκη:\n` +
              `${r.item.code ? '[' + r.item.code + '] ' : ''}${r.item.description} (Υπόλ: ${S.formatQty(r.balance)} ${r.item.unit})\n` +
              `Διαφορά: ${(top.diffReasons || []).join(', ')}\n\n` +
              `OK = Συγχώνευση / Συμπλήρωση (+${S.formatQty(rec.qty)}) στο υπάρχον είδος\n` +
              `Άκυρο = Καταχώρηση ως ΝΕΟ ξεχωριστό είδος`
            );
            if (okMerge) targetItemId = r.item.id;
            else forceNew = true;
          }
        }
        const res = S.confirmPendingReceipt(id, {
          destination: receiveDestination,
          projectName: receiveProjectName.trim(),
          date: S.todayISO(),
          targetItemId,
          forceNew
        });
        render();
        if (res && res.needsVariantSplit && res.itemId) {
          const splitRow = S.computeStock().rows.find((r) => r.item.id === res.itemId);
          if (splitRow) {
            toast(`Παραλήφθηκε! Μοιράστε τώρα τα +${S.formatQty(res.qty)} στα υποείδη/χρώματα.`);
            openVariantsModal(splitRow, { incomingQty: res.qty });
            return;
          }
        }
        toast(receiveDestination === 'direct_project'
          ? 'Καταχωρήθηκε είσοδος + άμεση αφαίρεση προς το έργο!'
          : 'Ολοκληρώθηκε η παραλαβή στην Αποθήκη!');
      });
    });

    // Delete single receipt
    main.querySelectorAll('[data-rcp-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        S.deletePendingReceipt(btn.getAttribute('data-rcp-del'));
        render();
      });
    });

    // Confirm ALL pending receipts (auto-merges exact matches; pauses unresolved similar-with-difference rows for user confirmation!)
    const allBtn = main.querySelector('#rcp-confirm-all');
    if (allBtn) {
      allBtn.addEventListener('click', () => {
        const list = (st.pendingReceipts || []).slice();
        const needSplit = [];
        let confirmedCount = 0;
        let heldCount = 0;
        list.forEach((rec) => {
          const hasExplicitChoice = Boolean(rec.targetItemId || rec.forceNew);
          if (!hasExplicitChoice && S.findSimilarWarehouseItems) {
            const m = S.findSimilarWarehouseItems(rec);
            if (m.status === 'similar_confirm') {
              heldCount++;
              return; // Keep for user confirmation because something differs!
            }
          }
          const res = S.confirmPendingReceipt(rec.id, {
            destination: receiveDestination,
            projectName: receiveProjectName.trim(),
            date: S.todayISO(),
            targetItemId: rec.targetItemId || '',
            forceNew: Boolean(rec.forceNew)
          });
          if (res) {
            confirmedCount++;
            if (res.needsVariantSplit && res.itemId) needSplit.push(res);
          }
        });
        render();
        if (heldCount > 0) {
          toast(`✓ Επιβεβαιώθηκαν ${confirmedCount} παραλαβές • ⚠️ ${heldCount} είδος/η έμειναν για επιβεβαίωση (βρέθηκαν παρόμοια με διαφορά).`);
        } else if (needSplit.length > 0) {
          const firstRow = S.computeStock().rows.find((r) => r.item.id === needSplit[0].itemId);
          toast(`Επιβεβαιώθηκαν ${confirmedCount} παραλαβές! ${needSplit.length} είδος/η χρειάζονται κατανομή σε χρώματα/υποείδη.`);
          if (firstRow) openVariantsModal(firstRow, { incomingQty: needSplit[0].qty });
        } else {
          toast(`Επιβεβαιώθηκαν ${confirmedCount} παραλαβές!`);
        }
      });
    }
  }

  /* ---------------- Tab 3: Movements Ledger ---------------- */
  function renderLedgerTab(main) {
    const st = S.get();
    const list = (st.movements || []).filter((mv) => {
      if (ledgerTypeFilter !== 'all' && mv.type !== ledgerTypeFilter) return false;
      if (ledgerSearch) {
        const hay = Xlsx.normalizeText(`${mv.code} ${mv.description} ${mv.note}`);
        const toks = Xlsx.normalizeText(ledgerSearch).split(/\s+/).filter(Boolean);
        return toks.every((t) => hay.includes(t));
      }
      return true;
    });

    main.innerHTML = `
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">📋 Ιστορικό Κινήσεων Αποθήκης (${list.length})</h2>
            <p class="card-subtitle">Κάθε εισαγωγή τιμολογίου, μεταφορά «Από Έδρα», κατανάλωση myTimologio και χειροκίνητη διόρθωση</p>
          </div>
          <button type="button" id="lg-add-btn" class="btn btn-primary btn-xs">+ Νέα Κίνηση</button>
        </div>

        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px;">
          <input id="lg-search" class="form-input" style="flex:1; min-width:180px;" placeholder="Αναζήτηση υλικού, έργου ή σημείωσης..." value="${S.escapeHtml(ledgerSearch)}" />
          <select id="lg-type" class="form-select" style="width:auto; min-width:210px;">
            <option value="all">Όλοι οι τύποι κίνησης</option>
            ${Object.entries(S.MOVEMENT_META).map(([k, meta]) => `
              <option value="${k}" ${ledgerTypeFilter === k ? 'selected' : ''}>${meta.label}</option>
            `).join('')}
          </select>
        </div>

        ${list.length === 0 ? '<div class="empty-state">Δεν υπάρχουν καταγεγραμμένες κινήσεις.</div>' : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Ημ/νία</th>
                  <th>Τύπος</th>
                  <th>Υλικό</th>
                  <th class="num">Μεταβολή</th>
                  <th>Σημείωση / Προέλευση</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${list.slice(0, 200).map((mv) => {
                  const meta = S.MOVEMENT_META[mv.type] || { label: mv.type, pill: 'pill-slate' };
                  const pos = mv.qtyDelta > 0;
                  return `
                    <tr>
                      <td style="white-space:nowrap;">${S.formatDateGR(mv.date)}</td>
                      <td><span class="pill ${meta.pill}">${meta.label}</span></td>
                      <td>
                        <strong>${mv.code ? '[' + S.escapeHtml(mv.code) + '] ' : ''}${S.escapeHtml(mv.description)}</strong>
                      </td>
                      <td class="num" style="white-space:nowrap; font-weight:800; color:${pos ? 'var(--emerald)' : 'var(--rose)'};">
                        ${pos ? '+' : ''}${S.formatQty(mv.qtyDelta)} ${S.escapeHtml(mv.unit || '')}
                      </td>
                      <td style="font-size:0.8rem; color:var(--ink-secondary);">${S.escapeHtml(mv.note || '—')}</td>
                      <td class="num">
                        <button type="button" class="btn btn-danger-soft btn-xs" data-del-mov="${mv.id}" title="Αναίρεση / Διαγραφή">✕</button>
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

    main.querySelector('#lg-add-btn').addEventListener('click', () => openAddMovementModal(null));
    const sEl = main.querySelector('#lg-search');
    sEl.addEventListener('input', () => {
      ledgerSearch = sEl.value;
      render();
      const next = document.getElementById('lg-search');
      if (next) { next.focus(); next.setSelectionRange(ledgerSearch.length, ledgerSearch.length); }
    });
    main.querySelector('#lg-type').addEventListener('change', (e) => {
      ledgerTypeFilter = e.target.value;
      render();
    });
    main.querySelectorAll('[data-del-mov]').forEach((b) => {
      b.addEventListener('click', () => {
        const movId = b.getAttribute('data-del-mov');
        const mv = (S.get().movements || []).find((x) => x && x.id === movId);
        const qtyAbs = mv ? S.formatQty(Math.abs(Number(mv.qtyDelta) || 0)) : '';
        const unitLbl = mv ? (mv.unit || 'ΤΕΜ') : '';
        const isOutMov = mv && Number(mv.qtyDelta) < 0;
        const impactLine = mv
          ? (isOutMov
              ? `↩️ Η διαγραφή θα ΕΠΙΣΤΡΕΨΕΙ +${qtyAbs} ${unitLbl} πίσω στο υπόλοιπο της Αποθήκης!`
              : `➖ Η διαγραφή θα ΑΦΑΙΡΕΣΕΙ −${qtyAbs} ${unitLbl} από το υπόλοιπο της Αποθήκης!`)
          : 'Το υπόλοιπο του υλικού θα ενημερωθεί αυτόματα.';
        const titleLine = mv ? `«${mv.description || mv.code || 'Υλικό'}» (${isOutMov ? '−' : '+'}${qtyAbs} ${unitLbl})` : 'αυτή η κίνηση';
        if (!confirm(`Να διαγραφεί ${titleLine} από το ιστορικό της Αποθήκης;\n\n${impactLine}\n(Δεν επηρεάζει Ημερολόγιο/Vision Board και δεν θα ξαναεισαχθεί από συγχρονισμό.)`)) return;
        S.deleteMovement(movId);
        render();
        toast(mv && isOutMov
          ? `↩️ Διαγράφηκε — επιστράφηκαν +${qtyAbs} ${unitLbl} πίσω στην Αποθήκη!`
          : `✓ Η κίνηση διαγράφηκε${mv ? ' (−' + qtyAbs + ' ' + unitLbl + ' από το υπόλοιπο)' : ''}`);
      });
    });
  }

  /* ---------------- Tab 3: Imports, Suite Bridges & Backup ---------------- */
  function renderSyncTab(main) {
    const st = S.get();
    const hasLocalImer = Boolean(SStore.readLocalImerologio());
    const hasLocalTim = Boolean(SStore.readLocalMyTimologio());

    main.innerHTML = `
      <div class="grid-2">
        <!-- 1. Import Purchase Invoices from Excel -->
        <section class="card">
          <h2 class="card-title">📥 1. Εισαγωγή Αγορών / Τιμολογίων από Excel</h2>
          <p class="card-subtitle" style="margin-bottom:10px;">
            Ανεβάστε αρχείο Excel (<code>.xlsx</code> / <code>.csv</code>) με αγορές υλικών. Αν παραδόθηκαν απευθείας στο έργο, τικάρετε παρακάτω για <strong>είσοδο + άμεση αφαίρεση</strong>!
          </p>
          <div class="form-row" style="margin-bottom:8px;">
            <label style="display:inline-flex; align-items:center; gap:6px; font-size:0.82rem; font-weight:700; cursor:pointer; color:#92400e;">
              <input id="sync-inv-direct-chk" type="checkbox" />
              🚚 Παράδοση απευθείας σε έργο (είσοδος τιμολογίου + άμεση αφαίρεση από αποθήκη)
            </label>
          </div>
          <div class="form-row" style="margin-bottom:10px;">
            <input id="sync-inv-prj-name" class="form-input" placeholder="Όνομα έργου (μόνο αν τικάρατε απευθείας σε έργο)" />
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <label class="btn btn-emerald btn-sm" style="cursor:pointer;">
              📂 Επιλογή Excel Τιμολογίου (.xlsx / .csv)
              <input id="sync-upload-invoice" type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden />
            </label>
          </div>
        </section>

        <!-- 2. Suite Bridges (Ημερολόγιο & myTimologio) -->
        <section class="card">
          <h2 class="card-title">🔗 2. Συγχρονισμός με Ημερολόγιο Έργου &amp; myTimologio</h2>
          <p class="card-subtitle" style="margin-bottom:8px;">
            Αφαιρεί αυτόματα υλικά <strong>«Από Έδρα»</strong>, προσθέτει <strong>«↩️ Επιστροφές από Έργο»</strong> και χειρίζεται τα υλικά <strong>«Από Έμπορο»</strong> χωρίς διπλοκαταχωρήσεις.
          </p>

          <div class="form-row" style="margin-bottom:10px;">
            <label class="form-label" for="sync-emporos-mode">Υλικά «Από Έμπορο» του Ημερολογίου:</label>
            <select id="sync-emporos-mode" class="form-select" style="font-size:0.82rem;">
              <option value="in_and_out">🚚 Είσοδος Τιμολογίου (+) &amp; Άμεση Αφαίρεση (−) στο Έργο (Προτεινόμενο)</option>
              <option value="deduct_only">➖ Μόνο Αφαίρεση (−) (αν έχετε ήδη ανεβάσει το τιμολόγιο στην Αποθήκη)</option>
              <option value="skip">⏭ Παράλειψη υλικών «Από Έμπορο»</option>
            </select>
          </div>

          <div style="display:flex; flex-direction:column; gap:8px;">
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" id="sync-local-imer" class="btn btn-primary btn-sm" ${hasLocalImer ? '' : 'title="Δεν βρέθηκαν τοπικά δεδομένα στον ίδιο browser — χρησιμοποιήστε Backup JSON"'}>
                🏗️ Συγχρονισμός από Τοπικό Ημερολόγιο ${hasLocalImer ? '✓' : ''}
              </button>
              <label class="btn btn-outline btn-sm" style="cursor:pointer;">
                📄 Ή από Backup JSON Ημερολογίου
                <input id="sync-file-imer" type="file" accept=".json,application/json" hidden />
              </label>
            </div>

            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <button type="button" id="sync-local-tim" class="btn btn-outline btn-sm">
                🔧 Συγχρονισμός από Τοπικό myTimologio ${hasLocalTim ? '✓' : ''}
              </button>
              <label class="btn btn-outline btn-sm" style="cursor:pointer;">
                📄 Ή από JSON myTimologio
                <input id="sync-file-tim" type="file" accept=".json,application/json" hidden />
              </label>
            </div>

            <div style="font-size:0.75rem; color:var(--ink-muted); margin-top:4px;">
              Τελευταία ενημέρωση Ημερολογίου: <strong>${st.lastSyncImerologio ? S.formatDateGR(st.lastSyncImerologio) : '—'}</strong> •
              myTimologio: <strong>${st.lastSyncMyTimologio ? S.formatDateGR(st.lastSyncMyTimologio) : '—'}</strong>
            </div>
          </div>
        </section>
      </div>

      <!-- 3. Backup & Restore -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">💾 3. Backup &amp; Επαναφορά Αποθήκης (100% Offline)</h2>
            <p class="card-subtitle">Σχήμα έτοιμο με <code>id</code>, <code>updatedAt</code> &amp; <code>deletedIds</code> για το επερχόμενο 2-Way Cloud Sync όλης της TN Suite.</p>
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" id="bk-export-json" class="btn btn-primary btn-sm">💾 Λήψη Backup (.json)</button>
            <label class="btn btn-outline btn-sm" style="cursor:pointer;">
              📂 Επαναφορά Backup (.json)
              <input id="bk-import-json" type="file" accept=".json,application/json" hidden />
            </label>
          </div>
        </div>
      </section>
    `;

    // Upload Invoice Excel
    main.querySelector('#sync-upload-invoice').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      try {
        const rows = await Xlsx.parseInvoiceRows(file);
        if (!rows.length) {
          toast('Δεν βρέθηκαν γραμμές με Ποσότητα > 0 στο Excel');
          return;
        }
        const isDirect = main.querySelector('#sync-inv-direct-chk').checked;
        const directPrj = main.querySelector('#sync-inv-prj-name').value.trim();
        let added = 0;
        let skipped = 0;
        rows.forEach((r) => {
          const item = S.findOrCreateItem({
            code: r.code,
            description: r.description,
            category: r.category,
            unit: r.unit,
            unitNetPrice: r.unitNetPrice
          });
          const refBase = `invoice_xlsx:${file.name}:${r.rowNum}:${r.code || Xlsx.normalizeText(r.description)}`;
          if (isDirect) {
            const res = S.receiveDirectToProject({
              itemId: item.id,
              qty: r.qty,
              date: S.todayISO(),
              projectName: directPrj || file.name,
              sourceApp: 'excel_invoice',
              sourceRefBase: refBase,
              note: `Excel: ${file.name}`
            });
            if (res.addedIn || res.addedOut) added++;
            else skipped++;
          } else {
            const mv = S.addMovement({
              itemId: item.id,
              type: 'invoice_in',
              qtyDelta: r.qty,
              date: S.todayISO(),
              sourceApp: 'excel_invoice',
              sourceRef: refBase,
              note: `Τιμολόγιο Excel: ${file.name}`
            });
            if (mv) added++;
            else skipped++;
          }
        });
        S.persist();
        render();
        toast(isDirect
          ? `Απευθείας σε έργο: +${added} είσοδος & άμεση αφαίρεση (${skipped} ήδη υπάρχουσες)`
          : `Εισήχθησαν +${added} εγγραφές τιμολογίου (${skipped} ήδη υπάρχουσες)`);
      } catch (err) {
        console.error(err);
        toast('Σφάλμα ανάγνωσης Excel: ' + (err.message || ''));
      } finally {
        e.target.value = '';
      }
    });

    // Local Imerologio Sync
    main.querySelector('#sync-local-imer').addEventListener('click', () => {
      const local = SStore.readLocalImerologio();
      if (!local) {
        toast('Δεν βρέθηκαν τοπικά δεδομένα Ημερολογίου στον ίδιο browser — χρησιμοποιήστε το Backup JSON!');
        return;
      }
      try {
        const emporosMode = main.querySelector('#sync-emporos-mode').value;
        const res = S.syncFromImerologioData(local, { emporosMode });
        render();
        toast(`Ημερολόγιο: ${res.added} νέες κινήσεις (↩️ ${res.returnsAdded} επιστροφές, 🚚 ${res.directAdded} εμπόρου • ${res.skipped} ήδη ενημερωμένες)`);
      } catch (err) {
        toast('Σφάλμα συγχρονισμού: ' + err.message);
      }
    });

    // Imerologio Backup JSON import
    main.querySelector('#sync-file-imer').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const emporosMode = main.querySelector('#sync-emporos-mode').value;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          const res = S.syncFromImerologioData(parsed, { emporosMode });
          render();
          toast(`Ημερολόγιο JSON: ${res.added} νέες κινήσεις (↩️ ${res.returnsAdded} επιστροφές, 🚚 ${res.directAdded} εμπόρου)`);
        } catch (err) {
          toast('Μη έγκυρο Backup JSON Ημερολογίου');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // Local myTimologio Sync
    main.querySelector('#sync-local-tim').addEventListener('click', () => {
      const local = SStore.readLocalMyTimologio();
      if (!local) {
        toast('Δεν βρέθηκαν τοπικά δεδομένα myTimologio στον ίδιο browser');
        return;
      }
      try {
        const res = S.syncFromMyTimologioData(local);
        render();
        toast(`myTimologio: +${res.added} νέες καταναλώσεις (${res.skipped} ήδη ενημερωμένες)`);
      } catch (err) {
        toast('Σφάλμα: ' + err.message);
      }
    });

    // myTimologio JSON file import
    main.querySelector('#sync-file-tim').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          const res = S.syncFromMyTimologioData(parsed);
          render();
          toast(`myTimologio JSON: +${res.added} νέες καταναλώσεις (${res.skipped} ήδη ενημερωμένες)`);
        } catch (err) {
          toast('Μη έγκυρο JSON myTimologio');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });

    // Full Backup Export
    main.querySelector('#bk-export-json').addEventListener('click', () => {
      const blob = new Blob([JSON.stringify(S.get(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tn-apothiki-backup-${S.todayISO()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      toast('Κατέβηκε το Backup της Αποθήκης!');
    });

    // Full Backup Import
    main.querySelector('#bk-import-json').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!Array.isArray(parsed.items) || !Array.isArray(parsed.movements)) {
            toast('Μη έγκυρο αρχείο Backup Αποθήκης');
            return;
          }
          if (!confirm('Να γίνει επαναφορά των δεδομένων της Αποθήκης από αυτό το Backup;')) return;
          SStore.saveState(parsed);
          S.init();
          render();
          toast('Έγινε επαναφορά του Backup!');
        } catch (err) {
          toast('Σφάλμα ανάγνωσης JSON');
        }
      };
      reader.readAsText(file);
      e.target.value = '';
    });
  }

  /* ---------------- Tab: ⚠️ Χαμηλό Απόθεμα (Custom Thresholds, Desired Order Qty & B&W Print) ---------------- */
  let lowStockSearch = '';

  function printLowStockOrderList(itemsToPrint) {
    const sheet = document.getElementById('print-sheet');
    if (!sheet) return;
    const valid = (itemsToPrint || []).filter((x) => Number(x.orderQty) > 0);
    if (valid.length === 0) {
      toast('Δεν υπάρχουν υλικά με ποσότητα παραγγελίας > 0 για εκτύπωση.');
      return;
    }

    sheet.innerHTML = `
      <div class="print-bw-order">
        <div class="bw-header">
          <h1>ΛΙΣΤΑ ΠΑΡΑΓΓΕΛΙΑΣ ΥΛΙΚΩΝ</h1>
          <div class="bw-date">Ημερομηνία: <strong>${S.formatDateGR(S.todayISO())}</strong></div>
        </div>
        <table class="bw-table">
          <thead>
            <tr>
              <th style="width:42px; text-align:center;">Check</th>
              <th>Υλικό</th>
              <th style="width:120px; text-align:right;">Ποσότητα</th>
            </tr>
          </thead>
          <tbody>
            ${valid.map((x) => `
              <tr>
                <td style="text-align:center; font-size:13pt; line-height:1;">&#9744;</td>
                <td>${x.code ? `[${S.escapeHtml(x.code)}] ` : ''}${S.escapeHtml(x.description)}</td>
                <td style="text-align:right; font-weight:700; white-space:nowrap;">${S.formatQty(x.orderQty)} ${S.escapeHtml(x.unit || 'ΤΕΜ')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;
    sheet.setAttribute('aria-hidden', 'false');
    setTimeout(() => {
      window.print();
      sheet.setAttribute('aria-hidden', 'true');
    }, 80);
  }

  function openLowStockOrderSelectModal(activeAlerts, initialCheckedMap, initialQtyMap) {
    const items = activeAlerts.map((a) => {
      const thr = Number(a.minThreshold) || 0;
      const deficit = Math.max(0, thr - a.balance);
      const savedOrd = Number(a.desiredOrderQty) || 0;
      const qInit = (initialQtyMap && initialQtyMap[a.alertKey] != null)
        ? initialQtyMap[a.alertKey]
        : (savedOrd > 0 ? savedOrd : (deficit > 0 ? deficit : Math.max(1, thr)));
      const checkedInit = initialCheckedMap && typeof initialCheckedMap[a.alertKey] === 'boolean'
        ? initialCheckedMap[a.alertKey]
        : true;
      return {
        alertKey: a.alertKey,
        kind: a.kind,
        itemId: a.itemId,
        variantIndex: a.variantIndex,
        variantLabel: a.variantLabel || '',
        variantColor: a.variantColor || '',
        code: a.code || '',
        description: a.description || '',
        unit: a.unit || 'ΤΕΜ',
        balance: a.balance,
        minThreshold: thr,
        orderQty: qInit,
        checked: checkedInit
      };
    });

    openModal(`
      <div class="modal-header">
        <div>
          <h2>📋 Επιλογή Υλικών για Εκτύπωση Παραγγελίας</h2>
          <div style="font-size:0.78rem; color:var(--ink-muted);">Τσεκάρετε μόνο όσα θα παραγγείλετε τώρα &amp; προσαρμόστε ποσότητα — θα εκτυπωθεί καθαρή Α/Μ λίστα με κουτάκια check.</div>
        </div>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:10px;">
        <div style="display:flex; gap:6px;">
          <button type="button" id="lso-sel-all" class="btn btn-outline btn-xs">☑ Επιλογή Όλων</button>
          <button type="button" id="lso-sel-none" class="btn btn-outline btn-xs">☐ Αποεπιλογή Όλων</button>
        </div>
        <div id="lso-count-label" style="font-size:0.8rem; font-weight:700; color:var(--primary);"></div>
      </div>

      <div style="display:grid; gap:6px; max-height:360px; overflow-y:auto; margin-bottom:12px;">
        ${items.map((x, idx) => `
          <div data-lso-row="${idx}" style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; padding:8px 10px; border:1px solid var(--border); border-radius:9px; background:var(--surface-alt); transition:opacity .15s; opacity:${x.checked ? '1' : '0.45'};">
            <input type="checkbox" data-lso-chk="${idx}" ${x.checked ? 'checked' : ''} style="width:18px; height:18px; cursor:pointer; flex-shrink:0;" />
            <label style="flex:1; min-width:170px; cursor:pointer;" data-lso-toggle="${idx}">
              <div style="font-weight:700; font-size:0.84rem; display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                ${x.kind === 'variant' ? `<span style="width:10px; height:10px; border-radius:50%; background:${S.escapeHtml(x.variantColor || '#64748b')}; border:1px solid rgba(0,0,0,0.22); display:inline-block;"></span>` : ''}
                <span>${x.code ? `[${S.escapeHtml(x.code)}] ` : ''}${S.escapeHtml(x.description)}</span>
              </div>
              <div style="font-size:0.72rem; color:var(--ink-muted);">Υπόλοιπο: <strong>${S.formatQty(x.balance)}</strong> • Όριο: ${S.formatQty(x.minThreshold)} ${S.escapeHtml(x.unit)}</div>
            </label>
            <div style="display:flex; align-items:center; gap:4px; flex-shrink:0;">
              <input type="number" step="1" min="0" data-lso-qty="${idx}" value="${x.orderQty}" class="form-input" style="width:82px; padding:4px 7px; text-align:right; font-weight:800;" />
              <span style="font-size:0.74rem; color:var(--ink-muted); min-width:28px;">${S.escapeHtml(x.unit)}</span>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="modal-footer" style="justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
        <button type="button" id="lso-do-print" class="btn btn-primary">🖨️ Εκτύπωση Α/Μ Λίστας</button>
      </div>
    `, (dialog) => {
      function refreshCounts() {
        let sel = 0;
        items.forEach((x, idx) => {
          const chk = dialog.querySelector(`[data-lso-chk="${idx}"]`);
          const qEl = dialog.querySelector(`[data-lso-qty="${idx}"]`);
          const rowEl = dialog.querySelector(`[data-lso-row="${idx}"]`);
          x.checked = Boolean(chk && chk.checked);
          x.orderQty = qEl ? (Number(qEl.value) || 0) : x.orderQty;
          if (rowEl) rowEl.style.opacity = x.checked ? '1' : '0.45';
          if (x.checked && x.orderQty > 0) sel++;
        });
        const lbl = dialog.querySelector('#lso-count-label');
        const pBtn = dialog.querySelector('#lso-do-print');
        if (lbl) lbl.textContent = `Επιλεγμένα για παραγγελία: ${sel} από ${items.length}`;
        if (pBtn) {
          pBtn.textContent = `🖨️ Εκτύπωση Α/Μ Λίστας (${sel})`;
          pBtn.disabled = sel === 0;
        }
      }

      dialog.querySelectorAll('[data-lso-chk]').forEach((c) => c.addEventListener('change', refreshCounts));
      dialog.querySelectorAll('[data-lso-qty]').forEach((q) => q.addEventListener('input', refreshCounts));
      dialog.querySelectorAll('[data-lso-toggle]').forEach((lbl) => {
        lbl.addEventListener('click', () => {
          const idx = lbl.getAttribute('data-lso-toggle');
          const c = dialog.querySelector(`[data-lso-chk="${idx}"]`);
          if (c) { c.checked = !c.checked; refreshCounts(); }
        });
      });

      dialog.querySelector('#lso-sel-all').addEventListener('click', () => {
        dialog.querySelectorAll('[data-lso-chk]').forEach((c) => { c.checked = true; });
        refreshCounts();
      });
      dialog.querySelector('#lso-sel-none').addEventListener('click', () => {
        dialog.querySelectorAll('[data-lso-chk]').forEach((c) => { c.checked = false; });
        refreshCounts();
      });

      dialog.querySelector('#lso-do-print').addEventListener('click', () => {
        refreshCounts();
        // Persist updated desiredOrderQty values cleanly (both item & variant!)
        let changed = false;
        items.forEach((x) => {
          const it = S.get().items.find((i) => i.id === x.itemId);
          if (!it) return;
          if (x.kind === 'variant' && Array.isArray(it.variants) && it.variants[x.variantIndex]) {
            if (Number(it.variants[x.variantIndex].desiredOrderQty) !== x.orderQty) {
              it.variants[x.variantIndex].desiredOrderQty = Math.max(0, x.orderQty);
              it.updatedAt = new Date().toISOString();
              changed = true;
            }
          } else if (Number(it.desiredOrderQty) !== x.orderQty) {
            it.desiredOrderQty = Math.max(0, x.orderQty);
            it.updatedAt = new Date().toISOString();
            changed = true;
          }
        });
        if (changed) S.persist();
        const chosen = items.filter((x) => x.checked && x.orderQty > 0);
        closeModal();
        printLowStockOrderList(chosen);
      });

      refreshCounts();
    });
  }

  function renderLowStockTab(container) {
    const st = S.get();
    const stock = S.computeStock();
    const lowRes = S.computeLowStockAlerts(stock);
    const activeAlerts = lowRes.alerts;
    const monitoredCount = lowRes.monitoredCount;

    const q = lowStockSearch.trim().toLowerCase();
    const filteredAll = stock.rows.filter((r) => {
      if (!q) return true;
      const varTxt = Array.isArray(r.item.variants) ? r.item.variants.map((v) => v.label || '').join(' ') : '';
      return `${r.item.code || ''} ${r.item.description || ''} ${r.item.category || ''} ${varTxt}`.toLowerCase().includes(q);
    });

    const catItems = (st.catalog && st.catalog.items) || [];

    container.innerHTML = `
      <section class="card" style="border-color:${activeAlerts.length > 0 ? '#f43f5e' : '#10b981'}; background:${activeAlerts.length > 0 ? '#fff1f2' : '#ecfdf5'}; margin-bottom:14px;">
        <div class="card-header" style="margin-bottom:8px;">
          <div>
            <h2 class="card-title">${activeAlerts.length > 0 ? `🚨 Ενεργές Ειδοποιήσεις Χαμηλού Αποθέματος (${activeAlerts.length})` : '✅ Όλα τα παρακολουθούμενα υλικά & υποείδη είναι πάνω από το όριο!'}</h2>
            <p class="card-subtitle">Περιλαμβάνει τόσο ολόκληρα υλικά όσο και <strong>ξεχωριστά υποείδη / χρώματα</strong> (${monitoredCount} ενεργά όρια). Ορίστε ποσότητα παραγγελίας &amp; εκτυπώστε ασπρόμαυρη λίστα check.</p>
          </div>
          ${activeAlerts.length > 0 ? `
            <button type="button" id="btn-print-lowstock-order" class="btn btn-primary btn-sm" title="Επιλογή υλικών &amp; εκτύπωση ασπρόμαυρης λίστας παραγγελίας">🖨️ Επιλογή &amp; Print (${activeAlerts.length}/${activeAlerts.length})</button>
          ` : ''}
        </div>

        ${activeAlerts.length === 0 ? '' : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width:36px; text-align:center;" title="Επιλογή όλων / κανένα">
                    <input type="checkbox" id="low-print-chk-all" checked style="width:16px; height:16px; cursor:pointer;" />
                  </th>
                  <th>Υλικό / Υποείδος</th>
                  <th class="num">Υπόλοιπο</th>
                  <th class="num">Όριο</th>
                  <th class="num" style="width:140px;">Ποσ. Παραγγελίας</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${activeAlerts.map((a) => {
                  const thr = Number(a.minThreshold) || 0;
                  const deficit = Math.max(0, thr - a.balance);
                  const savedOrd = Number(a.desiredOrderQty) || 0;
                  const ordQty = (savedOrd > 0) ? savedOrd : (deficit > 0 ? deficit : Math.max(1, thr));
                  return `
                    <tr>
                      <td style="text-align:center;">
                        <input type="checkbox" data-low-print-chk="${S.escapeHtml(a.alertKey)}" checked style="width:16px; height:16px; cursor:pointer;" />
                      </td>
                      <td>
                        <strong>${S.escapeHtml(a.parentDescription)}</strong>
                        ${a.kind === 'variant' ? `
                          <span style="display:inline-flex; align-items:center; gap:4px; margin-left:5px; padding:1px 8px; border-radius:999px; background:#fff; border:1px solid #fda4af; font-size:0.74rem; font-weight:800; color:#9f1239;">
                            <span style="width:9px; height:9px; border-radius:50%; background:${S.escapeHtml(a.variantColor || '#64748b')}; border:1px solid rgba(0,0,0,0.2); display:inline-block;"></span>
                            ${S.escapeHtml(a.variantLabel)}
                          </span>
                        ` : ''}
                        ${a.code ? `<span class="pill pill-slate" style="margin-left:4px; font-size:0.7rem;">${S.escapeHtml(a.code)}</span>` : ''}
                        ${a.inheritedParentThr ? `<div style="font-size:0.68rem; color:var(--ink-muted);">Όριο από γονικό είδος — μπορείτε να ορίσετε ξεχωριστό παρακάτω</div>` : ''}
                      </td>
                      <td class="num text-rose"><strong>${S.formatQty(a.balance)} ${S.escapeHtml(a.unit || '')}</strong></td>
                      <td class="num"><strong>${S.formatQty(thr)} ${S.escapeHtml(a.unit || '')}</strong></td>
                      <td class="num" style="white-space:nowrap;">
                        <input type="number" step="1" min="0" class="form-input" data-low-ordqty="${S.escapeHtml(a.alertKey)}" data-ord-kind="${a.kind}" data-ord-item="${S.escapeHtml(a.itemId)}" data-ord-vidx="${a.variantIndex}" value="${ordQty}" style="width:82px; display:inline-block; padding:4px 7px; text-align:right; font-weight:800;" title="Επιθυμητή ποσότητα παραγγελίας" />
                        <span style="font-size:0.74rem; color:var(--ink-muted); margin-left:3px;">${S.escapeHtml(a.unit || '')}</span>
                      </td>
                      <td class="num" style="white-space:nowrap;">
                        ${a.kind === 'variant'
                          ? `<button type="button" class="btn btn-amber btn-xs" data-low-var-edit="${S.escapeHtml(a.itemId)}" title="Επεξεργασία υποειδών">🎨</button>`
                          : ''}
                        <button type="button" class="btn btn-emerald btn-xs" data-low-receive="${S.escapeHtml(a.itemId)}">+ Παραλαβή</button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>

      <!-- Add any material from Excel Catalog to watch list -->
      <section class="card" style="margin-bottom:14px;">
        <h3 class="card-title" style="margin-bottom:4px;">➕ Προσθήκη Υλικού σε Παρακολούθηση Χαμηλού Αποθέματος</h3>
        <p class="card-subtitle" style="margin-bottom:10px;">Ορίστε ελάχιστο όριο για οποιοδήποτε υλικό (ακόμη κι αν δεν υπάρχει ακόμη στην Αποθήκη)</p>
        <form id="form-add-watch-item" style="display:flex; gap:8px; flex-wrap:wrap; align-items:flex-end;">
          <div style="flex:2; min-width:220px;">
            <label class="form-label" for="watch-desc">Υλικό ή Κωδικός *</label>
            <input id="watch-desc" class="form-input" list="watch-catalog-list" placeholder="π.χ. NYM 3x1,5 ή K028" required />
            <datalist id="watch-catalog-list">
              ${catItems.slice(0, 400).map((it) => `<option value="${S.escapeHtml(it.code ? '[' + it.code + '] ' + it.description : it.description)}"></option>`).join('')}
            </datalist>
          </div>
          <div style="width:130px;">
            <label class="form-label" for="watch-thr">Ελάχιστο Όριο *</label>
            <input id="watch-thr" type="number" step="1" min="1" class="form-input" placeholder="π.χ. 100" required />
          </div>
          <div style="width:95px;">
            <label class="form-label" for="watch-unit">Μονάδα</label>
            <input id="watch-unit" class="form-input" value="ΤΕΜ" />
          </div>
          <button type="submit" class="btn btn-primary btn-sm">💾 Ορισμός Ορίου</button>
        </form>
      </section>

      <!-- Configure Thresholds per Existing Item AND Per Variant -->
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">⚙️ Όρια Χαμηλού Αποθέματος ανά Υλικό &amp; Υποείδος (${filteredAll.length})</h3>
            <p class="card-subtitle">Βάλτε ποσότητα &gt; 0 σε ολόκληρο είδος ή <strong>ξεχωριστά σε κάθε υποείδος / χρώμα</strong>. Βάλτε 0 για απενεργοποίηση.</p>
          </div>
          <input id="lowstock-search" class="form-input" style="max-width:240px;" placeholder="🔍 Αναζήτηση υλικού ή υποείδους..." value="${S.escapeHtml(lowStockSearch)}" />
        </div>

        ${filteredAll.length === 0 ? '<div class="empty-state">Δεν βρέθηκαν υλικά στην Αποθήκη.</div>' : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Υλικό / Υποείδος</th>
                  <th class="num">Υπόλοιπο</th>
                  <th class="num" style="width:205px;">Ελάχιστο Όριο</th>
                  <th>Κατάσταση</th>
                </tr>
              </thead>
              <tbody>
                ${filteredAll.map((r) => {
                  const thr = Number(r.item.minThreshold) || 0;
                  const variants = Array.isArray(r.item.variants)
                    ? r.item.variants.filter((v) => v && String(v.label || '').trim())
                    : [];
                  const hasVarThr = variants.some((v) => (Number(v.minThreshold) || 0) > 0);
                  const statusBadge = thr <= 0
                    ? (hasVarThr ? '<span class="pill pill-blue">🎨 Όρια ανά υποείδος</span>' : '<span class="pill pill-slate">Χωρίς όριο</span>')
                    : (r.balance <= thr
                      ? '<span class="pill pill-rose">🚨 Χαμηλό!</span>'
                      : '<span class="pill pill-green">✓ ΟΚ</span>');
                  const parentRowHtml = `
                    <tr>
                      <td>
                        <strong>${S.escapeHtml(r.item.description)}</strong>
                        ${r.item.code ? `<span style="font-size:0.74rem; color:var(--ink-muted);"> [${S.escapeHtml(r.item.code)}]</span>` : ''}
                        ${variants.length > 0 ? `<span class="pill pill-amber" style="margin-left:5px; font-size:0.68rem;">🎨 ${variants.length} υποείδη</span>` : ''}
                      </td>
                      <td class="num" style="white-space:nowrap;"><strong>${S.formatQty(r.balance)}</strong> ${S.escapeHtml(r.item.unit || '')}</td>
                      <td class="num" style="white-space:nowrap;">
                        <input type="number" step="1" min="0" class="form-input" data-thr-input="${r.item.id}" value="${thr}" style="width:76px; display:inline-block; padding:4px 7px; text-align:right;" />
                        <button type="button" class="btn btn-outline btn-xs" data-thr-save="${r.item.id}">ΟΚ</button>
                        ${variants.length > 0 ? `<button type="button" class="btn btn-outline btn-xs" data-thr-apply-vars="${r.item.id}" title="Αντιγραφή αυτού του ορίου σε όλα τα υποείδη του">↳ Όλα</button>` : ''}
                      </td>
                      <td>${statusBadge}</td>
                    </tr>
                  `;
                  const varRowsHtml = variants.map((v, vIdx) => {
                    const vThr = Number(v.minThreshold) || 0;
                    const effThr = vThr > 0 ? vThr : (!hasVarThr && thr > 0 ? thr : 0);
                    const vQty = Number(v.qty) || 0;
                    const vBadge = effThr <= 0
                      ? '<span class="pill pill-slate" style="font-size:0.7rem;">Χωρίς όριο</span>'
                      : (vQty <= effThr
                        ? `<span class="pill pill-rose" style="font-size:0.7rem;">🚨 Χαμηλό!${vThr <= 0 ? ' (γον.)' : ''}</span>`
                        : `<span class="pill pill-green" style="font-size:0.7rem;">✓ ΟΚ${vThr <= 0 ? ' (γον.)' : ''}</span>`);
                    return `
                      <tr style="background:#f8fafc;">
                        <td style="padding-left:26px;">
                          <span style="color:var(--ink-muted); margin-right:4px;">↳</span>
                          <span style="width:9px; height:9px; border-radius:50%; background:${S.escapeHtml(v.color || '#64748b')}; border:1px solid rgba(0,0,0,0.2); display:inline-block; margin-right:5px;"></span>
                          <span style="font-weight:700; font-size:0.82rem;">${S.escapeHtml(v.label)}</span>
                        </td>
                        <td class="num" style="white-space:nowrap; font-size:0.82rem;"><strong>${S.formatQty(vQty)}</strong> ${S.escapeHtml(r.item.unit || '')}</td>
                        <td class="num" style="white-space:nowrap;">
                          <input type="number" step="1" min="0" class="form-input" data-vthr-input="${r.item.id}::${vIdx}" value="${vThr}" placeholder="${!hasVarThr && thr > 0 ? thr : 0}" style="width:76px; display:inline-block; padding:3px 6px; text-align:right; font-size:0.82rem;" />
                          <button type="button" class="btn btn-outline btn-xs" data-vthr-save="${r.item.id}" data-vthr-idx="${vIdx}">ΟΚ</button>
                        </td>
                        <td>${vBadge}</td>
                      </tr>
                    `;
                  }).join('');
                  return parentRowHtml + varRowsHtml;
                }).join('')}
              </tbody>
            </table>
          </div>
        `}
      </section>
    `;

    const sInp = container.querySelector('#lowstock-search');
    if (sInp) {
      sInp.addEventListener('input', () => {
        lowStockSearch = sInp.value;
        renderLowStockTab(container);
        const nextInp = container.querySelector('#lowstock-search');
        if (nextInp) { nextInp.focus(); nextInp.selectionStart = nextInp.selectionEnd = nextInp.value.length; }
      });
    }

    container.querySelectorAll('[data-low-ordqty]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const kind = inp.getAttribute('data-ord-kind');
        const itemId = inp.getAttribute('data-ord-item');
        const vIdx = Number(inp.getAttribute('data-ord-vidx'));
        const val = Math.max(0, Number(inp.value) || 0);
        if (kind === 'variant') {
          S.setVariantDesiredOrderQty(itemId, vIdx, val);
        } else {
          const it = S.get().items.find((x) => x.id === itemId);
          if (!it) return;
          it.desiredOrderQty = val;
          it.updatedAt = new Date().toISOString();
          S.persist();
        }
      });
    });

    const printOrderBtn = container.querySelector('#btn-print-lowstock-order');
    const chkAll = container.querySelector('#low-print-chk-all');
    function updateLowPrintBtnCount() {
      if (!printOrderBtn) return;
      const chks = Array.from(container.querySelectorAll('[data-low-print-chk]'));
      const selCount = chks.filter((c) => c.checked).length;
      chks.forEach((c) => {
        const tr = c.closest('tr');
        if (tr) tr.style.opacity = c.checked ? '1' : '0.45';
      });
      if (chkAll) chkAll.checked = selCount === chks.length && chks.length > 0;
      printOrderBtn.textContent = `🖨️ Επιλογή & Print (${selCount}/${chks.length})`;
    }
    if (chkAll) {
      chkAll.addEventListener('change', () => {
        container.querySelectorAll('[data-low-print-chk]').forEach((c) => { c.checked = chkAll.checked; });
        updateLowPrintBtnCount();
      });
    }
    container.querySelectorAll('[data-low-print-chk]').forEach((c) => {
      c.addEventListener('change', updateLowPrintBtnCount);
    });

    if (printOrderBtn) {
      printOrderBtn.addEventListener('click', () => {
        const checkedMap = {};
        const qtyMap = {};
        activeAlerts.forEach((a) => {
          const chk = container.querySelector(`[data-low-print-chk="${CSS.escape(a.alertKey)}"]`);
          checkedMap[a.alertKey] = chk ? chk.checked : true;
          const inp = container.querySelector(`[data-low-ordqty="${CSS.escape(a.alertKey)}"]`);
          if (inp) qtyMap[a.alertKey] = Number(inp.value) || 0;
        });
        openLowStockOrderSelectModal(activeAlerts, checkedMap, qtyMap);
      });
    }

    container.querySelectorAll('[data-low-var-edit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const row = stock.rows.find((r) => r.item.id === btn.getAttribute('data-low-var-edit'));
        if (row) openVariantsModal(row);
      });
    });

    container.querySelectorAll('[data-low-receive]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const it = S.get().items.find((x) => x.id === btn.getAttribute('data-low-receive'));
        if (it) openAddMovementModal(it);
      });
    });

    container.querySelectorAll('[data-thr-save]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prevY = window.scrollY;
        const id = btn.getAttribute('data-thr-save');
        const inp = container.querySelector(`[data-thr-input="${id}"]`);
        const row = stock.rows.find((r) => r.item.id === id);
        const it = row ? S.ensureRealItemFromRow(row) : S.get().items.find((x) => x.id === id);
        if (!it || !inp) return;
        it.minThreshold = Math.max(0, Number(inp.value) || 0);
        it.updatedAt = new Date().toISOString();
        S.persist();
        render();
        window.scrollTo(0, prevY);
        toast(it.minThreshold > 0
          ? `Όριο για «${it.description}»: ${it.minThreshold} ${it.unit || ''}`
          : `Απενεργοποιήθηκε το όριο για «${it.description}»`);
      });
    });

    container.querySelectorAll('[data-thr-apply-vars]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prevY = window.scrollY;
        const id = btn.getAttribute('data-thr-apply-vars');
        const inp = container.querySelector(`[data-thr-input="${id}"]`);
        const val = Math.max(0, Number(inp && inp.value) || 0);
        S.applyThresholdToAllVariants(id, val);
        render();
        window.scrollTo(0, prevY);
        toast(`Εφαρμόστηκε ελάχιστο όριο ${val} σε όλα τα υποείδη!`);
      });
    });

    container.querySelectorAll('[data-vthr-save]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prevY = window.scrollY;
        const id = btn.getAttribute('data-vthr-save');
        const vIdx = Number(btn.getAttribute('data-vthr-idx'));
        const inp = container.querySelector(`[data-vthr-input="${id}::${vIdx}"]`);
        if (!inp) return;
        const val = Math.max(0, Number(inp.value) || 0);
        const updated = S.setVariantThreshold(id, vIdx, val);
        render();
        window.scrollTo(0, prevY);
        if (updated) {
          toast(val > 0
            ? `Όριο υποείδους «${updated.label}»: ${val}`
            : `Απενεργοποιήθηκε το όριο για «${updated.label}»`);
        }
      });
    });

    const addForm = container.querySelector('#form-add-watch-item');
    if (addForm) {
      addForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const rawDesc = container.querySelector('#watch-desc').value.trim();
        const thr = Math.max(1, Number(container.querySelector('#watch-thr').value) || 0);
        const unit = container.querySelector('#watch-unit').value.trim() || 'ΤΕΜ';
        if (!rawDesc) return;
        const codeMatch = rawDesc.match(/^\[([^\]]+)\]\s*(.*)$/);
        const code = codeMatch ? codeMatch[1].trim() : '';
        const desc = codeMatch ? (codeMatch[2].trim() || rawDesc) : rawDesc;
        const catHit = catItems.find((c) =>
          (code && String(c.code || '').toUpperCase() === code.toUpperCase()) ||
          String(c.description || '').toLowerCase() === desc.toLowerCase()
        );
        const item = S.findOrCreateItem({
          code: (catHit && catHit.code) || code,
          description: (catHit && catHit.description) || desc,
          category: (catHit && catHit.category) || '',
          unit: (catHit && catHit.unit) || unit,
          unitNetPrice: (catHit && catHit.netPrice) || 0,
          minThreshold: thr
        });
        item.minThreshold = thr;
        item.updatedAt = new Date().toISOString();
        S.persist();
        render();
        toast(`Ορίστηκε ελάχιστο όριο ${thr} ${item.unit || ''} για «${item.description}»!`);
      });
    }
  }

  /* ---------------- Main Render & Boot ---------------- */
  function render() {
    const st = S.get();
    if (st.activeTab !== 'receive' && Scanner) Scanner.stopCamera();

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const act = btn.getAttribute('data-tab') === st.activeTab;
      btn.classList.toggle('is-active', act);
      btn.setAttribute('aria-selected', act ? 'true' : 'false');
    });

    const badge = document.getElementById('receive-badge');
    const pendCount = (st.pendingReceipts || []).length;
    if (badge) {
      badge.hidden = pendCount === 0;
      badge.textContent = String(pendCount);
    }

    const lowBadge = document.getElementById('lowstock-badge');
    if (lowBadge) {
      const stockNow = S.computeStock();
      const lowRes = S.computeLowStockAlerts(stockNow);
      const customLowCount = lowRes.alerts.length;
      lowBadge.hidden = customLowCount === 0;
      lowBadge.textContent = String(customLowCount);
    }

    const main = document.getElementById('main-content');
    if (st.activeTab === 'sync') st.activeTab = 'stock';
    if (st.activeTab === 'stock') renderStockTab(main);
    else if (st.activeTab === 'lowstock') renderLowStockTab(main);
    else if (st.activeTab === 'receive') renderReceiveTab(main);
    else if (st.activeTab === 'ledger') renderLedgerTab(main);
    else renderStockTab(main);
  }

  function openApothikiToolsModal() {
    openModal(`
      <div class="modal-header">
        <div>
          <h2>⚙️ Εργαλεία Αποθήκης (Συγχρονισμός &amp; Backup)</h2>
          <div style="font-size:0.78rem; color:var(--ink-muted);">Χειροκίνητος συγχρονισμός Ημερολογίου/myTimologio, Excel &amp; Backup JSON</div>
        </div>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>
      <div id="apothiki-tools-body"></div>
      <div class="modal-footer">
        <button type="button" class="btn btn-primary" data-close-modal>Κλείσιμο</button>
      </div>
    `, (dialog) => {
      const body = dialog.querySelector('#apothiki-tools-body');
      if (body) renderSyncTab(body);
    });
  }

  /* ---------------- Reset Counters / Annual 1st January Rollover Modal ---------------- */
  function openResetPeriodModal() {
    const st = S.get();
    const stock = S.computeStock();
    const negCount = stock.rows.filter((r) => r.balance < 0).length;
    const posCount = stock.rows.filter((r) => r.balance > 0).length;
    const autoYearly = !st.settings || st.settings.autoYearlyReset !== false;
    const archives = Array.isArray(st.yearlyArchives) ? st.yearlyArchives.slice(0, 4) : [];

    openModal(`
      <div class="modal-header">
        <div>
          <h2>🔄 Μηδενισμός Μετρητών &amp; Νέα Περίοδος</h2>
          <div style="font-size:0.78rem; color:var(--ink-muted);">Καθαρή εκκίνηση από την επόμενη εγγραφή — χωρίς να επανέρχονται παλιές εξαγωγές Ημερολογίου</div>
        </div>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>

      <div class="card card-highlight-amber" style="padding:10px 12px; margin-bottom:12px; font-size:0.82rem;">
        <div>Τρέχουσα ημερομηνία εκκίνησης: <strong>${S.formatDateGR(st.syncCutoffDate || '2026-12-12')}</strong></div>
        <div style="margin-top:4px; color:var(--ink-secondary);">
          Κινήσεις: <strong>${stock.totalMovements}</strong> • Θετικά είδη (&gt;0): <strong style="color:#047857;">${posCount}</strong> • Αρνητικά είδη (&lt;0): <strong style="color:#be123c;">${negCount}</strong>
        </div>
      </div>

      <div style="display:grid; gap:10px; margin-bottom:14px;">
        <div style="border:1px solid #6ee7b7; border-radius:10px; padding:11px 12px; background:#ecfdf5;">
          <div style="font-weight:800; font-size:0.88rem; color:#065f46; margin-bottom:4px;">⚖️ 1. Μόνο Αρνητικά → 0 (Κρατάει Όλο το Ιστορικό &amp; τα Είδη)</div>
          <p style="margin:0 0 8px; font-size:0.78rem; color:#047857; line-height:1.45;">
            Φέρνει ακριβώς στο <strong>0</strong> μόνο όσα υλικά έχουν αρνητική ποσότητα (<strong>${negCount} είδη</strong>), χωρίς να διαγράφει κανένα υλικό ούτε καμία κίνηση, και ξεκινάει νέα μέτρηση από τώρα!
          </p>
          <button type="button" id="rst-neg-only" class="btn btn-emerald btn-sm" style="width:100%;">⚖️ Μηδενισμός Μόνο Αρνητικών (${negCount} → 0)</button>
        </div>

        <div style="border:1px solid var(--border); border-radius:10px; padding:11px 12px; background:var(--surface-alt);">
          <div style="font-weight:800; font-size:0.88rem; margin-bottom:4px;">🧹 2. Μηδενισμός Εξαγωγών &amp; Αρνητικών (Κρατάει Θετικά)</div>
          <p style="margin:0 0 8px; font-size:0.78rem; color:var(--ink-muted); line-height:1.45;">
            Μηδενίζει όλους τους μετρητές <strong>Έργα / myTim. (−)</strong> και τα αρνητικά, <strong>κρατάει όμως ανέπαφα όλα τα είδη σου και τα θετικά υπόλοιπα (&gt; 0)</strong> (όλα τα υλικά σου μένουν ορατά στο «📦 Τα είδη μου»).
          </p>
          <button type="button" id="rst-keep-pos" class="btn btn-primary btn-sm" style="width:100%;">🧹 Μηδενισμός Εξαγωγών &amp; Αρνητικών (Κρατάει Θετικά)</button>
        </div>

        <div style="border:1px solid rgba(244,63,94,0.3); border-radius:10px; padding:11px 12px; background:#fff1f2;">
          <div style="font-weight:800; font-size:0.88rem; color:#9f1239; margin-bottom:4px;">🗑️ 3. Πλήρης Μηδενισμός Όλων στο 0</div>
          <p style="margin:0 0 8px; font-size:0.78rem; color:#881337; line-height:1.45;">
            Μηδενίζει <strong>όλες</strong> τις κινήσεις (θετικά &amp; αρνητικά) ώστε όλα να ξεκινήσουν από το <strong>0</strong>. <strong>Δεν διαγράφει κανένα είδος</strong> — κωδικοί, τιμές, κατηγορίες &amp; υποείδη μένουν ανέπαφα.
          </p>
          <button type="button" id="rst-full-zero" class="btn btn-danger-soft btn-sm" style="width:100%;">🗑️ Πλήρης Μηδενισμός Όλων στο 0 (Από Σήμερα)</button>
        </div>
      </div>

      <label style="display:flex; align-items:flex-start; gap:8px; padding:10px 12px; border:1px solid var(--border); border-radius:10px; background:var(--surface-alt); font-size:0.8rem; cursor:pointer; margin-bottom:10px;">
        <input type="checkbox" id="rst-auto-yearly" ${autoYearly ? 'checked' : ''} style="margin-top:2px;" />
        <span>
          <strong>📅 Αυτόματος ετήσιος μηδενισμός κάθε 1 Ιανουαρίου</strong><br/>
          <span style="color:var(--ink-muted); font-size:0.75rem;">Την 1η ημέρα κάθε νέου έτους μηδενίζει αυτόματα τις περσινές εξαγωγές &amp; τα αρνητικά και μεταφέρει καθαρά τα θετικά υπόλοιπα στο νέο έτος.</span>
        </span>
      </label>

      ${archives.length > 0 ? `
        <div style="font-size:0.74rem; color:var(--ink-muted); margin-bottom:10px;">
          <strong>Ιστορικό μηδενισμών:</strong>
          ${archives.map((a) => `<div style="margin-top:2px;">• ${S.formatDateGR(a.cutoffDate)}: ${S.escapeHtml(a.reason)} (${a.movementsCleared} κιν., ${a.negativeItemsCleared} αρνητικά)</div>`).join('')}
        </div>
      ` : ''}

      <div class="modal-footer">
        <button type="button" class="btn btn-outline" data-close-modal>Κλείσιμο</button>
      </div>
    `, (dialog) => {
      dialog.querySelector('#rst-auto-yearly').addEventListener('change', (e) => {
        if (!st.settings) st.settings = {};
        st.settings.autoYearlyReset = Boolean(e.target.checked);
        S.persist();
        toast(st.settings.autoYearlyReset ? '✓ Ενεργοποιήθηκε ο αυτόματος μηδενισμός κάθε 1 Ιανουαρίου' : 'Απενεργοποιήθηκε ο αυτόματος ετήσιος μηδενισμός');
      });

      dialog.querySelector('#rst-neg-only').addEventListener('click', () => {
        if (!confirm(`Να έρθουν στο 0 μόνο τα ${negCount} είδη με αρνητικό υπόλοιπο (χωρίς να διαγραφεί κανένα υλικό ούτε καμία κίνηση);`)) return;
        const res = S.resetWarehouseCounters({ mode: 'negatives_only', cutoffDate: S.todayISO(), cutoffAt: Date.now() });
        closeModal();
        render();
        toast(`✓ Μηδενίστηκαν ${res.negCleared} αρνητικά υπόλοιπα (→ 0) — όλο το ιστορικό & τα είδη διατηρήθηκαν!`);
      });

      dialog.querySelector('#rst-keep-pos').addEventListener('click', () => {
        if (!confirm('Να μηδενιστούν όλες οι παλιές εξαγωγές (Έργα/myTim.) & τα αρνητικά υπόλοιπα, κρατώντας τα θετικά αποθέματα, ώστε να μετράει καθαρά από την επόμενη εγγραφή;')) return;
        const res = S.resetWarehouseCounters({ mode: 'keep_positive', cutoffDate: S.todayISO(), cutoffAt: Date.now() });
        closeModal();
        render();
        toast(`✓ Έγινε μηδενισμός! Καθαρίστηκαν ${res.negCleared} αρνητικά, διατηρήθηκαν ${res.carriedForward} θετικά — μετράει από τώρα!`);
      });

      dialog.querySelector('#rst-full-zero').addEventListener('click', () => {
        if (!confirm('ΠΡΟΣΟΧΗ: Να μηδενιστούν ΟΛΕΣ οι κινήσεις (θετικά & αρνητικά) στο 0 από σήμερα; (Κωδικοί, τιμές & κατηγορίες διατηρούνται.)')) return;
        const res = S.resetWarehouseCounters({ mode: 'full_zero', cutoffDate: S.todayISO(), cutoffAt: Date.now() });
        closeModal();
        render();
        toast(`✓ Πλήρης μηδενισμός (${res.prevMovCount} κινήσεις καθαρίστηκαν) — όλα στο 0 από την επόμενη εγγραφή!`);
      });
    });
  }

  function boot() {
    S.init();
    const annualNotice = S.consumeAnnualResetNotice && S.consumeAnnualResetNotice();
    if (annualNotice) setTimeout(() => toast(annualNotice), 400);

    document.getElementById('btn-quick-add').addEventListener('click', () => openAddMovementModal(null));
    document.getElementById('btn-print-stock').addEventListener('click', printStockReport);
    const toolsBtn = document.getElementById('btn-apothiki-tools');
    if (toolsBtn) toolsBtn.addEventListener('click', openApothikiToolsModal);

    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        S.get().activeTab = btn.getAttribute('data-tab');
        S.persist();
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
    if (window.TNSync) {
      const cloudBtn = document.getElementById('btn-cloud-sync-header');
      if (cloudBtn && typeof window.TNSync.mountCloudButton === 'function') {
        let pendingLiveReload = false;
        const applySyncedReload = (res, silent) => {
          const prevTab = S.get() ? S.get().activeTab : 'stock';
          S.init();
          if (S.get() && prevTab) S.get().activeTab = prevTab;
          render();
          if (!silent) toast('☁️ Συγχρονισμός Αποθήκης ολοκληρώθηκε!');
          else if (res && res.live) toast('☁️ Αποθήκη ενημερώθηκε αυτόματα από άλλη συσκευή');
        };
        document.addEventListener('focusout', () => {
          if (!pendingLiveReload) return;
          setTimeout(() => {
            const ae = document.activeElement;
            const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT');
            if (!typing && pendingLiveReload) {
              pendingLiveReload = false;
              applySyncedReload({ live: true }, true);
            }
          }, 120);
        });
        window.TNSync.mountCloudButton(cloudBtn, {
          appKey: 'apothiki',
          onSynced: (res, silent) => {
            // Also keep supplier balances (debts) synced whenever Apothiki syncs with Cloud!
            if (typeof window.TNSync.syncAppDoc === 'function') {
              window.TNSync.syncAppDoc('debts').catch(() => {});
            }
            const modalOpen = document.getElementById('modal-root') && !document.getElementById('modal-root').hidden;
            const ae = document.activeElement;
            const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA');
            if (res && res.live && (modalOpen || typing)) {
              pendingLiveReload = true;
              return;
            }
            applySyncedReload(res, silent);
          }
        });
        if (typeof window.TNSync.onAuthChange === 'function') {
          window.TNSync.onAuthChange((user) => {
            if (user && typeof window.TNSync.syncAppDoc === 'function') {
              window.TNSync.syncAppDoc('debts').catch(() => {});
            }
          });
        }
      } else {
        window.TNSync.initCloud();
      }
    }

    const syncHeaderHeightVar = () => {
      const hdr = document.querySelector('.app-header');
      if (hdr) document.documentElement.style.setProperty('--ap-header-h', Math.round(hdr.getBoundingClientRect().height) + 'px');
    };
    syncHeaderHeightVar();
    window.addEventListener('resize', syncHeaderHeightVar);

    render();
  }

  document.addEventListener('DOMContentLoaded', boot);

  return { render, toast };
})();
