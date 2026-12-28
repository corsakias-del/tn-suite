/* =========================================================
   Storage Engine for Αποθήκη Έδρας + Same-Origin Suite Readers
   ========================================================= */

window.ApothikiStorage = (function () {
  const STATE_KEY = 'tn_apothiki_state_v1';
  const IMEROLOGIO_KEY = 'imerologio_ergou_state_v1';
  const MYTIMOLOGIO_KEY = 'tn_timologio_v20_state';

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      console.error('Apothiki loadState error:', err);
      return null;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      console.error('Apothiki saveState error:', err);
      return false;
    }
  }

  function readLocalImerologio() {
    try {
      const raw = localStorage.getItem(IMEROLOGIO_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  function readLocalMyTimologio() {
    try {
      const raw = localStorage.getItem(MYTIMOLOGIO_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) {
      return null;
    }
  }

  return {
    STATE_KEY,
    loadState,
    saveState,
    readLocalImerologio,
    readLocalMyTimologio
  };
})();
