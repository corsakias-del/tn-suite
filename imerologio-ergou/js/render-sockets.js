/* =========================================================
   Tab: Πρίζες - Διακόπτες (Επιμέτρηση ανά Χώρο & Υπολίστες)
   - Fixed standard electrical switch/socket/frame catalog
   - Custom extra items + blank editable slots
   - Free room naming per project/sublist
   - Multiple sublists per project + automatic "Σύνολο Έργου"
   - Live Mechanism vs Frame-Slot validation check per room & total
   - 1-page A4 PDF Print (STRICTLY items with qty > 0) + CSV Export/Import
   ========================================================= */

window.RenderSockets = (function () {
  const S = window.AppState;

  const STANDARD_GROUPS = [
    {
      id: 'switches',
      title: 'ΔΙΑΚΟΠΤΕΣ',
      isFrame: false,
      items: [
        { key: 'sw_simple', label: 'Διακόπτης απλός' },
        { key: 'sw_double', label: 'Διακόπτης διπλός' },
        { key: 'sw_aler_end', label: 'Αλερετούρ ακραίος' },
        { key: 'sw_aler_mid', label: 'Αλερετούρ μεσαίος' },
        { key: 'sw_aler_dbl', label: 'Αλερετούρ διπλός' }
      ]
    },
    {
      id: 'sockets',
      title: 'ΠΡΙΖΕΣ',
      isFrame: false,
      items: [
        { key: 'sk_schuko', label: 'Πρίζα σούκο' },
        { key: 'sk_schuko_lid', label: 'Πρίζα σούκο με καπάκι' }
      ]
    },
    {
      id: 'net_tel',
      title: 'ΤΗΛΕΦΩΝΙΑ - ΙΝΤΕΡΝΕΤ',
      isFrame: false,
      items: [
        { key: 'net_single', label: 'Πρίζα ίντερνετ μονή' },
        { key: 'net_double', label: 'Πρίζα ίντερνετ διπλή' },
        { key: 'tel_single', label: 'Πρίζα τηλεφώνου' }
      ]
    },
    {
      id: 'tv',
      title: 'ΤΗΛΕΟΡΑΣΗ',
      isFrame: false,
      items: [
        { key: 'tv_simple', label: 'Πρίζα TV-SAT απλή' },
        { key: 'tv_term', label: 'Πρίζα TV-SAT τερματική' },
        { key: 'tv_pass', label: 'Πρίζα TV-SAT διελεύσεως' }
      ]
    },
    {
      id: 'misc',
      title: 'ΔΙΑΦΟΡΑ',
      isFrame: false,
      items: [
        { key: 'misc_bell', label: 'Μπουτόν κουδουνιού' },
        { key: 'misc_shutter', label: 'Ηλεκτρικό παντζούρι' },
        { key: 'misc_awning', label: 'Ηλεκτρική τέντα' },
        { key: 'misc_push', label: 'Μπουτόν απλό' }
      ]
    },
    {
      id: 'frames',
      title: 'ΠΛΑΙΣΙΑ',
      isFrame: true,
      items: [
        { key: 'fr_1', label: 'Μονό', slots: 1 },
        { key: 'fr_2h', label: 'Διπλό οριζόντιο', slots: 2 },
        { key: 'fr_2v', label: 'Διπλό κάθετο', slots: 2 },
        { key: 'fr_3h', label: 'Τριπλό οριζόντιο', slots: 3 },
        { key: 'fr_3v', label: 'Τριπλό κάθετο', slots: 3 },
        { key: 'fr_4h', label: 'Τετραπλό οριζόντιο', slots: 4 },
        { key: 'fr_4v', label: 'Τετραπλό κάθετο', slots: 4 }
      ]
    }
  ];

  const ALL_STANDARD_ITEMS = STANDARD_GROUPS.reduce((acc, g) => {
    g.items.forEach((it) => acc.push({ ...it, groupId: g.id, isFrame: g.isFrame }));
    return acc;
  }, []);

  let onlyNonZeroView = false;

  function createEmptySheet(name, rooms) {
    return {
      id: S.uid('sks'),
      name: (name || 'Επιμέτρηση 1').trim(),
      date: S.todayISO(),
      rooms: Array.isArray(rooms) && rooms.length > 0 ? rooms.slice() : ['Χώρος 1', 'Χώρος 2'],
      quantities: {},
      customItems: [
        { id: S.uid('skc'), label: '', isMechanism: false, quantities: {} },
        { id: S.uid('skc'), label: '', isMechanism: false, quantities: {} }
      ]
    };
  }

  function ensureSocketData(project) {
    if (!project.socketSheets || typeof project.socketSheets !== 'object') {
      const first = createEmptySheet('Κύρια Επιμέτρηση', ['Σαλόνι-Κουζίνα', 'Δωμάτιο', 'WC', 'Έξω']);
      project.socketSheets = {
        activeSheetId: first.id,
        seriesNote: '',
        sheets: [first]
      };
    }
    if (!Array.isArray(project.socketSheets.sheets) || project.socketSheets.sheets.length === 0) {
      const first = createEmptySheet('Κύρια Επιμέτρηση', ['Σαλόνι-Κουζίνα', 'Δωμάτιο', 'WC', 'Έξω']);
      project.socketSheets.sheets = [first];
      project.socketSheets.activeSheetId = first.id;
    }
    if (!project.socketSheets.activeSheetId) {
      project.socketSheets.activeSheetId = project.socketSheets.sheets[0].id;
    }
    return project.socketSheets;
  }

  function getQty(quantitiesMap, itemKey, roomIdx) {
    if (!quantitiesMap || !quantitiesMap[itemKey]) return 0;
    return Number(quantitiesMap[itemKey][roomIdx]) || 0;
  }

  function setQty(quantitiesMap, itemKey, roomIdx, val) {
    if (!quantitiesMap[itemKey]) quantitiesMap[itemKey] = {};
    const num = Number(val) || 0;
    if (num <= 0) {
      delete quantitiesMap[itemKey][roomIdx];
    } else {
      quantitiesMap[itemKey][roomIdx] = num;
    }
  }

  function computeSheetStats(sheet) {
    const numRooms = (sheet.rooms || []).length;
    const mechByRoom = new Array(numRooms).fill(0);
    const frameSlotsByRoom = new Array(numRooms).fill(0);
    const rowTotals = {};

    STANDARD_GROUPS.forEach((g) => {
      g.items.forEach((it) => {
        let sum = 0;
        for (let r = 0; r < numRooms; r++) {
          const q = getQty(sheet.quantities, it.key, r);
          sum += q;
          if (g.isFrame) {
            frameSlotsByRoom[r] += q * (it.slots || 1);
          } else {
            mechByRoom[r] += q;
          }
        }
        rowTotals[it.key] = sum;
      });
    });

    const customTotals = {};
    (sheet.customItems || []).forEach((ci) => {
      let sum = 0;
      for (let r = 0; r < numRooms; r++) {
        const q = Number(ci.quantities && ci.quantities[r]) || 0;
        sum += q;
        if (ci.isMechanism) mechByRoom[r] += q;
      }
      customTotals[ci.id] = sum;
    });

    const totalMechanisms = mechByRoom.reduce((a, b) => a + b, 0);
    const totalFrameSlots = frameSlotsByRoom.reduce((a, b) => a + b, 0);

    return {
      mechByRoom,
      frameSlotsByRoom,
      rowTotals,
      customTotals,
      totalMechanisms,
      totalFrameSlots
    };
  }

  function computeProjectAggregate(socketData) {
    const sheets = socketData.sheets || [];
    const stdTotals = {};
    ALL_STANDARD_ITEMS.forEach((it) => { stdTotals[it.key] = 0; });

    const perSheetTotals = {};
    const customMap = {}; // label -> { label, isMechanism, total, perSheet: { [sheetId]: qty } }
    let totalMechanisms = 0;
    let totalFrameSlots = 0;

    sheets.forEach((sh) => {
      const st = computeSheetStats(sh);
      perSheetTotals[sh.id] = st;
      totalMechanisms += st.totalMechanisms;
      totalFrameSlots += st.totalFrameSlots;

      ALL_STANDARD_ITEMS.forEach((it) => {
        stdTotals[it.key] += st.rowTotals[it.key] || 0;
      });

      (sh.customItems || []).forEach((ci) => {
        const lbl = (ci.label || '').trim();
        const tot = st.customTotals[ci.id] || 0;
        if (!lbl || tot <= 0) return;
        const normKey = lbl.toLowerCase();
        if (!customMap[normKey]) {
          customMap[normKey] = { label: lbl, isMechanism: Boolean(ci.isMechanism), total: 0, perSheet: {} };
        }
        customMap[normKey].total += tot;
        customMap[normKey].perSheet[sh.id] = (customMap[normKey].perSheet[sh.id] || 0) + tot;
      });
    });

    return {
      stdTotals,
      perSheetTotals,
      customList: Object.values(customMap),
      totalMechanisms,
      totalFrameSlots
    };
  }

  function exportCsv(project, socketData, isAggregate, activeSheet) {
    const rows = [];
    if (isAggregate) {
      const agg = computeProjectAggregate(socketData);
      const sheets = socketData.sheets || [];
      rows.push(['Υλικό / Είδος', ...sheets.map((s) => s.name), 'Σύνολο Έργου']);
      STANDARD_GROUPS.forEach((g) => {
        const nonZero = g.items.filter((it) => (agg.stdTotals[it.key] || 0) > 0);
        if (!nonZero.length) return;
        rows.push([`--- ${g.title} ---`]);
        nonZero.forEach((it) => {
          rows.push([
            it.label,
            ...sheets.map((sh) => agg.perSheetTotals[sh.id].rowTotals[it.key] || ''),
            agg.stdTotals[it.key]
          ]);
        });
      });
      if (agg.customList.length > 0) {
        rows.push(['--- ΕΠΙΠΛΕΟΝ ΥΛΙΚΑ ---']);
        agg.customList.forEach((ci) => {
          rows.push([
            ci.label,
            ...sheets.map((sh) => ci.perSheet[sh.id] || ''),
            ci.total
          ]);
        });
      }
    } else if (activeSheet) {
      const st = computeSheetStats(activeSheet);
      rows.push(['Υλικό / Είδος', ...(activeSheet.rooms || []), 'Σύνολο']);
      STANDARD_GROUPS.forEach((g) => {
        const nonZero = g.items.filter((it) => (st.rowTotals[it.key] || 0) > 0);
        if (!nonZero.length) return;
        rows.push([`--- ${g.title} ---`]);
        nonZero.forEach((it) => {
          rows.push([
            it.label,
            ...(activeSheet.rooms || []).map((_, rIdx) => getQty(activeSheet.quantities, it.key, rIdx) || ''),
            st.rowTotals[it.key]
          ]);
        });
      });
      const nonZeroCustom = (activeSheet.customItems || []).filter((ci) => (ci.label || '').trim() && (st.customTotals[ci.id] || 0) > 0);
      if (nonZeroCustom.length > 0) {
        rows.push(['--- ΕΠΙΠΛΕΟΝ ΥΛΙΚΑ ---']);
        nonZeroCustom.forEach((ci) => {
          rows.push([
            ci.label.trim(),
            ...(activeSheet.rooms || []).map((_, rIdx) => (ci.quantities && ci.quantities[rIdx]) || ''),
            st.customTotals[ci.id]
          ]);
        });
      }
    }

    const csv = '\uFEFF' + rows.map((r) => r.map((c) => `"${String(c == null ? '' : c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = (project.name || 'ergo').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 24);
    a.href = url;
    a.download = `Epimetrisi_Prizon_${slug}_${S.todayISO()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    window.App.toast('Κατέβηκε η επιμέτρηση σε Excel CSV!');
  }

  function render(container, project) {
    const socketData = ensureSocketData(project);
    const sheets = socketData.sheets;
    const isAggregate = socketData.activeSheetId === '__all__';
    let activeSheet = isAggregate ? null : sheets.find((s) => s.id === socketData.activeSheetId);
    if (!isAggregate && !activeSheet) {
      activeSheet = sheets[0];
      socketData.activeSheetId = activeSheet.id;
    }

    const agg = computeProjectAggregate(socketData);
    const sheetStats = activeSheet ? computeSheetStats(activeSheet) : null;

    container.innerHTML = `
      <!-- Top Header & Sublists Selector -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">🔌 Επιμέτρηση Πριζών &amp; Διακοπτών</h2>
            <p class="card-subtitle">Ποσότητες ανά χώρο, υπολίστες ανά διαμέρισμα/τμήμα, αυτόματο σύνολο &amp; εκτύπωση 1 σελίδας A4 (μόνο όσα έχουν ποσότητα &gt; 0)</p>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${!isAggregate ? '<button type="button" id="sk-print-sheet" class="btn btn-primary btn-xs">🖨️ Print Υπολίστας (1 σελ.)</button>' : ''}
            <button type="button" id="sk-print-all" class="btn btn-emerald btn-xs">🖨️ Print Συνόλου Έργου (1 σελ.)</button>
            <button type="button" id="sk-export-csv" class="btn btn-outline btn-xs">📊 Excel CSV</button>
          </div>
        </div>

        <!-- Series / Color Note -->
        <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:12px;">
          <label for="sk-series-note" style="font-size:0.8rem; font-weight:700; color:var(--ink-secondary);">Σειρά / Χρώμα (προαιρ.):</label>
          <input id="sk-series-note" class="form-input" style="flex:1; min-width:200px; padding:6px 10px; font-size:0.86rem;" placeholder="π.χ. Legrand Valena Life Λευκό / Hager Lumina..." value="${S.escapeHtml(socketData.seriesNote || '')}" />
        </div>

        <!-- Sublists Pills -->
        <div style="display:flex; flex-wrap:wrap; gap:6px; align-items:center;">
          ${sheets.map((sh) => {
            const st = agg.perSheetTotals[sh.id];
            const isAct = !isAggregate && activeSheet && activeSheet.id === sh.id;
            const mismatch = st.totalMechanisms !== st.totalFrameSlots && (st.totalMechanisms > 0 || st.totalFrameSlots > 0);
            return `
              <button type="button" class="btn btn-xs ${isAct ? 'btn-primary' : 'btn-outline'}" data-sk-sheet="${sh.id}">
                ${S.escapeHtml(sh.name)}
                <span style="opacity:0.8; margin-left:3px;">(${st.totalMechanisms})</span>
                ${mismatch ? ' ⚠️' : ''}
              </button>
            `;
          }).join('')}

          <button type="button" class="btn btn-xs ${isAggregate ? 'btn-amber' : 'btn-outline'}" data-sk-sheet="__all__">
            Σύνολο Έργου (${agg.totalMechanisms})
          </button>

          <button type="button" id="sk-add-sheet" class="btn btn-outline btn-xs" style="border-style:dashed;">
            + Νέα Υπολίστα
          </button>
        </div>
      </section>

      ${isAggregate ? renderAggregateHtml(socketData, agg) : renderSublistHtml(activeSheet, sheetStats)}
    `;

    function touchSockets() {
      socketData.updatedAt = Date.now();
      project.updatedAt = new Date().toISOString();
    }

    // Save series/color note
    container.querySelector('#sk-series-note').addEventListener('change', (e) => {
      socketData.seriesNote = e.target.value.trim();
      touchSockets();
      S.persist();
    });

    // Switch sublist / total
    container.querySelectorAll('[data-sk-sheet]').forEach((btn) => {
      btn.addEventListener('click', () => {
        socketData.activeSheetId = btn.getAttribute('data-sk-sheet');
        S.persist();
        window.App.render();
      });
    });

    // Add new sublist modal
    container.querySelector('#sk-add-sheet').addEventListener('click', () => {
      const sampleRooms = activeSheet && activeSheet.rooms.length ? activeSheet.rooms.join(', ') : 'Σαλόνι-Κουζίνα, Δωμάτιο, WC, Έξω';
      window.AppModals.open(`
        <div class="modal-header">
          <h2>+ Νέα Υπολίστα Επιμέτρησης</h2>
          <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
        </div>
        <form id="sk-new-sheet-form">
          <div class="form-row">
            <label class="form-label" for="sk-ns-name">Όνομα Υπολίστας / Τμήματος *</label>
            <input id="sk-ns-name" class="form-input" required placeholder="π.χ. Κάτω Αριστερά / Διαμ. Α2 / Φωτιστικά + Άλλα" autofocus />
          </div>
          <div class="form-row">
            <label class="form-label" for="sk-ns-rooms">Αρχικοί Χώροι (χωρισμένοι με κόμμα)</label>
            <input id="sk-ns-rooms" class="form-input" value="${S.escapeHtml(sampleRooms)}" placeholder="π.χ. Σαλόνι-Κουζίνα, Δωμάτιο, WC, Έξω" />
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
            <button type="submit" class="btn btn-primary">Δημιουργία Υπολίστας</button>
          </div>
        </form>
      `, (dialog) => {
        dialog.querySelector('#sk-new-sheet-form').addEventListener('submit', (e) => {
          e.preventDefault();
          const name = dialog.querySelector('#sk-ns-name').value.trim();
          const roomsRaw = dialog.querySelector('#sk-ns-rooms').value.trim();
          const rooms = roomsRaw
            ? roomsRaw.split(',').map((x) => x.trim()).filter(Boolean)
            : ['Χώρος 1'];
          if (!name) return;
          const sh = createEmptySheet(name, rooms);
          socketData.sheets.push(sh);
          socketData.activeSheetId = sh.id;
          S.persist();
          window.AppModals.close();
          window.App.render();
          window.App.toast(`Δημιουργήθηκε υπολίστα: ${name}`);
        });
      });
    });

    // Print buttons
    const printSheetBtn = container.querySelector('#sk-print-sheet');
    if (printSheetBtn && activeSheet) {
      printSheetBtn.addEventListener('click', () => {
        window.AppPrint.printReport(project, 'sockets_sheet', { sheetId: activeSheet.id });
      });
    }
    container.querySelector('#sk-print-all').addEventListener('click', () => {
      window.AppPrint.printReport(project, 'sockets_all');
    });

    // Export CSV
    container.querySelector('#sk-export-csv').addEventListener('click', () => {
      exportCsv(project, socketData, isAggregate, activeSheet);
    });

    // Bind events for active sublist editing
    if (!isAggregate && activeSheet) {
      bindSublistEvents(container, project, socketData, activeSheet);
    }
  }

  function renderAggregateHtml(socketData, agg) {
    const sheets = socketData.sheets || [];
    const okMatch = agg.totalMechanisms === agg.totalFrameSlots;

    return `
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">📊 Σύνολο Έργου — Όλες οι Υπολίστες Μαζί (${sheets.length})</h3>
            <p class="card-subtitle">Εμφανίζονται μόνο τα υλικά που έχουν ποσότητα &gt; 0</p>
          </div>
          <span class="pill ${okMatch ? 'pill-green' : 'pill-rose'}">
            ${okMatch ? '✓' : '⚠️'} Μηχανισμοί: ${agg.totalMechanisms} | Θέσεις Πλαισίων: ${agg.totalFrameSlots}
          </span>
        </div>

        <div class="table-wrap">
          <table class="data-table">
            <thead>
              <tr>
                <th>Υλικό / Είδος</th>
                ${sheets.map((sh) => `<th class="num">${S.escapeHtml(sh.name)}</th>`).join('')}
                <th class="num" style="background:#eff6ff; color:#1d4ed8;">ΣΥΝΟΛΟ</th>
              </tr>
            </thead>
            <tbody>
              ${STANDARD_GROUPS.map((g) => {
                const nonZero = g.items.filter((it) => (agg.stdTotals[it.key] || 0) > 0);
                if (!nonZero.length) return '';
                return `
                  <tr style="background:var(--surface-alt);">
                    <td colspan="${sheets.length + 2}" style="font-weight:800; font-size:0.78rem; color:var(--ink-secondary); letter-spacing:0.03em;">
                      ${g.title}
                    </td>
                  </tr>
                  ${nonZero.map((it) => `
                    <tr>
                      <td><strong>${S.escapeHtml(it.label)}</strong></td>
                      ${sheets.map((sh) => {
                        const v = agg.perSheetTotals[sh.id].rowTotals[it.key] || 0;
                        return `<td class="num" style="color:${v ? 'var(--ink)' : 'var(--ink-muted)'};">${v || '—'}</td>`;
                      }).join('')}
                      <td class="num" style="background:#eff6ff; font-weight:800; color:#1d4ed8;">${agg.stdTotals[it.key]}</td>
                    </tr>
                  `).join('')}
                `;
              }).join('')}

              ${agg.customList.length > 0 ? `
                <tr style="background:var(--surface-alt);">
                  <td colspan="${sheets.length + 2}" style="font-weight:800; font-size:0.78rem; color:var(--ink-secondary);">
                    ΕΠΙΠΛΕΟΝ ΥΛΙΚΑ / ΦΩΤΙΣΤΙΚΑ &amp; ΑΛΛΑ
                  </td>
                </tr>
                ${agg.customList.map((ci) => `
                  <tr>
                    <td><strong>${S.escapeHtml(ci.label)}</strong></td>
                    ${sheets.map((sh) => {
                      const v = ci.perSheet[sh.id] || 0;
                      return `<td class="num">${v || '—'}</td>`;
                    }).join('')}
                    <td class="num" style="background:#eff6ff; font-weight:800; color:#1d4ed8;">${ci.total}</td>
                  </tr>
                `).join('')}
              ` : ''}

              ${agg.totalMechanisms === 0 && agg.totalFrameSlots === 0 && agg.customList.length === 0 ? `
                <tr><td colspan="${sheets.length + 2}" style="text-align:center; padding:18px; color:var(--ink-muted);">Δεν έχουν συμπληρωθεί ποσότητες ακόμα.</td></tr>
              ` : ''}
            </tbody>
          </table>
        </div>
      </section>
    `;
  }

  function renderSublistHtml(sheet, st) {
    const rooms = sheet.rooms || [];
    const okTotal = st.totalMechanisms === st.totalFrameSlots;

    return `
      <section class="card">
        <div class="card-header" style="margin-bottom:10px;">
          <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
            <input id="sk-sheet-name" class="form-input" style="width:200px; font-weight:700; padding:5px 9px;" value="${S.escapeHtml(sheet.name)}" title="Όνομα Υπολίστας" />
            <input id="sk-sheet-date" type="date" class="form-input" style="width:145px; padding:5px 8px;" value="${S.escapeHtml(sheet.date || S.todayISO())}" />
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            <button type="button" id="sk-toggle-nonzero" class="btn btn-xs ${onlyNonZeroView ? 'btn-primary' : 'btn-outline'}">
              ${onlyNonZeroView ? '👁️ Όλα τα Υλικά' : '🔎 Μόνο Ποσότητα > 0'}
            </button>
            <button type="button" id="sk-add-room" class="btn btn-outline btn-xs">+ Χώρος</button>
            <button type="button" id="sk-del-sheet" class="btn btn-danger-soft btn-xs" title="Διαγραφή Υπολίστας">🗑️</button>
          </div>
        </div>

        <!-- Mechanism vs Frame Validation Banner -->
        <div style="display:flex; flex-wrap:wrap; gap:8px; align-items:center; margin-bottom:10px; padding:8px 12px; border-radius:8px; background:${okTotal ? '#ecfdf5' : '#fff1f2'}; border:1px solid ${okTotal ? '#a7f3d0' : '#fecdd3'}; font-size:0.82rem;">
          <strong>${okTotal ? '✅ Συμφωνία Μηχανισμών &amp; Πλαισίων:' : '⚠️ Διαφορά Μηχανισμών vs Πλαισίων:'}</strong>
          <span>Μηχανισμοί: <strong>${st.totalMechanisms}</strong></span>
          <span>•</span>
          <span>Θέσεις Πλαισίων: <strong>${st.totalFrameSlots}</strong></span>
          ${!okTotal ? `<span class="pill pill-rose" style="font-size:0.74rem;">Διαφορά: ${st.totalMechanisms - st.totalFrameSlots}</span>` : ''}
        </div>

        <div class="table-wrap">
          <table class="data-table" style="font-size:0.84rem;">
            <thead>
              <tr>
                <th style="min-width:190px;">Τύπος Υλικού</th>
                ${rooms.map((rm, rIdx) => `
                  <th style="min-width:95px; padding:4px 5px;">
                    <div style="display:flex; align-items:center; gap:3px;">
                      <input type="text" class="form-input" data-room-rename="${rIdx}" value="${S.escapeHtml(rm)}" style="padding:3px 5px; font-size:0.78rem; font-weight:700; text-align:center;" />
                      ${rooms.length > 1 ? `<button type="button" class="btn btn-danger-soft btn-xs" data-room-del="${rIdx}" style="padding:2px 5px; font-size:0.68rem;" title="Αφαίρεση χώρου">×</button>` : ''}
                    </div>
                  </th>
                `).join('')}
                <th class="num" style="min-width:65px; background:#eff6ff; color:#1d4ed8;">Σύνολο</th>
              </tr>
            </thead>
            <tbody>
              ${STANDARD_GROUPS.map((g) => {
                const visibleItems = onlyNonZeroView
                  ? g.items.filter((it) => (st.rowTotals[it.key] || 0) > 0)
                  : g.items;
                if (!visibleItems.length) return '';
                return `
                  <tr style="background:var(--surface-alt);">
                    <td colspan="${rooms.length + 2}" style="font-weight:800; font-size:0.76rem; color:var(--ink-secondary); letter-spacing:0.03em; padding:6px 8px;">
                      ${g.title}
                    </td>
                  </tr>
                  ${visibleItems.map((it) => {
                    const tot = st.rowTotals[it.key] || 0;
                    return `
                      <tr style="${tot > 0 ? 'background:#f8fafc;' : ''}">
                        <td style="padding:5px 8px; font-weight:${tot > 0 ? '700' : '500'};">${S.escapeHtml(it.label)}</td>
                        ${rooms.map((_, rIdx) => {
                          const v = getQty(sheet.quantities, it.key, rIdx);
                          return `
                            <td style="padding:3px 4px; text-align:center;">
                              <input type="number" min="0" step="1" class="form-input" data-sk-cell="${it.key}" data-sk-room="${rIdx}" value="${v || ''}" placeholder="0" style="width:62px; padding:4px 6px; text-align:center; margin:0 auto; font-weight:${v > 0 ? '700' : '400'}; background:${v > 0 ? '#eff6ff' : '#fff'};" />
                            </td>
                          `;
                        }).join('')}
                        <td class="num" style="font-weight:800; color:${tot > 0 ? '#1d4ed8' : 'var(--ink-muted)'}; background:#eff6ff;">
                          ${tot || '0'}
                        </td>
                      </tr>
                    `;
                  }).join('')}
                  ${g.id === 'misc' ? `
                    <tr style="background:#f1f5f9; font-weight:700;">
                      <td style="padding:6px 8px;">Σύνολο Μηχανισμών</td>
                      ${rooms.map((_, rIdx) => `<td class="num" style="text-align:center;">${st.mechByRoom[rIdx]}</td>`).join('')}
                      <td class="num" style="background:#dbeafe; color:#1e40af;">${st.totalMechanisms}</td>
                    </tr>
                  ` : ''}
                  ${g.id === 'frames' ? `
                    <tr style="background:#f1f5f9; font-weight:700;">
                      <td style="padding:6px 8px;">Έλεγχος Θέσεων Πλαισίων</td>
                      ${rooms.map((_, rIdx) => {
                        const eq = st.mechByRoom[rIdx] === st.frameSlotsByRoom[rIdx];
                        return `<td class="num" style="text-align:center; color:${eq ? '#059669' : '#e11d48'};">${st.frameSlotsByRoom[rIdx]} ${eq ? '✓' : '⚠️'}</td>`;
                      }).join('')}
                      <td class="num" style="background:${okTotal ? '#dcfce7' : '#ffe4e6'}; color:${okTotal ? '#065f46' : '#9f1239'};">${st.totalFrameSlots} ${okTotal ? '✓' : '⚠️'}</td>
                    </tr>
                  ` : ''}
                `;
              }).join('')}

              <!-- Custom Extra Items / Blank Slots -->
              <tr style="background:var(--surface-alt);">
                <td colspan="${rooms.length + 2}" style="font-weight:800; font-size:0.76rem; color:var(--ink-secondary); padding:6px 8px;">
                  ΕΠΙΠΛΕΟΝ ΥΛΙΚΑ (Κενές θέσεις — π.χ. Exit, Κουδούνι, Εξαεριστήρας WC, Dimmer)
                </td>
              </tr>
              ${(sheet.customItems || []).map((ci) => {
                const tot = st.customTotals[ci.id] || 0;
                if (onlyNonZeroView && tot <= 0) return '';
                return `
                  <tr>
                    <td style="padding:4px 6px;">
                      <div style="display:flex; gap:4px; align-items:center;">
                        <input type="text" class="form-input" data-ci-label="${ci.id}" value="${S.escapeHtml(ci.label)}" placeholder="Γράψτε επιπλέον υλικό..." style="padding:4px 7px; font-size:0.82rem;" />
                        <label title="Μετράει ως μηχανισμός σε πλαίσιο" style="font-size:0.7rem; white-space:nowrap; color:var(--ink-muted); display:inline-flex; align-items:center; gap:2px; cursor:pointer;">
                          <input type="checkbox" data-ci-mech="${ci.id}" ${ci.isMechanism ? 'checked' : ''} /> Πλ.
                        </label>
                        <button type="button" class="btn btn-danger-soft btn-xs" data-ci-del="${ci.id}" style="padding:2px 5px;">×</button>
                      </div>
                    </td>
                    ${rooms.map((_, rIdx) => {
                      const v = Number(ci.quantities && ci.quantities[rIdx]) || 0;
                      return `
                        <td style="padding:3px 4px; text-align:center;">
                          <input type="number" min="0" step="1" class="form-input" data-ci-cell="${ci.id}" data-ci-room="${rIdx}" value="${v || ''}" placeholder="0" style="width:62px; padding:4px 6px; text-align:center; margin:0 auto; font-weight:${v > 0 ? '700' : '400'};" />
                        </td>
                      `;
                    }).join('')}
                    <td class="num" style="font-weight:800; background:#eff6ff; color:${tot > 0 ? '#1d4ed8' : 'var(--ink-muted)'};">${tot || '0'}</td>
                  </tr>
                `;
              }).join('')}
            </tbody>
          </table>
        </div>

        <div style="margin-top:10px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
          <button type="button" id="sk-add-custom-item" class="btn btn-outline btn-sm">+ Προσθήκη Κενής Θέσης Υλικού</button>
          <span style="font-size:0.75rem; color:var(--ink-muted);">
            Συμβουλή: Τικάρετε «Πλ.» σε ένα επιπλέον υλικό μόνο αν μπαίνει μέσα σε πλαίσιο διακόπτη (π.χ. Dimmer, Θερμοστάτης χωνευτός).
          </span>
        </div>
      </section>
    `;
  }

  function bindSublistEvents(container, project, socketData, sheet) {
    container.querySelector('#sk-sheet-name').addEventListener('change', (e) => {
      const nv = e.target.value.trim();
      if (nv) {
        sheet.name = nv;
        S.persist();
        window.App.render();
      }
    });

    container.querySelector('#sk-sheet-date').addEventListener('change', (e) => {
      sheet.date = e.target.value || S.todayISO();
      S.persist();
    });

    container.querySelector('#sk-toggle-nonzero').addEventListener('click', () => {
      onlyNonZeroView = !onlyNonZeroView;
      window.App.render();
    });

    container.querySelector('#sk-add-room').addEventListener('click', () => {
      const nextName = prompt('Όνομα νέου χώρου (π.χ. Σοφίτα, Κουζίνα, Μπαλκόνι):', `Χώρος ${sheet.rooms.length + 1}`);
      if (!nextName || !nextName.trim()) return;
      sheet.rooms.push(nextName.trim());
      S.persist();
      window.App.render();
    });

    container.querySelectorAll('[data-room-rename]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const idx = Number(inp.getAttribute('data-room-rename'));
        const nv = inp.value.trim();
        if (nv) {
          sheet.rooms[idx] = nv;
          S.persist();
        }
      });
    });

    container.querySelectorAll('[data-room-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.getAttribute('data-room-del'));
        if (!confirm(`Να αφαιρεθεί ο χώρος «${sheet.rooms[idx]}»;`)) return;
        sheet.rooms.splice(idx, 1);
        // Re-index quantities map for shifted columns
        const shiftMap = (qMap) => {
          const next = {};
          Object.keys(qMap || {}).forEach((k) => {
            const oldR = Number(k);
            if (oldR < idx) next[oldR] = qMap[k];
            else if (oldR > idx) next[oldR - 1] = qMap[k];
          });
          return next;
        };
        Object.keys(sheet.quantities || {}).forEach((itemKey) => {
          sheet.quantities[itemKey] = shiftMap(sheet.quantities[itemKey]);
        });
        (sheet.customItems || []).forEach((ci) => {
          ci.quantities = shiftMap(ci.quantities);
        });
        S.persist();
        window.App.render();
      });
    });

    container.querySelector('#sk-del-sheet').addEventListener('click', () => {
      if (socketData.sheets.length <= 1) {
        window.App.toast('Πρέπει να υπάρχει τουλάχιστον μία υπολίστα');
        return;
      }
      if (!confirm(`Να διαγραφεί η υπολίστα «${sheet.name}»;`)) return;
      socketData.sheets = socketData.sheets.filter((s) => s.id !== sheet.id);
      socketData.activeSheetId = socketData.sheets[0].id;
      S.persist();
      window.App.render();
    });

    // Standard cells
    container.querySelectorAll('[data-sk-cell]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const key = inp.getAttribute('data-sk-cell');
        const rIdx = Number(inp.getAttribute('data-sk-room'));
        setQty(sheet.quantities, key, rIdx, inp.value);
        socketData.updatedAt = Date.now();
        project.updatedAt = new Date().toISOString();
        S.persist();
        window.App.render();
      });
    });

    // Custom item label, checkbox, quantities, delete
    container.querySelectorAll('[data-ci-label]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const ci = (sheet.customItems || []).find((x) => x.id === inp.getAttribute('data-ci-label'));
        if (ci) {
          ci.label = inp.value.trim();
          S.persist();
        }
      });
    });

    container.querySelectorAll('[data-ci-mech]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const ci = (sheet.customItems || []).find((x) => x.id === chk.getAttribute('data-ci-mech'));
        if (ci) {
          ci.isMechanism = chk.checked;
          S.persist();
          window.App.render();
        }
      });
    });

    container.querySelectorAll('[data-ci-cell]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const ci = (sheet.customItems || []).find((x) => x.id === inp.getAttribute('data-ci-cell'));
        const rIdx = Number(inp.getAttribute('data-ci-room'));
        if (ci) {
          if (!ci.quantities) ci.quantities = {};
          const num = Number(inp.value) || 0;
          if (num <= 0) delete ci.quantities[rIdx];
          else ci.quantities[rIdx] = num;
          socketData.updatedAt = Date.now();
          project.updatedAt = new Date().toISOString();
          S.persist();
          window.App.render();
        }
      });
    });

    container.querySelectorAll('[data-ci-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-ci-del');
        sheet.customItems = (sheet.customItems || []).filter((x) => x.id !== id);
        socketData.updatedAt = Date.now();
        project.updatedAt = new Date().toISOString();
        S.persist();
        window.App.render();
      });
    });

    container.querySelector('#sk-add-custom-item').addEventListener('click', () => {
      if (!Array.isArray(sheet.customItems)) sheet.customItems = [];
      sheet.customItems.push({ id: S.uid('skc'), label: '', isMechanism: false, quantities: {} });
      S.persist();
      window.App.render();
    });
  }

  return {
    STANDARD_GROUPS,
    ALL_STANDARD_ITEMS,
    ensureSocketData,
    createEmptySheet,
    computeSheetStats,
    computeProjectAggregate,
    getQty,
    render
  };
})();
