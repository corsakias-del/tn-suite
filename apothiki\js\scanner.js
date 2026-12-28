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

  // Analyze photo using Gemini 2.5 Flash Vision API (requires user's Gemini API key + online)
  async function analyzePhotoWithGemini(jpegDataUrl, apiKey) {
    if (!apiKey) throw new Error('Δεν έχει καταχωρηθεί Gemini API Key');
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new Error('Είστε Offline — η φωτογραφία αποθηκεύτηκε για ανάλυση μόλις βρείτε δίκτυο');
    }

    const base64 = jpegDataUrl.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '');
    const prompt =
      'Είσαι βοηθός ηλεκτρολόγου μηχανικού. Δες τη φωτογραφία (ετικέτα υλικού, κουτί, ραγοϋλικό, καλώδιο ή δελτίο αποστολής) ' +
      'και εντόπισε ΟΛΑ τα ηλεκτρολογικά υλικά που φαίνονται.\n' +
      'Επίστρεψε ΜΟΝΟ καθαρό JSON array (χωρίς markdown fences) της μορφής:\n' +
      '[{"code":"κωδικός κατασκευαστή ή εμπόρου αν φαίνεται αλλιώς κενό","description":"τύπος και περιγραφή υλικού στα ελληνικά/τεχνικά","qty":1,"unit":"ΤΕΜ ή ΜΕΤ"}]\n' +
      'Αν βλέπεις δελτίο αποστολής με πολλές γραμμές, βάλε κάθε γραμμή ως ξεχωριστό αντικείμενο με την ποσότητά της.';

    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [
            { text: prompt },
            { inline_data: { mime_type: 'image/jpeg', data: base64 } }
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

    const st = S.get();
    const catItems = (st.catalog && st.catalog.items) || [];

    return parsed.map((entry) => {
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
      return {
        code: (catHit && catHit.code) || rawCode,
        description: (catHit && catHit.description) || rawDesc || rawCode || 'Υλικό από Φωτογραφία',
        qty: Number(entry.qty) > 0 ? Number(entry.qty) : 1,
        unit: (catHit && catHit.unit) || String(entry.unit || 'ΤΕΜ').trim() || 'ΤΕΜ',
        unitNetPrice: catHit ? Number(catHit.netPrice || 0) : 0,
        matchedCatalog: Boolean(catHit)
      };
    });
  }

  return {
    stopCamera,
    hasBarcodeDetector,
    resizeImageToJpeg,
    matchScannedCode,
    detectBarcodeInImageDataUrl,
    startLiveQrScanner,
    analyzePhotoWithGemini
  };
})();
