/* =========================================================
   Sync Bridge — Vision Board 2027 & «Πορτοφόλι μου» Rules
   Ready for Phase 2 live cloud/Firestore integration
   ========================================================= */

window.SyncBridge = (function () {
  /**
   * Rules from specification:
   * 1. Diary work tasks (without monetary amount) NEVER go to Vision Board.
   * 2. Expense with category 'other' («Λοιπά») goes to Vision Board 2027
   *    "Γρήγορη Καταχώρηση" (syncStatus = 'pending_visionboard'), awaiting
   *    expense details completion there.
   * 3. Entries originating from «Πορτοφόλι μου» or incomplete entries
   *    only appear in Project Diary Analysis AFTER completion in Vision Board.
   */

  function classifyNewTransaction(tx) {
    // Only monetary transactions enter the sync pipeline
    if (!tx || !(Number(tx.amount) > 0)) {
      return {
        syncStatus: 'local_only',
        targetApp: null,
        visionBoardCompleted: false
      };
    }

    if (tx.kind === 'expense' && tx.expenseCategory === 'other') {
      return {
        syncStatus: 'pending_visionboard',
        targetApp: 'vision_board_2027_quick_entry',
        visionBoardCompleted: false
      };
    }

    return {
      syncStatus: 'ready_for_sync',
      targetApp: 'vision_board_2027_and_wallet',
      visionBoardCompleted: true
    };
  }

  function isVisibleInProject(tx) {
    if (!tx) return false;
    // External entries from "Πορτοφόλι μου" appear ONLY after completed in Vision Board
    if (tx.source === 'wallet' && !tx.visionBoardCompleted) {
      return false;
    }
    // Incomplete entries from external/basic incomplete state wait for Vision Board
    if (tx.syncStatus === 'incomplete_hidden' && !tx.visionBoardCompleted) {
      return false;
    }
    return true;
  }

  function enqueueTransaction(project, tx) {
    const st = window.AppState.get();
    if (!st.syncQueue) st.syncQueue = [];

    // Do NOT push non-monetary records
    if (!(Number(tx.amount) > 0)) return null;

    const item = {
      id: window.AppState.uid('sync'),
      createdAt: new Date().toISOString(),
      projectId: project.id,
      projectName: project.name,
      transactionId: tx.id,
      kind: tx.kind,
      amount: tx.amount,
      category: tx.kind === 'expense' ? tx.expenseCategory : tx.paymentStatus,
      destination: tx.syncStatus === 'pending_visionboard'
        ? 'Vision Board 2027 → Γρήγορη Καταχώρηση (Εκκρεμεί επεξεργασία)'
        : 'Vision Board 2027 & Πορτοφόλι μου',
      status: tx.syncStatus
    };

    st.syncQueue.unshift(item);
    return item;
  }

  function removeTransactionFromQueue(txId) {
    const st = window.AppState.get();
    if (!st.syncQueue) return;
    st.syncQueue = st.syncQueue.filter((q) => q.transactionId !== txId);
  }

  function markVisionBoardProcessed(project, txId) {
    const tx = (project.transactions || []).find((t) => t.id === txId);
    if (!tx) return;
    tx.syncStatus = 'synced';
    tx.visionBoardCompleted = true;
    const st = window.AppState.get();
    (st.syncQueue || []).forEach((q) => {
      if (q.transactionId === txId) q.status = 'synced';
    });
    window.AppState.persist();
  }

  function getStatusLabel(tx) {
    switch (tx.syncStatus) {
      case 'pending_visionboard':
        return { text: 'Εκκρεμεί Vision Board (Γρήγορη Καταχώρηση)', cls: 'pill-amber' };
      case 'synced':
        return { text: 'Συγχρονισμένο', cls: 'pill-green' };
      case 'ready_for_sync':
        return { text: 'Έτοιμο για Sync', cls: 'pill-blue' };
      default:
        return { text: 'Τοπικό', cls: 'pill-slate' };
    }
  }

  return {
    classifyNewTransaction,
    isVisibleInProject,
    enqueueTransaction,
    removeTransactionFromQueue,
    markVisionBoardProcessed,
    getStatusLabel
  };
})();
