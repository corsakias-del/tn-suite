/* =========================================================
   Offline Pure-JS .xlsx / .csv Reader + Smart Greek Electrical
   Fuzzy Matcher + Learned Alias Dictionary (Zero CDNs!)
   ========================================================= */

window.MaterialCatalog = (function () {
  /* ---------------- Normalization & Fuzzy Matching ---------------- */
  const GR_TO_LATIN_PAIRS = [
    [/νυμ/g, 'nym'],
    [/νυαφ/g, 'nyaf'],
    [/νυα/g, 'nya'],
    [/νυυ/g, 'nyy'],
    [/υτπ/g, 'utp'],
    [/στπ/g, 'stp'],
    [/λεντ/g, 'led'],
    [/τηβι/g, 'tv'],
    [/τβ/g, 'tv'],
    [/πvc/g, 'pvc'],
    [/πετ/g, 'pet'],
    [/κατ5/g, 'cat5'],
    [/κατ6/g, 'cat6'],
    [/×/g, 'x'],
    [/\*/g, 'x']
  ];

  function normalizeText(str) {
    if (!str) return '';
    let s = String(str)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '') // strip Greek & Latin accents
      .replace(/ς/g, 'σ');

    // Normalize decimal commas between digits (e.g. 3x2,5 -> 3x2.5)
    s = s.replace(/(\d),(\d)/g, '$1.$2');
    // Normalize Greek chi between digits (e.g. 3χ2.5 -> 3x2.5)
    s = s.replace(/(\d)χ(\d)/g, '$1x$2');

    GR_TO_LATIN_PAIRS.forEach(([re, rep]) => {
      s = s.replace(re, rep);
    });

    // Replace punctuation with spaces (keep dots inside numbers and hyphens in codes)
    s = s.replace(/[^\p{L}\p{N}.x/-]+/gu, ' ').replace(/\s+/g, ' ').trim();
    return s;
  }

  function tokenize(str) {
    const norm = normalizeText(str);
    if (!norm) return [];
    return norm.split(/\s+/).filter((t) => t.length >= 1);
  }

  function parseMonthYearScore(my) {
    if (!my) return 0;
    const m = String(my).trim().match(/(\d{1,2})\s*[\/.-]\s*(\d{4})/);
    if (m) return Number(m[2]) * 100 + Number(m[1]);
    const iso = String(my).trim().match(/(\d{4})[\/.-](\d{1,2})/);
    if (iso) return Number(iso[1]) * 100 + Number(iso[2]);
    return 0;
  }

  function suggestMatches(query, catalogItems, aliases, limit) {
    const maxRes = limit || 6;
    const normQ = normalizeText(query);
    if (!normQ || !Array.isArray(catalogItems) || catalogItems.length === 0) return [];

    const qTokens = tokenize(query);
    const aliasMap = aliases || {};

    // Check learned aliases for exact or partial match
    let exactAliasCode = aliasMap[normQ] || null;
    const relatedAliasCodes = new Set();
    if (exactAliasCode) relatedAliasCodes.add(exactAliasCode);
    Object.keys(aliasMap).forEach((aliasKey) => {
      if (aliasKey === normQ || (normQ.length >= 3 && (aliasKey.includes(normQ) || normQ.includes(aliasKey)))) {
        relatedAliasCodes.add(aliasMap[aliasKey]);
      }
    });

    const scored = [];
    for (let i = 0; i < catalogItems.length; i++) {
      const item = catalogItems[i];
      const normCode = normalizeText(item.code);
      const normDesc = normalizeText(item.description);
      const normNote = normalizeText(item.note);
      const normCat = normalizeText(item.category);
      const normPack = normalizeText(item.packaging);
      const haystack = `${normCode} ${normDesc} ${normNote} ${normCat} ${normPack}`;

      let score = 0;
      let isAliasMatch = false;

      if (exactAliasCode && item.code === exactAliasCode) {
        score += 120;
        isAliasMatch = true;
      } else if (relatedAliasCodes.has(item.code)) {
        score += 65;
        isAliasMatch = true;
      }

      if (normCode === normQ) score += 110;
      else if (normCode && normCode.startsWith(normQ)) score += 60;
      else if (normDesc === normQ) score += 100;
      else if (normDesc.includes(normQ)) score += 55;

      let matchedTokens = 0;
      for (let t = 0; t < qTokens.length; t++) {
        const tok = qTokens[t];
        if (normCode === tok) {
          score += 35;
          matchedTokens++;
        } else if (normDesc.includes(tok)) {
          score += tok.includes('x') || /\d/.test(tok) ? 26 : 18;
          matchedTokens++;
        } else if (normNote.includes(tok)) {
          score += 16;
          matchedTokens++;
        } else if (haystack.includes(tok)) {
          score += 10;
          matchedTokens++;
        }
      }

      if (qTokens.length > 0 && matchedTokens === qTokens.length) {
        score += 25; // All query words matched!
      }

      if (score >= 16) {
        // Tiny recency tie-breaker (prefer most recent month/year)
        const recencyBonus = parseMonthYearScore(item.monthYear) / 1000000;
        scored.push({
          item,
          score: score + recencyBonus,
          confidence: Math.min(99, Math.round((score / (isAliasMatch ? 120 : 95)) * 100)),
          isAliasMatch
        });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, maxRes);
  }

  /* ---------------- Pure-JS Browser ZIP + XLSX Parser ---------------- */
  async function inflateRawBrowser(u8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Ο browser δεν υποστηρίζει DecompressionStream. Αποθηκεύστε το Excel ως CSV.');
    }
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([u8]).stream().pipeThrough(ds);
    const ab = await new Response(stream).arrayBuffer();
    return new Uint8Array(ab);
  }

  async function unzipXlsxBuffer(arrayBuffer) {
    const view = new DataView(arrayBuffer);
    const bytes = new Uint8Array(arrayBuffer);
    const decoder = new TextDecoder('utf-8');

    // Locate End of Central Directory (EOCD)
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) throw new Error('Μη έγκυρο αρχείο .xlsx (δεν βρέθηκε ZIP header)');

    const cdOffset = view.getUint32(eocd + 16, true);
    const cdCount = view.getUint16(eocd + 10, true);
    const entries = {};

    let pos = cdOffset;
    for (let n = 0; n < cdCount; n++) {
      if (view.getUint32(pos, true) !== 0x02014b50) break;
      const compMethod = view.getUint16(pos + 10, true);
      const compSize = view.getUint32(pos + 20, true);
      const nameLen = view.getUint16(pos + 28, true);
      const extraLen = view.getUint16(pos + 30, true);
      const commentLen = view.getUint16(pos + 32, true);
      const localOff = view.getUint32(pos + 42, true);
      const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
      pos += 46 + nameLen + extraLen + commentLen;

      // Only decompress XML files we actually need
      if (
        name === 'xl/sharedStrings.xml' ||
        name === 'xl/worksheets/sheet1.xml' ||
        name === 'xl/workbook.xml'
      ) {
        const lNameLen = view.getUint16(localOff + 26, true);
        const lExtraLen = view.getUint16(localOff + 28, true);
        const dataStart = localOff + 30 + lNameLen + lExtraLen;
        const slice = bytes.subarray(dataStart, dataStart + compSize);
        if (compMethod === 0) {
          entries[name] = decoder.decode(slice);
        } else if (compMethod === 8) {
          const inflated = await inflateRawBrowser(slice);
          entries[name] = decoder.decode(inflated);
        }
      }
    }
    return entries;
  }

  function decodeXml(s) {
    return String(s || '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'");
  }

  function parseNumeric(val) {
    if (val == null || val === '') return NaN;
    if (typeof val === 'number') return val;
    const cleaned = String(val)
      .replace(/[€%\s]/g, '')
      .replace(/,/g, '.');
    const n = Number(cleaned);
    return isNaN(n) ? NaN : n;
  }

  function parseRowsToCatalog(rows, supplierName) {
    // Auto-detect header row (looks for Κωδικός & Περιγραφή)
    let headerIdx = -1;
    let colMap = {
      category: 'B',
      code: 'C',
      description: 'D',
      unit: 'E',
      note: 'H',
      packaging: 'I',
      monthYear: 'J',
      listPrice: 'K',
      discount: 'L',
      netPrice: 'N',
      vatRate: 'S',
      grossPrice: 'U'
    };

    for (let i = 0; i < Math.min(rows.length, 12); i++) {
      const cells = rows[i].cells;
      const keys = Object.keys(cells);
      let foundCode = null;
      let foundDesc = null;
      keys.forEach((col) => {
        const h = normalizeText(cells[col]);
        if (h.includes('κωδικ')) foundCode = col;
        if (h.includes('περιγραφ') || h.includes('ειδος')) foundDesc = col;
      });
      if (foundCode && foundDesc) {
        headerIdx = i;
        colMap = { code: foundCode, description: foundDesc };
        keys.forEach((col) => {
          const h = normalizeText(cells[col]);
          if (h.includes('κατηγορ')) colMap.category = col;
          else if (h === 'μ.μ.' || h === 'μμ' || h.includes('μοναδ')) colMap.unit = col;
          else if (h.includes('σημειωση γραμμ')) colMap.note = col;
          else if (h.includes('συσκευασ')) colMap.packaging = col;
          else if (h.includes('μηνασ') || h.includes('ημερομην')) colMap.monthYear = col;
          else if (h.includes('αρχικη τιμη') || h === 'τιμη') colMap.listPrice = col;
          else if (h.includes('εκπτωσ')) colMap.discount = col;
          else if (h.includes('τελικη καθαρη') || h.includes('καθαρη τιμη')) colMap.netPrice = col;
          else if (h.includes('φπα (%)') || h === 'φπα') colMap.vatRate = col;
          else if (h.includes('τελικη με φπα') || h.includes('τιμη με φπα')) colMap.grossPrice = col;
        });
        break;
      }
    }

    const startIdx = headerIdx >= 0 ? headerIdx + 1 : 0;
    const byCode = {};

    for (let i = startIdx; i < rows.length; i++) {
      const c = rows[i].cells;
      const code = String(c[colMap.code] || '').trim();
      const desc = String(c[colMap.description] || '').trim();
      if (!code || !desc || desc.startsWith('▸')) continue;

      const listPrice = parseNumeric(c[colMap.listPrice]);
      let discount = parseNumeric(c[colMap.discount]);
      if (isNaN(discount)) discount = 0;
      if (discount > 1) discount = discount / 100;

      const cachedNet = parseNumeric(c[colMap.netPrice]);
      let netPrice = !isNaN(cachedNet) && cachedNet > 0
        ? cachedNet
        : (!isNaN(listPrice) && listPrice > 0 ? listPrice * (1 - discount) : 0);

      let vatRate = parseNumeric(c[colMap.vatRate]);
      if (isNaN(vatRate) || vatRate <= 0) vatRate = 0.24;
      if (vatRate > 1) vatRate = vatRate / 100;

      const cachedGross = parseNumeric(c[colMap.grossPrice]);
      const grossPrice = !isNaN(cachedGross) && cachedGross > 0
        ? cachedGross
        : netPrice * (1 + vatRate);

      // If only gross price was given, derive net
      if (netPrice <= 0 && grossPrice > 0) {
        netPrice = grossPrice / (1 + vatRate);
      }

      const item = {
        code,
        description: desc,
        category: String(c[colMap.category] || '').trim(),
        unit: String(c[colMap.unit] || 'ΤΕΜ').trim(),
        note: String(c[colMap.note] || '').trim(),
        packaging: String(c[colMap.packaging] || '').trim(),
        monthYear: String(c[colMap.monthYear] || '').trim(),
        listPrice: isNaN(listPrice) ? 0 : Math.round(listPrice * 10000) / 10000,
        discount: Math.round(discount * 10000) / 10000,
        netPrice: Math.round(netPrice * 10000) / 10000,
        vatRate,
        grossPrice: Math.round(grossPrice * 10000) / 10000,
        supplier: supplierName || 'Έμπορος'
      };

      // Deduplicate by code, keeping the most recent month/year
      const existing = byCode[code];
      if (!existing || parseMonthYearScore(item.monthYear) >= parseMonthYearScore(existing.monthYear)) {
        byCode[code] = item;
      }
    }

    return Object.values(byCode);
  }

  async function readXlsxRows(file) {
    const ab = await file.arrayBuffer();
    const entries = await unzipXlsxBuffer(ab);
    const sharedXml = entries['xl/sharedStrings.xml'] || '';
    const sharedStrings = [];
    const siRe = /<si[^>]*>([\s\S]*?)<\/si>/g;
    let m;
    while ((m = siRe.exec(sharedXml))) {
      let txt = '';
      const tRe = /<t[^>]*>([\s\S]*?)<\/t>/g;
      let tm;
      while ((tm = tRe.exec(m[1]))) txt += decodeXml(tm[1]);
      sharedStrings.push(txt);
    }

    const sheetXml = entries['xl/worksheets/sheet1.xml'];
    if (!sheetXml) throw new Error('Δεν βρέθηκε το Sheet 1 στο αρχείο Excel');

    const rows = [];
    const rowRe = /<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g;
    while ((m = rowRe.exec(sheetXml))) {
      const cells = {};
      const cRe = /<c[^>]*r="([A-Z]+)\d+"([^>]*)>([\s\S]*?)<\/c>/g;
      let cm;
      while ((cm = cRe.exec(m[2]))) {
        const col = cm[1];
        const attrs = cm[2];
        const inner = cm[3];
        const tMatch = attrs.match(/t="([^"]+)"/);
        const type = tMatch ? tMatch[1] : '';
        let val = '';
        if (type === 's') {
          const vm = inner.match(/<v>([^<]*)<\/v>/);
          val = vm ? (sharedStrings[Number(vm[1])] || '') : '';
        } else if (type === 'inlineStr') {
          const tm = inner.match(/<t[^>]*>([\s\S]*?)<\/t>/);
          val = tm ? decodeXml(tm[1]) : '';
        } else {
          const vm = inner.match(/<v>([^<]*)<\/v>/);
          val = vm ? vm[1] : '';
        }
        cells[col] = val;
      }
      rows.push({ rNum: Number(m[1]), cells });
    }
    return rows;
  }

  async function readCsvRows(file) {
    const text = await file.text();
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const sep = (lines[0] || '').includes(';') ? ';' : ',';
    const colLetters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    return lines.map((line, idx) => {
      const parts = line.split(sep).map((p) => p.replace(/^"|"$/g, '').trim());
      const cells = {};
      parts.forEach((v, i) => {
        if (i < colLetters.length) cells[colLetters[i]] = v;
      });
      return { rNum: idx + 1, cells };
    });
  }

  async function parseXlsxFile(file, supplierName) {
    const rows = await readXlsxRows(file);
    return parseRowsToCatalog(rows, supplierName || 'Μυλωνάς');
  }

  async function parseCsvFile(file, supplierName) {
    const rows = await readCsvRows(file);
    return parseRowsToCatalog(rows, supplierName || 'Έμπορος');
  }

  // Parse a Project Material List Excel/CSV (extracts ONLY rows with Quantity > 0)
  async function parseProjectMaterialsFile(file) {
    const isCsv = file.name.toLowerCase().endsWith('.csv');
    const rows = isCsv ? await readCsvRows(file) : await readXlsxRows(file);

    let headerIdx = -1;
    let colMap = { code: 'C', description: 'D', unit: 'E', qty: 'F', note: 'H', listPrice: 'K', discount: 'L', netPrice: 'N', vatRate: 'P', grossPrice: 'R' };

    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const cells = rows[i].cells;
      const keys = Object.keys(cells);
      let foundDesc = null;
      let foundQty = null;
      let foundCode = null;
      keys.forEach((col) => {
        const h = normalizeText(cells[col]);
        if (h.includes('κωδικ')) foundCode = col;
        if (h.includes('περιγραφ') || h.includes('ειδος') || h.includes('υλικ')) {
          if (!foundDesc || h.includes('περιγραφ')) foundDesc = col;
        }
        if (h.includes('ποσοτητ') || h === 'ποσ' || h === 'qty') foundQty = col;
      });
      if (foundDesc && foundQty) {
        headerIdx = i;
        colMap = { code: foundCode, description: foundDesc, qty: foundQty };
        keys.forEach((col) => {
          const h = normalizeText(cells[col]);
          if (h === 'μ.μ.' || h === 'μμ' || h.includes('μοναδ')) colMap.unit = col;
          else if (h.includes('σημειωση γραμμ') || h === 'σημειωση') colMap.note = col;
          else if (h.includes('αρχικη τιμη') || h === 'τιμη') colMap.listPrice = col;
          else if (h.includes('εκπτωσ')) colMap.discount = col;
          else if (h.includes('τελικη καθαρη') || h.includes('καθαρη τιμη')) colMap.netPrice = col;
          else if (h.includes('φπα (%)') || h === 'φπα') colMap.vatRate = col;
          else if (h.includes('τελικη με φπα') || h.includes('τιμη με φπα')) colMap.grossPrice = col;
        });
        break;
      }
    }

    const startIdx = headerIdx >= 0 ? headerIdx + 1 : 0;
    const picked = [];
    for (let i = startIdx; i < rows.length; i++) {
      const c = rows[i].cells;
      const desc = String(c[colMap.description] || '').trim();
      const code = colMap.code ? String(c[colMap.code] || '').trim() : '';
      const qty = parseNumeric(c[colMap.qty]);

      if (!desc || desc.startsWith('▸') || desc.startsWith('↳')) continue;
      if (normalizeText(desc).includes('υποσυνολ') || normalizeText(desc).includes('συνολο')) continue;
      if (isNaN(qty) || qty <= 0) continue;

      const listPrice = colMap.listPrice ? parseNumeric(c[colMap.listPrice]) : NaN;
      let discount = colMap.discount ? parseNumeric(c[colMap.discount]) : 0;
      if (isNaN(discount)) discount = 0;
      if (discount > 1) discount = discount / 100;

      const cachedNet = colMap.netPrice ? parseNumeric(c[colMap.netPrice]) : NaN;
      let netPrice = !isNaN(cachedNet) && cachedNet > 0
        ? cachedNet
        : (!isNaN(listPrice) && listPrice > 0 ? listPrice * (1 - discount) : 0);

      let vatRate = colMap.vatRate ? parseNumeric(c[colMap.vatRate]) : 0.24;
      if (isNaN(vatRate) || vatRate <= 0) vatRate = 0.24;
      if (vatRate > 1) vatRate = vatRate / 100;

      const cachedGross = colMap.grossPrice ? parseNumeric(c[colMap.grossPrice]) : NaN;
      const grossPrice = !isNaN(cachedGross) && cachedGross > 0 ? cachedGross : netPrice * (1 + vatRate);
      if (netPrice <= 0 && grossPrice > 0) netPrice = grossPrice / (1 + vatRate);

      picked.push({
        code,
        description: desc,
        unit: String((colMap.unit && c[colMap.unit]) || 'ΤΕΜ').trim() || 'ΤΕΜ',
        qty,
        note: String((colMap.note && c[colMap.note]) || '').trim(),
        fallbackNet: Math.round(netPrice * 10000) / 10000,
        fallbackGross: Math.round(grossPrice * 10000) / 10000,
        vatRate
      });
    }
    return picked;
  }

  function mergeCatalogItems(existingItems, incomingItems) {
    const map = {};
    (existingItems || []).forEach((it) => {
      if (it && it.code) map[it.code] = Object.assign({}, it);
    });
    let updatedCount = 0;
    let addedCount = 0;

    (incomingItems || []).forEach((inc) => {
      if (!inc || !inc.code) return;
      const prev = map[inc.code];
      if (!prev) {
        map[inc.code] = inc;
        addedCount++;
      } else if (parseMonthYearScore(inc.monthYear) >= parseMonthYearScore(prev.monthYear)) {
        map[inc.code] = Object.assign({}, prev, inc);
        updatedCount++;
      }
    });

    return {
      items: Object.values(map),
      addedCount,
      updatedCount
    };
  }

  return {
    normalizeText,
    suggestMatches,
    parseXlsxFile,
    parseCsvFile,
    parseProjectMaterialsFile,
    mergeCatalogItems,
    parseMonthYearScore
  };
})();
