/* =========================================================
   Tab: 📐 Επιμέτρηση Εργασιών (Προσφορές, Excel, PDF & Χειροκίνητα)
   - Εισαγωγή από ΝΤ Προσφορές 2026 (αποθηκευμένες & τρέχουσα)
   - Εισαγωγή από εξωτερικό Excel (.xlsx/.csv) με προσαρμοσμένες κατηγορίες/τιμές
   - Εισαγωγή από εξωτερικό PDF (100% Offline decoder + Gemini AI fallback)
   - Inline ποσότητες εκτελεσμένων & τιμών, πρόοδος %, A4 Print, Excel CSV & Cloud Sync
   ========================================================= */

window.RenderEpimetrisi = (function () {
  const S = window.AppState;

  let searchQuery = '';
  let catFilter = 'all';
  let statusFilter = 'all'; // 'all' | 'done' | 'pending' | 'over'

  // Compact lookup of ΝΤ Προσφορές 2026 base 96-item pricelist so saved offers resolve 100% offline!
  const PROSFORES_BASE_CATS = [
    { name: '1. ΥΔΕ, Εργασίες Μπετού & Σωλήνες', items: [
      [1, 'Έκδοση ΥΔΕ - βασικοί έλεγχοι', 'τεμάχιο', 130],
      [92, 'Έκδοση ΥΔΕ - έλεγχος εγκατάστασης (ώρα, ελάχ. 130€)', 'ώρα', 0],
      [2, 'Αίτηση ΔΕΔΔΗΕ/ΥΔΕ/ μέχρι τελική ηλεκτροδότηση', 'τεμάχιο', 180],
      [3, 'Κατασκευή φρεατίων διέλευσης σωλήνων και καλωδίων', 'τεμάχιο', 30],
      [4, 'Τοποθέτηση R50/R63 μπετού με σωλήνα 750Nm σε ξυλότυπο', 'τεμάχιο', 8],
      [5, 'Αγωγός γείωσης - χαλκός 25mm2 (θεμελιακή με ΔΕΔΔΗΕ)', 'μέτρο', 8],
      [6, 'Σωλήνας υπογείων / σκυροδέματος διελεύσεων Φ20 750Nm', 'μέτρο', 1],
      [7, 'Σωλήνας υπογείων / σκυροδέματος διελεύσεων Φ25 450Nm', 'μέτρο', 1.2],
      [8, 'Σωλήνας υπογείων / σκυροδέματος διελεύσεων Φ32 450Nm', 'μέτρο', 1.4],
      [9, 'Σωλήνας υπογείων διελεύσεων Φ40 450Nm', 'μέτρο', 2],
      [10, 'Σωλήνας υπογείων διελεύσεων Φ50 450Nm', 'μέτρο', 3],
      [11, 'Σωλήνας υπογείων διελεύσεων Φ63 450Nm', 'μέτρο', 5],
      [12, 'Σωλήνας υπογείων διελεύσεων Φ110 450Nm', 'μέτρο', 7]
    ]},
    { name: '2. Γείωση', items: [
      [13, 'Κατασκευή γείωσης / συνδέσεων με χαλκό στη θέση μετρητή', 'τεμάχιο', 100],
      [14, 'Προμήθεια-τοποθέτηση ισοδυναμικής μπάρας γείωσης', 'τεμάχιο', 30],
      [15, 'Γείωση εργοταξιακού', 'τεμάχιο', 80],
      [16, 'Θεμελιακή γείωση – εργασία', 'μέτρο', 5],
      [17, 'Θεμελιακή γείωση - προμήθεια και τοποθέτηση', 'μέτρο', 10],
      [18, 'Αγωγός γείωσης (θεμελιακή με μετρητή-πίνακα) – εργασία', 'μέτρο', 3]
    ]},
    { name: '3. Παροχές', items: [
      [19, 'Παροχή Υποπίνακα 3x6', 'μέτρο', 8],
      [20, 'Παροχή Γενική με καλώδιο 3x10 NYY E1VV-R', 'μέτρο', 13],
      [21, 'Παροχή Γενική με καλώδιο 3x10 NYY E1VV-R με σωλήνα', 'μέτρο', 14],
      [22, 'Παροχή καλώδιο 3x10 NYY - εργασία', 'μέτρο', 5],
      [23, 'Παροχή τριφασική με καλώδιο 5x6', 'μέτρο', 10],
      [24, 'Παροχή καλώδιο 5x10 NYY - εργασία', 'μέτρο', 5],
      [25, 'Παροχή με καλώδιο 5x10 NYY E1VV-R', 'μέτρο', 17],
      [26, 'Παροχή Γενική με καλώδιο 5x16 NYY E1VV-R', 'μέτρο', 22]
    ]},
    { name: '4. Πίνακες', items: [
      [27, 'Εργοταξιακός πίνακας στεγανός 3Φ προμήθεια/εγκατάσταση', 'τεμάχιο', 250],
      [28, '1Φ Πίνακας πλήρης 2 σειρών-αντικατάσταση', 'τεμάχιο', 270],
      [29, '1Φ πίνακας πλήρης 2 σειρών με αντικεραυνικό - οικοδομή', 'τεμάχιο', 250],
      [30, '1Φ πίνακας 3 σειρών (μέχρι 10 κυκλώματα) Volta - Hager', 'τεμάχιο', 450],
      [31, '1Φ πίνακας 3 σειρών Volta - υλικό Hager L+N με spd', 'τεμάχιο', 530],
      [32, 'Γενικός Πίνακας Κτιρίου', 'τεμάχιο', 0],
      [33, '3Φ Πίνακας, 3 Σειρών/36 με αντικεραυνικά', 'τεμάχιο', 400],
      [34, '3Φ Πίνακας, αντικεραυνικά - L+N ασφάλειες', 'τεμάχιο', 480],
      [35, '3Φ πίνακας 4 σειρών Volta - υλικό Hager με spd', 'τεμάχιο', 580],
      [36, '3Φ πίνακας 4 σειρών Volta - υλικό Hager L+N με spd', 'τεμάχιο', 700],
      [37, 'Υποπίνακας διανομής - κατασκευή υποδομής για υπόγειο', 'τεμάχιο', 0],
      [38, 'Πίνακας εξωτερικού φωτισμού κήπου', 'τεμάχιο', 0]
    ]},
    { name: '5. Ανεξάρτητες Γραμμές', items: [
      [39, 'Γραμμή ανεξάρτητη 3x1,5 μέχρι 15μ', 'τεμάχιο', 60],
      [40, 'Γραμμή ανεξάρτητη 3x2,5 μέχρι 15 μέτρα', 'τεμάχιο', 75],
      [41, 'Γραμμή ανεξάρτητη 3x4 μέχρι 15 μέτρα', 'τεμάχιο', 90],
      [42, 'Γραμμή ανεξάρτητη 3x6 μέχρι 15 μέτρα (κουζίνα)', 'τεμάχιο', 100],
      [43, 'Γραμμή ανεξάρτητη 5x2,5 μέχρι 15 μέτρα', 'τεμάχιο', 90],
      [44, 'Γραμμή ανεξάρτητη 5x4 μέχρι 15 μέτρα', 'τεμάχιο', 120],
      [45, 'Γραμμή ανεξάρτητη ηλεκτρικής αυλόπορτας 3x1,5 NYY', 'μέτρο', 4],
      [46, 'Γραμμή ανεξάρτητη 3x2,5 (πρίζα) - ανά μέτρο', 'μέτρο', 5],
      [47, 'Γραμμή ανεξάρτητη με καλώδιο 3x4', 'μέτρο', 6],
      [48, 'Γραμμή ανεξάρτητη 3x6', 'μέτρο', 7],
      [49, 'Γραμμή ανεξάρτητη 5x1,5 (εξωτερικός φωτισμός κλπ)', 'μέτρο', 5],
      [50, 'Γραμμή ανεξάρτητη 5x2,5 – ανά μέτρο', 'μέτρο', 6],
      [51, 'Γραμμή ανεξάρτητη με καλώδιο 5x4', 'μέτρο', 8],
      [52, 'Γραμμή ανεξάρτητη τριφασική με καλώδιο 5x10', 'μέτρο', 17]
    ]},
    { name: '6. Σημεία Ρευματοληψίας, Λήψης & Λειτουργίας', items: [
      [53, 'Σημείο ρευματοληψίας συσκευής (απορροφητήρας, κουδούνι κλπ)', 'τεμάχιο', 15],
      [54, 'Σημείο ρευματοληψίας (πρίζα) με καλώδιο 3x1,5', 'τεμάχιο', 35],
      [55, 'Σημείο ρευματοληψίας πολλαπλή πρίζα (2/3 τεμ.) 3x1,5', 'τεμάχιο', 40],
      [56, 'Σημείο ρευματοληψίας (πρίζα) με καλώδιο 3x2,5', 'τεμάχιο', 45],
      [57, 'Σημείο ρευματοληψίας πολλαπλή πρίζα (2/3 τεμ.) 3x2,5', 'τεμάχιο', 50],
      [58, 'Σημείο λήψης απλού φωτιστικού 3x1,5 (έως 3μ)', 'τεμάχιο', 25],
      [59, 'Σημείο λήψης φωτιστικού σποτ οροφής (1ο σποτ)', 'τεμάχιο', 20],
      [60, 'Σημείο επιπλέον σποτ', 'τεμάχιο', 5],
      [61, 'Σημείο λήψης φωτισμού LED / ράγας', 'τεμάχιο', 25],
      [62, 'Σημείο λειτουργίας φωτιστικού (διακόπτης)', 'τεμάχιο', 15],
      [63, 'Σημείο ρευματοληψίας / αναμονή ηλεκτρικού ρολού', 'τεμάχιο', 25],
      [64, 'Σημείο ρευματοληψίας / αναμονή ηλεκτρικής τέντας 5x1,5', 'τεμάχιο', 50],
      [65, 'Τοποθέτηση διακοπτικού υλικού (πρίζες, διακόπτες κλπ)', 'τεμάχιο', 2],
      [93, 'Τοποθέτηση διακοπτικού υλικού δύσκολων περιπτώσεων', 'τεμάχιο', 4]
    ]},
    { name: '7. Τοποθέτηση', items: [
      [66, 'Τοποθέτηση φωτιστικών απλών εσωτερικά', 'τεμάχιο', 10],
      [67, 'Τοποθέτηση φωτιστικών απλών εξωτερικά', 'τεμάχιο', 5],
      [68, 'Τοποθέτηση φωτιστικών σποτ απλής τρύπας', 'τεμάχιο', 4],
      [69, 'Τοποθέτηση φωτιστικών γύψινα χωνευτά / πολλαπλά σποτ', 'τεμάχιο', 10],
      [70, 'Τοποθέτηση φωτιστικών ενδοδαπέδια', 'τεμάχιο', 30],
      [71, 'Τοποθέτηση φωτιστικών σωμάτων κρεμαστών (πολύφωτα/ράγες)', 'τεμάχιο', 25],
      [72, 'Τοποθέτηση ταινίας LED/ράγας (επιφανειακή)', 'μέτρο', 7],
      [73, 'Τοποθέτηση ταινίας LED/ράγας (χωνευτή προφίλ)', 'μέτρο', 15]
    ]},
    { name: '8. Σύνδεση & Αυτονομία / Θέρμανση', items: [
      [74, 'Γραμμή θερμοστάτη (αντλίας θερμότητας) LiYCY', 'μέτρο', 4],
      [75, 'Γραμμή θερμοστάτη 3x1', 'μέτρο', 4],
      [76, 'Σύνδεση αντλίας θερμότητας-χωρίς υλικά', 'τεμάχιο', 100],
      [77, 'Αυτονομία θέρμανσης - προμήθεια & τοποθέτηση', 'τεμάχιο', 70]
    ]},
    { name: '9. Θυροτηλέφωνα, Τηλέφωνα, Δίκτυα, TV & Συναγερμός', items: [
      [78, 'Κεντρική τηλεφωνική γραμμή με καλώδιο UTP cat5-pet', 'τεμάχιο', 50],
      [79, 'Λήψη τηλεφώνου UTP Cat5 (πρίζα)', 'τεμάχιο', 35],
      [80, 'Λήψη δικτύου με καλώδιο UTP Cat5 (πρίζα)', 'τεμάχιο', 35],
      [81, 'Λήψη δικτύου με καλώδιο UTP Cat6 (πρίζα)', 'τεμάχιο', 45],
      [82, 'Λήψη κάμερας με καλώδιο RG59 ή UTP cat5', 'τεμάχιο', 40],
      [83, 'Λήψη τροφοδοσίας κάμερας με καλώδιο εύκαμπτο 2x1,5', 'τεμάχιο', 20],
      [84, 'Λήψη-σημεία συναγερμού (ραντάρ, παγίδα, σειρήνα κλπ)', 'τεμάχιο', 25],
      [85, 'Λήψη TV-SAT (πρίζα) 75Ω ομοαξονικό άσπρο', 'τεμάχιο', 25],
      [86, 'Γραμμή κουδουνιού, κυπρί, έλεγχος κυπρί', 'τεμάχιο', 15],
      [87, 'Λήψη-καλωδίωση θυροτηλεφώνου UTP cat5', 'τεμάχιο', 50],
      [88, 'Εγκατάσταση θυροτηλεφώνου / θυροτηλεόρασης', 'τεμάχιο', 45],
      [89, 'Κεντρική τηλεφωνική γραμμή UTP cat5-pet - μέτρο', 'μέτρο', 4],
      [90, 'Κεντρική γραμμή TV 75Ω - ομοαξονικό προς κεραία', 'μέτρο', 4],
      [91, 'Γραμμή θυροτηλεφώνου UTP cat5-pet (ανά μέτρο)', 'μέτρο', 4],
      [94, 'Αναμονή καρτοδιακόπτη - άνευ καλωδίων', 'τεμάχιο', 20],
      [95, 'Γραμμή επαφής soft close κλιματιστικού 2x1', 'τεμάχιο', 40],
      [96, 'Κατασκευή υποδομής για οπτική ίνα', 'μέτρο', 10]
    ]}
  ];

  function buildProsforesJobMap() {
    const map = {};
    PROSFORES_BASE_CATS.forEach((cat) => {
      cat.items.forEach(([id, desc, unit, price]) => {
        map[String(id)] = { id, code: String(id), category: cat.name, description: desc, unit, unitPrice: price };
      });
    });
    // Merge extra Google Sheet rows & price overrides saved by ΝΤ Προσφορές 2026
    try {
      const extra = JSON.parse(localStorage.getItem('tn_prosfores_2026_extra_sheet_items') || '[]');
      if (Array.isArray(extra)) {
        extra.forEach((ex) => {
          const aa = Number(ex && ex.sheetAA);
          if (!aa) return;
          const id = 10000 + aa;
          map[String(id)] = {
            id,
            code: String(aa),
            category: String(ex.category || '10. Επιπλέον Εργασίες (από Sheet)'),
            description: String(ex.desc || ex.description || `Εργασία #${aa}`),
            unit: String(ex.unit || 'τεμάχιο'),
            unitPrice: Number(ex.price) || 0
          };
        });
      }
      const overrides = JSON.parse(localStorage.getItem('tn_prosfores_2026_price_overrides') || '{}');
      if (overrides && typeof overrides === 'object') {
        Object.keys(overrides).forEach((k) => {
          const ov = overrides[k];
          if (!ov || !map[k]) return;
          if (ov.desc) map[k].description = ov.desc;
          if (ov.unit) map[k].unit = ov.unit;
          if (ov.price != null && !isNaN(Number(ov.price))) map[k].unitPrice = Number(ov.price);
        });
      }
    } catch (_) {}
    return map;
  }

  function loadProsforesOffers() {
    const offers = [];
    const jobMap = buildProsforesJobMap();

    function extractLines(selectedItems, customItems) {
      const lines = [];
      if (selectedItems && typeof selectedItems === 'object') {
        Object.keys(selectedItems).forEach((jobId) => {
          const sel = selectedItems[jobId];
          const qty = Number(sel && sel.qty) || 0;
          if (!(qty > 0)) return;
          const base = jobMap[String(jobId)] || {
            code: String(jobId),
            category: 'Εργασίες Προσφοράς',
            description: `Εργασία Προσφοράς #${jobId}`,
            unit: 'τεμάχιο',
            unitPrice: 0
          };
          const price = (sel && sel.customPrice != null && !isNaN(Number(sel.customPrice)))
            ? Number(sel.customPrice)
            : (Number(base.unitPrice) || 0);
          lines.push({
            code: base.code,
            category: base.category,
            description: base.description,
            unit: base.unit,
            qty,
            unitPrice: price,
            note: ''
          });
        });
      }
      if (Array.isArray(customItems)) {
        customItems.forEach((ci) => {
          const qty = Number(ci && ci.qty) || 0;
          if (!ci || !ci.desc || !(qty > 0)) return;
          lines.push({
            code: '',
            category: 'Επιπλέον Εργασίες Προσφοράς',
            description: String(ci.desc).trim(),
            unit: String(ci.unit || 'τεμάχιο').trim(),
            qty,
            unitPrice: Number(ci.price) || 0,
            note: ''
          });
        });
      }
      return lines;
    }

    // 1. Current active draft in ΝΤ Προσφορές 2026
    try {
      const curSel = JSON.parse(localStorage.getItem('tn_prosfores_2026_items') || '{}');
      const curCustom = JSON.parse(localStorage.getItem('tn_prosfores_2026_custom') || '[]');
      const curMeta = JSON.parse(localStorage.getItem('tn_prosfores_2026_meta') || '{}');
      const curLines = extractLines(curSel, curCustom);
      if (curLines.length > 0) {
        const tot = curLines.reduce((s, l) => s + l.qty * l.unitPrice, 0);
        offers.push({
          id: '__current__',
          label: `⚡ Τρέχουσα Προσφορά${curMeta.clientName ? ' — ' + curMeta.clientName : ''}${curMeta.clientProject ? ' (' + curMeta.clientProject + ')' : ''}`,
          date: curMeta.offerDate || '',
          total: tot,
          lines: curLines
        });
      }
    } catch (_) {}

    // 2. Saved Offer History (tn_prosfores_2026_history — synced across devices!)
    try {
      const hist = JSON.parse(localStorage.getItem('tn_prosfores_2026_history') || '[]');
      if (Array.isArray(hist)) {
        hist.forEach((entry) => {
          const lines = extractLines(entry.selectedItems, entry.customItems);
          if (!lines.length) return;
          const cName = (entry.meta && entry.meta.clientName) || 'Χωρίς πελάτη';
          const cProj = (entry.meta && entry.meta.clientProject) || '';
          const dt = (entry.meta && entry.meta.offerDate) || String(entry.savedAt || '').slice(0, 10);
          offers.push({
            id: entry.id || S.uid('of'),
            label: `${cName}${cProj ? ' — ' + cProj : ''}`,
            date: dt,
            total: Number(entry.total) || lines.reduce((s, l) => s + l.qty * l.unitPrice, 0),
            lines
          });
        });
      }
    } catch (_) {}

    return offers;
  }

  /* ---------------- 100% Offline Pure-JS PDF Text & Table Extractor (+ Optional Synced Gemini AI Fallback) ---------------- */
  function bytesToLatin1(u8) {
    let out = '';
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) {
      out += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return out;
  }

  async function inflatePdfBytes(u8) {
    if (typeof DecompressionStream !== 'undefined') {
      for (const fmt of ['deflate', 'deflate-raw']) {
        try {
          const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream(fmt));
          const ab = await new Response(stream).arrayBuffer();
          if (ab && ab.byteLength > 0) return new Uint8Array(ab);
        } catch (_) {}
      }
    }
    return null;
  }

  function hexToUtf16(hex) {
    let out = '';
    for (let i = 0; i + 3 < hex.length; i += 4) out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
    return out;
  }

  function parseCMap(text) {
    const map = new Map();
    let codeLen = 1;
    const cs = /begincodespacerange([\s\S]*?)endcodespacerange/.exec(text);
    if (cs) {
      const hm = /<([0-9A-Fa-f]+)>/.exec(cs[1]);
      if (hm) codeLen = Math.max(1, Math.floor(hm[1].length / 2));
    }
    let bm;
    const bfcharRe = /beginbfchar([\s\S]*?)endbfchar/g;
    while ((bm = bfcharRe.exec(text)) !== null) {
      const pairRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
      let pm;
      while ((pm = pairRe.exec(bm[1])) !== null) map.set(parseInt(pm[1], 16), hexToUtf16(pm[2]));
    }
    const bfrangeRe = /beginbfrange([\s\S]*?)endbfrange/g;
    while ((bm = bfrangeRe.exec(text)) !== null) {
      const lineRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(?:<([0-9A-Fa-f]+)>|\[([^\]]+)\])/g;
      let lm;
      while ((lm = lineRe.exec(bm[1])) !== null) {
        const a = parseInt(lm[1], 16);
        const b = parseInt(lm[2], 16);
        if (lm[3]) {
          let base = parseInt(lm[3], 16);
          for (let c = a; c <= b; c++) map.set(c, String.fromCharCode(base++));
        } else if (lm[4]) {
          const arr = lm[4].match(/<([0-9A-Fa-f]+)>/g) || [];
          for (let i = 0; i < arr.length && a + i <= b; i++) map.set(a + i, hexToUtf16(arr[i].slice(1, -1)));
        }
      }
    }
    return { codeLen, map };
  }

  function decodeHex(hex, cmap) {
    const clean = hex.replace(/\s+/g, '');
    const step = cmap ? cmap.codeLen * 2 : 2;
    let out = '';
    for (let i = 0; i + step <= clean.length; i += step) {
      const code = parseInt(clean.slice(i, i + step), 16);
      out += (cmap && cmap.map.has(code)) ? cmap.map.get(code) : String.fromCharCode(code);
    }
    return out;
  }

  function decodeLit(str, cmap) {
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      if (str[i] === '\\') {
        const n = str[++i];
        if (n === 'n') bytes.push(10);
        else if (n === 'r') bytes.push(13);
        else if (n === 't') bytes.push(9);
        else if (n >= '0' && n <= '7') {
          let oct = n;
          if (str[i + 1] >= '0' && str[i + 1] <= '7') oct += str[++i];
          if (str[i + 1] >= '0' && str[i + 1] <= '7') oct += str[++i];
          bytes.push(parseInt(oct, 8));
        } else if (n !== undefined) bytes.push(n.charCodeAt(0) & 0xff);
      } else bytes.push(str.charCodeAt(i) & 0xff);
    }
    if (!cmap) return bytes.map((b) => String.fromCharCode(b)).join('');
    let out = '';
    const step = cmap.codeLen;
    for (let i = 0; i + step <= bytes.length; i += step) {
      let code = 0;
      for (let k = 0; k < step; k++) code = (code << 8) | bytes[i + k];
      out += cmap.map.has(code) ? cmap.map.get(code) : String.fromCharCode(code);
    }
    return out;
  }

  async function extractPdfLinesOffline(arrayBuffer) {
    const u8 = new Uint8Array(arrayBuffer);
    const raw = bytesToLatin1(u8);
    const objs = {};
    const objRe = /(\d+)\s+(\d+)\s+obj\b/g;
    let m;
    while ((m = objRe.exec(raw)) !== null) {
      const s = m.index + m[0].length;
      const e = raw.indexOf('endobj', s);
      if (e >= 0) objs[m[1]] = { body: raw.slice(s, e), start: s, end: e };
    }

    async function getStream(id) {
      const o = objs[id];
      if (!o) return null;
      const sm = /stream(\r\n|\n|\r)/.exec(o.body);
      if (!sm) return null;
      const stStart = o.start + sm.index + sm[0].length;
      const endIdx = o.body.indexOf('endstream', sm.index);
      if (endIdx < 0) return null;
      let stEnd = o.start + endIdx;
      while (stEnd > stStart && (u8[stEnd - 1] === 10 || u8[stEnd - 1] === 13)) stEnd--;
      const slice = u8.subarray(stStart, stEnd);
      if (/\/FlateDecode\b/.test(o.body.slice(0, sm.index))) return await inflatePdfBytes(slice);
      return slice;
    }

    const fontCmaps = {};
    for (const [id, o] of Object.entries(objs)) {
      const tu = /\/ToUnicode\s+(\d+)\s+0\s+R/.exec(o.body);
      if (tu) {
        const sb = await getStream(tu[1]);
        if (sb) fontCmaps[id] = parseCMap(bytesToLatin1(sb));
      }
    }
    const aliasMap = {};
    for (const o of Object.values(objs)) {
      const fm = /\/Font\s*<<([\s\S]*?)>>/.exec(o.body);
      if (fm) {
        const refRe = /\/([A-Za-z0-9_+-]+)\s+(\d+)\s+0\s+R/g;
        let rm;
        while ((rm = refRe.exec(fm[1])) !== null) {
          if (fontCmaps[rm[2]]) aliasMap[rm[1]] = fontCmaps[rm[2]];
        }
      }
    }

    const pageGroups = [];
    for (const o of Object.values(objs)) {
      if (!/\/Type\s*\/Page\b/.test(o.body) || /\/Type\s*\/Pages\b/.test(o.body)) continue;
      const single = /\/Contents\s+(\d+)\s+0\s+R/.exec(o.body);
      if (single) pageGroups.push([single[1]]);
      else {
        const arr = /\/Contents\s*\[([^\]]+)\]/.exec(o.body);
        if (arr) {
          const ids = [];
          const r2 = /(\d+)\s+0\s+R/g;
          let rm2;
          while ((rm2 = r2.exec(arr[1])) !== null) ids.push(rm2[1]);
          if (ids.length) pageGroups.push(ids);
        }
      }
    }

    const allRows = [];
    const parseStream = (content) => {
      const items = [];
      let curFont = null;
      let tx = 0;
      let ty = 0;
      const btRe = /BT([\s\S]*?)ET/g;
      let bt;
      while ((bt = btRe.exec(content)) !== null) {
        const blk = bt[1];
        tx = 0; ty = 0;
        const tokRe = /\/([A-Za-z0-9_+-]+)\s+[\d.-]+\s+Tf|([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+Tm|([\d.-]+)\s+([\d.-]+)\s+T[dD]|\[([^\]]*)\]\s*TJ|<([0-9A-Fa-f\s]+)>\s*Tj|\(((?:\\.|[^\\()])*)\)\s*Tj/g;
        let tk;
        while ((tk = tokRe.exec(blk)) !== null) {
          if (tk[1]) curFont = aliasMap[tk[1]] || null;
          else if (tk[6] !== undefined) { tx = parseFloat(tk[6]); ty = parseFloat(tk[7]); }
          else if (tk[8] !== undefined) { tx += parseFloat(tk[8]); ty += parseFloat(tk[9]); }
          else if (tk[10] !== undefined) {
            let s = '';
            const arrRe = /<([0-9A-Fa-f\s]+)>|\(((?:\\.|[^\\()])*)\)/g;
            let am;
            while ((am = arrRe.exec(tk[10])) !== null) {
              if (am[1]) s += decodeHex(am[1], curFont);
              else if (am[2] !== undefined) s += decodeLit(am[2], curFont);
            }
            if (s.trim()) items.push({ x: tx, y: ty, text: s });
          } else if (tk[11]) {
            const s = decodeHex(tk[11], curFont);
            if (s.trim()) items.push({ x: tx, y: ty, text: s });
          } else if (tk[12] !== undefined) {
            const s = decodeLit(tk[12], curFont);
            if (s.trim()) items.push({ x: tx, y: ty, text: s });
          }
        }
      }
      const rows = [];
      items.forEach((it) => {
        let r = rows.find((x) => Math.abs(x.y - it.y) <= 3.5);
        if (!r) { r = { y: it.y, items: [] }; rows.push(r); }
        r.items.push(it);
      });
      rows.forEach((r) => r.items.sort((a, b) => a.x - b.x));
      // Standard PDFs have larger Y at top; Chrome/Skia flipped PDFs have smaller Y at top.
      // Sort descending if first row near top has large Y (>400), else ascending.
      const maxY = rows.reduce((mx, r) => Math.max(mx, r.y), 0);
      const hasTopLow = rows.some((r) => r.y < 140 && r.items.map((x) => x.text).join('').match(/προσφορ|επιμετρ|περιγραφ|πελατ|ημερομην/i));
      rows.sort((a, b) => (maxY > 400 && !hasTopLow) ? (b.y - a.y) : (a.y - b.y));
      return rows.map((r) => r.items.map((x) => x.text).join(' ').replace(/\s+/g, ' ').trim()).filter(Boolean);
    };

    for (const grp of pageGroups) {
      let comb = '';
      for (const id of grp) {
        const sb = await getStream(id);
        if (sb) comb += '\n' + bytesToLatin1(sb);
      }
      if (comb) allRows.push(...parseStream(comb));
    }
    return allRows;
  }

  function parseGrNum(str) {
    const clean = String(str || '').replace(/[€\s]/g, '');
    if (!clean) return NaN;
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(clean)) return Number(clean.replace(/\./g, '').replace(',', '.'));
    if (clean.includes(',') && !clean.includes('.')) return Number(clean.replace(',', '.'));
    return Number(clean.replace(',', '.'));
  }

  function parseEpimetrisiLinesFromPdfText(lines) {
    const items = [];
    const norm = (s) => (window.MaterialCatalog ? window.MaterialCatalog.normalizeText(s) : String(s || '').toLowerCase());
    const stopRe = /(?:γενικο|τελικο|μερικο)?\s*(?:υπο)?συνολ|καθαρη\s*αξια|φ\.?π\.?α|πληρωτεο|iban|α\.?φ\.?μ|τηλ\./i;
    const headerSkipRe = /^(?:α\/α|κωδικ|περιγραφ|εργασι|μοναδ|ποσοτητ|τιμη)/i;
    const unitPattern = '(τεμ(?:αχ(?:ιο|ια)?)?\\.?|μετρ(?:ο|α)?\\.?|μ\\.?|ωρ(?:α|ες)\\.?|σετ|τμχ|m2|m²|κατ\'?\\s*αποκοπη)';
    const lineRe = new RegExp(`^(?:(\\d{1,4})[.)\\s]+)?(.+?)\\s+${unitPattern}\\s+(\\d+(?:[.,]\\d+)?)\\s+(\\d{1,3}(?:\\.\\d{3})*(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)\\s*€?(?:\\s+(\\d{1,3}(?:\\.\\d{3})*(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)\\s*€?)?$`, 'i');
    const altRe = new RegExp(`^(?:(\\d{1,4})[.)\\s]+)?(.+?)\\s+(\\d+(?:[.,]\\d+)?)\\s+${unitPattern}\\s+(\\d{1,3}(?:\\.\\d{3})*(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)\\s*€?(?:\\s+(\\d{1,3}(?:\\.\\d{3})*(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)\\s*€?)?$`, 'i');
    let curCat = 'Εργασίες Επιμέτρησης (PDF)';

    lines.forEach((rawLine) => {
      const line = String(rawLine || '').trim();
      if (line.length < 4) return;
      const n = norm(line);
      if (stopRe.test(n) || headerSkipRe.test(n)) return;

      // Category header like "1. ΥΔΕ, Εργασίες Μπετού & Σωλήνες"
      if (/^\d{1,2}\.\s+[Α-ΩA-Z]/.test(line) && !/\d+[.,]\d{2}\s*€?$/.test(line) && line.length <= 85) {
        curCat = line;
        return;
      }

      let m = lineRe.exec(line);
      if (m) {
        const qty = parseGrNum(m[4]);
        const price = parseGrNum(m[5]);
        if (m[2] && m[2].trim().length >= 3 && qty > 0) {
          items.push({
            code: m[1] || '',
            category: curCat,
            description: m[2].trim(),
            unit: m[3].trim(),
            plannedQty: 0,
            executedQty: qty,
            unitPrice: isNaN(price) ? 0 : price,
            note: ''
          });
        }
        return;
      }

      m = altRe.exec(line);
      if (m) {
        const qty = parseGrNum(m[3]);
        const price = parseGrNum(m[5]);
        if (m[2] && m[2].trim().length >= 3 && qty > 0) {
          items.push({
            code: m[1] || '',
            category: curCat,
            description: m[2].trim(),
            unit: m[4].trim(),
            plannedQty: 0,
            executedQty: qty,
            unitPrice: isNaN(price) ? 0 : price,
            note: ''
          });
        }
      }
    });

    return items;
  }

  function getSyncedGeminiApiKey() {
    try {
      const ap = JSON.parse(localStorage.getItem('tn_apothiki_state_v1') || 'null');
      return {
        key: String((ap && ap.settings && ap.settings.geminiApiKey) || '').trim(),
        model: String((ap && ap.settings && ap.settings.geminiModel) || '').trim()
      };
    } catch (_) {
      return { key: '', model: '' };
    }
  }

  async function parseEpimetrisiPdfWithGemini(file, apiKey, preferredModel) {
    const ab = await file.arrayBuffer();
    const u8 = new Uint8Array(ab);
    let bin = '';
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    const base64 = btoa(bin);

    const prompt =
      'Είσαι βοηθός ηλεκτρολόγου μηχανικού. Διαβάζεις ελληνικό PDF Επιμέτρησης ή Προσφοράς Ηλεκτρολογικών Εργασιών.\n' +
      'Εξήγαγε ΟΛΕΣ τις γραμμές εργασιών (αγνόησε σύνολα, ΦΠΑ, στοιχεία πελάτη).\n' +
      'Επίστρεψε ΜΟΝΟ καθαρό JSON array:\n' +
      '[{"code":"Α/Α ή κενό","category":"κατηγορία εργασίας","description":"περιγραφή εργασίας","unit":"τεμάχιο ή μέτρο","plannedQty":0,"executedQty":10,"unitPrice":0}]';

    const models = [preferredModel, 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3-flash-preview', 'gemini-flash-latest', 'gemini-2.5-flash'].filter(Boolean);
    for (const model of models) {
      const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: 'application/pdf', data: base64 } }] }],
          generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
        })
      });
      if (!resp.ok) continue;
      const data = await resp.json();
      const txt = ((data.candidates && data.candidates[0] && data.candidates[0].content && data.candidates[0].content.parts) || [])
        .map((p) => p.text || '').join('\n').trim();
      const cleaned = txt.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
      const arrM = cleaned.match(/\[[\s\S]*\]/);
      const parsed = JSON.parse(arrM ? arrM[0] : cleaned);
      if (Array.isArray(parsed)) {
        return parsed.filter((x) => x && x.description).map((x) => ({
          code: String(x.code || '').trim(),
          category: String(x.category || 'Εργασίες Επιμέτρησης (PDF)').trim(),
          description: String(x.description || '').trim(),
          unit: String(x.unit || 'τεμ.').trim(),
          plannedQty: Math.max(0, Number(x.plannedQty) || 0),
          executedQty: Math.max(0, Number(x.executedQty) || 0),
          unitPrice: Math.max(0, Number(x.unitPrice) || 0),
          note: ''
        }));
      }
    }
    return [];
  }

  /* ---------------- Helpers ---------------- */
  function ensureEpimetrisi(project) {
    if (!project.epimetrisi || typeof project.epimetrisi !== 'object') {
      project.epimetrisi = S.createEmptyEpimetrisi ? S.createEmptyEpimetrisi() : {
        sourceLabel: '', vatRate: 0.24, includeVat: false, notes: '', items: [], updatedAt: new Date().toISOString()
      };
    }
    if (!Array.isArray(project.epimetrisi.items)) project.epimetrisi.items = [];
    return project.epimetrisi;
  }

  function touchEpimetrisi(project) {
    const ep = ensureEpimetrisi(project);
    const now = new Date().toISOString();
    ep.updatedAt = now;
    project.updatedAt = now;
    S.persist();
  }

  function fmtQty(v) {
    const n = Number(v) || 0;
    return Number.isInteger(n) ? String(n) : n.toLocaleString('el-GR', { maximumFractionDigits: 2 });
  }

  function computeTotals(ep) {
    const items = (ep && ep.items) || [];
    let plannedVal = 0;
    let executedVal = 0;
    let executedCount = 0;
    let plannedCount = 0;
    items.forEach((it) => {
      const p = Number(it.plannedQty) || 0;
      const e = Number(it.executedQty) || 0;
      const pr = Number(it.unitPrice) || 0;
      plannedVal += p * pr;
      executedVal += e * pr;
      if (e > 0) executedCount++;
      if (p > 0) plannedCount++;
    });
    const pct = plannedVal > 0
      ? Math.round((executedVal / plannedVal) * 100)
      : (items.length > 0 ? Math.round((executedCount / items.length) * 100) : 0);
    const vatRate = (ep && ep.includeVat) ? (Number(ep.vatRate) || 0.24) : 0;
    return {
      totalRows: items.length,
      executedCount,
      plannedCount,
      plannedVal,
      executedVal,
      executedGross: executedVal * (1 + vatRate),
      plannedGross: plannedVal * (1 + vatRate),
      pct
    };
  }

  function applyImportedRows(project, rows, opts) {
    const ep = ensureEpimetrisi(project);
    const targetCol = (opts && opts.targetCol) || 'executed'; // 'executed' | 'planned' | 'both'
    const mode = (opts && opts.mode) || 'merge'; // 'merge' | 'replace'
    const source = (opts && opts.source) || 'excel';
    const sourceLabel = (opts && opts.sourceLabel) || '';
    const now = new Date().toISOString();

    if (mode === 'replace') {
      ep.items.forEach((old) => { if (old && old.id) S.markDeleted(old.id, project); });
      ep.items = [];
    }

    const norm = (s) => (window.MaterialCatalog ? window.MaterialCatalog.normalizeText(s) : String(s || '').trim().toLowerCase());
    let added = 0;
    let updated = 0;

    rows.forEach((r) => {
      const desc = String(r.description || '').trim();
      if (!desc) return;
      const qVal = Number(r.qty != null ? r.qty : (r.executedQty > 0 ? r.executedQty : r.plannedQty)) || 0;
      const pQty = targetCol === 'planned' ? qVal : (targetCol === 'both' ? (Number(r.plannedQty) || qVal) : (Number(r.plannedQty) || 0));
      const eQty = targetCol === 'executed' ? qVal : (targetCol === 'both' ? (Number(r.executedQty) || qVal) : (Number(r.executedQty) || 0));
      const uPrice = Number(r.unitPrice) || 0;

      const existing = mode === 'merge'
        ? ep.items.find((x) => norm(x.description) === norm(desc))
        : null;

      if (existing) {
        if (targetCol === 'planned') existing.plannedQty = pQty;
        else if (targetCol === 'executed') existing.executedQty = eQty;
        else { existing.plannedQty = pQty; existing.executedQty = eQty; }
        if (uPrice > 0) existing.unitPrice = uPrice;
        if (r.category && !existing.category) existing.category = r.category;
        existing.updatedAt = now;
        updated++;
      } else {
        ep.items.push({
          id: S.uid('ep'),
          code: String(r.code || '').trim(),
          category: String(r.category || 'Γενικές Εργασίες').trim(),
          description: desc,
          unit: String(r.unit || 'τεμ.').trim(),
          plannedQty: pQty,
          executedQty: eQty,
          unitPrice: uPrice,
          source,
          note: String(r.note || '').trim(),
          updatedAt: now
        });
        added++;
      }
    });

    if (sourceLabel) ep.sourceLabel = sourceLabel;
    touchEpimetrisi(project);
    return { added, updated };
  }

  /* ---------------- Modals (Prosfores Picker, File Preview, Manual Add/Edit) ---------------- */
  function openProsforesImportModal(project) {
    const offers = loadProsforesOffers();
    window.AppModals.openModal(`
      <div class="modal-header">
        <h2>📋 Εισαγωγή από ΝΤ Προσφορές 2026</h2>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>
      ${offers.length === 0 ? `
        <div class="empty-state">
          Δεν βρέθηκαν αποθηκευμένες προσφορές στο <strong>ΝΤ Προσφορές 2026</strong>.<br/>
          <span style="font-size:0.8rem;">Ανοίξτε το ΝΤ Προσφορές, αποθηκεύστε μια προσφορά (ή κάντε Cloud Sync) και επιστρέψτε εδώ!</span>
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline" data-close-modal>Κλείσιμο</button>
        </div>
      ` : `
        <form id="ep-pros-form">
          <div class="form-row">
            <label class="form-label" for="ep-pros-sel">Επιλέξτε Προσφορά (${offers.length} διαθέσιμες):</label>
            <select id="ep-pros-sel" class="form-select">
              ${offers.map((of, i) => `
                <option value="${i}">${S.escapeHtml(of.label)} ${of.date ? '(' + S.escapeHtml(of.date) + ')' : ''} — ${of.lines.length} εργασίες (${S.formatMoney(of.total)})</option>
              `).join('')}
            </select>
          </div>
          <div class="form-grid-2">
            <div class="form-row">
              <label class="form-label" for="ep-pros-target">Πού να μπουν οι ποσότητες;</label>
              <select id="ep-pros-target" class="form-select">
                <option value="planned">📋 Ως Προσφοράς / Προϋπολογισμού (Εκτελ. = 0)</option>
                <option value="executed">✅ Απευθείας ως Εκτελεσμένες</option>
                <option value="both">📋+✅ Και Προσφοράς &amp; Εκτελεσμένες</option>
              </select>
            </div>
            <div class="form-row">
              <label class="form-label" for="ep-pros-mode">Τρόπος Εισαγωγής</label>
              <select id="ep-pros-mode" class="form-select">
                <option value="merge">➕ Προσθήκη / Ενημέρωση υπαρχόντων</option>
                <option value="replace">🔄 Αντικατάσταση όλης της επιμέτρησης</option>
              </select>
            </div>
          </div>
          <div id="ep-pros-preview" style="max-height:220px; overflow-y:auto; border:1px solid var(--border); border-radius:9px; padding:8px; background:var(--surface-alt); font-size:0.78rem; margin-bottom:10px;"></div>
          <div class="modal-footer">
            <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
            <button type="submit" class="btn btn-primary">📥 Εισαγωγή Εργασιών</button>
          </div>
        </form>
      `}
    `, (dialog) => {
      if (!offers.length) return;
      const sel = dialog.querySelector('#ep-pros-sel');
      const prev = dialog.querySelector('#ep-pros-preview');
      function renderPrev() {
        const of = offers[Number(sel.value)] || offers[0];
        prev.innerHTML = `<div style="font-weight:700; margin-bottom:5px;">Προεπισκόπηση (${of.lines.length} εργασίες):</div>` +
          of.lines.slice(0, 30).map((l) => `
            <div style="display:flex; justify-content:space-between; gap:8px; padding:2px 0; border-bottom:1px dashed var(--border);">
              <span>${S.escapeHtml(l.description)}</span>
              <span style="white-space:nowrap; font-weight:700;">${fmtQty(l.qty)} ${S.escapeHtml(l.unit)} × ${S.formatMoney(l.unitPrice)}</span>
            </div>
          `).join('') + (of.lines.length > 30 ? `<div style="color:var(--ink-muted); margin-top:4px;">… και άλλες ${of.lines.length - 30} γραμμές</div>` : '');
      }
      sel.addEventListener('change', renderPrev);
      renderPrev();

      dialog.querySelector('#ep-pros-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const of = offers[Number(sel.value)] || offers[0];
        const targetCol = dialog.querySelector('#ep-pros-target').value;
        const mode = dialog.querySelector('#ep-pros-mode').value;
        const res = applyImportedRows(project, of.lines, {
          targetCol,
          mode,
          source: 'prosfores',
          sourceLabel: `Προσφορά: ${of.label}`
        });
        window.AppModals.closeModal();
        window.App.render();
        window.App.toast(`Εισήχθησαν ${res.added} νέες & ενημερώθηκαν ${res.updated} εργασίες από Προσφορές!`);
      });
    });
  }

  function openImportPreviewModal(project, parsedRows, fileName, sourceType) {
    window.AppModals.openModal(`
      <div class="modal-header">
        <div>
          <h2>${sourceType === 'pdf' ? '📄 Εισαγωγή Επιμέτρησης από PDF' : '📊 Εισαγωγή Επιμέτρησης από Excel'}</h2>
          <div style="font-size:0.78rem; color:var(--ink-muted);">${S.escapeHtml(fileName)} • Εντοπίστηκαν <strong>${parsedRows.length}</strong> εργασίες</div>
        </div>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>
      <form id="ep-file-form">
        <div class="form-grid-2">
          <div class="form-row">
            <label class="form-label" for="ep-file-target">Πού να μπουν οι ποσότητες του αρχείου;</label>
            <select id="ep-file-target" class="form-select">
              <option value="executed">✅ Ως Εκτελεσμένες Εργασίες (Επιμέτρηση)</option>
              <option value="planned">📋 Ως Ποσότητες Προσφοράς / Προϋπολογισμού</option>
              <option value="both">📋+✅ Διατήρηση &amp; των δύο (αν υπάρχουν στο αρχείο)</option>
            </select>
          </div>
          <div class="form-row">
            <label class="form-label" for="ep-file-mode">Τρόπος Εισαγωγής</label>
            <select id="ep-file-mode" class="form-select">
              <option value="merge">➕ Προσθήκη / Ενημέρωση υπαρχόντων</option>
              <option value="replace">🔄 Αντικατάσταση όλης της επιμέτρησης</option>
            </select>
          </div>
        </div>
        <div style="max-height:260px; overflow-y:auto; border:1px solid var(--border); border-radius:9px; padding:8px; background:var(--surface-alt); font-size:0.78rem; margin-bottom:10px;">
          ${parsedRows.slice(0, 40).map((r) => `
            <div style="display:flex; justify-content:space-between; gap:8px; padding:3px 0; border-bottom:1px dashed var(--border);">
              <div>
                <strong>${S.escapeHtml(r.description)}</strong>
                <div style="font-size:0.7rem; color:var(--ink-muted);">${S.escapeHtml(r.category || '')}</div>
              </div>
              <span style="white-space:nowrap; font-weight:700;">${fmtQty(r.executedQty || r.plannedQty)} ${S.escapeHtml(r.unit)}${r.unitPrice > 0 ? ' × ' + S.formatMoney(r.unitPrice) : ''}</span>
            </div>
          `).join('')}
          ${parsedRows.length > 40 ? `<div style="color:var(--ink-muted); margin-top:4px;">… και άλλες ${parsedRows.length - 40} εργασίες</div>` : ''}
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
          <button type="submit" class="btn btn-emerald">✓ Εισαγωγή (${parsedRows.length} εργασίες)</button>
        </div>
      </form>
    `, (dialog) => {
      dialog.querySelector('#ep-file-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const targetCol = dialog.querySelector('#ep-file-target').value;
        const mode = dialog.querySelector('#ep-file-mode').value;
        const res = applyImportedRows(project, parsedRows, {
          targetCol,
          mode,
          source: sourceType,
          sourceLabel: `${sourceType === 'pdf' ? 'PDF' : 'Excel'}: ${fileName}`
        });
        window.AppModals.closeModal();
        window.App.render();
        window.App.toast(`Εισήχθησαν ${res.added} νέες & ενημερώθηκαν ${res.updated} εργασίες!`);
      });
    });
  }

  function openTaskModal(project, existingItem) {
    const ep = ensureEpimetrisi(project);
    const jobMap = buildProsforesJobMap();
    const allCatalog = Object.values(jobMap);
    const existingCats = Array.from(new Set([
      ...PROSFORES_BASE_CATS.map((c) => c.name),
      ...ep.items.map((x) => x.category).filter(Boolean),
      'Επιπλέον / Εκτός Προσφοράς'
    ]));
    const it = existingItem || { code: '', category: existingCats[0], description: '', unit: 'τεμάχιο', plannedQty: 0, executedQty: 1, unitPrice: 0, note: '' };

    window.AppModals.openModal(`
      <div class="modal-header">
        <h2>${existingItem ? '✎ Επεξεργασία Εργασίας Επιμέτρησης' : '➕ Προσθήκη Εργασίας στην Επιμέτρηση'}</h2>
        <button type="button" class="btn btn-outline btn-xs" data-close-modal>✕</button>
      </div>
      <form id="ep-task-form">
        <div class="form-row">
          <label class="form-label" for="ep-t-desc">Περιγραφή Εργασίας * (ελεύθερη ή επιλογή από τιμοκατάλογο Προσφορών)</label>
          <input id="ep-t-desc" class="form-input" list="ep-pros-datalist" required value="${S.escapeHtml(it.description)}" placeholder="π.χ. Σημείο ρευματοληψίας (πρίζα) 3x1,5 ή προσαρμοσμένη εργασία..." />
          <datalist id="ep-pros-datalist">
            ${allCatalog.map((c) => `<option value="${S.escapeHtml(c.description)}"></option>`).join('')}
          </datalist>
        </div>
        <div class="form-grid-2">
          <div class="form-row">
            <label class="form-label" for="ep-t-cat">Κατηγορία</label>
            <input id="ep-t-cat" class="form-input" list="ep-cat-datalist" value="${S.escapeHtml(it.category || '')}" placeholder="Κατηγορία εργασίας" />
            <datalist id="ep-cat-datalist">
              ${existingCats.map((c) => `<option value="${S.escapeHtml(c)}"></option>`).join('')}
            </datalist>
          </div>
          <div style="display:grid; grid-template-columns: 1fr 1fr; gap:8px;">
            <div class="form-row">
              <label class="form-label" for="ep-t-code">Κωδ. / Α/Α</label>
              <input id="ep-t-code" class="form-input" value="${S.escapeHtml(it.code || '')}" placeholder="προαιρ." />
            </div>
            <div class="form-row">
              <label class="form-label" for="ep-t-unit">Μονάδα</label>
              <input id="ep-t-unit" class="form-input" value="${S.escapeHtml(it.unit || 'τεμάχιο')}" />
            </div>
          </div>
        </div>
        <div class="form-grid-3" style="display:grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap:8px;">
          <div class="form-row">
            <label class="form-label" for="ep-t-plan">Ποσ. Προσφοράς</label>
            <input id="ep-t-plan" type="number" step="0.01" min="0" class="form-input" value="${Number(it.plannedQty) || 0}" />
          </div>
          <div class="form-row">
            <label class="form-label" for="ep-t-exec">Εκτελεσμένη *</label>
            <input id="ep-t-exec" type="number" step="0.01" min="0" class="form-input" style="font-weight:800;" value="${Number(it.executedQty) || 0}" />
          </div>
          <div class="form-row">
            <label class="form-label" for="ep-t-price">Τιμή Μον. (€)</label>
            <input id="ep-t-price" type="number" step="0.01" min="0" class="form-input" value="${Number(it.unitPrice) || 0}" />
          </div>
        </div>
        <div class="form-row">
          <label class="form-label" for="ep-t-note">Σημείωση (προαιρ.)</label>
          <input id="ep-t-note" class="form-input" value="${S.escapeHtml(it.note || '')}" placeholder="π.χ. Α' όροφος, επιπλέον απαίτηση πελάτη..." />
        </div>
        <div class="modal-footer">
          <button type="button" class="btn btn-outline" data-close-modal>Ακύρωση</button>
          <button type="submit" class="btn btn-primary">💾 Αποθήκευση</button>
        </div>
      </form>
    `, (dialog) => {
      const descEl = dialog.querySelector('#ep-t-desc');
      const catEl = dialog.querySelector('#ep-t-cat');
      const codeEl = dialog.querySelector('#ep-t-code');
      const unitEl = dialog.querySelector('#ep-t-unit');
      const priceEl = dialog.querySelector('#ep-t-price');

      // Auto-fill category/unit/price if user picks an item from the Prosfores catalog datalist
      descEl.addEventListener('change', () => {
        const val = descEl.value.trim();
        const hit = allCatalog.find((c) => c.description === val);
        if (hit && !existingItem) {
          catEl.value = hit.category;
          codeEl.value = hit.code;
          unitEl.value = hit.unit;
          if (hit.unitPrice > 0) priceEl.value = hit.unitPrice;
        }
      });

      dialog.querySelector('#ep-task-form').addEventListener('submit', (e) => {
        e.preventDefault();
        const desc = descEl.value.trim();
        if (!desc) return;
        const now = new Date().toISOString();
        const payload = {
          code: codeEl.value.trim(),
          category: catEl.value.trim() || 'Γενικές Εργασίες',
          description: desc,
          unit: unitEl.value.trim() || 'τεμάχιο',
          plannedQty: Math.max(0, Number(dialog.querySelector('#ep-t-plan').value) || 0),
          executedQty: Math.max(0, Number(dialog.querySelector('#ep-t-exec').value) || 0),
          unitPrice: Math.max(0, Number(priceEl.value) || 0),
          note: dialog.querySelector('#ep-t-note').value.trim(),
          updatedAt: now
        };
        if (existingItem) {
          Object.assign(existingItem, payload);
        } else {
          ep.items.push(Object.assign({ id: S.uid('ep'), source: 'manual' }, payload));
        }
        touchEpimetrisi(project);
        window.AppModals.closeModal();
        window.App.render();
        window.App.toast(existingItem ? 'Η εργασία ενημερώθηκε!' : 'Η εργασία προστέθηκε στην επιμέτρηση!');
      });
    });
  }

  /* ---------------- Print A4 & CSV Export ---------------- */
  function printEpimetrisi(project) {
    const ep = ensureEpimetrisi(project);
    const tots = computeTotals(ep);
    const sheet = document.getElementById('print-sheet');
    if (!sheet) return;

    const executedOnly = ep.items.filter((x) => (Number(x.executedQty) || 0) > 0 || (Number(x.plannedQty) || 0) > 0);
    sheet.innerHTML = `
      <div class="print-header">
        <div>
          <h1>ΕΠΙΜΕΤΡΗΣΗ ΕΚΤΕΛΕΣΜΕΝΩΝ ΕΡΓΑΣΙΩΝ</h1>
          <div class="print-meta">
            Έργο: <strong>${S.escapeHtml(project.name)}</strong>${project.employer ? ' • Εργοδότης: ' + S.escapeHtml(project.employer) : ''}${project.location ? ' • ' + S.escapeHtml(project.location) : ''}<br/>
            Ημερομηνία: ${S.formatDateGR(S.todayISO())}${ep.sourceLabel ? ' • Πηγή: ' + S.escapeHtml(ep.sourceLabel) : ''} • Νεκτάριος Τομπούδης
          </div>
        </div>
      </div>
      ${executedOnly.length === 0 ? '<p>Δεν υπάρχουν καταγεγραμμένες εργασίες επιμέτρησης.</p>' : `
        <table class="print-table">
          <thead>
            <tr>
              <th style="width:40px;">Α/Α</th>
              <th>Περιγραφή Εργασίας</th>
              <th style="width:60px;">Μ.Μ.</th>
              <th class="num" style="width:68px;">Προσφ.</th>
              <th class="num" style="width:74px;">Εκτελ.</th>
              <th class="num" style="width:76px;">Τ.Μ. (€)</th>
              <th class="num" style="width:86px;">Σύνολο (€)</th>
            </tr>
          </thead>
          <tbody>
            ${executedOnly.map((it, idx) => {
              const lineTot = (Number(it.executedQty) || 0) * (Number(it.unitPrice) || 0);
              return `
                <tr>
                  <td>${S.escapeHtml(it.code || String(idx + 1))}</td>
                  <td>
                    <strong>${S.escapeHtml(it.description)}</strong>
                    ${it.category ? `<div style="font-size:8pt; color:#555;">${S.escapeHtml(it.category)}</div>` : ''}
                    ${it.note ? `<div style="font-size:8pt; font-style:italic; color:#555;">${S.escapeHtml(it.note)}</div>` : ''}
                  </td>
                  <td>${S.escapeHtml(it.unit || '')}</td>
                  <td class="num">${fmtQty(it.plannedQty)}</td>
                  <td class="num"><strong>${fmtQty(it.executedQty)}</strong></td>
                  <td class="num">${S.formatMoney(it.unitPrice)}</td>
                  <td class="num"><strong>${S.formatMoney(lineTot)}</strong></td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      `}
      <div class="print-footer" style="margin-top:14px; display:flex; justify-content:space-between; border-top:2px solid #0f172a; padding-top:8px; font-weight:700;">
        <span>Σύνολο Εργασιών: ${tots.executedCount} εκτελεσμένες (από ${tots.totalRows})</span>
        <span>
          Καθαρό Σύνολο: ${S.formatMoney(tots.executedVal)}
          ${ep.includeVat ? ` • +ΦΠΑ 24%: ${S.formatMoney(tots.executedGross - tots.executedVal)} • ΤΕΛΙΚΟ: ${S.formatMoney(tots.executedGross)}` : ' (πλέον ΦΠΑ)'}
        </span>
      </div>
    `;
    sheet.setAttribute('aria-hidden', 'false');
    setTimeout(() => {
      window.print();
      sheet.setAttribute('aria-hidden', 'true');
    }, 80);
  }

  function exportEpimetrisiCsv(project) {
    const ep = ensureEpimetrisi(project);
    const rows = [
      ['Α/Α', 'Κατηγορία', 'Περιγραφή Εργασίας', 'Μ.Μ.', 'Ποσότητα Προσφοράς', 'Εκτελεσμένη Ποσότητα', 'Τιμή Μονάδας (€)', 'Σύνολο Προσφοράς (€)', 'Σύνολο Επιμέτρησης (€)', 'Σημειώσεις']
    ];
    ep.items.forEach((it, idx) => {
      const p = Number(it.plannedQty) || 0;
      const e = Number(it.executedQty) || 0;
      const pr = Number(it.unitPrice) || 0;
      rows.push([
        it.code || (idx + 1),
        it.category || '',
        it.description || '',
        it.unit || '',
        p,
        e,
        pr,
        Math.round(p * pr * 100) / 100,
        Math.round(e * pr * 100) / 100,
        it.note || ''
      ]);
    });
    const csv = '\uFEFF' + rows.map((r) => r.map((c) => `"${String(c == null ? '' : c).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Epimetrisi_${S.sanitizeFolderName(project.name)}_${S.todayISO()}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    window.App.toast('Κατέβηκε το Excel CSV της Επιμέτρησης!');
  }

  /* ---------------- Main Tab Render ---------------- */
  function render(main, project) {
    const ep = ensureEpimetrisi(project);
    const tots = computeTotals(ep);
    const categories = Array.from(new Set(ep.items.map((x) => x.category).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'el'));
    const norm = (s) => (window.MaterialCatalog ? window.MaterialCatalog.normalizeText(s) : String(s || '').toLowerCase());

    const filtered = ep.items.filter((it) => {
      if (catFilter !== 'all' && it.category !== catFilter) return false;
      const p = Number(it.plannedQty) || 0;
      const e = Number(it.executedQty) || 0;
      if (statusFilter === 'done' && !(e > 0)) return false;
      if (statusFilter === 'pending' && !(e <= 0)) return false;
      if (statusFilter === 'over' && !(p > 0 && e > p)) return false;
      if (searchQuery) {
        const hay = norm(`${it.code || ''} ${it.category || ''} ${it.description || ''} ${it.note || ''}`);
        const toks = norm(searchQuery).split(/\s+/).filter(Boolean);
        return toks.every((t) => hay.includes(t));
      }
      return true;
    });

    main.innerHTML = `
      <!-- KPIs -->
      <div class="grid-4" style="margin-bottom:14px;">
        <div class="card" style="margin-bottom:0; padding:12px 14px;">
          <div style="font-size:0.72rem; font-weight:700; color:var(--ink-muted); text-transform:uppercase;">Εκτελεσμένες Εργασίες</div>
          <div style="font-size:1.35rem; font-weight:800; color:var(--primary); margin:3px 0;">${tots.executedCount} <span style="font-size:0.85rem; color:var(--ink-muted);">/ ${tots.totalRows}</span></div>
          <div style="font-size:0.74rem; color:var(--ink-secondary);">${ep.sourceLabel ? S.escapeHtml(ep.sourceLabel) : 'Χωρίς εισαγωγή αρχείου ακόμα'}</div>
        </div>
        <div class="card" style="margin-bottom:0; padding:12px 14px;">
          <div style="font-size:0.72rem; font-weight:700; color:var(--ink-muted); text-transform:uppercase;">Πρόοδος Επιμέτρησης</div>
          <div style="font-size:1.35rem; font-weight:800; color:${tots.pct >= 100 ? 'var(--emerald)' : 'var(--amber-dark)'}; margin:3px 0;">${tots.pct}%</div>
          <div style="height:7px; border-radius:999px; background:#e2e8f0; overflow:hidden; margin-top:4px;">
            <div style="height:100%; width:${Math.min(100, tots.pct)}%; background:${tots.pct >= 100 ? 'var(--emerald)' : 'var(--amber)'}; border-radius:999px;"></div>
          </div>
        </div>
        <div class="card" style="margin-bottom:0; padding:12px 14px;">
          <div style="font-size:0.72rem; font-weight:700; color:var(--ink-muted); text-transform:uppercase;">Αξία Προσφοράς</div>
          <div style="font-size:1.28rem; font-weight:800; color:var(--ink); margin:3px 0;">${S.formatMoney(ep.includeVat ? tots.plannedGross : tots.plannedVal)}</div>
          <div style="font-size:0.74rem; color:var(--ink-secondary);">${ep.includeVat ? 'Με ΦΠΑ 24%' : 'Καθαρή αξία (προ ΦΠΑ)'}</div>
        </div>
        <div class="card card-highlight-amber" style="margin-bottom:0; padding:12px 14px;">
          <div style="font-size:0.72rem; font-weight:700; color:#92400e; text-transform:uppercase;">Αξία Επιμέτρησης (Εκτελ.)</div>
          <div style="font-size:1.35rem; font-weight:800; color:var(--emerald); margin:3px 0;">${S.formatMoney(ep.includeVat ? tots.executedGross : tots.executedVal)}</div>
          <label style="display:inline-flex; align-items:center; gap:5px; font-size:0.74rem; color:var(--ink-secondary); cursor:pointer;">
            <input type="checkbox" id="ep-vat-toggle" ${ep.includeVat ? 'checked' : ''} /> Συμπερίληψη ΦΠΑ 24%
          </label>
        </div>
      </div>

      <!-- Import & Actions Toolbar -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">📐 Επιμέτρηση Εργασιών Έργου (${filtered.length} γραμμές)</h2>
            <p class="card-subtitle">Εισάγετε εργασίες από <strong>ΝΤ Προσφορές 2026</strong> ή από εξωτερικό <strong>Excel / PDF</strong> (με το τιμολόγιο του συγκεκριμένου έργου) &amp; καταγράψτε εκτελεσμένες ποσότητες.</p>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" id="ep-btn-prosfores" class="btn btn-primary btn-xs">📋 Από Προσφορές</button>
            <label class="btn btn-emerald btn-xs" style="cursor:pointer;">
              📊 Εισαγωγή Excel
              <input id="ep-file-excel" type="file" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" hidden />
            </label>
            <label class="btn btn-amber btn-xs" style="cursor:pointer;">
              📄 Εισαγωγή PDF
              <input id="ep-file-pdf" type="file" accept=".pdf,application/pdf" hidden />
            </label>
            <button type="button" id="ep-btn-add" class="btn btn-outline btn-xs">+ Νέα Εργασία</button>
            ${ep.items.length > 0 ? `
              <button type="button" id="ep-btn-print" class="btn btn-outline btn-xs">🖨️ Print A4</button>
              <button type="button" id="ep-btn-csv" class="btn btn-outline btn-xs">📥 CSV</button>
            ` : ''}
          </div>
        </div>

        <div id="ep-import-status" style="font-size:0.78rem; color:var(--primary); margin-bottom:8px;" hidden></div>

        <!-- Filters -->
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px; align-items:center;">
          <input id="ep-search" class="form-input" style="flex:1; min-width:190px;" placeholder="🔍 Αναζήτηση εργασίας ή κατηγορίας..." value="${S.escapeHtml(searchQuery)}" />
          <select id="ep-cat-filter" class="form-select" style="width:auto; min-width:170px;">
            <option value="all">Όλες οι κατηγορίες</option>
            ${categories.map((c) => `<option value="${S.escapeHtml(c)}" ${catFilter === c ? 'selected' : ''}>${S.escapeHtml(c)}</option>`).join('')}
          </select>
          <div style="display:flex; gap:4px; flex-wrap:wrap;">
            <button type="button" class="btn btn-xs ${statusFilter === 'all' ? 'btn-primary' : 'btn-outline'}" data-ep-st="all">Όλες (${ep.items.length})</button>
            <button type="button" class="btn btn-xs ${statusFilter === 'done' ? 'btn-emerald' : 'btn-outline'}" data-ep-st="done">✓ Εκτελεσμένες (${tots.executedCount})</button>
            <button type="button" class="btn btn-xs ${statusFilter === 'pending' ? 'btn-amber' : 'btn-outline'}" data-ep-st="pending">⏳ Εκκρεμείς</button>
            <button type="button" class="btn btn-xs ${statusFilter === 'over' ? 'btn-rose' : 'btn-outline'}" data-ep-st="over">⬆️ Υπερβάσεις</button>
          </div>
        </div>

        ${filtered.length === 0 ? `
          <div class="empty-state">
            ${ep.items.length === 0
              ? 'Δεν έχουν εισαχθεί εργασίες επιμέτρησης για αυτό το έργο ακόμα.<br/>Χρησιμοποιήστε <strong>📋 Από Προσφορές</strong>, <strong>📊 Εισαγωγή Excel</strong>, <strong>📄 Εισαγωγή PDF</strong> ή <strong>+ Νέα Εργασία</strong> παραπάνω!'
              : 'Δεν βρέθηκαν εργασίες με αυτά τα φίλτρα.'}
          </div>
        ` : `
          <div class="table-wrap">
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width:34px; text-align:center;" title="Τσεκάρισμα εκτελεσμένης εργασίας">✓</th>
                  <th>Εργασία / Κατηγορία</th>
                  <th class="num" style="width:76px;">Προσφ.</th>
                  <th class="num" style="width:155px;">Εκτελεσμένη</th>
                  <th class="num" style="width:94px;">Τιμή (€)</th>
                  <th class="num" style="width:96px;">Σύνολο</th>
                  <th class="num" style="width:72px;"></th>
                </tr>
              </thead>
              <tbody>
                ${filtered.map((it) => {
                  const p = Number(it.plannedQty) || 0;
                  const e = Number(it.executedQty) || 0;
                  const pr = Number(it.unitPrice) || 0;
                  const lineTot = e * pr;
                  const isOver = p > 0 && e > p;
                  const isDone = p > 0 ? e >= p : e > 0;
                  const badge = isOver
                    ? `<span class="pill pill-rose" style="font-size:0.68rem;">+${fmtQty(e - p)} υπέρβ.</span>`
                    : (isDone ? `<span class="pill pill-green" style="font-size:0.68rem;">✓ OK</span>` : '');
                  return `
                    <tr style="${e > 0 ? 'background:#f0fdf4;' : ''}">
                      <td style="text-align:center;">
                        <input type="checkbox" data-ep-chk="${it.id}" ${e > 0 ? 'checked' : ''} style="width:17px; height:17px; cursor:pointer;" title="Τσεκάρισμα: συμπληρώνει την εκτελεσμένη ποσότητα" />
                      </td>
                      <td>
                        <div style="font-weight:700; font-size:0.84rem;">
                          ${it.code ? `<span style="color:var(--primary);">[${S.escapeHtml(it.code)}]</span> ` : ''}${S.escapeHtml(it.description)}
                          ${badge}
                        </div>
                        <div style="font-size:0.72rem; color:var(--ink-muted);">
                          ${S.escapeHtml(it.category || '')} • ${S.escapeHtml(it.unit || 'τεμ.')}${it.note ? ' • ' + S.escapeHtml(it.note) : ''}
                        </div>
                      </td>
                      <td class="num" style="white-space:nowrap; color:var(--ink-secondary);">
                        ${p > 0 ? `<button type="button" class="btn btn-outline btn-xs" data-ep-copyplan="${it.id}" title="Αντιγραφή ποσότητας προσφοράς (${fmtQty(p)}) στην εκτελεσμένη" style="padding:2px 6px; font-size:0.74rem;">${fmtQty(p)} →</button>` : '—'}
                      </td>
                      <td class="num" style="white-space:nowrap;">
                        <div style="display:inline-flex; align-items:center; gap:3px;">
                          <button type="button" class="btn btn-outline btn-xs" data-ep-step="${it.id}" data-delta="-1" style="padding:3px 6px;">−</button>
                          <input type="number" step="0.01" min="0" class="form-input" data-ep-exec="${it.id}" value="${e}" style="width:66px; padding:4px 6px; text-align:right; font-weight:800; font-size:0.84rem;" />
                          <button type="button" class="btn btn-outline btn-xs" data-ep-step="${it.id}" data-delta="1" style="padding:3px 6px;">+</button>
                        </div>
                      </td>
                      <td class="num" style="white-space:nowrap;">
                        <input type="number" step="0.01" min="0" class="form-input" data-ep-price="${it.id}" value="${pr}" style="width:76px; padding:4px 6px; text-align:right; font-size:0.82rem;" />
                      </td>
                      <td class="num" style="white-space:nowrap; font-weight:800; color:${lineTot > 0 ? 'var(--emerald)' : 'var(--ink-muted)'};">
                        ${S.formatMoney(lineTot)}
                      </td>
                      <td class="num" style="white-space:nowrap;">
                        <button type="button" class="btn btn-outline btn-xs" data-ep-edit="${it.id}" title="Επεξεργασία">✎</button>
                        <button type="button" class="btn btn-danger-soft btn-xs" data-ep-del="${it.id}" title="Διαγραφή">✕</button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>
          <div style="margin-top:10px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <button type="button" id="ep-copy-all-planned" class="btn btn-outline btn-xs" ${tots.plannedCount > 0 ? '' : 'hidden'}>⚡ Αντιγραφή Όλων των Ποσοτήτων Προσφοράς → Εκτελεσμένες</button>
            <button type="button" id="ep-clear-all" class="btn btn-danger-soft btn-xs">🗑️ Καθαρισμός Επιμέτρησης</button>
          </div>
        `}
      </section>
    `;

    // Bindings
    const statusBox = main.querySelector('#ep-import-status');
    main.querySelector('#ep-vat-toggle').addEventListener('change', (e) => {
      ep.includeVat = Boolean(e.target.checked);
      touchEpimetrisi(project);
      window.App.render();
    });

    main.querySelector('#ep-btn-prosfores').addEventListener('click', () => openProsforesImportModal(project));
    main.querySelector('#ep-btn-add').addEventListener('click', () => openTaskModal(project, null));

    const printBtn = main.querySelector('#ep-btn-print');
    if (printBtn) printBtn.addEventListener('click', () => printEpimetrisi(project));
    const csvBtn = main.querySelector('#ep-btn-csv');
    if (csvBtn) csvBtn.addEventListener('click', () => exportEpimetrisiCsv(project));

    // Excel import
    main.querySelector('#ep-file-excel').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      statusBox.hidden = false;
      statusBox.textContent = `⏳ Ανάγνωση Excel «${file.name}»…`;
      try {
        const rows = await window.MaterialCatalog.parseEpimetrisiFile(file);
        statusBox.hidden = true;
        if (!rows.length) {
          window.App.toast('Δεν εντοπίστηκαν γραμμές εργασιών στο Excel — ελέγξτε τις στήλες.');
        } else {
          openImportPreviewModal(project, rows, file.name, 'excel');
        }
      } catch (err) {
        statusBox.textContent = '⚠️ Σφάλμα Excel: ' + (err.message || '');
      } finally {
        e.target.value = '';
      }
    });

    // PDF import (Offline first, optional Gemini AI fallback if key is synced!)
    main.querySelector('#ep-file-pdf').addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      statusBox.hidden = false;
      statusBox.textContent = `📄 Ανάγνωση PDF «${file.name}» (Offline)…`;
      try {
        const ab = await file.arrayBuffer();
        const textLines = await extractPdfLinesOffline(ab);
        if (window.TNSync && typeof window.TNSync.extractInvoiceAccountBalanceFromText === 'function') {
          const invMeta = window.TNSync.extractInvoiceAccountBalanceFromText(textLines.join('\n'), file.name);
          if (invMeta && invMeta.accountBalance > 0) {
            const bRec = window.TNSync.recordSupplierInvoiceBalance({
              supplier: invMeta.supplier,
              balance: invMeta.accountBalance,
              invoiceDate: invMeta.invoiceDate,
              invoiceNo: invMeta.invoiceNo,
              note: `PDF: ${file.name}`,
              sourceApp: 'imerologio'
            });
            if (bRec && (bRec._syncStatus === 'created' || bRec._syncStatus === 'updated')) {
              window.App.toast(`🔔 Ενημερώθηκε υπόλοιπο ${invMeta.supplier} (${S.formatMoney(invMeta.accountBalance)}) στις Υποχρεώσεις!`);
            }
          }
        }
        let parsed = parseEpimetrisiLinesFromPdfText(textLines);

        if (!parsed.length) {
          const gem = getSyncedGeminiApiKey();
          if (gem.key && navigator.onLine !== false) {
            statusBox.textContent = `🤖 Ανάγνωση PDF «${file.name}» με Gemini AI…`;
            parsed = await parseEpimetrisiPdfWithGemini(file, gem.key, gem.model);
          }
        }

        statusBox.hidden = true;
        if (!parsed.length) {
          window.App.toast('Δεν εντοπίστηκαν γραμμές εργασιών στο PDF (αν είναι σκαναρισμένο, απαιτείται Gemini API Key).');
        } else {
          openImportPreviewModal(project, parsed, file.name, 'pdf');
        }
      } catch (err) {
        statusBox.textContent = '⚠️ Σφάλμα PDF: ' + (err.message || '');
      } finally {
        e.target.value = '';
      }
    });

    // Search & Filters
    const sInp = main.querySelector('#ep-search');
    sInp.addEventListener('input', () => {
      searchQuery = sInp.value;
      window.App.render();
      const next = document.getElementById('ep-search');
      if (next) { next.focus(); next.setSelectionRange(searchQuery.length, searchQuery.length); }
    });
    main.querySelector('#ep-cat-filter').addEventListener('change', (e) => {
      catFilter = e.target.value;
      window.App.render();
    });
    main.querySelectorAll('[data-ep-st]').forEach((b) => {
      b.addEventListener('click', () => {
        statusFilter = b.getAttribute('data-ep-st');
        window.App.render();
      });
    });

    // Checkmark toggle: 1-tap marks plannedQty (or 1) as executed, or resets to 0!
    main.querySelectorAll('[data-ep-chk]').forEach((chk) => {
      chk.addEventListener('change', () => {
        const prevY = window.scrollY;
        const it = ep.items.find((x) => x.id === chk.getAttribute('data-ep-chk'));
        if (!it) return;
        if (chk.checked) {
          it.executedQty = (Number(it.plannedQty) || 0) > 0 ? Number(it.plannedQty) : 1;
        } else {
          it.executedQty = 0;
        }
        it.updatedAt = new Date().toISOString();
        touchEpimetrisi(project);
        window.App.render();
        window.scrollTo(0, prevY);
      });
    });

    // Inline qty +/- & direct edits (preserve scroll!)
    main.querySelectorAll('[data-ep-step]').forEach((b) => {
      b.addEventListener('click', () => {
        const prevY = window.scrollY;
        const id = b.getAttribute('data-ep-step');
        const delta = Number(b.getAttribute('data-delta')) || 0;
        const it = ep.items.find((x) => x.id === id);
        if (!it) return;
        it.executedQty = Math.max(0, Math.round(((Number(it.executedQty) || 0) + delta) * 1000) / 1000);
        it.updatedAt = new Date().toISOString();
        touchEpimetrisi(project);
        window.App.render();
        window.scrollTo(0, prevY);
      });
    });

    main.querySelectorAll('[data-ep-copyplan]').forEach((b) => {
      b.addEventListener('click', () => {
        const prevY = window.scrollY;
        const it = ep.items.find((x) => x.id === b.getAttribute('data-ep-copyplan'));
        if (!it) return;
        it.executedQty = Number(it.plannedQty) || 0;
        it.updatedAt = new Date().toISOString();
        touchEpimetrisi(project);
        window.App.render();
        window.scrollTo(0, prevY);
      });
    });

    main.querySelectorAll('[data-ep-exec]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const prevY = window.scrollY;
        const it = ep.items.find((x) => x.id === inp.getAttribute('data-ep-exec'));
        if (!it) return;
        it.executedQty = Math.max(0, Number(inp.value) || 0);
        it.updatedAt = new Date().toISOString();
        touchEpimetrisi(project);
        window.App.render();
        window.scrollTo(0, prevY);
      });
    });

    main.querySelectorAll('[data-ep-price]').forEach((inp) => {
      inp.addEventListener('change', () => {
        const prevY = window.scrollY;
        const it = ep.items.find((x) => x.id === inp.getAttribute('data-ep-price'));
        if (!it) return;
        it.unitPrice = Math.max(0, Number(inp.value) || 0);
        it.updatedAt = new Date().toISOString();
        touchEpimetrisi(project);
        window.App.render();
        window.scrollTo(0, prevY);
      });
    });

    main.querySelectorAll('[data-ep-edit]').forEach((b) => {
      b.addEventListener('click', () => {
        const it = ep.items.find((x) => x.id === b.getAttribute('data-ep-edit'));
        if (it) openTaskModal(project, it);
      });
    });

    main.querySelectorAll('[data-ep-del]').forEach((b) => {
      b.addEventListener('click', () => {
        const id = b.getAttribute('data-ep-del');
        const it = ep.items.find((x) => x.id === id);
        if (!it || !confirm(`Να διαγραφεί η εργασία «${it.description}» από την επιμέτρηση;`)) return;
        ep.items = ep.items.filter((x) => x.id !== id);
        S.markDeleted(id, project);
        touchEpimetrisi(project);
        window.App.render();
      });
    });

    const copyAllBtn = main.querySelector('#ep-copy-all-planned');
    if (copyAllBtn) {
      copyAllBtn.addEventListener('click', () => {
        if (!confirm('Να αντιγραφούν όλες οι ποσότητες Προσφοράς στις Εκτελεσμένες;')) return;
        const now = new Date().toISOString();
        ep.items.forEach((it) => {
          if ((Number(it.plannedQty) || 0) > 0) {
            it.executedQty = Number(it.plannedQty);
            it.updatedAt = now;
          }
        });
        touchEpimetrisi(project);
        window.App.render();
        window.App.toast('Αντιγράφηκαν οι ποσότητες Προσφοράς στις Εκτελεσμένες!');
      });
    }

    const clearBtn = main.querySelector('#ep-clear-all');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (!confirm(`Σίγουρα θέλετε να καθαρίσετε όλες τις ${ep.items.length} εργασίες επιμέτρησης για αυτό το έργο;`)) return;
        ep.items.forEach((it) => { if (it && it.id) S.markDeleted(it.id, project); });
        ep.items = [];
        ep.sourceLabel = '';
        touchEpimetrisi(project);
        window.App.render();
        window.App.toast('Η επιμέτρηση καθαρίστηκε');
      });
    }
  }

  return { render };
})();
