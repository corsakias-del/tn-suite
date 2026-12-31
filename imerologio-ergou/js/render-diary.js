/* =========================================================
   Tab 1: Ημερολόγιο (Default Tab)
   - Quick work-task tap buttons -> auto-logged to active date
   - Helper tap buttons -> auto-logged to active date
   - Button opening Amount Entry Card
   - STRICT RULE: No monetary amounts displayed in Diary!
   ========================================================= */

window.RenderDiary = (function () {
  const S = window.AppState;

  function shiftDate(iso, deltaDays) {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + deltaDays);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function ensureDay(project, dateKey) {
    if (!project.diaryDays) project.diaryDays = {};
    if (!project.diaryDays[dateKey]) {
      project.diaryDays[dateKey] = { tasks: [], helpers: [], taskOps: {}, helperOps: {}, updatedAt: Date.now() };
    } else {
      if (!project.diaryDays[dateKey].taskOps) project.diaryDays[dateKey].taskOps = {};
      if (!project.diaryDays[dateKey].helperOps) project.diaryDays[dateKey].helperOps = {};
      project.diaryDays[dateKey].updatedAt = Date.now();
    }
    project.updatedAt = new Date().toISOString();
    // If this date was previously deleted, remove its tombstone (both deletedIds & deletedAtMap!) so the re-logged day syncs cleanly
    const st = S.get();
    const tomb = `diary:${project.id}:${dateKey}`;
    if (st && Array.isArray(st.deletedIds)) {
      const idx = st.deletedIds.indexOf(tomb);
      if (idx >= 0) st.deletedIds.splice(idx, 1);
    }
    if (st && st.deletedAtMap && typeof st.deletedAtMap === 'object' && tomb in st.deletedAtMap) {
      delete st.deletedAtMap[tomb];
    }
    return project.diaryDays[dateKey];
  }

  function touchDay(project, dateKey) {
    const d = project.diaryDays && project.diaryDays[dateKey];
    if (d) d.updatedAt = Date.now();
    project.updatedAt = new Date().toISOString();
  }

  function recordTaskOp(day, label, opState) {
    if (!day || !label) return;
    if (!day.taskOps) day.taskOps = {};
    day.taskOps[label] = { state: opState, at: Date.now() };
    day.updatedAt = Date.now();
  }

  function recordHelperOp(day, helperId, opState, entry) {
    if (!day || !helperId) return;
    if (!day.helperOps) day.helperOps = {};
    day.helperOps[helperId] = { state: opState, entry: opState === 'on' ? entry : null, at: Date.now() };
    day.updatedAt = Date.now();
  }

  function markDiaryDeleted(project, dateKey) {
    const st = S.get();
    if (!st) return;
    if (!Array.isArray(st.deletedIds)) st.deletedIds = [];
    if (!st.deletedAtMap || typeof st.deletedAtMap !== 'object') st.deletedAtMap = {};
    const tomb = `diary:${project.id}:${dateKey}`;
    if (!st.deletedIds.includes(tomb)) st.deletedIds.push(tomb);
    st.deletedAtMap[tomb] = Date.now();
  }

  function cleanupEmptyDay(project, dateKey) {
    const d = project.diaryDays && project.diaryDays[dateKey];
    if (d && !d.logged && (!d.tasks || d.tasks.length === 0) && (!d.helpers || d.helpers.length === 0)) {
      delete project.diaryDays[dateKey];
      markDiaryDeleted(project, dateKey);
    }
  }

  function deleteDiaryDay(project, dateKey) {
    if (project.diaryDays && project.diaryDays[dateKey]) {
      const prevHelpers = Array.isArray(project.diaryDays[dateKey].helpers) ? project.diaryDays[dateKey].helpers.slice() : [];
      if (window.TNSync && typeof window.TNSync.syncDailyHelperToVisionBoard === 'function') {
        prevHelpers.forEach((h) => window.TNSync.syncDailyHelperToVisionBoard(project, dateKey, h, true));
      }
      delete project.diaryDays[dateKey];
    }
    markDiaryDeleted(project, dateKey);
    project.updatedAt = new Date().toISOString();
    S.persist();
    window.App.render();
    window.App.toast(`Διαγράφηκε η ημέρα εργασίας (${S.formatDateGR(dateKey)})`);
  }

  function render(container, project) {
    const st = S.get();
    const activeDate = st.selectedDate || S.todayISO();
    const isToday = activeDate === S.todayISO();
    const dayData = (project.diaryDays && project.diaryDays[activeDate]) || { tasks: [], helpers: [] };
    const workButtons = st.workButtons || [];
    const helpers = st.helpers || [];

    const allDates = Object.keys(project.diaryDays || {})
      .filter((k) => {
        const d = project.diaryDays[k];
        return d && (d.logged || (d.tasks && d.tasks.length > 0) || (d.helpers && d.helpers.length > 0));
      })
      .sort((a, b) => b.localeCompare(a));

    container.innerHTML = `
      <!-- Date Selection Strip -->
      <div class="date-strip">
        <div>
          <div class="date-label-pretty">
            ${S.formatDatePrettyGR(activeDate)}
            ${isToday ? '<span class="pill pill-amber" style="margin-left:6px;">Σήμερα</span>' : ''}
          </div>
          <div style="font-size:0.78rem; color:var(--ink-muted);">
            Ό,τι πατάτε περνάει αυτόματα στη συγκεκριμένη ημερομηνία
          </div>
        </div>
        <div class="date-controls">
          <button type="button" class="btn btn-outline btn-sm" id="diary-prev-day" title="Προηγούμενη ημέρα">◀</button>
          <input type="date" id="diary-date-input" class="date-input" value="${S.escapeHtml(activeDate)}" />
          <button type="button" class="btn btn-outline btn-sm" id="diary-next-day" title="Επόμενη ημέρα">▶</button>
          ${!isToday ? '<button type="button" class="btn btn-primary btn-sm" id="diary-today-btn">Σήμερα</button>' : ''}
          ${(dayData.logged || dayData.tasks.length > 0 || (dayData.helpers && dayData.helpers.length > 0))
            ? `<button type="button" class="btn btn-danger-soft btn-sm" id="diary-delete-active-day" title="Οριστική διαγραφή αυτής της ημέρας εργασίας">🗑️ Διαγραφή Ημέρας</button>`
            : ''}
        </div>
      </div>

      <!-- Quick Amount Entry Card Trigger -->
      <div class="amount-cta-bar">
        <div>
          <strong style="font-size:0.96rem;">Καταχώρηση Ποσού (Έσοδο / Έξοδο)</strong>
          <p>Ανοίγει κάρτα με τρέχουσα ημερομηνία, κατηγορίες &amp; επιβεβαίωση — χωρίς εμφάνιση ποσών στο ημερολόγιο.</p>
        </div>
        <button type="button" id="diary-open-amount" class="btn btn-amber btn-lg">
          + Εισαγωγή Ποσού
        </button>
      </div>

      <!-- Quick Work Buttons (Multi-select) -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">
              Εργασίες Ημέρας
              ${dayData.tasks.length > 0 ? `<span class="pill pill-blue">${dayData.tasks.length} επιλεγμένες</span>` : ''}
            </h2>
            <p class="card-subtitle">Πολλαπλή επιλογή — πατήστε όσες εργασίες έγιναν στις ${S.formatDateGR(activeDate)} (περνάνε αυτόματα)</p>
          </div>
          <div style="display:flex; gap:6px; align-items:center;">
            ${dayData.tasks.length > 0 ? '<button type="button" id="diary-clear-day-tasks" class="btn btn-danger-soft btn-xs" title="Καθαρισμός επιλογών ημέρας">Καθαρισμός</button>' : ''}
            <button type="button" id="diary-edit-work-btns" class="btn btn-outline btn-xs">✎ Λίστα Κουμπιών</button>
          </div>
        </div>

        <div class="tap-grid" id="work-buttons-grid">
          ${workButtons.map((label) => {
            const active = dayData.tasks.includes(label);
            return `
              <button type="button" class="tap-chip ${active ? 'is-selected' : ''}" data-work-label="${S.escapeHtml(label)}">
                <span>${active ? '✓' : '+'}</span>
                <span>${S.escapeHtml(label)}</span>
              </button>
            `;
          }).join('')}
        </div>

        <form id="custom-work-form" style="display:flex; gap:8px; margin-top:12px;">
          <input id="custom-work-input" class="form-input" placeholder="Άλλη εργασία εκτός λίστας (προαιρετικό)..." />
          <button type="submit" class="btn btn-outline btn-sm">+ Προσθήκη</button>
        </form>
      </section>

      <!-- Helpers Section on Tab 1 -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Βοηθός / Παρουσίες Ημέρας</h2>
            <p class="card-subtitle">Επιλέξτε βοηθό με το όνομά του — καταχωρείται αυτόματα η παρουσία &amp; το ημερομίσθιο στην Ανάλυση</p>
          </div>
          <button type="button" id="diary-manage-helpers" class="btn btn-outline btn-xs">👷 Λίστα Βοηθών</button>
        </div>

        ${helpers.length === 0 ? `
          <div class="empty-state" style="padding:14px;">
            Δεν υπάρχουν καταχωρημένοι βοηθοί.
            <button type="button" id="diary-add-first-helper" class="btn btn-emerald btn-sm" style="margin-left:8px;">+ Προσθήκη Βοηθού</button>
          </div>
        ` : `
          <div class="tap-grid">
            ${helpers.map((h) => {
              const logged = (dayData.helpers || []).find((entry) => entry.helperId === h.id);
              const halfLabel = logged && logged.factor === 0.5 ? ' (½ μέρα)' : '';
              return `
                <button type="button" class="tap-chip helper-chip ${logged ? 'is-selected' : ''}" data-helper-id="${h.id}">
                  <span>${logged ? '✓' : '👷'}</span>
                  <span>${S.escapeHtml(h.name)}${halfLabel}</span>
                </button>
              `;
            }).join('')}
          </div>
        `}

        ${(dayData.helpers || []).length > 0 ? `
          <div style="margin-top:12px; padding-top:10px; border-top:1px solid var(--border); display:flex; flex-wrap:wrap; gap:8px; align-items:center;">
            <span style="font-size:0.78rem; color:var(--ink-muted); font-weight:600;">Διάρκεια παρουσίας (${S.formatDateGR(activeDate)}):</span>
            ${dayData.helpers.map((entry) => `
              <span class="pill pill-green" style="gap:6px;">
                ${S.escapeHtml(entry.helperName)}
                <button type="button" class="btn btn-xs" style="padding:2px 6px; background:rgba(255,255,255,0.65); color:#065f46;" data-toggle-half="${entry.helperId}" title="Εναλλαγή Ολόκληρη / Μισή μέρα">
                  ${entry.factor === 0.5 ? '½ μέρα' : '1 μέρα'}
                </button>
              </span>
            `).join('')}
          </div>
        ` : ''}
      </section>

      <!-- Diary Log Timeline (STRICTLY NO AMOUNTS) -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">Ημερολόγιο Καταχωρήσεων (${allDates.length} ${allDates.length === 1 ? 'ημέρα' : 'ημέρες'})</h2>
            <p class="card-subtitle">Εργασίες &amp; παρουσίες βοηθών ανά ημέρα (χωρίς αναφορά σε ποσά)</p>
          </div>
        </div>

        ${allDates.length === 0 ? `
          <div class="empty-state">
            Δεν έχουν καταχωρηθεί ακόμα εργασίες για αυτό το έργο.<br/>
            Πατήστε οποιοδήποτε κουμπί εργασίας ή βοηθού παραπάνω για να ξεκινήσετε!
          </div>
        ` : allDates.map((dKey) => {
          const entry = project.diaryDays[dKey];
          const isCur = dKey === activeDate;
          return `
            <div class="timeline-day ${isCur ? 'is-current-day' : ''}">
              <div class="timeline-day-head">
                <span class="timeline-date">
                  ${S.formatDatePrettyGR(dKey)}
                  ${isCur ? '<span class="pill pill-blue" style="margin-left:6px;">Επιλεγμένη</span>' : ''}
                </span>
                <div style="display:flex; gap:6px; align-items:center;">
                  ${!isCur ? `<button type="button" class="btn btn-outline btn-xs" data-jump-date="${dKey}">Επεξεργασία</button>` : ''}
                  <button type="button" class="btn btn-danger-soft btn-xs" data-delete-day="${dKey}" title="Διαγραφή ολόκληρης της ημέρας εργασίας">🗑️ Διαγραφή</button>
                </div>
              </div>

              ${(entry.tasks && entry.tasks.length > 0) ? `
                <div class="pill-list" style="margin-bottom:${entry.helpers && entry.helpers.length ? '8px' : '0'};">
                  ${entry.tasks.map((task) => `
                    <span class="pill pill-blue">
                      ${S.escapeHtml(task)}
                      <button type="button" class="pill-remove" data-rm-task-date="${dKey}" data-rm-task-name="${S.escapeHtml(task)}" title="Αφαίρεση">×</button>
                    </span>
                  `).join('')}
                </div>
              ` : ''}

              ${(entry.helpers && entry.helpers.length > 0) ? `
                <div class="pill-list">
                  ${entry.helpers.map((h) => `
                    <span class="pill pill-green">
                      👷 ${S.escapeHtml(h.helperName)}${h.factor === 0.5 ? ' (½ μέρα)' : ''}
                      <button type="button" class="pill-remove" data-rm-helper-date="${dKey}" data-rm-helper-id="${h.helperId}" title="Αφαίρεση">×</button>
                    </span>
                  `).join('')}
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </section>
    `;

    // Bind Date Controls
    container.querySelector('#diary-prev-day').addEventListener('click', () => {
      st.selectedDate = shiftDate(activeDate, -1);
      window.App.render();
    });
    container.querySelector('#diary-next-day').addEventListener('click', () => {
      st.selectedDate = shiftDate(activeDate, 1);
      window.App.render();
    });
    container.querySelector('#diary-date-input').addEventListener('change', (e) => {
      if (e.target.value) {
        st.selectedDate = e.target.value;
        window.App.render();
      }
    });
    const todayBtn = container.querySelector('#diary-today-btn');
    if (todayBtn) {
      todayBtn.addEventListener('click', () => {
        st.selectedDate = S.todayISO();
        window.App.render();
      });
    }
    const delActiveDayBtn = container.querySelector('#diary-delete-active-day');
    if (delActiveDayBtn) {
      delActiveDayBtn.addEventListener('click', () => {
        if (!confirm(`Σίγουρα θέλετε να διαγράψετε την ημέρα εργασίας ${S.formatDateGR(activeDate)} (εργασίες & βοηθούς);`)) return;
        deleteDiaryDay(project, activeDate);
      });
    }

    // Bind Amount Modal trigger
    container.querySelector('#diary-open-amount').addEventListener('click', () => {
      window.AppModals.openAmountModal(activeDate);
    });

    // Bind Work Buttons & Helpers Modals
    container.querySelector('#diary-edit-work-btns').addEventListener('click', () => {
      window.AppModals.openWorkButtonsModal();
    });
    const clearDayTasksBtn = container.querySelector('#diary-clear-day-tasks');
    if (clearDayTasksBtn) {
      clearDayTasksBtn.addEventListener('click', () => {
        const d = project.diaryDays && project.diaryDays[activeDate];
        if (!d) return;
        (d.tasks || []).forEach((t) => recordTaskOp(d, t, 'off'));
        d.tasks = [];
        touchDay(project, activeDate);
        cleanupEmptyDay(project, activeDate);
        S.persist();
        window.App.render();
      });
    }
    container.querySelector('#diary-manage-helpers').addEventListener('click', () => {
      window.AppModals.openHelpersModal();
    });
    const firstHelperBtn = container.querySelector('#diary-add-first-helper');
    if (firstHelperBtn) {
      firstHelperBtn.addEventListener('click', () => window.AppModals.openHelpersModal());
    }

    // Toggle Work Task Button (preserves scroll position!)
    container.querySelectorAll('[data-work-label]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prevY = window.scrollY;
        const label = btn.getAttribute('data-work-label');
        const day = ensureDay(project, activeDate);
        const idx = day.tasks.indexOf(label);
        if (idx >= 0) {
          day.tasks.splice(idx, 1);
          recordTaskOp(day, label, 'off');
          cleanupEmptyDay(project, activeDate);
        } else {
          day.tasks.push(label);
          recordTaskOp(day, label, 'on');
        }
        S.persist();
        window.App.render();
        window.scrollTo(0, prevY);
      });
    });

    // Add Custom One-off Task
    container.querySelector('#custom-work-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const prevY = window.scrollY;
      const input = container.querySelector('#custom-work-input');
      const text = input.value.trim();
      if (!text) return;
      const day = ensureDay(project, activeDate);
      if (!day.tasks.includes(text)) {
        day.tasks.push(text);
        recordTaskOp(day, text, 'on');
        S.persist();
        window.App.render();
        window.scrollTo(0, prevY);
        window.App.toast(`Καταχωρήθηκε: ${text}`);
      }
    });

    // Toggle Helper Attendance Button (preserves scroll position!)
    container.querySelectorAll('[data-helper-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const prevY = window.scrollY;
        const helperId = btn.getAttribute('data-helper-id');
        const helperObj = (st.helpers || []).find((h) => h.id === helperId);
        if (!helperObj) return;

        const day = ensureDay(project, activeDate);
        const idx = day.helpers.findIndex((h) => h.helperId === helperId);
        if (idx >= 0) {
          const removedH = day.helpers[idx];
          day.helpers.splice(idx, 1);
          recordHelperOp(day, helperId, 'off', null);
          cleanupEmptyDay(project, activeDate);
          if (window.TNSync && typeof window.TNSync.syncDailyHelperToVisionBoard === 'function') {
            window.TNSync.syncDailyHelperToVisionBoard(project, activeDate, removedH, true);
          }
        } else {
          const entry = {
            helperId: helperObj.id,
            helperName: helperObj.name,
            rateType: helperObj.payType,
            rateAmount: helperObj.amount,
            factor: 1,
            computedCost: S.helperDailyCost(helperObj, 1)
          };
          day.helpers.push(entry);
          recordHelperOp(day, helperId, 'on', entry);
          if (window.TNSync && typeof window.TNSync.syncDailyHelperToVisionBoard === 'function') {
            window.TNSync.syncDailyHelperToVisionBoard(project, activeDate, entry, false);
          }
          window.App.toast(
            entry.rateType !== 'monthly' && entry.computedCost > 0
              ? `Καταχωρήθηκε ο βοηθός ${helperObj.name} (+ ενημερώθηκε το Vision Board ✓)`
              : `Καταχωρήθηκε ο βοηθός ${helperObj.name}`
          );
        }
        S.persist();
        window.App.render();
        window.scrollTo(0, prevY);
      });
    });

    // Toggle Half/Full day for helper
    container.querySelectorAll('[data-toggle-half]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const helperId = btn.getAttribute('data-toggle-half');
        const day = project.diaryDays && project.diaryDays[activeDate];
        if (!day) return;
        const entry = day.helpers.find((h) => h.helperId === helperId);
        if (!entry) return;
        const helperObj = (st.helpers || []).find((h) => h.id === helperId) || {
          payType: entry.rateType || 'daily',
          amount: entry.rateAmount || entry.computedCost,
          hoursPerDay: 8
        };
        entry.factor = entry.factor === 0.5 ? 1 : 0.5;
        entry.computedCost = S.helperDailyCost(helperObj, entry.factor);
        recordHelperOp(day, helperId, 'on', entry);
        touchDay(project, activeDate);
        S.persist();
        if (window.TNSync && typeof window.TNSync.syncDailyHelperToVisionBoard === 'function') {
          window.TNSync.syncDailyHelperToVisionBoard(project, activeDate, entry, false);
        }
        window.App.render();
      });
    });

    // Jump to date from timeline
    container.querySelectorAll('[data-jump-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        st.selectedDate = btn.getAttribute('data-jump-date');
        window.App.render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    // Delete entire diary day from timeline
    container.querySelectorAll('[data-delete-day]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dKey = btn.getAttribute('data-delete-day');
        if (!confirm(`Σίγουρα θέλετε να διαγράψετε την ημέρα εργασίας ${S.formatDateGR(dKey)} (εργασίες & βοηθούς);`)) return;
        deleteDiaryDay(project, dKey);
      });
    });

    // Remove task pill from timeline
    container.querySelectorAll('[data-rm-task-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dKey = btn.getAttribute('data-rm-task-date');
        const tName = btn.getAttribute('data-rm-task-name');
        const d = project.diaryDays && project.diaryDays[dKey];
        if (!d) return;
        d.tasks = d.tasks.filter((t) => t !== tName);
        recordTaskOp(d, tName, 'off');
        touchDay(project, dKey);
        cleanupEmptyDay(project, dKey);
        S.persist();
        window.App.render();
      });
    });

    // Remove helper pill from timeline
    container.querySelectorAll('[data-rm-helper-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const dKey = btn.getAttribute('data-rm-helper-date');
        const hId = btn.getAttribute('data-rm-helper-id');
        const d = project.diaryDays && project.diaryDays[dKey];
        if (!d) return;
        const removedH = (d.helpers || []).find((h) => h.helperId === hId);
        d.helpers = d.helpers.filter((h) => h.helperId !== hId);
        recordHelperOp(d, hId, 'off', null);
        touchDay(project, dKey);
        cleanupEmptyDay(project, dKey);
        S.persist();
        if (removedH && window.TNSync && typeof window.TNSync.syncDailyHelperToVisionBoard === 'function') {
          window.TNSync.syncDailyHelperToVisionBoard(project, dKey, removedH, true);
        }
        window.App.render();
      });
    });
  }

  return { render };
})();
