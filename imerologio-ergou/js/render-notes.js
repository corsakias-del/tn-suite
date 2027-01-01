/* =========================================================
   Tab 2: Σημειώσεις, Υπενθυμίσεις, Next Time & Φωτογραφίες
   - Every item is numbered (#1, #2...) with completion checkbox
   - Any unchecked item turns ON the header lamp (λαμπάκι)
   ========================================================= */

window.RenderNotes = (function () {
  const S = window.AppState;
  let selectedSubUnitFilter = 'all'; // 'all' | '__general__' | subUnitId

  function buildSubUnitSelectHtml(subUnits, selectId, defaultVal) {
    if (!subUnits || subUnits.length === 0) return '';
    return `
      <select id="${selectId}" class="form-select" style="width:auto; min-width:170px; font-size:0.84rem; font-weight:600;" title="Master / Εργολάβος ή Ιδιοκτήτης / Τμήμα">
        <option value="">👑 Master / Εργολάβος</option>
        ${subUnits.map((u) => `
          <option value="${u.id}" ${defaultVal === u.id ? 'selected' : ''}>
            👤 ${S.escapeHtml(u.label)}${u.ownerName ? ' — ' + S.escapeHtml(u.ownerName) : ''}
          </option>
        `).join('')}
      </select>
    `;
  }

  function matchesFilter(item) {
    if (selectedSubUnitFilter === 'all') return true;
    if (selectedSubUnitFilter === '__general__') return !item.subUnitId;
    return item.subUnitId === selectedSubUnitFilter;
  }

  function renderNumberedList(project, items, emptyText) {
    if (!items.length) {
      return `<div class="empty-state" style="padding:14px;">${emptyText}</div>`;
    }
    return `
      <div class="check-list">
        ${items.map((item, idx) => {
          const suLabel = S.getSubUnitLabel(project, item.subUnitId);
          return `
            <div class="check-item ${item.done ? 'is-done' : ''}">
              <span class="item-num">#${idx + 1}</span>
              <div class="check-body">
                <div class="check-text">${S.escapeHtml(item.text).replace(/\n/g, '<br/>')}</div>
                <div class="check-meta">
                  <span>${S.formatDateGR(item.createdAt ? item.createdAt.slice(0, 10) : '')}</span>
                  ${item.dueDate ? `<span class="pill pill-amber" style="padding:1px 7px; font-size:0.72rem;">📅 ${S.formatDateGR(item.dueDate)}</span>` : ''}
                  ${suLabel
                    ? `<span class="pill pill-violet" style="padding:1px 7px; font-size:0.72rem;">👤 ${S.escapeHtml(suLabel)}</span>`
                    : ((project.subUnits && project.subUnits.length > 0) ? '<span class="pill pill-amber" style="padding:1px 7px; font-size:0.72rem;">👑 Master / Εργολάβος</span>' : '')}
                </div>
              </div>
              <div class="check-box-wrap">
                <input type="checkbox" class="check-toggle" data-toggle-note="${item.id}" ${item.done ? 'checked' : ''} title="Ολοκλήρωση" />
                <button type="button" class="btn btn-danger-soft btn-xs" data-del-note="${item.id}" title="Διαγραφή">✕</button>
              </div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  }

  function render(container, project) {
    const subUnits = project.subUnits || [];
    if (selectedSubUnitFilter !== 'all' && selectedSubUnitFilter !== '__general__' && !subUnits.some((u) => u.id === selectedSubUnitFilter)) {
      selectedSubUnitFilter = 'all';
    }
    const defaultFormSubUnit = (selectedSubUnitFilter !== 'all' && selectedSubUnitFilter !== '__general__') ? selectedSubUnitFilter : '';

    const allNotes = (project.notes || []).filter(matchesFilter);
    const nextTimeItems = allNotes.filter((n) => n.type === 'next_time');
    const reminderItems = allNotes.filter((n) => n.type === 'reminder');
    const freeNoteItems = allNotes.filter((n) => n.type === 'note');
    const photos = (project.photos || []).filter(matchesFilter);
    const pendingTotal = S.getProjectPendingCount(project);

    container.innerHTML = `
      <!-- Summary strip + SubUnit Filter -->
      <div class="card" style="padding:12px 16px;">
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;">
          <div>
            <strong>Εκκρεμότητες Έργου:</strong>
            ${pendingTotal > 0
              ? `<span class="pill pill-amber" style="margin-left:6px;">${pendingTotal} ανολοκλήρωτα (λαμπάκι αναμμένο)</span>`
              : `<span class="pill pill-green" style="margin-left:6px;">Όλα ολοκληρωμένα ✓</span>`}
          </div>
          <button type="button" id="notes-open-subunits" class="btn btn-outline btn-xs">
            👥 Ιδιοκτήτες / Τμήματα (${subUnits.length})
          </button>
        </div>

        ${subUnits.length > 0 ? `
          <div style="margin-top:10px; padding-top:10px; border-top:1px solid var(--border); display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
            <span style="font-size:0.78rem; color:var(--ink-muted); font-weight:600;">Φίλτρο Τμήματος:</span>
            <button type="button" class="btn btn-xs ${selectedSubUnitFilter === 'all' ? 'btn-primary' : 'btn-outline'}" data-notes-su-filter="all">Όλα</button>
            <button type="button" class="btn btn-xs ${selectedSubUnitFilter === '__general__' ? 'btn-amber' : 'btn-outline'}" data-notes-su-filter="__general__">👑 Master / Εργολάβος</button>
            ${subUnits.map((u) => `
              <button type="button" class="btn btn-xs ${selectedSubUnitFilter === u.id ? 'btn-primary' : 'btn-outline'}" data-notes-su-filter="${u.id}">
                👤 ${S.escapeHtml(u.label)}${u.ownerName ? ' (' + S.escapeHtml(u.ownerName) + ')' : ''}
              </button>
            `).join('')}
          </div>
        ` : ''}
      </div>

      <!-- 1. NEXT TIME Highlighted Box -->
      <section class="card card-highlight-amber">
        <div class="card-header">
          <div>
            <h2 class="card-title">⏭️ Next Time (Την Επόμενη Φορά)</h2>
            <p class="card-subtitle">Υλικά που πρέπει να φέρετε, εκκρεμότητες για την επόμενη επίσκεψη</p>
          </div>
          <span class="pill pill-amber">${nextTimeItems.filter((i) => !i.done).length} / ${nextTimeItems.length}</span>
        </div>

        <form id="form-next-time" style="display:flex; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
          <input id="input-next-time" class="form-input" style="flex:1; min-width:200px;" placeholder="π.χ. Φέρε 20μ καλώδιο 3x2.5 και 4 κουτιά διακλάδωσης..." required />
          ${buildSubUnitSelectHtml(subUnits, 'su-next-time', defaultFormSubUnit)}
          <button type="submit" class="btn btn-amber">+ Προσθήκη</button>
        </form>

        ${renderNumberedList(project, nextTimeItems, 'Δεν υπάρχουν καταχωρήσεις Next Time.')}
      </section>

      <div class="grid-2">
        <!-- 2. Υπενθύμιση Εργασίας -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">🔔 Υπενθυμίσεις Εργασίας</h2>
              <p class="card-subtitle">Εργασίες με προαιρετική ημερομηνία στόχο</p>
            </div>
            <span class="pill pill-blue">${reminderItems.filter((i) => !i.done).length} / ${reminderItems.length}</span>
          </div>

          <form id="form-reminder" style="margin-bottom:12px;">
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <input id="input-reminder-text" class="form-input" style="flex:1; min-width:170px;" placeholder="π.χ. Έλεγχος γείωσης πριν το σοβάτισμα" required />
              <input id="input-reminder-date" type="date" class="form-input" style="width:148px;" />
              ${buildSubUnitSelectHtml(subUnits, 'su-reminder', defaultFormSubUnit)}
              <button type="submit" class="btn btn-primary btn-sm">+ Προσθήκη</button>
            </div>
          </form>

          ${renderNumberedList(project, reminderItems, 'Δεν υπάρχουν υπενθυμίσεις εργασίας.')}
        </section>

        <!-- 3. Εισαγωγή Σημείωσης (Ελεύθερο Κείμενο) -->
        <section class="card">
          <div class="card-header">
            <div>
              <h2 class="card-title">📝 Σημειώσεις (Ελεύθερο Κείμενο)</h2>
              <p class="card-subtitle">Παρατηρήσεις, συνεννοήσεις, λεπτομέρειες έργου</p>
            </div>
            <span class="pill pill-slate">${freeNoteItems.filter((i) => !i.done).length} / ${freeNoteItems.length}</span>
          </div>

          <form id="form-free-note" style="margin-bottom:12px;">
            <textarea id="input-free-note" class="form-textarea" placeholder="Γράψτε ελεύθερα τη σημείωσή σας..." required></textarea>
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-top:8px; flex-wrap:wrap;">
              <div>${buildSubUnitSelectHtml(subUnits, 'su-free-note', defaultFormSubUnit)}</div>
              <button type="submit" class="btn btn-primary btn-sm">+ Αποθήκευση Σημείωσης</button>
            </div>
          </form>

          ${renderNumberedList(project, freeNoteItems, 'Δεν έχουν καταχωρηθεί σημειώσεις.')}
        </section>
      </div>

      <!-- 4. Φωτογραφίες — 3 Επίπεδα (Κεντρικό OneDrive Album + Γρήγορες Φωτό + Φάκελος Κινητού) -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">📷 Φωτογραφίες Έργου (${photos.length})</h2>
            <p class="card-subtitle">3 επίπεδα: (1) Κεντρικό OneDrive/Cloud Album, (2) Γρήγορες φωτό σημειώσεων, (3) Παραπομπή φακέλου κινητού</p>
          </div>
        </div>

        <!-- Level 1: Project-wide OneDrive / Google Photos Album Link -->
        <div class="card" style="background:#eff6ff; border-color:#bfdbfe; padding:10px 12px; margin-bottom:12px;">
          <div style="font-weight:700; font-size:0.83rem; color:#1e40af; margin-bottom:6px;">
            ☁️ Επίπεδο 1: Κεντρικός Φάκελος Φωτογραφιών Έργου (OneDrive / Google Photos)
          </div>
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <input id="prj-album-url" type="url" class="form-input" style="flex:1; min-width:200px;" placeholder="Κολλήστε 1 φορά το link του φακέλου OneDrive του έργου..." value="${S.escapeHtml(project.photoAlbumUrl || '')}" />
            <button type="button" id="btn-save-album-url" class="btn btn-primary btn-sm">Αποθήκευση Link</button>
            ${project.photoAlbumUrl ? `<a href="${S.escapeHtml(project.photoAlbumUrl)}" target="_blank" rel="noopener" class="btn btn-emerald btn-sm">☁️ Άνοιγμα Album</a>` : ''}
          </div>
        </div>

        <form id="form-photo" class="card" style="background:var(--surface-alt); padding:12px; margin-bottom:14px;">
          <div style="font-weight:700; font-size:0.83rem; margin-bottom:8px;">📸 Επίπεδο 2 &amp; 3: Γρήγορη Φωτογραφία Σημείωσης ή Παραπομπή Φακέλου</div>
          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="photo-caption">Περιγραφή / Τίτλος *</label>
              <input id="photo-caption" class="form-input" required placeholder="π.χ. Κουτί διακλάδωσης σαλονιού πριν κλείσει" />
            </div>
            <div class="form-row">
              <label class="form-label" for="photo-file">Επιλογή Φωτογραφίας (από συσκευή)</label>
              <input id="photo-file" type="file" accept="image/*" class="form-input" style="padding:6px;" />
            </div>
          </div>

          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="photo-online-url">Online Σύνδεσμος (συγκεκριμένης φωτό/album)</label>
              <input id="photo-online-url" type="url" class="form-input" placeholder="https://1drv.ms/... ή Google Photos" />
            </div>
            <div class="form-row">
              <label class="form-label" for="photo-folder-ref">Παραπομπή σε Φάκελο Κινητού (Επίπεδο 3)</label>
              <input id="photo-folder-ref" class="form-input" placeholder="π.χ. DCIM / Έργα / Παπαδόπουλος" />
            </div>
          </div>

          ${subUnits.length > 0 ? `
            <div class="form-row">
              <label class="form-label" for="su-photo">Master / Εργολάβος ή Ιδιοκτήτης / Τμήμα</label>
              ${buildSubUnitSelectHtml(subUnits, 'su-photo', defaultFormSubUnit)}
            </div>
          ` : ''}

          <div style="display:flex; flex-direction:column; gap:6px; margin-bottom:10px; font-size:0.82rem; font-weight:600;">
            <label style="display:flex; align-items:center; gap:7px; cursor:pointer;">
              <input id="photo-is-task" type="checkbox" checked />
              Να μετράει ως εκκρεμότητα (ανάβει το λαμπάκι μέχρι να τικαριστεί)
            </label>
            <label style="display:flex; align-items:center; gap:7px; cursor:pointer; color:var(--ink-secondary);">
              <input id="photo-compress-preview" type="checkbox" checked />
              Ελαφρύ εσωτερικό αντίγραφο προεπισκόπησης (~150 KB) — η αρχική φωτό της κάμερας ΔΕΝ αλλοιώνεται ποτέ!
            </label>
          </div>

          <div style="display:flex; justify-content:flex-end;">
            <button type="submit" class="btn btn-primary btn-sm">+ Προσθήκη Φωτογραφίας / Παραπομπής</button>
          </div>
        </form>

        ${photos.length === 0 ? `
          <div class="empty-state" style="padding:18px;">
            Δεν υπάρχουν φωτογραφίες ή παραπομπές φακέλων ακόμα.
          </div>
        ` : `
          <div class="photo-grid">
            ${photos.map((ph, idx) => {
              const suLabel = S.getSubUnitLabel(project, ph.subUnitId);
              return `
                <div class="photo-card ${ph.done ? 'is-done' : ''}">
                  ${ph.hasLocalBlob
                    ? `<div style="position:relative; cursor:zoom-in;" data-open-photo="${ph.id}" title="Πάτησε για πλήρη προβολή">
                        <img class="photo-thumb" data-photo-blob="${ph.id}" alt="${S.escapeHtml(ph.caption)}" style="cursor:zoom-in;" />
                        <span style="position:absolute; right:8px; bottom:8px; background:rgba(15,23,42,0.78); color:#fff; font-size:0.7rem; font-weight:700; padding:3px 7px; border-radius:999px; pointer-events:none;">🔍 Πλήρης εικόνα</span>
                      </div>`
                    : `<div class="photo-thumb-placeholder"><span>📷</span><span>${ph.onlineUrl ? 'Online Σύνδεσμος' : 'Παραπομπή Φακέλου'}</span></div>`}
                  <div class="photo-card-body">
                    <div style="display:flex; align-items:flex-start; justify-content:space-between; gap:6px;">
                      <span class="item-num">#${idx + 1}</span>
                      <div style="flex:1; font-weight:600; font-size:0.88rem; ${ph.done ? 'text-decoration:line-through; color:var(--ink-muted);' : ''}">
                        ${S.escapeHtml(ph.caption)}
                      </div>
                      <input type="checkbox" class="check-toggle" data-toggle-photo="${ph.id}" ${ph.done ? 'checked' : ''} title="Ολοκλήρωση" />
                    </div>

                    ${suLabel ? `<span class="pill pill-violet" style="align-self:flex-start; font-size:0.72rem;">👤 ${S.escapeHtml(suLabel)}</span>` : ''}

                    ${ph.onlineUrl ? `
                      <a href="${S.escapeHtml(ph.onlineUrl)}" target="_blank" rel="noopener" class="btn btn-outline btn-xs" style="justify-content:flex-start; overflow:hidden; text-overflow:ellipsis;">
                        ☁️ Άνοιγμα Online
                      </a>
                    ` : ''}

                    ${ph.mobileFolderRef ? `
                      <div style="font-size:0.76rem; background:var(--surface-alt); border:1px solid var(--border); border-radius:6px; padding:5px 8px; display:flex; align-items:center; justify-content:space-between; gap:6px;">
                        <span style="word-break:break-all;">📁 <strong>Φάκελος:</strong> ${S.escapeHtml(ph.mobileFolderRef)}</span>
                        <button type="button" class="btn btn-outline btn-xs" data-copy-folder="${S.escapeHtml(ph.mobileFolderRef)}" title="Αντιγραφή ονόματος φακέλου">📋</button>
                      </div>
                    ` : ''}

                    <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto; padding-top:4px; font-size:0.74rem; color:var(--ink-muted);">
                      <span>${S.formatDateGR(ph.createdAt ? ph.createdAt.slice(0, 10) : '')}</span>
                      <button type="button" class="btn btn-danger-soft btn-xs" data-del-photo="${ph.id}">Διαγραφή</button>
                    </div>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </section>
    `;

    // Bind SubUnit Manager & Filter
    container.querySelector('#notes-open-subunits').addEventListener('click', () => {
      window.AppModals.openSubUnitsModal(project);
    });
    container.querySelectorAll('[data-notes-su-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedSubUnitFilter = btn.getAttribute('data-notes-su-filter');
        window.App.render();
      });
    });

    // Hydrate local photo thumbnails from IndexedDB + click to open full uncropped lightbox
    function openPhotoLightbox(dataUrl, caption, dateStr) {
      let lb = document.getElementById('note-photo-lightbox');
      if (lb) lb.remove();
      lb = document.createElement('div');
      lb.id = 'note-photo-lightbox';
      lb.style.cssText = 'position:fixed; inset:0; z-index:9999; background:rgba(2,6,23,0.92); display:flex; flex-direction:column; align-items:center; justify-content:center; padding:14px; gap:10px;';
      lb.innerHTML = `
        <div style="width:100%; max-width:960px; display:flex; justify-content:space-between; align-items:center; gap:10px; color:#f8fafc;">
          <div style="font-weight:700; font-size:0.95rem; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${S.escapeHtml(caption || 'Φωτογραφία')}${dateStr ? ' <span style="font-weight:400; color:#94a3b8; font-size:0.8rem;">· ' + S.escapeHtml(dateStr) + '</span>' : ''}</div>
          <button type="button" id="np-lb-close" style="border:none; background:#334155; color:#fff; border-radius:8px; padding:7px 14px; font-weight:700; cursor:pointer; flex-shrink:0;">✕ Κλείσιμο</button>
        </div>
        <img src="${dataUrl}" alt="${S.escapeHtml(caption || '')}" style="max-width:96vw; max-height:82vh; width:auto; height:auto; object-fit:contain; border-radius:10px; box-shadow:0 16px 40px rgba(0,0,0,0.6);" />
      `;
      lb.addEventListener('click', (ev) => {
        if (ev.target === lb || ev.target.id === 'np-lb-close') lb.remove();
      });
      document.body.appendChild(lb);
    }

    container.querySelectorAll('[data-photo-blob]').forEach((imgEl) => {
      const id = imgEl.getAttribute('data-photo-blob');
      window.AppStorage.getPhotoBlob(id).then((dataUrl) => {
        if (dataUrl) {
          imgEl.src = dataUrl;
          imgEl.dataset.loadedUrl = dataUrl;
        }
      });
    });

    container.querySelectorAll('[data-open-photo]').forEach((wrapEl) => {
      wrapEl.addEventListener('click', () => {
        const id = wrapEl.getAttribute('data-open-photo');
        const ph = (project.photos || []).find((p) => p.id === id);
        const imgEl = wrapEl.querySelector('[data-photo-blob]');
        const existingUrl = imgEl && (imgEl.dataset.loadedUrl || imgEl.src);
        const dtStr = ph && ph.createdAt ? S.formatDateGR(ph.createdAt.slice(0, 10)) : '';
        if (existingUrl) {
          openPhotoLightbox(existingUrl, ph ? ph.caption : '', dtStr);
        } else {
          window.AppStorage.getPhotoBlob(id).then((dataUrl) => {
            if (dataUrl) openPhotoLightbox(dataUrl, ph ? ph.caption : '', dtStr);
            else window.App.toast('Η φωτογραφία δεν βρέθηκε τοπικά σε αυτή τη συσκευή.');
          });
        }
      });
    });

    // Helper to add a note/reminder/next_time item
    function addNoteItem(type, text, dueDate, subUnitId) {
      if (!project.notes) project.notes = [];
      project.notes.push({
        id: S.uid('nt'),
        type,
        text: text.trim(),
        dueDate: dueDate || '',
        subUnitId: subUnitId || '',
        done: false,
        createdAt: new Date().toISOString()
      });
      S.persist();
      window.App.render();
    }

    container.querySelector('#form-next-time').addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = container.querySelector('#input-next-time');
      const suEl = container.querySelector('#su-next-time');
      if (!inp.value.trim()) return;
      addNoteItem('next_time', inp.value, '', suEl ? suEl.value : '');
      window.App.toast('Προστέθηκε στο Next Time');
    });

    container.querySelector('#form-reminder').addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = container.querySelector('#input-reminder-text');
      const dt = container.querySelector('#input-reminder-date').value;
      const suEl = container.querySelector('#su-reminder');
      if (!inp.value.trim()) return;
      addNoteItem('reminder', inp.value, dt, suEl ? suEl.value : '');
      window.App.toast('Προστέθηκε υπενθύμιση εργασίας');
    });

    container.querySelector('#form-free-note').addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = container.querySelector('#input-free-note');
      const suEl = container.querySelector('#su-free-note');
      if (!inp.value.trim()) return;
      addNoteItem('note', inp.value, '', suEl ? suEl.value : '');
      window.App.toast('Η σημείωση αποθηκεύτηκε');
    });

    // Toggle note done
    container.querySelectorAll('[data-toggle-note]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const id = chk.getAttribute('data-toggle-note');
        const item = (project.notes || []).find((n) => n.id === id);
        if (!item) return;
        item.done = chk.checked;
        item.updatedAt = new Date().toISOString();
        project.updatedAt = item.updatedAt;
        S.persist();
        window.App.render();
      });
    });

    // Delete note (with tombstone so Cloud Sync NEVER resurrects deleted notes!)
    container.querySelectorAll('[data-del-note]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-note');
        project.notes = (project.notes || []).filter((n) => n.id !== id);
        S.markDeleted(id, project);
        S.persist();
        window.App.render();
      });
    });

    // Level 1: Save Project-wide OneDrive Album URL
    container.querySelector('#btn-save-album-url').addEventListener('click', () => {
      const nextUrl = container.querySelector('#prj-album-url').value.trim();
      const prevUrl = project.photoAlbumUrl || '';
      if (nextUrl !== prevUrl) {
        S.recordHistory(project, 'Κεντρικός Φάκελος Φωτογραφιών', prevUrl, nextUrl, '');
        project.photoAlbumUrl = nextUrl;
        S.persist();
        window.App.render();
        window.App.toast('Ο σύνδεσμος OneDrive Album αποθηκεύτηκε');
      }
    });

    // Level 3: Copy mobile folder reference to clipboard
    container.querySelectorAll('[data-copy-folder]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const txt = btn.getAttribute('data-copy-folder');
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(txt).then(() => window.App.toast('Αντιγράφηκε: ' + txt));
        } else {
          window.App.toast('Φάκελος: ' + txt);
        }
      });
    });

    // Helper: create lightweight preview copy ONLY when checkbox checked (original file untouched!)
    function compressPreviewDataUrl(rawDataUrl) {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          const maxDim = 1280;
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          const ctx = c.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          try { resolve(c.toDataURL('image/jpeg', 0.78)); }
          catch (e) { resolve(rawDataUrl); }
        };
        img.onerror = () => resolve(rawDataUrl);
        img.src = rawDataUrl;
      });
    }

    // Add Photo
    container.querySelector('#form-photo').addEventListener('submit', async (e) => {
      e.preventDefault();
      const caption = container.querySelector('#photo-caption').value.trim();
      const onlineUrl = container.querySelector('#photo-online-url').value.trim();
      const mobileFolderRef = container.querySelector('#photo-folder-ref').value.trim();
      const isTask = container.querySelector('#photo-is-task').checked;
      const compressPreview = container.querySelector('#photo-compress-preview').checked;
      const suEl = container.querySelector('#su-photo');
      const fileInput = container.querySelector('#photo-file');
      const file = fileInput.files && fileInput.files[0];

      if (!caption) return;

      const photoId = S.uid('ph');
      let hasLocalBlob = false;

      if (file) {
        let dataUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        });
        if (dataUrl && compressPreview) {
          dataUrl = await compressPreviewDataUrl(dataUrl);
        }
        if (dataUrl) {
          hasLocalBlob = await window.AppStorage.savePhotoBlob(photoId, dataUrl);
        }
      }

      if (!project.photos) project.photos = [];
      project.photos.push({
        id: photoId,
        caption,
        onlineUrl,
        mobileFolderRef,
        subUnitId: suEl ? suEl.value : '',
        hasLocalBlob,
        isTask,
        done: !isTask,
        createdAt: new Date().toISOString()
      });

      S.persist();
      window.App.render();
      window.App.toast('Η φωτογραφία / παραπομπή αποθηκεύτηκε');
    });

    // Toggle photo done
    container.querySelectorAll('[data-toggle-photo]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const id = chk.getAttribute('data-toggle-photo');
        const ph = (project.photos || []).find((p) => p.id === id);
        if (!ph) return;
        ph.done = chk.checked;
        ph.updatedAt = new Date().toISOString();
        project.updatedAt = ph.updatedAt;
        S.persist();
        window.App.render();
      });
    });

    // Delete photo (with tombstone so Cloud Sync never resurrects it)
    container.querySelectorAll('[data-del-photo]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-del-photo');
        project.photos = (project.photos || []).filter((p) => p.id !== id);
        S.markDeleted(id, project);
        window.AppStorage.deletePhotoBlob(id);
        S.persist();
        window.App.render();
      });
    });
  }

  return { render };
})();
