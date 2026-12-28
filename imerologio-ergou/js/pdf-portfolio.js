/* =========================================================
   100% Offline Pure-JS PDF Portfolio Extractor (E.E.T.E.M. / Ti-Soft)
   - Extracts /EmbeddedFiles streams using browser DecompressionStream('deflate')
   - Auto-extracts Protocol Number, Issue Date, Suggested Title & Checklist hints
   - Enables opening, downloading, and sharing individual PDFs externally (Viber/Email)
   ========================================================= */

window.PdfPortfolio = (function () {
  function bytesToLatin1(u8) {
    let out = '';
    const chunk = 0x8000;
    for (let i = 0; i < u8.length; i += chunk) {
      out += String.fromCharCode.apply(null, u8.subarray(i, i + chunk));
    }
    return out;
  }

  function decodePdfString(raw) {
    if (!raw) return '';
    if (raw.startsWith('<') && raw.endsWith('>')) {
      const hex = raw.slice(1, -1).replace(/\s+/g, '');
      const bytes = new Uint8Array(Math.floor(hex.length / 2));
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
      }
      if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
        let out = '';
        for (let i = 2; i + 1 < bytes.length; i += 2) {
          out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
        }
        return out;
      }
      return new TextDecoder('utf-8').decode(bytes);
    }
    if (raw.startsWith('(') && raw.endsWith(')')) {
      const inner = raw.slice(1, -1);
      const arr = [];
      for (let i = 0; i < inner.length; i++) {
        if (inner[i] === '\\' && i + 1 < inner.length) {
          const nxt = inner[i + 1];
          if (/[0-7]/.test(nxt)) {
            const oct = inner.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)[0];
            arr.push(parseInt(oct, 8));
            i += oct.length;
          } else {
            arr.push(nxt.charCodeAt(0));
            i++;
          }
        } else {
          arr.push(inner.charCodeAt(i));
        }
      }
      const bytes = new Uint8Array(arr);
      if (bytes.length >= 2 && bytes[0] === 0xFE && bytes[1] === 0xFF) {
        let out = '';
        for (let i = 2; i + 1 < bytes.length; i += 2) {
          out += String.fromCharCode((bytes[i] << 8) | bytes[i + 1]);
        }
        return out;
      }
      return new TextDecoder('utf-8').decode(bytes);
    }
    return raw;
  }

  async function inflateZlibBrowser(u8) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Ο browser δεν υποστηρίζει αποσυμπίεση PDF streams.');
    }
    const ds = new DecompressionStream('deflate');
    const stream = new Blob([u8]).stream().pipeThrough(ds);
    const ab = await new Response(stream).arrayBuffer();
    return new Uint8Array(ab);
  }

  function parseCreationDate(latinText) {
    const m = latinText.match(/\/CreationDate\s*\(D:(\d{4})(\d{2})(\d{2})/);
    if (!m) return '';
    return `${m[1]}-${m[2]}-${m[3]}`;
  }

  function dataUrlToUint8Array(dataUrl) {
    const parts = String(dataUrl || '').split(',');
    const bin = atob(parts[1] || '');
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return u8;
  }

  /**
   * Parses a PDF (Uint8Array or ArrayBuffer) and extracts embedded portfolio files + metadata
   */
  async function extractPortfolio(inputBuffer, outerFileName, includeBytes) {
    const u8 = inputBuffer instanceof Uint8Array ? inputBuffer : new Uint8Array(inputBuffer);
    const latin = bytesToLatin1(u8);

    const objMap = new Map();
    const objRe = /(\d+)\s+(\d+)\s+obj\b/g;
    const objStarts = [];
    let m;
    while ((m = objRe.exec(latin))) {
      objStarts.push({ num: Number(m[1]), start: m.index, bodyStart: m.index + m[0].length });
    }
    for (let i = 0; i < objStarts.length; i++) {
      const cur = objStarts[i];
      const endLimit = i + 1 < objStarts.length ? objStarts[i + 1].start : latin.length;
      const endIdx = latin.indexOf('endobj', cur.bodyStart);
      const actualEnd = (endIdx >= 0 && endIdx < endLimit) ? endIdx : endLimit;
      objMap.set(cur.num, { num: cur.num, start: cur.bodyStart, end: actualEnd });
    }

    const embeddedFiles = [];
    let detectedDate = parseCreationDate(latin);

    for (const [num, info] of objMap.entries()) {
      const dict = latin.slice(info.start, info.end);
      if (dict.includes('/EF') && (dict.includes('/F ') || dict.includes('/UF'))) {
        const efMatch = dict.match(/\/EF\s*<<[\s\S]*?\/(?:UF|F)\s+(\d+)\s+\d+\s+R/);
        const ufMatch = dict.match(/\/UF\s*(\([^)]*\)|<[0-9A-Fa-f\s]+>)/);
        const fMatch = dict.match(/\/F\s*(\([^)]*\)|<[0-9A-Fa-f\s]+>)/);
        if (!efMatch) continue;

        const streamObjNum = Number(efMatch[1]);
        const name = decodePdfString(ufMatch ? ufMatch[1] : (fMatch ? fMatch[1] : `file_${num}.pdf`));
        const sInfo = objMap.get(streamObjNum);
        if (!sInfo) continue;

        const sHeadEnd = latin.indexOf('stream', sInfo.start);
        if (sHeadEnd < 0 || sHeadEnd > sInfo.end) continue;
        const sDict = latin.slice(sInfo.start, sHeadEnd);
        const fm = sDict.match(/\/Filter\s*\/([A-Za-z0-9]+)/);
        const filter = fm ? fm[1] : 'none';

        let dataStart = sHeadEnd + 6;
        if (u8[dataStart] === 0x0D && u8[dataStart + 1] === 0x0A) dataStart += 2;
        else if (u8[dataStart] === 0x0A) dataStart += 1;
        const endStream = latin.indexOf('endstream', dataStart);
        if (endStream < 0) continue;

        let rawSlice = u8.subarray(dataStart, endStream);
        while (rawSlice.length > 0 && (rawSlice[rawSlice.length - 1] === 0x0A || rawSlice[rawSlice.length - 1] === 0x0D)) {
          rawSlice = rawSlice.subarray(0, rawSlice.length - 1);
        }

        let extractedBytes = rawSlice;
        if (filter === 'FlateDecode') {
          try {
            extractedBytes = await inflateZlibBrowser(rawSlice);
          } catch (err) {
            console.warn('Could not inflate embedded file:', name, err);
            continue;
          }
        }

        if (!detectedDate) {
          const headStr = bytesToLatin1(extractedBytes.subarray(0, Math.min(extractedBytes.length, 40000)));
          const d = parseCreationDate(headStr);
          if (d) detectedDate = d;
        }

        embeddedFiles.push({
          index: embeddedFiles.length,
          name,
          size: extractedBytes.length,
          mimeType: name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream',
          bytes: includeBytes ? extractedBytes : null
        });
      }
    }

    // Extract protocol number from EETEM naming pattern e.g. 36366_2026_204774_signed.pdf
    let protocolNumber = '';
    const allNames = [outerFileName || '', ...embeddedFiles.map((f) => f.name)].join(' ');
    const protoMatch = allNames.match(/\b\d{4,6}_(20\d{2})_(\d{4,8})_/);
    if (protoMatch) {
      protocolNumber = `${protoMatch[2]}/${protoMatch[1]}`;
    }

    // Suggest a human-friendly title from the Ti-Soft / descriptive embedded PDF name
    let suggestedTitle = '';
    const descriptive = embeddedFiles.find((f) =>
      !/^declaration/i.test(f.name) && !/^\d+_\d+_\d+_YDE/i.test(f.name)
    );
    if (descriptive) {
      suggestedTitle = descriptive.name.replace(/\.pdf$/i, '').replace(/\s*SIGNED$/i, '').trim();
    } else if (outerFileName) {
      suggestedTitle = outerFileName.replace(/\.pdf$/i, '').trim();
    }

    // Auto-detect checklist hints from embedded filenames
    const lowerJoined = allNames.toLowerCase();
    const checklistHints = {
      entypo: lowerJoined.includes('yde') || lowerJoined.includes('υδε') || lowerJoined.includes('declaration'),
      protokollo: lowerJoined.includes('φακελος') || lowerJoined.includes('φάκελος') || lowerJoined.includes('πρωτοκ'),
      monogrammiko: lowerJoined.includes('φακελος') || lowerJoined.includes('φάκελος') || lowerJoined.includes('μονογρ'),
      katopseis: lowerJoined.includes('κατοψ') || lowerJoined.includes('κάτοψ') || lowerJoined.includes('σχεδ'),
      deddie: false
    };

    return {
      isPortfolio: embeddedFiles.length > 0,
      embeddedFiles,
      protocolNumber,
      issueDate: detectedDate,
      suggestedTitle,
      checklistHints
    };
  }

  async function extractSingleFromDataUrl(dataUrl, fileIndex) {
    const u8 = dataUrlToUint8Array(dataUrl);
    const res = await extractPortfolio(u8, '', true);
    return res.embeddedFiles[fileIndex] || null;
  }

  function openEmbeddedBytes(bytes, fileName, mimeType) {
    const blob = new Blob([bytes], { type: mimeType || 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, '_blank');
    if (!win) {
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName || 'document.pdf';
      a.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  function downloadEmbeddedBytes(bytes, fileName, mimeType) {
    const blob = new Blob([bytes], { type: mimeType || 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || 'document.pdf';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  }

  async function shareEmbeddedBytes(bytes, fileName, mimeType) {
    const blob = new Blob([bytes], { type: mimeType || 'application/pdf' });
    if (navigator.share && navigator.canShare) {
      try {
        const file = new File([blob], fileName || 'document.pdf', { type: mimeType || 'application/pdf' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            title: fileName || 'Έγγραφο ΥΔΕ',
            files: [file]
          });
          return true;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return false;
      }
    }
    downloadEmbeddedBytes(bytes, fileName, mimeType);
    return false;
  }

  return {
    extractPortfolio,
    extractSingleFromDataUrl,
    openEmbeddedBytes,
    downloadEmbeddedBytes,
    shareEmbeddedBytes
  };
})();
