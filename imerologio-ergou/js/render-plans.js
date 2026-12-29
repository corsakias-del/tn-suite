/* =========================================================
   Tab: Σχέδια Έργου (Φωτογραφίες & PDF + OneDrive / Φάκελος)
   - Upload image (JPG/PNG/WebP) or PDF stored offline in IndexedDB
   - Online/OneDrive link & local folder reference
   - Optional Sub-Unit / Owner tagging & filter
   ========================================================= */

window.RenderPlans = (function () {
  const S = window.AppState;
  let subUnitFilter = 'all';

  function render(container, project) {
    if (!Array.isArray(project.plans)) project.plans = [];
    const subUnits = project.subUnits || [];
    if (subUnitFilter !== 'all' && subUnitFilter !== '__general__' && !subUnits.some((u) => u.id === subUnitFilter)) {
      subUnitFilter = 'all';
    }

    const plans = project.plans.filter((pl) => {
      if (subUnitFilter === 'all') return true;
      if (subUnitFilter === '__general__') return !pl.subUnitId;
      return pl.subUnitId === subUnitFilter;
    });

    container.innerHTML = `
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">📐 Σχέδια Έργου (${plans.length})</h2>
            <p class="card-subtitle">Ανέβασμα κατόψεων, μονογραμμικών &amp; σχεδίων σε <strong>Φωτογραφία</strong> ή <strong>PDF</strong> (100% offline στη συσκευή + link OneDrive)</p>
          </div>
          <button type="button" id="plans-open-subunits" class="btn btn-outline btn-xs">
            👥 Ιδιοκτήτες / Τμήματα (${subUnits.length})
          </button>
        </div>

        ${subUnits.length > 0 ? `
          <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center; margin-bottom:12px;">
            <span style="font-size:0.78rem; color:var(--ink-muted); font-weight:600;">Φίλτρο Τμήματος:</span>
            <button type="button" class="btn btn-xs ${subUnitFilter === 'all' ? 'btn-primary' : 'btn-outline'}" data-plan-su-filter="all">Όλα</button>
            <button type="button" class="btn btn-xs ${subUnitFilter === '__general__' ? 'btn-amber' : 'btn-outline'}" data-plan-su-filter="__general__">👑 Master / Εργολάβος</button>
            ${subUnits.map((u) => `
              <button type="button" class="btn btn-xs ${subUnitFilter === u.id ? 'btn-primary' : 'btn-outline'}" data-plan-su-filter="${u.id}">
                👤 ${S.escapeHtml(u.label)}
              </button>
            `).join('')}
          </div>
        ` : ''}

        <form id="form-plan" class="card" style="background:var(--surface-alt); padding:12px; margin-bottom:14px;">
          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="plan-title">Τίτλος Σχεδίου *</label>
              <input id="plan-title" class="form-input" required placeholder="π.χ. Κάτοψη Ισχυρών Α' Ορόφου / Μονογραμμικό Πίνακα" />
            </div>
            <div class="form-row">
              <label class="form-label" for="plan-file">Αρχείο Σχεδίου (Φωτογραφία ή PDF)</label>
              <input id="plan-file" type="file" accept="image/*,application/pdf,.pdf" class="form-input" style="padding:6px;" />
            </div>
          </div>

          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="plan-online-url">Σύνδεσμος OneDrive / Cloud</label>
              <input id="plan-online-url" type="url" class="form-input" placeholder="https://1drv.ms/... ή Google Drive" />
            </div>
            <div class="form-row">
              <label class="form-label" for="plan-folder-ref">Φάκελος (PC / Κινητό)</label>
              <input id="plan-folder-ref" class="form-input" placeholder="π.χ. OneDrive / Έργα / Παπαδόπουλος / Σχέδια" />
            </div>
          </div>

          <div class="form-grid-2">
            ${subUnits.length > 0 ? `
              <div class="form-row">
                <label class="form-label" for="plan-subunit">Master / Εργολάβος ή Ιδιοκτήτης / Τμήμα</label>
                <select id="plan-subunit" class="form-select" style="font-weight:600;">
                  <option value="">👑 Master / Εργολάβος</option>
                  ${subUnits.map((u) => `<option value="${u.id}">👤 ${S.escapeHtml(u.label)}${u.ownerName ? ' — ' + S.escapeHtml(u.ownerName) : ''}</option>`).join('')}
                </select>
              </div>
            ` : ''}
            <div class="form-row">
              <label class="form-label" for="plan-notes">Σημείωση / Έκδοση Σχεδίου</label>
              <input id="plan-notes" class="form-input" placeholder="π.χ. Αναθεώρηση v2 — τελική κάτοψη" />
            </div>
          </div>

          <div style="display:flex; justify-content:flex-end;">
            <button type="submit" class="btn btn-primary btn-sm">+ Ανέβασμα / Προσθήκη Σχεδίου</button>
          </div>
        </form>

        ${plans.length === 0 ? `
          <div class="empty-state">
            Δεν έχουν ανέβει ακόμα σχέδια (φωτογραφίες ή PDF) για αυτό το έργο.
          </div>
        ` : `
          <div class="photo-grid">
            ${plans.map((pl, idx) => {
              const isPdf = (pl.mimeType || '').includes('pdf') || (pl.fileName || '').toLowerCase().endsWith('.pdf');
              const isImg = (pl.mimeType || '').startsWith('image/');
              const suLabel = S.getSubUnitLabel(project, pl.subUnitId);
              return `
                <div class="photo-card">
                  ${pl.hasLocalBlob && isImg
                    ? `<img class="photo-thumb" data-plan-img="${pl.id}" alt="${S.escapeHtml(pl.title)}" style="cursor:pointer;" title="Πατήστε για προβολή" />`
                    : `<div class="photo-thumb-placeholder">
                        <span style="font-size:1.8rem;">${isPdf ? '📄' : '📐'}</span>
                        <strong>${isPdf ? 'Αρχείο PDF' : (pl.onlineUrl ? 'Online Σύνδεσμος' : 'Αναφορά Σχεδίου')}</strong>
                        ${pl.fileName ? `<span style="font-size:0.72rem; padding:0 8px; text-align:center; word-break:break-all;">${S.escapeHtml(pl.fileName)}</span>` : ''}
                      </div>`}
                  <div class="photo-card-body">
                    <div style="display:flex; align-items:flex-start; gap:6px;">
                      <span class="item-num">#${idx + 1}</span>
                      <div style="font-weight:700; font-size:0.88rem; flex:1;">${S.escapeHtml(pl.title)}</div>
                    </div>

                    ${suLabel ? `<span class="pill pill-violet" style="align-self:flex-start; font-size:0.72rem;">👤 ${S.escapeHtml(suLabel)}</span>` : ''}
                    ${pl.notes ? `<div style="font-size:0.78rem; color:var(--ink-secondary);">${S.escapeHtml(pl.notes)}</div>` : ''}

                    <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:4px;">
                      ${pl.hasLocalBlob ? `
                        <button type="button" class="btn btn-primary btn-xs" data-open-plan="${pl.id}">
                          ${isPdf ? '📄 Άνοιγμα PDF' : '🔍 Προβολή'}
                        </button>
                        <button type="button" class="btn btn-outline btn-xs" data-dl-plan="${pl.id}">⬇ Λήψη</button>
                      ` : ''}
                      ${pl.onlineUrl ? `
                        <a href="${S.escapeHtml(pl.onlineUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-xs">☁️ OneDrive / Link</a>
                      ` : ''}
                    </div>

                    ${pl.folderRef ? `
                      <div style="font-size:0.75rem; background:var(--surface-alt); border:1px solid var(--border); border-radius:6px; padding:4px 7px; word-break:break-all;">
                        📁 ${S.escapeHtml(pl.folderRef)}
                      </div>
                    ` : ''}

                    <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto; padding-top:4px; font-size:0.74rem; color:var(--ink-muted);">
                      <span>${S.formatDateGR(pl.date || (pl.createdAt ? pl.createdAt.slice(0, 10) : ''))}</span>
                      <button type="button" class="btn btn-danger-soft btn-xs" data-del-plan="${pl.id}">Διαγραφή</button>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;

    // Hydrate image previews from IndexedDB
    container.querySelectorAll('[data-plan-img]').forEach((imgEl) => {
      const id = imgEl.getAttribute('data-plan-img');
      window.AppStorage.getMediaBlob(id).then((dataUrl) => {
        if (dataUrl) {
          imgEl.src = dataUrl;
          imgEl.addEventListener('click', () => window.AppStorage.openDataUrlInNewTab(dataUrl, 'plan'));
        }
      });
    });

    container.querySelector('#plans-open-subunits').addEventListener('click', () => {
      window.AppModals.openSubUnitsModal(project);
    });

    container.querySelectorAll('[data-plan-su-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        subUnitFilter = btn.getAttribute('data-plan-su-filter');
        window.App.render();
      });
    });

    container.querySelector('#form-plan').addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = container.querySelector('#plan-title').value.trim();
      const onlineUrl = container.querySelector('#plan-online-url').value.trim();
      const folderRef = container.querySelector('#plan-folder-ref').value.trim();
      const notes = container.querySelector('#plan-notes').value.trim();
      const suEl = container.querySelector('#plan-subunit');
      const fileInput = container.querySelector('#plan-file');
      const file = fileInput.files && fileInput.files[0];

      if (!title) return;

      const id = S.uid('pln');
      let hasLocalBlob = false;
      let fileName = '';
      let mimeType = '';

      if (file) {
        fileName = file.name;
        mimeType = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        });
        if (dataUrl) {
          hasLocalBlob = await window.AppStorage.saveMediaBlob(id, dataUrl);
        }
      }

      project.plans.unshift({
        id,
        title,
        fileName,
        mimeType,
        hasLocalBlob,
        onlineUrl,
        folderRef,
        subUnitId: suEl ? suEl.value : '',
        notes,
        date: S.todayISO(),
        createdAt: new Date().toISOString()
      });

      S.persist();
      window.App.render();
      window.App.toast('Το σχέδιο αποθηκεύτηκε');
    });

    container.querySelectorAll('[data-open-plan]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-open-plan');
        const pl = project.plans.find((x) => x.id === id);
        const dataUrl = await window.AppStorage.getMediaBlob(id);
        if (dataUrl) window.AppStorage.openDataUrlInNewTab(dataUrl, pl ? pl.fileName : 'plan');
        else window.AppGuardArchive.openFileRecoveryModal(project, pl, 'Σχέδιο Έργου', 'image/*,application/pdf,.pdf');
      });
    });

    container.querySelectorAll('[data-dl-plan]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-dl-plan');
        const pl = project.plans.find((x) => x.id === id);
        const dataUrl = await window.AppStorage.getMediaBlob(id);
        if (dataUrl) window.AppStorage.downloadDataUrl(dataUrl, (pl && pl.fileName) || 'sxedio');
      });
    });

    container.querySelectorAll('[data-del-plan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!confirm('Να διαγραφεί αυτό το σχέδιο;')) return;
        const id = btn.getAttribute('data-del-plan');
        project.plans = project.plans.filter((p) => p.id !== id);
        S.markDeleted(id, project);
        window.AppStorage.deleteMediaBlob(id);
        S.persist();
        window.App.render();
      });
    });
  }

  return { render };
})();
