/* =========================================================
   Main Application Controller
   ========================================================= */

window.App = (function () {
  const S = window.AppState;

  function toast(message) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 260);
    }, 2800);
  }

  function renderHeader(project) {
    const st = S.get();
    const select = document.getElementById('project-selector');
    const metaEl = document.getElementById('header-project-meta');
    const lampBtn = document.getElementById('task-lamp-btn');
    const lampLabel = document.getElementById('task-lamp-label');
    const notesBadge = document.getElementById('notes-pending-badge');

    // Populate quick project switcher (Pinned active projects ALWAYS first, then active, then archived)
    const visibleProjects = st.projects
      .filter((p) => st.showArchivedProjects || p.status !== 'completed' || p.id === project.id)
      .slice()
      .sort((a, b) => {
        const aArch = a.status === 'completed' ? 1 : 0;
        const bArch = b.status === 'completed' ? 1 : 0;
        if (aArch !== bArch) return aArch - bArch;
        const aPin = a.pinned ? 0 : 1;
        const bPin = b.pinned ? 0 : 1;
        return aPin - bPin;
      });

    select.innerHTML = visibleProjects.map((p) => {
      const pend = S.getProjectPendingCount(p);
      const marker = pend > 0 ? ` 🔴(${pend})` : '';
      const pinPrefix = p.pinned && p.status !== 'completed' ? '⭐ ' : '';
      const prefix = p.status === 'completed' ? '📦 ' : (p.projectType === 'quick_job' ? '⚡ ' : '');
      const loc = p.location ? ` — ${p.location}` : '';
      return `<option value="${p.id}" ${p.id === project.id ? 'selected' : ''}>${pinPrefix}${prefix}${S.escapeHtml(p.name)}${S.escapeHtml(loc)}${marker}</option>`;
    }).join('');

    const pinBtn = document.getElementById('btn-pin-project');
    if (pinBtn) {
      const isPin = Boolean(project.pinned);
      pinBtn.textContent = isPin ? '⭐' : '☆';
      pinBtn.title = isPin ? 'Ξεκαρφίτσωμα έργου από την κορυφή' : 'Καρφίτσωμα έργου στην κορυφή της λίστας';
      pinBtn.style.color = isPin ? '#fbbf24' : '';
    }

    // Project subtitle
    const parts = [];
    if (project.employer) parts.push(`Εργοδότης: ${project.employer}`);
    if (project.location) parts.push(project.location);
    if (project.startDate) parts.push(`Έναρξη: ${S.formatDateGR(project.startDate)}`);
    if (project.subUnits && project.subUnits.length > 0) parts.push(`${project.subUnits.length} τμήματα/ιδιοκτήτες`);
    metaEl.textContent = parts.join(' • ') || 'Χωρίς επιπλέον στοιχεία';

    const suBtnLabel = document.getElementById('subunits-btn-label');
    if (suBtnLabel) {
      const cnt = (project.subUnits || []).length;
      suBtnLabel.textContent = cnt > 0 ? `Ιδιοκτήτες (${cnt})` : 'Ιδιοκτήτες';
    }

    // Header Lamp (Λαμπάκι Εκκρεμοτήτων)
    const pending = S.getProjectPendingCount(project);
    if (pending > 0) {
      lampBtn.classList.remove('is-clear');
      lampBtn.classList.add('is-alert');
      lampLabel.textContent = `${pending} Εκκρεμή`;
      lampBtn.title = `Υπάρχουν ${pending} ανολοκλήρωτα tasks — πατήστε για προβολή`;
      notesBadge.hidden = false;
      notesBadge.textContent = String(pending);
    } else {
      lampBtn.classList.remove('is-alert');
      lampBtn.classList.add('is-clear');
      lampLabel.textContent = 'Όλα ΟΚ';
      lampBtn.title = 'Όλα τα tasks του έργου έχουν ολοκληρωθεί';
      notesBadge.textContent = '';
      notesBadge.hidden = true;
    }

    // Active tab highlight
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const isAct = btn.getAttribute('data-tab') === st.activeTab;
      btn.classList.toggle('is-active', isAct);
      btn.setAttribute('aria-selected', isAct ? 'true' : 'false');
    });
  }

  function render() {
    const st = S.get();
    const project = S.getActiveProject();
    if (!project) return;

    renderHeader(project);

    const main = document.getElementById('main-content');
    if (st.activeTab === 'diary') {
      window.RenderDiary.render(main, project);
    } else if (st.activeTab === 'materials') {
      window.RenderMaterials.render(main, project);
    } else if (st.activeTab === 'order') {
      window.RenderOrder.render(main, project);
    } else if (st.activeTab === 'sockets') {
      window.RenderSockets.render(main, project);
    } else if (st.activeTab === 'epimetrisi') {
      window.RenderEpimetrisi.render(main, project);
    } else if (st.activeTab === 'notes') {
      window.RenderNotes.render(main, project);
    } else if (st.activeTab === 'plans') {
      window.RenderPlans.render(main, project);
    } else if (st.activeTab === 'yde') {
      window.RenderYde.render(main, project);
    } else if (st.activeTab === 'analysis') {
      window.RenderAnalysis.render(main, project);
    } else if (st.activeTab === 'microscope') {
      window.RenderMicroscope.render(main, project);
    }

    // Inject contextual Companion Banner (Archived OR Quick 1-2 Day Job)
    if (project.status === 'completed') {
      const banner = document.createElement('div');
      banner.className = 'card';
      banner.style.cssText = 'background:#f1f5f9; border-color:#94a3b8; padding:11px 14px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;';
      banner.innerHTML = `
        <div>
          <span class="pill pill-slate">📦 ΑΡΧΕΙΟΘΕΤΗΜΕΝΟ ΕΡΓΟ</span>
          <span style="font-size:0.82rem; color:var(--ink-secondary); margin-left:6px;">
            Ολοκληρώθηκε: <strong>${S.formatDateGR((project.completedAt || '').slice(0, 10))}</strong>
          </span>
        </div>
        <button type="button" id="banner-open-closeout" class="btn btn-primary btn-xs">🔓 Διαχείριση / Επαναφορά</button>
      `;
      main.prepend(banner);
      banner.querySelector('#banner-open-closeout').addEventListener('click', () => {
        window.AppGuardArchive.openCloseoutModal(project);
      });
    } else if (project.projectType === 'quick_job') {
      const banner = document.createElement('div');
      banner.className = 'card card-highlight-amber';
      banner.style.cssText = 'padding:10px 14px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px;';
      banner.innerHTML = `
        <div>
          <span class="pill pill-amber">⚡ ΓΡΗΓΟΡΟ ΕΡΓΟ (1–2 ΗΜΕΡΩΝ)</span>
          <span style="font-size:0.8rem; color:var(--ink-secondary); margin-left:6px;">Συνεργάτης σε εξέλιξη μέχρι ολοκλήρωση</span>
        </div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
          <button type="button" id="qj-bar-order" class="btn btn-outline btn-xs">🛒 Παραγγελία</button>
          <button type="button" id="qj-bar-amount" class="btn btn-outline btn-xs">€ Ποσό</button>
          <button type="button" id="qj-bar-finish" class="btn btn-emerald btn-xs">🏁 Ολοκλήρωση &amp; Κλείσιμο</button>
        </div>
      `;
      main.prepend(banner);
      banner.querySelector('#qj-bar-order').addEventListener('click', () => { st.activeTab = 'order'; render(); });
      banner.querySelector('#qj-bar-amount').addEventListener('click', () => window.AppModals.openAmountModal(st.selectedDate));
      banner.querySelector('#qj-bar-finish').addEventListener('click', () => window.AppGuardArchive.openCloseoutModal(project));
    }

    // Inject Pending Offers from ΝΤ Προσφορές 2026 (awaiting user confirmation to create project + Epimetrisi!)
    if (window.TNSync && typeof window.TNSync.getPendingOffersState === 'function') {
      const poffSt = window.TNSync.getPendingOffersState();
      const pendingList = (poffSt.items || []).filter((x) => x && x.status === 'pending');
      if (pendingList.length > 0) {
        const first = pendingList[0];
        const offerBanner = document.createElement('div');
        offerBanner.className = 'card';
        offerBanner.style.cssText = 'background:#eff6ff; border:2px solid #3b82f6; padding:11px 14px; display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:10px;';
        offerBanner.innerHTML = `
          <div>
            <span class="pill pill-blue">📋 ΝΕΑ ΠΡΟΣΦΟΡΑ ΠΡΟΣ ΕΠΙΒΕΒΑΙΩΣΗ${pendingList.length > 1 ? ' (' + pendingList.length + ')' : ''}</span>
            <div style="font-weight:800; font-size:0.9rem; margin-top:4px; color:#1e3a8a;">
              ${S.escapeHtml(first.clientName)}${first.clientProject && first.clientProject !== first.clientName ? ' — ' + S.escapeHtml(first.clientProject) : ''}
              <span style="color:#047857; margin-left:6px;">${S.formatMoney(first.totalNet)}</span>
              <span style="font-size:0.76rem; color:#475569; font-weight:600;">(${(first.lines || []).length} εργασίες • ${S.formatDateGR(first.offerDate)})</span>
            </div>
            <div style="font-size:0.76rem; color:#1e40af; margin-top:2px;">Δημιουργεί νέο έργο με έτοιμο Προϋπολογισμό &amp; μεταφέρει τις εργασίες στην καρτέλα <strong>📐 Επιμέτρηση</strong>!</div>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" id="poff-accept-new" class="btn btn-emerald btn-xs">✓ Δημιουργία Νέου Έργου</button>
            <button type="button" id="poff-attach-cur" class="btn btn-primary btn-xs">🔗 Στο Τρέχον Έργο</button>
            <button type="button" id="poff-dismiss" class="btn btn-danger-soft btn-xs">✕ Απόρριψη</button>
          </div>
        `;
        main.prepend(offerBanner);

        const buildEpItems = (lines) => {
          const now = new Date().toISOString();
          return (lines || []).map((l) => ({
            id: S.uid('ep'),
            code: String(l.code || ''),
            category: String(l.category || 'Εργασίες Προσφοράς'),
            description: String(l.description || ''),
            unit: String(l.unit || 'τεμάχιο'),
            plannedQty: Math.max(0, Number(l.qty) || 0),
            executedQty: 0,
            unitPrice: Math.max(0, Number(l.unitPrice) || 0),
            source: 'prosfores',
            note: '',
            updatedAt: now
          })).filter((x) => x.description);
        };

        offerBanner.querySelector('#poff-accept-new').addEventListener('click', () => {
          const prjName = first.clientProject && first.clientProject !== first.clientName
            ? `${first.clientName} — ${first.clientProject}`
            : (first.clientProject || first.clientName || 'Νέο Έργο από Προσφορά');
          if (!confirm(`Να δημιουργηθεί το νέο έργο «${prjName}» με Προϋπολογισμό ${S.formatMoney(first.totalNet)} και ${(first.lines || []).length} εργασίες στην Επιμέτρηση;`)) return;
          const created = S.createProject({
            name: prjName,
            employer: first.clientName || '',
            location: first.clientProject || '',
            startDate: first.offerDate || S.todayISO(),
            budget: first.totalNet > 0 ? first.totalNet : null
          });
          created.epimetrisi = {
            sourceLabel: `Προσφορά ΝΤ (${S.formatDateGR(first.offerDate)})`,
            vatRate: 0.24,
            includeVat: Boolean(first.vatIncluded),
            notes: '',
            items: buildEpItems(first.lines),
            updatedAt: new Date().toISOString()
          };
          st.projects.unshift(created);
          st.activeProjectId = created.id;
          st.activeTab = 'epimetrisi';
          S.persist();

          first.status = 'accepted';
          first.acceptedProjectId = created.id;
          first.updatedAt = new Date().toISOString();
          window.TNSync.savePendingOffersState(poffSt);
          render();
          toast(`✓ Δημιουργήθηκε το έργο «${created.name}» & φορτώθηκε η Επιμέτρηση!`);
        });

        offerBanner.querySelector('#poff-attach-cur').addEventListener('click', () => {
          if (!confirm(`Να προστεθούν οι ${(first.lines || []).length} εργασίες της προσφοράς στην Επιμέτρηση του έργου «${project.name}»;`)) return;
          if (!project.epimetrisi || !Array.isArray(project.epimetrisi.items)) project.epimetrisi = S.createEmptyEpimetrisi();
          const newItems = buildEpItems(first.lines);
          project.epimetrisi.items.push(...newItems);
          project.epimetrisi.sourceLabel = `Προσφορά ΝΤ (${S.formatDateGR(first.offerDate)})`;
          project.epimetrisi.updatedAt = new Date().toISOString();
          if ((!project.budget || project.budget <= 0) && first.totalNet > 0) project.budget = first.totalNet;
          project.updatedAt = new Date().toISOString();
          st.activeTab = 'epimetrisi';
          S.persist();

          first.status = 'accepted';
          first.acceptedProjectId = project.id;
          first.updatedAt = new Date().toISOString();
          window.TNSync.savePendingOffersState(poffSt);
          render();
          toast(`✓ Η προσφορά μεταφέρθηκε στην Επιμέτρηση του «${project.name}»!`);
        });

        offerBanner.querySelector('#poff-dismiss').addEventListener('click', () => {
          first.status = 'dismissed';
          first.updatedAt = new Date().toISOString();
          window.TNSync.savePendingOffersState(poffSt);
          render();
          toast('Η πρόταση νέου έργου απορρίφθηκε.');
        });
      }
    }
  }

  function bindGlobalEvents() {
    // Always fetch fresh S.get() inside every handler so Cloud Sync reloads never leave stale state references!

    // Project switcher
    document.getElementById('project-selector').addEventListener('change', (e) => {
      const st = S.get();
      st.activeProjectId = e.target.value;
      st.activeTab = 'diary'; // Open selected project directly on Diary tab
      st.selectedDate = S.todayISO();
      S.persist();
      render();
    });

    // Pin / Unpin active project to top of list (⭐)
    const pinProjectBtn = document.getElementById('btn-pin-project');
    if (pinProjectBtn) {
      pinProjectBtn.addEventListener('click', () => {
        const prj = S.getActiveProject();
        if (!prj) return;
        prj.pinned = !prj.pinned;
        prj.updatedAt = new Date().toISOString();
        S.persist();
        render();
        toast(prj.pinned ? `⭐ Καρφιτσώθηκε στην κορυφή: ${prj.name}` : `Ξεκαρφιτσώθηκε: ${prj.name}`);
      });
    }

    // Compact Project Menu (⋮ Έργο)
    document.getElementById('btn-project-menu').addEventListener('click', () => {
      window.AppModals.openProjectMenuModal(S.getActiveProject());
    });

    // Independent Project Extra Debt button (💳 Οφειλή)
    const extraDebtBtn = document.getElementById('btn-extra-debt');
    if (extraDebtBtn) {
      extraDebtBtn.addEventListener('click', () => {
        window.AppModals.openExtraDebtsModal(S.getActiveProject());
      });
    }

    // Quick 1-2 Day Companion Job
    document.getElementById('btn-quick-job').addEventListener('click', () => {
      window.AppGuardArchive.openQuickJobModal();
    });

    // New Project
    document.getElementById('btn-new-project').addEventListener('click', () => {
      window.AppModals.openProjectModal(null);
    });

    // Header Quick Amount button
    document.getElementById('btn-open-amount-header').addEventListener('click', () => {
      window.AppModals.openAmountModal(S.get().selectedDate);
    });

    // Settings / Helpers / Backup
    document.getElementById('btn-open-settings').addEventListener('click', () => {
      window.AppModals.openSettingsModal();
    });

    // Clicking the Lamp jumps directly to Notes / Tasks tab
    document.getElementById('task-lamp-btn').addEventListener('click', () => {
      S.get().activeTab = 'notes';
      render();
    });

    // Navigation Tabs
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        S.get().activeTab = btn.getAttribute('data-tab');
        render();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });
  }

  function registerOfflineSupport() {
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.protocol === 'http:')) {
      navigator.serviceWorker.register('./sw.js').catch((err) => {
        console.warn('Service Worker registration skipped:', err);
      });
    }
    window.addEventListener('offline', () => toast('Λειτουργία Offline — τα δεδομένα αποθηκεύονται τοπικά'));
    window.addEventListener('online', () => toast('Επανασύνδεση στο δίκτυο (Online)'));
  }

  function boot() {
    S.init();
    bindGlobalEvents();
    registerOfflineSupport();
    if (window.TNSync) {
      const cloudBtn = document.getElementById('btn-cloud-sync-header');
      if (cloudBtn && typeof window.TNSync.mountCloudButton === 'function') {
        let pendingLiveReload = false;
        const applySyncedReload = (res, silent) => {
          const prevY = window.scrollY;
          const prevPrj = S.get() ? S.get().activeProjectId : '';
          const prevTab = S.get() ? S.get().activeTab : 'diary';
          const prevDate = S.get() ? S.get().selectedDate : S.todayISO();
          S.init();
          if (S.get()) {
            if (prevPrj && S.get().projects.some((p) => p.id === prevPrj)) S.get().activeProjectId = prevPrj;
            S.get().activeTab = prevTab || 'diary';
            S.get().selectedDate = prevDate || S.todayISO();
          }
          render();
          window.scrollTo(0, prevY);
          if (!silent) toast('☁️ Συγχρονισμός Ημερολογίου ολοκληρώθηκε!');
          else if (res && res.live) toast('☁️ Ενημερώθηκε αυτόματα από άλλη συσκευή');
        };
        document.addEventListener('focusout', () => {
          if (!pendingLiveReload) return;
          setTimeout(() => {
            const ae = document.activeElement;
            const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA' || ae.tagName === 'SELECT');
            if (!typing && pendingLiveReload) {
              pendingLiveReload = false;
              applySyncedReload({ live: true }, true);
            }
          }, 120);
        });
        window.TNSync.mountCloudButton(cloudBtn, {
          appKey: 'imerologio',
          onSynced: (res, silent) => {
            const modalOpen = document.getElementById('modal-root') && !document.getElementById('modal-root').hidden;
            const ae = document.activeElement;
            const typing = ae && (ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA');
            if (res && res.live && (modalOpen || typing)) {
              pendingLiveReload = true;
              return;
            }
            applySyncedReload(res, silent);
          }
        });
      } else {
        window.TNSync.initCloud();
      }
      // Also pull pending offers from Prosfores in background when online
      window.TNSync.onAuthChange((user) => {
        if (user && typeof window.TNSync.syncAppDoc === 'function') {
          window.TNSync.syncAppDoc('pendingOffers').then((r) => {
            if (r && r.ok) render();
          });
        }
      });
    }
    render();
  }

  document.addEventListener('DOMContentLoaded', boot);

  return {
    render,
    toast
  };
})();
