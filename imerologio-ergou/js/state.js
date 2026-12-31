/* =========================================================
   Application State, Helpers, Formatting & Calculations
   ========================================================= */

window.AppState = (function () {
  const LEGACY_PLACEHOLDER_BUTTONS = [
    'Σκαψίματα / Οδεύσεις',
    'Σωληνώσεις',
    'Καλωδιώσεις',
    'Τοποθέτηση Πίνακα',
    'Πρίζες / Διακόπτες',
    'Φωτιστικά',
    'Ασθενή / Δίκτυο',
    'Έλεγχος / Μετρήσεις',
    'Παράδοση Έργου'
  ];

  const DEFAULT_WORK_BUTTONS = [
    'Θεμελιακή',
    'Σκάψιμο - Σωλήνωση',
    'Κόλλημα Κουτιά',
    'Καλώδια',
    'Παροχές',
    'Εξωτερικά',
    'Κεραίες',
    'Ηλιακά',
    'Πρίζες - Διακόπτες',
    'Φωτιστικά',
    'Πίνακες',
    'Μερεμέτια - Αλλαγές',
    'Έλεγχος Εγκατάστασης',
    'Σύνδεση Συσκευών'
  ];

  const EXPENSE_CATEGORIES = {
    fuels: 'Καύσιμα',
    tools_consumables: 'Εργαλεία - Αναλώσιμα',
    materials: 'Υλικά',
    other: 'Λοιπά'
  };

  const PAYMENT_METHODS = {
    cash: 'Μετρητά',
    bank: 'Τράπεζα',
    pos_iris: 'POS / IRIS'
  };

  const PAYMENT_STATUSES = {
    exoflesi: 'Εξόφληση',
    enanti: 'Έναντι'
  };

  function uid(prefix) {
    return (prefix || 'id') + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function todayISO() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatDateGR(iso) {
    if (!iso) return '—';
    const parts = iso.split('-');
    if (parts.length !== 3) return iso;
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }

  function formatDatePrettyGR(iso) {
    if (!iso) return '—';
    const d = new Date(iso + 'T12:00:00');
    if (isNaN(d.getTime())) return formatDateGR(iso);
    const days = ['Κυριακή', 'Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο'];
    const months = ['Ιαν', 'Φεβ', 'Μαρ', 'Απρ', 'Μαΐ', 'Ιουν', 'Ιουλ', 'Αυγ', 'Σεπ', 'Οκτ', 'Νοε', 'Δεκ'];
    return `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  }

  function formatMoney(val) {
    const num = Number(val) || 0;
    return num.toLocaleString('el-GR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
  }

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  const DEFAULT_ONEDRIVE_ROOT = 'C:\\Users\\Νεκταριος\\OneDrive\\Έγγραφα\\ηλεκτρολογικα ΟΡΓΑΝΩΣΗ 2021\\1_ΗΛΕΚΤΡΟΛΟΓΙΚΑ ΕΡΓΑ-ΜΕΛΕΤΕΣ-ΠΡΟΦΟΡΕΣ (2026 και μετα)';

  function createEmptyMicroscope() {
    return {
      distanceKm: 0,              // Απόσταση από έδρα (απλή διαδρομή)
      commuteMinutesOneWay: 20,   // Λεπτά διαδρομής (απλή μετάβαση)
      workHoursPerDay: 8,         // Ώρες εργασίας ανά ημέρα
      fuelConsumptionPer100: 7.5, // L / 100 km
      fuelPricePerLiter: 1.75,    // € / L
      serviceCost: 250,           // Κόστος σέρβις €
      serviceIntervalKm: 15000,   // Περίοδος σέρβις (km)
      coffeesPerDay: 1,           // Καφέδες / ημέρα
      coffeePrice: 2.2,           // Τιμή καφέ €
      includeMaterialsInExtreme: true, // Περίληψη κόστους υλικών καρτέλας στο Ακραίο Κέρδος
      materialsPriceMode: 'net',  // 'net' | 'gross'
      manualLightingCount: 0,     // Προαιρετικός χειροκίνητος αριθμός φωτιστικών (για σύγκριση)
      customExtras: []            // { id, label, amount, mode: 'per_day' | 'once' }
    };
  }

  function resolveMaterialCategory(m, catalogByCode, catalogByDesc) {
    if (m && m.category && m.category.trim() && m.category !== 'Χειροκίνητο') {
      return m.category.trim();
    }
    const code = ((m && m.catalogCode) || '').trim().toUpperCase();
    if (code && catalogByCode && catalogByCode.has(code)) return catalogByCode.get(code);
    const descNorm = ((m && m.description) || '').trim().toLowerCase();
    if (descNorm && catalogByDesc && catalogByDesc.has(descNorm)) return catalogByDesc.get(descNorm);

    if (/καλωδ|nym|nya|nyy|utp|coax|tv\b|h07|h05|ευκαμπ|μονοκλ|j-y\(st\)|liyy/.test(descNorm)) return '01. Καλώδια & Αγωγοί';
    if (/σωλην|κουβιδ|σπιραλ|καναλ|καμπυλ|μουφ|στηριγμ|κολαρ|ταπ/.test(descNorm)) return '02. Σωλήνες & Κανάλια';
    if (/κυτι|κουτι|πινακ|box|χωνευτ|διακλαδ|στεγαν/.test(descNorm)) return '03. Κυτία & Πίνακες';
    if (/ασφαλ|ρελε|διαρρο|ραγο|μπαρ|mcb|rcd|rcbo|spd|αντικεραυν|διακοπτ.*φορτ|ενδεικτ/.test(descNorm)) return '04. Ραγοϋλικό & Προστασία';
    if (/πριζ|διακοπτ|πλαισ|μηχανισμ|dimmer|μπουτον|αλε|κομιτατερ/.test(descNorm)) return '05. Πρίζες & Διακόπτες';
    if (/φωτ|led|spot|σποτ|ταινι|λαμπ|τροφοδοτ|ντουι|απλικ|προβολ|exit/.test(descNorm)) return '06. Φωτισμός & LED';
    if (/γειωσ|ηλεκτροδ|χαλκ|κλεμ|ακροδεκτ|σφιγκτ|θεμελιακ|wago/.test(descNorm)) return '07. Γείωση & Συνδετήρες';
    return '08. Λοιπά Υλικά';
  }

  function computeMaterialsByCategory(project) {
    const mats = (project && project.materials) || [];
    const catalogByCode = new Map();
    const catalogByDesc = new Map();
    const catItems = (state && state.materialCatalog && state.materialCatalog.items) || [];
    catItems.forEach((it) => {
      if (!it || !it.category) return;
      if (it.code) catalogByCode.set(String(it.code).trim().toUpperCase(), it.category.trim());
      if (it.description) catalogByDesc.set(String(it.description).trim().toLowerCase(), it.category.trim());
    });

    const map = new Map();
    mats.forEach((mat) => {
      const q = Number(mat.qty) || 0;
      const rn = q * (Number(mat.unitNetPrice) || 0);
      const rg = q * (Number(mat.unitGrossPrice) || 0);
      const cat = resolveMaterialCategory(mat, catalogByCode, catalogByDesc);
      if (!map.has(cat)) map.set(cat, { category: cat, netTotal: 0, grossTotal: 0, itemCodes: new Set(), qtySum: 0 });
      const entry = map.get(cat);
      entry.netTotal += rn;
      entry.grossTotal += rg;
      entry.qtySum += q;
      entry.itemCodes.add((mat.catalogCode || mat.description || '').trim().toLowerCase());
    });
    return Array.from(map.values())
      .map((c) => ({
        category: c.category,
        netTotal: c.netTotal,
        grossTotal: c.grossTotal,
        itemCount: c.itemCodes.size,
        qtySum: c.qtySum
      }))
      .filter((c) => c.netTotal > 0.005 || c.itemCount > 0)
      .sort((a, b) => b.netTotal - a.netTotal);
  }

  function sanitizeFolderName(name) {
    return String(name || 'Νέο Έργο')
      .replace(/[<>:"/\\|?*]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80) || 'Νέο Έργο';
  }

  function getProjectYear(project) {
    const raw = (project && project.startDate) ? String(project.startDate).slice(0, 4) : '';
    const yr = Number(raw);
    if (yr >= 2020 && yr <= 2100) return String(yr);
    return String(new Date().getFullYear());
  }

  function getSuggestedProjectFolderPath(project) {
    const root = (state && state.oneDriveRootPath) || DEFAULT_ONEDRIVE_ROOT;
    if (project && project.oneDriveFolderPath) return project.oneDriveFolderPath;
    const yr = getProjectYear(project);
    const label = (project && project.employer && project.name && !project.name.toLowerCase().includes(project.employer.toLowerCase()))
      ? `${project.employer} - ${project.name}`
      : ((project && project.name) || 'Νέο Έργο');
    return `${root.replace(/[\\/]+$/, '')}\\${yr}\\${sanitizeFolderName(label)}`;
  }

  function createEmptyEpimetrisi() {
    return {
      sourceLabel: '',
      vatRate: 0.24,
      includeVat: false,
      notes: '',
      items: [],
      updatedAt: new Date().toISOString()
    };
  }

  function createProject({ name, employer, location, startDate, budget, projectType }) {
    return {
      id: uid('prj'),
      name: (name || 'Νέο Έργο').trim(),
      employer: (employer || '').trim(),
      location: (location || '').trim(),
      startDate: startDate || todayISO(),
      budget: budget !== '' && budget != null && !isNaN(Number(budget)) ? Number(budget) : null,
      projectType: projectType === 'quick_job' ? 'quick_job' : 'standard', // 'standard' | 'quick_job'
      status: 'active', // 'active' | 'completed'
      completedAt: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      history: [],     // { at, field, oldVal, newVal, note }
      subUnits: [],    // { id, label, ownerName, phone, budget, notes }
      diaryDays: {},
      materials: [],   // { id, date, origin: 'edra'|'emporos', description, qty, unit, unitNetPrice, unitGrossPrice, vatRate, catalogCode, catalogDesc, priceMonthYear, priceLocked, priceLockedAt, subUnitId, note }
      materialOrder: { supplierName: '', deliveryNote: '', aneuChecked: false, aneuText: 'Άνευ ...', items: [] },
      epimetrisi: createEmptyEpimetrisi(),
      extraDebts: [],  // Independent extra receivables (NOT counted in project budget/balance; settled -> VB Γρήγορη -> Πρόσθετα έσοδα!)
      socketSheets: null,
      oneDriveFolderPath: '',
      notes: [],
      photos: [],
      plans: [],       // { id, title, fileName, mimeType, hasLocalBlob, onlineUrl, folderRef, subUnitId, notes, date, createdAt }
      ydeRecords: [],  // { id, title, status, supplyNumber, protocolNumber, issueDate, nextCheckDate, subUnitId, checklist, fileName, mimeType, hasLocalBlob, onlineUrl, folderRef, notes, createdAt }
      transactions: [],
      microscope: createEmptyMicroscope()
    };
  }

  function recordHistory(targetObj, field, oldVal, newVal, note) {
    if (!targetObj) return;
    const o = oldVal == null ? '' : String(oldVal);
    const n = newVal == null ? '' : String(newVal);
    if (o === n && !note) return;
    if (!Array.isArray(targetObj.history)) targetObj.history = [];
    targetObj.history.unshift({
      at: new Date().toISOString(),
      field: field || 'Αλλαγή',
      oldVal: o,
      newVal: n,
      note: note || ''
    });
    if (targetObj.history.length > 80) targetObj.history.length = 80;
  }

  function recordGlobalHistory(field, oldVal, newVal, note) {
    if (!state) return;
    if (!Array.isArray(state.changeHistory)) state.changeHistory = [];
    state.changeHistory.unshift({
      at: new Date().toISOString(),
      field: field || 'Σύστημα',
      oldVal: oldVal == null ? '' : String(oldVal),
      newVal: newVal == null ? '' : String(newVal),
      note: note || ''
    });
    if (state.changeHistory.length > 100) state.changeHistory.length = 100;
  }

  function getSubUnitLabel(project, subUnitId) {
    if (!project || !subUnitId) return '';
    const unit = (project.subUnits || []).find((u) => u.id === subUnitId);
    if (!unit) return '';
    return unit.ownerName ? `${unit.label} (${unit.ownerName})` : unit.label;
  }

  function defaultCatalogSeed() {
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
    const sampleProject = createProject({
      name: 'Δείγμα Έργου (Μπορείτε να το επεξεργαστείτε)',
      employer: 'Κος Παπαδόπουλος',
      location: 'Κέντρο',
      startDate: todayISO(),
      budget: 3500
    });

    return {
      version: 1,
      activeProjectId: sampleProject.id,
      activeTab: 'diary', // Always opens on Diary tab
      selectedDate: todayISO(),
      workButtons: DEFAULT_WORK_BUTTONS.slice(),
      helpers: [
        { id: uid('hlp'), name: 'Γιώργος', payType: 'daily', amount: 55, hoursPerDay: 8, phone: '', notes: '' }
      ],
      materialCatalog: defaultCatalogSeed(),
      materialAliases: {},
      oneDriveRootPath: DEFAULT_ONEDRIVE_ROOT,
      showArchivedProjects: false,
      changeHistory: [],
      projects: [sampleProject],
      deletedIds: [],
      deletedAtMap: {},
      syncQueue: []
    };
  }

  function helperDailyCost(helper, factor) {
    const f = factor == null ? 1 : Number(factor);
    const amt = Number(helper.amount) || 0;
    if (helper.payType === 'monthly') {
      return (amt / 25) * f;
    }
    if (helper.payType === 'hourly') {
      const hrs = Number(helper.hoursPerDay) || 8;
      return amt * hrs * f;
    }
    return amt * f; // daily
  }

  function helperPayLabel(helper) {
    const amt = formatMoney(helper.amount);
    if (helper.payType === 'monthly') return `${amt} / μήνα`;
    if (helper.payType === 'hourly') return `${amt} / ώρα`;
    return `${amt} / ημέρα`;
  }

  // Count ALL unfinished tasks/items for the Header Lamp (Λαμπάκι)
  function getProjectPendingCount(project) {
    if (!project) return 0;
    const pendingNotes = (project.notes || []).filter((n) => !n.done).length;
    const pendingPhotos = (project.photos || []).filter((p) => p.isTask && !p.done).length;
    return pendingNotes + pendingPhotos;
  }

  // Count working days logged in diary
  function getProjectWorkDaysCount(project) {
    if (!project || !project.diaryDays) return 0;
    return Object.keys(project.diaryDays).filter((dateKey) => {
      const d = project.diaryDays[dateKey];
      return d && (d.logged || (d.tasks && d.tasks.length > 0) || (d.helpers && d.helpers.length > 0));
    }).length;
  }

  // Financial & Helper calculations
  function computeTxWithholding(tx, precomputedNet) {
    if (!tx || tx.kind !== 'income') return 0;
    if (Number(tx.withholdingAmount) > 0) return Number(tx.withholdingAmount);
    if (tx.withholding3 && tx.vatIncluded) {
      const amt = Number(tx.amount) || 0;
      const rate = Number(tx.vatRate) || 24;
      const net = precomputedNet != null ? precomputedNet : (amt / (1 + rate / 100));
      if (net > 300) return net * 0.03;
    }
    return 0;
  }

  function computeProjectStats(project) {
    const txs = (project.transactions || []).filter((tx) => {
      if (window.SyncBridge) return window.SyncBridge.isVisibleInProject(tx);
      return true;
    });

    let totalIncome = 0;
    let totalIncomeNet = 0;
    let totalIncomeVat = 0;
    let totalWithholding = 0;
    let totalExpenses = 0;
    let pendingVisionBoardCount = 0;

    const expenseByCategory = {
      fuels: 0,
      tools_consumables: 0,
      materials: 0,
      other: 0
    };

    const incomeByMethod = {
      cash: 0,
      bank: 0,
      pos_iris: 0
    };

    txs.forEach((tx) => {
      const amt = Number(tx.amount) || 0;
      if (tx.syncStatus === 'pending_visionboard') {
        pendingVisionBoardCount++;
      }
      if (tx.kind === 'income') {
        totalIncome += amt;
        let netForWh = amt;
        if (tx.vatIncluded) {
          const rate = Number(tx.vatRate) || 24;
          const net = amt / (1 + rate / 100);
          netForWh = net;
          totalIncomeNet += net;
          totalIncomeVat += amt - net;
        } else {
          totalIncomeNet += amt;
        }
        const wh = computeTxWithholding(tx, netForWh);
        totalWithholding += wh;
        const m = tx.paymentMethod || 'cash';
        incomeByMethod[m] = (incomeByMethod[m] || 0) + amt;
      } else {
        totalExpenses += amt;
        const cat = tx.expenseCategory || 'other';
        expenseByCategory[cat] = (expenseByCategory[cat] || 0) + amt;
      }
    });

    // Helper costs from Diary attendance
    const helperStatsMap = {};
    let totalHelperCost = 0;
    Object.keys(project.diaryDays || {}).forEach((dateKey) => {
      const day = project.diaryDays[dateKey];
      (day.helpers || []).forEach((h) => {
        const cost = Number(h.computedCost) || 0;
        totalHelperCost += cost;
        const key = h.helperId || h.helperName;
        if (!helperStatsMap[key]) {
          helperStatsMap[key] = {
            helperId: h.helperId,
            name: h.helperName,
            days: 0,
            totalPaid: 0
          };
        }
        helperStatsMap[key].days += Number(h.factor) || 1;
        helperStatsMap[key].totalPaid += cost;
      });
    });

    const helperStats = Object.values(helperStatsMap).sort((a, b) => b.totalPaid - a.totalPaid);
    const totalAllExpenses = totalExpenses + totalHelperCost;
    const netResult = totalIncome - totalAllExpenses;
    const budget = project.budget != null ? Number(project.budget) : null;
    const remainingFromBudget = budget != null ? budget - totalIncome : null;
    const workDays = getProjectWorkDaysCount(project);

    // Microscope calculations
    const m = Object.assign(createEmptyMicroscope(), project.microscope || {});
    const totalRoundTripKm = (Number(m.distanceKm) || 0) * 2 * workDays;
    const commuteFuelLiters = (totalRoundTripKm / 100) * (Number(m.fuelConsumptionPer100) || 0);
    const commuteFuelCost = commuteFuelLiters * (Number(m.fuelPricePerLiter) || 0);
    const wearPerKm = (Number(m.serviceIntervalKm) || 0) > 0
      ? (Number(m.serviceCost) || 0) / Number(m.serviceIntervalKm)
      : 0;
    const vehicleWearCost = totalRoundTripKm * wearPerKm;
    const totalCoffees = (Number(m.coffeesPerDay) || 0) * workDays;
    const coffeesCost = totalCoffees * (Number(m.coffeePrice) || 0);

    let customExtrasCost = 0;
    (m.customExtras || []).forEach((ex) => {
      const val = Number(ex.amount) || 0;
      customExtrasCost += ex.mode === 'per_day' ? val * workDays : val;
    });

    let materialsEdraNet = 0;
    let materialsEmporosNet = 0;
    let materialsTotalGross = 0;
    (project.materials || []).forEach((mat) => {
      const q = Number(mat.qty) || 0;
      const net = q * (Number(mat.unitNetPrice) || 0);
      const gross = q * (Number(mat.unitGrossPrice) || 0);
      if (mat.origin === 'edra' || mat.origin === 'return_to_edra') materialsEdraNet += net;
      else materialsEmporosNet += net;
      materialsTotalGross += gross;
    });
    const materialsTotalNet = materialsEdraNet + materialsEmporosNet;
    const includeMaterialsInExtreme = m.includeMaterialsInExtreme !== false;
    const materialsPriceMode = m.materialsPriceMode === 'gross' ? 'gross' : 'net';
    const materialsCostBase = materialsPriceMode === 'gross' ? materialsTotalGross : materialsTotalNet;
    // Subtract materials cost from Extreme Profit WITHOUT double-counting manual expenseCategory='materials' transactions
    const materialsCostForExtreme = includeMaterialsInExtreme
      ? Math.max(0, materialsCostBase - (expenseByCategory.materials || 0))
      : 0;
    const materialsByCategory = computeMaterialsByCategory(project);

    const totalMicroscopeHiddenCost = commuteFuelCost + vehicleWearCost + coffeesCost + customExtrasCost;
    const extremeNetProfit = netResult - materialsCostForExtreme - totalMicroscopeHiddenCost;

    // Extra Microscope Analytics (Driving time, Real hourly wage, Materials from Edra %, Coffee/Hidden index)
    const commuteMinutesOneWay = Number(m.commuteMinutesOneWay) || 0;
    const workHoursPerDay = Number(m.workHoursPerDay) || 8;
    const totalDrivingMinutes = commuteMinutesOneWay * 2 * workDays;
    const totalDrivingHours = totalDrivingMinutes / 60;
    const drivingWorkDays = workHoursPerDay > 0 ? totalDrivingHours / workHoursPerDay : 0;
    const totalHoursInvested = (workDays * workHoursPerDay) + totalDrivingHours;
    const realHourlyWage = totalHoursInvested > 0 ? extremeNetProfit / totalHoursInvested : 0;

    const revenueBase = totalIncome > 0 ? totalIncome : (budget && budget > 0 ? budget : 0);
    const materialsVsRevenuePct = revenueBase > 0 ? (materialsTotalNet / revenueBase) * 100 : 0;
    const edraVsRevenuePct = revenueBase > 0 ? (materialsEdraNet / revenueBase) * 100 : 0;
    const profitBeforeHidden = netResult - materialsCostForExtreme;
    const hiddenVsProfitPct = profitBeforeHidden > 0 ? (totalMicroscopeHiddenCost / profitBeforeHidden) * 100 : 0;
    const coffeesAndExtrasPct = profitBeforeHidden > 0 ? ((coffeesCost + customExtrasCost) / profitBeforeHidden) * 100 : 0;

    // Notes & observations counts
    const notesAll = project.notes || [];
    const notesStats = {
      total: notesAll.length,
      done: notesAll.filter((n) => n.done).length,
      pending: notesAll.filter((n) => !n.done).length,
      byType: {
        note: notesAll.filter((n) => n.type === 'note').length,
        reminder: notesAll.filter((n) => n.type === 'reminder').length,
        next_time: notesAll.filter((n) => n.type === 'next_time').length
      },
      photos: (project.photos || []).length
    };

    // Independent Extra Debts breakdown per owner (strictly separate from main project budget & balance!)
    const extraDebtsAll = Array.isArray(project.extraDebts) ? project.extraDebts : [];
    const subUnitIdSet = new Set((project.subUnits || []).map((u) => u && u.id).filter(Boolean));
    const calcExtraFor = (pred) => {
      const matched = extraDebtsAll.filter((d) => d && pred(d));
      const openList = matched.filter((d) => d.status !== 'paid');
      const paidList = matched.filter((d) => d.status === 'paid');
      return {
        openAmount: Math.round(openList.reduce((s, d) => s + (Number(d.amount) || 0), 0) * 100) / 100,
        paidAmount: Math.round(paidList.reduce((s, d) => s + (Number(d.amount) || 0), 0) * 100) / 100,
        openCount: openList.length,
        paidCount: paidList.length
      };
    };
    const masterExtra = calcExtraFor((d) => !d.debtorId || d.debtorId === 'master');
    const customExtraList = extraDebtsAll.filter((d) => d && d.debtorId && d.debtorId !== 'master' && !subUnitIdSet.has(d.debtorId));
    const customExtraByLabel = {};
    customExtraList.forEach((d) => {
      const lbl = String(d.debtorLabel || '👤 Άλλος υπόχρεος').trim();
      if (!customExtraByLabel[lbl]) customExtraByLabel[lbl] = { label: lbl, openAmount: 0, paidAmount: 0, openCount: 0, paidCount: 0 };
      if (d.status === 'paid') {
        customExtraByLabel[lbl].paidAmount = Math.round((customExtraByLabel[lbl].paidAmount + (Number(d.amount) || 0)) * 100) / 100;
        customExtraByLabel[lbl].paidCount++;
      } else {
        customExtraByLabel[lbl].openAmount = Math.round((customExtraByLabel[lbl].openAmount + (Number(d.amount) || 0)) * 100) / 100;
        customExtraByLabel[lbl].openCount++;
      }
    });
    const extraDebtsSummary = {
      totalOpen: Math.round(extraDebtsAll.filter((d) => d && d.status !== 'paid').reduce((s, d) => s + (Number(d.amount) || 0), 0) * 100) / 100,
      totalPaid: Math.round(extraDebtsAll.filter((d) => d && d.status === 'paid').reduce((s, d) => s + (Number(d.amount) || 0), 0) * 100) / 100,
      totalCount: extraDebtsAll.length,
      master: masterExtra,
      customGroups: Object.values(customExtraByLabel)
    };

    // Sub-unit (Ιδιοκτήτες / Τμήματα) financial balances
    const subUnitStats = (project.subUnits || []).map((u) => {
      const unitTxs = txs.filter((tx) => tx.subUnitId === u.id);
      const unitIncome = unitTxs.filter((t) => t.kind === 'income').reduce((a, t) => a + (Number(t.amount) || 0), 0);
      const unitExpenses = unitTxs.filter((t) => t.kind === 'expense').reduce((a, t) => a + (Number(t.amount) || 0), 0);
      const unitBudget = u.budget != null && u.budget !== '' ? Number(u.budget) : null;
      const unitRemaining = unitBudget != null ? unitBudget - unitIncome : null;
      const unitExtra = calcExtraFor((d) => d.debtorId === u.id);
      return {
        id: u.id,
        label: u.label,
        ownerName: u.ownerName || '',
        phone: u.phone || '',
        notes: u.notes || '',
        budget: unitBudget,
        income: unitIncome,
        expenses: unitExpenses,
        remaining: unitRemaining,
        extraOpen: unitExtra.openAmount,
        extraPaid: unitExtra.paidAmount,
        extraOpenCount: unitExtra.openCount
      };
    });

    return {
      visibleTransactions: txs,
      totalIncome,
      totalIncomeNet,
      totalIncomeVat,
      totalWithholding,
      totalIncomeAfterWithholding: totalIncome - totalWithholding,
      totalExpenses,
      totalHelperCost,
      totalAllExpenses,
      netResult,
      budget,
      remainingFromBudget,
      expenseByCategory,
      incomeByMethod,
      helperStats,
      subUnitStats,
      extraDebtsSummary,
      workDays,
      pendingVisionBoardCount,
      microscope: {
        totalRoundTripKm,
        commuteFuelLiters,
        commuteFuelCost,
        wearPerKm,
        vehicleWearCost,
        totalCoffees,
        coffeesCost,
        customExtrasCost,
        totalMicroscopeHiddenCost,
        extremeNetProfit,
        totalDrivingMinutes,
        totalDrivingHours,
        drivingWorkDays,
        totalHoursInvested,
        realHourlyWage,
        materialsEdraNet,
        materialsEmporosNet,
        materialsTotalNet,
        materialsTotalGross,
        materialsCostForExtreme,
        includeMaterialsInExtreme,
        materialsPriceMode,
        materialsByCategory,
        materialsVsRevenuePct,
        edraVsRevenuePct,
        hiddenVsProfitPct,
        coffeesAndExtrasPct
      },
      notesStats
    };
  }

  // Live state container
  let state = null;

  function init() {
    const saved = window.AppStorage.loadState();
    if (saved && Array.isArray(saved.projects) && saved.projects.length > 0) {
      state = saved;
      // Always land on Diary tab & today's date when reopening the app
      state.activeTab = 'diary';
      state.selectedDate = todayISO();
      if (!state.projects.some((p) => p.id === state.activeProjectId)) {
        state.activeProjectId = state.projects[0].id;
      }
      if (!Array.isArray(state.workButtons) || state.workButtons.length === 0) {
        state.workButtons = DEFAULT_WORK_BUTTONS.slice();
      } else if (
        state.workButtons.length === LEGACY_PLACEHOLDER_BUTTONS.length &&
        state.workButtons.every((val, i) => val === LEGACY_PLACEHOLDER_BUTTONS[i])
      ) {
        // Auto-upgrade from initial placeholder buttons to the user's official 14-item list
        state.workButtons = DEFAULT_WORK_BUTTONS.slice();
        persist();
      }
      state.projects.forEach((p) => {
        if (!p.projectType) p.projectType = 'standard';
        if (!p.status) p.status = 'active';
        if (!Array.isArray(p.history)) p.history = [];
        if (!Array.isArray(p.subUnits)) p.subUnits = [];
        if (!Array.isArray(p.materials)) p.materials = [];
        if (!p.materialOrder || typeof p.materialOrder !== 'object') {
          p.materialOrder = { supplierName: '', deliveryNote: '', aneuChecked: false, aneuText: 'Άνευ ...', items: [] };
        }
        if (!p.epimetrisi || typeof p.epimetrisi !== 'object') {
          p.epimetrisi = createEmptyEpimetrisi();
        } else if (!Array.isArray(p.epimetrisi.items)) {
          p.epimetrisi.items = [];
        }
        if (!Array.isArray(p.extraDebts)) p.extraDebts = [];
        if (!Array.isArray(p.plans)) p.plans = [];
        if (!Array.isArray(p.ydeRecords)) p.ydeRecords = [];
      });
      if (!Array.isArray(state.changeHistory)) state.changeHistory = [];
      if (!state.oneDriveRootPath) state.oneDriveRootPath = DEFAULT_ONEDRIVE_ROOT;
      if (typeof state.showArchivedProjects !== 'boolean') state.showArchivedProjects = false;
      if (!state.materialCatalog || !Array.isArray(state.materialCatalog.items) || state.materialCatalog.items.length === 0) {
        state.materialCatalog = defaultCatalogSeed();
      }
      if (!state.materialAliases || typeof state.materialAliases !== 'object') {
        state.materialAliases = {};
      }
      if (!Array.isArray(state.helpers)) state.helpers = [];
      if (!Array.isArray(state.deletedIds)) state.deletedIds = [];
      if (!state.deletedAtMap || typeof state.deletedAtMap !== 'object') state.deletedAtMap = {};
      if (!Array.isArray(state.syncQueue)) state.syncQueue = [];
    } else {
      state = createInitialState();
    }

    // One-time injection / smooth upgrade of real seeded projects & helpers
    if (window.SeedProjects && (Number(state.seedVersion) || 0) < window.SeedProjects.SEED_VERSION) {
      const seeded = window.SeedProjects.buildSeedProjects(createProject, state.materialCatalog, todayISO());
      const hadOnlySample = state.projects.length === 1 &&
        state.projects[0].name.indexOf('Δείγμα Έργου') === 0 &&
        (state.projects[0].materials || []).length === 0 &&
        Object.keys(state.projects[0].diaryDays || {}).length === 0;

      // Ensure the 3 real helpers exist (Θανάσης, Βαγγέλης, Παντελής)
      if (Array.isArray(window.SeedProjects.SEED_HELPERS)) {
        const onlySampleHelper = state.helpers.length === 1 && state.helpers[0].name === 'Γιώργος';
        if (onlySampleHelper) state.helpers = [];
        window.SeedProjects.SEED_HELPERS.forEach((sh) => {
          if (!state.helpers.some((h) => h.id === sh.id || h.name === sh.name)) {
            state.helpers.push(Object.assign({}, sh));
          }
        });
      }

      // Inject missing projects OR smoothly merge diary/notes/subUnits into v1 seeded projects
      seeded.slice().reverse().forEach((sp) => {
        const existing = state.projects.find((p) => p.id === sp.id);
        if (!existing) {
          state.projects.unshift(sp);
        } else {
          if (sp.startDate) existing.startDate = sp.startDate;
          if (sp.employer) existing.employer = sp.employer;
          if (sp.name) existing.name = sp.name;
          if (!existing.diaryDays) existing.diaryDays = {};
          Object.keys(sp.diaryDays || {}).forEach((dk) => {
            if (!existing.diaryDays[dk]) existing.diaryDays[dk] = sp.diaryDays[dk];
          });
          (sp.subUnits || []).forEach((su) => {
            if (!existing.subUnits.some((x) => x.id === su.id)) existing.subUnits.push(su);
          });
          (sp.notes || []).forEach((n) => {
            const exNote = existing.notes.find((x) => x.id === n.id);
            if (!exNote) existing.notes.push(n);
            else if (n.id === 'nt_liam_alex_350' && n.text.length > (exNote.text || '').length) {
              exNote.text = n.text;
            }
          });
        }
      });

      if (hadOnlySample && seeded.length > 0) {
        state.activeProjectId = state.projects[0].id;
      }
      state.seedVersion = window.SeedProjects.SEED_VERSION;
      persist();
    } else if (!saved) {
      persist();
    }
    return state;
  }

  function get() {
    return state;
  }

  function getActiveProject() {
    if (!state) return null;
    return state.projects.find((p) => p.id === state.activeProjectId) || state.projects[0] || null;
  }

  function markDeleted(id, project) {
    if (!state || !id) return;
    if (!Array.isArray(state.deletedIds)) state.deletedIds = [];
    if (!state.deletedIds.includes(id)) state.deletedIds.push(id);
    if (!state.deletedAtMap || typeof state.deletedAtMap !== 'object') state.deletedAtMap = {};
    state.deletedAtMap[id] = Date.now();
    if (project) project.updatedAt = new Date().toISOString();
  }

  function persist() {
    window.AppStorage.saveState(state);
    if (window.TNSync) window.TNSync.markDirty('imerologio');
  }

  return {
    DEFAULT_WORK_BUTTONS,
    DEFAULT_ONEDRIVE_ROOT,
    EXPENSE_CATEGORIES,
    PAYMENT_METHODS,
    PAYMENT_STATUSES,
    uid,
    todayISO,
    formatDateGR,
    formatDatePrettyGR,
    formatMoney,
    escapeHtml,
    sanitizeFolderName,
    getProjectYear,
    getSuggestedProjectFolderPath,
    createProject,
    createEmptyMicroscope,
    createEmptyEpimetrisi,
    getSubUnitLabel,
    recordHistory,
    recordGlobalHistory,
    helperDailyCost,
    helperPayLabel,
    getProjectPendingCount,
    getProjectWorkDaysCount,
    resolveMaterialCategory,
    computeMaterialsByCategory,
    computeTxWithholding,
    computeProjectStats,
    init,
    get,
    getActiveProject,
    markDeleted,
    persist
  };
})();
