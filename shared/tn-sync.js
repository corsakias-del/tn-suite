/* =========================================================
   TN Web Suite — Shared Offline-First 2-Way Sync & Cross-App Bridge
   Uses the existing Firebase project (cashflowv2026) and existing
   Firestore rule: /cashflowUsers/{uid}/state/{docId}
   - 100% Offline-First (works over file:// and offline PWA with 0 blocking CDNs)
   - Dynamic Firebase SDK v10.14.1 import ONLY when online + HTTPS/HTTP
   - Pure-JS Two-Way Merge by id + updatedAt + deletedIds tombstones
   - Cross-App Bridge:
       * Ημερολόγιο Έργου -> Vision Board 2027 (payments, expenses, quickItems for Λοιπά)
       * myTimologio -> Vision Board 2027 & Αποθήκη Έδρας
       * Ημερολόγιο Έργου -> Αποθήκη Έδρας (Από Έδρα, Επιστροφές, Από Έμπορο)
   ========================================================= */

window.TNSync = (function () {
  const DEFAULT_FIREBASE_CONFIG = {
    apiKey: 'AIzaSyBK_SUIVmGb2rzF6UUzbMuFOfyGEp6HedM',
    authDomain: 'cashflowv2026.firebaseapp.com',
    projectId: 'cashflowv2026',
    storageBucket: 'cashflowv2026.firebasestorage.app',
    messagingSenderId: '696904023899',
    appId: '1:696904023899:web:a949594d5942e3bc46247e'
  };

  const STORAGE_KEYS = {
    visionBoard: 'tn_cashflow_v13',
    imerologio: 'imerologio_ergou_state_v1',
    apothiki: 'tn_apothiki_state_v1',
    mytimologioState: 'tn_timologio_v20_state',
    mytimologioSettings: 'tn_timologio_v20_settings',
    prosforesHistory: 'tn_prosfores_2026_history',
    prosforesOverrides: 'tn_prosfores_2026_price_overrides',
    prosforesExtra: 'tn_prosfores_2026_extra_sheet_items',
    prosforesCustom: 'tn_prosfores_2026_custom',
    prosforesSyncCfg: 'tn_prosfores_2026_sync_cfg',
    reminders: 'tn_suite_reminders_v1',
    debts: 'tn_suite_debts_v1',
    pendingOffers: 'tn_suite_pending_offers_v1',
    syncMeta: 'tn_suite_sync_meta_v1',
    outbox: 'tn_suite_outbox_v1'
  };

  const DOC_IDS = {
    visionBoard: 'main',
    imerologio: 'imerologio_ergou',
    apothiki: 'apothiki_edras',
    mytimologio: 'mytimologio_v20',
    prosfores: 'prosfores_2026',
    reminders: 'suite_reminders',
    debts: 'suite_debts',
    pendingOffers: 'suite_pending_offers',
    outbox: 'suite_outbox'
  };

  /* ---------------- Local JSON Helpers ---------------- */
  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : (fallback !== undefined ? fallback : null);
    } catch (e) {
      return fallback !== undefined ? fallback : null;
    }
  }

  function writeJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
      return true;
    } catch (e) {
      console.error('TNSync writeJson error:', key, e);
      return false;
    }
  }

  function getMeta() {
    const m = readJson(STORAGE_KEYS.syncMeta, null);
    if (m && typeof m === 'object') return m;
    return {
      dirty: {},
      lastCloudSync: {},
      lastEmail: '',
      customFirebaseConfig: null
    };
  }

  function saveMeta(m) {
    writeJson(STORAGE_KEYS.syncMeta, m);
  }

  function markDirty(appKey) {
    const m = getMeta();
    if (!m.dirty) m.dirty = {};
    m.dirty[appKey] = Date.now();
    saveMeta(m);
    scheduleAutoPush(appKey);
  }

  /* ---------------- Pure-JS 2-Way Merge Primitives ---------------- */
  function toTs(val) {
    if (!val) return 0;
    if (typeof val === 'number') return val;
    const t = Date.parse(val);
    return isNaN(t) ? 0 : t;
  }

  function mergeDeletedAtMaps(localObj, remoteObj) {
    const map = {};
    function ingest(obj) {
      if (!obj || typeof obj !== 'object') return;
      if (obj.deletedAtMap && typeof obj.deletedAtMap === 'object') {
        Object.keys(obj.deletedAtMap).forEach((k) => {
          const ts = toTs(obj.deletedAtMap[k]);
          if (ts > (map[k] || 0)) map[k] = ts;
        });
      }
      if (Array.isArray(obj.deletedIds)) {
        const fallbackTs = toTs(obj.updatedAt) || Date.now();
        obj.deletedIds.forEach((id) => {
          const k = String(id || '');
          if (k && !(k in map)) map[k] = fallbackTs;
        });
      }
    }
    ingest(localObj);
    ingest(remoteObj);
    return map;
  }

  function isDeletedByMap(id, itemTs, deletedSetOrMap) {
    if (!id) return false;
    const k = String(id);
    if (!deletedSetOrMap) return false;
    if (deletedSetOrMap instanceof Set) return deletedSetOrMap.has(k);
    if (Array.isArray(deletedSetOrMap)) return deletedSetOrMap.includes(k);
    if (typeof deletedSetOrMap === 'object') {
      const delTs = Number(deletedSetOrMap[k]) || 0;
      if (!(delTs > 0)) return false;
      // Strict timestamp rule: delete wins ONLY if delTs >= itemTs; newer edit/re-create ALWAYS wins!
      if (itemTs > delTs) {
        delete deletedSetOrMap[k];
        return false;
      }
      return true;
    }
    return false;
  }

  function mergeArrayById(localArr, remoteArr, deletedSetOrMap) {
    const map = new Map();

    (localArr || []).forEach((item) => {
      if (!item || !item.id) return;
      const lTs = toTs(item.updatedAt || item.createdAt);
      if (isDeletedByMap(item.id, lTs, deletedSetOrMap)) return;
      map.set(item.id, item);
    });

    (remoteArr || []).forEach((rItem) => {
      if (!rItem || !rItem.id) return;
      const rTs = toTs(rItem.updatedAt || rItem.createdAt);
      if (isDeletedByMap(rItem.id, rTs, deletedSetOrMap)) return;
      const lItem = map.get(rItem.id);
      if (!lItem) {
        map.set(rItem.id, rItem);
      } else {
        const lTs = toTs(lItem.updatedAt || lItem.createdAt);
        if (rTs > lTs) map.set(rItem.id, rItem);
      }
    });

    return Array.from(map.values());
  }

  function cleanForFirestore(obj) {
    // Firestore rejects any field whose value is `undefined` — strip cleanly via JSON round-trip
    return JSON.parse(JSON.stringify(obj));
  }

  function isEmptySampleProject(p) {
    if (!p) return false;
    const name = String(p.name || '');
    return name.startsWith('Δείγμα Έργου') &&
      (p.materials || []).length === 0 &&
      (p.transactions || []).length === 0 &&
      Object.keys(p.diaryDays || {}).length === 0;
  }

  function isSameLogicalProject(vbProj, richProj) {
    if (!vbProj || !richProj || vbProj.id === richProj.id) return false;
    if (!String(vbProj.id || '').startsWith('prj_vb_')) return false;
    if (String(richProj.id || '').startsWith('prj_vb_')) return false;
    const a = normGr(`${vbProj.name || ''} ${vbProj.location || ''}`);
    const b = normGr(`${richProj.name || ''} ${richProj.location || ''} ${richProj.employer || ''}`);
    const stop = new Set(['ζωγραφοσ', 'εργο', 'νεα', 'εγκατασταση', 'ανακαινιση', 'υδε', '4']);
    const tokens = a.split(' ').filter((t) => t.length >= 4 && !stop.has(t));
    if (!tokens.length) return false;
    return tokens.every((t) => b.includes(t));
  }

  function mergeImerologioStates(localSt, remoteSt) {
    if (!localSt) return remoteSt;
    if (!remoteSt) return localSt;
    const delMap = mergeDeletedAtMaps(localSt, remoteSt);

    // Merge projects deeply by project.id (merging nested arrays too so mobile + PC edits never overwrite!)
    const projMap = new Map();
    (localSt.projects || []).forEach((p) => {
      if (!p || !p.id) return;
      const pTs = toTs(p.updatedAt || p.createdAt);
      if (isDeletedByMap(p.id, pTs, delMap)) return;
      projMap.set(p.id, Object.assign({}, p));
    });

    (remoteSt.projects || []).forEach((rp) => {
      if (!rp || !rp.id) return;
      const rpTs = toTs(rp.updatedAt || rp.createdAt);
      if (isDeletedByMap(rp.id, rpTs, delMap)) return;
      const lp = projMap.get(rp.id);
      if (!lp) {
        projMap.set(rp.id, rp);
        return;
      }
      const newer = toTs(rp.updatedAt) > toTs(lp.updatedAt) ? rp : lp;
      // Merge diaryDays per-TASK and per-HELPER (CRDT taskOps/helperOps) with TIMESTAMPED tombstones!
      const mergedDiary = {};
      const allDKeys = new Set([...Object.keys(lp.diaryDays || {}), ...Object.keys(rp.diaryDays || {})]);
      allDKeys.forEach((dKey) => {
        const ld = lp.diaryDays && lp.diaryDays[dKey];
        const rd = rp.diaryDays && rp.diaryDays[dKey];
        const lBaseTs = ld ? (toTs(ld.updatedAt) || 2) : 0;
        const rBaseTs = rd ? (toTs(rd.updatedAt) || 2) : 0;
        const maxDayTs = Math.max(lBaseTs, rBaseTs);
        const tombKey = `diary:${rp.id}:${dKey}`;
        const delTs = Number(delMap[tombKey]) || 0;
        // Strict timestamp rule: if day was deleted AFTER both sides' edits, delete wins; if re-logged AFTER deletion, new day wins & clears tombstone!
        if (delTs > 0 && delTs >= maxDayTs) return;
        if (delTs > 0 && maxDayTs > delTs) delete delMap[tombKey];
        if (ld && !rd) { mergedDiary[dKey] = ld; return; }
        if (!ld && rd) { mergedDiary[dKey] = rd; return; }

        // Per-task CRDT merge
        const lTaskOps = Object.assign({}, ld.taskOps || {});
        (ld.tasks || []).forEach((t) => { if (!lTaskOps[t]) lTaskOps[t] = { state: 'on', at: lBaseTs }; });
        const rTaskOps = Object.assign({}, rd.taskOps || {});
        (rd.tasks || []).forEach((t) => { if (!rTaskOps[t]) rTaskOps[t] = { state: 'on', at: rBaseTs }; });

        const mergedTaskOps = {};
        const mergedTasks = [];
        const allTaskLabels = new Set([...(ld.tasks || []), ...(rd.tasks || []), ...Object.keys(lTaskOps), ...Object.keys(rTaskOps)]);
        allTaskLabels.forEach((lbl) => {
          const lo = lTaskOps[lbl];
          const ro = rTaskOps[lbl];
          let winner;
          if (lo && !ro) winner = lo;
          else if (!lo && ro) winner = ro;
          else if (lo.state === ro.state) winner = (ro.at >= lo.at ? ro : lo);
          else {
            // One side 'on', other side 'off': an explicit 'off' only removes if its timestamp is strictly newer
            winner = (lo.state === 'off' && lo.at > ro.at) ? lo : ((ro.state === 'off' && ro.at > lo.at) ? ro : (lo.state === 'on' ? lo : ro));
          }
          mergedTaskOps[lbl] = winner;
          if (winner.state === 'on') mergedTasks.push(lbl);
        });

        // Per-helper CRDT merge
        const lHlpOps = Object.assign({}, ld.helperOps || {});
        (ld.helpers || []).forEach((h) => { if (h && h.helperId && !lHlpOps[h.helperId]) lHlpOps[h.helperId] = { state: 'on', entry: h, at: lBaseTs }; });
        const rHlpOps = Object.assign({}, rd.helperOps || {});
        (rd.helpers || []).forEach((h) => { if (h && h.helperId && !rHlpOps[h.helperId]) rHlpOps[h.helperId] = { state: 'on', entry: h, at: rBaseTs }; });

        const mergedHlpOps = {};
        const mergedHelpersDay = [];
        const allHlpIds = new Set([...Object.keys(lHlpOps), ...Object.keys(rHlpOps)]);
        allHlpIds.forEach((hid) => {
          const lo = lHlpOps[hid];
          const ro = rHlpOps[hid];
          let winner;
          if (lo && !ro) winner = lo;
          else if (!lo && ro) winner = ro;
          else if (lo.state === ro.state) winner = (ro.at >= lo.at ? ro : lo);
          else {
            winner = (lo.state === 'off' && lo.at > ro.at) ? lo : ((ro.state === 'off' && ro.at > lo.at) ? ro : (lo.state === 'on' ? lo : ro));
          }
          mergedHlpOps[hid] = winner;
          if (winner.state === 'on' && winner.entry) mergedHelpersDay.push(winner.entry);
        });

        const mergedDayObj = {
          tasks: mergedTasks,
          helpers: mergedHelpersDay,
          taskOps: mergedTaskOps,
          helperOps: mergedHlpOps,
          updatedAt: Math.max(lBaseTs, rBaseTs)
        };
        if (ld.logged || rd.logged) mergedDayObj.logged = true;
        if (mergedDayObj.logged || mergedTasks.length > 0 || mergedHelpersDay.length > 0) {
          mergedDiary[dKey] = mergedDayObj;
        }
      });

      // Merge per-project Geek Info (microscope) by microscope.updatedAt so edits never revert to defaults!
      const lm = lp.microscope || null;
      const rm = rp.microscope || null;
      let mergedMicroscope = lm || rm || null;
      if (lm && rm) {
        const lmTs = toTs(lm.updatedAt);
        const rmTs = toTs(rm.updatedAt);
        let baseM;
        if (lmTs > 0 || rmTs > 0) {
          baseM = rmTs >= lmTs ? rm : lm;
        } else {
          // Prefer whichever side has non-zero user-configured values (e.g. distanceKm > 0)
          const lConfigured = (Number(lm.distanceKm) || 0) > 0 || (lm.customExtras && lm.customExtras.length > 0);
          const rConfigured = (Number(rm.distanceKm) || 0) > 0 || (rm.customExtras && rm.customExtras.length > 0);
          if (lConfigured && !rConfigured) baseM = lm;
          else if (rConfigured && !lConfigured) baseM = rm;
          else baseM = toTs(rp.updatedAt) >= toTs(lp.updatedAt) ? rm : lm;
        }
        mergedMicroscope = Object.assign({}, lm, rm, baseM, {
          customExtras: mergeArrayById(lm.customExtras, rm.customExtras, delMap),
          updatedAt: Math.max(lmTs, rmTs) || undefined
        });
      }

      // Merge materialOrder by updatedAt
      const lo = lp.materialOrder || null;
      const ro = rp.materialOrder || null;
      let mergedOrder = lo || ro || null;
      if (lo && ro) {
        const loTs = toTs(lo.updatedAt);
        const roTs = toTs(ro.updatedAt);
        mergedOrder = (roTs > loTs) ? ro : (loTs > roTs ? lo : ((lo.items && lo.items.length) >= (ro.items && ro.items.length) ? lo : ro));
      }

      // Merge socketSheets by updatedAt
      const ls = lp.socketSheets || null;
      const rs = rp.socketSheets || null;
      let mergedSockets = ls || rs || null;
      if (ls && rs) {
        const lsTs = toTs(ls.updatedAt);
        const rsTs = toTs(rs.updatedAt);
        if (lsTs > 0 || rsTs > 0) {
          mergedSockets = rsTs > lsTs ? rs : ls;
        } else {
          mergedSockets = (ls.sheets && ls.sheets.length) ? ls : rs;
        }
      }

      // Merge epimetrisi (measurement sheet) cleanly by item id + updatedAt + timestamped tombstones
      const le = lp.epimetrisi || null;
      const re = rp.epimetrisi || null;
      let mergedEpimetrisi = le || re || null;
      if (le && re) {
        const leTs = toTs(le.updatedAt);
        const reTs = toTs(re.updatedAt);
        const baseE = reTs > leTs ? re : le;
        mergedEpimetrisi = Object.assign({}, le, re, baseE, {
          items: mergeArrayById(le.items, re.items, delMap),
          updatedAt: new Date(Math.max(leTs, reTs, Date.now())).toISOString()
        });
      }

      const mergedP = Object.assign({}, lp, rp, {
        name: newer.name || lp.name || rp.name || '',
        employer: newer.employer || lp.employer || rp.employer || '',
        location: newer.location || lp.location || rp.location || '',
        budget: newer.budget != null ? newer.budget : (lp.budget != null ? lp.budget : (rp.budget != null ? rp.budget : null)),
        status: newer.status || lp.status || rp.status || 'active',
        completedAt: newer.completedAt != null ? newer.completedAt : null,
        oneDriveFolderPath: newer.oneDriveFolderPath || lp.oneDriveFolderPath || rp.oneDriveFolderPath || '',
        vbProjectLink: newer.vbProjectLink || lp.vbProjectLink || rp.vbProjectLink || '',
        diaryDays: mergedDiary,
        microscope: mergedMicroscope,
        materialOrder: mergedOrder,
        epimetrisi: mergedEpimetrisi,
        extraDebts: mergeArrayById(lp.extraDebts, rp.extraDebts, delMap),
        materials: mergeArrayById(lp.materials, rp.materials, delMap),
        notes: mergeArrayById(lp.notes, rp.notes, delMap),
        photos: mergeArrayById(lp.photos, rp.photos, delMap),
        plans: mergeArrayById(lp.plans, rp.plans, delMap),
        ydeRecords: mergeArrayById(lp.ydeRecords, rp.ydeRecords, delMap),
        transactions: mergeArrayById(lp.transactions, rp.transactions, delMap),
        subUnits: mergeArrayById(lp.subUnits, rp.subUnits, delMap),
        socketSheets: mergedSockets,
        updatedAt: new Date(Math.max(toTs(lp.updatedAt), toTs(rp.updatedAt), Date.now())).toISOString()
      });
      projMap.set(rp.id, mergedP);
    });

    let projects = Array.from(projMap.values());

    // Absorb any temporary prj_vb_* auto-created duplicates into matching rich seeded/manual projects
    const richProjects = projects.filter((p) => !String(p.id || '').startsWith('prj_vb_') && !isEmptySampleProject(p));
    const absorbedIds = new Set();
    projects.forEach((p) => {
      if (!String(p.id || '').startsWith('prj_vb_')) return;
      const match = richProjects.find((rp) => isSameLogicalProject(p, rp));
      if (!match) return;
      // Merge transactions from prj_vb_* into the rich project without duplicates
      const existingTxs = Array.isArray(match.transactions) ? match.transactions : [];
      (p.transactions || []).forEach((tx) => {
        const dup = existingTxs.some((e) =>
          e.id === tx.id ||
          (tx.vbPaymentId && e.vbPaymentId === tx.vbPaymentId) ||
          (e.kind === tx.kind && e.date === tx.date && Math.abs((Number(e.amount) || 0) - (Number(tx.amount) || 0)) < 0.01)
        );
        if (!dup) existingTxs.unshift(tx);
      });
      match.transactions = existingTxs;
      if ((!match.budget || match.budget <= 0) && p.budget > 0) match.budget = p.budget;
      match.updatedAt = new Date().toISOString();
      absorbedIds.add(p.id);
      delMap[p.id] = Date.now();
    });
    if (absorbedIds.size > 0) {
      projects = projects.filter((p) => !absorbedIds.has(p.id));
    }

    // Drop any previously auto-created non-project wallet/expense prj_vb_* entries
    const nonProjCleanRe = /πορτοφολ|ταμειο|αναληψ|μεταφορ|επιστροφ.*φπα|εξοδ|προσωπικ|καρτα|κλεισιμο/;
    projects = projects.filter((p) => {
      if (String(p.id || '').startsWith('prj_vb_') && nonProjCleanRe.test(normGr(`${p.name || ''} ${p.location || ''}`))) {
        delMap[p.id] = Date.now();
        return false;
      }
      return true;
    });

    // Drop untouched empty "Δείγμα Έργου" once real projects exist
    const nonSample = projects.filter((p) => !isEmptySampleProject(p));
    if (nonSample.length > 0 && nonSample.length < projects.length) {
      projects.filter((p) => isEmptySampleProject(p)).forEach((p) => { delMap[p.id] = Date.now(); });
      projects = nonSample;
    }

    // Ensure activeProjectId points to a valid remaining project
    let activeProjectId = localSt.activeProjectId || remoteSt.activeProjectId || '';
    if (!projects.some((p) => p.id === activeProjectId)) {
      activeProjectId = (projects[0] && projects[0].id) || '';
    }

    // Drop dummy sample helper "Γιώργος" (55€) once real helpers exist
    let mergedHelpers = mergeArrayById(localSt.helpers, remoteSt.helpers, delMap);
    const nonSampleHelpers = mergedHelpers.filter((h) => !(h && h.name === 'Γιώργος' && Number(h.amount) === 55 && h.payType === 'daily' && !h.phone));
    if (nonSampleHelpers.length > 0 && nonSampleHelpers.length < mergedHelpers.length) {
      mergedHelpers.filter((h) => h && h.name === 'Γιώργος' && Number(h.amount) === 55).forEach((h) => { delMap[h.id] = Date.now(); });
      mergedHelpers = nonSampleHelpers;
    }

    const mergedAliases = Object.assign({}, remoteSt.materialAliases || {}, localSt.materialAliases || {});
    Object.keys(mergedAliases).forEach((ak) => {
      if (delMap[`alias:${ak}`]) delete mergedAliases[ak];
    });

    return Object.assign({}, remoteSt, localSt, {
      projects,
      activeProjectId,
      helpers: mergedHelpers,
      workButtons: Array.from(new Set([...(localSt.workButtons || []), ...(remoteSt.workButtons || [])])),
      materialAliases: mergedAliases,
      deletedAtMap: delMap,
      deletedIds: Object.keys(delMap),
      seedVersion: Math.max(Number(localSt.seedVersion) || 0, Number(remoteSt.seedVersion) || 0),
      updatedAt: new Date().toISOString()
    });
  }

  function mergeApothikiStates(localSt, remoteSt) {
    if (!localSt) return remoteSt;
    if (!remoteSt) return localSt;
    const delMap = mergeDeletedAtMaps(localSt, remoteSt);
    const lCutDate = String(localSt.syncCutoffDate || '');
    const rCutDate = String(remoteSt.syncCutoffDate || '');
    const mergedCutoffDate = lCutDate >= rCutDate ? lCutDate : rCutDate;
    const mergedCutoffAt = Math.max(Number(localSt.syncCutoffAt) || 0, Number(remoteSt.syncCutoffAt) || 0);
    const mergedAnnualYear = Math.max(Number(localSt.lastAnnualResetYear) || 0, Number(remoteSt.lastAnnualResetYear) || 0) || new Date().getFullYear();
    const lSet = (localSt.settings && typeof localSt.settings === 'object') ? localSt.settings : {};
    const rSet = (remoteSt.settings && typeof remoteSt.settings === 'object') ? remoteSt.settings : {};
    const lAuto = typeof lSet.autoYearlyReset === 'boolean' ? lSet.autoYearlyReset : undefined;
    const rAuto = typeof rSet.autoYearlyReset === 'boolean' ? rSet.autoYearlyReset : undefined;
    const lKeyTs = toTs(lSet.geminiApiKeyUpdatedAt);
    const rKeyTs = toTs(rSet.geminiApiKeyUpdatedAt);
    let mergedApiKey = '';
    let mergedModel = '';
    if (lKeyTs > 0 || rKeyTs > 0) {
      if (rKeyTs > lKeyTs) {
        mergedApiKey = String(rSet.geminiApiKey || '').trim();
        mergedModel = String(rSet.geminiModel || '').trim();
      } else {
        mergedApiKey = String(lSet.geminiApiKey || '').trim();
        mergedModel = String(lSet.geminiModel || '').trim();
      }
    } else {
      // Never wipe a configured key on laptop/cloud with an empty default string from another device!
      const lk = String(lSet.geminiApiKey || '').trim();
      const rk = String(rSet.geminiApiKey || '').trim();
      mergedApiKey = lk || rk;
      mergedModel = String(lk ? (lSet.geminiModel || rSet.geminiModel || '') : (rSet.geminiModel || lSet.geminiModel || '')).trim();
    }
    const mergedKeyTs = Math.max(lKeyTs, rKeyTs);
    const mergedSettings = Object.assign({}, rSet, lSet, {
      geminiApiKey: mergedApiKey,
      geminiModel: mergedModel,
      geminiApiKeyUpdatedAt: mergedKeyTs > 0 ? new Date(mergedKeyTs).toISOString() : (lSet.geminiApiKeyUpdatedAt || rSet.geminiApiKeyUpdatedAt || ''),
      autoYearlyReset: lAuto !== undefined ? lAuto : (rAuto !== undefined ? rAuto : true)
    });
    return Object.assign({}, remoteSt, localSt, {
      items: mergeArrayById(localSt.items, remoteSt.items, delMap),
      movements: mergeArrayById(localSt.movements, remoteSt.movements, delMap)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
      pendingReceipts: mergeArrayById(localSt.pendingReceipts, remoteSt.pendingReceipts, delMap),
      importedInvoices: mergeArrayById(localSt.importedInvoices, remoteSt.importedInvoices, delMap).slice(0, 200),
      yearlyArchives: mergeArrayById(localSt.yearlyArchives, remoteSt.yearlyArchives, delMap).slice(0, 15),
      syncCutoffDate: mergedCutoffDate || '2026-12-12',
      syncCutoffAt: mergedCutoffAt,
      lastAnnualResetYear: mergedAnnualYear,
      settings: mergedSettings,
      deletedAtMap: delMap,
      deletedIds: Object.keys(delMap),
      updatedAt: new Date().toISOString()
    });
  }

  function mergeDebtsStates(localSt, remoteSt) {
    if (!localSt && !remoteSt) return null;
    const loc = (localSt && typeof localSt === 'object') ? localSt : {};
    const remRaw = (remoteSt && typeof remoteSt === 'object') ? remoteSt : {};
    // Backwards-compatible rescue for any supplierDebts written under nested remRaw.data by older Portofoli builds
    const remLegacy = (remRaw.data && typeof remRaw.data === 'object') ? remRaw.data : {};
    const remSup = mergeArrayById(remRaw.supplierDebts, remLegacy.supplierDebts, {});
    const remRec = mergeArrayById(remRaw.manualReceivables, remLegacy.manualReceivables, {});
    const delMap = mergeDeletedAtMaps(loc, remRaw);
    return {
      supplierDebts: mergeArrayById(loc.supplierDebts, remSup, delMap),
      manualReceivables: mergeArrayById(loc.manualReceivables, remRec, delMap),
      deletedAtMap: delMap,
      deletedIds: Object.keys(delMap),
      updatedAt: new Date(Math.max(toTs(loc.updatedAt), toTs(remRaw.updatedAt), toTs(remLegacy.updatedAt), Date.now())).toISOString()
    };
  }

  function mergePendingOffersStates(localSt, remoteSt) {
    if (!localSt && !remoteSt) return null;
    const loc = (localSt && typeof localSt === 'object') ? localSt : {};
    const rem = (remoteSt && typeof remoteSt === 'object') ? remoteSt : {};
    const delMap = mergeDeletedAtMaps(loc, rem);
    return {
      items: mergeArrayById(loc.items, rem.items, delMap)
        .sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))),
      deletedAtMap: delMap,
      deletedIds: Object.keys(delMap),
      updatedAt: new Date(Math.max(toTs(loc.updatedAt), toTs(rem.updatedAt), Date.now())).toISOString()
    };
  }

  /* ---------------- Cross-App Bridges (Zero Double-Posting!) ---------------- */
  function projectDisplayKey(p) {
    if (!p) return 'Έργο';
    if (p.employer && p.name && !p.name.toLowerCase().includes(p.employer.toLowerCase())) {
      return `${p.employer} — ${p.name}`;
    }
    return p.name || p.employer || 'Έργο';
  }

  function normGr(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ς/g, 'σ')
      .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function cleanVbProjectBaseName(projName) {
    // Strip parenthetical sub-tags like "(ΥΔΕ)", "(θεμελίωση)", "(εργοταξιακό)" when matching parent project
    return String(projName || '')
      .replace(/\s*\([^)]*\)\s*/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function mapVbMethodToImer(payMethod) {
    const m = normGr(payMethod);
    if (m.includes('καταθεσ') || m.includes('τραπεζ')) return 'bank';
    if (m.includes('pos') || m.includes('iris') || m.includes('καρτ')) return 'pos_iris';
    return 'cash';
  }

  function daysApart(d1, d2) {
    if (!d1 || !d2) return 999;
    const t1 = Date.parse(String(d1).slice(0, 10) + 'T12:00:00Z');
    const t2 = Date.parse(String(d2).slice(0, 10) + 'T12:00:00Z');
    if (isNaN(t1) || isNaN(t2)) return 999;
    return Math.abs(t1 - t2) / 86400000;
  }

  // Bridge 1A: Ημερολόγιο Έργου -> Vision Board 2027
  // - ALL new Ημερολόγιο incomes, expenses, AND paid helpers go into Vision Board's
  //   «⚡ Γρήγορη Προς Επεξεργασία» (quickItems) with 100% native VB schema & prefill hints,
  //   so the user confirms them cleanly alongside «Πορτοφόλι μου» with automatic duplicate detection!
  function syncImerologioToVisionBoard(opts) {
    const imer = readJson(STORAGE_KEYS.imerologio, null);
    const vb = readJson(STORAGE_KEYS.visionBoard, null);
    if (!imer || !Array.isArray(imer.projects)) {
      return { ok: false, message: 'Δεν βρέθηκαν δεδομένα Ημερολογίου Έργου σε αυτόν τον browser.' };
    }
    const vbState = (vb && typeof vb === 'object') ? vb : {
      payments: [], expenses: [], helper: [], materials: [], projectExtras: [], quickItems: [], deletedIds: []
    };
    if (!Array.isArray(vbState.payments)) vbState.payments = [];
    if (!Array.isArray(vbState.expenses)) vbState.expenses = [];
    if (!Array.isArray(vbState.helper)) vbState.helper = [];
    if (!Array.isArray(vbState.quickItems)) vbState.quickItems = [];
    const vbDeleted = new Set((vbState.deletedIds || []).map(String));

    const existingRefs = new Set();
    const existingIds = new Set();
    [...vbState.payments, ...vbState.expenses, ...vbState.helper, ...vbState.quickItems].forEach((row) => {
      if (row && row.tnSyncRef) existingRefs.add(String(row.tnSyncRef));
      if (row && row.id) existingIds.add(String(row.id));
    });

    function alreadyFinalizedSame(kindCat, dateStr, amt) {
      if (kindCat === 'income') {
        return vbState.payments.some((r) => r && Math.abs((Number(r.amount) || 0) - amt) < 0.01 && daysApart(r.date, dateStr) <= 1);
      }
      if (kindCat === 'helper') {
        return vbState.helper.some((r) => r && Math.abs((Number(r.amount) || 0) - amt) < 0.01 && daysApart(r.date, dateStr) <= 1);
      }
      return vbState.expenses.some((r) => r && Math.abs((Number(r.amount) || 0) - amt) < 0.01 && daysApart(r.date, dateStr) <= 1);
    }

    const catLabels = {
      fuels: 'Καύσιμα',
      tools_consumables: 'Εργαλεία / εξοπλισμός',
      materials: 'Υλικά',
      other: 'Λοιπά έξοδα'
    };
    const methodLabels = {
      cash: 'Μετρητά',
      bank: 'Κατάθεση',
      pos_iris: 'POS / IRIS'
    };

    let addedPayments = 0;
    let addedExpenses = 0;
    let addedHelpers = 0;
    let addedQuick = 0;
    let skipped = 0;

    imer.projects.forEach((p) => {
      const projKey = projectDisplayKey(p);
      // 1. Transactions (Incomes & Expenses) -> Vision Board Γρήγορη (quickItems)
      (p.transactions || []).forEach((tx) => {
        const amt = Number(tx.amount) || 0;
        if (!(amt > 0)) return;
        // NEVER bounce back a transaction that originated from Vision Board!
        if (tx.source === 'vision_board' || (tx.vbPaymentId && existingIds.has(String(tx.vbPaymentId)))) {
          skipped++;
          return;
        }
        const ref = `imer_tx:${p.id}:${tx.id}`;
        if (existingRefs.has(ref) || vbDeleted.has(ref)) {
          skipped++;
          return;
        }
        const txDate = tx.date || new Date().toISOString().slice(0, 10);
        const vbCat = tx.kind === 'income' ? 'income' : 'expense';
        // Skip if identical finalized record already exists in Vision Board (prevents duplicate with manual/wallet finalized entry)
        if (alreadyFinalizedSame(vbCat, txDate, amt)) {
          skipped++;
          return;
        }
        const nowTs = Date.now();
        const noteText = tx.kind === 'income'
          ? `[Ημερολόγιο: ${projKey}] ${tx.paymentStatus === 'exoflesi' ? 'Εξόφληση' : 'Έναντι'} (${methodLabels[tx.paymentMethod] || 'Μετρητά'}${tx.vatIncluded ? ', Με ΦΠΑ' : ''})${tx.description ? ' — ' + tx.description : ''}`
          : `[Ημερολόγιο: ${projKey}] ${catLabels[tx.expenseCategory] || 'Λοιπά έξοδα'}${tx.description ? ' — ' + tx.description : ''}`;

        vbState.quickItems.unshift({
          id: ref,
          tnSyncRef: ref,
          sourceApp: 'imerologio_ergou',
          date: txDate,
          category: vbCat,
          amount: amt,
          note: noteText,
          // Prefill hints honored automatically by Vision Board startFinalizeQuickDraft!
          client: p.employer || p.name,
          project: p.name,
          payKind: tx.paymentStatus === 'exoflesi' ? 'final' : 'advance',
          payMethod: methodLabels[tx.paymentMethod] || 'Μετρητά',
          vat: tx.vatIncluded ? 'yes' : 'no',
          withholding3: Boolean(tx.withholding3),
          quoteTotal: Number(p.budget) || 0,
          expCategory: catLabels[tx.expenseCategory] || 'Λοιπά έξοδα',
          dedupKey: ['quick', txDate, vbCat, amt.toFixed(2), noteText.toLowerCase()].join('|'),
          updatedAt: nowTs
        });
        if (tx.kind === 'income') addedPayments++;
        else addedExpenses++;
        addedQuick++;
        existingRefs.add(ref);
      });

      // 2. Daily Helper Attendance (rateType !== 'monthly' & computedCost > 0) -> DIRECTLY into Vision Board Βοηθός (state.helper)!
      // Monthly helpers (rateType === 'monthly', e.g., Θανάσης) are NOT auto-sent; entered manually in VB on payroll.
      const helperDefs = Array.isArray(imer.helpers) ? imer.helpers : [];
      if (!Array.isArray(vbState.helper)) vbState.helper = [];
      Object.keys(p.diaryDays || {}).forEach((dKey) => {
        const day = p.diaryDays[dKey];
        (day && day.helpers || []).forEach((h) => {
          const hDef = helperDefs.find((hd) => hd.id === h.helperId) || null;
          const rType = h.rateType || (hDef && hDef.rateType) || 'daily';
          if (rType === 'monthly') { skipped++; return; }
          const cost = Number(h && h.computedCost) || 0;
          if (!(cost > 0)) return;
          if (h.source === 'vision_board') { skipped++; return; }
          const ref = `imer_hlp:${p.id}:${dKey}:${h.helperId || normGr(h.helperName)}`;
          if (vbDeleted.has(ref)) {
            skipped++;
            return;
          }
          const existingHlp = vbState.helper.find((x) => String(x.id) === ref || x.tnSyncRef === ref);
          const noteText = `[Ημερολόγιο: ${projKey}] Βοηθός ${h.helperName || ''}${h.factor === 0.5 ? ' (½ μέρα)' : ''}`.trim();
          if (existingHlp) {
            if (Math.abs((Number(existingHlp.amount) || 0) - cost) >= 0.01 || existingHlp.notes !== noteText) {
              existingHlp.amount = cost;
              existingHlp.notes = noteText;
              existingHlp.updatedAt = Date.now();
              addedHelpers++;
            } else {
              skipped++;
            }
            return;
          }
          if (alreadyFinalizedSame('helper', dKey, cost)) {
            skipped++;
            return;
          }
          vbState.helper.unshift({
            id: ref,
            tnSyncRef: ref,
            sourceApp: 'imerologio_ergou',
            date: dKey,
            kind: 'Ημερομίσθιο βοηθού (ημερήσιο)',
            amount: cost,
            project: p.name,
            helperName: h.helperName || '',
            notes: noteText,
            dedupKey: ['helper', dKey, 'ημερομισθιο βοηθου (ημερησιο)', cost.toFixed(2), noteText.toLowerCase()].join('|'),
            updatedAt: Date.now()
          });
          // Clean up any older quickItems draft with same ref if present
          vbState.quickItems = (vbState.quickItems || []).filter((q) => String(q.id) !== ref && q.tnSyncRef !== ref);
          addedHelpers++;
          existingRefs.add(ref);
        });
      });
    });

    if (addedQuick > 0 || addedHelpers > 0) {
      vbState.pendingSync = true;
      vbState.updatedAt = Date.now();
      writeJson(STORAGE_KEYS.visionBoard, vbState);
      if (opts && opts.pushCloud) {
        pushVisionBoardQuickItemsToCloud();
      }
    }

    return {
      ok: true,
      addedPayments,
      addedExpenses,
      addedHelpers,
      addedQuick,
      skipped,
      totalAdded: addedQuick + addedHelpers
    };
  }

  // Real-time direct sync for a single daily helper attendance entry: Ημερολόγιο -> Vision Board Βοηθός (state.helper)
  // Monthly helpers (rateType === 'monthly') are intentionally ignored (entered manually on payroll in Vision Board).
  function syncDailyHelperToVisionBoard(project, dateKey, helperEntry, isRemoved) {
    if (!project || !dateKey || !helperEntry) return { ok: false, skipped: true };
    const imer = readJson(STORAGE_KEYS.imerologio, null);
    const helperDefs = (imer && Array.isArray(imer.helpers)) ? imer.helpers : [];
    const hDef = helperDefs.find((hd) => hd.id === helperEntry.helperId) || null;
    const rType = helperEntry.rateType || (hDef && hDef.rateType) || 'daily';
    if (rType === 'monthly') return { ok: true, skipped: true, reason: 'monthly' };

    const vbState = readJson(STORAGE_KEYS.visionBoard, null);
    if (!vbState || typeof vbState !== 'object') return { ok: false, skipped: true };
    if (!Array.isArray(vbState.helper)) vbState.helper = [];
    if (!Array.isArray(vbState.quickItems)) vbState.quickItems = [];
    if (!Array.isArray(vbState.deletedIds)) vbState.deletedIds = [];

    const ref = `imer_hlp:${project.id}:${dateKey}:${helperEntry.helperId || normGr(helperEntry.helperName)}`;
    const cost = Number(helperEntry.computedCost) || 0;
    const projKey = project.name || 'Έργο';

    if (isRemoved || !(cost > 0)) {
      const before = vbState.helper.length;
      vbState.helper = vbState.helper.filter((x) => String(x.id) !== ref && x.tnSyncRef !== ref);
      vbState.quickItems = vbState.quickItems.filter((q) => String(q.id) !== ref && q.tnSyncRef !== ref);
      if (vbState.helper.length !== before) {
        if (!vbState.deletedIds.includes(ref)) vbState.deletedIds.push(ref);
        vbState.pendingSync = true;
        vbState.updatedAt = Date.now();
        writeJson(STORAGE_KEYS.visionBoard, vbState);
        pushVisionBoardQuickItemsToCloud();
        return { ok: true, action: 'removed', ref };
      }
      return { ok: true, action: 'none' };
    }

    // Revive if previously tombstoned
    vbState.deletedIds = vbState.deletedIds.filter((d) => String(d) !== ref);
    vbState.quickItems = vbState.quickItems.filter((q) => String(q.id) !== ref && q.tnSyncRef !== ref);
    const noteText = `[Ημερολόγιο: ${projKey}] Βοηθός ${helperEntry.helperName || ''}${helperEntry.factor === 0.5 ? ' (½ μέρα)' : ''}`.trim();
    const existing = vbState.helper.find((x) => String(x.id) === ref || x.tnSyncRef === ref);
    if (existing) {
      existing.date = dateKey;
      existing.kind = 'Ημερομίσθιο βοηθού (ημερήσιο)';
      existing.amount = cost;
      existing.project = projKey;
      existing.helperName = helperEntry.helperName || '';
      existing.notes = noteText;
      existing.updatedAt = Date.now();
    } else {
      vbState.helper.unshift({
        id: ref,
        tnSyncRef: ref,
        sourceApp: 'imerologio_ergou',
        date: dateKey,
        kind: 'Ημερομίσθιο βοηθού (ημερήσιο)',
        amount: cost,
        project: projKey,
        helperName: helperEntry.helperName || '',
        notes: noteText,
        dedupKey: ['helper', dateKey, 'ημερομισθιο βοηθου (ημερησιο)', cost.toFixed(2), noteText.toLowerCase()].join('|'),
        updatedAt: Date.now()
      });
    }
    vbState.pendingSync = true;
    vbState.updatedAt = Date.now();
    writeJson(STORAGE_KEYS.visionBoard, vbState);
    pushVisionBoardQuickItemsToCloud();
    return { ok: true, action: existing ? 'updated' : 'added', ref, amount: cost };
  }

  // Bridge 1B (Reverse): Vision Board 2027 -> Ημερολόγιο Έργου
  // - Matches existing Ημερολόγιο projects smartly (by project name / keywords / client, incl. (ΥΔΕ) / (θεμελίωση))
  // - Optionally creates missing OPEN projects from Vision Board (projects with advance payments & no final yet)
  // - Skips wages ('wage') and one-off repairs ('Βλάβη / Συντήρηση') so Ημερολόγιο stays clean!
  function syncVisionBoardToImerologio(opts) {
    const vb = (opts && opts.vbData) || readJson(STORAGE_KEYS.visionBoard, null);
    const imer = readJson(STORAGE_KEYS.imerologio, null);
    if (!vb || !Array.isArray(vb.payments)) {
      return { ok: false, message: 'Δεν βρέθηκαν δεδομένα Vision Board (payments).' };
    }
    if (!imer || !Array.isArray(imer.projects)) {
      return { ok: false, message: 'Ανοίξτε πρώτα 1 φορά το Ημερολόγιο Έργου ώστε να αρχικοποιηθούν τα έργα.' };
    }

    const createMissingOpen = !opts || opts.createMissingOpenProjects !== false;

    function findMatchingImerProject(vbPay) {
      const rawProj = cleanVbProjectBaseName(vbPay.project || '');
      const normProj = normGr(rawProj);
      const normClient = normGr(vbPay.client || '');

      // Exclude noise terms that shouldn't match by generic word alone
      const stopWords = new Set(['εργο', 'νεα', 'εγκατασταση', 'ανακαινιση', 'βλαβη', 'συντηρηση', 'υδε', 'μικρο', '4']);
      const projTokens = normProj.split(' ').filter((t) => t.length >= 3 && !stopWords.has(t));

      let best = null;
      let bestScore = 0;

      imer.projects.forEach((p) => {
        const pName = normGr(p.name);
        const pLoc = normGr(p.location);
        const pEmp = normGr(p.employer);
        const hay = `${pName} ${pLoc} ${pEmp}`;

        let score = 0;
        if (normProj && (pName.includes(normProj) || pLoc.includes(normProj))) {
          score += 100;
        }
        if (projTokens.length > 0) {
          let hits = 0;
          projTokens.forEach((t) => { if (hay.includes(t)) hits++; });
          if (hits === projTokens.length) score += 85;
          else if (hits > 0) score += hits * 35;
        }
        // If VB payment has no project field, match by client name bidirectionally (e.g. short surname <-> full client name)
        if (!normProj && normClient && normClient.length >= 4) {
          if (pName.includes(normClient) || (pName.length >= 4 && normClient.includes(pName))) {
            score += 80;
          } else {
            const clientTokens = normClient.split(' ').filter((t) => t.length >= 4);
            const cHits = clientTokens.filter((t) => hay.includes(t)).length;
            if (clientTokens.length > 0 && cHits === clientTokens.length) score += 80;
            else if (cHits > 0) score += cHits * 42;
          }
        }
        // Also allow matching combined client+project tokens when project names differ slightly
        if (normProj && normClient) {
          const comboTokens = normGr(`${normClient} ${normProj}`).split(' ').filter((t) => t.length >= 4 && !stopWords.has(t));
          if (comboTokens.length >= 2) {
            const cHits = comboTokens.filter((t) => hay.includes(t)).length;
            if (cHits >= 2 && score < 75) score = Math.max(score, 75);
          }
        }
        if (normClient && pEmp && (pEmp.includes(normClient) || normClient.includes(pEmp))) {
          score += 15;
        }
        if (score > bestScore) {
          bestScore = score;
          best = p;
        }
      });

      return bestScore >= 70 ? best : null;
    }

    // Group Vision Board payments by normalized group key to detect OPEN projects (have advance & no final)
    const nonProjectRe = /πορτοφολ|ταμειο|αναληψ|μεταφορ|επιστροφ.*φπα|εξοδ|προσωπικ|καρτα|κλεισιμο/;
    const groups = {};
    vb.payments.forEach((pay) => {
      if (!pay || pay.kind === 'wage') return;
      const src = normGr(pay.source || '');
      if (src.includes('βλαβη') || src.includes('ημερομισθ') || src.includes('επιστροφ')) return;
      const baseProj = cleanVbProjectBaseName(pay.project || '');
      const client = String(pay.client || '').trim();
      const combinedText = normGr(`${pay.source || ''} ${client} ${baseProj} ${pay.notes || ''}`);
      if (nonProjectRe.test(combinedText)) return;
      const key = normGr(baseProj ? `${client}|${baseProj}` : `${client}|__noproj__`);
      if (!key || key === '|__noproj__') return;
      const isProjectSource = src.includes('εγκαταστασ') || src.includes('ανακαινισ') || src.includes('συνεργασ') || src.includes('υπεργολαβ');
      if (!groups[key]) {
        groups[key] = { client, baseProj, payments: [], hasAdvance: false, hasFinal: false, isProjectSource: false, maxQuote: 0, minDate: '' };
      }
      const g = groups[key];
      g.payments.push(pay);
      if (isProjectSource) g.isProjectSource = true;
      if (pay.kind === 'advance') g.hasAdvance = true;
      const isSubPhaseFinal = /\([^)]+\)/.test(String(pay.project || '')) ||
        normGr(pay.project || '').includes('υδε') ||
        normGr(pay.project || '').includes('εργοταξ') ||
        normGr(pay.project || '').includes('θεμελιωσ');
      if (pay.kind === 'final' && !isSubPhaseFinal) {
        g.hasFinal = true;
      }
      if (Number(pay.quoteTotal) > g.maxQuote) g.maxQuote = Number(pay.quoteTotal);
      if (pay.date && (!g.minDate || pay.date < g.minDate)) g.minDate = pay.date;
    });

    let importedPayments = 0;
    let skippedPayments = 0;
    let createdProjects = 0;
    const matchedSummary = {};

    function attachPaymentToProject(targetProj, pay) {
      if (!Array.isArray(targetProj.transactions)) targetProj.transactions = [];
      const txId = `vb_pay_${pay.id || (pay.date + '_' + pay.amount)}`;
      // Deduplicate by vbPaymentId, tnSyncRef, or exact same date+amount+kind
      const existingTx = targetProj.transactions.find((t) =>
        t.id === txId ||
        (pay.id && t.vbPaymentId === String(pay.id)) ||
        (pay.tnSyncRef && pay.tnSyncRef === `imer_tx:${targetProj.id}:${t.id}`) ||
        (t.kind === 'income' && t.date === pay.date && Math.abs((Number(t.amount) || 0) - (Number(pay.amount) || 0)) < 0.01)
      );
      function ensureKnownMaterialsExpense(proj, p) {
        const km = Number(p.knownMaterials) || 0;
        if (!(km > 0)) return false;
        // Skip if project already tracks detailed Excel materials in its Materials tab (prevent double-counting!)
        if ((proj.materials || []).length > 0) return false;
        const matTxId = `vb_mat_${p.id || (p.date + '_' + km)}`;
        const already = (proj.transactions || []).some((t) =>
          t.id === matTxId ||
          (t.kind === 'expense' && t.expenseCategory === 'materials' && t.date === p.date && Math.abs((Number(t.amount) || 0) - km) < 0.01)
        );
        if (already) return false;
        proj.transactions.unshift({
          id: matTxId,
          vbMaterialFromPaymentId: String(p.id || ''),
          kind: 'expense',
          date: p.date || new Date().toISOString().slice(0, 10),
          amount: km,
          vatIncluded: false,
          vatRate: 24,
          paymentStatus: null,
          paymentMethod: null,
          expenseCategory: 'materials',
          subUnitId: '',
          description: `Υλικά έργου${p.project ? ' — ' + p.project : ''} (από Vision Board)`,
          source: 'vision_board',
          syncStatus: 'synced',
          visionBoardCompleted: true,
          createdAt: new Date().toISOString()
        });
        proj.updatedAt = new Date().toISOString();
        return true;
      }

      if (existingTx) {
        let updated = false;
        const payTs = toTs(pay.updatedAt);
        const txTs = toTs(existingTx.updatedAt || existingTx.createdAt);
        // Propagate edits made in Vision Board back into Ημερολόγιο when Vision Board record is newer!
        const newAmt = Number(pay.amount) || 0;
        const newVat = pay.vat === 'yes' || pay.vat === true;
        const newWh3 = Boolean(pay.withholding3);
        const newStatus = pay.kind === 'final' ? 'exoflesi' : 'enanti';
        const newMethod = mapVbMethodToImer(pay.payMethod);
        if (payTs > txTs) {
          if (newAmt > 0 && Math.abs((Number(existingTx.amount) || 0) - newAmt) >= 0.01) { existingTx.amount = newAmt; updated = true; }
          if (pay.date && existingTx.date !== pay.date) { existingTx.date = pay.date; updated = true; }
          if (Boolean(existingTx.vatIncluded) !== newVat) { existingTx.vatIncluded = newVat; updated = true; }
          if (Boolean(existingTx.withholding3) !== newWh3) { existingTx.withholding3 = newWh3; updated = true; }
          if (existingTx.paymentStatus !== newStatus) { existingTx.paymentStatus = newStatus; updated = true; }
          if (existingTx.paymentMethod !== newMethod) { existingTx.paymentMethod = newMethod; updated = true; }
          if (pay.id && !existingTx.vbPaymentId) { existingTx.vbPaymentId = String(pay.id); updated = true; }
          if (updated) {
            existingTx.updatedAt = new Date(payTs).toISOString();
            importedPayments++;
          }
        } else if (newWh3 && !existingTx.withholding3) {
          existingTx.withholding3 = true;
          updated = true;
        }
        if ((!targetProj.budget || targetProj.budget <= 0) && Number(pay.quoteTotal) > 0) {
          targetProj.budget = Number(pay.quoteTotal);
          updated = true;
        }
        if (ensureKnownMaterialsExpense(targetProj, pay)) {
          importedPayments++;
          matchedSummary[targetProj.name] = (matchedSummary[targetProj.name] || 0) + 1;
          updated = true;
        }
        if (updated) targetProj.updatedAt = new Date().toISOString();
        skippedPayments++;
        return updated;
      }
      const descParts = [];
      if (pay.project) descParts.push(pay.project);
      if (pay.notes) descParts.push(pay.notes);
      descParts.push('(από Vision Board)');

      targetProj.transactions.unshift({
        id: txId,
        vbPaymentId: String(pay.id || ''),
        kind: 'income',
        date: pay.date || new Date().toISOString().slice(0, 10),
        amount: Number(pay.amount) || 0,
        vatIncluded: pay.vat === 'yes' || pay.vat === true,
        vatRate: 24,
        withholding3: Boolean(pay.withholding3),
        paymentStatus: pay.kind === 'final' ? 'exoflesi' : 'enanti',
        paymentMethod: mapVbMethodToImer(pay.payMethod),
        subUnitId: '',
        description: descParts.join(' — '),
        source: 'vision_board',
        syncStatus: 'synced',
        visionBoardCompleted: true,
        createdAt: new Date().toISOString()
      });

      ensureKnownMaterialsExpense(targetProj, pay);

      if ((!targetProj.budget || targetProj.budget <= 0) && Number(pay.quoteTotal) > 0) {
        targetProj.budget = Number(pay.quoteTotal);
      }
      targetProj.updatedAt = new Date().toISOString();
      importedPayments++;
      matchedSummary[targetProj.name] = (matchedSummary[targetProj.name] || 0) + 1;
      return true;
    }

    // Pass 1: Match every eligible Vision Board payment to an EXISTING Ημερολόγιο project
    const unmatchedOpenGroups = [];
    const unmatchedSubGroups = [];
    Object.values(groups).forEach((g) => {
      const samplePay = { client: g.client, project: g.baseProj };
      const existingProj = findMatchingImerProject(samplePay);
      if (existingProj) {
        g.payments.forEach((pay) => attachPaymentToProject(existingProj, pay));
      } else if (createMissingOpen && g.isProjectSource && g.hasAdvance && !g.hasFinal) {
        unmatchedOpenGroups.push(g);
      } else {
        unmatchedSubGroups.push(g);
      }
    });

    // Pass 2: Create missing OPEN projects from Vision Board (only unfinished projects with advance!)
    const imerDelSet = new Set(imer.deletedIds || []);
    unmatchedOpenGroups.forEach((g) => {
      const projName = g.baseProj
        ? (g.client ? `${g.client} — ${g.baseProj}` : g.baseProj)
        : g.client;
      const newProjId = 'prj_vb_' + normGr(projName).replace(/\s+/g, '_').slice(0, 32);
      if (imerDelSet.has(newProjId)) return;
      const newProj = {
        id: newProjId,
        name: projName,
        employer: g.client || projName,
        location: g.baseProj || '',
        startDate: g.minDate || new Date().toISOString().slice(0, 10),
        budget: g.maxQuote > 0 ? g.maxQuote : null,
        projectType: 'standard',
        status: 'active',
        completedAt: null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        history: [{
          at: new Date().toISOString(),
          field: 'Εισαγωγή από Vision Board',
          oldVal: '',
          newVal: `Ανοιχτό έργο (${g.payments.length} πληρωμές)`,
          note: ''
        }],
        subUnits: [],
        diaryDays: {},
        materials: [],
        materialOrder: { supplierName: '', deliveryNote: '', aneuChecked: false, aneuText: 'Άνευ ...', items: [] },
        socketSheets: null,
        oneDriveFolderPath: '',
        notes: [],
        photos: [],
        plans: [],
        ydeRecords: [],
        transactions: [],
        microscope: {
          distanceKm: 0, commuteMinutesOneWay: 20, workHoursPerDay: 8,
          fuelConsumptionPer100: 7.5, fuelPricePerLiter: 1.75,
          serviceCost: 250, serviceIntervalKm: 15000,
          coffeesPerDay: 1, coffeePrice: 2.2, customExtras: []
        }
      };

      if (!imer.projects.some((p) => p.id === newProj.id)) {
        imer.projects.push(newProj);
        createdProjects++;
      }
      const target = imer.projects.find((p) => p.id === newProj.id) || newProj;
      g.payments.forEach((pay) => attachPaymentToProject(target, pay));
    });

    // Pass 3: Match any remaining sub-phase payments (e.g. temporary site power) onto newly created open projects in Run 1 so Run 2 is 100% idempotent
    unmatchedSubGroups.forEach((g) => {
      const samplePay = { client: g.client, project: g.baseProj };
      const newlyMatched = findMatchingImerProject(samplePay);
      if (newlyMatched) {
        g.payments.forEach((pay) => attachPaymentToProject(newlyMatched, pay));
      }
    });

    // Pass 4: Sync Vision Board helper payouts matched to an Ημερολόγιο project (without duplicating existing attendance!)
    let importedHelpers = 0;
    (vb.helper || []).forEach((vh) => {
      if (!vh || !vh.date || !(Number(vh.amount) > 0)) return;
      if (!vh.project) return;
      const targetProj = findMatchingImerProject({ client: '', project: vh.project });
      if (!targetProj) return;
      const dKey = String(vh.date).slice(0, 10);
      if (!targetProj.diaryDays) targetProj.diaryDays = {};
      // Never invent phantom historical workdays before 2026-12-25 for lump-sum Vision Board payouts
      if (!targetProj.diaryDays[dKey]) {
        if (dKey < '2026-12-25') return;
        targetProj.diaryDays[dKey] = { tasks: [], helpers: [], taskOps: {}, helperOps: {}, updatedAt: toTs(vh.updatedAt) || Date.now() };
      }
      const day = targetProj.diaryDays[dKey];
      if (!Array.isArray(day.helpers)) day.helpers = [];
      const hNameNorm = normGr(vh.name || '');
      const rosterHit = (imer.helpers || []).find((rh) => hNameNorm && normGr(rh.name).includes(hNameNorm));
      const hId = (rosterHit && rosterHit.id) || ('hlp_vb_' + (hNameNorm || 'helper').replace(/\s+/g, '_'));
      const existingH = day.helpers.find((x) => x.helperId === hId || (hNameNorm && normGr(x.helperName) === hNameNorm));
      if (existingH) {
        // Update computedCost if it was 0 or Vision Board edit is newer
        const vhTs = toTs(vh.updatedAt);
        if ((!(Number(existingH.computedCost) > 0) || vhTs > toTs(day.updatedAt)) && Number(existingH.computedCost) !== Number(vh.amount)) {
          existingH.computedCost = Number(vh.amount);
          day.updatedAt = Math.max(toTs(day.updatedAt), vhTs || Date.now());
          targetProj.updatedAt = new Date().toISOString();
          importedHelpers++;
        }
      } else {
        const entry = {
          helperId: hId,
          helperName: (rosterHit && rosterHit.name) || vh.name || 'Βοηθός',
          rateType: 'daily',
          rateAmount: Number(vh.amount),
          factor: 1,
          computedCost: Number(vh.amount),
          source: 'vision_board',
          vbHelperId: String(vh.id || '')
        };
        day.helpers.push(entry);
        if (!day.helperOps) day.helperOps = {};
        day.helperOps[hId] = { state: 'on', entry, at: toTs(vh.updatedAt) || Date.now() };
        day.updatedAt = Math.max(toTs(day.updatedAt), toTs(vh.updatedAt) || Date.now());
        targetProj.updatedAt = new Date().toISOString();
        importedHelpers++;
      }
    });

    // Pass 5: Propagate Vision Board DELETED payments -> remove matching transactions from Ημερολόγιο (strict timestamp check!)
    let deletedPayments = 0;
    const vbDelMap = mergeDeletedAtMaps(vb, null);
    const activeVbPayIds = new Set((vb.payments || []).map((x) => String(x && x.id || '')).filter(Boolean));
    if (!imer.deletedAtMap || typeof imer.deletedAtMap !== 'object') imer.deletedAtMap = {};
    if (!Array.isArray(imer.deletedIds)) imer.deletedIds = [];
    imer.projects.forEach((p) => {
      if (!Array.isArray(p.transactions)) return;
      const before = p.transactions.length;
      p.transactions = p.transactions.filter((tx) => {
        if (!tx) return false;
        const vbPid = String(tx.vbPaymentId || (String(tx.id || '').startsWith('vb_pay_') ? String(tx.id).slice(7) : '')).trim();
        const refKey = `imer_tx:${p.id}:${tx.id}`;
        const delTs = Math.max(
          vbPid ? (Number(vbDelMap[vbPid]) || 0) : 0,
          Number(vbDelMap[refKey]) || 0,
          Number(vbDelMap[tx.id]) || 0
        );
        const txTs = toTs(tx.updatedAt || tx.createdAt);
        const isDeletedInVb = (delTs > 0 && delTs >= txTs) ||
          (vbPid && tx.source === 'vision_board' && !activeVbPayIds.has(vbPid) && (vb.payments || []).length > 0);
        if (isDeletedInVb) {
          const tsNow = delTs > 1 ? delTs : Date.now();
          imer.deletedAtMap[tx.id] = tsNow;
          if (!imer.deletedIds.includes(tx.id)) imer.deletedIds.push(tx.id);
          deletedPayments++;
          return false;
        }
        return true;
      });
      if (p.transactions.length !== before) {
        p.updatedAt = new Date().toISOString();
      }
    });

    if (importedPayments > 0 || createdProjects > 0 || importedHelpers > 0 || deletedPayments > 0) {
      imer.updatedAt = new Date().toISOString();
      writeJson(STORAGE_KEYS.imerologio, imer);
      markDirty('imerologio');
    }

    return {
      ok: true,
      importedPayments,
      importedHelpers,
      deletedPayments,
      skippedPayments,
      createdProjects,
      matchedSummary
    };
  }

  // Suite-wide Project Rename + Cloud Sync across ALL apps:
  // Vision Board (payments, expenses, helper, materials, projectExtras, quickItems),
  // Ημερολόγιο Έργου, ΝΤ Προσφορές (current, history, pendingOffers),
  // Υποχρεώσεις & Οφειλές (manualReceivables), Αποθήκη (movements notes) & myTimologio.
  function renameProjectEverywhere(oldName, newName, opts) {
    const oldN = String(oldName || '').trim();
    const newN = String(newName || '').trim();
    if (!oldN || !newN || oldN === newN) return { ok: false, updated: 0, breakdown: {} };
    const options = (opts && typeof opts === 'object') ? opts : {};
    const newClient = String(options.newClient || '').trim();
    const normOld = normGr(oldN);
    const nowTs = Date.now();
    const nowIso = new Date(nowTs).toISOString();
    const breakdown = { vb: 0, imerologio: 0, prosfores: 0, pendingOffers: 0, debts: 0, apothiki: 0, mytimologio: 0 };

    function matchesProj(str) {
      const s = normGr(cleanVbProjectBaseName(str || ''));
      return Boolean(s && normOld.length >= 3 && (s === normOld || s.includes(normOld) || normOld.includes(s)));
    }
    function replacePreservingSuffix(str) {
      const suffixM = String(str || '').match(/\s*\([^)]+\)\s*$/);
      return newN + (suffixM ? suffixM[0] : '');
    }

    // 1. Vision Board 2027 (+ Portofoli Business quickItems)
    if (!options.skipVisionBoard) {
      const vb = readJson(STORAGE_KEYS.visionBoard, null);
      if (vb && typeof vb === 'object') {
        ['payments', 'expenses', 'helper', 'materials', 'projectExtras', 'quickItems'].forEach((arrKey) => {
          const arr = vb[arrKey];
          if (!Array.isArray(arr)) return;
          arr.forEach((row) => {
            if (!row) return;
            if (row.project && matchesProj(row.project)) {
              row.project = replacePreservingSuffix(row.project);
              if (newClient && !row.client) row.client = newClient;
              row.updatedAt = nowTs;
              breakdown.vb++;
            }
          });
        });
        if (breakdown.vb > 0) {
          vb.pendingSync = true;
          vb.updatedAt = nowTs;
          writeJson(STORAGE_KEYS.visionBoard, vb);
          pushVisionBoardQuickItemsToCloud();
        }
      }
    }

    // 2. Ημερολόγιο Έργου
    if (!options.skipImerologio) {
      const imer = readJson(STORAGE_KEYS.imerologio, null);
      if (imer && Array.isArray(imer.projects)) {
        imer.projects.forEach((p) => {
          if (!p) return;
          if (matchesProj(p.name)) {
            p.name = newN;
            if (newClient && !p.employer) p.employer = newClient;
            p.updatedAt = nowIso;
            breakdown.imerologio++;
          }
        });
        if (breakdown.imerologio > 0) {
          imer.updatedAt = nowIso;
          writeJson(STORAGE_KEYS.imerologio, imer);
          markDirty('imerologio');
          if (fbReady && currentUser && canUseCloudSdk()) syncAppDoc('imerologio').catch(() => {});
        }
      }
    }

    // 3. ΝΤ Προσφορές 2026 (current meta + saved history)
    try {
      const curMeta = readJson('tn_prosfores_2026_meta', null);
      if (curMeta && curMeta.clientProject && matchesProj(curMeta.clientProject)) {
        curMeta.clientProject = replacePreservingSuffix(curMeta.clientProject);
        if (newClient && !curMeta.clientName) curMeta.clientName = newClient;
        writeJson('tn_prosfores_2026_meta', curMeta);
        breakdown.prosfores++;
      }
      const hist = readJson(STORAGE_KEYS.prosforesHistory, null);
      if (Array.isArray(hist)) {
        let histChanged = false;
        hist.forEach((h) => {
          if (h && h.meta && h.meta.clientProject && matchesProj(h.meta.clientProject)) {
            h.meta.clientProject = replacePreservingSuffix(h.meta.clientProject);
            if (newClient && !h.meta.clientName) h.meta.clientName = newClient;
            h.updatedAt = nowIso;
            histChanged = true;
            breakdown.prosfores++;
          }
        });
        if (histChanged) {
          writeJson(STORAGE_KEYS.prosforesHistory, hist);
          markDirty('prosfores');
          if (fbReady && currentUser && canUseCloudSdk()) syncAppDoc('prosfores').catch(() => {});
        }
      }
    } catch (_) {}

    // 4. Εκκρεμείς Προσφορές (tn_suite_pending_offers_v1)
    try {
      const po = getPendingOffersState();
      let poChanged = false;
      (po.items || []).forEach((it) => {
        if (it && it.clientProject && matchesProj(it.clientProject)) {
          it.clientProject = replacePreservingSuffix(it.clientProject);
          if (newClient && !it.clientName) it.clientName = newClient;
          it.updatedAt = nowIso;
          poChanged = true;
          breakdown.pendingOffers++;
        }
      });
      if (poChanged) {
        savePendingOffersState(po);
        if (fbReady && currentUser && canUseCloudSdk()) syncAppDoc('pendingOffers').catch(() => {});
      }
    } catch (_) {}

    // 5. Υποχρεώσεις & Οφειλές (manualReceivables)
    try {
      const d = getDebtsState();
      let dChanged = false;
      (d.manualReceivables || []).forEach((mr) => {
        if (mr && mr.projectName && matchesProj(mr.projectName)) {
          mr.projectName = replacePreservingSuffix(mr.projectName);
          mr.updatedAt = nowIso;
          dChanged = true;
          breakdown.debts++;
        }
      });
      if (dChanged) saveDebtsState(d);
    } catch (_) {}

    // 6. Αποθήκη Έδρας (movements notes referencing the project)
    try {
      const ap = readJson(STORAGE_KEYS.apothiki, null);
      if (ap && Array.isArray(ap.movements)) {
        const escapedOld = oldN.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const reOld = new RegExp(escapedOld, 'gi');
        ap.movements.forEach((mv) => {
          if (mv && mv.note && (reOld.test(mv.note) || normGr(mv.note).includes(normOld))) {
            reOld.lastIndex = 0;
            const nextNote = reOld.test(mv.note)
              ? mv.note.replace(reOld, newN)
              : mv.note.replace(/(Έργο:\s*|Επιστροφή από έργο:\s*|→\s*)(.+)$/, `$1${newN}`);
            if (nextNote !== mv.note) {
              mv.note = nextNote;
              mv.updatedAt = nowIso;
              breakdown.apothiki++;
            }
          }
        });
        if (breakdown.apothiki > 0) {
          ap.updatedAt = nowIso;
          writeJson(STORAGE_KEYS.apothiki, ap);
          markDirty('apothiki');
          if (fbReady && currentUser && canUseCloudSdk()) syncAppDoc('apothiki').catch(() => {});
        }
      }
    } catch (_) {}

    // 7. myTimologio (active quote clientName if matching)
    try {
      const mt = readJson(STORAGE_KEYS.mytimologioState, null);
      if (mt && mt.clientName && matchesProj(mt.clientName)) {
        mt.clientName = newN;
        mt.updatedAt = nowIso;
        writeJson(STORAGE_KEYS.mytimologioState, mt);
        markDirty('mytimologio');
        if (fbReady && currentUser && canUseCloudSdk()) syncAppDoc('mytimologio').catch(() => {});
        breakdown.mytimologio++;
      }
    } catch (_) {}

    const totalUpdated = Object.values(breakdown).reduce((s, n) => s + n, 0);
    return { ok: true, updated: totalUpdated, breakdown };
  }

  function renameProjectInVisionBoard(oldName, newName, newClient) {
    return renameProjectEverywhere(oldName, newName, { newClient: newClient || '', skipImerologio: true });
  }

  // Sync an active/open project's budget change from Ημερολόγιο -> Vision Board (updates open/unreleased payments only!)
  function syncProjectBudgetToVisionBoard(projectName, newBudget) {
    const pName = String(projectName || '').trim();
    const bud = Number(newBudget);
    if (!pName || !isFinite(bud) || bud < 0) return { ok: false, updated: 0 };
    const vb = readJson(STORAGE_KEYS.visionBoard, null);
    if (!vb || !Array.isArray(vb.payments)) return { ok: false, updated: 0 };
    const normTarget = normGr(cleanVbProjectBaseName(pName));
    if (normTarget.length < 2) return { ok: false, updated: 0 };
    const nowTs = Date.now();
    let updated = 0;
    vb.payments.forEach((row) => {
      if (!row || !row.project) return;
      // Never touch already closed/settled historical cycles!
      if (row.kind === 'final' || row.released) return;
      const rn = normGr(cleanVbProjectBaseName(row.project));
      if (rn && (rn === normTarget || rn.includes(normTarget) || normTarget.includes(rn))) {
        row.quoteTotal = Math.round(bud * 100) / 100;
        row.updatedAt = nowTs;
        updated++;
      }
    });
    if (updated > 0) {
      vb.pendingSync = true;
      vb.updatedAt = nowTs;
      writeJson(STORAGE_KEYS.visionBoard, vb);
      pushVisionBoardQuickItemsToCloud();
    }
    return { ok: true, updated };
  }

  /* ---------------- Suite Debts & Pending Offers Helpers (100% Offline-First + Cloud Sync) ---------------- */
  function getDebtsState() {
    const d = readJson(STORAGE_KEYS.debts, null);
    if (d && typeof d === 'object') {
      if (!Array.isArray(d.supplierDebts)) d.supplierDebts = [];
      if (!Array.isArray(d.manualReceivables)) d.manualReceivables = [];
      if (!d.deletedAtMap || typeof d.deletedAtMap !== 'object') d.deletedAtMap = {};
      if (!Array.isArray(d.deletedIds)) d.deletedIds = [];
      return d;
    }
    return { supplierDebts: [], manualReceivables: [], deletedAtMap: {}, deletedIds: [], updatedAt: new Date().toISOString() };
  }

  function saveDebtsState(debtsObj, opts) {
    if (!debtsObj) return false;
    debtsObj.updatedAt = new Date().toISOString();
    debtsObj.deletedIds = Object.keys(debtsObj.deletedAtMap || {});
    writeJson(STORAGE_KEYS.debts, debtsObj);
    markDirty('debts');
    if ((!opts || opts.pushCloud !== false) && fbReady && currentUser && canUseCloudSdk()) {
      syncAppDoc('debts').catch(() => {});
    }
    return true;
  }

  function parseGrMoneyVal(raw) {
    let s = String(raw || '').trim().replace(/[€\s]/g, '');
    if (!s) return NaN;
    if (s.includes(',') && s.includes('.')) s = s.replace(/\./g, '').replace(',', '.');
    else if (s.includes(',')) s = s.replace(',', '.');
    return parseFloat(s);
  }

  function extractInvoiceAccountBalanceFromText(rawText, fileName) {
    const text = String(rawText || '');
    const allLines = text.split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
    const normFull = normGr(text);

    // 1. Invoice Date
    let invoiceDate = '';
    const fnDateM = String(fileName || '').match(/(20\d{2}-\d{2}-\d{2})/);
    if (fnDateM) invoiceDate = fnDateM[1];
    if (!invoiceDate) {
      const dm = text.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2})\b/);
      if (dm) invoiceDate = `${dm[3]}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}`;
    }

    // 2. Invoice Number
    let invoiceNo = '';
    const fnNoM = String(fileName || '').match(/(?:ΤΔΑ|ΤΙΜ|ΤΠΥ)[_\-\s]*(\d{2,10})/i);
    if (fnNoM) invoiceNo = fnNoM[0].replace(/_/g, ' ');
    else {
      const nm = text.match(/(?:Τ\.?Δ\.?Α\.?|ΤΙΜΟΛΟΓΙΟ[^\n]{0,20}?)\s*(?:ΑΡ\.?\s*)?([Α-ΩA-Z]?\s*\d{3,9})/i);
      if (nm) invoiceNo = nm[1].trim();
    }

    // 3. Supplier Name
    let supplier = '';
    const knownSuppliers = [
      { re: /μυλωνασ|mylona/i, name: 'Μυλωνάς' },
      { re: /καυκασ|kafkas/i, name: 'Καυκάς' },
      { re: /κωνσταντακατοσ|konstantakatos/i, name: 'Κωνσταντακάτος' },
      { re: /κουβιδησ|kouvidis/i, name: 'Κουβίδης' },
      { re: /μεϊδανησ|μεΐδανησ|meidanis/i, name: 'Μεϊδάνης' },
      { re: /ηλεκτρομαρκετ|electromarket/i, name: 'Electromarket' },
      { re: /ηλεκτροαγορα|electroagora/i, name: 'Ηλεκτροαγορά' },
      { re: /πρακτικερ|praktiker/i, name: 'Praktiker' },
      { re: /leroy\s*merlin/i, name: 'Leroy Merlin' }
    ];
    for (let i = 0; i < knownSuppliers.length; i++) {
      if (knownSuppliers[i].re.test(normFull)) {
        supplier = knownSuppliers[i].name;
        break;
      }
    }
    if (!supplier) {
      for (let i = 0; i < Math.min(allLines.length, 14); i++) {
        const l = allLines[i];
        const nl = normGr(l);
        if (l.length < 4 || l.length > 70) continue;
        if (/τομπουδ|νεκταρ|τιμολογ|δελτιο|αποστολ|ημερομην|α\.?φ\.?μ|πελατ|παραστατ|σελιδα|https?:\/\//i.test(nl)) continue;
        if (/(?:α\.?ε\.?|ε\.?π\.?ε\.?|ι\.?κ\.?ε\.?|ο\.?ε\.?|ε\.?ε\.?|υλικ|ηλεκτρ)/i.test(l)) {
          supplier = l.slice(0, 48);
          break;
        }
      }
    }

    // 4. Detect Payment Terms (Επί Πιστώσει vs Μετρητοίς / Κάρτα / Τράπεζα) & Invoice Total
    let paymentTerms = 'unknown';
    let paymentMethodLabel = '';
    if (/επι\s*πιστωσ|τροποσ\s*πληρωμησ[^\n]{0,28}πιστωσ|πιστωσ[α-ω]*\s*\d*\s*ημερ|ανοικτ[α-ω]*\s*λογαριασμ|\bπιστωση\b/.test(normFull)) {
      paymentTerms = 'credit';
      paymentMethodLabel = 'Επί Πιστώσει';
    } else if (/μετρητ|τοις\s*μετρητοις/.test(normFull)) {
      paymentTerms = 'cash';
      paymentMethodLabel = 'Μετρητά';
    } else if (/(?:πιστωτικ|χρεωστικ)[α-ω]*\s*καρτ|\bpos\b|καρτα/.test(normFull)) {
      paymentTerms = 'card';
      paymentMethodLabel = 'Κάρτα';
    } else if (/καταθεσ|τραπεζ|εμβασμ|μεταφορ[α-ω]*\s*λογαριασμ/.test(normFull)) {
      paymentTerms = 'bank';
      paymentMethodLabel = 'Τράπεζα';
    }

    const isElectricalSupplier = Boolean(
      /μυλωνασ|mylona|καυκασ|kafkas|κωνσταντακατοσ|konstantakatos|κουβιδησ|kouvidis|μεϊδανησ|μεΐδανησ|meidanis|ηλεκτρομαρκετ|electromarket|ηλεκτροαγορα|electroagora|ηλεκτρολογικ|ηλεκτρικ[α-ω]*\s*υλικ/i.test(normFull)
    );

    // 5. Detect Account Balance («Νέο Υπόλοιπο», «Υπόλοιπο Λογαριασμού», «Νέο Υπόλ.», «Τρέχον Υπόλοιπο» etc.) AND Invoice Total
    let accountBalance = 0;
    let invoiceTotal = 0;
    const numRe = /(\d{1,3}(?:\.\d{3})*,\d{2}|\d+[.,]\d{2})/g;
    const accBalRe = /(?:νεο\s*υπολ|τρεχον\s*υπολ|τελικ[α-ω]*\s*υπολ|χρεωστικ[α-ω]*\s*υπολ|συνολ[α-ω]*\s*υπολ|υπολ[α-ω.]*\s*(?:λογαριασμ|λογ\.?|πελατ|συνολ|τρεχ|χρεωσ))/;
    for (let i = allLines.length - 1; i >= 0; i--) {
      const l = allLines[i];
      const nl = normGr(l);
      if (!(accountBalance > 0) && accBalRe.test(nl)) {
        const matches = l.match(numRe);
        if (matches && matches.length > 0) {
          const val = parseGrMoneyVal(matches[matches.length - 1]);
          if (!isNaN(val) && val > 0) accountBalance = val;
        }
        for (let off = 1; !(accountBalance > 0) && off <= 2 && i + off < allLines.length; off++) {
          const m2 = allLines[i + off].match(numRe);
          if (m2 && m2.length > 0) {
            const val2 = parseGrMoneyVal(m2[m2.length - 1]);
            if (!isNaN(val2) && val2 > 0) accountBalance = val2;
          }
        }
      }
      if (!(invoiceTotal > 0) && /(?:πληρωτε[α-ω]*\s*ποσ|τελικ[α-ω]*\s*(?:συνολ|πληρωτ)|γενικ[α-ω]*\s*συνολ|συνολ[α-ω]*\s*(?:τιμολογ|αξιασ|παραστατ|πληρωτ)|τελικη\s*αξια|συνολικη\s*αξια)/.test(nl) && !/υπολοιπ/.test(nl)) {
        const mTot = l.match(numRe);
        if (mTot && mTot.length > 0) {
          const vt = parseGrMoneyVal(mTot[mTot.length - 1]);
          if (!isNaN(vt) && vt > 0) invoiceTotal = vt;
        }
        if (!(invoiceTotal > 0) && i + 1 < allLines.length) {
          const mTot2 = allLines[i + 1].match(numRe);
          if (mTot2 && mTot2.length > 0) {
            const vt2 = parseGrMoneyVal(mTot2[mTot2.length - 1]);
            if (!isNaN(vt2) && vt2 > 0) invoiceTotal = vt2;
          }
        }
      }
    }

    if (!(accountBalance > 0) && !(invoiceTotal > 0)) return null;
    return {
      supplier: supplier || (fileName ? String(fileName).replace(/\.pdf$/i, '').slice(0, 32) : 'Προμηθευτής'),
      isElectricalSupplier,
      paymentTerms,
      paymentMethodLabel,
      accountBalance: Math.round(accountBalance * 100) / 100,
      invoiceTotal: Math.round(invoiceTotal * 100) / 100,
      invoiceDate: invoiceDate || new Date().toISOString().slice(0, 10),
      invoiceNo
    };
  }

  function recordSupplierInvoiceBalance({ supplier, balance, invoiceTotal, paymentTerms, invoiceDate, invoiceNo, note, sourceApp }) {
    const supName = String(supplier || '').trim();
    const balNum = Math.round((Number(balance) || 0) * 100) / 100;
    const invTotNum = Math.round((Number(invoiceTotal) || 0) * 100) / 100;
    const isAdditiveCredit = !(balNum > 0) && invTotNum > 0 && paymentTerms === 'credit';
    if (!supName || (!(balNum > 0) && !isAdditiveCredit)) return null;

    const d = getDebtsState();
    const normSup = normGr(supName);
    const invDate = String(invoiceDate || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const invNoClean = String(invoiceNo || '').trim();
    const srcApp = String(sourceApp || 'apothiki').trim();
    const now = new Date().toISOString();
    let rec = d.supplierDebts.find((x) => x && normGr(x.supplier) === normSup);
    let syncStatus = 'created';
    let previousBalance = 0;

    if (rec) {
      previousBalance = Number(rec.balance) || 0;
      const alreadyInHist = invNoClean && Array.isArray(rec.invoiceHistory) &&
        rec.invoiceHistory.some((h) => h && h.invoiceNo && normGr(h.invoiceNo) === normGr(invNoClean));
      const sameInvoice = (invNoClean && rec.invoiceNo && normGr(rec.invoiceNo) === normGr(invNoClean) && (isAdditiveCredit || Math.abs(previousBalance - balNum) < 0.01)) ||
        (isAdditiveCredit && alreadyInHist);
      if (sameInvoice) {
        syncStatus = 'unchanged';
      } else if (!isAdditiveCredit && rec.invoiceDate && invDate < rec.invoiceDate) {
        syncStatus = 'older_ignored';
      } else {
        const nextBal = isAdditiveCredit ? Math.round((previousBalance + invTotNum) * 100) / 100 : balNum;
        rec.balance = nextBal;
        if (!rec.invoiceDate || invDate >= rec.invoiceDate) rec.invoiceDate = invDate;
        if (invNoClean) rec.invoiceNo = invNoClean;
        rec.source = 'pdf_invoice';
        rec.sourceApp = srcApp;
        if (note) rec.note = String(note).trim();
        if (!Array.isArray(rec.invoiceHistory)) rec.invoiceHistory = [];
        rec.invoiceHistory.unshift({
          date: invDate,
          invoiceNo: invNoClean,
          balance: nextBal,
          addedAmount: isAdditiveCredit ? invTotNum : 0,
          sourceApp: srcApp,
          recordedAt: now
        });
        if (rec.invoiceHistory.length > 12) rec.invoiceHistory = rec.invoiceHistory.slice(0, 12);
        rec.updatedAt = now;
        if (d.deletedAtMap && d.deletedAtMap[rec.id]) delete d.deletedAtMap[rec.id];
        syncStatus = isAdditiveCredit ? 'added' : 'updated';
        saveDebtsState(d);
      }
    } else {
      const initBal = isAdditiveCredit ? invTotNum : balNum;
      rec = {
        id: 'sdeb_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
        supplier: supName,
        balance: initBal,
        invoiceDate: invDate,
        invoiceNo: invNoClean,
        source: 'pdf_invoice',
        sourceApp: srcApp,
        note: String(note || '').trim(),
        payments: [],
        invoiceHistory: [{
          date: invDate,
          invoiceNo: invNoClean,
          balance: initBal,
          addedAmount: isAdditiveCredit ? invTotNum : 0,
          sourceApp: srcApp,
          recordedAt: now
        }],
        updatedAt: now
      };
      d.supplierDebts.unshift(rec);
      saveDebtsState(d);
    }
    return Object.assign({}, rec, { _syncStatus: syncStatus, _previousBalance: previousBalance });
  }

  // Push a PAID (Μετρητοίς / Κάρτα / Τράπεζα) supplier invoice total to Vision Board «⚡ Γρήγορη» for confirmation.
  // NEVER call this for «Επί Πιστώσει» credit invoices!
  function pushPaidInvoiceToVisionBoardQuick({ supplier, invoiceNo, invoiceTotal, paymentMethod, date, note, refId }) {
    const amt = Math.round((Number(invoiceTotal) || 0) * 100) / 100;
    if (!(amt > 0)) return { ok: false };
    const vbState = readJson(STORAGE_KEYS.visionBoard, null) || {
      payments: [], expenses: [], helper: [], materials: [], projectExtras: [], quickItems: [], deletedIds: [], deletedAtMap: {}
    };
    if (!Array.isArray(vbState.quickItems)) vbState.quickItems = [];
    const dt = String(date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const ref = refId || `paid_inv:${normGr(supplier || 'sup')}:${normGr(invoiceNo || dt)}:${amt}`;
    if (vbState.quickItems.some((q) => q && (q.id === ref || q.tnSyncRef === ref))) {
      return { ok: true, duplicate: true };
    }
    const supLabel = String(supplier || 'Προμηθευτής').trim();
    const invLbl = invoiceNo ? ` ${invoiceNo}` : '';
    const pmLbl = paymentMethod ? ` (${paymentMethod})` : '';
    const noteText = `[Τιμολόγιο Υλικών: ${supLabel}${invLbl}${pmLbl}] ${note || ''}`.trim();
    const nowTs = Date.now();
    const draft = {
      id: ref,
      tnSyncRef: ref,
      sourceApp: 'apothiki',
      date: dt,
      category: 'material',
      matPayType: 'Αποθήκη - στοκ',
      item: `${supLabel}${invLbl}`.trim(),
      invoiceRef: String(invoiceNo || '').trim(),
      amount: amt,
      note: noteText,
      dedupKey: ['quick', dt, 'material', amt.toFixed(2), noteText.toLowerCase()].join('|'),
      updatedAt: nowTs
    };
    vbState.quickItems.unshift(draft);
    vbState.pendingSync = true;
    vbState.updatedAt = nowTs;
    writeJson(STORAGE_KEYS.visionBoard, vbState);
    pushVisionBoardQuickItemsToCloud();
    return { ok: true, draft };
  }

  // Push Supplier Debt Payment OR Settled Extra Receivable -> Vision Board «⚡ Γρήγορη» (quickItems)
  function pushDebtPaymentToVisionBoardQuick({ kind, title, client, debtorLabel, projectName, amount, date, note, refId }) {
    const amt = Math.round((Number(amount) || 0) * 100) / 100;
    if (!(amt > 0)) return { ok: false };
    const vbState = readJson(STORAGE_KEYS.visionBoard, null) || {
      payments: [], expenses: [], helper: [], materials: [], projectExtras: [], quickItems: [], deletedIds: [], deletedAtMap: {}
    };
    if (!Array.isArray(vbState.quickItems)) vbState.quickItems = [];
    const dt = String(date || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const ref = refId || `debt_${kind}_${Date.now().toString(36)}`;
    if (vbState.quickItems.some((q) => q && (q.id === ref || q.tnSyncRef === ref))) {
      return { ok: true, duplicate: true };
    }
    const nowTs = Date.now();
    let draft;
    if (kind === 'supplier_payment') {
      const noteText = `[Οφειλή Προμηθευτή: ${title || 'Προμηθευτής'}] ${note || 'Εξόφληση / Έμβασμα υλικών'}`.trim();
      draft = {
        id: ref,
        tnSyncRef: ref,
        sourceApp: 'suite_debts',
        date: dt,
        category: 'material',
        matPayType: 'Έναντι λογαριασμού',
        item: `${title || 'Προμηθευτής'} — ${note || 'Έμβασμα έναντι λογαριασμού'}`.trim(),
        amount: amt,
        expCategory: 'Υλικά',
        note: noteText,
        dedupKey: ['quick', dt, 'material', amt.toFixed(2), noteText.toLowerCase()].join('|'),
        updatedAt: nowTs
      };
    } else {
      // Independent Extra Receivable -> Vision Board Γρήγορη (Έσοδα -> Πρόσθετα έσοδα!)
      const debtorPart = debtorLabel ? ` • Υπόχρεος: ${debtorLabel}` : '';
      const noteText = `[Πρόσθετο Έσοδο${projectName ? ': ' + projectName : ''}${debtorPart}] ${title || 'Εξόφληση οφειλής'}${note ? ' — ' + note : ''}`.trim();
      draft = {
        id: ref,
        tnSyncRef: ref,
        sourceApp: 'suite_debts',
        date: dt,
        category: 'income',
        source: 'Πρόσθετα έσοδα',
        payKind: 'final',
        payMethod: 'Μετρητά',
        vat: 'no',
        client: debtorLabel || client || projectName || title || 'Πρόσθετα έσοδα',
        project: projectName || '',
        amount: amt,
        note: noteText,
        dedupKey: ['quick', dt, 'income', amt.toFixed(2), noteText.toLowerCase()].join('|'),
        updatedAt: nowTs
      };
    }
    vbState.quickItems.unshift(draft);
    vbState.pendingSync = true;
    vbState.updatedAt = nowTs;
    writeJson(STORAGE_KEYS.visionBoard, vbState);
    pushVisionBoardQuickItemsToCloud();
    return { ok: true, draft };
  }

  function getPendingOffersState() {
    const p = readJson(STORAGE_KEYS.pendingOffers, null);
    if (p && typeof p === 'object') {
      if (!Array.isArray(p.items)) p.items = [];
      if (!p.deletedAtMap || typeof p.deletedAtMap !== 'object') p.deletedAtMap = {};
      if (!Array.isArray(p.deletedIds)) p.deletedIds = [];
      return p;
    }
    return { items: [], deletedAtMap: {}, deletedIds: [], updatedAt: new Date().toISOString() };
  }

  function savePendingOffersState(obj) {
    if (!obj) return false;
    obj.updatedAt = new Date().toISOString();
    obj.deletedIds = Object.keys(obj.deletedAtMap || {});
    writeJson(STORAGE_KEYS.pendingOffers, obj);
    markDirty('pendingOffers');
    return true;
  }

  function enqueuePendingOfferFromProsfores(payload) {
    if (!payload || !Array.isArray(payload.lines) || payload.lines.length === 0) return null;
    const st = getPendingOffersState();
    const now = new Date().toISOString();
    const clientName = String(payload.clientName || '').trim();
    const clientProject = String(payload.clientProject || '').trim();
    const offerDate = String(payload.offerDate || now.slice(0, 10)).slice(0, 10);
    const totalNet = Math.round((Number(payload.totalNet) || 0) * 100) / 100;
    const totalGross = Math.round((Number(payload.totalGross) || totalNet) * 100) / 100;

    const existing = st.items.find((x) =>
      x && x.status === 'pending' &&
      normGr(x.clientName) === normGr(clientName) &&
      normGr(x.clientProject) === normGr(clientProject) &&
      Math.abs((Number(x.totalNet) || 0) - totalNet) < 0.05
    );
    if (existing) {
      existing.lines = payload.lines;
      existing.totalNet = totalNet;
      existing.totalGross = totalGross;
      existing.offerDate = offerDate;
      existing.updatedAt = now;
      savePendingOffersState(st);
      return existing;
    }

    const entry = {
      id: 'poff_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      clientName: clientName || 'Νέος Πελάτης',
      clientProject: clientProject || clientName || 'Νέο Έργο από Προσφορά',
      offerDate,
      totalNet,
      totalGross,
      vatIncluded: Boolean(payload.vatIncluded),
      lines: payload.lines,
      status: 'pending',
      acceptedProjectId: '',
      createdAt: now,
      updatedAt: now
    };
    st.items.unshift(entry);
    if (st.items.length > 30) st.items = st.items.slice(0, 30);
    savePendingOffersState(st);
    return entry;
  }

  // Bridge 2: myTimologio Quote -> Vision Board (Γρήγορη Καταχώρηση) & Αποθήκη Έδρας
  function deductMyTimologioFromApothiki(quote, quoteRef) {
    const mats = (quote && Array.isArray(quote.materials))
      ? quote.materials.filter((m) => m && String(m.name || '').trim() && Number(m.qty) > 0)
      : [];
    if (!mats.length) return 0;
    const ap = readJson(STORAGE_KEYS.apothiki, null);
    const apState = (ap && Array.isArray(ap.items) && Array.isArray(ap.movements))
      ? ap
      : { version: 1, activeTab: 'stock', items: [], movements: [], pendingReceipts: [], deletedAtMap: {}, deletedIds: [], syncCutoffDate: '2026-12-12', cleanupVersion: 1, settings: { geminiApiKey: '', autoYearlyReset: true } };
    if (!apState.deletedAtMap || typeof apState.deletedAtMap !== 'object') apState.deletedAtMap = {};
    if (!Array.isArray(apState.deletedIds)) apState.deletedIds = [];
    const nowIso = new Date().toISOString();
    const dtStr = String((quote && quote.date) || nowIso.slice(0, 10)).slice(0, 10);
    const clientLbl = String((quote && quote.clientName) || 'Εργασία myTimologio').trim();
    let deducted = 0;

    mats.forEach((m, idx) => {
      const desc = String(m.name || '').trim();
      const code = String(m.code || '').trim();
      const qty = Math.round((Number(m.qty) || 0) * 1000) / 1000;
      if (!desc || !(qty > 0)) return;
      const unit = String(m.unit || 'ΤΕΜ').trim() || 'ΤΕΜ';
      const unitNet = Number(m.price || 0) || (Number(m.purchaseGross) > 0 ? Math.round(((Number(m.purchaseGross) / qty) / 1.24) * 10000) / 10000 : 0);
      const srcRef = `mytim_vb:${quoteRef}:${idx}`;

      if (apState.movements.some((mv) => mv && mv.sourceRef === srcRef)) return;

      const normC = normGr(code);
      const normD = normGr(desc);
      let item = (normC ? apState.items.find((it) => it && it.code && normGr(it.code) === normC) : null) ||
        apState.items.find((it) => it && normGr(it.description) === normD);
      if (!item) {
        item = {
          id: 'itm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
          code,
          description: desc,
          category: String(m.category || '').trim() || 'Γενικά Υλικά',
          unit,
          unitNetPrice: unitNet,
          minThreshold: 0,
          createdAt: nowIso,
          updatedAt: nowIso
        };
        apState.items.unshift(item);
      }

      const movId = 'mov_mt_' + Date.now().toString(36) + '_' + idx + '_' + Math.random().toString(36).slice(2, 5);
      apState.movements.unshift({
        id: movId,
        itemId: item.id,
        code: item.code || code,
        description: item.description || desc,
        unit: item.unit || unit,
        type: 'mytimologio_out',
        qtyDelta: -qty,
        date: dtStr,
        sourceApp: 'mytimologio',
        sourceRef: srcRef,
        note: `myTimologio: ${clientLbl}`,
        createdAt: nowIso,
        updatedAt: nowIso
      });
      deducted++;
    });

    if (deducted > 0) {
      apState.lastSyncMyTimologio = nowIso;
      apState.updatedAt = nowIso;
      writeJson(STORAGE_KEYS.apothiki, apState);
      markDirty('apothiki');
      // Ensure immediate Cloud push even if myTimologio Cloud SDK hasn't finished lazy-init yet!
      if (canUseCloudSdk()) {
        initCloud().then((r) => {
          if (r && r.ok && currentUser) syncAppDoc('apothiki').catch(() => {});
        }).catch(() => {});
      }
    }
    return deducted;
  }

  function sendMyTimologioQuote(quote, opts) {
    if (!quote || typeof quote !== 'object') return { ok: false, message: 'Κενή εκτίμηση myTimologio' };
    const options = (opts && typeof opts === 'object') ? opts : {};
    const vb = readJson(STORAGE_KEYS.visionBoard, null) || { quickItems: [], payments: [], expenses: [] };
    if (!Array.isArray(vb.quickItems)) vb.quickItems = [];
    const totalAmt = Number(quote.totals && (quote.totals.finalTotal || quote.totals.grandTotal || quote.totals.total || quote.totals.netTotal)) || 0;
    const ref = `mytimologio:${quote.date || ''}:${(quote.clientName || 'work').trim()}:${totalAmt}`;

    let sentToVb = false;
    let apothikiDeducted = 0;
    if (totalAmt > 0 && !vb.quickItems.some((q) => q.tnSyncRef === ref)) {
      if (options.deductApothiki === true) {
        apothikiDeducted = deductMyTimologioFromApothiki(quote, ref);
      }
      const dtStr = quote.date || new Date().toISOString().slice(0, 10);
      const hasVat = quote.mode === 'A' || (Number(quote.totals && quote.totals.vatAmount) > 0);
      const vatFlag = hasVat ? 'yes' : 'no';
      const materialsGrossNoMarkup = Number(quote.totals && quote.totals.materialsInputGross) || 0;
      const pmMap = { cash: 'Μετρητά', bank: 'Κατάθεση', transfer: 'Κατάθεση', iris: 'IRIS', pos: 'POS', card: 'POS' };
      const rawPm = String(quote.paymentMethod || '').trim();
      const mappedPayMethod = pmMap[rawPm.toLowerCase()] || rawPm || 'Μετρητά';
      const noteText = `[myTimologio${quote.workType ? ' · ' + quote.workType : ''}] ${quote.clientName || ''} (${mappedPayMethod})${apothikiDeducted > 0 ? ' · −' + apothikiDeducted + ' υλ. Αποθήκη' : ''}`.trim();
      vb.quickItems.unshift({
        id: ref,
        tnSyncRef: ref,
        mytimologioRef: ref,
        apothikiDeducted: apothikiDeducted > 0,
        apothikiMaterialsCount: apothikiDeducted,
        sourceApp: 'mytimologio',
        date: dtStr,
        category: 'income',
        source: 'Βλάβη / Συντήρηση',
        vat: vatFlag,
        knownMaterials: Number(materialsGrossNoMarkup.toFixed(2)),
        payKind: 'final',
        payMethod: mappedPayMethod,
        client: quote.clientName || '',
        project: quote.clientName || 'Μικροεργασία / Βλάβη',
        amount: totalAmt,
        note: noteText,
        dedupKey: ['quick', dtStr, 'income', totalAmt.toFixed(2), noteText.toLowerCase()].join('|'),
        updatedAt: Date.now()
      });
      vb.pendingSync = true;
      vb.updatedAt = Date.now();
      writeJson(STORAGE_KEYS.visionBoard, vb);
      pushVisionBoardQuickItemsToCloud();
      sentToVb = true;
    }

    // Also enqueue in cross-app outbox (only if not already deducted directly)
    if (!apothikiDeducted) {
      const outbox = readJson(STORAGE_KEYS.outbox, []);
      if (!outbox.some((e) => e.id === ref)) {
        outbox.unshift({
          id: ref,
          kind: 'mytimologio_quote',
          createdAt: new Date().toISOString(),
          payload: quote
        });
        if (outbox.length > 100) outbox.length = 100;
        writeJson(STORAGE_KEYS.outbox, outbox);
        markDirty('outbox');
      }
    }

    return { ok: true, sentToVb, amount: totalAmt, apothikiDeducted };
  }

  // Bridge 3: Ημερολόγιο + myTimologio -> Αποθήκη Έδρας (using localStorage)
  function syncSuiteToApothiki(emporosMode, opts) {
    const ap = readJson(STORAGE_KEYS.apothiki, null);
    const imer = readJson(STORAGE_KEYS.imerologio, null);
    if (!imer || !Array.isArray(imer.projects)) {
      return { ok: false, message: 'Δεν βρέθηκαν δεδομένα Ημερολογίου Έργου.' };
    }
    const apState = (ap && Array.isArray(ap.items) && Array.isArray(ap.movements))
      ? ap
      : { version: 1, activeTab: 'stock', items: [], movements: [], pendingReceipts: [], deletedIds: [], syncCutoffDate: '2026-12-12', cleanupVersion: 1, settings: { geminiApiKey: '' } };

    if (!Array.isArray(apState.deletedIds)) apState.deletedIds = [];
    const existingByRef = new Map();
    (apState.movements || []).forEach((m) => { if (m && m.sourceRef) existingByRef.set(m.sourceRef, m); });
    const deletedRefs = new Set(
      (apState.deletedIds || [])
        .filter((id) => String(id).startsWith('sourceRef:'))
        .map((id) => String(id).slice('sourceRef:'.length))
    );
    const mode = emporosMode || 'in_and_out';
    let added = 0;
    let updated = 0;

    // Build catalog category lookup (from DefaultMaterialCatalog, Imerologio catalog, or Apothiki catalog)
    const catPool = []
      .concat((typeof window !== 'undefined' && window.DefaultMaterialCatalog && Array.isArray(window.DefaultMaterialCatalog.items)) ? window.DefaultMaterialCatalog.items : [])
      .concat((imer.materialCatalog && Array.isArray(imer.materialCatalog.items)) ? imer.materialCatalog.items : [])
      .concat((apState.catalog && Array.isArray(apState.catalog.items)) ? apState.catalog.items : []);
    function norm(s) { return String(s || '').trim().toLowerCase(); }
    function resolveCategory(explicitCat, code, desc) {
      if (explicitCat && String(explicitCat).trim()) return String(explicitCat).trim();
      const nc = norm(code);
      const nd = norm(desc);
      if (nc) {
        const hitC = catPool.find((c) => c && c.code && norm(c.code) === nc && c.category);
        if (hitC) return hitC.category;
      }
      if (nd) {
        const hitD = catPool.find((c) => c && c.description && norm(c.description) === nd && c.category);
        if (hitD) return hitD.category;
      }
      return 'Από Έργα';
    }
    function ensureItem(code, desc, unit, price, explicitCat) {
      let it = code ? apState.items.find((x) => norm(x.code) === norm(code)) : null;
      if (!it && desc) it = apState.items.find((x) => norm(x.description) === norm(desc));
      const resolvedCat = resolveCategory(explicitCat, code, desc);
      if (it) {
        if ((!it.category || it.category === 'Από Έργα') && resolvedCat && resolvedCat !== 'Από Έργα') {
          it.category = resolvedCat;
          it.updatedAt = new Date().toISOString();
        }
        return it;
      }
      it = {
        id: 'itm_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
        code: code || '',
        barcode: '',
        description: desc || code || 'Υλικό',
        category: resolvedCat,
        unit: unit || 'ΤΕΜ',
        unitNetPrice: Number(price) || 0,
        minThreshold: 0,
        updatedAt: new Date().toISOString()
      };
      apState.items.push(it);
      return it;
    }
    function upsertMov(item, type, delta, date, ref, note) {
      if (deletedRefs.has(ref)) return false;
      const existing = existingByRef.get(ref);
      const cleanDelta = Math.round((Number(delta) || 0) * 1000) / 1000;
      const cleanDate = date || new Date().toISOString().slice(0, 10);
      if (existing) {
        if (existing.qtyDelta !== cleanDelta || existing.date !== cleanDate || existing.note !== (note || '') || existing.itemId !== item.id) {
          existing.itemId = item.id;
          existing.code = item.code;
          existing.description = item.description;
          existing.unit = item.unit;
          existing.type = type;
          existing.qtyDelta = cleanDelta;
          existing.date = cleanDate;
          existing.note = note || existing.note;
          existing.updatedAt = new Date().toISOString();
          updated++;
          return true;
        }
        return false;
      }
      const now = new Date().toISOString();
      const mv = {
        id: 'mov_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
        itemId: item.id,
        code: item.code,
        description: item.description,
        unit: item.unit,
        type,
        qtyDelta: cleanDelta,
        date: cleanDate,
        sourceApp: 'imerologio_ergou',
        sourceRef: ref,
        note: note || '',
        createdAt: now,
        updatedAt: now
      };
      apState.movements.unshift(mv);
      existingByRef.set(ref, mv);
      return true;
    }

    const syncCutoff = (opts && opts.ignoreCutoff) ? '' : (apState.syncCutoffDate || '2026-12-12');
    const syncCutoffAt = (opts && opts.ignoreCutoff) ? 0 : (Number(apState.syncCutoffAt) || 0);
    imer.projects.forEach((p) => {
      (p.materials || []).forEach((m) => {
        const q = Number(m.qty) || 0;
        if (q === 0) return;
        const mDate = String(m.date || '').slice(0, 10);
        if (syncCutoff && mDate && mDate < syncCutoff) return;
        if (syncCutoffAt > 0) {
          const mTs = toTs(m.updatedAt || m.createdAt);
          if ((mTs > 0 && mTs < syncCutoffAt) || (!mTs && syncCutoff && mDate && mDate <= syncCutoff)) return;
        }
        const item = ensureItem(m.catalogCode, m.description || m.catalogDesc, m.unit, m.unitNetPrice, m.category);
        if (m.origin === 'return_to_edra') {
          if (upsertMov(item, 'project_return_in', Math.abs(q), m.date, `imerologio_ret:${p.id}:${m.id}`, `Επιστροφή από έργο: ${p.name}`)) added++;
        } else if (m.origin === 'edra' && q > 0) {
          if (upsertMov(item, 'project_edra_out', -q, m.date, `imerologio:${p.id}:${m.id}`, `Έργο: ${p.name}`)) added++;
        } else if (m.origin === 'emporos' && q > 0 && mode !== 'skip') {
          if (mode === 'deduct_only') {
            if (upsertMov(item, 'project_direct_out', -q, m.date, `imerologio_emp_out:${p.id}:${m.id}`, `Υλικό Εμπόρου → ${p.name}`)) added++;
          } else {
            const a = upsertMov(item, 'invoice_in', q, m.date, `imerologio_emp:${p.id}:${m.id}:in`, `Τιμολόγιο για Έργο: ${p.name}`);
            const b = upsertMov(item, 'project_direct_out', -q, m.date, `imerologio_emp:${p.id}:${m.id}:out`, `Άμεση αφαίρεση → ${p.name}`);
            if (a || b) added++;
          }
        }
      });
    });

    apState.lastSyncImerologio = new Date().toISOString();
    apState.updatedAt = new Date().toISOString();
    writeJson(STORAGE_KEYS.apothiki, apState);
    if (added > 0 || updated > 0) markDirty('apothiki');
    return { ok: true, added, updated };
  }

  // Real-time auto-sync hook called directly from Ημερολόγιο Έργου on add/edit/return/delete/import!
  function syncImerologioMaterialChange(project, action, material) {
    if (!project || !project.id) return { ok: false };
    const ap = readJson(STORAGE_KEYS.apothiki, null);
    if ((action === 'delete' || action === 'edit') && material && material.id && ap && Array.isArray(ap.movements)) {
      const refsForMat = new Set([
        `imerologio:${project.id}:${material.id}`,
        `imerologio_ret:${project.id}:${material.id}`,
        `imerologio_emp:${project.id}:${material.id}:in`,
        `imerologio_emp:${project.id}:${material.id}:out`,
        `imerologio_emp_out:${project.id}:${material.id}`
      ]);
      // On edit, only remove movements whose origin no longer matches; on delete, remove all!
      const keepRefs = new Set();
      if (action === 'edit') {
        if (material.origin === 'edra') keepRefs.add(`imerologio:${project.id}:${material.id}`);
        else if (material.origin === 'return_to_edra') keepRefs.add(`imerologio_ret:${project.id}:${material.id}`);
        else if (material.origin === 'emporos') {
          keepRefs.add(`imerologio_emp:${project.id}:${material.id}:in`);
          keepRefs.add(`imerologio_emp:${project.id}:${material.id}:out`);
          keepRefs.add(`imerologio_emp_out:${project.id}:${material.id}`);
        }
      }
      if (!Array.isArray(ap.deletedIds)) ap.deletedIds = [];
      let removed = 0;
      ap.movements = ap.movements.filter((mv) => {
        if (mv && mv.sourceRef && refsForMat.has(mv.sourceRef) && !keepRefs.has(mv.sourceRef)) {
          if (mv.id && !ap.deletedIds.includes(mv.id)) ap.deletedIds.push(mv.id);
          removed++;
          return false;
        }
        return true;
      });
      if (removed > 0) {
        ap.updatedAt = new Date().toISOString();
        writeJson(STORAGE_KEYS.apothiki, ap);
        markDirty('apothiki');
      }
      if (action === 'delete') return { ok: true, removed };
    }
    return syncSuiteToApothiki('in_and_out');
  }

  /* ---------------- Master Suite Backup / Restore (ALL Apps in 1 File!) ---------------- */
  function buildMasterBackup() {
    return {
      schema: 'tn-suite-master-backup-v1',
      exportedAt: new Date().toISOString(),
      apps: {
        visionBoard: readJson(STORAGE_KEYS.visionBoard, null),
        imerologio: readJson(STORAGE_KEYS.imerologio, null),
        apothiki: readJson(STORAGE_KEYS.apothiki, null),
        mytimologioState: readJson(STORAGE_KEYS.mytimologioState, null),
        mytimologioSettings: readJson(STORAGE_KEYS.mytimologioSettings, null),
        prosfores: {
          history: readJson(STORAGE_KEYS.prosforesHistory, null),
          overrides: readJson(STORAGE_KEYS.prosforesOverrides, null),
          extra: readJson(STORAGE_KEYS.prosforesExtra, null),
          custom: readJson(STORAGE_KEYS.prosforesCustom, null),
          syncCfg: readJson(STORAGE_KEYS.prosforesSyncCfg, null)
        },
        reminders: readJson(STORAGE_KEYS.reminders, null),
        debts: readJson(STORAGE_KEYS.debts, null),
        pendingOffers: readJson(STORAGE_KEYS.pendingOffers, null),
        outbox: readJson(STORAGE_KEYS.outbox, [])
      }
    };
  }

  function mergeRemindersStates(localData, remoteData) {
    if (!localData && !remoteData) return null;
    const loc = (localData && typeof localData === 'object') ? localData : {};
    const rem = (remoteData && typeof remoteData === 'object') ? remoteData : {};
    const delSet = new Set([...(loc.deletedIds || []), ...(rem.deletedIds || [])].map(String));
    const items = mergeArrayById(Array.isArray(loc.items) ? loc.items : [], Array.isArray(rem.items) ? rem.items : [], delSet);

    function normManualEntry(v) {
      if (v && typeof v === 'object') {
        return { done: Boolean(v.done), at: Number(v.at) || 0 };
      }
      if (typeof v === 'number' && v > 0) return { done: true, at: v };
      if (v === true) return { done: true, at: 1 };
      return null;
    }

    const manualDone = {};
    const allKeys = new Set([
      ...Object.keys((loc.manualDone && typeof loc.manualDone === 'object') ? loc.manualDone : {}),
      ...Object.keys((rem.manualDone && typeof rem.manualDone === 'object') ? rem.manualDone : {})
    ]);
    allKeys.forEach((k) => {
      const lEnt = normManualEntry(loc.manualDone && loc.manualDone[k]);
      const rEnt = normManualEntry(rem.manualDone && rem.manualDone[k]);
      if (lEnt && rEnt) {
        manualDone[k] = rEnt.at >= lEnt.at ? rEnt : lEnt;
      } else if (lEnt || rEnt) {
        manualDone[k] = lEnt || rEnt;
      }
    });

    return {
      items,
      manualDone,
      deletedIds: Array.from(delSet),
      updatedAt: Math.max(toTs(loc.updatedAt), toTs(rem.updatedAt), Date.now())
    };
  }

  function restoreMasterBackup(parsed, mode) {
    if (!parsed || parsed.schema !== 'tn-suite-master-backup-v1' || !parsed.apps) {
      throw new Error('Μη έγκυρο αρχείο TN Suite Master Backup');
    }
    const apps = parsed.apps;
    const isReplace = mode === 'replace';
    if (apps.visionBoard) {
      writeJson(STORAGE_KEYS.visionBoard, apps.visionBoard);
    }
    if (apps.imerologio) {
      const next = isReplace ? apps.imerologio : mergeImerologioStates(readJson(STORAGE_KEYS.imerologio, null), apps.imerologio);
      writeJson(STORAGE_KEYS.imerologio, next);
      markDirty('imerologio');
    }
    if (apps.apothiki) {
      const next = isReplace ? apps.apothiki : mergeApothikiStates(readJson(STORAGE_KEYS.apothiki, null), apps.apothiki);
      writeJson(STORAGE_KEYS.apothiki, next);
      markDirty('apothiki');
    }
    if (apps.mytimologioState) { writeJson(STORAGE_KEYS.mytimologioState, apps.mytimologioState); markDirty('mytimologio'); }
    if (apps.mytimologioSettings) writeJson(STORAGE_KEYS.mytimologioSettings, apps.mytimologioSettings);
    if (apps.prosfores && typeof apps.prosfores === 'object') {
      if (apps.prosfores.history) writeJson(STORAGE_KEYS.prosforesHistory, apps.prosfores.history);
      if (apps.prosfores.overrides) writeJson(STORAGE_KEYS.prosforesOverrides, apps.prosfores.overrides);
      if (apps.prosfores.extra) writeJson(STORAGE_KEYS.prosforesExtra, apps.prosfores.extra);
      if (apps.prosfores.custom) writeJson(STORAGE_KEYS.prosforesCustom, apps.prosfores.custom);
      if (apps.prosfores.syncCfg) writeJson(STORAGE_KEYS.prosforesSyncCfg, apps.prosfores.syncCfg);
      markDirty('prosfores');
    }
    if (apps.reminders && typeof apps.reminders === 'object') {
      const nextRem = isReplace ? apps.reminders : mergeRemindersStates(readJson(STORAGE_KEYS.reminders, null), apps.reminders);
      if (nextRem) { writeJson(STORAGE_KEYS.reminders, nextRem); markDirty('reminders'); }
    }
    if (apps.debts && typeof apps.debts === 'object') {
      const nextDebts = isReplace ? apps.debts : mergeDebtsStates(readJson(STORAGE_KEYS.debts, null), apps.debts);
      if (nextDebts) { writeJson(STORAGE_KEYS.debts, nextDebts); markDirty('debts'); }
    }
    if (apps.pendingOffers && typeof apps.pendingOffers === 'object') {
      const nextPoff = isReplace ? apps.pendingOffers : mergePendingOffersStates(readJson(STORAGE_KEYS.pendingOffers, null), apps.pendingOffers);
      if (nextPoff) { writeJson(STORAGE_KEYS.pendingOffers, nextPoff); markDirty('pendingOffers'); }
    }
    if (Array.isArray(apps.outbox)) { writeJson(STORAGE_KEYS.outbox, apps.outbox); markDirty('outbox'); }
    return true;
  }

  /* ---------------- Dynamic Firebase Cloud Sync (cashflowv2026) ---------------- */
  const CLIENT_ID = 'cli_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  let fbReady = false;
  let fbInitPromise = null;
  let fbAuth = null;
  let fbDb = null;
  let fbFns = null;
  let currentUser = null;
  const autoPushTimers = {};
  const liveUnsubs = {};
  const authListeners = [];

  function notifyAuthListeners() {
    authListeners.forEach((fn) => {
      try { fn(currentUser); } catch (e) {}
    });
  }

  function onAuthChange(cb) {
    if (typeof cb === 'function') {
      authListeners.push(cb);
      cb(currentUser);
    }
  }

  function canUseCloudSdk() {
    return typeof window !== 'undefined' &&
      (location.protocol === 'https:' || location.protocol === 'http:') &&
      navigator.onLine !== false;
  }

  async function initCloud() {
    if (fbReady) return { ok: true, user: currentUser };
    if (!canUseCloudSdk()) {
      return { ok: false, offline: true, message: 'Offline ή τοπικό file:// — λειτουργία τοπικού συγχρονισμού.' };
    }
    if (fbInitPromise) return fbInitPromise;

    fbInitPromise = (async () => {
      try {
        const [appMod, authMod, fsMod] = await Promise.all([
          import('https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js'),
          import('https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js'),
          import('https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js')
        ]);

        const meta = getMeta();
        const cfg = meta.customFirebaseConfig || DEFAULT_FIREBASE_CONFIG;
        const appName = 'tn-suite-shared';
        let fbApp = appMod.getApps().find((a) => a.name === appName);
        if (!fbApp) fbApp = appMod.initializeApp(cfg, appName);

        fbAuth = authMod.getAuth(fbApp);
        fbDb = fsMod.getFirestore(fbApp);
        fbFns = {
          signIn: authMod.signInWithEmailAndPassword,
          signOut: authMod.signOut,
          doc: fsMod.doc,
          getDoc: fsMod.getDoc,
          setDoc: fsMod.setDoc,
          onSnapshot: fsMod.onSnapshot
        };

        await new Promise((resolve) => {
          let resolved = false;
          authMod.onAuthStateChanged(fbAuth, (user) => {
            currentUser = user || null;
            if (user && user.email) {
              const m = getMeta();
              m.lastEmail = user.email;
              saveMeta(m);
            }
            notifyAuthListeners();
            if (!resolved) { resolved = true; resolve(); }
          });
        });

        fbReady = true;
        return { ok: true, user: currentUser };
      } catch (err) {
        fbInitPromise = null;
        return { ok: false, message: 'Αδυναμία φόρτωσης Firebase SDK: ' + (err.message || err) };
      }
    })();

    return fbInitPromise;
  }

  async function signIn(email, password) {
    const initRes = await initCloud();
    if (!initRes.ok) return initRes;
    try {
      const cred = await fbFns.signIn(fbAuth, email.trim(), password);
      currentUser = cred.user;
      notifyAuthListeners();
      return { ok: true, user: currentUser };
    } catch (err) {
      return { ok: false, message: err.message || 'Σφάλμα σύνδεσης Firebase' };
    }
  }

  async function signOut() {
    Object.keys(liveUnsubs).forEach((k) => {
      try { if (typeof liveUnsubs[k] === 'function') liveUnsubs[k](); } catch (e) {}
      delete liveUnsubs[k];
    });
    if (!fbReady || !fbAuth) return;
    await fbFns.signOut(fbAuth);
    currentUser = null;
    notifyAuthListeners();
  }

  function applyRemoteDocLocally(appKey, remoteData) {
    if (!remoteData) return { changed: false, merged: null };
    const storageKey = STORAGE_KEYS[appKey] ||
      (appKey === 'mytimologio' ? STORAGE_KEYS.mytimologioState : null) ||
      (appKey === 'prosfores' ? STORAGE_KEYS.prosforesHistory : null);
    if (!storageKey) return { changed: false, merged: null };

    if (appKey === 'imerologio') {
      const localData = readJson(storageKey, null);
      const merged = mergeImerologioStates(localData, remoteData);
      if (merged) writeJson(storageKey, merged);
      return { changed: Boolean(merged), merged };
    }
    if (appKey === 'apothiki') {
      const localData = readJson(storageKey, null);
      const merged = mergeApothikiStates(localData, remoteData);
      if (merged) writeJson(storageKey, merged);
      return { changed: Boolean(merged), merged };
    }
    if (appKey === 'prosfores') {
      const localHistory = readJson(STORAGE_KEYS.prosforesHistory, []);
      const localOverrides = readJson(STORAGE_KEYS.prosforesOverrides, {});
      const localExtra = readJson(STORAGE_KEYS.prosforesExtra, []);
      const localCustom = readJson(STORAGE_KEYS.prosforesCustom, []);
      const localCfg = readJson(STORAGE_KEYS.prosforesSyncCfg, null);
      const mergedHistory = mergeArrayById(localHistory, Array.isArray(remoteData.history) ? remoteData.history : [], []);
      const mergedOverrides = Object.assign({}, (remoteData.overrides && typeof remoteData.overrides === 'object') ? remoteData.overrides : {}, localOverrides);
      const mergedExtra = mergeArrayById(localExtra, Array.isArray(remoteData.extra) ? remoteData.extra : [], []);
      const mergedCustom = mergeArrayById(localCustom, Array.isArray(remoteData.custom) ? remoteData.custom : [], []);
      const rCfg = (remoteData.syncCfg && typeof remoteData.syncCfg === 'object') ? remoteData.syncCfg : null;
      const mergedCfg = (localCfg && localCfg.url) ? localCfg : (rCfg && rCfg.url ? rCfg : (localCfg || rCfg || null));
      writeJson(STORAGE_KEYS.prosforesHistory, mergedHistory);
      writeJson(STORAGE_KEYS.prosforesOverrides, mergedOverrides);
      writeJson(STORAGE_KEYS.prosforesExtra, mergedExtra);
      writeJson(STORAGE_KEYS.prosforesCustom, mergedCustom);
      if (mergedCfg) writeJson(STORAGE_KEYS.prosforesSyncCfg, mergedCfg);
      return { changed: true, merged: { history: mergedHistory, overrides: mergedOverrides, extra: mergedExtra, custom: mergedCustom, syncCfg: mergedCfg, pulledRemote: true } };
    }
    if (appKey === 'mytimologio') {
      if (remoteData.state) writeJson(STORAGE_KEYS.mytimologioState, remoteData.state);
      if (remoteData.settings) writeJson(STORAGE_KEYS.mytimologioSettings, remoteData.settings);
      return { changed: Boolean(remoteData.state || remoteData.settings), merged: { state: remoteData.state, settings: remoteData.settings, pulledRemote: true } };
    }
    if (appKey === 'reminders') {
      const localData = readJson(STORAGE_KEYS.reminders, null);
      const merged = mergeRemindersStates(localData, remoteData);
      if (merged) writeJson(STORAGE_KEYS.reminders, merged);
      return { changed: Boolean(merged), merged };
    }
    if (appKey === 'debts') {
      const localData = readJson(STORAGE_KEYS.debts, null);
      const merged = mergeDebtsStates(localData, remoteData);
      if (merged) writeJson(STORAGE_KEYS.debts, merged);
      return { changed: Boolean(merged), merged };
    }
    if (appKey === 'pendingOffers') {
      const localData = readJson(STORAGE_KEYS.pendingOffers, null);
      const merged = mergePendingOffersStates(localData, remoteData);
      if (merged) writeJson(STORAGE_KEYS.pendingOffers, merged);
      return { changed: Boolean(merged), merged };
    }
    return { changed: false, merged: null };
  }

  function subscribeAppDoc(appKey, onRemoteUpdate) {
    if (!fbReady || !currentUser || !fbFns || typeof fbFns.onSnapshot !== 'function') return null;
    const docId = DOC_IDS[appKey];
    if (!docId) return null;
    if (liveUnsubs[appKey]) {
      try { liveUnsubs[appKey](); } catch (e) {}
      delete liveUnsubs[appKey];
    }
    let lastAppliedTs = 0;
    const ref = fbFns.doc(fbDb, 'cashflowUsers', currentUser.uid, 'state', docId);
    const unsub = fbFns.onSnapshot(ref, (snap) => {
      if (!snap.exists()) return;
      // Ignore our own local pending writes & echoes from this exact tab
      if (snap.metadata && snap.metadata.hasPendingWrites) return;
      const remoteData = snap.data();
      if (!remoteData) return;
      if (remoteData._suiteClientId === CLIENT_ID) return;
      const rTs = Number(remoteData._suiteSyncedAt) || 0;
      if (rTs > 0 && rTs <= lastAppliedTs) return;
      lastAppliedTs = rTs || Date.now();

      const hadPendingLocalPush = Boolean(autoPushTimers[appKey]);
      const applied = applyRemoteDocLocally(appKey, remoteData);
      if (applied.changed) {
        const m = getMeta();
        if (!m.lastCloudSync) m.lastCloudSync = {};
        m.lastCloudSync[appKey] = new Date().toISOString();
        saveMeta(m);
        if (typeof onRemoteUpdate === 'function') {
          onRemoteUpdate({ ok: true, merged: applied.merged, live: true });
        }
        // If local had unsaved edits when remote arrived, push the merged union back so both devices converge!
        if (hadPendingLocalPush) {
          scheduleAutoPush(appKey);
        }
      }
    }, (err) => {
      console.warn('TNSync onSnapshot error (' + appKey + '):', err);
    });
    liveUnsubs[appKey] = unsub;
    return unsub;
  }

  async function syncAppDoc(appKey) {
    const initRes = await initCloud();
    if (!initRes.ok) return initRes;
    if (!currentUser) return { ok: false, needsAuth: true, message: 'Απαιτείται σύνδεση Firebase (Email / Password).' };

    const docId = DOC_IDS[appKey];
    const storageKey = STORAGE_KEYS[appKey] ||
      (appKey === 'mytimologio' ? STORAGE_KEYS.mytimologioState : null) ||
      (appKey === 'prosfores' ? STORAGE_KEYS.prosforesHistory : null);
    if (!docId || !storageKey) return { ok: false, message: 'Άγνωστη εφαρμογή: ' + appKey };

    try {
      const ref = fbFns.doc(fbDb, 'cashflowUsers', currentUser.uid, 'state', docId);
      const snap = await fbFns.getDoc(ref);
      const localData = readJson(storageKey, null);
      const remoteData = snap.exists() ? snap.data() : null;

      let merged = localData;
      if (appKey === 'imerologio') {
        // Strip bulky catalog array before cloud push (each app already has default-catalog.js!)
        merged = mergeImerologioStates(localData, remoteData);
        if (merged) {
          writeJson(storageKey, merged);
          const slim = Object.assign({}, merged);
          if (slim.materialCatalog && Array.isArray(slim.materialCatalog.items) && slim.materialCatalog.items.length > 0) {
            slim.materialCatalog = {
              sourceFile: slim.materialCatalog.sourceFile || '',
              updatedAt: slim.materialCatalog.updatedAt || '',
              itemsCount: slim.materialCatalog.items.length
            };
          }
          // Full overwrite of merged doc (no merge:true) so deleted diaryDays keys & projects are cleanly removed from Firestore
          await fbFns.setDoc(ref, cleanForFirestore(Object.assign({}, slim, { _suiteSyncedAt: Date.now(), _suiteClientId: CLIENT_ID })));
        }
      } else if (appKey === 'apothiki') {
        merged = mergeApothikiStates(localData, remoteData);
        if (merged) {
          writeJson(storageKey, merged);
          const slim = Object.assign({}, merged);
          if (slim.catalog) slim.catalog = { sourceFile: slim.catalog.sourceFile || '', updatedAt: slim.catalog.updatedAt || '' };
          if (slim.settings) {
            slim.settings = {
              geminiApiKey: String(slim.settings.geminiApiKey || '').trim(),
              geminiModel: String(slim.settings.geminiModel || '').trim(),
              geminiApiKeyUpdatedAt: slim.settings.geminiApiKeyUpdatedAt || '',
              hasGeminiKey: Boolean(slim.settings.geminiApiKey),
              autoYearlyReset: slim.settings.autoYearlyReset !== false
            };
          }
          await fbFns.setDoc(ref, cleanForFirestore(Object.assign({}, slim, { _suiteSyncedAt: Date.now(), _suiteClientId: CLIENT_ID })));
        }
      } else if (appKey === 'mytimologio') {
        const localState = readJson(STORAGE_KEYS.mytimologioState, null);
        const localSettings = readJson(STORAGE_KEYS.mytimologioSettings, null);
        const localTs = toTs((localState && localState._updatedAt) || (getMeta().dirty && getMeta().dirty.mytimologio) || 0);
        const remoteTs = toTs(remoteData && remoteData._suiteSyncedAt);
        let nextState = localState;
        let nextSettings = localSettings;
        const pulledRemote = Boolean(remoteData && (!localState || remoteTs > localTs));
        if (pulledRemote) {
          if (remoteData.state) { nextState = remoteData.state; writeJson(STORAGE_KEYS.mytimologioState, nextState); }
          if (remoteData.settings) { nextSettings = remoteData.settings; writeJson(STORAGE_KEYS.mytimologioSettings, nextSettings); }
        }
        merged = { state: nextState, settings: nextSettings, pulledRemote };
        if (nextState || nextSettings) {
          await fbFns.setDoc(ref, cleanForFirestore({
            state: nextState || null,
            settings: nextSettings || null,
            _suiteSyncedAt: Date.now(),
            _suiteClientId: CLIENT_ID
          }), { merge: true });
        }
      } else if (appKey === 'prosfores') {
        const localHistory = readJson(STORAGE_KEYS.prosforesHistory, []);
        const localOverrides = readJson(STORAGE_KEYS.prosforesOverrides, {});
        const localExtra = readJson(STORAGE_KEYS.prosforesExtra, []);
        const localCustom = readJson(STORAGE_KEYS.prosforesCustom, []);
        const localCfg = readJson(STORAGE_KEYS.prosforesSyncCfg, null);

        const rHist = (remoteData && Array.isArray(remoteData.history)) ? remoteData.history : [];
        const rOver = (remoteData && remoteData.overrides && typeof remoteData.overrides === 'object') ? remoteData.overrides : {};
        const rExtra = (remoteData && Array.isArray(remoteData.extra)) ? remoteData.extra : [];
        const rCustom = (remoteData && Array.isArray(remoteData.custom)) ? remoteData.custom : [];
        const rCfg = (remoteData && remoteData.syncCfg && typeof remoteData.syncCfg === 'object') ? remoteData.syncCfg : null;

        const mergedHistory = mergeArrayById(localHistory, rHist, []);
        const mergedOverrides = Object.assign({}, rOver, localOverrides);
        const mergedExtra = mergeArrayById(localExtra, rExtra, []);
        const mergedCustom = mergeArrayById(localCustom, rCustom, []);
        const mergedCfg = (localCfg && localCfg.url) ? localCfg : (rCfg && rCfg.url ? rCfg : (localCfg || rCfg || null));

        writeJson(STORAGE_KEYS.prosforesHistory, mergedHistory);
        writeJson(STORAGE_KEYS.prosforesOverrides, mergedOverrides);
        writeJson(STORAGE_KEYS.prosforesExtra, mergedExtra);
        writeJson(STORAGE_KEYS.prosforesCustom, mergedCustom);
        if (mergedCfg) writeJson(STORAGE_KEYS.prosforesSyncCfg, mergedCfg);

        const pulledRemote = Boolean(remoteData && (rHist.length > localHistory.length || (!localCfg?.url && rCfg?.url)));
        merged = { history: mergedHistory, overrides: mergedOverrides, extra: mergedExtra, custom: mergedCustom, syncCfg: mergedCfg, pulledRemote };
        await fbFns.setDoc(ref, cleanForFirestore({
          history: mergedHistory,
          overrides: mergedOverrides,
          extra: mergedExtra,
          custom: mergedCustom,
          syncCfg: mergedCfg,
          _suiteSyncedAt: Date.now(),
          _suiteClientId: CLIENT_ID
        }), { merge: true });
      } else if (appKey === 'reminders') {
        merged = mergeRemindersStates(localData, remoteData);
        if (merged) {
          writeJson(storageKey, merged);
          await fbFns.setDoc(ref, cleanForFirestore(Object.assign({}, merged, { _suiteSyncedAt: Date.now(), _suiteClientId: CLIENT_ID })));
        }
      } else if (appKey === 'debts') {
        merged = mergeDebtsStates(localData, remoteData);
        if (merged) {
          writeJson(storageKey, merged);
          await fbFns.setDoc(ref, cleanForFirestore(Object.assign({}, merged, { _suiteSyncedAt: Date.now(), _suiteClientId: CLIENT_ID })));
        }
      } else if (appKey === 'pendingOffers') {
        merged = mergePendingOffersStates(localData, remoteData);
        if (merged) {
          writeJson(storageKey, merged);
          await fbFns.setDoc(ref, cleanForFirestore(Object.assign({}, merged, { _suiteSyncedAt: Date.now(), _suiteClientId: CLIENT_ID })));
        }
      } else if (appKey === 'outbox') {
        const mergedList = mergeArrayById(localData || [], (remoteData && remoteData.items) || [], []);
        writeJson(storageKey, mergedList);
        await fbFns.setDoc(ref, cleanForFirestore({ items: mergedList, _suiteSyncedAt: Date.now(), _suiteClientId: CLIENT_ID }), { merge: true });
      }

      const m = getMeta();
      if (m.dirty) delete m.dirty[appKey];
      if (!m.lastCloudSync) m.lastCloudSync = {};
      m.lastCloudSync[appKey] = new Date().toISOString();
      if (m.lastError) delete m.lastError[appKey];
      saveMeta(m);
      return { ok: true, merged };
    } catch (err) {
      const errMsg = 'Σφάλμα Cloud Sync (' + appKey + '): ' + (err.message || err);
      const m = getMeta();
      if (!m.lastError) m.lastError = {};
      m.lastError[appKey] = errMsg;
      saveMeta(m);
      return { ok: false, message: errMsg };
    }
  }

  async function pushVisionBoardQuickItemsToCloud() {
    const initRes = await initCloud();
    if (!initRes.ok || !currentUser) return { ok: false, offline: true };
    try {
      const ref = fbFns.doc(fbDb, 'cashflowUsers', currentUser.uid, 'state', DOC_IDS.visionBoard);
      const snap = await fbFns.getDoc(ref);
      const remote = snap.exists() ? (snap.data() || {}) : {};
      const local = readJson(STORAGE_KEYS.visionBoard, null) || {};
      const delMap = mergeDeletedAtMaps(local, remote);
      const mergedQuick = mergeArrayById(local.quickItems || [], remote.quickItems || [], delMap);
      const mergedHelper = mergeArrayById(local.helper || [], remote.helper || [], delMap);
      const mergedVb = Object.assign({}, remote, local, {
        payments: mergeArrayById(local.payments || [], remote.payments || [], delMap),
        expenses: mergeArrayById(local.expenses || [], remote.expenses || [], delMap),
        helper: mergedHelper,
        materials: mergeArrayById(local.materials || [], remote.materials || [], delMap),
        projectExtras: mergeArrayById(local.projectExtras || [], remote.projectExtras || [], delMap),
        quickItems: mergedQuick,
        deletedAtMap: delMap,
        deletedIds: Object.keys(delMap),
        updatedAt: Date.now()
      });
      writeJson(STORAGE_KEYS.visionBoard, mergedVb);
      await fbFns.setDoc(ref, cleanForFirestore({
        payments: mergedVb.payments,
        expenses: mergedVb.expenses,
        quickItems: mergedQuick,
        helper: mergedHelper,
        materials: mergedVb.materials,
        projectExtras: mergedVb.projectExtras,
        deletedAtMap: delMap,
        deletedIds: Object.keys(delMap),
        updatedAt: Date.now()
      }), { merge: true });
      return { ok: true, quickCount: mergedQuick.length, helperCount: mergedHelper.length };
    } catch (err) {
      return { ok: false, message: 'Σφάλμα push Γρήγορης Vision Board: ' + (err.message || err) };
    }
  }

  async function pullVisionBoardFromCloud() {
    const initRes = await initCloud();
    if (!initRes.ok) return initRes;
    if (!currentUser) return { ok: false, needsAuth: true, message: 'Απαιτείται σύνδεση Firebase.' };
    try {
      const ref = fbFns.doc(fbDb, 'cashflowUsers', currentUser.uid, 'state', DOC_IDS.visionBoard);
      const snap = await fbFns.getDoc(ref);
      if (!snap.exists()) return { ok: false, message: 'Δεν βρέθηκε ακόμη έγγραφο Vision Board στο Cloud.' };
      const remote = snap.data() || {};
      const local = readJson(STORAGE_KEYS.visionBoard, null) || {};
      const delMap = mergeDeletedAtMaps(local, remote);
      const merged = Object.assign({}, local, remote, {
        payments: mergeArrayById(local.payments || [], remote.payments || [], delMap),
        expenses: mergeArrayById(local.expenses || [], remote.expenses || [], delMap),
        helper: mergeArrayById(local.helper || [], remote.helper || [], delMap),
        materials: mergeArrayById(local.materials || [], remote.materials || [], delMap),
        projectExtras: mergeArrayById(local.projectExtras || [], remote.projectExtras || [], delMap),
        quickItems: mergeArrayById(local.quickItems || [], remote.quickItems || [], delMap),
        deletedAtMap: delMap,
        deletedIds: Object.keys(delMap)
      });
      writeJson(STORAGE_KEYS.visionBoard, merged);
      return { ok: true, paymentsCount: (merged.payments || []).length, data: merged };
    } catch (err) {
      return { ok: false, message: 'Σφάλμα ανάγνωσης Vision Board Cloud: ' + (err.message || err) };
    }
  }

  async function syncAllCloud() {
    const results = {};
    results.visionBoard = await pullVisionBoardFromCloud();
    for (const key of ['imerologio', 'apothiki', 'mytimologio', 'prosfores', 'reminders', 'debts', 'pendingOffers', 'outbox']) {
      results[key] = await syncAppDoc(key);
      if (results[key].needsAuth || results[key].offline) break;
    }
    return results;
  }

  function scheduleAutoPush(appKey) {
    if (!fbReady || !currentUser || !canUseCloudSdk()) return;
    if (autoPushTimers[appKey]) clearTimeout(autoPushTimers[appKey]);
    autoPushTimers[appKey] = setTimeout(() => {
      delete autoPushTimers[appKey];
      syncAppDoc(appKey);
    }, 800);
  }

  /* ---------------- Reusable In-App Cloud Sync Button & Modal ---------------- */
  let modalMounted = false;
  let activeModalOpts = {};

  function ensureCloudModal() {
    if (modalMounted || typeof document === 'undefined') return;
    modalMounted = true;
    const wrap = document.createElement('div');
    wrap.id = 'tn-cloud-modal-backdrop';
    wrap.className = 'no-print';
    wrap.hidden = true;
    wrap.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(15,23,42,0.72);display:none;align-items:center;justify-content:center;padding:16px;font-family:system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;';
    wrap.innerHTML = `
      <div style="background:#0f172a;color:#f8fafc;border:1px solid rgba(255,255,255,0.14);border-radius:16px;width:100%;max-width:400px;padding:18px;box-shadow:0 20px 50px rgba(0,0,0,0.45);">
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;">
          <strong style="font-size:1rem;">☁️ ΝΤ Suite Cloud Sync</strong>
          <button type="button" id="tn-cm-close" style="background:rgba(255,255,255,0.1);color:#f8fafc;border:none;border-radius:8px;padding:4px 9px;cursor:pointer;font-weight:700;">✕</button>
        </div>
        <div id="tn-cm-subtitle" style="font-size:0.8rem;color:#94a3b8;margin-bottom:12px;">Firebase cashflowv2026 • 2-Way Merge (Κινητό ↔ PC)</div>
        <div id="tn-cm-offline-note" hidden style="background:rgba(245,158,11,0.14);border:1px solid rgba(245,158,11,0.35);color:#fde68a;border-radius:10px;padding:10px;font-size:0.8rem;margin-bottom:10px;">
          Το Cloud Sync ενεργοποιείται όταν η εφαρμογή ανοίγει online από HTTPS (GitHub Pages). Τοπικά όλα αποθηκεύονται κανονικά offline.
        </div>
        <div id="tn-cm-login" hidden>
          <input id="tn-cm-email" type="email" placeholder="Email (cashflowv2026)" style="width:100%;box-sizing:border-box;padding:9px 10px;border-radius:9px;border:1px solid rgba(255,255,255,0.16);background:#1e293b;color:#fff;font-size:0.86rem;margin-bottom:8px;" />
          <input id="tn-cm-pass" type="password" placeholder="Κωδικός πρόσβασης" style="width:100%;box-sizing:border-box;padding:9px 10px;border-radius:9px;border:1px solid rgba(255,255,255,0.16);background:#1e293b;color:#fff;font-size:0.86rem;margin-bottom:10px;" />
          <button type="button" id="tn-cm-btn-login" style="width:100%;padding:10px;border:none;border-radius:10px;background:#3b82f6;color:#fff;font-weight:700;cursor:pointer;font-size:0.88rem;">🔐 Σύνδεση Cloud</button>
        </div>
        <div id="tn-cm-signed" hidden>
          <div id="tn-cm-user" style="font-size:0.82rem;color:#6ee7b7;margin-bottom:6px;font-weight:700;"></div>
          <div id="tn-cm-last" style="font-size:0.78rem;color:#94a3b8;margin-bottom:12px;"></div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;">
            <button type="button" id="tn-cm-btn-sync" style="flex:1;padding:10px;border:none;border-radius:10px;background:#10b981;color:#052e16;font-weight:800;cursor:pointer;font-size:0.85rem;">🔄 Sync Τώρα</button>
            <button type="button" id="tn-cm-btn-syncall" style="flex:1;padding:10px;border:1px solid rgba(255,255,255,0.18);border-radius:10px;background:rgba(255,255,255,0.07);color:#f8fafc;font-weight:700;cursor:pointer;font-size:0.82rem;">☁️ Όλη η Σουίτα</button>
          </div>
          <button type="button" id="tn-cm-btn-logout" style="margin-top:8px;width:100%;padding:7px;border:1px solid rgba(255,255,255,0.12);border-radius:9px;background:transparent;color:#cbd5e1;cursor:pointer;font-size:0.78rem;">Αποσύνδεση</button>
        </div>
        <div id="tn-cm-msg" style="font-size:0.8rem;color:#fcd34d;margin-top:10px;min-height:18px;"></div>
      </div>
    `;
    document.body.appendChild(wrap);

    function closeModal() {
      wrap.style.display = 'none';
      wrap.hidden = true;
    }
    wrap.addEventListener('click', (e) => { if (e.target === wrap) closeModal(); });
    wrap.querySelector('#tn-cm-close').addEventListener('click', closeModal);

    wrap.querySelector('#tn-cm-btn-login').addEventListener('click', async () => {
      const email = wrap.querySelector('#tn-cm-email').value.trim();
      const pass = wrap.querySelector('#tn-cm-pass').value;
      const msg = wrap.querySelector('#tn-cm-msg');
      if (!email || !pass) { msg.textContent = 'Συμπληρώστε Email & Κωδικό.'; return; }
      msg.textContent = '⏳ Σύνδεση στο cashflowv2026...';
      const r = await signIn(email, pass);
      if (!r.ok) { msg.textContent = '⚠️ ' + r.message; return; }
      msg.textContent = '✓ Συνδεθήκατε! Γίνεται συγχρονισμός...';
      refreshCloudModal();
      const sr = await syncAppDoc(activeModalOpts.appKey || 'imerologio');
      msg.textContent = sr.ok ? '✓ Συγχρονισμός ολοκληρώθηκε!' : ('⚠️ ' + sr.message);
      refreshCloudModal();
      if (sr.ok && typeof activeModalOpts.onSynced === 'function') activeModalOpts.onSynced(sr, false);
    });

    wrap.querySelector('#tn-cm-btn-sync').addEventListener('click', async () => {
      const msg = wrap.querySelector('#tn-cm-msg');
      msg.textContent = '⏳ 2-Way Sync...';
      const sr = await syncAppDoc(activeModalOpts.appKey || 'imerologio');
      msg.textContent = sr.ok ? '✓ Συγχρονισμός OK!' : ('⚠️ ' + sr.message);
      refreshCloudModal();
      if (sr.ok && typeof activeModalOpts.onSynced === 'function') activeModalOpts.onSynced(sr, false);
    });

    wrap.querySelector('#tn-cm-btn-syncall').addEventListener('click', async () => {
      const msg = wrap.querySelector('#tn-cm-msg');
      msg.textContent = '⏳ 2-Way Sync όλης της Σουίτας...';
      const res = await syncAllCloud();
      const okAll = Object.values(res).every((x) => x && x.ok);
      msg.textContent = okAll ? '✓ Όλη η TN Suite συγχρονίστηκε!' : ('⚠️ ' + (Object.values(res).find((x) => x && !x.ok)?.message || 'Σφάλμα'));
      refreshCloudModal();
      if (okAll && typeof activeModalOpts.onSynced === 'function') activeModalOpts.onSynced(res[activeModalOpts.appKey], false);
    });

    wrap.querySelector('#tn-cm-btn-logout').addEventListener('click', async () => {
      await signOut();
      wrap.querySelector('#tn-cm-msg').textContent = 'Αποσυνδεθήκατε.';
      refreshCloudModal();
    });
  }

  function refreshCloudModal() {
    const wrap = document.getElementById('tn-cloud-modal-backdrop');
    if (!wrap) return;
    const canCloud = canUseCloudSdk();
    const offNote = wrap.querySelector('#tn-cm-offline-note');
    const loginBox = wrap.querySelector('#tn-cm-login');
    const signedBox = wrap.querySelector('#tn-cm-signed');
    const meta = getMeta();
    const emailInp = wrap.querySelector('#tn-cm-email');
    if (emailInp && !emailInp.value && meta.lastEmail) emailInp.value = meta.lastEmail;

    offNote.hidden = canCloud;
    if (!canCloud) {
      loginBox.hidden = true;
      signedBox.hidden = true;
      return;
    }
    if (currentUser) {
      loginBox.hidden = true;
      signedBox.hidden = false;
      wrap.querySelector('#tn-cm-user').textContent = '✓ Συνδεδεμένος: ' + (currentUser.email || 'OK');
      const lastIso = meta.lastCloudSync && meta.lastCloudSync[activeModalOpts.appKey];
      wrap.querySelector('#tn-cm-last').textContent = lastIso
        ? ('Τελευταίο sync: ' + new Date(lastIso).toLocaleString('el-GR'))
        : 'Δεν έχει γίνει ακόμη sync σε αυτή τη συσκευή.';
    } else {
      loginBox.hidden = false;
      signedBox.hidden = true;
    }
  }

  function openCloudModal(opts) {
    activeModalOpts = opts || {};
    ensureCloudModal();
    const wrap = document.getElementById('tn-cloud-modal-backdrop');
    if (!wrap) return;
    wrap.querySelector('#tn-cm-msg').textContent = '';
    refreshCloudModal();
    wrap.hidden = false;
    wrap.style.display = 'flex';
  }

  function mountCloudButton(btnEl, opts) {
    if (!btnEl) return;
    const cfg = opts || {};
    let autoPulledOnce = false;
    let liveStarted = false;

    function startLiveListener(user) {
      if (liveStarted || !cfg.appKey || !user) return;
      liveStarted = true;
      subscribeAppDoc(cfg.appKey, (liveRes) => {
        btnEl.innerHTML = '☁️ <span class="hide-xs">Live ✓</span>';
        btnEl.title = 'Live Cloud Sync (' + (user.email || 'OK') + ') — ενημερώθηκε μόλις τώρα';
        setTimeout(() => {
          if (currentUser) btnEl.innerHTML = '☁️ <span class="hide-xs">Live</span>';
        }, 2000);
        if (typeof cfg.onSynced === 'function') cfg.onSynced(liveRes, true);
      });
    }

    function updateLabel(user) {
      if (!canUseCloudSdk()) {
        btnEl.innerHTML = '☁️ <span class="hide-xs">Offline</span>';
        btnEl.title = 'Cloud Sync (διαθέσιμο online μέσω HTTPS)';
        btnEl.style.opacity = '0.82';
      } else if (user) {
        if (!autoPulledOnce && cfg.autoPull !== false && cfg.appKey) {
          autoPulledOnce = true;
          btnEl.innerHTML = '⏳ <span class="hide-xs">Sync…</span>';
          btnEl.title = 'Γίνεται 2-Way Sync με Firebase…';
          syncAppDoc(cfg.appKey).then((res) => {
            if (res && res.ok) {
              btnEl.innerHTML = '☁️ <span class="hide-xs">Live</span>';
              btnEl.title = 'Live Cloud Sync ενεργό (' + user.email + ') — αυτόματη ενημέρωση σε πραγματικό χρόνο';
              if (typeof cfg.onSynced === 'function') cfg.onSynced(res, true);
              startLiveListener(user);
            } else {
              btnEl.innerHTML = '⚠️ <span class="hide-xs">Sync Err</span>';
              btnEl.title = (res && res.message) || 'Σφάλμα Cloud Sync — κλικ για λεπτομέρειες';
            }
          });
        } else {
          btnEl.innerHTML = '☁️ <span class="hide-xs">Live</span>';
          btnEl.title = 'Live Cloud Sync ενεργό (' + user.email + ') — κλικ για άμεσο συγχρονισμό';
          startLiveListener(user);
        }
        btnEl.style.opacity = '1';
      } else {
        liveStarted = false;
        autoPulledOnce = false;
        btnEl.innerHTML = '☁️ <span class="hide-xs">Sync</span>';
        btnEl.title = 'Σύνδεση στο Cloud Sync (cashflowv2026)';
        btnEl.style.opacity = '0.95';
      }
    }

    btnEl.addEventListener('click', () => openCloudModal(cfg));
    onAuthChange(updateLabel);
    initCloud();

    // Also pull freshly when returning to an already-open tab after phone edits
    if (typeof document !== 'undefined' && cfg.appKey) {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && fbReady && currentUser && canUseCloudSdk()) {
          syncAppDoc(cfg.appKey).then((res) => {
            if (res && res.ok && typeof cfg.onSynced === 'function') cfg.onSynced(res, true);
          });
        }
      });
    }
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => {
      const m = getMeta();
      const dirtyKeys = Object.keys(m.dirty || {});
      if (dirtyKeys.length > 0 && fbReady && currentUser) {
        dirtyKeys.forEach((k) => syncAppDoc(k));
      }
    });
  }

  return {
    DEFAULT_FIREBASE_CONFIG,
    STORAGE_KEYS,
    DOC_IDS,
    getMeta,
    markDirty,
    mergeArrayById,
    mergeDeletedAtMaps,
    mergeImerologioStates,
    mergeApothikiStates,
    mergeRemindersStates,
    mergeDebtsStates,
    mergePendingOffersStates,
    syncImerologioToVisionBoard,
    syncDailyHelperToVisionBoard,
    syncVisionBoardToImerologio,
    renameProjectEverywhere,
    renameProjectInVisionBoard,
    syncProjectBudgetToVisionBoard,
    getDebtsState,
    saveDebtsState,
    extractInvoiceAccountBalanceFromText,
    recordSupplierInvoiceBalance,
    pushPaidInvoiceToVisionBoardQuick,
    pushDebtPaymentToVisionBoardQuick,
    getPendingOffersState,
    savePendingOffersState,
    enqueuePendingOfferFromProsfores,
    sendMyTimologioQuote,
    syncSuiteToApothiki,
    syncImerologioMaterialChange,
    buildMasterBackup,
    restoreMasterBackup,
    initCloud,
    signIn,
    signOut,
    onAuthChange,
    syncAppDoc,
    subscribeAppDoc,
    pullVisionBoardFromCloud,
    pushVisionBoardQuickItemsToCloud,
    syncAllCloud,
    openCloudModal,
    mountCloudButton,
    getCurrentUser: () => currentUser
  };
})();
