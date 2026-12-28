/* =========================================================
   Storage Engine: localStorage (structured data) + IndexedDB (photos)
   ========================================================= */

window.AppStorage = (function () {
  const STATE_KEY = 'imerologio_ergou_state_v1';
  const DB_NAME = 'imerologio_ergou_media_v1';
  const STORE_NAME = 'photos';

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (err) {
      console.error('Failed to load state:', err);
      return null;
    }
  }

  function saveState(state) {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(state));
      return true;
    } catch (err) {
      console.error('Failed to save state:', err);
      return false;
    }
  }

  function openMediaDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function savePhotoBlob(photoId, dataUrl) {
    try {
      const db = await openMediaDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(dataUrl, photoId);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      console.warn('IndexedDB save failed, skipping local blob:', err);
      return false;
    }
  }

  async function getPhotoBlob(photoId) {
    try {
      const db = await openMediaDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(photoId);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch (err) {
      return null;
    }
  }

  async function deletePhotoBlob(photoId) {
    try {
      const db = await openMediaDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(photoId);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      return false;
    }
  }

  function openDataUrlInNewTab(dataUrl, fileName) {
    if (!dataUrl) return;
    try {
      const parts = dataUrl.split(',');
      const mimeMatch = parts[0].match(/:(.*?);/);
      const mime = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
      const bin = atob(parts[1]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: mime });
      const url = URL.createObjectURL(blob);
      const win = window.open(url, '_blank');
      if (!win) {
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName || 'file';
        a.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (err) {
      console.error('Failed to open file:', err);
    }
  }

  function downloadDataUrl(dataUrl, fileName) {
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = fileName || 'document';
    a.click();
  }

  async function hasMediaBlob(id) {
    const val = await getPhotoBlob(id);
    return Boolean(val);
  }

  return {
    STATE_KEY,
    loadState,
    saveState,
    savePhotoBlob,
    getPhotoBlob,
    deletePhotoBlob,
    saveMediaBlob: savePhotoBlob,
    getMediaBlob: getPhotoBlob,
    deleteMediaBlob: deletePhotoBlob,
    hasMediaBlob,
    openDataUrlInNewTab,
    downloadDataUrl
  };
})();
