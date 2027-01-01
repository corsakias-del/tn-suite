/* =========================================================
   Modals: Project Form, Amount Entry Card, Helpers Roster,
   Work Buttons Editor, and Settings/Backup
   ========================================================= */

window.AppModals = (function () {
  const S = window.AppState;

  function open(html, onMount) {
    const root = document.getElementById('modal-root');
    const dialog = document.getElementById('modal-dialog');
    dialog.innerHTML = html;
    root.hidden = false;
    document.body.style.overflow = 'hidden';

    dialog.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', close);
    });

    if (typeof onMount === 'function') {
      onMount(dialog);
    }
  }

  function close() {
    const root = document.getElementById('modal-root');
    const dialog = document.getElementById('modal-dialog');
    root.hidden = true;
    dialog.innerHTML = '';
    document.body.style.overflow = '';
  }

  // Click backdrop to close
  document.addEventListener('click', (e) => {
    const root = document.getElementById('modal-root');
    if (e.target === root) close();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const root = document.getElementById('modal-root');
      if (root && !root.hidden) close();
    }
  });

  /* -------------------------------------------------------
     1. Project Create / Edit Modal
     ------------------------------------------------------- */
  function openProjectModal(existingProject) {
    const isEdit = Boolean(existingProject);
    const p = existingProject || {
      employer: '',
      name: '',
      location: '',
      startDate: S.todayISO(),
      budget: ''
    };

    open(`
      <div class="modal-header">
        <h2>${isEdit ? 'Επεξεργασία Έργου' : 'Νέο Έργο'}</h2>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>
      <form id="project-form">
        <div class="form-row">
          <label class="form-label" for="prj-name">Όνομα Έργου *</label>
          <input id="prj-name" class="form-input" required placeholder="π.χ. Ανακαίνιση Διαμερίσματος Β2" value="${S.escapeHtml(p.name)}" />
        </div>
        <div class="form-row">
          <label class="form-label" for="prj-employer">Εργοδότης *</label>
          <input id="prj-employer" class="form-input" required placeholder="π.χ. Νίκος Παπαδόπουλος" value="${S.escapeHtml(p.employer)}" />
        </div>
        <div id="prj-dup-warn" hidden style="margin-bottom:10px; padding:9px 11px; border-radius:9px; background:#fffbeb; border:1px solid #f59e0b; color:#92400e; font-size:0.8rem; line-height:1.45;"></div>
        <div class="form-grid-2">
          <div class="form-row">
            <label class="form-label" for="prj-location">Τοποθεσία</label>
            <input id="prj-location" class="form-input" placeholder="π.χ. Νέα Σμύρνη" value="${S.escapeHtml(p.location)}" />
          </div>
          <div class="form-row">
            <label class="form-label" for="prj-start">Ημερομηνία Έναρξης</label>
            <input id="prj-start" type="date" class="form-input" value="${S.escapeHtml(p.startDate || S.todayISO())}" />
          </div>
        </div>
        <div class="form-row">
          <label class="form-label" for="prj-budget">Προϋπολογισμός (€) — προαιρετικό</label>
          <input id="prj-budget" type="number" step="0.01" min="0" class="form-input" placeholder="Αφήστε κενό αν δεν υπάρχει" value="${p.budget != null && p.budget !== '' ? p.budget : ''}" />
        </div>
        <div class="modal-footer" style="justify-content: space-between;">
          <div>
            ${isEdit && S.get().projects.length > 1
              ? '<button type="button" id="btn-delete-project" class="btn btn-danger-soft btn-sm">Διαγραφή Έργου</button>'
              : ''}
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
            <button type="submit" class="btn btn-primary">${isEdit ? 'Αποθήκευση' : 'Δημιουργία Έργου'}</button>
          </div>
        </div>
      </form>
    `, (dialog) => {
      const form = dialog.querySelector('#project-form');
      const dupBox = dialog.querySelector('#prj-dup-warn');
      const nameInp = dialog.querySelector('#prj-name');
      const empInp = dialog.querySelector('#prj-employer');

      function normDup(s) {
        return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ').replace(/\s+/g, ' ').trim();
      }
      function checkDuplicates() {
        if (!dupBox) return;
        const qName = normDup(nameInp.value);
        const qEmp = normDup(empInp.value);
        if (qName.length < 3 && qEmp.length < 3) { dupBox.hidden = true; return; }
        const matches = [];
        // 1. Check existing Ημερολόγιο projects
        (S.get().projects || []).forEach((other) => {
          if (existingProject && other.id === existingProject.id) return;
          const on = normDup(other.name);
          const oe = normDup(other.employer);
          if ((qName.length >= 3 && (on.includes(qName) || qName.includes(on))) ||
              (qEmp.length >= 3 && oe && (oe.includes(qEmp) || qEmp.includes(oe)))) {
            matches.push(`📒 Ημερολόγιο: «${other.name}»${other.employer ? ' (' + other.employer + ')' : ''}`);
          }
        });
        // 2. Check Vision Board clients & projects
        try {
          const vbRaw = localStorage.getItem('tn_cashflow_v13');
          const vb = vbRaw ? JSON.parse(vbRaw) : null;
          const vbSeen = new Set();
          (vb && vb.payments || []).forEach((pay) => {
            const c = String(pay.client || '').trim();
            const pr = String(pay.project || '').trim();
            const nc = normDup(c);
            const np = normDup(pr);
            const hit = (qName.length >= 3 && ((np && (np.includes(qName) || qName.includes(np))) || (nc && (nc.includes(qName) || qName.includes(nc))))) ||
                        (qEmp.length >= 3 && nc && (nc.includes(qEmp) || qEmp.includes(nc)));
            if (hit) {
              const lbl = pr ? `${c ? c + ' — ' : ''}${pr}` : c;
              if (lbl && !vbSeen.has(lbl)) {
                vbSeen.add(lbl);
                matches.push(`📊 Vision Board: «${lbl}»`);
              }
            }
          });
        } catch (err) {}

        if (matches.length > 0) {
          dupBox.hidden = false;
          dupBox.innerHTML = `<strong>⚠️ Προσοχή — βρέθηκε παρόμοιο έργο / πελάτης:</strong><br/>${matches.slice(0, 5).map((m) => S.escapeHtml(m)).join('<br/>')}`;
        } else {
          dupBox.hidden = true;
        }
      }
      nameInp.addEventListener('input', checkDuplicates);
      empInp.addEventListener('input', checkDuplicates);
      if (!isEdit) checkDuplicates();

      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = dialog.querySelector('#prj-name').value.trim();
        const employer = dialog.querySelector('#prj-employer').value.trim();
        const location = dialog.querySelector('#prj-location').value.trim();
        const startDate = dialog.querySelector('#prj-start').value || S.todayISO();
        const budgetRaw = dialog.querySelector('#prj-budget').value.trim();
        const budget = budgetRaw === '' ? null : Number(budgetRaw);

        if (!name) return;

        const st = S.get();
        if (isEdit) {
          const oldName = existingProject.name;
          if (oldName !== name) {
            S.recordHistory(existingProject, 'Όνομα Έργου', oldName, name, '');
            S.recordGlobalHistory('Μετονομασία Έργου', oldName, name, '');
            const renFn = window.TNSync && (window.TNSync.renameProjectEverywhere || window.TNSync.renameProjectInVisionBoard);
            if (typeof renFn === 'function') {
              if (confirm(`Άλλαξες το όνομα έργου από «${oldName}» σε «${name}».\n\nΝα ενημερωθεί αυτόματα το νέο όνομα παντού στη Σουίτα (Vision Board, Προσφορές, Υποχρεώσεις, Αποθήκη & Cloud);`)) {
                const renRes = window.TNSync.renameProjectEverywhere
                  ? window.TNSync.renameProjectEverywhere(oldName, name, { newClient: employer, skipImerologio: true })
                  : window.TNSync.renameProjectInVisionBoard(oldName, name, employer);
                if (renRes && renRes.updated > 0) {
                  window.App.toast(`✓ Μετονομάστηκαν ${renRes.updated} εγγραφές σε όλη τη Σουίτα & Cloud!`);
                }
              }
            }
          }
          if (existingProject.employer !== employer) {
            S.recordHistory(existingProject, 'Εργοδότης', existingProject.employer, employer, '');
          }
          const oldBudget = existingProject.budget;
          if (oldBudget !== budget) {
            S.recordHistory(existingProject, 'Προϋπολογισμός', oldBudget != null ? oldBudget + ' €' : '—', budget != null ? budget + ' €' : '—', '');
          }
          existingProject.name = name;
          existingProject.employer = employer;
          existingProject.location = location;
          existingProject.startDate = startDate;
          existingProject.budget = budget;
          existingProject.updatedAt = new Date().toISOString();

          // Bidirectional Budget Sync (with confirmation, active projects ONLY!)
          if (oldBudget !== budget && existingProject.status !== 'completed' && budget != null && budget > 0 && window.TNSync && typeof window.TNSync.syncProjectBudgetToVisionBoard === 'function') {
            if (confirm(`Άλλαξες τον προϋπολογισμό του έργου «${name}» σε ${S.formatMoney(budget)}.\n\nΝα ενημερωθεί αυτόματα και στις ανοιχτές πληρωμές του Vision Board & Cloud;`)) {
              const bRes = window.TNSync.syncProjectBudgetToVisionBoard(name, budget);
              if (bRes && bRes.updated > 0) {
                window.App.toast(`✓ Ενημερώθηκε ο προϋπολογισμός (${S.formatMoney(budget)}) & στο Vision Board (${bRes.updated} ανοιχτές πληρωμές)!`);
              } else {
                window.App.toast('✓ Ο προϋπολογισμός αποθηκεύτηκε (δεν βρέθηκαν ανοιχτές πληρωμές στο VB)');
              }
            } else {
              window.App.toast('Τα στοιχεία έργου ενημερώθηκαν (καταγράφηκε ιστορικό)');
            }
          } else {
            window.App.toast('Τα στοιχεία έργου ενημερώθηκαν (καταγράφηκε ιστορικό)');
          }
        } else {
          const created = S.createProject({ name, employer, location, startDate, budget });
          st.projects.unshift(created);
          st.activeProjectId = created.id;
          st.activeTab = 'diary';
          window.App.toast(`Δημιουργήθηκε το έργο «${created.name}»`);
        }

        S.persist();
        close();
        window.App.render();
      });

      const delBtn = dialog.querySelector('#btn-delete-project');
      if (delBtn) {
        delBtn.addEventListener('click', () => {
          if (!confirm(`Σίγουρα θέλετε να διαγράψετε το έργο «${existingProject.name}» και όλα τα δεδομένα του;`)) return;
          const st = S.get();
          if (!Array.isArray(st.deletedIds)) st.deletedIds = [];
          if (!st.deletedIds.includes(existingProject.id)) st.deletedIds.push(existingProject.id);
          st.projects = st.projects.filter((item) => item.id !== existingProject.id);
          st.activeProjectId = (st.projects[0] && st.projects[0].id) || '';
          S.persist();
          close();
          window.App.render();
          window.App.toast('Το έργο διαγράφηκε');
        });
      }
    });
  }

  /* -------------------------------------------------------
     2. Amount Entry Card (Έσοδο / Έξοδο)
     ------------------------------------------------------- */
  function openAmountModal(defaultDate) {
    const project = S.getActiveProject();
    if (!project) return;

    const draft = {
      date: defaultDate || S.get().selectedDate || S.todayISO(),
      amount: '',
      description: '',
      subUnitId: '',
      kind: 'income', // 'income' | 'expense'
      vatIncluded: false,
      vatRate: 24,
      withholding3: false,
      paymentStatus: 'enanti', // 'exoflesi' | 'enanti'
      paymentMethod: 'cash',   // 'cash' | 'bank' | 'pos_iris'
      expenseCategory: 'materials' // 'fuels' | 'tools_consumables' | 'materials' | 'other'
    };

    const subUnits = project.subUnits || [];

    function renderForm(dialog) {
      const amtNum = Number(draft.amount) || 0;
      const netEst = draft.vatIncluded ? (amtNum / (1 + draft.vatRate / 100)) : amtNum;
      const whEst = (draft.kind === 'income' && draft.vatIncluded && draft.withholding3 && netEst > 300) ? (netEst * 0.03) : 0;
      const vatPreview = draft.kind === 'income' && draft.vatIncluded && amtNum > 0
        ? `Καθαρό: ${S.formatMoney(netEst)} • ΦΠΑ (${draft.vatRate}%): ${S.formatMoney(amtNum - netEst)}${whEst > 0 ? ' • Παρακράτηση 3%: ' + S.formatMoney(whEst) : ''}`
        : '';

      dialog.innerHTML = `
        <div class="modal-header">
          <div>
            <h2>Καταχώρηση Ποσού</h2>
            <div style="font-size:0.78rem; color:var(--ink-muted);">${S.escapeHtml(project.name)}</div>
          </div>
          <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
        </div>

        <form id="amount-form">
          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="amt-date">Ημερομηνία</label>
              <input id="amt-date" type="date" class="form-input" value="${S.escapeHtml(draft.date)}" required />
            </div>
            <div class="form-row">
              <label class="form-label" for="amt-value">Ποσό (€) *</label>
              <input id="amt-value" type="number" step="0.01" min="0.01" class="form-input" style="font-size:1.15rem; font-weight:700;" placeholder="0,00" value="${S.escapeHtml(draft.amount)}" required autofocus />
            </div>
          </div>

          <!-- 1. Έσοδο / 2. Έξοδο -->
          <div class="form-row">
            <label class="form-label">Τύπος Κίνησης</label>
            <div class="seg-group">
              <button type="button" class="seg-btn ${draft.kind === 'income' ? 'is-active-income' : ''}" data-kind="income">
                + Έσοδο
              </button>
              <button type="button" class="seg-btn ${draft.kind === 'expense' ? 'is-active-expense' : ''}" data-kind="expense">
                − Έξοδο
              </button>
            </div>
          </div>

          ${draft.kind === 'income' ? `
            <div class="card" style="background:var(--emerald-soft); border-color:#a7f3d0; padding:12px; margin-bottom:12px;">
              <div class="form-row">
                <label class="form-label">ΦΠΑ</label>
                <div class="seg-group">
                  <button type="button" class="seg-btn ${draft.vatIncluded ? 'is-active' : ''}" data-vat="yes">Με ΦΠΑ (24%)</button>
                  <button type="button" class="seg-btn ${!draft.vatIncluded ? 'is-active' : ''}" data-vat="no">Χωρίς ΦΠΑ</button>
                </div>
                ${vatPreview ? `<div style="font-size:0.78rem; color:#065f46; margin-top:6px; font-weight:600;">${vatPreview}</div>` : ''}
                ${draft.vatIncluded ? `
                  <label style="display:flex; align-items:center; gap:8px; margin-top:8px; font-size:0.82rem; font-weight:600; color:#065f46; cursor:pointer;">
                    <input id="amt-wh3" type="checkbox" ${draft.withholding3 ? 'checked' : ''} style="width:16px; height:16px;" />
                    Παρακράτηση φόρου 3% (για καθαρό &gt; 300 €)
                  </label>
                ` : ''}
              </div>

              <div class="form-row">
                <label class="form-label">Είδος Πληρωμής</label>
                <div class="seg-group">
                  <button type="button" class="seg-btn ${draft.paymentStatus === 'exoflesi' ? 'is-active' : ''}" data-paystatus="exoflesi">Εξόφληση</button>
                  <button type="button" class="seg-btn ${draft.paymentStatus === 'enanti' ? 'is-active' : ''}" data-paystatus="enanti">Έναντι</button>
                </div>
              </div>

              <div class="form-row" style="margin-bottom:0;">
                <label class="form-label">Τρόπος Πληρωμής</label>
                <div class="seg-group">
                  <button type="button" class="seg-btn ${draft.paymentMethod === 'cash' ? 'is-active' : ''}" data-paymethod="cash">Μετρητά</button>
                  <button type="button" class="seg-btn ${draft.paymentMethod === 'bank' ? 'is-active' : ''}" data-paymethod="bank">Τράπεζα</button>
                  <button type="button" class="seg-btn ${draft.paymentMethod === 'pos_iris' ? 'is-active' : ''}" data-paymethod="pos_iris">POS / IRIS</button>
                </div>
              </div>
            </div>
          ` : `
            <div class="card" style="background:var(--rose-soft); border-color:#fecdd3; padding:12px; margin-bottom:12px;">
              <div class="form-row" style="margin-bottom:6px;">
                <label class="form-label">Κατηγορία Εξόδου</label>
                <div class="seg-group" style="display:grid; grid-template-columns:repeat(2,1fr); gap:8px;">
                  <button type="button" class="seg-btn ${draft.expenseCategory === 'fuels' ? 'is-active-expense' : ''}" data-expcat="fuels">⛽ Καύσιμα</button>
                  <button type="button" class="seg-btn ${draft.expenseCategory === 'tools_consumables' ? 'is-active-expense' : ''}" data-expcat="tools_consumables">🛠️ Εργαλεία - Αναλώσιμα</button>
                  <button type="button" class="seg-btn ${draft.expenseCategory === 'materials' ? 'is-active-expense' : ''}" data-expcat="materials">📦 Υλικά</button>
                  <button type="button" class="seg-btn ${draft.expenseCategory === 'other' ? 'is-active-expense' : ''}" data-expcat="other">⚡ Λοιπά</button>
                </div>
              </div>
              ${draft.expenseCategory === 'other' ? `
                <div style="margin-top:8px; padding:8px 10px; border-radius:8px; background:#fef3c7; color:#92400e; font-size:0.79rem; font-weight:600;">
                  Σημείωση Sync: Τα έξοδα «Λοιπά» περνάνε στη Γρήγορη Καταχώρηση του Vision Board 2027 (εκκρεμεί επεξεργασία πληροφορίας εξόδου).
                </div>
              ` : ''}
            </div>
          `}

          ${subUnits.length > 0 ? `
            <div class="form-row">
              <label class="form-label" for="amt-subunit">Αφορά (Master / Εργολάβος ή Ιδιοκτήτης / Τμήμα)</label>
              <select id="amt-subunit" class="form-select" style="border-color:${!draft.subUnitId ? '#d97706' : '#7c3aed'}; background:${!draft.subUnitId ? '#fffbeb' : '#f5f3ff'}; font-weight:600;">
                <option value="" ${!draft.subUnitId ? 'selected' : ''}>👑 MASTER / ΕΡΓΟΛΑΒΟΣ${project.employer ? ' — ' + S.escapeHtml(project.employer) : ' (Κύριο Έργο)'}</option>
                ${subUnits.map((u) => `
                  <option value="${u.id}" ${draft.subUnitId === u.id ? 'selected' : ''}>
                    👤 ${S.escapeHtml(u.label)}${u.ownerName ? ' — ' + S.escapeHtml(u.ownerName) : ''}${u.budget != null ? ' (Υποέργο: ' + S.formatMoney(u.budget) + ')' : ''}
                  </option>
                `).join('')}
              </select>
            </div>
          ` : ''}

          <div class="form-row">
            <label class="form-label" for="amt-desc">Σχόλιο / Αιτιολογία (προαιρετικό)</label>
            <input id="amt-desc" class="form-input" placeholder="π.χ. Προκαταβολή ή Καλώδια NYM" value="${S.escapeHtml(draft.description)}" />
          </div>

          <div style="font-size:0.76rem; color:var(--ink-muted); margin-bottom:6px;">
            Τα ποσά καταχωρούνται στην καρτέλα «Ανάλυση» &amp; στο Sync — δεν εμφανίζονται στο κείμενο του Ημερολογίου.
          </div>

          <div class="modal-footer">
            <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
            <button type="submit" class="btn ${draft.kind === 'income' ? 'btn-emerald' : 'btn-rose'} btn-lg">
              Επιβεβαίωση ${draft.kind === 'income' ? 'Εσόδου' : 'Εξόδου'}
            </button>
          </div>
        </form>
      `;

      dialog.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', close));

      const dateEl = dialog.querySelector('#amt-date');
      const valEl = dialog.querySelector('#amt-value');
      const descEl = dialog.querySelector('#amt-desc');
      const subEl = dialog.querySelector('#amt-subunit');

      dateEl.addEventListener('change', () => { draft.date = dateEl.value; });
      valEl.addEventListener('input', () => { draft.amount = valEl.value; });
      descEl.addEventListener('input', () => { draft.description = descEl.value; });
      if (subEl) {
        subEl.addEventListener('change', () => {
          draft.subUnitId = subEl.value;
          subEl.style.borderColor = !draft.subUnitId ? '#d97706' : '#7c3aed';
          subEl.style.background = !draft.subUnitId ? '#fffbeb' : '#f5f3ff';
        });
      }

      dialog.querySelectorAll('[data-kind]').forEach((btn) => {
        btn.addEventListener('click', () => {
          draft.kind = btn.getAttribute('data-kind');
          renderForm(dialog);
        });
      });

      dialog.querySelectorAll('[data-vat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          draft.vatIncluded = btn.getAttribute('data-vat') === 'yes';
          if (!draft.vatIncluded) draft.withholding3 = false;
          renderForm(dialog);
        });
      });

      const wh3El = dialog.querySelector('#amt-wh3');
      if (wh3El) {
        wh3El.addEventListener('change', () => {
          draft.withholding3 = wh3El.checked;
          renderForm(dialog);
        });
      }

      dialog.querySelectorAll('[data-paystatus]').forEach((btn) => {
        btn.addEventListener('click', () => {
          draft.paymentStatus = btn.getAttribute('data-paystatus');
          renderForm(dialog);
        });
      });

      dialog.querySelectorAll('[data-paymethod]').forEach((btn) => {
        btn.addEventListener('click', () => {
          draft.paymentMethod = btn.getAttribute('data-paymethod');
          renderForm(dialog);
        });
      });

      dialog.querySelectorAll('[data-expcat]').forEach((btn) => {
        btn.addEventListener('click', () => {
          draft.expenseCategory = btn.getAttribute('data-expcat');
          renderForm(dialog);
        });
      });

      dialog.querySelector('#amount-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const amount = Number(valEl.value);
        if (!(amount > 0)) {
          window.App.toast('Εισάγετε έγκυρο ποσό');
          return;
        }

        const tx = {
          id: S.uid('tx'),
          date: dateEl.value || S.todayISO(),
          kind: draft.kind,
          amount,
          description: descEl.value.trim(),
          subUnitId: draft.subUnitId || '',
          vatIncluded: draft.kind === 'income' ? draft.vatIncluded : false,
          vatRate: draft.vatRate,
          withholding3: draft.kind === 'income' && draft.vatIncluded ? Boolean(draft.withholding3) : false,
          paymentStatus: draft.kind === 'income' ? draft.paymentStatus : null,
          paymentMethod: draft.kind === 'income' ? draft.paymentMethod : null,
          expenseCategory: draft.kind === 'expense' ? draft.expenseCategory : null,
          source: 'diary',
          createdAt: new Date().toISOString()
        };

        const syncMeta = window.SyncBridge.classifyNewTransaction(tx);
        tx.syncStatus = syncMeta.syncStatus;
        tx.targetApp = syncMeta.targetApp;
        tx.visionBoardCompleted = syncMeta.visionBoardCompleted;

        project.transactions.unshift(tx);
        window.SyncBridge.enqueueTransaction(project, tx);
        S.persist();
        // Automatically send income/expense to Vision Board «⚡ Γρήγορη Προς Επεξεργασία» (+ Cloud push if online)
        let vbQuickSent = false;
        if (window.TNSync && typeof window.TNSync.syncImerologioToVisionBoard === 'function') {
          const vbRes = window.TNSync.syncImerologioToVisionBoard({ pushCloud: true });
          vbQuickSent = Boolean(vbRes && vbRes.ok && vbRes.addedQuick > 0);
        }
        close();
        window.App.render();

        if (vbQuickSent) {
          window.App.toast('Καταχωρήθηκε & στάλθηκε στη Γρήγορη του Vision Board!');
        } else if (tx.syncStatus === 'pending_visionboard') {
          window.App.toast('Καταχωρήθηκε! Στάλθηκε σε αναμονή για Vision Board 2027 (Λοιπά)');
        } else {
          window.App.toast(tx.kind === 'income' ? 'Το έσοδο καταχωρήθηκε στην Ανάλυση' : 'Το έξοδο καταχωρήθηκε στην Ανάλυση');
        }
      });
    }

    open('', renderForm);
  }

  /* -------------------------------------------------------
     3. Helpers Roster Modal (Φόρμα Συμπλήρωσης Λίστας Βοηθών)
     ------------------------------------------------------- */
  function openHelpersModal() {
    function renderHelpers(dialog) {
      const st = S.get();
      const helpers = st.helpers || [];

      dialog.innerHTML = `
        <div class="modal-header">
          <h2>Λίστα Βοηθών</h2>
          <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
        </div>

        <form id="helper-add-form" class="card" style="background:var(--surface-alt); padding:12px;">
          <div style="font-weight:700; font-size:0.88rem; margin-bottom:10px;">Προσθήκη Νέου Βοηθού</div>
          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="hlp-name">Όνομα Βοηθού *</label>
              <input id="hlp-name" class="form-input" required placeholder="π.χ. Κώστας" />
            </div>
            <div class="form-row">
              <label class="form-label" for="hlp-type">Τύπος Αμοιβής</label>
              <select id="hlp-type" class="form-select">
                <option value="daily">Ημερομίσθιο (€ / ημέρα)</option>
                <option value="monthly">Μισθός (€ / μήνα ÷ 25)</option>
                <option value="hourly">Ωρομίσθιο (€ / ώρα × 8)</option>
              </select>
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="hlp-amount">Ποσό (€) *</label>
              <input id="hlp-amount" type="number" step="0.5" min="0" class="form-input" required placeholder="π.χ. 55" />
            </div>
            <div class="form-row">
              <label class="form-label" for="hlp-phone">Τηλέφωνο / Σημείωση</label>
              <input id="hlp-phone" class="form-input" placeholder="προαιρετικό" />
            </div>
          </div>
          <button type="submit" class="btn btn-emerald btn-sm">+ Προσθήκη στη Λίστα Βοηθών</button>
        </form>

        <div style="margin-top:12px;">
          <div style="font-weight:700; font-size:0.86rem; margin-bottom:8px;">Εγγεγραμμένοι Βοηθοί (${helpers.length})</div>
          ${helpers.length === 0
            ? '<div class="empty-state">Δεν έχετε καταχωρήσει βοηθούς ακόμα.</div>'
            : helpers.map((h) => `
              <div class="check-item" style="margin-bottom:8px; align-items:center;">
                <div class="check-body">
                  <div style="font-weight:700;">${S.escapeHtml(h.name)}</div>
                  <div class="check-meta">
                    <span>${S.helperPayLabel(h)}</span>
                    <span>• Ημερήσιο κόστος: <strong>${S.formatMoney(S.helperDailyCost(h, 1))}</strong></span>
                    ${h.phone ? `<span>• ${S.escapeHtml(h.phone)}</span>` : ''}
                  </div>
                </div>
                <button type="button" class="btn btn-danger-soft btn-xs" data-del-helper="${h.id}">Διαγραφή</button>
              </div>
            `).join('')}
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-primary" data-close-modal>Έτοιμο</button>
        </div>
      `;

      dialog.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', close));

      dialog.querySelector('#helper-add-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const name = dialog.querySelector('#hlp-name').value.trim();
        const payType = dialog.querySelector('#hlp-type').value;
        const amount = Number(dialog.querySelector('#hlp-amount').value) || 0;
        const phone = dialog.querySelector('#hlp-phone').value.trim();
        if (!name) return;

        st.helpers.push({
          id: S.uid('hlp'),
          name,
          payType,
          amount,
          hoursPerDay: 8,
          phone,
          notes: ''
        });
        S.persist();
        window.App.render();
        renderHelpers(dialog);
        window.App.toast(`Προστέθηκε ο βοηθός ${name}`);
      });

      dialog.querySelectorAll('[data-del-helper]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-del-helper');
          st.helpers = st.helpers.filter((h) => h.id !== id);
          S.markDeleted(id);
          S.persist();
          window.App.render();
          renderHelpers(dialog);
        });
      });
    }

    open('', renderHelpers);
  }

  /* -------------------------------------------------------
     4. Work Buttons Editor Modal (Κουμπιά Εργασιών)
     ------------------------------------------------------- */
  function openWorkButtonsModal() {
    function renderWorkEditor(dialog) {
      const st = S.get();
      const list = st.workButtons || [];

      dialog.innerHTML = `
        <div class="modal-header">
          <h2>Κουμπιά Εργασιών Ημερολογίου</h2>
          <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
        </div>
        <p style="font-size:0.82rem; color:var(--ink-muted); margin-top:0;">
          Επεξεργαστείτε τα κουμπιά γρήγορης συμπλήρωσης εργασιών ανά ημέρα. Μπορείτε να προσθέσετε ή να αφαιρέσετε όσα θέλετε.
        </p>

        <form id="work-btn-add" style="display:flex; gap:8px; margin-bottom:12px;">
          <input id="new-work-label" class="form-input" placeholder="Νέα εργασία (π.χ. Θεμελιακή Γείωση)" required />
          <button type="submit" class="btn btn-primary">+ Προσθήκη</button>
        </form>

        <div class="check-list" style="max-height:300px; overflow-y:auto;">
          ${list.map((label, idx) => `
            <div class="check-item" style="align-items:center; padding:8px 10px;">
              <span class="item-num">${idx + 1}</span>
              <div class="check-body" style="font-weight:600;">${S.escapeHtml(label)}</div>
              <button type="button" class="btn btn-danger-soft btn-xs" data-del-work="${idx}">✕</button>
            </div>
          `).join('')}
        </div>

        <div class="modal-footer" style="justify-content:space-between;">
          <button type="button" id="btn-reset-work-btns" class="btn btn-outline btn-sm">Επαναφορά Προεπιλεγμένων (14)</button>
          <button type="button" class="btn btn-primary" data-close-modal>Έτοιμο</button>
        </div>
      `;

      dialog.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', close));

      dialog.querySelector('#btn-reset-work-btns').addEventListener('click', () => {
        st.workButtons = S.DEFAULT_WORK_BUTTONS.slice();
        S.persist();
        window.App.render();
        renderWorkEditor(dialog);
        window.App.toast('Επαναφέρθηκε η λίστα των 14 εργασιών');
      });

      dialog.querySelector('#work-btn-add').addEventListener('submit', (e) => {
        e.preventDefault();
        const val = dialog.querySelector('#new-work-label').value.trim();
        if (!val) return;
        if (!st.workButtons.includes(val)) {
          st.workButtons.push(val);
          S.persist();
          window.App.render();
        }
        renderWorkEditor(dialog);
      });

      dialog.querySelectorAll('[data-del-work]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.getAttribute('data-del-work'));
          st.workButtons.splice(idx, 1);
          S.persist();
          window.App.render();
          renderWorkEditor(dialog);
        });
      });
    }

    open('', renderWorkEditor);
  }

  /* -------------------------------------------------------
     5. Settings, Offline Status & Full/Partial Backup Modal
     ------------------------------------------------------- */
  function downloadJson(payload, filename) {
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  function openSettingsModal() {
    const st = S.get();
    const activeProject = S.getActiveProject();
    const isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true;

    open(`
      <div class="modal-header">
        <h2>Ρυθμίσεις, Offline &amp; Backup</h2>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>

      <div style="display:flex; align-items:center; justify-content:space-between; padding:10px 12px; border-radius:10px; background:var(--surface-alt); border:1px solid var(--border); margin-bottom:12px;">
        <div>
          <strong style="font-size:0.86rem;">Λειτουργία Offline-First</strong>
          <div style="font-size:0.76rem; color:var(--ink-muted);">Όλα τα δεδομένα αποθηκεύονται τοπικά στη συσκευή &amp; δουλεύουν χωρίς internet.</div>
        </div>
        <span class="pill ${isOnline ? 'pill-green' : 'pill-amber'}">${isOnline ? '● Online' : '● Offline'}</span>
      </div>

      <div style="display:flex; flex-direction:column; gap:8px; margin-bottom:14px;">
        <button type="button" id="set-open-helpers" class="btn btn-outline" style="justify-content:flex-start;">
          👷 Διαχείριση Λίστας Βοηθών (Ονόματα &amp; Ημερομίσθια)
        </button>
        <button type="button" id="set-open-workbtns" class="btn btn-outline" style="justify-content:flex-start;">
          ⚡ Επεξεργασία Κουμπιών Εργασιών Ημερολογίου
        </button>
        <button type="button" id="set-open-health" class="btn btn-outline" style="justify-content:flex-start;">
          🩺 Έλεγχος Αρχείων, Διαδρομών &amp; Ιστορικού (Path Guard)
        </button>
        <button type="button" id="set-open-closeout" class="btn btn-outline" style="justify-content:flex-start;">
          🏁 Ολοκλήρωση &amp; Αρχειοθέτηση Τρέχοντος Έργου
        </button>
      </div>

      <!-- Full & Partial Backup Section -->
      <div class="card" style="background:var(--surface-alt); padding:12px; margin-bottom:12px;">
        <div style="font-weight:700; font-size:0.9rem; margin-bottom:8px;">💾 Εξαγωγή Backup (Συνολικό ή Τμηματικό)</div>

        <button type="button" id="set-export-full" class="btn btn-primary btn-sm" style="width:100%; margin-bottom:10px;">
          📦 Συνολικό Backup Όλης της Εφαρμογής (JSON)
        </button>

        <div style="font-size:0.8rem; font-weight:600; color:var(--ink-secondary); margin-bottom:6px;">Τμηματική Εξαγωγή (Επιλέξτε τμήματα):</div>
        <div style="display:grid; grid-template-columns:1fr 1fr; gap:6px; font-size:0.82rem; margin-bottom:10px;">
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer;">
            <input type="checkbox" id="bk-part-project" checked />
            Μόνο το τρέχον έργο
          </label>
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer;">
            <input type="checkbox" id="bk-part-helpers" checked />
            Βοηθοί &amp; Κουμπιά
          </label>
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer;">
            <input type="checkbox" id="bk-part-diary" checked />
            Ημερολόγιο &amp; Σημειώσεις
          </label>
          <label style="display:flex; align-items:center; gap:6px; cursor:pointer;">
            <input type="checkbox" id="bk-part-finance" checked />
            Οικονομικά &amp; Sync
          </label>
        </div>

        <button type="button" id="set-export-partial" class="btn btn-outline btn-sm" style="width:100%;">
          ✂️ Εξαγωγή Τμηματικού Backup (${S.escapeHtml(activeProject ? activeProject.name : 'Επιλογή')})
        </button>
      </div>

      <!-- Import Section (Merge or Replace) -->
      <div class="card" style="background:var(--surface-alt); padding:12px; margin-bottom:12px;">
        <div style="font-weight:700; font-size:0.9rem; margin-bottom:6px;">📂 Εισαγωγή Backup (Συνολικό ή Τμηματικό)</div>
        <div class="form-row" style="margin-bottom:8px;">
          <select id="set-import-mode" class="form-select" style="font-size:0.84rem;">
            <option value="merge">Συγχώνευση (Merge — κρατάει τα υπάρχοντα &amp; προσθέτει/ενημερώνει)</option>
            <option value="replace">Πλήρης Αντικατάσταση (μόνο για Συνολικό Backup)</option>
          </select>
        </div>
        <label class="btn btn-outline btn-sm" style="width:100%; cursor:pointer;">
          📂 Επιλογή Αρχείου Backup (.json)
          <input id="set-import-json" type="file" accept="application/json" hidden />
        </label>
      </div>

      <div class="sync-banner">
        <strong>Suite Sync (Φάση 2):</strong><br/>
        Έτοιμο για ενοποίηση με <em>Vision Board 2027</em>, <em>Πορτοφόλι μου</em>, <em>prosfores2026</em> &amp; <em>myTimologio</em> με offline ουρά συγχρονισμού.
      </div>

      <div class="modal-footer">
        <button type="button" class="btn btn-primary" data-close-modal>Κλείσιμο</button>
      </div>
    `, (dialog) => {
      dialog.querySelector('#set-open-helpers').addEventListener('click', () => openHelpersModal());
      dialog.querySelector('#set-open-workbtns').addEventListener('click', () => openWorkButtonsModal());
      dialog.querySelector('#set-open-health').addEventListener('click', () => window.AppGuardArchive.openHealthCheckModal(activeProject));
      dialog.querySelector('#set-open-closeout').addEventListener('click', () => window.AppGuardArchive.openCloseoutModal(activeProject));

      // Full Backup
      dialog.querySelector('#set-export-full').addEventListener('click', () => {
        const payload = {
          backupType: 'full',
          app: 'imerologio_ergou',
          exportedAt: new Date().toISOString(),
          data: S.get()
        };
        downloadJson(payload, `imerologio-FULL-backup-${S.todayISO()}.json`);
        window.App.toast('Κατέβηκε το Συνολικό Backup');
      });

      // Partial Backup
      dialog.querySelector('#set-export-partial').addEventListener('click', () => {
        const onlyCurrentProject = dialog.querySelector('#bk-part-project').checked;
        const incHelpers = dialog.querySelector('#bk-part-helpers').checked;
        const incDiary = dialog.querySelector('#bk-part-diary').checked;
        const incFinance = dialog.querySelector('#bk-part-finance').checked;

        if (!incHelpers && !incDiary && !incFinance) {
          window.App.toast('Επιλέξτε τουλάχιστον ένα τμήμα για εξαγωγή');
          return;
        }

        const sourceProjects = onlyCurrentProject && activeProject ? [activeProject] : st.projects;
        const projectsSlice = sourceProjects.map((p) => {
          const slice = {
            id: p.id,
            name: p.name,
            employer: p.employer,
            location: p.location,
            startDate: p.startDate,
            budget: p.budget,
            subUnits: p.subUnits || []
          };
          if (incDiary) {
            slice.diaryDays = p.diaryDays || {};
            slice.notes = p.notes || [];
            slice.photos = p.photos || [];
            slice.plans = p.plans || [];
            slice.ydeRecords = p.ydeRecords || [];
          }
          if (incFinance) {
            slice.transactions = p.transactions || [];
            slice.materials = p.materials || [];
            slice.materialOrder = p.materialOrder || null;
            slice.microscope = p.microscope || S.createEmptyMicroscope();
          }
          return slice;
        });

        const payload = {
          backupType: 'partial',
          app: 'imerologio_ergou',
          exportedAt: new Date().toISOString(),
          parts: { onlyCurrentProject, incHelpers, incDiary, incFinance },
          data: {
            projects: (incDiary || incFinance) ? projectsSlice : undefined,
            helpers: incHelpers ? st.helpers : undefined,
            workButtons: incHelpers ? st.workButtons : undefined,
            materialAliases: incFinance ? st.materialAliases : undefined,
            syncQueue: incFinance ? st.syncQueue : undefined
          }
        };

        const slug = onlyCurrentProject && activeProject
          ? activeProject.name.replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 24)
          : 'partial';
        downloadJson(payload, `imerologio-${slug}-${S.todayISO()}.json`);
        window.App.toast('Κατέβηκε το Τμηματικό Backup');
      });

      // Smart Import (supports both Full and Partial backups, Merge or Replace)
      dialog.querySelector('#set-import-json').addEventListener('change', (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        const mode = dialog.querySelector('#set-import-mode').value;
        const reader = new FileReader();
        reader.onload = () => {
          try {
            const parsed = JSON.parse(reader.result);
            const isWrapped = parsed && (parsed.backupType === 'full' || parsed.backupType === 'partial') && parsed.data;
            const backupType = isWrapped ? parsed.backupType : 'full';
            const data = isWrapped ? parsed.data : parsed;

            if (mode === 'replace') {
              if (backupType !== 'full' || !Array.isArray(data.projects)) {
                window.App.toast('Η πλήρης αντικατάσταση απαιτεί Συνολικό Backup');
                return;
              }
              if (!confirm('Σίγουρα θέλετε πλήρη αντικατάσταση όλων των τρεχόντων δεδομένων;')) return;
              window.AppStorage.saveState(data);
              S.init();
            } else {
              // Merge mode
              const cur = S.get();
              if (Array.isArray(data.workButtons)) {
                data.workButtons.forEach((wb) => {
                  if (!cur.workButtons.includes(wb)) cur.workButtons.push(wb);
                });
              }
              if (Array.isArray(data.helpers)) {
                data.helpers.forEach((h) => {
                  const idx = cur.helpers.findIndex((x) => x.id === h.id || x.name === h.name);
                  if (idx >= 0) cur.helpers[idx] = Object.assign({}, cur.helpers[idx], h);
                  else cur.helpers.push(h);
                });
              }
              if (data.materialAliases && typeof data.materialAliases === 'object') {
                cur.materialAliases = Object.assign({}, cur.materialAliases || {}, data.materialAliases);
              }
              if (data.materialCatalog && Array.isArray(data.materialCatalog.items) && window.MaterialCatalog) {
                const mergedCat = window.MaterialCatalog.mergeCatalogItems(
                  (cur.materialCatalog && cur.materialCatalog.items) || [],
                  data.materialCatalog.items
                );
                cur.materialCatalog = {
                  sourceFile: data.materialCatalog.sourceFile || (cur.materialCatalog && cur.materialCatalog.sourceFile) || '',
                  updatedAt: data.materialCatalog.updatedAt || S.todayISO(),
                  items: mergedCat.items
                };
              }
              if (Array.isArray(data.projects)) {
                data.projects.forEach((incP) => {
                  const existing = cur.projects.find((p) => p.id === incP.id);
                  if (!existing) {
                    const base = S.createProject(incP);
                    base.id = incP.id || base.id;
                    if (incP.diaryDays) base.diaryDays = incP.diaryDays;
                    if (incP.subUnits) base.subUnits = incP.subUnits;
                    if (incP.materials) base.materials = incP.materials;
                    if (incP.materialOrder) base.materialOrder = incP.materialOrder;
                    if (incP.socketSheets) base.socketSheets = incP.socketSheets;
                    if (incP.oneDriveFolderPath) base.oneDriveFolderPath = incP.oneDriveFolderPath;
                    if (incP.notes) base.notes = incP.notes;
                    if (incP.photos) base.photos = incP.photos;
                    if (incP.plans) base.plans = incP.plans;
                    if (incP.ydeRecords) base.ydeRecords = incP.ydeRecords;
                    if (incP.transactions) base.transactions = incP.transactions;
                    if (incP.microscope) base.microscope = Object.assign(S.createEmptyMicroscope(), incP.microscope);
                    cur.projects.push(base);
                  } else {
                    if (incP.diaryDays) existing.diaryDays = Object.assign({}, existing.diaryDays, incP.diaryDays);
                    if (Array.isArray(incP.materials)) {
                      incP.materials.forEach((m) => {
                        if (!existing.materials.some((x) => x.id === m.id)) existing.materials.push(m);
                      });
                    }
                    if (Array.isArray(incP.subUnits)) {
                      incP.subUnits.forEach((su) => {
                        if (!existing.subUnits.some((x) => x.id === su.id)) existing.subUnits.push(su);
                      });
                    }
                    if (Array.isArray(incP.notes)) {
                      incP.notes.forEach((n) => {
                        if (!existing.notes.some((x) => x.id === n.id)) existing.notes.push(n);
                      });
                    }
                    if (Array.isArray(incP.photos)) {
                      incP.photos.forEach((ph) => {
                        if (!existing.photos.some((x) => x.id === ph.id)) existing.photos.push(ph);
                      });
                    }
                    if (Array.isArray(incP.plans)) {
                      incP.plans.forEach((pl) => {
                        if (!existing.plans.some((x) => x.id === pl.id)) existing.plans.push(pl);
                      });
                    }
                    if (Array.isArray(incP.ydeRecords)) {
                      incP.ydeRecords.forEach((y) => {
                        if (!existing.ydeRecords.some((x) => x.id === y.id)) existing.ydeRecords.push(y);
                      });
                    }
                    if (Array.isArray(incP.transactions)) {
                      incP.transactions.forEach((tx) => {
                        if (!existing.transactions.some((x) => x.id === tx.id)) existing.transactions.push(tx);
                      });
                    }
                    if (incP.microscope) {
                      existing.microscope = Object.assign(S.createEmptyMicroscope(), existing.microscope, incP.microscope);
                    }
                  }
                });
              }
              S.persist();
            }

            close();
            window.App.render();
            window.App.toast(mode === 'replace' ? 'Έγινε πλήρης επαναφορά Backup!' : 'Έγινε συγχώνευση του Backup!');
          } catch (err) {
            console.error(err);
            window.App.toast('Μη έγκυρο αρχείο Backup JSON');
          }
        };
        reader.readAsText(file);
      });
    });
  }

  /* -------------------------------------------------------
     6. Sub-Units / Owners Modal (Ιδιοκτήτες / Χρήστες / Τμήματα Έργου)
     ------------------------------------------------------- */
  function openSubUnitsModal(project) {
    if (!project) return;
    if (!Array.isArray(project.subUnits)) project.subUnits = [];

    function renderSubUnits(dialog) {
      const units = project.subUnits || [];
      dialog.innerHTML = `
        <div class="modal-header">
          <div>
            <h2>👥 Ιδιοκτήτες / Χρήστες / Τμήματα Έργου</h2>
            <div style="font-size:0.78rem; color:var(--ink-muted);">${S.escapeHtml(project.name)}</div>
          </div>
          <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
        </div>

        <p style="font-size:0.81rem; color:var(--ink-secondary); margin-top:0;">
          Ορίστε επιμέρους εγκαταστάσεις / διαμερίσματα / ιδιοκτήτες όταν ένα κτίριο χωρίζεται σε ξεχωριστούς χρήστες.
          Μόλις προσθέσετε έστω έναν, ανοίγει αυτόματα επιλογή υπόδειξης σε <strong>Έσοδα</strong>, <strong>Ανάλυση Υπολοίπων</strong>, <strong>Σημειώσεις</strong>, <strong>Σχέδια</strong> &amp; <strong>ΥΔΕ</strong>.
        </p>

        <div class="card card-highlight-amber" style="padding:10px 12px; margin-bottom:12px;">
          <div style="font-weight:700; font-size:0.86rem; color:#92400e;">
            👑 Master / Εργολάβος (Κύριο Έργο — πάντα διαθέσιμο)
          </div>
          <div style="font-size:0.8rem; color:var(--ink-secondary); margin-top:2px;">
            ${S.escapeHtml(project.employer || 'Κύριος Εργοδότης')} •
            Προϋπολογισμός: <strong>${project.budget != null ? S.formatMoney(project.budget) : '—'}</strong>
          </div>
        </div>

        <form id="subunit-add-form" class="card" style="background:var(--surface-alt); padding:12px;">
          <div style="font-weight:700; font-size:0.88rem; margin-bottom:4px;">Προσθήκη Επιμέρους Τμήματος / Ιδιοκτήτη</div>
          <div style="font-size:0.76rem; color:var(--ink-muted); margin-bottom:8px;">Όλα τα στοιχεία ιδιοκτήτη είναι προαιρετικά — συμπληρώστε μόνο όσα χρειάζεστε.</div>
          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="su-label">Τμήμα / Εγκατάσταση (προαιρετικό αν δώσετε όνομα)</label>
              <input id="su-label" class="form-input" placeholder="π.χ. Διαμέρισμα Α1 / Κοινόχρηστα" />
            </div>
            <div class="form-row">
              <label class="form-label" for="su-owner">Ιδιοκτήτης / Χρήστης (προαιρετικό)</label>
              <input id="su-owner" class="form-input" placeholder="π.χ. Κος Γεωργίου" />
            </div>
          </div>
          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="su-budget">Τιμή Υποέργου (€) — προαιρετικό</label>
              <input id="su-budget" type="number" step="0.01" min="0" class="form-input" placeholder="π.χ. 1800" />
            </div>
            <div class="form-row">
              <label class="form-label" for="su-phone">Τηλέφωνο</label>
              <input id="su-phone" class="form-input" placeholder="προαιρετικό" />
            </div>
          </div>
          <div class="form-row">
            <label class="form-label" for="su-notes">Υποσημείωση / Αναφορά</label>
            <input id="su-notes" class="form-input" placeholder="π.χ. Ξεχωριστός μετρητής ΔΕΔΔΗΕ, συμφωνία για επιπλέον πρίζες" />
          </div>
          <button type="submit" class="btn btn-primary btn-sm">+ Προσθήκη Ιδιοκτήτη / Τμήματος</button>
        </form>

        <div style="margin-top:12px;">
          <div style="font-weight:700; font-size:0.86rem; margin-bottom:8px;">Ορισμένα Τμήματα / Ιδιοκτήτες (${units.length})</div>
          ${units.length === 0
            ? '<div class="empty-state" style="padding:14px;">Δεν έχουν οριστεί επιμέρους ιδιοκτήτες — το έργο λειτουργεί ως ενιαίο.</div>'
            : units.map((u, idx) => `
              <div class="check-item" style="margin-bottom:8px; align-items:flex-start;">
                <span class="item-num">#${idx + 1}</span>
                <div class="check-body">
                  <div style="font-weight:700;">
                    ${S.escapeHtml(u.label)}
                    ${u.ownerName ? `<span style="font-weight:500; color:var(--ink-secondary);"> — ${S.escapeHtml(u.ownerName)}</span>` : ''}
                  </div>
                  <div class="check-meta">
                    ${u.budget != null ? `<span class="pill pill-blue" style="padding:1px 7px; font-size:0.74rem;">Υποέργο: ${S.formatMoney(u.budget)}</span>` : ''}
                    ${u.phone ? `<span>📞 ${S.escapeHtml(u.phone)}</span>` : ''}
                  </div>
                  ${u.notes ? `<div style="font-size:0.8rem; color:var(--ink-secondary); margin-top:4px;">${S.escapeHtml(u.notes)}</div>` : ''}
                </div>
                <div style="display:flex; gap:5px; align-items:center;">
                  <button type="button" class="btn btn-outline btn-xs" data-edit-subunit="${u.id}" title="Επεξεργασία τιμής / στοιχείων">✎</button>
                  <button type="button" class="btn btn-danger-soft btn-xs" data-del-subunit="${u.id}" title="Διαγραφή">✕</button>
                </div>
              </div>
            `).join('')}
        </div>

        <div class="modal-footer">
          <button type="button" class="btn btn-primary" data-close-modal>Έτοιμο</button>
        </div>
      `;

      dialog.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', close));

      dialog.querySelector('#subunit-add-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const rawLabel = dialog.querySelector('#su-label').value.trim();
        const ownerName = dialog.querySelector('#su-owner').value.trim();
        const budgetRaw = dialog.querySelector('#su-budget').value.trim();
        const phone = dialog.querySelector('#su-phone').value.trim();
        const notes = dialog.querySelector('#su-notes').value.trim();
        const label = rawLabel || ownerName || `Τμήμα #${(project.subUnits || []).length + 1}`;

        project.subUnits.push({
          id: S.uid('su'),
          label,
          ownerName: rawLabel ? ownerName : '',
          budget: budgetRaw === '' ? null : Number(budgetRaw),
          phone,
          notes
        });
        S.persist();
        window.App.render();
        renderSubUnits(dialog);
        window.App.toast(`Προστέθηκε: ${label}`);
      });

      dialog.querySelectorAll('[data-edit-subunit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-edit-subunit');
          const su = (project.subUnits || []).find((u) => u.id === id);
          if (!su) return;
          const newLabel = prompt('Όνομα Τμήματος / Εγκατάστασης:', su.label || '');
          if (newLabel === null) return;
          const newOwner = prompt('Ιδιοκτήτης / Χρήστης (προαιρετικό):', su.ownerName || '');
          if (newOwner === null) return;
          const newBudgetRaw = prompt('Τιμή Υποέργου (€) — αφήστε κενό για χωρίς προϋπολογισμό:', su.budget != null ? String(su.budget) : '');
          if (newBudgetRaw === null) return;
          const trimmedB = newBudgetRaw.trim();
          const newBudget = trimmedB === '' ? null : Number(trimmedB.replace(',', '.'));
          if (trimmedB !== '' && isNaN(newBudget)) return;
          if (newLabel.trim()) su.label = newLabel.trim();
          su.ownerName = newOwner.trim();
          su.budget = newBudget;
          project.updatedAt = new Date().toISOString();
          S.persist();
          window.App.render();
          renderSubUnits(dialog);
          window.App.toast(`✓ Ενημερώθηκε: ${su.label}`);
        });
      });

      dialog.querySelectorAll('[data-del-subunit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-del-subunit');
          if (!confirm('Να αφαιρεθεί αυτό το τμήμα / ιδιοκτήτης;')) return;
          project.subUnits = project.subUnits.filter((u) => u.id !== id);
          S.markDeleted(id, project);
          S.persist();
          window.App.render();
          renderSubUnits(dialog);
        });
      });
    }

    open('', renderSubUnits);
  }

  /* -------------------------------------------------------
     7. Compact Project Action Menu (⋮ Έργο — Mobile Tidy-Up)
     ------------------------------------------------------- */
  /* ---------------- Independent Project Extra Debts Modal (Πρόσθετο Έσοδο -> VB Γρήγορη) ---------------- */
  function openExtraDebtsModal(project) {
    if (!project) return;
    if (!Array.isArray(project.extraDebts)) project.extraDebts = [];

    function getDebtorOptions() {
      const masterLbl = `👑 MASTER / ΕΡΓΟΛΑΒΟΣ${project.employer ? ' — ' + project.employer : ' (Κύριο Έργο)'}`;
      const opts = [{ id: 'master', label: masterLbl, shortLabel: project.employer ? `👑 Master (${project.employer})` : '👑 Master / Εργολάβος' }];
      (project.subUnits || []).forEach((u) => {
        if (!u) return;
        const lbl = `👤 ${u.label}${u.ownerName ? ' — ' + u.ownerName : ''}`;
        opts.push({ id: u.id, label: lbl, shortLabel: lbl });
      });
      return opts;
    }

    function draw() {
      const list = (project.extraDebts || []).slice().sort((a, b) => {
        if ((a.status || 'open') !== (b.status || 'open')) return (a.status === 'paid' ? 1 : -1);
        return String(b.date || '').localeCompare(String(a.date || ''));
      });
      const openSum = list.filter((x) => x.status !== 'paid').reduce((s, x) => s + (Number(x.amount) || 0), 0);
      const debtorOpts = getDebtorOptions();

      open(`
        <div class="modal-header">
          <div>
            <h2>💳 Ανεξάρτητες Οφειλές Έργου (Πρόσθετα Έσοδα)</h2>
            <div style="font-size:0.78rem; color:var(--ink-muted);">${S.escapeHtml(project.name)} • ΔΕΝ μετρούν στο υπόλοιπο του έργου — με την εξόφληση πάνε στη Γρήγορη VB ως <strong>Πρόσθετα έσοδα</strong></div>
          </div>
          <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
        </div>

        <form id="edebt-add-form" class="card card-highlight-amber" style="padding:12px; margin-bottom:12px;">
          <div style="font-weight:700; font-size:0.84rem; margin-bottom:8px;">+ Νέα Ανεξάρτητη Οφειλή</div>
          <div class="form-row" style="margin-bottom:8px;">
            <label class="form-label" for="edebt-debtor">Υπόχρεος (Master / Ιδιοκτήτης / Άλλος) *</label>
            <select id="edebt-debtor" class="form-select" style="border-color:#d97706; background:#fffbeb; font-weight:600;">
              ${debtorOpts.map((o) => `<option value="${S.escapeHtml(o.id)}">${S.escapeHtml(o.label)}</option>`).join('')}
              <option value="__custom__">✏️ Άλλος υπόχρεος (χειροκίνητη εισαγωγή)</option>
            </select>
            <input id="edebt-debtor-custom" class="form-input" style="margin-top:6px; display:none;" placeholder="Όνομα υπόχρεου (π.χ. Ιδιοκτήτης Β2 / Κος Παπαδόπουλος)" />
          </div>
          <div class="form-row" style="margin-bottom:8px;">
            <label class="form-label" for="edebt-title">Περιγραφή Οφειλής *</label>
            <input id="edebt-title" class="form-input" required placeholder="π.χ. Έξτρα εργασία κήπου / τοποθέτηση φωτιστικών εκτός προσφοράς" />
          </div>
          <div class="form-grid-2">
            <div class="form-row" style="margin-bottom:8px;">
              <label class="form-label" for="edebt-amt">Ποσό (€) *</label>
              <input id="edebt-amt" type="number" step="0.01" min="0.01" required class="form-input" style="font-weight:800;" placeholder="0.00" />
            </div>
            <div class="form-row" style="margin-bottom:8px;">
              <label class="form-label" for="edebt-date">Ημερομηνία</label>
              <input id="edebt-date" type="date" class="form-input" value="${S.todayISO()}" />
            </div>
          </div>
          <div class="form-row" style="margin-bottom:8px;">
            <label class="form-label" for="edebt-note">Σημείωση / Τηλέφωνο (προαιρ.)</label>
            <input id="edebt-note" class="form-input" placeholder="π.χ. Τηλ. επικοινωνίας / λεπτομέρειες" />
          </div>
          <button type="submit" class="btn btn-amber btn-sm" style="width:100%;">💾 Καταχώρηση Οφειλής (με επιβεβαίωση &amp; Sync)</button>
        </form>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px; font-size:0.82rem;">
          <strong>Καταγεγραμμένες Οφειλές (${list.length})</strong>
          <span class="pill ${openSum > 0 ? 'pill-amber' : 'pill-green'}">Ανοιχτές: ${S.formatMoney(openSum)}</span>
        </div>

        ${list.length === 0 ? '<div class="empty-state" style="padding:14px;">Δεν υπάρχουν καταγεγραμμένες ανεξάρτητες οφειλές για αυτό το έργο.</div>' : `
          <div style="display:grid; gap:8px; max-height:290px; overflow-y:auto;">
            ${list.map((d) => {
              const isPaid = d.status === 'paid';
              return `
                <div style="border:1px solid ${isPaid ? '#a7f3d0' : '#fde68a'}; background:${isPaid ? '#ecfdf5' : '#fffbeb'}; border-radius:10px; padding:9px 11px; display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                  <div style="flex:1; min-width:170px;">
                    <div style="font-weight:700; font-size:0.85rem;">${S.escapeHtml(d.title)} ${isPaid ? '<span class="pill pill-green" style="font-size:0.68rem;">✓ Εξοφλήθηκε</span>' : '<span class="pill pill-amber" style="font-size:0.68rem;">⏳ Ανοιχτή</span>'}${d.debtorLabel ? ` <span class="pill pill-blue" style="font-size:0.68rem;">${S.escapeHtml(d.debtorLabel)}</span>` : ''}</div>
                    <div style="font-size:0.74rem; color:var(--ink-secondary);">${S.formatDateGR(d.date)}${d.note ? ' • ' + S.escapeHtml(d.note) : ''}${isPaid && d.paidAt ? ' • Εξοφλ.: ' + S.formatDateGR(String(d.paidAt).slice(0, 10)) : ''}</div>
                  </div>
                  <div style="display:flex; align-items:center; gap:6px;">
                    <strong style="font-size:0.95rem; color:${isPaid ? 'var(--emerald)' : '#b45309'};">${S.formatMoney(d.amount)}</strong>
                    ${!isPaid ? `<button type="button" class="btn btn-emerald btn-xs" data-edebt-pay="${d.id}">✓ Εξόφληση → VB</button>` : ''}
                    <button type="button" class="btn btn-danger-soft btn-xs" data-edebt-del="${d.id}" title="Διαγραφή">✕</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}

        <div class="modal-footer">
          <button type="button" class="btn btn-primary" data-close-modal>Κλείσιμο</button>
        </div>
      `, (dialog) => {
        const debtorSel = dialog.querySelector('#edebt-debtor');
        const debtorCustom = dialog.querySelector('#edebt-debtor-custom');
        if (debtorSel && debtorCustom) {
          debtorSel.addEventListener('change', () => {
            const isCustom = debtorSel.value === '__custom__';
            debtorCustom.style.display = isCustom ? '' : 'none';
            debtorCustom.required = isCustom;
            debtorSel.style.borderColor = debtorSel.value === 'master' ? '#d97706' : '#7c3aed';
            debtorSel.style.background = debtorSel.value === 'master' ? '#fffbeb' : '#f5f3ff';
            if (isCustom) debtorCustom.focus();
          });
        }

        dialog.querySelector('#edebt-add-form').addEventListener('submit', (e) => {
          e.preventDefault();
          const title = dialog.querySelector('#edebt-title').value.trim();
          const amount = Number(dialog.querySelector('#edebt-amt').value) || 0;
          const date = dialog.querySelector('#edebt-date').value || S.todayISO();
          const note = dialog.querySelector('#edebt-note').value.trim();
          const rawDebtorVal = debtorSel ? debtorSel.value : 'master';
          let debtorId = rawDebtorVal;
          let debtorLabel = '';
          if (rawDebtorVal === '__custom__') {
            const customTxt = debtorCustom ? debtorCustom.value.trim() : '';
            if (!customTxt) {
              if (debtorCustom) debtorCustom.focus();
              return;
            }
            debtorId = 'custom';
            debtorLabel = `👤 ${customTxt}`;
          } else {
            const hit = debtorOpts.find((o) => o.id === rawDebtorVal);
            debtorLabel = hit ? hit.shortLabel : (project.employer ? `👑 Master (${project.employer})` : '👑 Master / Εργολάβος');
          }
          if (!title || !(amount > 0)) return;
          if (!confirm(`Επιβεβαίωση καταχώρησης ανεξάρτητης οφειλής:\nΥπόχρεος: ${debtorLabel}\n«${title}» — ${S.formatMoney(amount)}\n(Δεν θα προστεθεί στο υπόλοιπο του έργου.)`)) return;
          const now = new Date().toISOString();
          project.extraDebts.unshift({
            id: S.uid('edbt'),
            title,
            amount: Math.round(amount * 100) / 100,
            date,
            debtorId,
            debtorLabel,
            note,
            status: 'open',
            paidAt: '',
            createdAt: now,
            updatedAt: now
          });
          project.updatedAt = now;
          S.persist();
          window.App.render();
          window.App.toast(`💳 Καταχωρήθηκε οφειλή ${S.formatMoney(amount)} (${debtorLabel})!`);
          draw();
        });

        dialog.querySelectorAll('[data-edebt-pay]').forEach((b) => {
          b.addEventListener('click', () => {
            const id = b.getAttribute('data-edebt-pay');
            const item = project.extraDebts.find((x) => x.id === id);
            if (!item) return;
            const debtorTxt = item.debtorLabel ? `\nΥπόχρεος: ${item.debtorLabel}` : '';
            if (!confirm(`Εξόφληση οφειλής «${item.title}» (${S.formatMoney(item.amount)});${debtorTxt}\nΘα σταλεί στη «⚡ Γρήγορη» του Vision Board ως Έσοδο → «Πρόσθετα έσοδα»!`)) return;
            const now = new Date().toISOString();
            item.status = 'paid';
            item.paidAt = now;
            item.updatedAt = now;
            project.updatedAt = now;
            S.persist();
            if (window.TNSync && typeof window.TNSync.pushDebtPaymentToVisionBoardQuick === 'function') {
              window.TNSync.pushDebtPaymentToVisionBoardQuick({
                kind: 'extra_receivable',
                title: item.title,
                client: item.debtorLabel || project.employer || project.name,
                debtorLabel: item.debtorLabel || '',
                projectName: project.name,
                amount: item.amount,
                date: S.todayISO(),
                note: item.note || '',
                refId: `edbt_paid:${project.id}:${item.id}`
              });
            }
            window.App.render();
            window.App.toast('✓ Εξοφλήθηκε & στάλθηκε στη Γρήγορη VB (Πρόσθετα έσοδα)!');
            draw();
          });
        });

        dialog.querySelectorAll('[data-edebt-del]').forEach((b) => {
          b.addEventListener('click', () => {
            const id = b.getAttribute('data-edebt-del');
            if (!confirm('Να διαγραφεί αυτή η ανεξάρτητη οφειλή;')) return;
            project.extraDebts = project.extraDebts.filter((x) => x.id !== id);
            S.markDeleted(id, project);
            S.persist();
            window.App.render();
            draw();
          });
        });
      });
    }

    draw();
  }

  function openProjectMenuModal(project) {
    if (!project) return;
    const st = S.get();
    const archivedCount = st.projects.filter((p) => p.status === 'completed').length;
    const suCount = (project.subUnits || []).length;

    open(`
      <div class="modal-header">
        <div>
          <h2>⋮ Επιλογές Έργου</h2>
          <div style="font-size:0.78rem; color:var(--ink-muted);">${S.escapeHtml(project.name)}</div>
        </div>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>

      <div style="display:flex; flex-direction:column; gap:9px;">
        <button type="button" id="pm-edit" class="btn btn-outline" style="justify-content:flex-start;">
          ✎ Επεξεργασία Στοιχείων Έργου (Όνομα, Εργοδότης, Προϋπολογισμός)
        </button>
        <button type="button" id="pm-subunits" class="btn btn-outline" style="justify-content:flex-start;">
          👥 Ιδιοκτήτες / Χρήστες / Τμήματα Έργου (${suCount})
        </button>
        <button type="button" id="pm-onedrive-folder" class="btn btn-outline" style="justify-content:flex-start;">
          📁 Φάκελος Έργου OneDrive (${S.getProjectYear(project)}…)
        </button>
        <button type="button" id="pm-closeout" class="btn btn-emerald" style="justify-content:flex-start;">
          🏁 ${project.status === 'completed' ? 'Διαχείριση / Επαναφορά Αρχειοθετημένου Έργου' : 'Ολοκλήρωση & Αρχειοθέτηση Έργου'}
        </button>
        <hr style="border:none; border-top:1px solid var(--border); width:100%;" />
        <button type="button" id="pm-toggle-archive" class="btn btn-outline" style="justify-content:flex-start;">
          📦 ${st.showArchivedProjects ? `Απόκρυψη Αρχείου Ολοκληρωμένων (${archivedCount})` : `Προβολή Αρχείου Ολοκληρωμένων (${archivedCount})`}
        </button>
        <button type="button" id="pm-health" class="btn btn-outline" style="justify-content:flex-start;">
          🩺 Έλεγχος Αρχείων, Διαδρομών &amp; Ιστορικού (Path Guard)
        </button>
        <hr style="border:none; border-top:1px solid var(--border); width:100%;" />
        <button type="button" id="pm-delete-project" class="btn btn-danger-soft" style="justify-content:flex-start;">
          🗑️ Διαγραφή Έργου (οριστική)
        </button>
      </div>

      <div class="modal-footer">
        <button type="button" class="btn btn-primary" data-close-modal>Κλείσιμο</button>
      </div>
    `, (dialog) => {
      dialog.querySelector('#pm-edit').addEventListener('click', () => openProjectModal(project));
      dialog.querySelector('#pm-subunits').addEventListener('click', () => openSubUnitsModal(project));
      dialog.querySelector('#pm-onedrive-folder').addEventListener('click', () => window.AppGuardArchive.openOneDriveFolderModal(project));
      dialog.querySelector('#pm-closeout').addEventListener('click', () => window.AppGuardArchive.openCloseoutModal(project));
      dialog.querySelector('#pm-health').addEventListener('click', () => window.AppGuardArchive.openHealthCheckModal(project));
      dialog.querySelector('#pm-delete-project').addEventListener('click', () => {
        if (!confirm(`Σίγουρα θέλετε να διαγράψετε ΟΡΙΣΤΙΚΑ το έργο «${project.name}» και όλα τα δεδομένα του από το Ημερολόγιο;`)) return;
        if (!Array.isArray(st.deletedIds)) st.deletedIds = [];
        if (!st.deletedIds.includes(project.id)) st.deletedIds.push(project.id);
        st.projects = st.projects.filter((item) => item.id !== project.id);
        st.activeProjectId = (st.projects[0] && st.projects[0].id) || '';
        S.persist();
        close();
        window.App.render();
        window.App.toast(`Διαγράφηκε το έργο «${project.name}»`);
      });
      dialog.querySelector('#pm-toggle-archive').addEventListener('click', () => {
        st.showArchivedProjects = !st.showArchivedProjects;
        S.persist();
        close();
        window.App.render();
        window.App.toast(st.showArchivedProjects ? 'Εμφανίζονται και τα Αρχειοθετημένα έργα' : 'Εμφανίζονται μόνο τα Ενεργά έργα');
      });
    });
  }

  return {
    open,
    close,
    openProjectModal,
    openProjectMenuModal,
    openExtraDebtsModal,
    openAmountModal,
    openHelpersModal,
    openWorkButtonsModal,
    openSettingsModal,
    openSubUnitsModal
  };
})();
