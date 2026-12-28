/* =========================================================
   Path Guard (Prior-Name History + Missing File Recovery),
   Project Closeout & Archive, and Quick 1-2 Day Companion Job
   ========================================================= */

window.AppGuardArchive = (function () {
  const S = window.AppState;

  /* -------------------------------------------------------
     1. Quick 1-2 Day Companion Job Modal (⚡ Γρήγορο Έργο)
     ------------------------------------------------------- */
  function openQuickJobModal() {
    window.AppModals.open(`
      <div class="modal-header">
        <div>
          <h2>⚡ Γρήγορο Έργο (1–2 ημερών)</h2>
          <div style="font-size:0.78rem; color:var(--ink-muted);">Λειτουργεί ως ελαφρύς συνεργάτης μέχρι την ολοκλήρωση — και μετά αρχειοθετείται με 1 κλικ</div>
        </div>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>
      <form id="quick-job-form">
        <div class="form-row">
          <label class="form-label" for="qj-name">Σύντομη Περιγραφή Δουλειάς *</label>
          <input id="qj-name" class="form-input" required placeholder="π.χ. Αλλαγή Πίνακα &amp; Ρελέ — Κος Νίκος" autofocus />
        </div>
        <div class="form-grid-2">
          <div class="form-row">
            <label class="form-label" for="qj-employer">Πελάτης / Εργοδότης</label>
            <input id="qj-employer" class="form-input" placeholder="π.χ. Κος Νίκος (προαιρετικό)" />
          </div>
          <div class="form-row">
            <label class="form-label" for="qj-location">Περιοχή / Διεύθυνση</label>
            <input id="qj-location" class="form-input" placeholder="προαιρετικό" />
          </div>
        </div>
        <div class="form-row">
          <label class="form-label" for="qj-budget">Εκτίμηση / Συμφωνία (€) — προαιρετικό</label>
          <input id="qj-budget" type="number" step="0.01" min="0" class="form-input" placeholder="Αν έχει συμφωνηθεί ποσό" />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
          <button type="submit" class="btn btn-amber">⚡ Εκκίνηση Γρήγορου Έργου</button>
        </div>
      </form>
    `, (dialog) => {
      dialog.querySelector('#quick-job-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = dialog.querySelector('#qj-name').value.trim();
        const employer = dialog.querySelector('#qj-employer').value.trim();
        const location = dialog.querySelector('#qj-location').value.trim();
        const budgetRaw = dialog.querySelector('#qj-budget').value.trim();
        if (!name) return;

        const st = S.get();
        const created = S.createProject({
          name,
          employer,
          location,
          startDate: S.todayISO(),
          budget: budgetRaw === '' ? null : Number(budgetRaw),
          projectType: 'quick_job'
        });
        S.recordHistory(created, 'Δημιουργία', '', 'Γρήγορο Έργο 1-2 ημερών', '');
        st.projects.unshift(created);
        st.activeProjectId = created.id;
        st.activeTab = 'diary';
        S.persist();
        window.AppModals.close();
        window.App.render();
        window.App.toast(`Άνοιξε Γρήγορο Έργο: «${created.name}»`);
      });
    });
  }

  /* -------------------------------------------------------
     2. Project Closeout & Archive Modal (🏁 Ολοκλήρωση Έργου)
     ------------------------------------------------------- */
  function openCloseoutModal(project) {
    if (!project) return;
    const stats = S.computeProjectStats(project);
    const pendingTasks = S.getProjectPendingCount(project);
    const pendingMatPrices = (project.materials || []).filter((m) => m.pendingPrice).length;
    const pendingVB = stats.pendingVisionBoardCount || 0;
    const unpaidSubUnits = (stats.subUnitStats || []).filter((u) => u.remaining != null && u.remaining > 0.01);
    const hasFullYde = (project.ydeRecords || []).some((y) => y.status === 'full');
    const isCompleted = project.status === 'completed';

    const localMediaCount =
      (project.photos || []).filter((x) => x.hasLocalBlob).length +
      (project.plans || []).filter((x) => x.hasLocalBlob).length +
      (project.ydeRecords || []).filter((x) => x.hasLocalBlob).length;

    const checks = [
      {
        ok: pendingTasks === 0,
        label: 'Εκκρεμότητες / Σημειώσεις (Λαμπάκι)',
        detail: pendingTasks === 0 ? 'Όλα ολοκληρωμένα' : `Απομένουν ${pendingTasks} ανολοκλήρωτα tasks`
      },
      {
        ok: !(stats.remainingFromBudget != null && stats.remainingFromBudget > 0.01) && unpaidSubUnits.length === 0,
        label: 'Οικονομικά Υπόλοιπα Είσπραξης',
        detail: (stats.remainingFromBudget != null && stats.remainingFromBudget > 0.01)
          ? `Υπόλοιπο έργου: ${S.formatMoney(stats.remainingFromBudget)}` + (unpaidSubUnits.length ? ` (+${unpaidSubUnits.length} τμήματα)` : '')
          : (unpaidSubUnits.length ? `${unpaidSubUnits.length} ιδιοκτήτες/τμήματα έχουν υπόλοιπο` : 'Εξοφλημένο / χωρίς εκκρεμές υπόλοιπο')
      },
      {
        ok: pendingMatPrices === 0 && pendingVB === 0,
        label: 'Υλικά & Vision Board Sync',
        detail: (pendingMatPrices === 0 && pendingVB === 0)
          ? 'Καμία εκκρεμότητα τιμής ή «Λοιπά»'
          : `${pendingMatPrices} υλικά χωρίς τιμή • ${pendingVB} «Λοιπά» σε αναμονή VB`
      },
      {
        ok: hasFullYde || project.projectType === 'quick_job',
        label: 'ΥΔΕ Εγκατάστασης',
        detail: hasFullYde
          ? 'Έχει καταχωρηθεί πλήρης ΥΔΕ'
          : (project.projectType === 'quick_job' ? 'Γρήγορο έργο (προαιρετική ΥΔΕ)' : 'Δεν έχει καταχωρηθεί πλήρης ΥΔΕ ακόμα')
      }
    ];

    window.AppModals.open(`
      <div class="modal-header">
        <div>
          <h2>${isCompleted ? '📦 Αρχειοθετημένο Έργο' : '🏁 Ολοκλήρωση &amp; Αρχειοθέτηση Έργου'}</h2>
          <div style="font-size:0.78rem; color:var(--ink-muted);">
            ${S.escapeHtml(project.name)}
            ${isCompleted && project.completedAt ? ' • Ολοκληρώθηκε: ' + S.formatDateGR(project.completedAt.slice(0, 10)) : ''}
          </div>
        </div>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>

      <!-- Pre-Close Checklist -->
      <div style="font-weight:700; font-size:0.86rem; margin-bottom:8px;">Έλεγχος Κλεισίματος Έργου:</div>
      <div class="check-list" style="margin-bottom:14px;">
        ${checks.map((c) => `
          <div class="check-item" style="align-items:center; padding:8px 10px; background:${c.ok ? '#ecfdf5' : '#fffbeb'}; border-color:${c.ok ? '#a7f3d0' : '#fde68a'};">
            <span style="font-size:1rem;">${c.ok ? '✅' : '⚠️'}</span>
            <div class="check-body">
              <div style="font-weight:700; font-size:0.84rem;">${c.label}</div>
              <div style="font-size:0.78rem; color:var(--ink-secondary);">${c.detail}</div>
            </div>
          </div>
        `).join('')}
      </div>

      <!-- Final Package Export -->
      <div class="card" style="background:var(--surface-alt); padding:12px; margin-bottom:12px;">
        <div style="font-weight:700; font-size:0.86rem; margin-bottom:8px;">Τελικό Πακέτο για OneDrive (με 1 κλικ):</div>
        <div style="display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" id="co-export-json" class="btn btn-outline btn-sm">💾 Backup Έργου (.json)</button>
          <button type="button" id="co-print-all" class="btn btn-outline btn-sm">🖨️ Print Όλα (PDF)</button>
          <button type="button" id="co-print-income" class="btn btn-outline btn-sm">🖨️ Print Εσόδων</button>
        </div>
      </div>

      ${localMediaCount > 0 ? `
        <div class="card" style="background:var(--surface-alt); padding:12px; margin-bottom:12px;">
          <div style="font-weight:700; font-size:0.85rem; margin-bottom:4px;">🧹 Ελαφρύ Αρχείο (${localMediaCount} τοπικά αρχεία εικόνων/PDF)</div>
          <div style="font-size:0.77rem; color:var(--ink-secondary); margin-bottom:8px;">
            Αν έχετε ήδη σώσει τις φωτό/PDF στο OneDrive, μπορείτε να ελευθερώσετε χώρο από τη συσκευή κρατώντας 100% όλα τα δεδομένα, νούμερα &amp; OneDrive links.
          </div>
          <button type="button" id="co-slim-archive" class="btn btn-outline btn-xs">🧹 Καθαρισμός μόνο τοπικών εικόνων/PDF</button>
        </div>
      ` : ''}

      <div class="modal-footer" style="justify-content:space-between;">
        <button type="button" class="btn btn-outline" data-close-modal>Κλείσιμο</button>
        ${isCompleted
          ? '<button type="button" id="co-reopen-btn" class="btn btn-primary">🔓 Επαναφορά σε Ενεργό Έργο</button>'
          : '<button type="button" id="co-archive-btn" class="btn btn-emerald">🏁 Ολοκλήρωση &amp; Μεταφορά στο Αρχείο</button>'}
      </div>
    `, (dialog) => {
      dialog.querySelector('#co-export-json').addEventListener('click', () => {
        const payload = {
          backupType: 'partial',
          app: 'imerologio_ergou',
          exportedAt: new Date().toISOString(),
          parts: { onlyCurrentProject: true, incHelpers: false, incDiary: true, incFinance: true },
          data: { projects: [project] }
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        const slug = (project.name || 'ergo').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 28);
        a.href = url;
        a.download = `Fakelos_${slug}_${S.todayISO()}.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        window.App.toast('Κατέβηκε το τελικό Backup έργου (.json)');
      });

      dialog.querySelector('#co-print-all').addEventListener('click', () => {
        window.AppModals.close();
        window.AppPrint.printReport(project, 'all');
      });

      dialog.querySelector('#co-print-income').addEventListener('click', () => {
        window.AppModals.close();
        window.AppPrint.printReport(project, 'income');
      });

      const slimBtn = dialog.querySelector('#co-slim-archive');
      if (slimBtn) {
        slimBtn.addEventListener('click', async () => {
          if (!confirm('Να διαγραφούν μόνο τα τοπικά αντίγραφα εικόνων/PDF από αυτή τη συσκευή; Τα κείμενα, οι τιμές και τα OneDrive links ΔΕΝ διαγράφονται.')) return;
          const allRecs = [...(project.photos || []), ...(project.plans || []), ...(project.ydeRecords || [])];
          for (const rec of allRecs) {
            if (rec.hasLocalBlob) {
              await window.AppStorage.deleteMediaBlob(rec.id);
              rec.hasLocalBlob = false;
              rec.clearedLocalAt = new Date().toISOString();
            }
          }
          S.recordHistory(project, 'Ελαφρύ Αρχείο', `${localMediaCount} τοπικά αρχεία`, 'Ελευθερώθηκε χώρος (links διατηρήθηκαν)', '');
          S.persist();
          window.AppModals.close();
          window.App.render();
          window.App.toast('Καθαρίστηκαν τα τοπικά αρχεία εικόνων/PDF — τα δεδομένα έμειναν άθικτα!');
        });
      }

      const archBtn = dialog.querySelector('#co-archive-btn');
      if (archBtn) {
        archBtn.addEventListener('click', () => {
          project.status = 'completed';
          project.completedAt = new Date().toISOString();
          S.recordHistory(project, 'Κατάσταση Έργου', 'Ενεργό', 'Ολοκληρωμένο (Αρχείο)', '');
          S.recordGlobalHistory('Ολοκλήρωση Έργου', project.name, 'Μεταφέρθηκε στο Αρχείο', '');

          // Switch active selection to another active project if available
          const st = S.get();
          const nextActive = st.projects.find((p) => p.status !== 'completed' && p.id !== project.id);
          if (nextActive && !st.showArchivedProjects) {
            st.activeProjectId = nextActive.id;
          }
          S.persist();
          window.AppModals.close();
          window.App.render();
          window.App.toast(`Το έργο «${project.name}» μεταφέρθηκε στο Αρχείο Ολοκληρωμένων!`);
        });
      }

      const reopenBtn = dialog.querySelector('#co-reopen-btn');
      if (reopenBtn) {
        reopenBtn.addEventListener('click', () => {
          project.status = 'active';
          project.completedAt = null;
          S.recordHistory(project, 'Κατάσταση Έργου', 'Ολοκληρωμένο (Αρχείο)', 'Ενεργό', '');
          S.persist();
          window.AppModals.close();
          window.App.render();
          window.App.toast(`Το έργο «${project.name}» επανήλθε στα Ενεργά!`);
        });
      }
    });
  }

  /* -------------------------------------------------------
     3. Path Guard: Smart File Missing / Recovery Modal
     ------------------------------------------------------- */
  function openFileRecoveryModal(project, record, kindLabel, acceptTypes) {
    if (!record) return;
    const hist = record.history || [];

    window.AppModals.open(`
      <div class="modal-header">
        <div>
          <h2>⚠️ Υπενθύμιση Αρχείου / Διαδρομής</h2>
          <div style="font-size:0.78rem; color:var(--ink-muted);">${S.escapeHtml(kindLabel)} • ${S.escapeHtml(record.title || record.caption || 'Αρχείο')}</div>
        </div>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>

      <div class="card card-highlight-amber" style="padding:12px; margin-bottom:12px;">
        <strong style="color:#92400e;">Τι συνέβη;</strong>
        <p style="margin:4px 0 0; font-size:0.84rem; color:var(--ink-secondary);">
          Το τοπικό αρχείο δεν βρέθηκε στη μνήμη αυτής της συσκευής. Αυτό συνήθως συμβαίνει αν:
          (α) το αρχείο ανέβηκε από άλλη συσκευή (π.χ. PC αντί κινητό),
          (β) έγινε καθαρισμός cache/Ελαφρύ Αρχείο, ή
          (γ) άλλαξε όνομα/φάκελο το αρχείο στον υπολογιστή.
        </p>
      </div>

      <div class="card" style="background:var(--surface-alt); padding:12px; margin-bottom:12px; font-size:0.83rem;">
        <div style="font-weight:700; margin-bottom:6px;">🔎 Πρότερα Στοιχεία &amp; Ίχνη Αρχείου:</div>
        <div><strong>Αρχικό όνομα αρχείου:</strong> ${S.escapeHtml(record.fileName || '—')}</div>
        <div><strong>Τελευταίος γνωστός φάκελος:</strong> ${S.escapeHtml(record.folderRef || record.mobileFolderRef || '—')}</div>
        <div><strong>OneDrive / Online Link:</strong> ${record.onlineUrl ? `<a href="${S.escapeHtml(record.onlineUrl)}" target="_blank" rel="noopener">${S.escapeHtml(record.onlineUrl)}</a>` : '—'}</div>
        ${hist.length > 0 ? `
          <div style="margin-top:8px; padding-top:8px; border-top:1px solid var(--border);">
            <strong>Ιστορικό πρότερων ονομασιών/διαδρομών:</strong>
            ${hist.slice(0, 4).map((h) => `
              <div style="font-size:0.77rem; color:var(--ink-secondary); margin-top:3px;">
                • ${S.formatDateGR(h.at.slice(0, 10))} (${S.escapeHtml(h.field)}): «${S.escapeHtml(h.oldVal || '—')}» → «${S.escapeHtml(h.newVal || '—')}»
              </div>
            `).join('')}
          </div>
        ` : ''}
      </div>

      <div class="form-row">
        <label class="form-label" for="rec-folder-input">Ενημέρωση Παραπομπής Φακέλου (κρατάει αυτόματα την πρότερη τιμή)</label>
        <div style="display:flex; gap:8px;">
          <input id="rec-folder-input" class="form-input" value="${S.escapeHtml(record.folderRef || record.mobileFolderRef || '')}" placeholder="Νέα διαδρομή φακέλου..." />
          <button type="button" id="rec-save-folder" class="btn btn-outline btn-sm">Αποθήκευση</button>
        </div>
      </div>

      <div class="modal-footer" style="justify-content:space-between;">
        <label class="btn btn-primary" style="cursor:pointer;">
          📂 Επανασύνδεση Αρχείου
          <input id="rec-relink-file" type="file" accept="${acceptTypes || 'image/*,application/pdf,.pdf'}" hidden />
        </label>
        <div style="display:flex; gap:8px;">
          ${record.onlineUrl ? `<a href="${S.escapeHtml(record.onlineUrl)}" target="_blank" rel="noopener" class="btn btn-emerald btn-sm">☁️ Άνοιγμα OneDrive</a>` : ''}
          <button type="button" class="btn btn-outline" data-close-modal>Κλείσιμο</button>
        </div>
      </div>
    `, (dialog) => {
      dialog.querySelector('#rec-save-folder').addEventListener('click', () => {
        const nextFolder = dialog.querySelector('#rec-folder-input').value.trim();
        const prevFolder = record.folderRef || record.mobileFolderRef || '';
        if (nextFolder !== prevFolder) {
          S.recordHistory(record, 'Φάκελος', prevFolder, nextFolder, '');
          S.recordHistory(project, `Φάκελος (${record.title || record.caption})`, prevFolder, nextFolder, '');
          if ('mobileFolderRef' in record) record.mobileFolderRef = nextFolder;
          else record.folderRef = nextFolder;
          S.persist();
          window.App.render();
          window.App.toast('Η διαδρομή ενημερώθηκε (η πρότερη τιμή σώθηκε στο ιστορικό)');
        }
      });

      dialog.querySelector('#rec-relink-file').addEventListener('change', async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        });
        if (!dataUrl) {
          window.App.toast('Αποτυχία ανάγνωσης αρχείου');
          return;
        }
        const ok = await window.AppStorage.saveMediaBlob(record.id, dataUrl);
        if (ok) {
          const oldName = record.fileName || '(χωρίς αρχείο)';
          record.fileName = file.name;
          record.mimeType = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg');
          record.hasLocalBlob = true;
          S.recordHistory(record, 'Επανασύνδεση Αρχείου', oldName, file.name, '');
          S.recordHistory(project, `Αρχείο (${record.title || record.caption})`, oldName, file.name, '');
          S.persist();
          window.AppModals.close();
          window.App.render();
          window.App.toast(`Επανασυνδέθηκε το αρχείο: ${file.name}`);
        }
      });
    });
  }

  /* -------------------------------------------------------
     4. Files Health & Prior-Names History Modal (🩺 Έλεγχος)
     ------------------------------------------------------- */
  async function openHealthCheckModal(project) {
    if (!project) return;
    const st = S.get();

    const itemsToCheck = [
      ...(project.plans || []).map((r) => ({ rec: r, kind: 'Σχέδιο', label: r.title, accept: 'image/*,application/pdf,.pdf' })),
      ...(project.ydeRecords || []).map((r) => ({ rec: r, kind: 'ΥΔΕ', label: r.title, accept: 'application/pdf,.pdf,image/*' })),
      ...(project.photos || []).map((r) => ({ rec: r, kind: 'Φωτογραφία', label: r.caption, accept: 'image/*' }))
    ];

    const results = [];
    for (const it of itemsToCheck) {
      let blobExists = false;
      if (it.rec.hasLocalBlob) {
        blobExists = await window.AppStorage.hasMediaBlob(it.rec.id);
      }
      const status = blobExists
        ? 'ok_local'
        : (it.rec.hasLocalBlob ? 'missing_local' : (it.rec.onlineUrl ? 'cloud_only' : 'ref_only'));
      results.push({ ...it, blobExists, status });
    }

    const combinedHistory = [
      ...(project.history || []).map((h) => ({ ...h, scope: project.name })),
      ...(st.changeHistory || []).map((h) => ({ ...h, scope: 'Σύστημα / Excel' }))
    ].sort((a, b) => (b.at || '').localeCompare(a.at || '')).slice(0, 25);

    window.AppModals.open(`
      <div class="modal-header">
        <div>
          <h2>🩺 Έλεγχος Αρχείων &amp; Ιστορικό Διαδρομών</h2>
          <div style="font-size:0.78rem; color:var(--ink-muted);">${S.escapeHtml(project.name)}</div>
        </div>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>

      <div style="font-weight:700; font-size:0.86rem; margin-bottom:8px;">Κατάσταση Αρχείων Έργου (${results.length}):</div>
      ${results.length === 0 ? '<div class="empty-state" style="padding:12px;">Δεν υπάρχουν αρχεία (Σχέδια / ΥΔΕ / Φωτό) σε αυτό το έργο.</div>' : `
        <div class="check-list" style="max-height:220px; overflow-y:auto; margin-bottom:14px;">
          ${results.map((r, idx) => {
            const badge = r.status === 'ok_local'
              ? '<span class="pill pill-green" style="font-size:0.72rem;">✓ OK Τοπικά</span>'
              : r.status === 'missing_local'
                ? '<span class="pill pill-rose" style="font-size:0.72rem;">⚠️ Λείπει τοπικά</span>'
                : r.status === 'cloud_only'
                  ? '<span class="pill pill-blue" style="font-size:0.72rem;">☁️ OneDrive Link</span>'
                  : '<span class="pill pill-amber" style="font-size:0.72rem;">📁 Μόνο αναφορά φακέλου</span>';
            return `
              <div class="check-item" style="align-items:center; padding:8px 10px;">
                <div class="check-body">
                  <div style="font-weight:600; font-size:0.84rem;">[${r.kind}] ${S.escapeHtml(r.label)}</div>
                  <div class="check-meta">
                    ${badge}
                    ${r.rec.fileName ? `<span>${S.escapeHtml(r.rec.fileName)}</span>` : ''}
                  </div>
                </div>
                ${r.status !== 'ok_local' ? `<button type="button" class="btn btn-outline btn-xs" data-hc-fix="${idx}">Επίλυση</button>` : ''}
              </div>
            `;
          }).join('')}
        </div>
      `}

      <div style="font-weight:700; font-size:0.86rem; margin-bottom:8px;">📜 Ιστορικό Πρότερων Ονομασιών, Διαδρομών &amp; Excel (${combinedHistory.length}):</div>
      ${combinedHistory.length === 0 ? '<div class="empty-state" style="padding:12px;">Δεν έχουν καταγραφεί ακόμα αλλαγές ονομασιών ή διαδρομών.</div>' : `
        <div class="check-list" style="max-height:210px; overflow-y:auto;">
          ${combinedHistory.map((h) => `
            <div class="check-item" style="padding:7px 10px; font-size:0.8rem;">
              <div class="check-body">
                <div><strong>${S.escapeHtml(h.field)}</strong> <span style="color:var(--ink-muted);">(${S.formatDateGR((h.at || '').slice(0, 10))} • ${S.escapeHtml(h.scope)})</span></div>
                <div style="color:var(--ink-secondary); margin-top:2px;">
                  Πριν: <em>${S.escapeHtml(h.oldVal || '—')}</em> → Τώρα: <strong>${S.escapeHtml(h.newVal || '—')}</strong>
                  ${h.note ? ' • ' + S.escapeHtml(h.note) : ''}
                </div>
              </div>
            </div>
          `).join('')}
        </div>
      `}

      <div class="modal-footer">
        <button type="button" class="btn btn-primary" data-close-modal>Κλείσιμο</button>
      </div>
    `, (dialog) => {
      dialog.querySelectorAll('[data-hc-fix]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const r = results[Number(btn.getAttribute('data-hc-fix'))];
          if (r) openFileRecoveryModal(project, r.rec, r.kind, r.accept);
        });
      });
    });
  }

  /* -------------------------------------------------------
     5. Dynamic-Year OneDrive Project Folder Creator (2026, 2027, 2028...)
     Uses File System Access API on desktop Chrome/Edge to create:
     <Root>\<YEAR>\<ProjectName> (+ Ti-Soft, ΥΔΕ, Φωτογραφίες, Προσφορές)
     ------------------------------------------------------- */
  let cachedRootDirHandle = null;

  function openOneDriveFolderModal(project) {
    if (!project) return;
    const st = S.get();
    const yr = S.getProjectYear(project);
    const defaultFolderName = S.sanitizeFolderName(
      project.employer && !project.name.toLowerCase().includes(project.employer.toLowerCase())
        ? `${project.employer} - ${project.name}`
        : project.name
    );
    const currentRoot = st.oneDriveRootPath || S.DEFAULT_ONEDRIVE_ROOT;
    const suggestedPath = S.getSuggestedProjectFolderPath(project);
    const supportsFsApi = typeof window.showDirectoryPicker === 'function';

    window.AppModals.open(`
      <div class="modal-header">
        <div>
          <h2>📁 Φάκελος Έργου OneDrive (${yr}, 2027, 2028…)</h2>
          <div style="font-size:0.78rem; color:var(--ink-muted);">${S.escapeHtml(project.name)}</div>
        </div>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>

      <div class="form-row">
        <label class="form-label" for="od-root-path">Ριζική Διαδρομή Έργων (αποθηκεύεται μόνιμα)</label>
        <input id="od-root-path" class="form-input" style="font-size:0.8rem;" value="${S.escapeHtml(currentRoot)}" />
      </div>

      <div class="form-grid-2">
        <div class="form-row">
          <label class="form-label" for="od-year">Φάκελος Έτους (αυτόματα, και για 2027, 2028…)</label>
          <input id="od-year" type="number" min="2021" max="2099" class="form-input" value="${S.escapeHtml(yr)}" />
        </div>
        <div class="form-row">
          <label class="form-label" for="od-folder-name">Όνομα Φακέλου Έργου</label>
          <input id="od-folder-name" class="form-input" value="${S.escapeHtml(defaultFolderName)}" />
        </div>
      </div>

      <div class="card" style="background:var(--surface-alt); padding:10px 12px; margin-bottom:12px;">
        <div style="font-weight:700; font-size:0.82rem; margin-bottom:6px;">Υποφάκελοι προς αυτόματη δημιουργία:</div>
        <div style="display:flex; flex-wrap:wrap; gap:12px; font-size:0.82rem;">
          <label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer;"><input type="checkbox" data-od-sub="Ti-Soft" checked /> Ti-Soft (Excel/ΥΔΕ)</label>
          <label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer;"><input type="checkbox" data-od-sub="Φωτογραφίες" checked /> Φωτογραφίες</label>
          <label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer;"><input type="checkbox" data-od-sub="Προσφορές-Επιμετρήσεις" checked /> Προσφορές-Επιμετρήσεις</label>
          <label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer;"><input type="checkbox" data-od-sub="Σχέδια-ΥΔΕ" checked /> Σχέδια-ΥΔΕ</label>
        </div>
      </div>

      <div class="card" style="background:#eff6ff; border-color:#bfdbfe; padding:10px 12px; margin-bottom:12px; font-size:0.8rem;">
        <div style="font-weight:700; color:#1e40af; margin-bottom:4px;">Προτεινόμενη Πλήρης Διαδρομή Έργου:</div>
        <div id="od-preview-path" style="word-break:break-all; font-family:monospace; font-size:0.78rem; color:#0f172a;">${S.escapeHtml(suggestedPath)}</div>
        <div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap;">
          <button type="button" id="od-copy-path" class="btn btn-outline btn-xs">📋 Αντιγραφή Path</button>
          <button type="button" id="od-save-path-only" class="btn btn-outline btn-xs">💾 Αποθήκευση Path στο Έργο</button>
        </div>
      </div>

      ${supportsFsApi ? `
        <div style="font-size:0.78rem; color:var(--ink-secondary); margin-bottom:10px;">
          Πατώντας <strong>«📁 Δημιουργία Φακέλου στον Υπολογιστή»</strong>, επιλέγετε 1 φορά τον ριζικό φάκελο <code>1_ΗΛΕΚΤΡΟΛΟΓΙΚΑ ΕΡΓΑ...</code> και η εφαρμογή δημιουργεί αυτόματα τον φάκελο έτους (2026, 2027, 2028…) + τον φάκελο έργου + τους υποφακέλους!
        </div>
      ` : `
        <div style="font-size:0.78rem; color:#92400e; margin-bottom:10px;">
          Σημείωση: Σε κινητό ο browser δεν επιτρέπει άμεση δημιουργία τοπικών φακέλων Windows — αποθηκεύστε το Path για χρήση από PC ή OneDrive.
        </div>
      `}

      <div class="modal-footer" style="justify-content:space-between;">
        <button type="button" class="btn btn-outline" data-close-modal>Κλείσιμο</button>
        ${supportsFsApi ? '<button type="button" id="od-create-real" class="btn btn-emerald">📁 Δημιουργία Φακέλου στον Υπολογιστή</button>' : ''}
      </div>
    `, (dialog) => {
      const rootInp = dialog.querySelector('#od-root-path');
      const yrInp = dialog.querySelector('#od-year');
      const nameInp = dialog.querySelector('#od-folder-name');
      const previewEl = dialog.querySelector('#od-preview-path');

      function computeFullPath() {
        const r = rootInp.value.trim().replace(/[\\/]+$/, '') || S.DEFAULT_ONEDRIVE_ROOT;
        const y = yrInp.value.trim() || String(new Date().getFullYear());
        const fn = S.sanitizeFolderName(nameInp.value);
        return `${r}\\${y}\\${fn}`;
      }

      function refreshPreview() {
        previewEl.textContent = computeFullPath();
      }
      rootInp.addEventListener('input', refreshPreview);
      yrInp.addEventListener('input', refreshPreview);
      nameInp.addEventListener('input', refreshPreview);

      dialog.querySelector('#od-copy-path').addEventListener('click', () => {
        const p = computeFullPath();
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(p).then(() => window.App.toast('Αντιγράφηκε το Path!'));
        } else {
          window.App.toast(p);
        }
      });

      dialog.querySelector('#od-save-path-only').addEventListener('click', () => {
        const nextRoot = rootInp.value.trim() || S.DEFAULT_ONEDRIVE_ROOT;
        const nextPath = computeFullPath();
        if (st.oneDriveRootPath !== nextRoot) {
          S.recordGlobalHistory('Ριζικός Φάκελος OneDrive', st.oneDriveRootPath || '', nextRoot, '');
          st.oneDriveRootPath = nextRoot;
        }
        if (project.oneDriveFolderPath !== nextPath) {
          S.recordHistory(project, 'Φάκελος Έργου OneDrive', project.oneDriveFolderPath || '', nextPath, '');
          project.oneDriveFolderPath = nextPath;
        }
        S.persist();
        window.App.render();
        window.App.toast('Αποθηκεύτηκε το OneDrive Path στο έργο!');
      });

      const createBtn = dialog.querySelector('#od-create-real');
      if (createBtn) {
        createBtn.addEventListener('click', async () => {
          try {
            if (!cachedRootDirHandle) {
              cachedRootDirHandle = await window.showDirectoryPicker({ mode: 'readwrite' });
            }
            const y = yrInp.value.trim() || String(new Date().getFullYear());
            const fn = S.sanitizeFolderName(nameInp.value);
            const yearDir = await cachedRootDirHandle.getDirectoryHandle(y, { create: true });
            const projDir = await yearDir.getDirectoryHandle(fn, { create: true });

            const subs = Array.from(dialog.querySelectorAll('[data-od-sub]:checked'))
              .map((c) => c.getAttribute('data-od-sub'));
            for (const sub of subs) {
              await projDir.getDirectoryHandle(sub, { create: true });
            }

            const nextRoot = rootInp.value.trim() || S.DEFAULT_ONEDRIVE_ROOT;
            const nextPath = computeFullPath();
            st.oneDriveRootPath = nextRoot;
            S.recordHistory(project, 'Δημιουργία Φακέλου OneDrive', project.oneDriveFolderPath || '', nextPath, `Υποφάκελοι: ${subs.join(', ')}`);
            project.oneDriveFolderPath = nextPath;
            S.persist();
            window.AppModals.close();
            window.App.render();
            window.App.toast(`Δημιουργήθηκε ο φάκελος ${y}\\${fn} (+${subs.length} υποφάκελοι)!`);
          } catch (err) {
            if (err && err.name === 'AbortError') return;
            cachedRootDirHandle = null;
            console.error(err);
            window.App.toast('Δεν ολοκληρώθηκε η δημιουργία φακέλου: ' + (err.message || ''));
          }
        });
      }
    });
  }

  return {
    openQuickJobModal,
    openCloseoutModal,
    openFileRecoveryModal,
    openHealthCheckModal,
    openOneDriveFolderModal
  };
})();
