/* =========================================================
   Photo AI Vision (Gemini Flash) + Offline Live QR/Barcode Scanner
   - Live rear camera QR/Barcode scanning via native BarcodeDetector (0 CDNs)
   - Photo capture (label, box, cable reel, or multi-line delivery note)
   - Auto-matches detected code/type against Basi_Timon_2026_v28.xlsx
   - Drops every result safely into «Προς Παραλαβή» for 1-click confirmation
   ========================================================= */

window.ApothikiScanner = (function () {
  const S = window.ApothikiState;
  const Xlsx = window.ApothikiXlsx;

  let activeStream = null;
  let scanLoopTimer = null;

  function stopCamera() {
    if (scanLoopTimer) {
      clearTimeout(scanLoopTimer);
      scanLoopTimer = null;
    }
    if (activeStream) {
      activeStream.getTracks().forEach((t) => t.stop());
      activeStream = null;
    }
  }

  function hasBarcodeDetector() {
    return typeof window !== 'undefined' && 'BarcodeDetector' in window;
  }

  function resizeImageToJpeg(fileOrDataUrl, maxDim, quality) {
    return new Promise((resolve, reject) => {
      const loadImg = (src) => {
        const img = new Image();
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          const c = document.createElement('canvas');
          c.width = w;
          c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          try { resolve(c.toDataURL('image/jpeg', quality || 0.8)); }
          catch (err) { reject(err); }
        };
        img.onerror = () => reject(new Error('Αδυναμία φόρτωσης εικόνας'));
        img.src = src;
      };

      if (typeof fileOrDataUrl === 'string') {
        loadImg(fileOrDataUrl);
      } else {
        const reader = new FileReader();
        reader.onload = () => loadImg(reader.result);
        reader.onerror = () => reject(new Error('Σφάλμα ανάγνωσης αρχείου'));
        reader.readAsDataURL(fileOrDataUrl);
      }
    });
  }

  function matchScannedCode(rawValue) {
    const raw = String(rawValue || '').trim();
    if (!raw) return null;
    const st = S.get();
    const normRaw = Xlsx.normalizeText(raw);

    // 1. Exact barcode match on existing Apothiki items
    let item = (st.items || []).find((it) => it.barcode && it.barcode === raw);
    if (item) {
      return {
        code: item.code,
        barcode: raw,
        description: item.description,
        unit: item.unit || 'ΤΕΜ',
        unitNetPrice: item.unitNetPrice || 0,
        matched: true
      };
    }

    // 2. Code match on existing Apothiki items
    item = (st.items || []).find((it) => it.code && Xlsx.normalizeText(it.code) === normRaw);
    if (item) {
      return {
        code: item.code,
        barcode: raw,
        description: item.description,
        unit: item.unit || 'ΤΕΜ',
        unitNetPrice: item.unitNetPrice || 0,
        matched: true
      };
    }

    // 3. Match against Master Price Catalog (exact code or fuzzy token inside QR text)
    const catItems = (st.catalog && st.catalog.items) || [];
    const exactCat = catItems.find((c) => c.code && (Xlsx.normalizeText(c.code) === normRaw || normRaw.includes(Xlsx.normalizeText(c.code))));
    if (exactCat) {
      return {
        code: exactCat.code,
        barcode: raw,
        description: exactCat.description,
        unit: exactCat.unit || 'ΤΕΜ',
        unitNetPrice: Number(exactCat.netPrice) || 0,
        matched: true
      };
    }

    const fuzzy = Xlsx.suggestCatalog(raw, catItems, 1);
    if (fuzzy.length > 0) {
      const f = fuzzy[0];
      return {
        code: f.code,
        barcode: raw,
        description: f.description,
        unit: f.unit || 'ΤΕΜ',
        unitNetPrice: Number(f.netPrice) || 0,
        matched: true
      };
    }

    // 4. Unmatched barcode/QR — still enqueue so user links it once & it's remembered forever!
    return {
      code: raw.length <= 24 ? raw : '',
      barcode: raw,
      description: `Άγνωστο Barcode/QR (${raw.slice(0, 32)}) — ορίστε περιγραφή`,
      unit: 'ΤΕΜ',
      unitNetPrice: 0,
      matched: false
    };
  }

  async function detectBarcodeInImageDataUrl(dataUrl) {
    if (!hasBarcodeDetector()) return [];
    try {
      const img = await new Promise((resolve, reject) => {
        const i = new Image();
        i.onload = () => resolve(i);
        i.onerror = reject;
        i.src = dataUrl;
      });
      const detector = new window.BarcodeDetector({
        formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'data_matrix']
      });
      const hits = await detector.detect(img);
      return (hits || []).map((h) => h.rawValue).filter(Boolean);
    } catch (e) {
      return [];
    }
  }

  async function startLiveQrScanner(videoEl, onDetected, onError) {
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (onError) onError('Η κάμερα δεν είναι διαθέσιμη σε αυτόν τον browser (απαιτείται HTTPS ή localhost).');
      return;
    }
    if (!hasBarcodeDetector()) {
      if (onError) onError('Αυτός ο browser δεν έχει ενσωματωμένο BarcodeDetector — χρησιμοποιήστε Android Chrome ή την επιλογή Φωτογραφίας.');
      return;
    }

    try {
      activeStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      videoEl.srcObject = activeStream;
      await videoEl.play();

      const detector = new window.BarcodeDetector({
        formats: ['qr_code', 'ean_13', 'ean_8', 'code_128', 'code_39', 'upc_a', 'upc_e', 'data_matrix']
      });

      const tick = async () => {
        if (!activeStream) return;
        try {
          if (videoEl.readyState >= 2) {
            const codes = await detector.detect(videoEl);
            if (codes && codes.length > 0 && codes[0].rawValue) {
              const rawVal = codes[0].rawValue;
              stopCamera();
              if (onDetected) onDetected(rawVal);
              return;
            }
          }
        } catch (err) {
          // ignore transient frame error
        }
        scanLoopTimer = setTimeout(tick, 220);
      };
      tick();
    } catch (err) {
      stopCamera();
      if (onError) onError('Δεν δόθηκε πρόσβαση στην κάμερα: ' + (err.message || ''));
    }
  }

  function enrichDetectedItems(parsed) {
    const st = S.get();
    const catItems = (st.catalog && st.catalog.items) || [];
    return (parsed || []).map((entry) => {
      const rawCode = String(entry.code || '').trim();
      const rawDesc = String(entry.description || '').trim();
      // STRICT exact code match ONLY — NEVER overwrite a new/handmade PDF item's code or description with a fuzzy catalog guess!
      let catHit = null;
      if (rawCode) {
        const normCode = Xlsx.normalizeText(rawCode);
        catHit = catItems.find((c) => c && c.code && Xlsx.normalizeText(c.code) === normCode) || null;
      }
      const parsedPrice = Number(String(entry.unitNetPrice || entry.unitPrice || 0).replace(',', '.')) || 0;
      const finalDesc = rawDesc || (catHit && catHit.description) || rawCode || 'Υλικό Παραλαβής';
      const finalCode = rawCode || (catHit && catHit.code) || '';
      const suggestedCat = String(entry.category || '').trim() ||
        (catHit && catHit.category) ||
        (S.suggestCategoryFromText ? S.suggestCategoryFromText(finalDesc, finalCode) : '');
      return {
        code: finalCode,
        description: finalDesc,
        category: suggestedCat,
        qty: Number(String(entry.qty || 1).replace(',', '.')) > 0 ? Number(String(entry.qty).replace(',', '.')) : 1,
        unit: String(entry.unit || '').trim() || (catHit && catHit.unit) || 'ΤΕΜ',
        unitNetPrice: parsedPrice > 0 ? parsedPrice : (catHit ? Number(catHit.netPrice || 0) : 0),
        matchedCatalog: Boolean(catHit)
      };
    }).filter((x) => x.description || x.code);
  }

  function buildVisionPrompt(mode) {
    if (mode === 'invoice') {
      return (
        'Είσαι βοηθός ηλεκτρολόγου μηχανικού. Διαβάζεις ελληνικό Τιμολόγιο Πώλησης ή Δελτίο Αποστολής ηλεκτρολογικού υλικού ' +
        '(από φωτογραφία ή PDF). Εξήγαγε ΟΛΕΣ τις γραμμές υλικών του πίνακα ειδών ΚΑΙ τα στοιχεία πληρωμής/υπολοίπου του τιμολογίου.\n' +
        'Επίστρεψε ΜΟΝΟ καθαρό JSON object (χωρίς markdown fences) της μορφής:\n' +
        '{"invoiceMeta":{"supplier":"όνομα προμηθευτή π.χ. Μυλωνάς ή Καυκάς","invoiceNo":"αρ. παραστατικού π.χ. ΤΔΑ 22526 ή κενό","invoiceDate":"YYYY-MM-DD ή κενό","paymentTerms":"credit αν λέει ΕΠΙ ΠΙΣΤΩΣΕΙ/ανοικτός λογαριασμός, cash αν Μετρητοίς, card αν Κάρτα/POS, bank αν Τράπεζα/Κατάθεση, αλλιώς unknown","paymentMethodLabel":"Επί Πιστώσει ή Μετρητά ή Κάρτα ή Τράπεζα ή κενό","invoiceTotal":0.00,"accountBalance":0.00},"items":[{"code":"κωδικός είδους αν υπάρχει αλλιώς κενό","description":"περιγραφή υλικού","qty":10,"unit":"ΤΕΜ ή ΜΕΤ","unitNetPrice":0.00}]}\n' +
        'Η unitNetPrice να είναι η καθαρή τιμή μονάδας (προ ΦΠΑ, μετά την έκπτωση αν φαίνεται) ή 0 αν είναι Δελτίο Αποστολής.\n' +
        'Το invoiceTotal είναι το τελικό πληρωτέο σύνολο του συγκεκριμένου τιμολογίου (με ΦΠΑ) και το accountBalance είναι το «Νέο Υπόλοιπο» / «Υπόλοιπο Λογαριασμού» αν αναγράφεται (αλλιώς 0).'
      );
    }
    return (
      'Είσαι βοηθός ηλεκτρολόγου μηχανικού. Δες τη φωτογραφία (ετικέτα υλικού, κουτί, ραγοϋλικό, καλώδιο, τιμολόγιο ή δελτίο αποστολής) ' +
      'και εντόπισε ΟΛΑ τα ηλεκτρολογικά υλικά που φαίνονται.\n' +
      'Επίστρεψε ΜΟΝΟ καθαρό JSON array (χωρίς markdown fences) της μορφής:\n' +
      '[{"code":"κωδικός κατασκευαστή ή εμπόρου αν φαίνεται αλλιώς κενό","description":"τύπος και περιγραφή υλικού στα ελληνικά/τεχνικά","category":"προτεινόμενη κατηγορία π.χ. Καλώδια, Σωλήνες & Κανάλια, Κυτία & Πίνακες, Ασφαλειοδιακόπτες & Ραγοϋλικό, Διακοπτικό Υλικό, Φωτισμός & LED, Θυροτηλέφωνα & Ασθενή, Αναλώσιμα & Στερέωση ή κενό","qty":1,"unit":"ΤΕΜ ή Μ","unitNetPrice":0}]\n' +
      'Αν βλέπεις τιμολόγιο ή δελτίο αποστολής με πολλές γραμμές, βάλε κάθε γραμμή ως ξεχωριστό αντικείμενο με την ποσότητα και την καθαρή τιμή μονάδας της.'
    );
  }

  const GEMINI_FALLBACK_MODELS = [
    'gemini-3.8-flash',
    'gemini-3.6-flash',
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-2.5-flash',
    'gemini-2.5-flash-lite'
  ];
  let lastWorkingGeminiModel = null;

  async function discoverGeminiFlashModels(apiKey) {
    try {
      const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`);
      if (!resp.ok) return [];
      const data = await resp.json();
      const models = Array.isArray(data && data.models) ? data.models : [];
      return models
        .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
        .map((m) => String(m.name || '').replace(/^models\//, ''))
        .filter((name) => name.includes('gemini') && name.includes('flash') && !name.includes('tts') && !name.includes('audio') && !name.includes('live') && !name.includes('image'))
        .sort((a, b) => {
          // Prefer non-lite newer versions first, then lite fallback
          const score = (n) => {
            const verM = n.match(/gemini-(\d+)(?:\.(\d+))?/);
            const maj = verM ? Number(verM[1]) : 0;
            const min = verM && verM[2] ? Number(verM[2]) : 0;
            const isLite = n.includes('lite') ? -0.3 : 0;
            const isExp = n.includes('exp') ? -0.4 : 0;
            return maj * 10 + min + isLite + isExp;
          };
          return score(b) - score(a);
        });
    } catch (_) {
      return [];
    }
  }

  async function callGeminiInlineData(mimeType, base64Data, apiKey, mode) {
    if (!apiKey) throw new Error('Δεν έχει καταχωρηθεί Gemini API Key');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Είστε Offline — το αρχείο μπήκε στην ουρά για ανάλυση μόλις βρείτε δίκτυο');
    }

    const st = S.get();
    const savedModel = (st && st.settings && st.settings.geminiModel) || '';
    const preferred = lastWorkingGeminiModel || savedModel;
    const candidates = preferred
      ? [preferred, ...GEMINI_FALLBACK_MODELS.filter((m) => m !== preferred)]
      : [...GEMINI_FALLBACK_MODELS];
    const body = JSON.stringify({
      contents: [{
        parts: [
          { text: buildVisionPrompt(mode) },
          { inline_data: { mime_type: mimeType, data: base64Data } }
        ]
      }],
      generationConfig: { temperature: 0.1, responseMimeType: 'application/json' }
    });

    let discovered = false;
    let lastError = 'Αδυναμία επικοινωνίας με το Gemini API';
    let json = null;

    for (let i = 0; i < candidates.length; i++) {
      const model = candidates[i];
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body
      });

      if (resp.ok) {
        lastWorkingGeminiModel = model;
        if (st && st.settings && st.settings.geminiModel !== model) {
          st.settings.geminiModel = model;
          S.persist();
        }
        json = await resp.json();
        break;
      }

      const txt = await resp.text().catch(() => '');
      lastError = `Σφάλμα Gemini API (${resp.status}): ${txt.slice(0, 120)}`;
      const lower = txt.toLowerCase();
      if (resp.status === 403 || (resp.status === 400 && (lower.includes('api_key_invalid') || lower.includes('api key not valid')))) {
        throw new Error('Μη έγκυρο Gemini API Key — ελέγξτε το κλειδί στο Google AI Studio.');
      }
      if (resp.status === 404 || resp.status === 429 || resp.status === 503) {
        if (lastWorkingGeminiModel === model) lastWorkingGeminiModel = null;
        if (!discovered && i === candidates.length - 1) {
          discovered = true;
          const extra = (await discoverGeminiFlashModels(apiKey)).filter((m) => !candidates.includes(m));
          if (extra.length > 0) candidates.push(...extra);
        }
        continue;
      }
      throw new Error(lastError);
    }

    if (!json) {
      throw new Error(lastError);
    }

    const rawText = (json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts || [])
      .map((p) => p.text || '')
      .join('\n')
      .trim();

    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
    let parsedObj = null;
    try {
      parsedObj = JSON.parse(cleaned);
    } catch (_) {
      const objM = cleaned.match(/\{[\s\S]*\}/);
      const arrM = cleaned.match(/\[[\s\S]*\]/);
      parsedObj = JSON.parse(objM ? objM[0] : (arrM ? arrM[0] : cleaned));
    }

    let rawItems = null;
    let invoiceMeta = null;
    if (Array.isArray(parsedObj)) {
      rawItems = parsedObj;
    } else if (parsedObj && Array.isArray(parsedObj.items)) {
      rawItems = parsedObj.items;
      if (parsedObj.invoiceMeta && typeof parsedObj.invoiceMeta === 'object') {
        const m = parsedObj.invoiceMeta;
        const termsRaw = String(m.paymentTerms || '').toLowerCase().trim();
        const validTerms = ['credit', 'cash', 'card', 'bank'].includes(termsRaw) ? termsRaw : 'unknown';
        const labelMap = { credit: 'Επί Πιστώσει', cash: 'Μετρητά', card: 'Κάρτα', bank: 'Τράπεζα' };
        invoiceMeta = {
          supplier: String(m.supplier || '').trim() || 'Προμηθευτής',
          invoiceNo: String(m.invoiceNo || '').trim(),
          invoiceDate: /^\d{4}-\d{2}-\d{2}$/.test(String(m.invoiceDate || '')) ? String(m.invoiceDate) : S.todayISO(),
          paymentTerms: validTerms,
          paymentMethodLabel: String(m.paymentMethodLabel || labelMap[validTerms] || '').trim(),
          invoiceTotal: Math.max(0, Math.round((Number(String(m.invoiceTotal || 0).replace(',', '.')) || 0) * 100) / 100),
          accountBalance: Math.max(0, Math.round((Number(String(m.accountBalance || 0).replace(',', '.')) || 0) * 100) / 100),
          isElectricalSupplier: true
        };
      }
    }
    if (!Array.isArray(rawItems)) throw new Error('Μη αναμενόμενη απάντηση AI');
    const enriched = enrichDetectedItems(rawItems);
    if (invoiceMeta) enriched.invoiceMeta = invoiceMeta;
    return enriched;
  }

  // Analyze photo (label or full invoice page) using Gemini Flash Vision API
  async function analyzePhotoWithGemini(jpegDataUrl, apiKey, mode) {
    const base64 = jpegDataUrl.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    return callGeminiInlineData('image/jpeg', base64, apiKey, mode || 'photo');
  }

  // Pure-JS Offline PDF Decoder (supports FlateDecode, /ToUnicode CMaps 1/2-byte, Hex CID & Literal strings, X/Y table layout)
  function bytesToLatin1(u8) {
    let out = '';
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) {
      out += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return out;
  }

  async function inflateDeflateBytes(u8) {
    if (typeof DecompressionStream !== 'undefined') {
      for (const fmt of ['deflate', 'deflate-raw']) {
        try {
          if (typeof Blob !== 'undefined' && typeof Blob.prototype.stream === 'function') {
            const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream(fmt));
            const ab = await new Response(stream).arrayBuffer();
            if (ab && ab.byteLength > 0) return new Uint8Array(ab);
          } else {
            const ds = new DecompressionStream(fmt);
            const readPromise = new Response(ds.readable).arrayBuffer();
            const w = ds.writable.getWriter();
            await w.write(u8);
            await w.close();
            const ab = await readPromise;
            if (ab && ab.byteLength > 0) return new Uint8Array(ab);
          }
        } catch (e) {}
      }
    }
    // Optional Node.js fallback for automated CLI tests
    if (typeof require === 'function') {
      try {
        const zlib = require('zlib');
        try { return new Uint8Array(zlib.inflateSync(u8)); } catch (e) {}
        try { return new Uint8Array(zlib.inflateRawSync(u8)); } catch (e) {}
      } catch (e) {}
    }
    return null;
  }

  function hexToUtf16Str(hex) {
    let out = '';
    for (let i = 0; i + 3 < hex.length; i += 4) {
      out += String.fromCharCode(parseInt(hex.slice(i, i + 4), 16));
    }
    return out;
  }

  function parseToUnicodeCMap(text) {
    const map = new Map();
    let codeLen = 1;
    const cs = /begincodespacerange([\s\S]*?)endcodespacerange/.exec(text);
    if (cs) {
      const hm = /<([0-9A-Fa-f]+)>/.exec(cs[1]);
      if (hm) codeLen = Math.max(1, Math.floor(hm[1].length / 2));
    }
    const bfcharRe = /beginbfchar([\s\S]*?)endbfchar/g;
    let bm;
    while ((bm = bfcharRe.exec(text)) !== null) {
      const pairRe = /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g;
      let pm;
      while ((pm = pairRe.exec(bm[1])) !== null) {
        map.set(parseInt(pm[1], 16), hexToUtf16Str(pm[2]));
      }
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
          for (let i = 0; i < arr.length && a + i <= b; i++) {
            map.set(a + i, hexToUtf16Str(arr[i].slice(1, -1)));
          }
        }
      }
    }
    return { codeLen, map };
  }

  function decodePdfHex(hex, cmap) {
    const clean = hex.replace(/\s+/g, '');
    const step = cmap ? cmap.codeLen * 2 : 2;
    let out = '';
    for (let i = 0; i + step <= clean.length; i += step) {
      const code = parseInt(clean.slice(i, i + step), 16);
      out += (cmap && cmap.map.has(code)) ? cmap.map.get(code) : String.fromCharCode(code);
    }
    return out;
  }

  function decodePdfLiteral(str, cmap) {
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      if (str[i] === '\\') {
        const n = str[++i];
        if (n === 'n') bytes.push(10);
        else if (n === 'r') bytes.push(13);
        else if (n === 't') bytes.push(9);
        else if (n === 'b') bytes.push(8);
        else if (n === 'f') bytes.push(12);
        else if (n >= '0' && n <= '7') {
          let oct = n;
          if (str[i + 1] >= '0' && str[i + 1] <= '7') oct += str[++i];
          if (str[i + 1] >= '0' && str[i + 1] <= '7') oct += str[++i];
          bytes.push(parseInt(oct, 8));
        } else if (n !== undefined) {
          bytes.push(n.charCodeAt(0) & 0xff);
        }
      } else {
        bytes.push(str.charCodeAt(i) & 0xff);
      }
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

  async function extractPdfStructuredPagesOffline(arrayBuffer) {
    const u8 = new Uint8Array(arrayBuffer);
    const raw = bytesToLatin1(u8);

    // 1. Index all indirect PDF objects
    const objs = {};
    const objRe = /(\d+)\s+(\d+)\s+obj\b/g;
    let m;
    while ((m = objRe.exec(raw)) !== null) {
      const s = m.index + m[0].length;
      const e = raw.indexOf('endobj', s);
      if (e < 0) continue;
      objs[m[1]] = { body: raw.slice(s, e), start: s, end: e };
    }

    async function getObjStreamBytes(id) {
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
      if (/\/FlateDecode\b/.test(o.body.slice(0, sm.index))) {
        return await inflateDeflateBytes(slice);
      }
      return slice;
    }

    // 2. Parse all /ToUnicode CMaps linked to Font objects
    const fontCmaps = {};
    for (const [id, o] of Object.entries(objs)) {
      const tu = /\/ToUnicode\s+(\d+)\s+0\s+R/.exec(o.body);
      if (tu) {
        const sb = await getObjStreamBytes(tu[1]);
        if (sb) fontCmaps[id] = parseToUnicodeCMap(bytesToLatin1(sb));
      }
    }

    // 3. Map Font resource aliases (/F6 -> CMap)
    const globalAliasMap = {};
    for (const o of Object.values(objs)) {
      const fm = /\/Font\s*<<([\s\S]*?)>>/.exec(o.body);
      if (fm) {
        const refRe = /\/([A-Za-z0-9_+-]+)\s+(\d+)\s+0\s+R/g;
        let rm;
        while ((rm = refRe.exec(fm[1])) !== null) {
          if (fontCmaps[rm[2]]) globalAliasMap[rm[1]] = fontCmaps[rm[2]];
        }
      }
    }

    // 4. Find page content streams (support single ref or array of refs, fallback to any BT..ET stream)
    const contentStreamIds = [];
    for (const o of Object.values(objs)) {
      if (!/\/Type\s*\/Page\b/.test(o.body) || /\/Type\s*\/Pages\b/.test(o.body)) continue;
      const single = /\/Contents\s+(\d+)\s+0\s+R/.exec(o.body);
      if (single) {
        contentStreamIds.push([single[1]]);
      } else {
        const arr = /\/Contents\s*\[([^\]]+)\]/.exec(o.body);
        if (arr) {
          const ids = [];
          const r2 = /(\d+)\s+0\s+R/g;
          let rm2;
          while ((rm2 = r2.exec(arr[1])) !== null) ids.push(rm2[1]);
          if (ids.length) contentStreamIds.push(ids);
        }
      }
    }

    const pages = [];
    const parseContent = (content) => {
      const items = [];
      let curFont = null;
      let tx = 0;
      let ty = 0;
      const btRe = /BT([\s\S]*?)ET/g;
      let bt;
      while ((bt = btRe.exec(content)) !== null) {
        const blk = bt[1];
        tx = 0;
        ty = 0;
        const tokRe = /\/([A-Za-z0-9_+-]+)\s+[\d.-]+\s+Tf|([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+Tm|([\d.-]+)\s+([\d.-]+)\s+T[dD]|\[([^\]]*)\]\s*TJ|<([0-9A-Fa-f\s]+)>\s*Tj|\(((?:\\.|[^\\()])*)\)\s*Tj/g;
        let tk;
        while ((tk = tokRe.exec(blk)) !== null) {
          if (tk[1]) {
            curFont = globalAliasMap[tk[1]] || null;
          } else if (tk[6] !== undefined) {
            tx = parseFloat(tk[6]);
            ty = parseFloat(tk[7]);
          } else if (tk[8] !== undefined) {
            tx += parseFloat(tk[8]);
            ty += parseFloat(tk[9]);
          } else if (tk[10] !== undefined) {
            let s = '';
            const arrRe = /<([0-9A-Fa-f\s]+)>|\(((?:\\.|[^\\()])*)\)/g;
            let am;
            while ((am = arrRe.exec(tk[10])) !== null) {
              if (am[1]) s += decodePdfHex(am[1], curFont);
              else if (am[2] !== undefined) s += decodePdfLiteral(am[2], curFont);
            }
            if (s.trim()) items.push({ x: tx, y: ty, text: s });
          } else if (tk[11]) {
            const s = decodePdfHex(tk[11], curFont);
            if (s.trim()) items.push({ x: tx, y: ty, text: s });
          } else if (tk[12] !== undefined) {
            const s = decodePdfLiteral(tk[12], curFont);
            if (s.trim()) items.push({ x: tx, y: ty, text: s });
          }
        }
      }
      // Group tokens into horizontal rows (within 3.5 units of Y)
      const rows = [];
      items.forEach((it) => {
        let row = rows.find((r) => Math.abs(r.y - it.y) <= 3.5);
        if (!row) { row = { y: it.y, items: [] }; rows.push(row); }
        row.items.push(it);
      });
      rows.forEach((r) => r.items.sort((a, b) => a.x - b.x));
      // Sort top-to-bottom: detect whether Y increases downward (Skia/Chrome flipped matrix) or upward (standard PDF)
      rows.sort((a, b) => a.y - b.y);
      return rows;
    };

    if (contentStreamIds.length > 0) {
      for (const idGroup of contentStreamIds) {
        let combined = '';
        for (const cid of idGroup) {
          const sb = await getObjStreamBytes(cid);
          if (sb) combined += '\n' + bytesToLatin1(sb);
        }
        if (combined) {
          const rows = parseContent(combined);
          if (rows.length) pages.push(rows);
        }
      }
    } else {
      // Fallback: scan all streams containing BT..ET
      for (const id of Object.keys(objs)) {
        const sb = await getObjStreamBytes(id);
        if (!sb) continue;
        const txt = bytesToLatin1(sb);
        if (txt.includes('BT') && (txt.includes('Tj') || txt.includes('TJ'))) {
          const rows = parseContent(txt);
          if (rows.length) pages.push(rows);
        }
      }
    }

    return pages;
  }

  function joinGlyphsToText(items, spaceGap) {
    if (!items || !items.length) return '';
    const sorted = items.slice().sort((a, b) => a.x - b.x);
    let out = sorted[0].text;
    let prevEnd = sorted[0].x + Math.max(6.2, sorted[0].text.length * 6.0);
    const gapLimit = spaceGap || 5.2;
    for (let i = 1; i < sorted.length; i++) {
      const c = sorted[i];
      const gap = c.x - prevEnd;
      if (gap > gapLimit) out += ' ' + c.text;
      else out += c.text;
      prevEnd = Math.max(prevEnd, c.x + Math.max(6.2, c.text.length * 6.0));
    }
    return out.replace(/\s+/g, ' ').trim();
  }

  function clusterRowToWords(rowItems, colGap) {
    const sorted = (rowItems || []).slice().sort((a, b) => a.x - b.x);
    const clusters = [];
    const gapCol = colGap || 13;
    for (const it of sorted) {
      const w = Math.max(6.2, it.text.length * 6.0);
      const last = clusters[clusters.length - 1];
      if (!last || it.x - last.endX > gapCol) {
        clusters.push({ x: it.x, endX: it.x + w, text: it.text });
      } else {
        last.text += (it.x - last.endX > 5.0 ? ' ' : '') + it.text;
        last.endX = Math.max(last.endX, it.x + w);
      }
    }
    return clusters;
  }

  function parseGrNumber(str) {
    const clean = String(str || '').replace(/\s+/g, '').replace(/€/g, '');
    if (!clean) return NaN;
    // Greek/EU format: 1.234,56 -> 1234.56 ; or plain 12,50 -> 12.50 ; or 12.50 -> 12.50
    if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(clean)) {
      return Number(clean.replace(/\./g, '').replace(',', '.'));
    }
    if (clean.includes(',') && !clean.includes('.')) {
      return Number(clean.replace(',', '.'));
    }
    return Number(clean.replace(',', '.'));
  }

  function parseStructuredInvoicePages(pages) {
    const st = S.get();
    const catItems = (st.catalog && st.catalog.items) || [];
    const catByCode = new Map();
    catItems.forEach((c) => {
      if (c && c.code) catByCode.set(Xlsx.normalizeText(c.code), c);
    });

    const UNIT_RE = /^(ΤΕΜ|ΤΕΜ\.|ΜΕΤ|ΜΕΤ\.|Μ|Μ\.|ΚΟΥ|ΚΟΥ\.|ΤΜΧ|ΣΕΤ|ΚΙΒ|ΖΕΥΓ|ΠΚΤ|ΡΛ|ΡΟΛ|PCS|M|SET|BOX)$/i;
    const STOP_ROW_RE = /αναλυση\s*φπα|συνολο\s*καθαρ|συνολικη\s*αξια|στοιχεια\s*πληρωμη|λογαριασμοι\s*τραπεζ|https?:\/\/|μ\.αρ\.κ/i;

    const extracted = [];

    for (const rows of pages) {
      // Find table header row(s) containing Κωδικός / Περιγραφή / Ποσότητα / Αξία
      let headerIdx = -1;
      let cols = null;

      for (let i = 0; i < rows.length; i++) {
        const lineNorm = Xlsx.normalizeText(joinGlyphsToText(rows[i].items, 5.2)).replace(/\s+/g, '');
        const hasCodeOrDesc = lineNorm.includes('κωδικο') || lineNorm.includes('περιγραφ') || lineNorm.includes('ειδοσ');
        const hasQtyOrVal = lineNorm.includes('ποσοτητ') || lineNorm.includes('τιμη') || lineNorm.includes('αξια') || lineNorm.includes('μοναδ');
        if (!hasCodeOrDesc || !hasQtyOrVal) continue;

        // Cluster each header row SEPARATELY (never interleave glyphs from two Y-lines!)
        const hClusters = clusterRowToWords(rows[i].items, 12);
        if (i > 0 && Math.abs(rows[i].y - rows[i - 1].y) <= 22) {
          const prevClusters = clusterRowToWords(rows[i - 1].items, 12);
          const prevNorm = Xlsx.normalizeText(prevClusters.map((c) => c.text).join(' ')).replace(/\s+/g, '');
          if (prevNorm.includes('ποσοτητ') || prevNorm.includes('τιμη') || prevNorm.includes('καθαρ') || prevNorm.includes('εκπτ')) {
            hClusters.push(...prevClusters);
          }
        }
        hClusters.sort((a, b) => a.x - b.x);

        const normNoSp = (s) => Xlsx.normalizeText(s).replace(/\s+/g, '');
        const findX = (re, minX) => {
          const hit = hClusters.find((c) => (minX == null || c.x >= minX) && re.test(normNoSp(c.text)));
          return hit ? hit.x : null;
        };

        const codeX = findX(/κωδικ|code/);
        const descX = findX(/περιγραφ|ειδοσ|υλικ|description/);
        const qtyX = findX(/ποσοτητ|qty|τεμ/);
        const priceX = findX(/τιμη|μοναδα|price|ευρω/, (qtyX || descX || 0) + 35);
        const netX = findX(/καθαρ|αξια|συνολ|amount/, (priceX || qtyX || descX || 0) + 30);

        if (descX !== null && (qtyX !== null || priceX !== null || netX !== null)) {
          headerIdx = i;
          // Find optional secondary qty2 column between qtyX and priceX
          const qty2Hit = qtyX !== null ? hClusters.find((c) =>
            c.x > qtyX + 70 &&
            c.x < (priceX || 9999) - 20 &&
            /ποσοτητ|μ\.?μ|2/.test(normNoSp(c.text))
          ) : null;
          const afterNetHit = netX !== null ? hClusters.find((c) =>
            c.x > netX + 35 &&
            /συνολ|εκπτ|φ\.?π\.?α|κατηγορ/.test(normNoSp(c.text))
          ) : null;
          cols = {
            codeX,
            descX,
            qtyX,
            qty2X: qty2Hit ? qty2Hit.x : null,
            priceX,
            netX,
            afterNetX: afterNetHit ? afterNetHit.x : null
          };
          break;
        }
      }

      if (headerIdx < 0 || !cols) continue;

      let lastItem = null;
      let lastItemY = 0;

      for (let i = headerIdx + 1; i < rows.length; i++) {
        const row = rows[i];
        const fullText = joinGlyphsToText(row.items, 5.2);
        const fullNorm = Xlsx.normalizeText(fullText);
        if (!fullText || STOP_ROW_RE.test(fullNorm)) break;

        // Partition glyphs strictly by column X ranges (supports BOTH full ERP tables AND handmade 3-column Code | Desc | Price PDFs!)
        const descStart = cols.descX - 5;
        const hasQtyCol = cols.qtyX !== null;
        const priceStart = cols.priceX !== null ? (cols.priceX - 10) : (hasQtyCol ? (cols.qtyX + 95) : (cols.netX !== null ? cols.netX - 10 : cols.descX + 200));
        const descEnd = hasQtyCol ? (cols.qtyX - 6) : priceStart;
        const qtyStart = hasQtyCol ? (cols.qtyX - 6) : priceStart;
        const qtyEnd = cols.qty2X !== null ? (cols.qty2X - 4) : (cols.priceX !== null ? (cols.priceX - 10) : (qtyStart + 100));
        const netStart = cols.netX !== null ? (cols.netX - 10) : (priceStart + 140);
        const netEnd = cols.afterNetX !== null ? (cols.afterNetX - 8) : (netStart + 90);

        const codeItems = cols.codeX !== null ? row.items.filter((it) => it.x < descStart) : [];
        const descItems = row.items.filter((it) => it.x >= descStart && it.x < descEnd);
        const qtyItems = hasQtyCol ? row.items.filter((it) => it.x >= qtyStart && it.x < qtyEnd) : [];
        const priceItems = row.items.filter((it) => it.x >= priceStart && it.x < (cols.netX !== null ? netStart : 99999));
        const netItems = cols.netX !== null ? row.items.filter((it) => it.x >= netStart && it.x < netEnd) : [];

        const codeStr = joinGlyphsToText(codeItems, 8).replace(/\s+/g, '');
        const descStr = joinGlyphsToText(descItems, 5.2);
        const qtyStr = joinGlyphsToText(qtyItems, 4.5);
        const priceStr = joinGlyphsToText(priceItems, 5.2);
        const netStr = joinGlyphsToText(netItems, 5.2);

        // Parse qty + unit from qtyStr (e.g. "36,00 ΤΕΜ" or "100,00 ΜΕΤ"), OR default qty=1 for handmade Code|Desc|Price tables!
        const qtyTokens = qtyStr.split(/\s+/).filter(Boolean);
        let qtyVal = NaN;
        let unitVal = '';
        for (const tok of qtyTokens) {
          if (isNaN(qtyVal) && /^\d[\d.,]*$/.test(tok)) {
            qtyVal = parseGrNumber(tok);
          } else if (!unitVal && UNIT_RE.test(tok)) {
            unitVal = tok.replace(/\.$/, '').toUpperCase();
          }
        }
        const pNumsPreview = (priceStr.match(/\d[\d.,]*/g) || []).map(parseGrNumber).filter((n) => !isNaN(n) && n >= 0);
        if (!hasQtyCol && isNaN(qtyVal) && (pNumsPreview.length > 0 || codeStr)) {
          qtyVal = 1;
        }

        const isContinuation = !codeStr && isNaN(qtyVal) && descStr && lastItem && Math.abs(row.y - lastItemY) <= 22;
        if (isContinuation) {
          lastItem.rawDesc = (lastItem.rawDesc + ' ' + descStr).trim();
          lastItem.description = lastItem.rawDesc;
          lastItemY = row.y;
          continue;
        }

        if (!(qtyVal > 0) || (!codeStr && !descStr)) continue;

        // Determine discounted net unit price: prefer Καθαρή Αξία / Ποσότητα (exact after discounts!), else Price column
        let unitNetPrice = 0;
        const netNums = (netStr.match(/\d[\d.,]*/g) || []).map(parseGrNumber).filter((n) => !isNaN(n) && n >= 0);
        if (netNums.length > 0 && netNums[0] > 0 && hasQtyCol) {
          unitNetPrice = Math.round((netNums[0] / qtyVal) * 10000) / 10000;
        } else {
          const pNums = pNumsPreview;
          if (pNums.length >= 2 && pNums[1] > 0 && pNums[1] < 100 && hasQtyCol) {
            unitNetPrice = Math.round(pNums[0] * (1 - pNums[1] / 100) * 10000) / 10000;
          } else if (pNums.length >= 1) {
            unitNetPrice = Math.round(pNums[0] * 10000) / 10000;
          }
        }

        // Cross-check against Master Price Catalog ONLY by EXACT code match — NEVER overwrite description/code with fuzzy catalog items!
        let catHit = codeStr ? (catByCode.get(Xlsx.normalizeText(codeStr)) || null) : null;
        if (!catHit && codeStr.startsWith('V') && codeStr.length >= 5) {
          catHit = catByCode.get(Xlsx.normalizeText(codeStr.slice(1))) || null;
        }

        const entry = {
          code: codeStr || (catHit && catHit.code) || '',
          rawDesc: descStr,
          description: descStr || (catHit && catHit.description) || codeStr,
          qty: qtyVal,
          unit: unitVal || (catHit && catHit.unit) || 'ΤΕΜ',
          unitNetPrice: unitNetPrice > 0 ? unitNetPrice : (catHit ? Number(catHit.netPrice || 0) : 0),
          matchedCatalog: Boolean(catHit)
        };
        extracted.push(entry);
        lastItem = entry;
        lastItemY = row.y;
      }
    }

    return extracted.map(({ rawDesc, ...clean }) => clean);
  }

  function parseOfflineInvoiceTextToItems(text) {
    // Parse ACTUAL line items directly from plain PDF text (e.g. handmade PDF: "CODE  DESCRIPTION  12,50 €" or "DESCRIPTION  3  4,20").
    // NEVER replace an item's code/description with a fuzzy-matched existing warehouse item!
    const st = S.get();
    const catItems = (st.catalog && st.catalog.items) || [];
    const catByCode = new Map();
    catItems.forEach((c) => {
      if (c && c.code) catByCode.set(Xlsx.normalizeText(c.code), c);
    });

    const lines = String(text || '').split(/\r?\n/).map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l.length >= 4);
    const results = [];
    const seen = new Set();
    const SKIP_RE = /(?:^|\s)(?:συνολο|υποσυνολο|πληρωτεο|φ\.?π\.?α\.?|α\.?φ\.?μ\.?|iban|σελιδα|ημερομηνια|τιμολογιο|δελτιο|παραστατικο|εκδοση|προηγουμεν|νεο\s*υπολ|υπολοιπο|κωδικοσ\s+περιγραφ|περιγραφη\s+τιμη|https?:\/\/)/i;
    const UNIT_TOK = /^(?:ΤΕΜ|ΤΕΜ\.|ΜΕΤ|ΜΕΤ\.|Μ|Μ\.|ΚΟΥ|ΤΜΧ|ΣΕΤ|ΚΙΒ|ΖΕΥΓ|ΠΚΤ|ΡΛ|ΡΟΛ|PCS|SET|BOX)$/i;

    lines.forEach((line) => {
      const normLine = Xlsx.normalizeText(line);
      if (SKIP_RE.test(normLine)) return;

      // Must end with a price/number (optionally followed by € or unit)
      const tailPriceM = line.match(/^(.*?)\s+(\d{1,3}(?:\.\d{3})*,\d{2}|\d+[.,]\d{1,4})\s*€?\s*$/);
      if (!tailPriceM) return;

      const unitPrice = parseGrNumber(tailPriceM[2]);
      if (isNaN(unitPrice) || unitPrice <= 0 || unitPrice > 50000) return;

      let left = tailPriceM[1].trim();
      if (left.length < 3) return;

      // Optional trailing unit token or quantity right before the unit price
      let qty = 1;
      let unit = 'ΤΕΜ';
      const leftToks = left.split(/\s+/);
      if (leftToks.length >= 2 && UNIT_TOK.test(leftToks[leftToks.length - 1])) {
        unit = leftToks.pop().replace(/\.$/, '').toUpperCase();
      }
      if (leftToks.length >= 2 && /^\d+(?:[.,]\d+)?$/.test(leftToks[leftToks.length - 1])) {
        const qCand = parseGrNumber(leftToks[leftToks.length - 1]);
        if (qCand > 0 && qCand <= 10000) {
          qty = qCand;
          leftToks.pop();
        }
      }
      if (leftToks.length >= 2 && UNIT_TOK.test(leftToks[leftToks.length - 1])) {
        unit = leftToks.pop().replace(/\.$/, '').toUpperCase();
      }

      // Optional leading code token (alphanumeric containing at least 1 digit, e.g. 10234, AB-123, MKN516, V10293)
      let code = '';
      if (leftToks.length >= 2 && /^[A-Za-zΑ-Ωα-ω0-9._\-\/]{2,20}$/.test(leftToks[0]) && /\d/.test(leftToks[0])) {
        code = leftToks.shift();
      }
      const desc = leftToks.join(' ').replace(/^[\-–—|:\s]+|[\-–—|:\s]+$/g, '').trim();
      if (desc.length < 2 && !code) return;
      if (/^[\d.,\s€%-]+$/.test(desc) && !code) return;

      const catHit = code ? (catByCode.get(Xlsx.normalizeText(code)) || null) : null;
      const key = `${Xlsx.normalizeText(code)}|${Xlsx.normalizeText(desc)}|${unitPrice}`;
      if (seen.has(key)) return;
      seen.add(key);

      results.push({
        code: code || (catHit && catHit.code) || '',
        description: desc || (catHit && catHit.description) || code,
        qty,
        unit: unit || (catHit && catHit.unit) || 'ΤΕΜ',
        unitNetPrice: Math.round(unitPrice * 10000) / 10000,
        matchedCatalog: Boolean(catHit)
      });
    });

    return results;
  }

  function arrayBufferToBase64(ab) {
    const u8 = new Uint8Array(ab);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) {
      bin += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function extractInvoiceAccountMeta(pages, fileName) {
    const allLines = [];
    (pages || []).forEach((rows) => {
      (rows || []).forEach((r) => {
        const txt = joinGlyphsToText(r.items, 5.0);
        if (txt) allLines.push(txt);
      });
    });
    const fullText = allLines.join('\n');
    const normFull = Xlsx.normalizeText(fullText);

    // 1. Detect Invoice Date (DD/MM/YYYY or YYYY-MM-DD)
    let invoiceDate = '';
    const fnDateM = String(fileName || '').match(/(20\d{2}-\d{2}-\d{2})/);
    if (fnDateM) invoiceDate = fnDateM[1];
    if (!invoiceDate) {
      const dm = fullText.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2})\b/);
      if (dm) invoiceDate = `${dm[3]}-${dm[2].padStart(2, '0')}-${dm[1].padStart(2, '0')}`;
    }

    // 2. Detect Invoice Number (e.g. ΤΔΑ 22526)
    let invoiceNo = '';
    const fnNoM = String(fileName || '').match(/(?:ΤΔΑ|ΤΙΜ|ΤΠΥ)[_\-\s]*(\d{2,10})/i);
    if (fnNoM) invoiceNo = fnNoM[0].replace(/_/g, ' ');
    else {
      const nm = fullText.match(/(?:Τ\.?Δ\.?Α\.?|ΤΙΜΟΛΟΓΙΟ[^\n]{0,20}?)\s*(?:ΑΡ\.?\s*)?([Α-ΩA-Z]?\s*\d{3,9})/i);
      if (nm) invoiceNo = nm[1].trim();
    }

    // 3. Detect Supplier Name (issuer at top of invoice, ignoring recipient Νεκτάριος Τομπούδης / Στοιχεία Πελάτη)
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
      for (let i = 0; i < Math.min(allLines.length, 12); i++) {
        const l = allLines[i].trim();
        const nl = Xlsx.normalizeText(l);
        if (l.length < 4 || l.length > 70) continue;
        if (/τομπουδ|νεκταρ|τιμολογ|δελτιο|αποστολ|ημερομην|α\.?φ\.?μ|πελατ|παραστατ|σελιδα|https?:\/\//i.test(nl)) continue;
        if (/(?:α\.?ε\.?|ε\.?π\.?ε\.?|ι\.?κ\.?ε\.?|ο\.?ε\.?|ε\.?ε\.?|υλικ|ηλεκτρ)/i.test(l)) {
          supplier = l.slice(0, 48);
          break;
        }
      }
    }

    // 4. Detect Payment Terms (Επί Πιστώσει vs Μετρητοίς / Κάρτα / Τράπεζα) & Electrical Supplier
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

    // 5. Detect Account Balance («Νέο Υπόλοιπο», «Υπόλοιπο Λογαριασμού», «Νέο Υπόλ.», «Τρέχον Υπόλοιπο») AND Invoice Total
    let accountBalance = 0;
    let invoiceTotal = 0;
    const numRe = /(\d{1,3}(?:\.\d{3})*,\d{2}|\d+[.,]\d{2})/g;
    const accBalRe = /(?:νεο\s*υπολ|τρεχον\s*υπολ|τελικ[α-ω]*\s*υπολ|χρεωστικ[α-ω]*\s*υπολ|συνολ[α-ω]*\s*υπολ|υπολ[α-ω.]*\s*(?:λογαριασμ|λογ\.?|πελατ|συνολ|τρεχ|χρεωσ))/;
    for (let i = allLines.length - 1; i >= 0; i--) {
      const l = allLines[i];
      const nl = Xlsx.normalizeText(l);
      if (!(accountBalance > 0) && accBalRe.test(nl)) {
        const matches = l.match(numRe);
        if (matches && matches.length > 0) {
          const val = parseGrNumber(matches[matches.length - 1]);
          if (!isNaN(val) && val > 0) accountBalance = val;
        }
        for (let off = 1; !(accountBalance > 0) && off <= 2 && i + off < allLines.length; off++) {
          const m2 = allLines[i + off].match(numRe);
          if (m2 && m2.length > 0) {
            const val2 = parseGrNumber(m2[m2.length - 1]);
            if (!isNaN(val2) && val2 > 0) accountBalance = val2;
          }
        }
      }
      if (!(invoiceTotal > 0) && /(?:πληρωτε[α-ω]*\s*ποσ|τελικ[α-ω]*\s*(?:συνολ|πληρωτ)|γενικ[α-ω]*\s*συνολ|συνολ[α-ω]*\s*(?:τιμολογ|αξιασ|παραστατ|πληρωτ)|τελικη\s*αξια|συνολικη\s*αξια)/.test(nl) && !/υπολοιπ/.test(nl)) {
        const mTot = l.match(numRe);
        if (mTot && mTot.length > 0) {
          const vt = parseGrNumber(mTot[mTot.length - 1]);
          if (!isNaN(vt) && vt > 0) invoiceTotal = vt;
        }
        if (!(invoiceTotal > 0) && i + 1 < allLines.length) {
          const mTot2 = allLines[i + 1].match(numRe);
          if (mTot2 && mTot2.length > 0) {
            const vt2 = parseGrNumber(mTot2[mTot2.length - 1]);
            if (!isNaN(vt2) && vt2 > 0) invoiceTotal = vt2;
          }
        }
      }
    }

    return {
      supplier: supplier || (fileName ? String(fileName).replace(/\.pdf$/i, '').slice(0, 32) : 'Προμηθευτής'),
      isElectricalSupplier,
      paymentTerms,
      paymentMethodLabel,
      accountBalance: Math.round(accountBalance * 100) / 100,
      invoiceTotal: Math.round(invoiceTotal * 100) / 100,
      invoiceDate: invoiceDate || S.todayISO(),
      invoiceNo
    };
  }

  async function analyzeInvoicePdf(file, apiKey, onProgress) {
    const report = (pct, msg) => { if (typeof onProgress === 'function') onProgress(pct, msg); };
    report(12, `📄 Φόρτωση PDF «${file && file.name ? file.name : 'τιμολογίου'}»…`);
    const ab = await file.arrayBuffer();

    // Path 1: 100% Offline pure-JS Greek ERP / Impact PDF Decoder (instant, free, ZERO API Key needed!)
    try {
      report(32, '🔎 Αποσυμπίεση & ανάγνωση σελίδων PDF (Offline)…');
      const pages = await extractPdfStructuredPagesOffline(ab);
      report(56, '🧾 Εντοπισμός ειδών, τιμών & υπολοίπου προμηθευτή…');
      const invoiceMeta = extractInvoiceAccountMeta(pages, file && file.name);
      const structuredItems = parseStructuredInvoicePages(pages);
      if (structuredItems.length > 0) {
        report(100, `✅ Αναγνωρίστηκαν ${structuredItems.length} υλικά από πίνακα PDF!`);
        return { items: structuredItems, method: 'offline_pdf_table', invoiceMeta };
      }
      report(64, '📝 Ανάγνωση απλών γραμμών κειμένου PDF…');
      const plainText = pages.map((rows) => rows.map((r) => joinGlyphsToText(r.items, 4)).join('\n')).join('\n');
      const fallbackItems = parseOfflineInvoiceTextToItems(plainText);
      if (fallbackItems.length > 0) {
        report(100, `✅ Αναγνωρίστηκαν ${fallbackItems.length} υλικά από κείμενο PDF!`);
        return { items: fallbackItems, method: 'offline_pdf_text', extractedTextLen: plainText.length, invoiceMeta };
      }
    } catch (offlineErr) {
      console.warn('Offline PDF parse fallback:', offlineErr);
    }

    // Path 2: Gemini Flash direct PDF Vision (for scanned image-only PDFs if user provided API key)
    if (apiKey && typeof navigator !== 'undefined' && navigator.onLine !== false) {
      if (ab.byteLength > 15 * 1024 * 1024) {
        throw new Error('Το PDF είναι πάνω από 15 MB — επιλέξτε μικρότερο αρχείο ή φωτογραφία.');
      }
      report(70, '🤖 Σκαναρισμένο PDF — αποστολή για ανάγνωση με Gemini AI…', 93);
      const b64 = arrayBufferToBase64(ab);
      const items = await callGeminiInlineData('application/pdf', b64, apiKey, 'invoice');
      report(100, `✅ Gemini AI εντόπισε ${items.length} υλικά!`);
      return { items, method: 'gemini_pdf', invoiceMeta: items.invoiceMeta || null };
    }

    report(100, '⚠️ Ολοκληρώθηκε ο έλεγχος PDF (0 υλικά).');
    return { items: [], method: 'offline_pdf_empty', extractedTextLen: 0 };
  }

  // In-app Live Photo Camera (no external app switching needed!)
  async function startPhotoCamera(videoEl, onError) {
    stopCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      if (onError) onError('Η ενσωματωμένη κάμερα δεν υποστηρίζεται εδώ — χρησιμοποιήστε «Επιλογή Φωτογραφίας».');
      return false;
    }
    try {
      activeStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 }, height: { ideal: 1200 } },
        audio: false
      });
      videoEl.srcObject = activeStream;
      await videoEl.play();
      return true;
    } catch (err) {
      stopCamera();
      if (onError) onError('Δεν δόθηκε πρόσβαση στην κάμερα: ' + (err.message || ''));
      return false;
    }
  }

  function capturePhotoFromVideo(videoEl, maxDim, quality) {
    if (!videoEl || !videoEl.videoWidth) return null;
    let w = videoEl.videoWidth;
    let h = videoEl.videoHeight;
    const lim = maxDim || 1400;
    if (w > lim || h > lim) {
      if (w >= h) { h = Math.round((h * lim) / w); w = lim; }
      else { w = Math.round((w * lim) / h); h = lim; }
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').drawImage(videoEl, 0, 0, w, h);
    return c.toDataURL('image/jpeg', quality || 0.86);
  }

  // Free built-in Tesseract.js OCR fallback (Greek + English) when no Gemini API Key is configured
  function loadTesseractScript() {
    if (typeof window !== 'undefined' && window.Tesseract) return Promise.resolve(window.Tesseract);
    return new Promise((resolve, reject) => {
      const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
      sc.onload = () => (window.Tesseract ? resolve(window.Tesseract) : reject(new Error('Tesseract missing')));
      sc.onerror = () => reject(new Error('Αδυναμία φόρτωσης OCR (εκτός σύνδεσης)'));
      document.head.appendChild(sc);
    });
  }

  function parseOcrTextToMaterial(rawText) {
    const lines = String(rawText || '')
      .split(/\r?\n/)
      .map((l) => l.replace(/\s+/g, ' ').trim())
      .filter((l) => l.length >= 2);
    const fullText = lines.join(' ');
    if (!fullText) return null;

    // 1. Try to extract an electrical/manufacturer/supplier code (alphanumeric with digits, 4-18 chars)
    let detectedCode = '';
    const codeCandidates = fullText.match(/\b(?:[A-Z]{1,4}[-.\s]?\d{2,8}[A-Z0-9-]*|\d{1,3}-\d{2,4}-\d{2,5}|\d{5,13})\b/g) || [];
    for (let i = 0; i < codeCandidates.length; i++) {
      const cand = codeCandidates[i].replace(/\s+/g, '');
      if (/^(?:202\d|19\d\d|230V|400V|50HZ|60HZ|IP\d{2})$/i.test(cand)) continue;
      detectedCode = cand;
      break;
    }

    // 2. Pick meaningful descriptive lines (ignoring pure punctuation/tiny noise)
    const descLines = lines.filter((l) => l.replace(/[^A-Za-zΑ-Ωα-ωάέήίόύώΆΈΉΊΌΎΏ0-9]/g, '').length >= 3);
    let rawDesc = descLines.slice(0, 3).join(' • ').slice(0, 120).trim();
    const isCable = /καλωδ|nya|nym|nyy|h07v|σπιραλ|σωλην|\d\s*[xχ]\s*\d/i.test(Xlsx.normalizeText(rawDesc));
    const unit = isCable ? 'Μ' : 'ΤΕΜ';

    const enriched = enrichDetectedItems([{
      code: detectedCode,
      description: rawDesc || detectedCode,
      qty: 1,
      unit,
      unitNetPrice: 0
    }]);
    return enriched[0] || {
      code: detectedCode,
      description: rawDesc,
      category: S.suggestCategoryFromText ? S.suggestCategoryFromText(rawDesc, detectedCode) : '',
      qty: 1,
      unit,
      unitNetPrice: 0,
      matchedCatalog: false
    };
  }

  async function analyzePhotoWithOcr(jpegDataUrl, onProgress) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return null;
    }
    const T = await loadTesseractScript();
    const res = await T.recognize(jpegDataUrl, 'ell+eng', {
      logger: (m) => {
        if (onProgress && m && m.status === 'recognizing text' && typeof m.progress === 'number') {
          onProgress(Math.round(m.progress * 100));
        }
      }
    });
    const text = (res && res.data && res.data.text) || '';
    const item = parseOcrTextToMaterial(text);
    return item ? Object.assign(item, { rawOcrText: text }) : null;
  }

  return {
    stopCamera,
    hasBarcodeDetector,
    resizeImageToJpeg,
    matchScannedCode,
    detectBarcodeInImageDataUrl,
    startLiveQrScanner,
    startPhotoCamera,
    capturePhotoFromVideo,
    parseOcrTextToMaterial,
    analyzePhotoWithOcr,
    discoverGeminiFlashModels,
    analyzePhotoWithGemini,
    analyzeInvoicePdf
  };
})();
