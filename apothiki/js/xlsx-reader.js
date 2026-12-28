/* =========================================================
   100% Offline Pure-JS .xlsx / .csv Reader + Greek Fuzzy Search
   - Reads purchase invoice Excel/CSV sheets (rows with qty > 0)
   - Reads Master Price Base (Basi_Timon_2026_vXX.xlsx)
   ========================================================= */

window.ApothikiXlsx = (function () {
  const GR_LATIN = [
    [/νυμ/g, 'nym'], [/νυαφ/g, 'nyaf'], [/νυα/g, 'nya'], [/νυυ/g, 'nyy'],
    [/υτπ/g, 'utp'], [/λεντ/g, 'led'], [/τβ/g, 'tv'], [/πετ/g, 'pet'],
    [/×/g, 'x'], [/\*/g, 'x']
  ];

  function normalizeText(str) {
    if (!str) return '';
    let s = String(str)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/ς/g, 'σ')
      .replace(/(\d),(\d)/g, '$1.$2')
      .replace(/(\d)χ(\d)/g, '$1x$2');
    GR_LATIN.forEach(([re, rep]) => { s = s.replace(re, rep); });
    return s.replace(/[^\p{L}\p{N}.x/-]+/gu, ' ').replace(/\s+/g, ' ').trim();
  }

  function parseNumeric(val) {
    if (val == null || val === '') return NaN;
    if (typeof val === 'number') return val;
    const n = Number(String(val).replace(/[€%\s]/g, '').replace(/,/g, '.'));
    return isNaN(n) ? NaN : n;
  }

  function decodeXml(s) {
    return String(s || '')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&apos;/g, "'");
  }

  async function inflateRaw(u8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Ο browser δεν υποστηρίζει DecompressionStream — αποθηκεύστε ως CSV.');
    }
    const ds = new DecompressionStream('deflate-raw');
    const ab = await new Response(new Blob([u8]).stream().pipeThrough(ds)).arrayBuffer();
    return new Uint8Array(ab);
  }

  async function unzipXlsx(ab) {
    const view = new DataView(ab);
    const bytes = new Uint8Array(ab);
    const dec = new TextDecoder('utf-8');
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
      if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('Μη έγκυρο αρχείο .xlsx');

    const cdOff = view.getUint32(eocd + 16, true);
    const cdCnt = view.getUint16(eocd + 10, true);
    const entries = {};
    let pos = cdOff;
    for (let n = 0; n < cdCnt; n++) {
      if (view.getUint32(pos, true) !== 0x02014b50) break;
      const method = view.getUint16(pos + 10, true);
      const compSize = view.getUint32(pos + 20, true);
      const nameLen = view.getUint16(pos + 28, true);
      const extraLen = view.getUint16(pos + 30, true);
      const commLen = view.getUint16(pos + 32, true);
      const localOff = view.getUint32(pos + 42, true);
      const name = dec.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
      pos += 46 + nameLen + extraLen + commLen;

      if (name === 'xl/sharedStrings.xml' || name === 'xl/worksheets/sheet1.xml') {
        const lNameLen = view.getUint16(localOff + 26, true);
        const lExtraLen = view.getUint16(localOff + 28, true);
        const start = localOff + 30 + lNameLen + lExtraLen;
        const slice = bytes.subarray(start, start + compSize);
        if (method === 0) entries[name] = dec.decode(slice);
        else if (method === 8) entries[name] = dec.decode(await inflateRaw(slice));
      }
    }
    return entries;
  }

  async function readRows(file) {
    if (file.name.toLowerCase().endsWith('.csv')) {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
      const sep = (lines[0] || '').includes(';') ? ';' : ',';
      const cols = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
      return lines.map((line, i) => {
        const parts = line.split(sep).map((p) => p.replace(/^"|"$/g, '').trim());
        const cells = {};
        parts.forEach((v, idx) => { if (idx < cols.length) cells[cols[idx]] = v; });
        return { rNum: i + 1, cells };
      });
    }

    const ab = await file.arrayBuffer();
    const entries = await unzipXlsx(ab);
    const shared = [];
    const sXml = entries['xl/sharedStrings.xml'] || '';
    const siRe = /<si[^>]*>([\s\S]*?)<\/si>/g;
    let m;
    while ((m = siRe.exec(sXml))) {
      let txt = '';
      const tRe = /<t[^>]*>([\s\S]*?)<\/t>/g;
      let tm;
      while ((tm = tRe.exec(m[1]))) txt += decodeXml(tm[1]);
      shared.push(txt);
    }

    const sheetXml = entries['xl/worksheets/sheet1.xml'];
    if (!sheetXml) throw new Error('Δεν βρέθηκε το Sheet 1');
    const rows = [];
    const rowRe = /<row[^>]*r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g;
    while ((m = rowRe.exec(sheetXml))) {
      const cells = {};
      const cRe = /<c[^>]*r="([A-Z]+)\d+"([^>]*)>([\s\S]*?)<\/c>/g;
      let cm;
      while ((cm = cRe.exec(m[2]))) {
        const col = cm[1], attrs = cm[2], inner = cm[3];
        const tMatch = attrs.match(/t="([^"]+)"/);
        const type = tMatch ? tMatch[1] : '';
        let val = '';
        if (type === 's') {
          const vm = inner.match(/<v>([^<]*)<\/v>/);
          val = vm ? (shared[Number(vm[1])] || '') : '';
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

  // Parse invoice / purchase Excel or CSV (extracts rows with qty > 0)
  async function parseInvoiceRows(file) {
    const rows = await readRows(file);
    let headerIdx = -1;
    let colMap = { code: 'C', description: 'D', unit: 'E', qty: 'F', netPrice: 'N', category: 'B', date: null };

    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const c = rows[i].cells;
      const keys = Object.keys(c);
      let fDesc = null, fQty = null, fCode = null;
      keys.forEach((col) => {
        const h = normalizeText(c[col]);
        if (h.includes('κωδικ')) fCode = col;
        if (h.includes('περιγραφ') || h.includes('ειδος') || h.includes('υλικ')) {
          if (!fDesc || h.includes('περιγραφ')) fDesc = col;
        }
        if (h.includes('ποσοτητ') || h === 'ποσ' || h === 'qty') fQty = col;
      });
      if (fDesc && fQty) {
        headerIdx = i;
        colMap = { code: fCode, description: fDesc, qty: fQty };
        keys.forEach((col) => {
          const h = normalizeText(c[col]);
          if (h.includes('κατηγορ')) colMap.category = col;
          else if (h === 'μ.μ.' || h === 'μμ' || h.includes('μοναδ')) colMap.unit = col;
          else if (h.includes('τελικη καθαρη') || h.includes('καθαρη τιμη') || h === 'τιμη') colMap.netPrice = col;
          else if (h.includes('ημερομην') || h.includes('μηνασ')) colMap.date = col;
        });
        break;
      }
    }

    const start = headerIdx >= 0 ? headerIdx + 1 : 0;
    const out = [];
    for (let i = start; i < rows.length; i++) {
      const c = rows[i].cells;
      const desc = String(c[colMap.description] || '').trim();
      const code = colMap.code ? String(c[colMap.code] || '').trim() : '';
      const qty = parseNumeric(c[colMap.qty]);
      if (!desc || desc.startsWith('▸') || desc.startsWith('↳')) continue;
      if (normalizeText(desc).includes('υποσυνολ') || normalizeText(desc).includes('συνολο')) continue;
      if (isNaN(qty) || qty <= 0) continue;

      const netP = colMap.netPrice ? parseNumeric(c[colMap.netPrice]) : 0;
      out.push({
        code,
        description: desc,
        category: colMap.category ? String(c[colMap.category] || '').trim() : '',
        unit: (colMap.unit && String(c[colMap.unit] || '').trim()) || 'ΤΕΜ',
        qty,
        unitNetPrice: isNaN(netP) ? 0 : Math.round(netP * 10000) / 10000,
        rowNum: rows[i].rNum
      });
    }
    return out;
  }

  function suggestCatalog(query, catalogItems, limit) {
    const normQ = normalizeText(query);
    if (!normQ || !Array.isArray(catalogItems)) return [];
    const tokens = normQ.split(/\s+/).filter(Boolean);
    const scored = [];
    for (let i = 0; i < catalogItems.length; i++) {
      const it = catalogItems[i];
      const hay = normalizeText(`${it.code || ''} ${it.description || ''} ${it.category || ''}`);
      let sc = 0;
      if (normalizeText(it.code) === normQ) sc += 100;
      else if (hay.includes(normQ)) sc += 55;
      let hit = 0;
      tokens.forEach((t) => {
        if (hay.includes(t)) { sc += 18; hit++; }
      });
      if (hit === tokens.length && tokens.length > 0) sc += 25;
      if (sc >= 18) scored.push({ item: it, score: sc });
    }
    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, limit || 6).map((x) => x.item);
  }

  return {
    normalizeText,
    parseInvoiceRows,
    suggestCatalog
  };
})();
