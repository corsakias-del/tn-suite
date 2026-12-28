/* =========================================================
   Tab: Παραγγελία Υλικών
   - Description & Quantity (+ optional unit & Excel autocomplete)
   - Checkbox at the bottom: "Άνευ..." (appears in print/PDF/PNG ONLY if ticked)
   - Print / PDF (A4) + High-Res PNG Image Export & Direct Viber Share (100% Offline Canvas 2D)
   ========================================================= */

window.RenderOrder = (function () {
  const S = window.AppState;
  const MC = window.MaterialCatalog;

  function ensureOrderState(project) {
    if (!project.materialOrder || typeof project.materialOrder !== 'object') {
      project.materialOrder = {
        supplierName: '',
        deliveryNote: '',
        aneuChecked: false,
        aneuText: 'Άνευ ...',
        items: []
      };
    }
    if (!Array.isArray(project.materialOrder.items)) {
      project.materialOrder.items = [];
    }
    return project.materialOrder;
  }

  /* -------------------------------------------------------
     Pure Offline Canvas 2D -> High-Res PNG Image for Viber
     ------------------------------------------------------- */
  function wrapCanvasText(ctx, text, maxWidth) {
    const words = String(text || '').split(/\s+/);
    const lines = [];
    let current = '';
    for (let i = 0; i < words.length; i++) {
      const test = current ? current + ' ' + words[i] : words[i];
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = words[i];
      } else {
        current = test;
      }
    }
    if (current) lines.push(current);
    return lines.length ? lines : [''];
  }

  function buildOrderCanvas(project) {
    const order = ensureOrderState(project);
    const items = order.items;
    const showAneu = Boolean(order.aneuChecked && (order.aneuText || '').trim());

    const width = 920;
    const padX = 44;
    const contentW = width - padX * 2;
    const colNumW = 54;
    const colQtyW = 190;
    const colDescW = contentW - colNumW - colQtyW - 24;

    // First pass: measure total height accurately
    const tmpCanvas = document.createElement('canvas');
    const tmpCtx = tmpCanvas.getContext('2d');
    tmpCtx.font = '600 22px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';

    const measuredRows = items.map((it) => {
      const mainText = it.code ? `[${it.code}] ${it.description}` : it.description;
      const lines = wrapCanvasText(tmpCtx, mainText, colDescW);
      const noteLines = it.note ? wrapCanvasText(tmpCtx, 'Σημ.: ' + it.note, colDescW) : [];
      const rowH = Math.max(54, lines.length * 28 + noteLines.length * 22 + 24);
      return { it, lines, noteLines, rowH };
    });

    const headerH = 152;
    const tableHeadH = 48;
    const rowsTotalH = measuredRows.reduce((a, r) => a + r.rowH, 0) || 70;
    const aneuBoxH = showAneu ? 84 : 0;
    const footerH = 74;
    const totalH = headerH + tableHeadH + rowsTotalH + aneuBoxH + footerH + 36;

    const scale = 2; // Crisp 2x resolution for Viber compression
    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = totalH * scale;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    // White background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, totalH);

    // Dark Slate Header Banner
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, headerH);

    // Amber accent stripe
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(0, headerH - 6, width, 6);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 32px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('ΠΑΡΑΓΓΕΛΙΑ ΥΛΙΚΩΝ', padX, 54);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '600 20px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    const meta1 = `Έργο: ${project.name}${project.location ? ' (' + project.location + ')' : ''}`;
    ctx.fillText(meta1.slice(0, 68), padX, 92);

    const meta2Parts = [`Ημερομηνία: ${S.formatDateGR(S.todayISO())}`];
    if (order.supplierName) meta2Parts.push(`Προς: ${order.supplierName}`);
    if (order.deliveryNote) meta2Parts.push(order.deliveryNote);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 18px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText(meta2Parts.join('  •  ').slice(0, 78), padX, 124);

    // Table Header
    let y = headerH + 18;
    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(padX, y, contentW, tableHeadH);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(padX, y, contentW, tableHeadH);

    ctx.fillStyle = '#334155';
    ctx.font = '700 18px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText('#', padX + 14, y + 30);
    ctx.fillText('ΠΕΡΙΓΡΑΦΗ ΥΛΙΚΟΥ', padX + colNumW + 8, y + 30);
    ctx.textAlign = 'right';
    ctx.fillText('ΠΟΣΟΤΗΤΑ', padX + contentW - 16, y + 30);
    ctx.textAlign = 'left';
    y += tableHeadH;

    // Rows
    if (measuredRows.length === 0) {
      ctx.fillStyle = '#64748b';
      ctx.font = '500 20px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
      ctx.fillText('Δεν υπάρχουν είδη στην παραγγελία.', padX + 16, y + 42);
      y += 70;
    } else {
      measuredRows.forEach((row, idx) => {
        if (idx % 2 === 1) {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(padX, y, contentW, row.rowH);
        }
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1;
        ctx.strokeRect(padX, y, contentW, row.rowH);

        // Index
        ctx.fillStyle = '#64748b';
        ctx.font = '700 20px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
        ctx.fillText(String(idx + 1), padX + 14, y + 34);

        // Description lines
        ctx.fillStyle = '#0f172a';
        ctx.font = '600 22px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
        let ty = y + 32;
        row.lines.forEach((line) => {
          ctx.fillText(line, padX + colNumW + 8, ty);
          ty += 28;
        });

        if (row.noteLines.length) {
          ctx.fillStyle = '#475569';
          ctx.font = 'italic 17px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
          row.noteLines.forEach((nl) => {
            ctx.fillText(nl, padX + colNumW + 8, ty);
            ty += 22;
          });
        }

        // Quantity
        ctx.fillStyle = '#0f172a';
        ctx.font = '800 24px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
        ctx.textAlign = 'right';
        const qtyText = `${row.it.qty} ${row.it.unit || ''}`.trim();
        ctx.fillText(qtyText, padX + contentW - 16, y + 34);
        ctx.textAlign = 'left';

        y += row.rowH;
      });
    }

    // "Άνευ..." Box — ONLY drawn when ticked!
    if (showAneu) {
      y += 18;
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(padX, y, contentW, 58);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.strokeRect(padX, y, contentW, 58);

      ctx.fillStyle = '#92400e';
      ctx.font = '800 22px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
      ctx.fillText('✓  ' + order.aneuText.trim(), padX + 18, y + 37);
      y += 66;
    }

    // Footer
    y += 28;
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(padX + contentW, y);
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '600 16px system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
    ctx.fillText(`Σύνολο ειδών: ${items.length}`, padX, y + 30);
    ctx.textAlign = 'right';
    ctx.fillText(`Ημερολόγιο Έργου • ${S.formatDateGR(S.todayISO())}`, padX + contentW, y + 30);
    ctx.textAlign = 'left';

    return canvas;
  }

  function exportOrderPng(project, shareViaViber) {
    const order = ensureOrderState(project);
    if (!order.items.length) {
      window.App.toast('Προσθέστε πρώτα τουλάχιστον 1 είδος στην παραγγελία');
      return;
    }

    const canvas = buildOrderCanvas(project);
    const safeName = (project.name || 'ergo').replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 24);
    const fileName = `Paraggelia_${safeName}_${S.todayISO()}.png`;

    canvas.toBlob(async (blob) => {
      if (!blob) return;

      if (shareViaViber && navigator.share && navigator.canShare) {
        try {
          const file = new File([blob], fileName, { type: 'image/png' });
          if (navigator.canShare({ files: [file] })) {
            await navigator.share({
              title: `Παραγγελία Υλικών — ${project.name}`,
              text: `Παραγγελία υλικών (${order.items.length} είδη)`,
              files: [file]
            });
            return;
          }
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      window.App.toast(shareViaViber
        ? 'Η εικόνα PNG κατέβηκε — έτοιμη για αποστολή στο Viber!'
        : 'Κατέβηκε η εικόνα παραγγελίας (.png)!');
    }, 'image/png');
  }

  /* -------------------------------------------------------
     Render Tab UI
     ------------------------------------------------------- */
  function render(container, project) {
    const order = ensureOrderState(project);
    const st = S.get();
    const catalogItems = (st.materialCatalog && st.materialCatalog.items) || [];
    const aliases = st.materialAliases || {};

    container.innerHTML = `
      <!-- Top Action Bar: Print PDF + Save PNG + Share Viber -->
      <section class="card">
        <div class="card-header">
          <div>
            <h2 class="card-title">🛒 Παραγγελία Υλικών (${order.items.length})</h2>
            <p class="card-subtitle">Καθαρή λίστα παραγγελίας (Περιγραφή &amp; Ποσότητα — χωρίς τιμές) για Print / PDF ή Εικόνα Viber</p>
          </div>
          ${order.items.length > 0 ? '<button type="button" id="ord-clear-all" class="btn btn-danger-soft btn-xs">Καθαρισμός Λίστας</button>' : ''}
        </div>

        <div class="print-grid" style="grid-template-columns: repeat(3, minmax(0, 1fr));">
          <button type="button" id="ord-print-pdf" class="btn btn-primary">
            🖨️ Print / PDF
          </button>
          <button type="button" id="ord-export-png" class="btn btn-amber">
            🖼️ Εικόνα (PNG)
          </button>
          <button type="button" id="ord-share-viber" class="btn btn-emerald">
            📲 Αποστολή Viber
          </button>
        </div>

        <div class="form-grid-2" style="margin-top:12px;">
          <div class="form-row" style="margin-bottom:0;">
            <label class="form-label" for="ord-supplier">Προς Έμπορο (προαιρετικό)</label>
            <input id="ord-supplier" class="form-input" placeholder="π.χ. Μυλωνάς" value="${S.escapeHtml(order.supplierName || '')}" />
          </div>
          <div class="form-row" style="margin-bottom:0;">
            <label class="form-label" for="ord-delivery">Σημείωση Παράδοσης (προαιρετικό)</label>
            <input id="ord-delivery" class="form-input" placeholder="π.χ. Παραλαβή πρωί / Αποστολή στο έργο" value="${S.escapeHtml(order.deliveryNote || '')}" />
          </div>
        </div>
      </section>

      <!-- Add Item Form -->
      <section class="card">
        <h3 class="card-title" style="margin-bottom:10px;">+ Προσθήκη Είδους στην Παραγγελία</h3>
        <form id="form-order-item">
          <div class="form-row">
            <label class="form-label" for="ord-desc">Περιγραφή Υλικού *</label>
            <input id="ord-desc" class="form-input" autocomplete="off" required placeholder="Γράψτε περιγραφή (προτείνονται και από το Excel)..." />
            <div id="ord-suggestions" style="margin-top:6px; display:flex; flex-direction:column; gap:5px;"></div>
          </div>

          <div class="form-grid-2">
            <div style="display:grid; grid-template-columns: 1fr 110px; gap:8px;">
              <div class="form-row">
                <label class="form-label" for="ord-qty">Ποσότητα *</label>
                <input id="ord-qty" type="number" step="0.01" min="0.01" class="form-input" required value="1" />
              </div>
              <div class="form-row">
                <label class="form-label" for="ord-unit">Μ.Μ.</label>
                <input id="ord-unit" class="form-input" value="ΤΕΜ" placeholder="ΤΕΜ / ΜΕΤ" />
              </div>
            </div>
            <div class="form-row">
              <label class="form-label" for="ord-item-note">Σημείωση είδους (προαιρετικό)</label>
              <input id="ord-item-note" class="form-input" placeholder="π.χ. λευκό, κουλούρα 100μ..." />
            </div>
          </div>

          <div style="display:flex; justify-content:flex-end;">
            <button type="submit" class="btn btn-primary">+ Προσθήκη στη Λίστα</button>
          </div>
        </form>
      </section>

      <!-- Order Items List -->
      <section class="card">
        <h3 class="card-title" style="margin-bottom:10px;">Λίστα Παραγγελίας</h3>
        ${order.items.length === 0 ? `
          <div class="empty-state">Δεν έχετε προσθέσει είδη στην παραγγελία ακόμα.</div>
        ` : `
          <div class="check-list">
            ${order.items.map((it, idx) => `
              <div class="check-item" style="align-items:center;">
                <span class="item-num">#${idx + 1}</span>
                <div class="check-body">
                  <div style="font-weight:700; font-size:0.92rem;">
                    ${it.code ? `<span style="color:var(--primary); font-size:0.82rem;">[${S.escapeHtml(it.code)}]</span> ` : ''}${S.escapeHtml(it.description)}
                  </div>
                  ${it.note ? `<div class="check-meta">📝 ${S.escapeHtml(it.note)}</div>` : ''}
                </div>
                <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
                  <button type="button" class="btn btn-outline btn-xs" data-ord-dec="${it.id}">−</button>
                  <strong style="min-width:64px; text-align:center;">${it.qty} ${S.escapeHtml(it.unit || '')}</strong>
                  <button type="button" class="btn btn-outline btn-xs" data-ord-inc="${it.id}">+</button>
                  <button type="button" class="btn btn-danger-soft btn-xs" data-ord-del="${it.id}" title="Διαγραφή">✕</button>
                </div>
              </div>
            `).join('')}
          </div>
        `}

        <!-- Bottom Checkbox: "Άνευ..." (Appears in Print/PDF & PNG ONLY when ticked!) -->
        <div class="card card-highlight-amber" style="margin-top:16px; margin-bottom:0; padding:12px;">
          <label style="display:flex; align-items:center; gap:10px; font-weight:700; font-size:0.9rem; cursor:pointer; margin-bottom:8px;">
            <input type="checkbox" id="ord-aneu-check" class="check-toggle" ${order.aneuChecked ? 'checked' : ''} />
            <span>Εμφάνιση σημείωσης «Άνευ...» στην εκτύπωση (PDF &amp; Εικόνα)</span>
          </label>
          <input
            id="ord-aneu-text"
            class="form-input"
            placeholder="π.χ. Άνευ ..."
            value="${S.escapeHtml(order.aneuText || 'Άνευ ...')}"
            ${order.aneuChecked ? '' : 'style="opacity:0.65;"'}
          />
          <div style="font-size:0.76rem; color:var(--ink-muted); margin-top:6px;">
            ${order.aneuChecked
              ? '✓ Θα εμφανιστεί στο κάτω μέρος της εκτύπωσης (PDF & εικόνα Viber).'
              : 'Δεν έχει τικ — ΔΕΝ θα εμφανιστεί στην εκτύπωση ή στην εικόνα.'}
          </div>
        </div>
      </section>
    `;

    // Bind Header / Export Buttons
    container.querySelector('#ord-print-pdf').addEventListener('click', () => {
      if (!order.items.length) {
        window.App.toast('Προσθέστε πρώτα τουλάχιστον 1 είδος στην παραγγελία');
        return;
      }
      window.AppPrint.printReport(project, 'order');
    });

    container.querySelector('#ord-export-png').addEventListener('click', () => {
      exportOrderPng(project, false);
    });

    container.querySelector('#ord-share-viber').addEventListener('click', () => {
      exportOrderPng(project, true);
    });

    const clearBtn = container.querySelector('#ord-clear-all');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (!confirm('Να καθαριστούν όλα τα είδη της παραγγελίας;')) return;
        order.items = [];
        S.persist();
        window.App.render();
      });
    }

    // Supplier & delivery note auto-save
    container.querySelector('#ord-supplier').addEventListener('input', (e) => {
      order.supplierName = e.target.value;
      S.persist();
    });
    container.querySelector('#ord-delivery').addEventListener('input', (e) => {
      order.deliveryNote = e.target.value;
      S.persist();
    });

    // "Άνευ..." checkbox & text
    container.querySelector('#ord-aneu-check').addEventListener('change', (e) => {
      order.aneuChecked = e.target.checked;
      S.persist();
      window.App.render();
    });
    container.querySelector('#ord-aneu-text').addEventListener('input', (e) => {
      order.aneuText = e.target.value;
      S.persist();
    });

    // Live Excel suggestions inside Order input (optional speed-up)
    const descInput = container.querySelector('#ord-desc');
    const unitInput = container.querySelector('#ord-unit');
    const suggBox = container.querySelector('#ord-suggestions');
    let pickedCode = '';

    descInput.addEventListener('input', () => {
      pickedCode = '';
      const q = descInput.value.trim();
      if (q.length < 2 || !MC || !catalogItems.length) {
        suggBox.innerHTML = '';
        return;
      }
      const matches = MC.suggestMatches(q, catalogItems, aliases, 4);
      if (!matches.length) {
        suggBox.innerHTML = '';
        return;
      }
      suggBox.innerHTML = matches.map((m, i) => `
        <button type="button" class="btn btn-outline btn-xs" style="justify-content:flex-start; text-align:left; white-space:normal;" data-ord-sugg="${i}">
          <strong style="color:var(--primary);">[${S.escapeHtml(m.item.code)}]</strong>
          ${S.escapeHtml(m.item.description)} (${S.escapeHtml(m.item.unit)})
        </button>
      `).join('');

      suggBox.querySelectorAll('[data-ord-sugg]').forEach((b) => {
        b.addEventListener('click', () => {
          const item = matches[Number(b.getAttribute('data-ord-sugg'))].item;
          descInput.value = item.description;
          unitInput.value = item.unit || 'ΤΕΜ';
          pickedCode = item.code;
          suggBox.innerHTML = '';
          container.querySelector('#ord-qty').focus();
        });
      });
    });

    // Submit item
    container.querySelector('#form-order-item').addEventListener('submit', (e) => {
      e.preventDefault();
      const desc = descInput.value.trim();
      const qty = Number(container.querySelector('#ord-qty').value) || 0;
      const unit = unitInput.value.trim() || 'ΤΕΜ';
      const note = container.querySelector('#ord-item-note').value.trim();
      if (!desc || !(qty > 0)) return;

      order.items.push({
        id: S.uid('oi'),
        code: pickedCode,
        description: desc,
        qty,
        unit,
        note
      });
      S.persist();
      window.App.render();
      window.App.toast('Προστέθηκε στην παραγγελία');
    });

    // Qty +/- and delete
    container.querySelectorAll('[data-ord-inc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const it = order.items.find((x) => x.id === btn.getAttribute('data-ord-inc'));
        if (!it) return;
        it.qty = Math.round((Number(it.qty) + 1) * 100) / 100;
        S.persist();
        window.App.render();
      });
    });
    container.querySelectorAll('[data-ord-dec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const it = order.items.find((x) => x.id === btn.getAttribute('data-ord-dec'));
        if (!it) return;
        const next = Math.round((Number(it.qty) - 1) * 100) / 100;
        if (next > 0) {
          it.qty = next;
          S.persist();
          window.App.render();
        }
      });
    });
    container.querySelectorAll('[data-ord-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-ord-del');
        order.items = order.items.filter((x) => x.id !== id);
        S.persist();
        window.App.render();
      });
    });
  }

  return { render, buildOrderCanvas };
})();
