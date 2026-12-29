/* =========================================================
   Tab: ΥΔΕ (Υπεύθυνη Δήλωση Εγκαταστάτη)
   - Upload YDE PDF or Image (offline IndexedDB) + OneDrive link
   - Status: Όχι / Μερική / Πλήρης με κατόψεις (TN-Suite aligned)
   - Supply Number (Αρ. Παροχής), Protocol, Issue & Next Check Date
   - Checklist παραδοτέων & Sub-Unit / Owner tagging
   ========================================================= */

window.RenderYde = (function () {
  const S = window.AppState;

  const YDE_STATUSES = {
    none: { label: 'Δεν εκδόθηκε', cls: 'pill-slate' },
    partial: { label: 'Μερική / Εκκρεμεί', cls: 'pill-amber' },
    full: { label: 'Πλήρης (με κατόψεις)', cls: 'pill-green' }
  };

  const CHECKLIST_ITEMS = [
    { key: 'entypo', label: 'Έντυπο ΥΔΕ' },
    { key: 'protokollo', label: 'Πρωτόκολλο Ελέγχου' },
    { key: 'monogrammiko', label: 'Μονογραμμικό Σχέδιο' },
    { key: 'katopseis', label: 'Κατόψεις' },
    { key: 'deddie', label: 'Υποβολή ΔΕΔΔΗΕ' }
  ];

  function render(container, project) {
    if (!Array.isArray(project.ydeRecords)) project.ydeRecords = [];
    const subUnits = project.subUnits || [];
    const records = project.ydeRecords;

    container.innerHTML = `
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">📋 ΥΔΕ Έργου (${records.length})</h2>
            <p class="card-subtitle">Ανέβασμα ΥΔΕ (PDF ή φωτογραφία), Αρ. Παροχής ΔΕΔΔΗΕ, ημερομηνίες &amp; checklist παραδοτέων (ανά εγκατάσταση / ιδιοκτήτη)</p>
          </div>
          <button type="button" id="yde-open-subunits" class="btn btn-outline btn-xs">
            👥 Ιδιοκτήτες / Τμήματα (${subUnits.length})
          </button>
        </div>

        <form id="form-yde" class="card" style="background:var(--surface-alt); padding:12px; margin-bottom:14px;">
          <div style="font-weight:700; font-size:0.9rem; margin-bottom:10px;">Νέα Καταχώρηση / Ανέβασμα ΥΔΕ</div>

          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="yde-title">Τίτλος / Εγκατάσταση *</label>
              <input id="yde-title" class="form-input" required placeholder="π.χ. ΥΔΕ Διαμερίσματος Α1 / Κύρια Παροχή" />
            </div>
            <div class="form-row">
              <label class="form-label" for="yde-status">Κατάσταση ΥΔΕ</label>
              <select id="yde-status" class="form-select">
                <option value="full">Πλήρης (με κατόψεις)</option>
                <option value="partial">Μερική / Σε εξέλιξη</option>
                <option value="none">Δεν εκδόθηκε ακόμα</option>
              </select>
            </div>
          </div>

          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="yde-supply">Αρ. Παροχής ΔΕΔΔΗΕ</label>
              <input id="yde-supply" class="form-input" placeholder="π.χ. 1234567890" />
            </div>
            <div class="form-row">
              <label class="form-label" for="yde-protocol">Αρ. Πρωτοκόλλου</label>
              <input id="yde-protocol" class="form-input" placeholder="προαιρετικό" />
            </div>
          </div>

          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="yde-issue">Ημερομηνία Έκδοσης</label>
              <input id="yde-issue" type="date" class="form-input" value="${S.todayISO()}" />
            </div>
            <div class="form-row">
              <label class="form-label" for="yde-next">Επόμενος Επανέλεγχος</label>
              <input id="yde-next" type="date" class="form-input" />
            </div>
          </div>

          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="yde-file">Αρχείο ΥΔΕ (PDF / ΕΕΤΕΜ Portfolio ή Φωτογραφία)</label>
              <input id="yde-file" type="file" accept="application/pdf,.pdf,image/*" class="form-input" style="padding:6px;" />
              <div id="yde-portfolio-preview" style="margin-top:6px;"></div>
            </div>
            <div class="form-row">
              <label class="form-label" for="yde-online-url">Σύνδεσμος OneDrive / Cloud</label>
              <input id="yde-online-url" type="url" class="form-input" placeholder="https://1drv.ms/..." />
            </div>
          </div>

          <div class="form-grid-2">
            ${subUnits.length > 0 ? `
              <div class="form-row">
                <label class="form-label" for="yde-subunit">Master / Εργολάβος ή Ιδιοκτήτης / Τμήμα</label>
                <select id="yde-subunit" class="form-select" style="font-weight:600;">
                  <option value="">👑 Master / Εργολάβος</option>
                  ${subUnits.map((u) => `<option value="${u.id}">👤 ${S.escapeHtml(u.label)}${u.ownerName ? ' — ' + S.escapeHtml(u.ownerName) : ''}</option>`).join('')}
                </select>
              </div>
            ` : ''}
            <div class="form-row">
              <label class="form-label" for="yde-notes">Σημειώσεις / Φάκελος</label>
              <input id="yde-notes" class="form-input" placeholder="π.χ. Τριφασική παροχή, αρχείο PanelCAD" />
            </div>
          </div>

          <div class="form-row">
            <label class="form-label">Checklist Παραδοτέων ΥΔΕ:</label>
            <div style="display:flex; flex-wrap:wrap; gap:10px; font-size:0.84rem;">
              ${CHECKLIST_ITEMS.map((c) => `
                <label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer; font-weight:600;">
                  <input type="checkbox" data-yde-chk="${c.key}" />
                  ${c.label}
                </label>
              `).join('')}
            </div>
          </div>

          <div style="display:flex; justify-content:flex-end;">
            <button type="submit" class="btn btn-primary btn-sm">+ Αποθήκευση ΥΔΕ</button>
          </div>
        </form>

        ${records.length === 0 ? `
          <div class="empty-state">
            Δεν έχουν καταχωρηθεί ακόμα ΥΔΕ για αυτό το έργο.
          </div>
        ` : `
          <div style="display:flex; flex-direction:column; gap:12px;">
            ${records.map((rec, idx) => {
              const stInfo = YDE_STATUSES[rec.status] || YDE_STATUSES.partial;
              const suLabel = S.getSubUnitLabel(project, rec.subUnitId);
              const isPdf = (rec.mimeType || '').includes('pdf') || (rec.fileName || '').toLowerCase().endsWith('.pdf');
              const chk = rec.checklist || {};
              return `
                <div class="card" style="margin-bottom:0; background:var(--surface-alt);">
                  <div class="card-header" style="margin-bottom:8px;">
                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                      <span class="item-num">#${idx + 1}</span>
                      <strong>${S.escapeHtml(rec.title)}</strong>
                      <span class="pill ${stInfo.cls}">${stInfo.label}</span>
                      ${suLabel ? `<span class="pill pill-violet">👤 ${S.escapeHtml(suLabel)}</span>` : ''}
                    </div>
                    <button type="button" class="btn btn-danger-soft btn-xs" data-del-yde="${rec.id}">Διαγραφή</button>
                  </div>

                  <div style="display:flex; flex-wrap:wrap; gap:12px; font-size:0.82rem; color:var(--ink-secondary); margin-bottom:10px;">
                    ${rec.supplyNumber ? `<span>⚡ <strong>Παροχή:</strong> ${S.escapeHtml(rec.supplyNumber)}</span>` : ''}
                    ${rec.protocolNumber ? `<span>🔢 <strong>Πρωτόκολλο:</strong> ${S.escapeHtml(rec.protocolNumber)}</span>` : ''}
                    ${rec.issueDate ? `<span>📅 <strong>Έκδοση:</strong> ${S.formatDateGR(rec.issueDate)}</span>` : ''}
                    ${rec.nextCheckDate ? `<span>🔁 <strong>Επανέλεγχος:</strong> ${S.formatDateGR(rec.nextCheckDate)}</span>` : ''}
                  </div>

                  <!-- Live toggleable checklist -->
                  <div style="display:flex; flex-wrap:wrap; gap:6px; margin-bottom:10px;">
                    ${CHECKLIST_ITEMS.map((c) => `
                      <button type="button" class="btn btn-xs ${chk[c.key] ? 'btn-emerald' : 'btn-outline'}" data-toggle-yde-chk="${rec.id}" data-chk-key="${c.key}">
                        ${chk[c.key] ? '✓' : '☐'} ${c.label}
                      </button>
                    `).join('')}
                  </div>

                  ${rec.notes ? `<div style="font-size:0.82rem; color:var(--ink-secondary); margin-bottom:8px;">📝 ${S.escapeHtml(rec.notes)}</div>` : ''}

                  ${(rec.portfolioFiles && rec.portfolioFiles.length > 0) ? `
                    <div class="card" style="background:#ffffff; padding:10px; margin-bottom:10px; border-color:#bfdbfe;">
                      <div style="font-weight:700; font-size:0.8rem; color:#1e40af; margin-bottom:6px;">
                        📂 Περιεχόμενα ΕΕΤΕΜ PDF Portfolio (${rec.portfolioFiles.length} αρχεία — άνοιγμα &amp; κοινοποίηση χωρίς Acrobat):
                      </div>
                      <div class="check-list">
                        ${rec.portfolioFiles.map((pf, pfIdx) => `
                          <div class="check-item" style="padding:6px 8px; align-items:center;">
                            <div class="check-body" style="font-size:0.82rem;">
                              <strong>📄 ${S.escapeHtml(pf.name)}</strong>
                              <span style="color:var(--ink-muted); font-size:0.74rem; margin-left:6px;">(${Math.round((pf.size || 0) / 1024)} KB)</span>
                            </div>
                            <div style="display:flex; gap:5px; flex-wrap:wrap;">
                              <button type="button" class="btn btn-primary btn-xs" data-pf-open="${rec.id}" data-pf-idx="${pfIdx}">Άνοιγμα</button>
                              <button type="button" class="btn btn-emerald btn-xs" data-pf-share="${rec.id}" data-pf-idx="${pfIdx}" title="Κοινοποίηση σε Viber / Email">📲 Μοίρασμα</button>
                              <button type="button" class="btn btn-outline btn-xs" data-pf-dl="${rec.id}" data-pf-idx="${pfIdx}">⬇</button>
                            </div>
                          </div>
                        `).join('')}
                      </div>
                    </div>
                  ` : ''}

                  <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                    ${rec.hasLocalBlob ? `
                      <button type="button" class="btn btn-primary btn-xs" data-open-yde="${rec.id}">
                        ${isPdf ? '📄 Άνοιγμα PDF ΥΔΕ' : '🖼️ Προβολή Εικόνας ΥΔΕ'}
                      </button>
                      <button type="button" class="btn btn-outline btn-xs" data-dl-yde="${rec.id}">⬇ Λήψη (${S.escapeHtml(rec.fileName || 'ΥΔΕ')})</button>
                    ` : ''}
                    ${rec.onlineUrl ? `
                      <a href="${S.escapeHtml(rec.onlineUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-xs">☁️ Άνοιγμα OneDrive</a>
                    ` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;

    container.querySelector('#yde-open-subunits').addEventListener('click', () => {
      window.AppModals.openSubUnitsModal(project);
    });

    // Live auto-inspect PDF Portfolio on file selection -> auto-fill fields & checklist!
    let detectedPortfolioMeta = null;
    const ydeFileInput = container.querySelector('#yde-file');
    const pfPreviewBox = container.querySelector('#yde-portfolio-preview');
    ydeFileInput.addEventListener('change', async (e) => {
      detectedPortfolioMeta = null;
      pfPreviewBox.innerHTML = '';
      const file = e.target.files && e.target.files[0];
      if (!file || !file.name.toLowerCase().endsWith('.pdf') || !window.PdfPortfolio) return;
      try {
        const ab = await file.arrayBuffer();
        const meta = await window.PdfPortfolio.extractPortfolio(ab, file.name, false);
        detectedPortfolioMeta = meta;
        if (meta.isPortfolio) {
          pfPreviewBox.innerHTML = `
            <span class="pill pill-green" style="font-size:0.75rem;">
              ✓ ΕΕΤΕΜ Portfolio: βρέθηκαν ${meta.embeddedFiles.length} PDF (${meta.embeddedFiles.map((f) => S.escapeHtml(f.name)).join(', ')})
            </span>
          `;
        }
        const titleEl = container.querySelector('#yde-title');
        const protoEl = container.querySelector('#yde-protocol');
        const issueEl = container.querySelector('#yde-issue');
        if (titleEl && !titleEl.value.trim() && meta.suggestedTitle) titleEl.value = meta.suggestedTitle;
        if (protoEl && !protoEl.value.trim() && meta.protocolNumber) protoEl.value = meta.protocolNumber;
        if (issueEl && meta.issueDate) issueEl.value = meta.issueDate;
        if (meta.checklistHints) {
          Object.keys(meta.checklistHints).forEach((k) => {
            if (meta.checklistHints[k]) {
              const chk = container.querySelector(`[data-yde-chk="${k}"]`);
              if (chk) chk.checked = true;
            }
          });
        }
      } catch (err) {
        console.warn('Portfolio inspect skipped:', err);
      }
    });

    container.querySelector('#form-yde').addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = container.querySelector('#yde-title').value.trim();
      const status = container.querySelector('#yde-status').value;
      const supplyNumber = container.querySelector('#yde-supply').value.trim();
      const protocolNumber = container.querySelector('#yde-protocol').value.trim();
      const issueDate = container.querySelector('#yde-issue').value;
      const nextCheckDate = container.querySelector('#yde-next').value;
      const onlineUrl = container.querySelector('#yde-online-url').value.trim();
      const notes = container.querySelector('#yde-notes').value.trim();
      const suEl = container.querySelector('#yde-subunit');
      const fileInput = container.querySelector('#yde-file');
      const file = fileInput.files && fileInput.files[0];

      if (!title) return;

      const checklist = {};
      container.querySelectorAll('[data-yde-chk]').forEach((el) => {
        checklist[el.getAttribute('data-yde-chk')] = el.checked;
      });

      const id = S.uid('yde');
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

      project.ydeRecords.unshift({
        id,
        title,
        status,
        supplyNumber,
        protocolNumber,
        issueDate,
        nextCheckDate,
        subUnitId: suEl ? suEl.value : '',
        checklist,
        fileName,
        mimeType,
        hasLocalBlob,
        portfolioFiles: (detectedPortfolioMeta && detectedPortfolioMeta.isPortfolio)
          ? detectedPortfolioMeta.embeddedFiles.map((f) => ({ name: f.name, size: f.size, mimeType: f.mimeType }))
          : [],
        onlineUrl,
        notes,
        createdAt: new Date().toISOString()
      });

      S.persist();
      window.App.render();
      window.App.toast('Η ΥΔΕ αποθηκεύτηκε');
    });

    container.querySelectorAll('[data-toggle-yde-chk]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-toggle-yde-chk');
        const key = btn.getAttribute('data-chk-key');
        const rec = project.ydeRecords.find((r) => r.id === id);
        if (!rec) return;
        if (!rec.checklist) rec.checklist = {};
        rec.checklist[key] = !rec.checklist[key];
        rec.updatedAt = new Date().toISOString();
        project.updatedAt = rec.updatedAt;
        S.persist();
        window.App.render();
      });
    });

    // Portfolio embedded PDF actions (Open / Share to Viber-Email / Download)
    async function handlePortfolioAction(btn, action) {
      const recId = btn.getAttribute(`data-pf-${action}`);
      const pfIdx = Number(btn.getAttribute('data-pf-idx'));
      const rec = project.ydeRecords.find((r) => r.id === recId);
      const dataUrl = await window.AppStorage.getMediaBlob(recId);
      if (!dataUrl) {
        window.AppGuardArchive.openFileRecoveryModal(project, rec, 'ΥΔΕ Portfolio', 'application/pdf,.pdf');
        return;
      }
      try {
        const sub = await window.PdfPortfolio.extractSingleFromDataUrl(dataUrl, pfIdx);
        if (!sub || !sub.bytes) {
          window.App.toast('Δεν βρέθηκε το εσωτερικό PDF στο Portfolio');
          return;
        }
        if (action === 'open') {
          window.PdfPortfolio.openEmbeddedBytes(sub.bytes, sub.name, sub.mimeType);
        } else if (action === 'dl') {
          window.PdfPortfolio.downloadEmbeddedBytes(sub.bytes, sub.name, sub.mimeType);
        } else if (action === 'share') {
          const shared = await window.PdfPortfolio.shareEmbeddedBytes(sub.bytes, sub.name, sub.mimeType);
          if (!shared) window.App.toast(`Κατέβηκε το ${sub.name} — έτοιμο για αποστολή!`);
        }
      } catch (err) {
        console.error(err);
        window.App.toast('Σφάλμα εξαγωγής PDF από το Portfolio');
      }
    }

    container.querySelectorAll('[data-pf-open]').forEach((b) => b.addEventListener('click', () => handlePortfolioAction(b, 'open')));
    container.querySelectorAll('[data-pf-dl]').forEach((b) => b.addEventListener('click', () => handlePortfolioAction(b, 'dl')));
    container.querySelectorAll('[data-pf-share]').forEach((b) => b.addEventListener('click', () => handlePortfolioAction(b, 'share')));

    container.querySelectorAll('[data-open-yde]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-open-yde');
        const rec = project.ydeRecords.find((r) => r.id === id);
        const dataUrl = await window.AppStorage.getMediaBlob(id);
        if (dataUrl) window.AppStorage.openDataUrlInNewTab(dataUrl, rec ? rec.fileName : 'yde.pdf');
        else window.AppGuardArchive.openFileRecoveryModal(project, rec, 'ΥΔΕ', 'application/pdf,.pdf,image/*');
      });
    });

    container.querySelectorAll('[data-dl-yde]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const id = btn.getAttribute('data-dl-yde');
        const rec = project.ydeRecords.find((r) => r.id === id);
        const dataUrl = await window.AppStorage.getMediaBlob(id);
        if (dataUrl) window.AppStorage.downloadDataUrl(dataUrl, (rec && rec.fileName) || 'yde');
      });
    });

    container.querySelectorAll('[data-del-yde]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!confirm('Να διαγραφεί αυτή η εγγραφή ΥΔΕ;')) return;
        const id = btn.getAttribute('data-del-yde');
        project.ydeRecords = project.ydeRecords.filter((r) => r.id !== id);
        S.markDeleted(id, project);
        window.AppStorage.deleteMediaBlob(id);
        S.persist();
        window.App.render();
      });
    });
  }

  return { render };
})();
