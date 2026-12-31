/* =========================================================
   State Engine — Αποθήκη Έδρας (Sync-Ready Schema)
   Formula per item:
   Indicative Balance = Invoices/Manual In
                      - Project Transfers ("Από Έδρα" from Ημερολόγιο)
                      - Daily Jobs (myTimologio)
                      - Manual Out
                      ± Manual Adjustments
   ========================================================= */

window.ApothikiState = (function () {
  const SStore = window.ApothikiStorage;
  const Xlsx = window.ApothikiXlsx;

  const VARIANT_PRESETS = {
    wires: [
      { label: 'Καφέ', color: '#92400e' },
      { label: 'Μπλε', color: '#2563eb' },
      { label: 'Κιτρινοπράσινο', color: '#84cc16' },
      { label: 'Μαύρο', color: '#1f2937' },
      { label: 'Γκρι', color: '#64748b' },
      { label: 'Λευκό', color: '#e2e8f0' },
      { label: 'Κόκκινο', color: '#dc2626' }
    ],
    switches: [
      { label: 'Λευκό', color: '#e2e8f0' },
      { label: 'Ανθρακί', color: '#334155' },
      { label: 'Σαμπανί', color: '#d4af37' },
      { label: 'Ασημί', color: '#94a3b8' },
      { label: 'Μαύρο', color: '#111827' }
    ],
    lighting: [
      { label: '3000K Θερμό', color: '#f59e0b' },
      { label: '4000K Φυσικό', color: '#fde68a' },
      { label: '6000K Ψυχρό', color: '#38bdf8' }
    ]
  };

  function detectVariantFromText(text) {
    const low = Xlsx.normalizeText(text || '');
    if (!low) return null;
    const B = '(?:^|[\\s,./()\\-_])';
    const E = '(?=$|[\\s,./()\\-_])';
    const rules = [
      { re: new RegExp(`κιτρινοπρασ|κιτρ\\.?\\/?πρασ|γειωσ|y\\/g|yellow.?green`), label: 'Κιτρινοπράσινο', color: '#84cc16' },
      { re: new RegExp(`${B}(?:καφε|brown)${E}`), label: 'Καφέ', color: '#92400e' },
      { re: new RegExp(`${B}(?:μπλε|blue)${E}`), label: 'Μπλε', color: '#2563eb' },
      { re: new RegExp(`${B}(?:μαυρ[οη]?|black)${E}`), label: 'Μαύρο', color: '#1f2937' },
      { re: new RegExp(`${B}(?:γκρι|grey|gray)${E}`), label: 'Γκρι', color: '#64748b' },
      { re: new RegExp(`${B}(?:ανθρακ[ιη]?|anthracite)${E}`), label: 'Ανθρακί', color: '#334155' },
      { re: new RegExp(`${B}(?:σαμπαν[ιη]?|champagne)${E}`), label: 'Σαμπανί', color: '#d4af37' },
      { re: new RegExp(`${B}(?:ασημ[ιη]?|silver)${E}`), label: 'Ασημί', color: '#94a3b8' },
      { re: new RegExp(`${B}(?:κοκκιν[οη]?|red)${E}`), label: 'Κόκκινο', color: '#dc2626' },
      { re: new RegExp(`${B}(?:λευκ[οη]?|ασπρ[οη]?|white)${E}`), label: 'Λευκό', color: '#e2e8f0' },
      { re: new RegExp(`${B}3000\\s*k${E}`), label: '3000K Θερμό', color: '#f59e0b' },
      { re: new RegExp(`${B}4000\\s*k${E}`), label: '4000K Φυσικό', color: '#fde68a' },
      { re: new RegExp(`${B}(?:6000|6500)\\s*k${E}`), label: '6000K Ψυχρό', color: '#38bdf8' }
    ];
    for (let i = 0; i < rules.length; i++) {
      if (rules[i].re.test(low)) return { label: rules[i].label, color: rules[i].color };
    }
    return null;
  }

  function computeVariantsSummary(item, totalBalance) {
    const list = (item && Array.isArray(item.variants))
      ? item.variants.filter((v) => v && String(v.label || '').trim())
      : [];
    const assignedSum = Math.round(list.reduce((s, v) => s + (Number(v.qty) || 0), 0) * 1000) / 1000;
    const bal = Math.round((Number(totalBalance) || 0) * 1000) / 1000;
    const unassigned = Math.round((bal - assignedSum) * 1000) / 1000;
    return {
      hasVariants: list.length > 0,
      variants: list,
      assignedSum,
      unassigned
    };
  }

  function adjustItemVariant(item, label, qtyDelta, color) {
    if (!item || !label) return false;
    const cleanLabel = String(label).trim();
    const delta = Number(qtyDelta) || 0;
    if (!cleanLabel || delta === 0) return false;
    if (!Array.isArray(item.variants)) item.variants = [];
    const norm = Xlsx.normalizeText(cleanLabel);
    let found = item.variants.find((v) => Xlsx.normalizeText(v.label) === norm);
    if (found) {
      found.qty = Math.max(0, Math.round(((Number(found.qty) || 0) + delta) * 1000) / 1000);
      if (color && !found.color) found.color = color;
    } else if (delta > 0) {
      item.variants.push({
        label: cleanLabel,
        qty: Math.round(delta * 1000) / 1000,
        color: color || '#64748b'
      });
    }
    item.updatedAt = new Date().toISOString();
    return true;
  }

  function setItemVariants(itemId, variantsArray, syncTotalBalance) {
    const item = state.items.find((i) => i.id === itemId);
    if (!item) return null;
    const cleaned = (Array.isArray(variantsArray) ? variantsArray : [])
      .map((v) => ({
        label: String((v && v.label) || '').trim(),
        qty: Math.max(0, Math.round((Number(v && v.qty) || 0) * 1000) / 1000),
        color: String((v && v.color) || '#64748b'),
        minThreshold: Math.max(0, Number(v && v.minThreshold) || 0),
        desiredOrderQty: Math.max(0, Number(v && v.desiredOrderQty) || 0)
      }))
      .filter((v) => v.label);
    item.variants = cleaned;
    item.updatedAt = new Date().toISOString();
    if (syncTotalBalance) {
      const sum = Math.round(cleaned.reduce((s, v) => s + v.qty, 0) * 1000) / 1000;
      setDirectBalance(item.id, sum, 'Ενημέρωση υπολοίπου από υποείδη/παραλλαγές');
    } else {
      persist();
    }
    return item;
  }

  function setVariantThreshold(itemId, variantIndex, minThreshold) {
    const item = state.items.find((i) => i.id === itemId);
    if (!item || !Array.isArray(item.variants) || !item.variants[variantIndex]) return null;
    item.variants[variantIndex].minThreshold = Math.max(0, Number(minThreshold) || 0);
    item.updatedAt = new Date().toISOString();
    persist();
    return item.variants[variantIndex];
  }

  function setVariantDesiredOrderQty(itemId, variantIndex, orderQty) {
    const item = state.items.find((i) => i.id === itemId);
    if (!item || !Array.isArray(item.variants) || !item.variants[variantIndex]) return null;
    item.variants[variantIndex].desiredOrderQty = Math.max(0, Number(orderQty) || 0);
    item.updatedAt = new Date().toISOString();
    persist();
    return item.variants[variantIndex];
  }

  function applyThresholdToAllVariants(itemId, minThreshold) {
    const item = state.items.find((i) => i.id === itemId);
    if (!item || !Array.isArray(item.variants) || item.variants.length === 0) return false;
    const thr = Math.max(0, Number(minThreshold) || 0);
    item.variants.forEach((v) => {
      if (v && String(v.label || '').trim()) v.minThreshold = thr;
    });
    item.updatedAt = new Date().toISOString();
    persist();
    return true;
  }

  function computeLowStockAlerts(stockObj) {
    const stock = stockObj || computeStock();
    const alerts = [];
    let monitoredCount = 0;

    (stock.rows || []).forEach((row) => {
      const it = row.item;
      const pThr = Number(it.minThreshold) || 0;
      const variants = Array.isArray(it.variants)
        ? it.variants.filter((v) => v && String(v.label || '').trim())
        : [];
      const hasVarThresholds = variants.some((v) => (Number(v.minThreshold) || 0) > 0);

      if (variants.length > 0) {
        // Per-variant thresholds (if any variant has its own minThreshold, check each;
        // if parent minThreshold > 0 and NO variant has an explicit threshold yet, ALSO check each variant against parent threshold so users never miss a depleted color!)
        variants.forEach((v, vIdx) => {
          const ownThr = Number(v.minThreshold) || 0;
          const effThr = ownThr > 0 ? ownThr : (!hasVarThresholds && pThr > 0 ? pThr : 0);
          if (effThr > 0) {
            monitoredCount++;
            const vQty = Math.round((Number(v.qty) || 0) * 1000) / 1000;
            if (vQty <= effThr) {
              alerts.push({
                alertKey: `${it.id}::v::${vIdx}`,
                kind: 'variant',
                itemId: it.id,
                variantIndex: vIdx,
                variantLabel: v.label,
                variantColor: v.color || '#64748b',
                inheritedParentThr: ownThr <= 0 && pThr > 0,
                code: it.code || '',
                description: `${it.description} — ${v.label}`,
                parentDescription: it.description,
                unit: it.unit || 'ΤΕΜ',
                balance: vQty,
                minThreshold: effThr,
                desiredOrderQty: Number(v.desiredOrderQty) || 0,
                row
              });
            }
          }
        });

        // Also alert parent if parent threshold is explicitly set AND total balance <= parent threshold (when variants have their own thresholds)
        if (pThr > 0 && hasVarThresholds) {
          monitoredCount++;
          if (row.balance <= pThr) {
            alerts.push({
              alertKey: it.id,
              kind: 'item',
              itemId: it.id,
              variantIndex: -1,
              variantLabel: '',
              variantColor: '',
              code: it.code || '',
              description: `${it.description} (Σύνολο)`,
              parentDescription: it.description,
              unit: it.unit || 'ΤΕΜ',
              balance: row.balance,
              minThreshold: pThr,
              desiredOrderQty: Number(it.desiredOrderQty) || 0,
              row
            });
          }
        }
      } else if (pThr > 0) {
        monitoredCount++;
        if (row.balance <= pThr) {
          alerts.push({
            alertKey: it.id,
            kind: 'item',
            itemId: it.id,
            variantIndex: -1,
            variantLabel: '',
            variantColor: '',
            code: it.code || '',
            description: it.description,
            parentDescription: it.description,
            unit: it.unit || 'ΤΕΜ',
            balance: row.balance,
            minThreshold: pThr,
            desiredOrderQty: Number(it.desiredOrderQty) || 0,
            row
          });
        }
      }
    });

    alerts.sort((a, b) => (a.balance - a.minThreshold) - (b.balance - b.minThreshold));
    return { alerts, monitoredCount };
  }

  const MOVEMENT_META = {
    invoice_in: { label: '📥 Τιμολόγιο Αγοράς', pill: 'pill-green', sign: '+' },
    manual_in: { label: '➕ Χειροκίνητη Εισαγωγή', pill: 'pill-blue', sign: '+' },
    project_return_in: { label: '↩️ Επιστροφή από Έργο', pill: 'pill-green', sign: '+' },
    project_edra_out: { label: '🏗️ Μεταφορά σε Έργο (Έδρα)', pill: 'pill-amber', sign: '−' },
    project_direct_out: { label: '🚚 Απευθείας Τιμολόγιο σε Έργο', pill: 'pill-amber', sign: '−' },
    mytimologio_out: { label: '🔧 Καθημερινή Εργασία (myTimologio)', pill: 'pill-violet', sign: '−' },
    manual_out: { label: '📤 Εξαγωγή Εκτός Έργου', pill: 'pill-rose', sign: '−' },
    manual_adjust: { label: '⚖️ Χειροκίνητη Διόρθωση', pill: 'pill-slate', sign: '±' }
  };

  function uid(prefix) {
    return (prefix || 'ap') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatDateGR(iso) {
    if (!iso) return '—';
    const p = String(iso).slice(0, 10).split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
  }

  function formatMoney(v) {
    return (Number(v) || 0).toLocaleString('el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  }

  function formatQty(v) {
    const n = Number(v) || 0;
    return Number.isInteger(n) ? String(n) : n.toLocaleString('el-GR', { maximumFractionDigits: 2 });
  }

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  let state = null;

  function defaultCatalog() {
    if (window.DefaultMaterialCatalog && Array.isArray(window.DefaultMaterialCatalog.items)) {
      return {
        sourceFile: window.DefaultMaterialCatalog.sourceFile || 'Basi_Timon_2026_v28.xlsx',
        updatedAt: window.DefaultMaterialCatalog.updatedAt || todayISO(),
        items: window.DefaultMaterialCatalog.items.slice()
      };
    }
    return { sourceFile: '', updatedAt: '', items: [] };
  }

  function createInitialState() {
    return {
      version: 1,
      activeTab: 'stock',
      items: [],          // { id, code, barcode, description, category, unit, unitNetPrice, minThreshold, updatedAt }
      movements: [],      // { id, itemId, code, description, unit, type, qtyDelta, date, sourceApp, sourceRef, note, createdAt, updatedAt }
      pendingReceipts: [],// Future-ready queue for Photo/Barcode/AI-Vision -> «Προς Παραλαβή» confirmation
      deletedAtMap: {},   // timestamped tombstones for strict 2-way Cloud sync
      deletedIds: [],     // backwards-compatible tombstone array
      catalog: defaultCatalog(),
      settings: { geminiApiKey: '', autoYearlyReset: true },
      cleanupVersion: 1,
      syncCutoffDate: '2026-12-12',
      syncCutoffAt: 0,
      lastAnnualResetYear: new Date().getFullYear(),
      yearlyArchives: [],
      lastSyncImerologio: '',
      lastSyncMyTimologio: '',
      updatedAt: new Date().toISOString()
    };
  }

  let pendingAnnualResetNotice = '';

  function consumeAnnualResetNotice() {
    const msg = pendingAnnualResetNotice;
    pendingAnnualResetNotice = '';
    return msg;
  }

  function resetWarehouseCounters(opts) {
    if (!state) return null;
    const mode = (opts && opts.mode) || 'keep_positive'; // 'negatives_only' | 'keep_positive' | 'full_zero'
    const cutoffDate = (opts && opts.cutoffDate) || todayISO();
    const cutoffAt = (opts && typeof opts.cutoffAt === 'number') ? opts.cutoffAt : Date.now();
    const reason = (opts && opts.reason) || (mode === 'negatives_only'
      ? `Μηδενισμός μόνο αρνητικών (< 0 → 0) (${formatDateGR(cutoffDate)})`
      : (mode === 'full_zero'
        ? `Πλήρης μηδενισμός αποθήκης (${formatDateGR(cutoffDate)})`
        : `Μηδενισμός εξαγωγών & αρνητικών (${formatDateGR(cutoffDate)})`));

    const prevStock = computeStock();
    const prevMovCount = (state.movements || []).length;
    const negRows = prevStock.rows.filter((r) => !r.isCatalogBase && r.balance < -0.0001);
    const negCleared = negRows.length;

    // Gentle mode: ONLY bring negative balances (< 0) up to 0 without deleting ANY item or history!
    if (mode === 'negatives_only') {
      negRows.forEach((r) => {
        addMovement({
          itemId: r.item.id,
          type: 'manual_adjust',
          qtyDelta: Math.abs(r.balance),
          date: cutoffDate,
          sourceApp: 'apothiki',
          note: `Μηδενισμός αρνητικού υπολοίπου (${formatQty(r.balance)} → 0)`
        });
      });
      state.syncCutoffDate = cutoffDate;
      state.syncCutoffAt = cutoffAt;
      if (!Array.isArray(state.yearlyArchives)) state.yearlyArchives = [];
      state.yearlyArchives.unshift({
        id: uid('arch'),
        closedAt: new Date().toISOString(),
        cutoffDate,
        mode,
        reason,
        yearClosed: new Date().getFullYear(),
        movementsCleared: 0,
        negativeItemsCleared: negCleared,
        positiveValueNet: Math.round(prevStock.totalPositiveValueNet * 100) / 100
      });
      if (state.yearlyArchives.length > 15) state.yearlyArchives = state.yearlyArchives.slice(0, 15);
      persist();
      return {
        ok: true,
        mode,
        cutoffDate,
        cutoffAt,
        prevMovCount: 0,
        negCleared,
        carriedForward: prevStock.rows.filter((r) => r.balance > 0).length
      };
    }

    // Archive lightweight period snapshot
    if (!Array.isArray(state.yearlyArchives)) state.yearlyArchives = [];
    state.yearlyArchives.unshift({
      id: uid('arch'),
      closedAt: new Date().toISOString(),
      cutoffDate,
      mode,
      reason,
      yearClosed: (opts && opts.yearClosed) || new Date().getFullYear(),
      movementsCleared: prevMovCount,
      negativeItemsCleared: negCleared,
      positiveValueNet: Math.round(prevStock.totalPositiveValueNet * 100) / 100
    });
    if (state.yearlyArchives.length > 15) state.yearlyArchives = state.yearlyArchives.slice(0, 15);

    // Tombstone EVERY old movement (& its sourceRef) with REAL timestamp so Cloud Sync never resurrects them!
    (state.movements || []).forEach((mv) => {
      if (mv && mv.id) markDeleted(mv.id);
      if (mv && mv.sourceRef) markDeleted('sourceRef:' + mv.sourceRef);
    });
    state.movements = [];

    let carriedForward = 0;
    if (mode === 'keep_positive') {
      const openYr = cutoffDate.slice(0, 4);
      prevStock.rows.forEach((r) => {
        if (!r.isCatalogBase && r.balance > 0.0001) {
          const isAnnual = Boolean(opts && opts.isAnnualRollover);
          addMovement({
            customId: isAnnual ? `mov_open_${openYr}_${r.item.id}` : '',
            itemId: r.item.id,
            type: 'manual_adjust',
            qtyDelta: r.balance,
            date: cutoffDate,
            sourceApp: 'apothiki',
            sourceRef: isAnnual ? `annual_open_${openYr}_${r.item.id}` : '',
            note: isAnnual
              ? `Υπόλοιπο έναρξης έτους ${openYr}`
              : `Μεταφορά θετικού υπολοίπου (${formatDateGR(cutoffDate)})`
          });
          carriedForward++;
        }
      });
    }

    state.syncCutoffDate = cutoffDate;
    state.syncCutoffAt = cutoffAt;
    if (opts && opts.isAnnualRollover) {
      state.lastAnnualResetYear = Number(cutoffDate.slice(0, 4)) || new Date().getFullYear();
    }
    persist();
    return {
      ok: true,
      mode,
      cutoffDate,
      cutoffAt,
      prevMovCount,
      negCleared,
      carriedForward
    };
  }

  function checkAutoAnnualReset() {
    if (!state) return false;
    const nowYear = new Date().getFullYear();
    if (!state.settings || typeof state.settings !== 'object') state.settings = { geminiApiKey: '', autoYearlyReset: true };
    if (typeof state.settings.autoYearlyReset !== 'boolean') state.settings.autoYearlyReset = true;
    if (!state.lastAnnualResetYear) {
      state.lastAnnualResetYear = nowYear;
      persist();
      return false;
    }
    if (state.settings.autoYearlyReset && nowYear > Number(state.lastAnnualResetYear)) {
      const closedYear = Number(state.lastAnnualResetYear);
      const res = resetWarehouseCounters({
        mode: 'keep_positive',
        cutoffDate: `${nowYear}-01-01`,
        cutoffAt: 0,
        reason: `Αυτόματος ετήσιος μηδενισμός 1/1/${nowYear}`,
        isAnnualRollover: true,
        yearClosed: closedYear
      });
      pendingAnnualResetNotice = `🎉 Καλή Χρονιά ${nowYear}! Μηδενίστηκαν οι περσινές εξαγωγές & αρνητικά (${res.prevMovCount} κινήσεις) και μεταφέρθηκαν ${res.carriedForward} θετικά υπόλοιπα!`;
      return true;
    }
    return false;
  }

  function runOneTimePre20261212Cleanup() {
    if (!state || Number(state.cleanupVersion) >= 1) return false;
    const cutoff = '2026-12-12';
    if (!Array.isArray(state.deletedIds)) state.deletedIds = [];
    const delSet = new Set(state.deletedIds);
    const badItemIds = new Set();

    // 1. Remove any accidental PDF-filename items ("Τιμολόγιο PDF: ...")
    state.items = (state.items || []).filter((it) => {
      const desc = String((it && it.description) || '').trim();
      if (/^τιμολ[οό]γιο\s+pdf\s*:/i.test(desc)) {
        badItemIds.add(it.id);
        delSet.add(it.id);
        return false;
      }
      return true;
    });

    // 2. Remove all movements strictly before 2026-12-12 (or belonging to removed PDF-filename items)
    state.movements = (state.movements || []).filter((mv) => {
      const d = String((mv && mv.date) || '').slice(0, 10);
      if (badItemIds.has(mv.itemId) || (d && d < cutoff)) {
        if (mv && mv.id) delSet.add(mv.id);
        return false;
      }
      return true;
    });

    // 3. Remove any leftover bogus PDF-filename pending receipt
    state.pendingReceipts = (state.pendingReceipts || []).filter((r) => {
      const desc = String((r && r.description) || '').trim();
      if (/^τιμολ[οό]γιο\s+pdf\s*:/i.test(desc)) {
        if (r && r.id) delSet.add(r.id);
        return false;
      }
      return true;
    });

    state.deletedIds = Array.from(delSet);
    state.syncCutoffDate = cutoff;
    state.cleanupVersion = 1;
    persist();
    return true;
  }

  function init() {
    const saved = SStore.loadState();
    if (saved && Array.isArray(saved.items) && Array.isArray(saved.movements)) {
      state = saved;
      if (!state.catalog || !Array.isArray(state.catalog.items) || state.catalog.items.length === 0) {
        state.catalog = defaultCatalog();
      }
      if (!state.deletedAtMap || typeof state.deletedAtMap !== 'object') state.deletedAtMap = {};
      if (!Array.isArray(state.deletedIds)) state.deletedIds = [];
      if (!Array.isArray(state.pendingReceipts)) state.pendingReceipts = [];
      if (!state.settings || typeof state.settings !== 'object') state.settings = { geminiApiKey: '', autoYearlyReset: true };
      if (typeof state.settings.autoYearlyReset !== 'boolean') state.settings.autoYearlyReset = true;
      if (!state.activeTab) state.activeTab = 'stock';
      if (!state.syncCutoffDate) state.syncCutoffDate = '2026-12-12';
      if (typeof state.syncCutoffAt !== 'number') state.syncCutoffAt = 0;
      if (!Array.isArray(state.yearlyArchives)) state.yearlyArchives = [];
      runOneTimePre20261212Cleanup();
      checkAutoAnnualReset();
    } else {
      state = createInitialState();
      persist();
    }
    return state;
  }

  function get() { return state; }

  function persist() {
    if (!state) return;
    state.updatedAt = new Date().toISOString();
    SStore.saveState(state);
    if (window.TNSync) window.TNSync.markDirty('apothiki');
  }

  function lookupCatalogByCode(code) {
    if (!code || !state || !state.catalog) return null;
    const norm = Xlsx.normalizeText(code);
    return (state.catalog.items || []).find((x) => Xlsx.normalizeText(x.code) === norm) || null;
  }

  function lookupCatalogByDesc(desc) {
    if (!desc || !state || !state.catalog) return null;
    const norm = Xlsx.normalizeText(desc);
    return (state.catalog.items || []).find((x) => Xlsx.normalizeText(x.description) === norm) || null;
  }

  function suggestCategoryFromText(desc, code) {
    const raw = `${code || ''} ${desc || ''}`.trim();
    const low = Xlsx.normalizeText(raw);
    if (!low) return '';
    // 1. Check catalog exact match first
    const catHit = (code && lookupCatalogByCode(code)) || (desc && lookupCatalogByDesc(desc)) || null;
    if (catHit && catHit.category) return catHit.category;
    // 2. Smart Greek electrical domain keyword rules
    const rules = [
      { cat: 'Καλώδια', re: /καλωδ|nya\b|nym\b|nyy\b|j1vv|h07v|h05v|utp|ftp|stp|ομοαξον|rg6|rg59|ευκαμπτ|\b[2345]\s*[xχ]\s*(?:0[.,]75|1[.,]5|2[.,]5|4|6|10|16)\b/ },
      { cat: 'Σωλήνες & Κανάλια', re: /σωλην|σπιραλ|spiral|κουβιδ|καναλ|μουφα|γωνια\s*φ|στηριγμ|κολαρο|\bφ\s*(?:13|16|20|25|32|40|50)\b/ },
      { cat: 'Ασφαλειοδιακόπτες & Ραγοϋλικό', re: /μικροαυτομ|ασφαλει|ρελε|διαρρο|rcd|rcbo|mcb|διακοπτ.*ραγ|αντικεραυν|χρονοδιακοπτ|τηλεχειρ.*ραγ|μπαρα\s*γεφυρ|\b[bc]\s*(?:6|10|16|20|25|32|40|50|63)\b/ },
      { cat: 'Κυτία & Πίνακες', re: /κυτιο|κουτι\s*(?:διακλαδ|διακοπτ|εντοιχ|στεγαν)|πινακ|ραγα\s*din|στεγαν.*κουτ|box\s*ip/ },
      { cat: 'Διακοπτικό Υλικό', re: /πριζ|σουκο|schuko|διακοπτ|αλε\s*ρετουρ|κομμιτατ|πλαισι|πληκτρ|μπουτον|dimmer|ντιμερ|ροοστατ|tv\s*πριζ|rj45|legrand|schneider|hager|vimar|abb/ },
      { cat: 'Φωτισμός & LED', re: /λαμπ|σποτ|spot|led|προβολ|ταινια\s*led|driver|τροφοδοτ|πλαφον|απλικ|φωτιστ|gu10|e27|e14|g9|3000k|4000k|6000k/ },
      { cat: 'Θυροτηλέφωνα & Ασθενή', re: /θυροτηλ|μπουτονιερ|καμερα|cctv|συναγερμ|patch|switch|router|κεραια|ενισχυτ|splitter/ },
      { cat: 'Αναλώσιμα & Στερέωση', re: /κλεμ|wago|μονωτικ|ταινια|ουπα|βιδα|βιδες|σιλικον|αφρος|δεματικ|tire|ακροδεκτ|θερμοσυστελ|βυσμα|φις/ }
    ];
    for (let i = 0; i < rules.length; i++) {
      if (rules[i].re.test(low)) return rules[i].cat;
    }
    return '';
  }

  function extractElectricalSpecs(text) {
    const low = Xlsx.normalizeText(text || '');
    const specs = new Set();
    const patterns = [
      /\b\d+\s*[xχ]\s*\d+(?:[.,]\d+)?\b/g,
      /\b\d+(?:[.,]\d+)?\s*mm2?\b/g,
      /\bφ\s*\d+\b/g,
      /\b[bcd]\s*(?:6|10|16|20|25|32|40|50|63)\b/g,
      /\b(?:6|10|16|20|25|32|40|50|63)\s*a\b/g,
      /\b[1234]\s*p(?:\+n)?\b/g,
      /\b(?:30|100|300)\s*ma\b/g,
      /\bip\s*\d{2}\b/g,
      /\b(?:2700|3000|4000|6000|6500)\s*k\b/g
    ];
    patterns.forEach((re) => {
      let m;
      while ((m = re.exec(low)) !== null) {
        specs.add(m[0].replace(/\s+/g, '').replace(',', '.').replace('χ', 'x'));
      }
    });
    return Array.from(specs);
  }

  function tokenizeDesc(text) {
    const stop = new Set(['και', 'του', 'της', 'των', 'για', 'απο', 'με', 'σε', 'το', 'τα', 'οι', 'ενα', 'τεμ', 'μετ', 'υλικο']);
    return Xlsx.normalizeText(text || '')
      .replace(/[^a-zα-ω0-9x.,]+/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !stop.has(t));
  }

  // Finds exact OR similar existing items in warehouse/catalog & explains any differences
  function findSimilarWarehouseItems({ code, barcode, description, unit }) {
    const cleanCode = String(code || '').trim();
    const cleanBarcode = String(barcode || '').trim();
    const cleanDesc = String(description || '').trim();
    const cleanUnit = Xlsx.normalizeText(unit || '');
    const normCode = Xlsx.normalizeText(cleanCode);
    const normDesc = Xlsx.normalizeText(cleanDesc);
    const inSpecs = extractElectricalSpecs(`${cleanCode} ${cleanDesc}`);
    const inTokens = tokenizeDesc(cleanDesc);

    const stock = computeStock();
    let exactMatch = null;
    const candidates = [];

    stock.rows.forEach((r) => {
      const it = r.item;
      const rCode = Xlsx.normalizeText(it.code || '');
      const rDesc = Xlsx.normalizeText(it.description || '');
      const rUnit = Xlsx.normalizeText(it.unit || '');
      const rSpecs = extractElectricalSpecs(`${it.code || ''} ${it.description || ''}`);
      const rTokens = tokenizeDesc(it.description || '');

      const specConflict = inSpecs.length > 0 && rSpecs.length > 0 &&
        (inSpecs.some((s) => !rSpecs.includes(s)) || rSpecs.some((s) => !inSpecs.includes(s)));
      const unitDiff = cleanUnit && rUnit && cleanUnit !== rUnit &&
        !(cleanUnit.startsWith('μ') && rUnit.startsWith('μ')) &&
        !(cleanUnit.startsWith('m') && rUnit.startsWith('μ')) &&
        !(cleanUnit.startsWith('μ') && rUnit.startsWith('m'));
      const codeDiff = normCode && rCode && normCode !== rCode;

      // 1. Exact barcode
      if (cleanBarcode && it.barcode && it.barcode === cleanBarcode) {
        if (!exactMatch || !r.isCatalogBase) exactMatch = { row: r, score: 1.0, reason: 'Ίδιο Barcode', diffReasons: [] };
        return;
      }

      // 2. Exact code match
      if (normCode && rCode && normCode === rCode) {
        const diffs = [];
        if (specConflict) diffs.push('διαφορετικά τεχνικά χαρακτηριστικά');
        if (unitDiff) diffs.push(`διαφορετική μονάδα (${it.unit} vs ${unit})`);
        if (diffs.length === 0) {
          if (!exactMatch || !r.isCatalogBase) exactMatch = { row: r, score: 0.99, reason: 'Ίδιος κωδικός', diffReasons: [] };
        } else {
          candidates.push({ row: r, score: 0.9, reason: 'Ίδιος κωδικός αλλά με διαφορά', diffReasons: diffs });
        }
        return;
      }

      // 3. Exact normalized description match
      if (normDesc && rDesc && normDesc === rDesc) {
        const diffs = [];
        if (codeDiff) diffs.push(`διαφορετικός κωδικός (${it.code} vs ${cleanCode})`);
        if (unitDiff) diffs.push(`διαφορετική μονάδα (${it.unit} vs ${unit})`);
        if (diffs.length === 0) {
          if (!exactMatch || !r.isCatalogBase) exactMatch = { row: r, score: 0.98, reason: 'Ίδια περιγραφή', diffReasons: [] };
        } else {
          candidates.push({ row: r, score: 0.88, reason: 'Ίδια περιγραφή με διαφορά', diffReasons: diffs });
        }
        return;
      }

      // 4. Token similarity (fuzzy match for similar items)
      if (inTokens.length > 0 && rTokens.length > 0) {
        const rSet = new Set(rTokens);
        let shared = 0;
        inTokens.forEach((t) => {
          if (rSet.has(t) || (t.length >= 4 && rTokens.some((rt) => rt.includes(t) || t.includes(rt)))) shared++;
        });
        const denom = Math.max(inTokens.length, rTokens.length);
        const jaccard = shared / denom;
        const coverage = shared / Math.min(inTokens.length, rTokens.length);
        const score = (jaccard * 0.65) + (coverage * 0.35);

        if (score >= 0.45 || (shared >= 2 && coverage >= 0.66)) {
          const diffs = [];
          if (codeDiff) diffs.push(`διαφορετικός κωδικός (${it.code || '—'} vs ${cleanCode})`);
          if (specConflict) diffs.push('διαφορετική διατομή/τιμή');
          if (unitDiff) diffs.push(`διαφορετική μονάδα (${it.unit} vs ${unit})`);
          if (diffs.length === 0) diffs.push('παρόμοια περιγραφή');
          // Slightly prefer real warehouse items over 0-balance catalog rows
          const rankScore = score + (r.isCatalogBase ? 0 : 0.06) - (specConflict ? 0.12 : 0);
          candidates.push({ row: r, score: Math.round(rankScore * 100) / 100, reason: 'Παρόμοιο είδος', diffReasons: diffs });
        }
      }
    });

    candidates.sort((a, b) => b.score - a.score);
    const topSimilar = candidates.slice(0, 3);

    if (exactMatch) {
      return { status: 'exact', exactMatch, similarMatches: topSimilar };
    }
    if (topSimilar.length > 0) {
      return { status: 'similar_confirm', exactMatch: null, similarMatches: topSimilar };
    }
    return { status: 'new', exactMatch: null, similarMatches: [] };
  }

  function comparePrice(oldPrice, newPrice) {
    const oldVal = Number(oldPrice) || 0;
    const newVal = Number(newPrice) || 0;
    if (!(newVal > 0)) return { dir: 'none', oldPrice: oldVal, newPrice: 0, diff: 0, pct: 0 };
    if (!(oldVal > 0)) return { dir: 'new', oldPrice: 0, newPrice: newVal, diff: newVal, pct: 0 };
    const diff = Math.round((newVal - oldVal) * 10000) / 10000;
    const pct = Math.round(((newVal - oldVal) / oldVal) * 1000) / 10;
    if (Math.abs(diff) < 0.005 || Math.abs(pct) < 0.1) {
      return { dir: 'same', oldPrice: oldVal, newPrice: newVal, diff: 0, pct: 0 };
    }
    return { dir: diff > 0 ? 'up' : 'down', oldPrice: oldVal, newPrice: newVal, diff, pct };
  }

  function getReferencePrice({ code, barcode, description }) {
    const cleanCode = String(code || '').trim();
    const cleanBarcode = String(barcode || '').trim();
    const cleanDesc = String(description || '').trim();
    const normCode = Xlsx.normalizeText(cleanCode);
    const normDesc = Xlsx.normalizeText(cleanDesc);

    let found = null;
    if (cleanBarcode) found = state.items.find((it) => it.barcode && it.barcode === cleanBarcode) || null;
    if (!found && normCode) found = state.items.find((it) => Xlsx.normalizeText(it.code) === normCode) || null;
    if (!found && normDesc) found = state.items.find((it) => Xlsx.normalizeText(it.description) === normDesc) || null;
    if (found && Number(found.unitNetPrice) > 0) {
      return { price: Number(found.unitNetPrice), source: 'apothiki', item: found };
    }

    const catMatch = (cleanCode && lookupCatalogByCode(cleanCode)) || (cleanDesc && lookupCatalogByDesc(cleanDesc)) || null;
    if (catMatch && Number(catMatch.netPrice) > 0) {
      return { price: Number(catMatch.netPrice), source: 'catalog', item: null };
    }
    return { price: 0, source: 'none', item: found };
  }

  function formatPriceTrendBadge(oldPrice, newPrice, opts) {
    const cmp = comparePrice(oldPrice, newPrice);
    const compact = Boolean(opts && opts.compact);
    if (cmp.dir === 'none') return '';
    if (cmp.dir === 'new') {
      return compact ? '' : `<span class="pill pill-blue" title="Δεν υπήρχε προηγούμενη τιμή">🆕 Νέα τιμή</span>`;
    }
    const oldStr = cmp.oldPrice.toLocaleString('el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
    const pctStr = Math.abs(cmp.pct).toLocaleString('el-GR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + '%';
    if (cmp.dir === 'up') {
      return `<span class="pill pill-rose" title="Αύξηση από ${oldStr} → ${formatMoney(cmp.newPrice)}">⬆️ +${pctStr} <span style="opacity:0.85;font-weight:500;">(από ${oldStr})</span></span>`;
    }
    if (cmp.dir === 'down') {
      return `<span class="pill pill-green" title="Μείωση από ${oldStr} → ${formatMoney(cmp.newPrice)}">⬇️ −${pctStr} <span style="opacity:0.85;font-weight:500;">(από ${oldStr})</span></span>`;
    }
    return compact
      ? `<span class="pill pill-slate" title="Ίδια τιμή με προηγούμενη (${oldStr})">＝ ίδια</span>`
      : `<span class="pill pill-slate" title="Ίδια τιμή με προηγούμενη (${oldStr})">＝ Ίδια (${oldStr})</span>`;
  }

  function findOrCreateItem({ code, barcode, description, category, unit, unitNetPrice, minThreshold }) {
    const cleanCode = String(code || '').trim();
    const cleanBarcode = String(barcode || '').trim();
    const cleanDesc = String(description || '').trim();
    const normCode = Xlsx.normalizeText(cleanCode);
    const normDesc = Xlsx.normalizeText(cleanDesc);

    let found = null;
    if (cleanBarcode) {
      found = state.items.find((it) => it.barcode && it.barcode === cleanBarcode) || null;
    }
    if (!found && normCode) {
      found = state.items.find((it) => Xlsx.normalizeText(it.code) === normCode) || null;
    }
    if (!found && normDesc) {
      found = state.items.find((it) => Xlsx.normalizeText(it.description) === normDesc) || null;
    }

    const catMatch = (cleanCode && lookupCatalogByCode(cleanCode)) || (cleanDesc && lookupCatalogByDesc(cleanDesc)) || null;
    const incomingPrice = Number(unitNetPrice) || 0;

    if (found) {
      if (!found.code && cleanCode) found.code = cleanCode;
      if (!found.barcode && cleanBarcode) found.barcode = cleanBarcode;
      if (!found.category && (category || (catMatch && catMatch.category))) {
        found.category = category || catMatch.category;
      }
      if (incomingPrice > 0) {
        const prevPrice = Number(found.unitNetPrice) || (catMatch ? Number(catMatch.netPrice) || 0 : 0);
        const cmp = comparePrice(prevPrice, incomingPrice);
        if (cmp.dir === 'up' || cmp.dir === 'down') {
          found.previousUnitNetPrice = prevPrice;
          found.priceTrend = cmp.dir;
          found.priceChangedAt = todayISO();
        } else if (cmp.dir === 'same') {
          found.previousUnitNetPrice = prevPrice;
          found.priceTrend = 'same';
          found.priceChangedAt = todayISO();
        } else if (!found.priceTrend) {
          found.priceTrend = 'new';
        }
        found.unitNetPrice = incomingPrice;
      } else if (!(Number(found.unitNetPrice) > 0) && catMatch) {
        found.unitNetPrice = Number(catMatch.netPrice) || 0;
      }
      found.updatedAt = new Date().toISOString();
      return found;
    }

    const catPrice = catMatch ? (Number(catMatch.netPrice) || 0) : 0;
    const finalPrice = incomingPrice > 0 ? incomingPrice : catPrice;
    const initCmp = (incomingPrice > 0 && catPrice > 0) ? comparePrice(catPrice, incomingPrice) : null;

    const created = {
      id: uid('itm'),
      code: cleanCode || (catMatch ? catMatch.code : ''),
      barcode: cleanBarcode,
      description: cleanDesc || (catMatch ? catMatch.description : 'Υλικό'),
      category: category || (catMatch ? catMatch.category : 'Γενικά Υλικά'),
      unit: unit || (catMatch ? catMatch.unit : 'ΤΕΜ') || 'ΤΕΜ',
      unitNetPrice: finalPrice,
      previousUnitNetPrice: (initCmp && (initCmp.dir === 'up' || initCmp.dir === 'down' || initCmp.dir === 'same')) ? catPrice : 0,
      priceTrend: initCmp ? initCmp.dir : (incomingPrice > 0 ? 'new' : ''),
      priceChangedAt: initCmp ? todayISO() : '',
      minThreshold: minThreshold != null ? Number(minThreshold) : 0,
      updatedAt: new Date().toISOString()
    };
    state.items.push(created);
    return created;
  }

  function addMovement({ customId, itemId, type, qtyDelta, date, sourceApp, sourceRef, note }) {
    const delta = Number(qtyDelta) || 0;
    if (!itemId || delta === 0) return null;

    // Deduplicate synced external movements by sourceRef AND respect intentional user deletions!
    if (sourceRef) {
      if (Array.isArray(state.deletedIds) && state.deletedIds.includes('sourceRef:' + sourceRef)) {
        return null; // User intentionally deleted this synced movement earlier
      }
      const existing = state.movements.find((m) => m.sourceRef === sourceRef || (customId && m.id === customId));
      if (existing) {
        if (existing.qtyDelta !== delta || existing.note !== (note || '')) {
          existing.qtyDelta = delta;
          existing.note = note || existing.note;
          existing.updatedAt = new Date().toISOString();
          return existing;
        }
        return null; // Already imported identically
      }
    }

    const item = state.items.find((i) => i.id === itemId);
    const now = new Date().toISOString();
    const mv = {
      id: customId || uid('mov'),
      itemId,
      code: item ? item.code : '',
      description: item ? item.description : '',
      unit: item ? item.unit : 'ΤΕΜ',
      type: type || 'manual_adjust',
      qtyDelta: Math.round(delta * 1000) / 1000,
      date: date || todayISO(),
      sourceApp: sourceApp || 'apothiki',
      sourceRef: sourceRef || '',
      note: note || '',
      createdAt: now,
      updatedAt: now
    };
    state.movements.unshift(mv);
    return mv;
  }

  function markDeleted(id) {
    if (!id) return;
    const k = String(id);
    if (!state.deletedAtMap || typeof state.deletedAtMap !== 'object') state.deletedAtMap = {};
    state.deletedAtMap[k] = Date.now();
    if (!Array.isArray(state.deletedIds)) state.deletedIds = [];
    if (!state.deletedIds.includes(k)) state.deletedIds.push(k);
  }

  function deleteMovement(movId) {
    const target = state.movements.find((m) => m.id === movId);
    if (!target) return false;
    state.movements = state.movements.filter((m) => m.id !== movId);
    markDeleted(movId);
    if (target.sourceRef) markDeleted('sourceRef:' + target.sourceRef);
    persist();
    return true;
  }

  function deleteItem(itemId) {
    const target = state.items.find((i) => i.id === itemId);
    state.items = state.items.filter((i) => i.id !== itemId);
    const removedMovs = state.movements.filter((m) => m.itemId === itemId).map((m) => m.id);
    state.movements = state.movements.filter((m) => m.itemId !== itemId);
    [itemId, ...removedMovs].forEach((id) => markDeleted(id));
    // Also suppress matching virtual Master Catalog row so deleted catalog items NEVER resurrect at 0 qty!
    if (target) {
      const nc = target.code ? Xlsx.normalizeText(target.code) : '';
      const nd = target.description ? Xlsx.normalizeText(target.description) : '';
      if (nc) markDeleted('catdel:code:' + nc);
      if (nd) markDeleted('catdel:desc:' + nd);
    }
    persist();
  }

  function computeStock() {
    const map = {};
    const existingNormCodes = new Set();
    const existingNormDescs = new Set();

    state.items.forEach((it) => {
      if (it.code) existingNormCodes.add(Xlsx.normalizeText(it.code));
      if (it.description) existingNormDescs.add(Xlsx.normalizeText(it.description));
      map[it.id] = {
        item: it,
        isCatalogBase: false,
        inQty: 0,
        projectOutQty: 0,
        timologioOutQty: 0,
        manualOutQty: 0,
        manualAdjQty: 0,
        balance: 0,
        indicativeValueNet: 0,
        movementCount: 0,
        isLow: false
      };
    });

    state.movements.forEach((mv) => {
      const bucket = map[mv.itemId];
      if (!bucket) return;
      const d = Number(mv.qtyDelta) || 0;
      bucket.movementCount++;
      bucket.balance += d;
      if (mv.type === 'invoice_in' || mv.type === 'manual_in' || mv.type === 'project_return_in') bucket.inQty += d;
      else if (mv.type === 'project_edra_out' || mv.type === 'project_direct_out') bucket.projectOutQty += Math.abs(d);
      else if (mv.type === 'mytimologio_out') bucket.timologioOutQty += Math.abs(d);
      else if (mv.type === 'manual_out') bucket.manualOutQty += Math.abs(d);
      else bucket.manualAdjQty += d;
    });

    let totalPositiveValueNet = 0;
    let lowOrNegCount = 0;
    let activeCount = 0;

    const list = Object.values(map).map((row) => {
      row.balance = Math.round(row.balance * 1000) / 1000;
      const unitP = Number(row.item.unitNetPrice) || 0;
      row.indicativeValueNet = row.balance > 0 ? row.balance * unitP : 0;
      totalPositiveValueNet += row.indicativeValueNet;
      const thr = Number(row.item.minThreshold) || 0;
      const variants = Array.isArray(row.item.variants)
        ? row.item.variants.filter((v) => v && String(v.label || '').trim())
        : [];
      const hasVarThr = variants.some((v) => (Number(v.minThreshold) || 0) > 0);
      row.lowVariants = variants.filter((v) => {
        const vThr = Number(v.minThreshold) || (!hasVarThr && thr > 0 ? thr : 0);
        return vThr > 0 && (Number(v.qty) || 0) <= vThr;
      });
      row.isLow = (thr > 0 ? row.balance <= thr : row.balance < 0) || row.lowVariants.length > 0;
      if (row.isLow) lowOrNegCount++;
      if (row.balance !== 0 || row.movementCount > 0) activeCount++;
      return row;
    });

    // Include ALL Master Catalog materials at 0 balance (virtual rows — auto-materialize on first edit/movement/PDF!)
    // Respect explicit user deletions (catdel:code:* / catdel:desc:*) so deleted items NEVER come back!
    const delMapObj = (state.deletedAtMap && typeof state.deletedAtMap === 'object') ? state.deletedAtMap : {};
    const delArrSet = new Set(Array.isArray(state.deletedIds) ? state.deletedIds : []);
    const isCatHidden = (key) => Boolean((Number(delMapObj[key]) || 0) > 0 || delArrSet.has(key));

    const catItems = (state.catalog && state.catalog.items) || [];
    catItems.forEach((c, idx) => {
      if (!c || (!c.code && !c.description)) return;
      const nc = c.code ? Xlsx.normalizeText(c.code) : '';
      const nd = c.description ? Xlsx.normalizeText(c.description) : '';
      if ((nc && isCatHidden('catdel:code:' + nc)) || (nd && isCatHidden('catdel:desc:' + nd))) return;
      if ((nc && existingNormCodes.has(nc)) || (nd && existingNormDescs.has(nd))) return;
      if (nc) existingNormCodes.add(nc);
      if (nd) existingNormDescs.add(nd);
      list.push({
        item: {
          id: 'catbase_' + (c.code ? c.code.replace(/[^A-Za-z0-9_-]/g, '_') : idx),
          code: c.code || '',
          barcode: '',
          description: c.description || c.code || 'Υλικό',
          category: c.category || 'Γενικά Υλικά',
          unit: c.unit || 'ΤΕΜ',
          unitNetPrice: Number(c.netPrice) || 0,
          minThreshold: 0
        },
        isCatalogBase: true,
        inQty: 0,
        projectOutQty: 0,
        timologioOutQty: 0,
        manualOutQty: 0,
        manualAdjQty: 0,
        balance: 0,
        indicativeValueNet: 0,
        movementCount: 0,
        isLow: false
      });
    });

    list.sort((a, b) => {
      // Stable order by Category -> Description so editing quantities NEVER teleports rows out of view!
      const cCmp = String(a.item.category || '').localeCompare(String(b.item.category || ''), 'el');
      if (cCmp !== 0) return cCmp;
      return String(a.item.description || '').localeCompare(String(b.item.description || ''), 'el');
    });

    const myItemsCount = list.filter((r) => !r.isCatalogBase).length;

    return {
      rows: list,
      totalItems: list.length,
      myItemsCount,
      activeCount,
      totalMovements: state.movements.length,
      totalPositiveValueNet,
      lowOrNegCount
    };
  }

  function ensureRealItemFromRow(row) {
    if (!row || !row.item) return null;
    if (!row.isCatalogBase) return row.item;
    return findOrCreateItem({
      code: row.item.code,
      description: row.item.description,
      category: row.item.category,
      unit: row.item.unit,
      unitNetPrice: row.item.unitNetPrice,
      minThreshold: row.item.minThreshold || 0
    });
  }

  function setDirectBalance(itemId, targetBalance, note) {
    const stock = computeStock();
    const row = stock.rows.find((r) => r.item.id === itemId);
    if (!row) return null;
    const diff = (Number(targetBalance) || 0) - row.balance;
    if (Math.abs(diff) < 0.0001) return null;
    const mv = addMovement({
      itemId,
      type: 'manual_adjust',
      qtyDelta: diff,
      date: todayISO(),
      sourceApp: 'apothiki',
      note: note || `Ορισμός ενδεικτικού υπολοίπου σε ${formatQty(targetBalance)}`
    });
    persist();
    return mv;
  }

  // Direct delivery to project: arrives with invoice/list (+qty) AND immediately deducted to project (-qty)
  function receiveDirectToProject({ itemId, qty, date, projectName, sourceApp, sourceRefBase, note }) {
    const q = Math.abs(Number(qty) || 0);
    if (!itemId || !(q > 0)) return { addedIn: false, addedOut: false };
    const pLabel = projectName ? `Έργο: ${projectName}` : 'Απευθείας σε Έργο';
    const extra = note ? ` (${note})` : '';
    const mvIn = addMovement({
      itemId,
      type: 'invoice_in',
      qtyDelta: q,
      date: date || todayISO(),
      sourceApp: sourceApp || 'apothiki',
      sourceRef: sourceRefBase ? `${sourceRefBase}:in` : '',
      note: `Είσοδος τιμολογίου για ${pLabel}${extra}`
    });
    const mvOut = addMovement({
      itemId,
      type: 'project_direct_out',
      qtyDelta: -q,
      date: date || todayISO(),
      sourceApp: sourceApp || 'apothiki',
      sourceRef: sourceRefBase ? `${sourceRefBase}:out` : '',
      note: `Άμεση αφαίρεση → ${pLabel}${extra}`
    });
    return { addedIn: Boolean(mvIn), addedOut: Boolean(mvOut) };
  }

  // Sync / Import materials from Ημερολόγιο Έργου:
  // - origin === 'edra' -> deduct (-qty)
  // - origin === 'return_to_edra' -> return to warehouse (+qty)
  // - origin === 'emporos' -> emporosMode: 'in_and_out' (default: +qty & immediate -qty) | 'deduct_only' (-qty) | 'skip'
  function syncFromImerologioData(rawData, opts) {
    const data = (rawData && rawData.data && Array.isArray(rawData.data.projects)) ? rawData.data : rawData;
    if (!data || !Array.isArray(data.projects)) {
      throw new Error('Δεν βρέθηκαν έργα Ημερολογίου στα δεδομένα');
    }
    const emporosMode = (opts && opts.emporosMode) || 'in_and_out';
    const cutoffDate = (opts && opts.ignoreCutoff) ? '' : (state.syncCutoffDate || '');
    const cutoffAt = (opts && opts.ignoreCutoff) ? 0 : (Number(state.syncCutoffAt) || 0);
    let added = 0;
    let skipped = 0;
    let returnsAdded = 0;
    let directAdded = 0;

    data.projects.forEach((p) => {
      (p.materials || []).forEach((m) => {
        const rawQty = Number(m.qty) || 0;
        if (rawQty === 0) return;
        const mDate = String(m.date || '').slice(0, 10);
        if (cutoffDate && mDate && mDate < cutoffDate) {
          skipped++;
          return;
        }
        if (cutoffAt > 0) {
          const mTs = Date.parse(m.updatedAt || m.createdAt || '') || 0;
          if ((mTs > 0 && mTs < cutoffAt) || (!mTs && cutoffDate && mDate && mDate <= cutoffDate)) {
            skipped++;
            return;
          }
        }

        const item = findOrCreateItem({
          code: m.catalogCode || '',
          description: m.description || m.catalogDesc || 'Υλικό Έργου',
          unit: m.unit || 'ΤΕΜ',
          unitNetPrice: Number(m.unitNetPrice) || 0
        });

        if (m.origin === 'return_to_edra') {
          const rQty = Math.abs(rawQty);
          const ref = `imerologio_ret:${p.id}:${m.id}`;
          const mv = addMovement({
            itemId: item.id,
            type: 'project_return_in',
            qtyDelta: rQty,
            date: m.date || todayISO(),
            sourceApp: 'imerologio_ergou',
            sourceRef: ref,
            note: `Επιστροφή από έργο: ${p.name}` + (m.note ? ` (${m.note})` : '')
          });
          if (mv) { added++; returnsAdded++; } else skipped++;
          return;
        }

        if (m.origin === 'edra' && rawQty > 0) {
          const ref = `imerologio:${p.id}:${m.id}`;
          const mv = addMovement({
            itemId: item.id,
            type: 'project_edra_out',
            qtyDelta: -rawQty,
            date: m.date || todayISO(),
            sourceApp: 'imerologio_ergou',
            sourceRef: ref,
            note: `Έργο: ${p.name}` + (m.note ? ` (${m.note})` : '')
          });
          if (mv) added++;
          else skipped++;
          return;
        }

        if (m.origin === 'emporos' && rawQty > 0 && emporosMode !== 'skip') {
          if (emporosMode === 'deduct_only') {
            const ref = `imerologio_emp_out:${p.id}:${m.id}`;
            const mv = addMovement({
              itemId: item.id,
              type: 'project_direct_out',
              qtyDelta: -rawQty,
              date: m.date || todayISO(),
              sourceApp: 'imerologio_ergou',
              sourceRef: ref,
              note: `Αφαίρεση υλικού Εμπόρου → Έργο: ${p.name}` + (m.note ? ` (${m.note})` : '')
            });
            if (mv) { added++; directAdded++; } else skipped++;
          } else {
            const res = receiveDirectToProject({
              itemId: item.id,
              qty: rawQty,
              date: m.date || todayISO(),
              projectName: p.name,
              sourceApp: 'imerologio_ergou',
              sourceRefBase: `imerologio_emp:${p.id}:${m.id}`,
              note: m.note || ''
            });
            if (res.addedIn || res.addedOut) { added++; directAdded++; } else skipped++;
          }
        }
      });
    });
    state.lastSyncImerologio = new Date().toISOString();
    persist();
    return { added, skipped, returnsAdded, directAdded };
  }

  // Sync / Import materials from myTimologio (localStorage state or export quote JSON)
  function syncFromMyTimologioData(rawData) {
    if (!rawData || typeof rawData !== 'object') {
      throw new Error('Δεν βρέθηκαν δεδομένα myTimologio');
    }
    const entries = [];
    // Case A: single tn-timologio-quote-v1 export
    if (rawData.schema === 'tn-timologio-quote-v1' && Array.isArray(rawData.materials)) {
      entries.push({
        date: rawData.date || todayISO(),
        client: rawData.clientName || 'Εργασία',
        refPrefix: `mytimologio_quote:${rawData.date || todayISO()}:${rawData.clientName || 'job'}`,
        materials: rawData.materials
      });
    } else if (Array.isArray(rawData.materials)) {
      // Case B: live tn_timologio_v20_state
      entries.push({
        date: rawData.date || todayISO(),
        client: rawData.clientName || 'Τρέχουσα εργασία myTimologio',
        refPrefix: `mytimologio_live:${rawData.date || todayISO()}:${rawData.clientName || 'live'}`,
        materials: rawData.materials
      });
    } else if (Array.isArray(rawData.quotes)) {
      rawData.quotes.forEach((q, qi) => {
        if (Array.isArray(q.materials)) {
          entries.push({
            date: q.date || todayISO(),
            client: q.clientName || `Εργασία #${qi + 1}`,
            refPrefix: `mytimologio_hist:${q.id || qi}`,
            materials: q.materials
          });
        }
      });
    }

    let added = 0;
    let skipped = 0;
    const cutoffDate = state.syncCutoffDate || '';
    entries.forEach((ent) => {
      const eDate = String(ent.date || '').slice(0, 10);
      if (cutoffDate && eDate && eDate < cutoffDate) {
        skipped += (ent.materials || []).length;
        return;
      }
      (ent.materials || []).forEach((m, idx) => {
        const desc = (m.name || m.description || m.label || '').trim();
        const qty = Number(m.qty != null ? m.qty : m.quantity) || 0;
        if (!desc || !(qty > 0)) return;
        const item = findOrCreateItem({
          code: m.code || '',
          description: desc,
          unit: m.unit || 'ΤΕΜ',
          unitNetPrice: Number(m.price || m.unitPrice || 0)
        });
        const ref = `${ent.refPrefix}:${idx}:${Xlsx.normalizeText(desc)}`;
        const mv = addMovement({
          itemId: item.id,
          type: 'mytimologio_out',
          qtyDelta: -qty,
          date: ent.date,
          sourceApp: 'mytimologio',
          sourceRef: ref,
          note: `myTimologio: ${ent.client}`
        });
        if (mv) added++;
        else skipped++;
      });
    });
    state.lastSyncMyTimologio = new Date().toISOString();
    persist();
    return { added, skipped };
  }

  // Export read-only summary helper for future TN Suite Hub
  window.tnApothikiExportSummary = function () {
    const st = computeStock();
    return {
      schema: 'tn-apothiki-summary-v1',
      indicativeOnly: true,
      exportedAt: new Date().toISOString(),
      totalItems: st.totalItems,
      lowOrNegCount: st.lowOrNegCount,
      totalPositiveValueNet: Math.round(st.totalPositiveValueNet * 100) / 100,
      items: st.rows.map((r) => ({
        id: r.item.id,
        code: r.item.code,
        description: r.item.description,
        unit: r.item.unit,
        balance: r.balance,
        unitNetPrice: r.item.unitNetPrice,
        isLow: r.isLow
      }))
    };
  };

  // Queue detected photo/QR/barcode items as "Προς Παραλαβή" before confirming into stock
  function enqueuePendingReceipt({ code, barcode, description, category, qty, qtyMode, unit, unitNetPrice, source, photoThumb, note, targetItemId, forceNew }) {
    const cleanDesc = String(description || '').trim();
    const cleanCode = String(code || '').trim();
    const rec = {
      id: uid('rcp'),
      code: cleanCode,
      barcode: String(barcode || '').trim(),
      description: cleanDesc,
      category: String(category || '').trim() || suggestCategoryFromText(cleanDesc, cleanCode),
      qty: Number(qty) > 0 ? Number(qty) : 1,
      qtyMode: qtyMode === 'set_balance' ? 'set_balance' : 'add', // 'add' (+) | 'set_balance' (=)
      unit: String(unit || 'ΤΕΜ').trim(),
      unitNetPrice: Number(unitNetPrice) || 0,
      source: source || 'photo_vision', // 'photo_vision' | 'barcode_scan' | 'pdf_invoice' | 'invoice_photo' | 'manual_draft'
      photoThumb: photoThumb || '',
      note: String(note || '').trim(),
      targetItemId: String(targetItemId || ''),
      forceNew: Boolean(forceNew),
      status: 'pending_review',
      createdAt: new Date().toISOString()
    };
    if (!Array.isArray(state.pendingReceipts)) state.pendingReceipts = [];
    state.pendingReceipts.unshift(rec);
    persist();
    return rec;
  }

  function deletePendingReceipt(rcpId) {
    state.pendingReceipts = (state.pendingReceipts || []).filter((r) => r.id !== rcpId);
    markDeleted(rcpId);
    persist();
  }

  function clearAllPendingReceipts() {
    (state.pendingReceipts || []).forEach((r) => {
      if (r && r.id) markDeleted(r.id);
    });
    state.pendingReceipts = [];
    persist();
  }

  function confirmPendingReceipt(rcpId, opts) {
    const rec = (state.pendingReceipts || []).find((r) => r.id === rcpId);
    if (!rec) return false;
    const destination = (opts && opts.destination) || 'warehouse'; // 'warehouse' | 'direct_project' | 'return_from_project'
    const projectName = (opts && opts.projectName) || '';
    const date = (opts && opts.date) || todayISO();
    const targetItemId = (opts && opts.targetItemId) || rec.targetItemId || '';
    const forceNew = Boolean((opts && opts.forceNew) || rec.forceNew);
    const qtyMode = ((opts && opts.qtyMode) || rec.qtyMode) === 'set_balance' ? 'set_balance' : 'add';

    let item = null;
    if (targetItemId && !forceNew) {
      item = state.items.find((i) => i.id === targetItemId) || null;
      if (!item) {
        const catRow = computeStock().rows.find((r) => r.item.id === targetItemId);
        if (catRow) item = ensureRealItemFromRow(catRow);
      }
      if (item) {
        if (!item.code && rec.code) item.code = rec.code;
        if (!item.barcode && rec.barcode) item.barcode = rec.barcode;
        if ((!item.category || item.category === 'Γενικά Υλικά') && rec.category) item.category = rec.category;
        if (Number(rec.unitNetPrice) > 0) {
          const prevP = Number(item.unitNetPrice) || 0;
          const cmp = comparePrice(prevP, Number(rec.unitNetPrice));
          if (cmp.dir === 'up' || cmp.dir === 'down' || cmp.dir === 'same') {
            item.previousUnitNetPrice = prevP;
            item.priceTrend = cmp.dir;
            item.priceChangedAt = todayISO();
          }
          item.unitNetPrice = Number(rec.unitNetPrice);
        }
        item.updatedAt = new Date().toISOString();
      }
    }
    if (!item && forceNew) {
      item = {
        id: uid('itm'),
        code: String(rec.code || '').trim(),
        barcode: String(rec.barcode || '').trim(),
        description: String(rec.description || rec.code || 'Υλικό Παραλαβής').trim(),
        category: String(rec.category || '').trim() || suggestCategoryFromText(rec.description, rec.code) || 'Γενικά Υλικά',
        unit: String(rec.unit || 'ΤΕΜ').trim() || 'ΤΕΜ',
        unitNetPrice: Number(rec.unitNetPrice) || 0,
        previousUnitNetPrice: 0,
        priceTrend: Number(rec.unitNetPrice) > 0 ? 'new' : '',
        priceChangedAt: Number(rec.unitNetPrice) > 0 ? todayISO() : '',
        minThreshold: 0,
        updatedAt: new Date().toISOString()
      };
      state.items.push(item);
    }
    if (!item) {
      item = findOrCreateItem({
        code: rec.code,
        barcode: rec.barcode,
        description: rec.description || rec.code || 'Υλικό Παραλαβής',
        category: rec.category || suggestCategoryFromText(rec.description, rec.code),
        unit: rec.unit || 'ΤΕΜ',
        unitNetPrice: rec.unitNetPrice || 0
      });
    }

    let autoMatchedVariant = false;
    const hasVariants = Array.isArray(item.variants) && item.variants.length > 0;

    if (destination === 'direct_project') {
      receiveDirectToProject({
        itemId: item.id,
        qty: rec.qty,
        date,
        projectName: projectName || 'Έργο',
        sourceApp: rec.source || 'receipt',
        note: rec.note || 'Παραλαβή από Φωτό/QR'
      });
    } else if (qtyMode === 'set_balance') {
      const targetBal = Math.max(0, Number(rec.qty) || 0);
      const stockNow = computeStock();
      const curRow = stockNow.rows.find((r) => r.item.id === item.id);
      const curBal = curRow ? curRow.balance : 0;
      const diff = Math.round((targetBal - curBal) * 1000) / 1000;
      if (Math.abs(diff) >= 0.0001) {
        addMovement({
          itemId: item.id,
          type: 'manual_adjust',
          qtyDelta: diff,
          date,
          sourceApp: rec.source || 'receipt',
          note: `Νέο σύνολο = ${formatQty(targetBal)} ${item.unit}` + (rec.note ? ` (${rec.note})` : '')
        });
      }
    } else if (destination === 'return_from_project') {
      addMovement({
        itemId: item.id,
        type: 'project_return_in',
        qtyDelta: Math.abs(rec.qty),
        date,
        sourceApp: rec.source || 'receipt',
        note: (projectName ? `Επιστροφή από ${projectName}` : 'Επιστροφή από Έργο') + (rec.note ? ` (${rec.note})` : '')
      });
      if (hasVariants) {
        const hit = (opts && opts.variantLabel) ? { label: opts.variantLabel, color: '' } : detectVariantFromText(`${rec.description || ''} ${rec.note || ''}`);
        if (hit) { adjustItemVariant(item, hit.label, Math.abs(rec.qty), hit.color); autoMatchedVariant = true; }
      }
    } else {
      addMovement({
        itemId: item.id,
        type: 'invoice_in',
        qtyDelta: Math.abs(rec.qty),
        date,
        sourceApp: rec.source || 'receipt',
        note: rec.note || (rec.source === 'barcode_scan' ? 'Παραλαβή QR/Barcode' : 'Παραλαβή από Φωτογραφία')
      });
      // If item already uses Variants AND receipt explicitly names a color/variant, auto-route to that variant;
      // otherwise leave as unassigned ("Αταξινόμητο") for easy multi-variant splitting!
      if (hasVariants) {
        const hit = (opts && opts.variantLabel) ? { label: opts.variantLabel, color: '' } : detectVariantFromText(`${rec.description || ''} ${rec.note || ''}`);
        if (hit) { adjustItemVariant(item, hit.label, Math.abs(rec.qty), hit.color); autoMatchedVariant = true; }
      }
    }

    state.pendingReceipts = state.pendingReceipts.filter((r) => r.id !== rcpId);
    markDeleted(rcpId);
    persist();
    return {
      ok: true,
      itemId: item.id,
      qty: Math.abs(Number(rec.qty) || 0),
      needsVariantSplit: Boolean(hasVariants && !autoMatchedVariant && destination !== 'direct_project')
    };
  }

  return {
    VARIANT_PRESETS,
    MOVEMENT_META,
    uid,
    todayISO,
    formatDateGR,
    formatMoney,
    formatQty,
    escapeHtml,
    init,
    get,
    persist,
    resetWarehouseCounters,
    checkAutoAnnualReset,
    consumeAnnualResetNotice,
    detectVariantFromText,
    computeVariantsSummary,
    adjustItemVariant,
    setItemVariants,
    setVariantThreshold,
    setVariantDesiredOrderQty,
    applyThresholdToAllVariants,
    computeLowStockAlerts,
    suggestCategoryFromText,
    extractElectricalSpecs,
    findSimilarWarehouseItems,
    comparePrice,
    getReferencePrice,
    formatPriceTrendBadge,
    findOrCreateItem,
    addMovement,
    deleteMovement,
    deleteItem,
    computeStock,
    ensureRealItemFromRow,
    setDirectBalance,
    receiveDirectToProject,
    syncFromImerologioData,
    syncFromMyTimologioData,
    enqueuePendingReceipt,
    deletePendingReceipt,
    clearAllPendingReceipts,
    confirmPendingReceipt
  };
})();
