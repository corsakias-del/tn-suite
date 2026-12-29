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
      let catHit = null;
      if (rawCode) {
        catHit = catItems.find((c) => Xlsx.normalizeText(c.code) === Xlsx.normalizeText(rawCode)) || null;
      }
      if (!catHit && (rawCode || rawDesc)) {
        const fuzzy = Xlsx.suggestCatalog(`${rawCode} ${rawDesc}`, catItems, 1);
        if (fuzzy.length > 0) catHit = fuzzy[0];
      }
      const parsedPrice = Number(String(entry.unitNetPrice || entry.unitPrice || 0).replace(',', '.')) || 0;
      return {
        code: (catHit && catHit.code) || rawCode,
        description: (catHit && catHit.description) || rawDesc || rawCode || 'Υλικό Παραλαβής',
        qty: Number(String(entry.qty || 1).replace(',', '.')) > 0 ? Number(String(entry.qty).replace(',', '.')) : 1,
        unit: (catHit && catHit.unit) || String(entry.unit || 'ΤΕΜ').trim() || 'ΤΕΜ',
        unitNetPrice: parsedPrice > 0 ? parsedPrice : (catHit ? Number(catHit.netPrice || 0) : 0),
        matchedCatalog: Boolean(catHit)
      };
    }).filter((x) => x.description || x.code);
  }

  function buildVisionPrompt(mode) {
    if (mode === 'invoice') {
      return (
        'Είσαι βοηθός ηλεκτρολόγου μηχανικού. Διαβάζεις ελληνικό Τιμολόγιο Πώλησης ή Δελτίο Αποστολής ηλεκτρολογικού υλικού ' +
        '(από φωτογραφία ή PDF). Εξήγαγε ΟΛΕΣ τις γραμμές υλικών του πίνακα ειδών.\n' +
        'Αγνόησε στοιχεία εκδότη/πελάτη, ΑΦΜ, IBAN, υποσύνολα, ΦΠΑ, γενικό σύνολο.\n' +
        'Επίστρεψε ΜΟΝΟ καθαρό JSON array (χωρίς markdown fences) της μορφής:\n' +
        '[{"code":"κωδικός είδους αν υπάρχει αλλιώς κενό","description":"περιγραφή υλικού","qty":10,"unit":"ΤΕΜ ή ΜΕΤ","unitNetPrice":0.00}]\n' +
        'Η unitNetPrice να είναι η καθαρή τιμή μονάδας (προ ΦΠΑ, μετά την έκπτωση αν φαίνεται) ή 0 αν είναι Δελτίο Αποστολής χωρίς τιμές.'
      );
    }
    return (
      'Είσαι βοηθός ηλεκτρολόγου μηχανικού. Δες τη φωτογραφία (ετικέτα υλικού, κουτί, ραγοϋλικό, καλώδιο, τιμολόγιο ή δελτίο αποστολής) ' +
      'και εντόπισε ΟΛΑ τα ηλεκτρολογικά υλικά που φαίνονται.\n' +
      'Επίστρεψε ΜΟΝΟ καθαρό JSON array (χωρίς markdown fences) της μορφής:\n' +
      '[{"code":"κωδικός κατασκευαστή ή εμπόρου αν φαίνεται αλλιώς κενό","description":"τύπος και περιγραφή υλικού στα ελληνικά/τεχνικά","qty":1,"unit":"ΤΕΜ ή ΜΕΤ","unitNetPrice":0}]\n' +
      'Αν βλέπεις τιμολόγιο ή δελτίο αποστολής με πολλές γραμμές, βάλε κάθε γραμμή ως ξεχωριστό αντικείμενο με την ποσότητα και την καθαρή τιμή μονάδας της.'
    );
  }

  async function callGeminiInlineData(mimeType, base64Data, apiKey, mode) {
    if (!apiKey) throw new Error('Δεν έχει καταχωρηθεί Gemini API Key');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Είστε Offline — το αρχείο μπήκε στην ουρά για ανάλυση μόλις βρείτε δίκτυο');
    }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: buildVisionPrompt(mode) },
            { inline_data: { mime_type: mimeType, data: base64Data } }
          ]
        }],
        generationConfig: { temperature: 0.1 }
      })
    });

    if (!resp.ok) {
      const txt = await resp.text().catch(() => '');
      throw new Error(`Σφάλμα Gemini API (${resp.status}): ${txt.slice(0, 120)}`);
    }

    const json = await resp.json();
    const rawText = (json.candidates && json.candidates[0] && json.candidates[0].content && json.candidates[0].content.parts || [])
      .map((p) => p.text || '')
      .join('\n')
      .trim();

    const cleaned = rawText.replace(/^```json\s*/i, '').replace(/^```\s*/i, '').replace(/```\s*$/i, '').trim();
    const arrMatch = cleaned.match(/\[[\s\S]*\]/);
    const parsed = JSON.parse(arrMatch ? arrMatch[0] : cleaned);
    if (!Array.isArray(parsed)) throw new Error('Μη αναμενόμενη απάντηση AI');
    return enrichDetectedItems(parsed);
  }

  // Analyze photo (label or full invoice page) using Gemini 2.5 Flash Vision API
  async function analyzePhotoWithGemini(jpegDataUrl, apiKey, mode) {
    const base64 = jpegDataUrl.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    return callGeminiInlineData('image/jpeg', base64, apiKey, mode || 'photo');
  }

  // Pure-JS Offline PDF Text Extractor (supports raw & FlateDecode streams via native DecompressionStream)
  function bytesToLatin1(u8) {
    let out = '';
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) {
      out += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return out;
  }

  async function inflateDeflateBytes(u8) {
    if (typeof DecompressionStream === 'undefined') return null;
    for (const fmt of ['deflate', 'deflate-raw']) {
      try {
        const ds = new DecompressionStream(fmt);
        const w = ds.writable.getWriter();
        w.write(u8);
        w.close();
        const ab = await new Response(ds.readable).arrayBuffer();
        return new Uint8Array(ab);
      } catch (e) {}
    }
    return null;
  }

  function extractPdfTextTokens(contentStr) {
    const pieces = [];
    // Extract literal strings inside (...) Tj or inside [...] TJ
    const re = /\((?:\\.|[^\\()])*\)/g;
    let m;
    while ((m = re.exec(contentStr)) !== null) {
      const inner = m[0].slice(1, -1)
        .replace(/\\n/g, '\n')
        .replace(/\\r/g, '\n')
        .replace(/\\t/g, ' ')
        .replace(/\\\(/g, '(')
        .replace(/\\\)/g, ')')
        .replace(/\\\\/g, '\\');
      if (inner.trim()) pieces.push(inner);
    }
    return pieces.join(' ');
  }

  async function extractTextFromPdfOffline(arrayBuffer) {
    const u8 = new Uint8Array(arrayBuffer);
    const raw = bytesToLatin1(u8);
    const chunks = [];
    const streamRe = /stream[\r\n]+([\s\S]*?)[\r\n]*endstream/g;
    let m;
    while ((m = streamRe.exec(raw)) !== null) {
      const start = m.index + m[0].indexOf(m[1]);
      const end = start + m[1].length;
      const slice = u8.subarray(start, end);
      const headerWindow = raw.slice(Math.max(0, m.index - 220), m.index);
      let decodedStr = '';
      if (/FlateDecode/i.test(headerWindow)) {
        const inf = await inflateDeflateBytes(slice);
        if (inf) {
          try { decodedStr = new TextDecoder('utf-8', { fatal: false }).decode(inf); }
          catch (e) { decodedStr = bytesToLatin1(inf); }
        }
      } else {
        decodedStr = m[1];
      }
      if (decodedStr && (decodedStr.includes('Tj') || decodedStr.includes('TJ'))) {
        chunks.push(extractPdfTextTokens(decodedStr));
      }
    }
    return chunks.join('\n').replace(/\s{2,}/g, '\n');
  }

  function parseOfflineInvoiceTextToItems(text) {
    const st = S.get();
    const catItems = (st.catalog && st.catalog.items) || [];
    const lines = String(text || '').split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length >= 3);
    const results = [];
    const seen = new Set();

    // Quick code map for exact matches
    const codeList = catItems.filter((c) => c.code && c.code.length >= 3);

    lines.forEach((line) => {
      const normLine = Xlsx.normalizeText(line);
      if (/συνολο|φπα|αφμ|iban|υποσυνολο|πληρωτεο|εκδοση/.test(normLine)) return;
      // Look for catalog code inside line
      let hit = codeList.find((c) => {
        const nc = Xlsx.normalizeText(c.code);
        return nc.length >= 3 && new RegExp(`(^|\\s)${nc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\s|$)`).test(normLine);
      }) || null;

      if (!hit && normLine.length >= 8) {
        const sug = Xlsx.suggestCatalog(line, catItems, 1);
        if (sug.length > 0 && sug[0]._score >= 28) hit = sug[0];
      }
      if (!hit) return;

      // Extract first plausible quantity number (not part of wire cross-section like 3x1.5)
      const cleanedForQty = line.replace(/\d+\s*[xχX×]\s*\d+(?:[.,]\d+)?/g, ' ');
      const nums = (cleanedForQty.match(/\b\d+(?:[.,]\d+)?\b/g) || [])
        .map((n) => Number(n.replace(',', '.')))
        .filter((n) => n > 0 && n < 50000);
      const qty = nums.length > 0 ? nums[0] : 1;
      const key = `${hit.code}|${qty}`;
      if (seen.has(key)) return;
      seen.add(key);

      results.push({
        code: hit.code,
        description: hit.description,
        qty,
        unit: hit.unit || 'ΤΕΜ',
        unitNetPrice: Number(hit.netPrice) || 0,
        matchedCatalog: true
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

  async function analyzeInvoicePdf(file, apiKey) {
    const ab = await file.arrayBuffer();

    // Path 1: Gemini 2.5 Flash direct PDF reading (highest accuracy for both digital & scanned Greek invoices!)
    if (apiKey && typeof navigator !== 'undefined' && navigator.onLine !== false) {
      if (ab.byteLength > 15 * 1024 * 1024) {
        throw new Error('Το PDF είναι πάνω από 15 MB — επιλέξτε μικρότερο αρχείο ή φωτογραφία.');
      }
      const b64 = arrayBufferToBase64(ab);
      const items = await callGeminiInlineData('application/pdf', b64, apiKey, 'invoice');
      return { items, method: 'gemini_pdf' };
    }

    // Path 2: 100% Offline pure-JS PDF text extractor + Master Catalog matching
    const text = await extractTextFromPdfOffline(ab);
    const offlineItems = parseOfflineInvoiceTextToItems(text);
    return { items: offlineItems, method: 'offline_pdf_text', extractedTextLen: text.length };
  }

  return {
    stopCamera,
    hasBarcodeDetector,
    resizeImageToJpeg,
    matchScannedCode,
    detectBarcodeInImageDataUrl,
    startLiveQrScanner,
    analyzePhotoWithGemini,
    analyzeInvoicePdf
  };
})();
