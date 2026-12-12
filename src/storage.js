// Sandbox-safe persistence (IndexedDB v2 with image_cache + localStorage + in-memory fallback) + JSON backup helpers

const DB_NAME = 'AtelierWardrobeDB';
const STORE_NAME = 'wardrobe_state';
const IMAGE_STORE = 'image_cache';
const STATE_KEY = 'primary_v1';
const LS_KEY = 'atelier_wardrobe_v2';

let memoryFallback = null;
const memoryImageCache = new Map();

function openDbSafe() {
  return new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') {
        resolve(null);
        return;
      }
      const req = indexedDB.open(DB_NAME, 2);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
        if (!db.objectStoreNames.contains(IMAGE_STORE)) {
          db.createObjectStore(IMAGE_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getCachedImage(imagePath) {
  if (!imagePath) return '';
  if (memoryImageCache.has(imagePath)) return memoryImageCache.get(imagePath);
  try {
    const db = await openDbSafe();
    if (!db) return '';
    const val = await new Promise((resolve) => {
      try {
        const tx = db.transaction(IMAGE_STORE, 'readonly');
        const req = tx.objectStore(IMAGE_STORE).get(imagePath);
        req.onsuccess = () => resolve(req.result || '');
        req.onerror = () => resolve('');
      } catch {
        resolve('');
      }
    });
    if (val) memoryImageCache.set(imagePath, val);
    return val;
  } catch {
    return '';
  }
}

export async function setCachedImage(imagePath, dataUrl) {
  if (!imagePath || !dataUrl) return;
  memoryImageCache.set(imagePath, dataUrl);
  try {
    const db = await openDbSafe();
    if (!db) return;
    await new Promise((resolve) => {
      try {
        const tx = db.transaction(IMAGE_STORE, 'readwrite');
        tx.objectStore(IMAGE_STORE).put(dataUrl, imagePath);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch {
        resolve(false);
      }
    });
  } catch {
    // Ignore storage errors in restricted environments
  }
}

export async function loadWardrobeState() {
  try {
    const db = await openDbSafe();
    if (db) {
      const val = await new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readonly');
          const store = tx.objectStore(STORE_NAME);
          const getReq = store.get(STATE_KEY);
          getReq.onsuccess = () => resolve(getReq.result || null);
          getReq.onerror = () => resolve(null);
        } catch {
          resolve(null);
        }
      });
      if (val && Array.isArray(val.items)) return val;
    }
  } catch {
    // Fallback below
  }

  try {
    if (typeof localStorage !== 'undefined') {
      const raw = localStorage.getItem(LS_KEY) || localStorage.getItem('atelier_wardrobe_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.items)) return parsed;
      }
    }
  } catch {
    // Ignore storage quota / sandbox block
  }

  return memoryFallback;
}

export async function saveWardrobeState(state) {
  memoryFallback = state;

  try {
    const db = await openDbSafe();
    if (db) {
      await new Promise((resolve) => {
        try {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          const store = tx.objectStore(STORE_NAME);
          store.put(state, STATE_KEY);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        } catch {
          resolve(false);
        }
      });
    }
  } catch {
    // Continue to localStorage mirror
  }

  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(LS_KEY, JSON.stringify(state));
    }
  } catch {
    // Exceeded localStorage 5MB quota or blocked by iframe sandbox
  }
}

export function triggerBackupDownload(state) {
  const payload = JSON.stringify({
    app: 'AtelierWardrobe',
    version: 2,
    exportedAt: new Date().toISOString(),
    items: state.items || [],
    outfits: state.outfits || [],
    deletedIds: state.deletedIds || [],
  }, null, 2);

  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `atelier-wardrobe-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function parseBackupFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(reader.result);
        if (!data || !Array.isArray(data.items) || !Array.isArray(data.outfits)) {
          reject(new Error('备份文件格式不正确，缺少 items 或 outfits 数组'));
          return;
        }
        resolve({ items: data.items, outfits: data.outfits, deletedIds: data.deletedIds || [] });
      } catch {
        reject(new Error('无法解析 JSON 文件'));
      }
    };
    reader.onerror = () => reject(new Error('读取文件失败'));
    reader.readAsText(file);
  });
}
