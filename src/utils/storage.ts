import { Adjustments, FilterPreset, Layer, TransformState } from '../types/editor';

const DB_NAME = 'lumina-studio-db';
const DB_VERSION = 1;
const STORE_NAME = 'kv';
const DRAFT_KEY = 'current-draft';
const PRESETS_KEY = 'custom-presets';
const LUTS_KEY = 'custom-luts';

export interface SavedDraft {
  imageSrc: string;
  imageName: string;
  naturalWidth: number;
  naturalHeight: number;
  adjustments: Adjustments;
  activePresetId: string;
  presetIntensity: number;
  transform: TransformState;
  layers: Layer[];
  savedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not available'));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet<T>(key: string, value: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).put(value, key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

async function idbGet<T>(key: string): Promise<T | null> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readonly');
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => {
      db.close();
      resolve((req.result as T) ?? null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error);
    };
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}

export async function saveDraft(draft: SavedDraft): Promise<void> {
  try {
    await idbSet(DRAFT_KEY, draft);
  } catch (err) {
    console.warn('Không thể tự lưu dự án vào IndexedDB:', err);
  }
}

export async function loadDraft(): Promise<SavedDraft | null> {
  try {
    return await idbGet<SavedDraft>(DRAFT_KEY);
  } catch {
    return null;
  }
}

export async function clearDraft(): Promise<void> {
  try {
    await idbDelete(DRAFT_KEY);
  } catch {
    // ignore
  }
}

export async function saveCustomPresets(presets: FilterPreset[]): Promise<void> {
  try {
    await idbSet(PRESETS_KEY, presets);
  } catch (err) {
    console.warn('Không thể lưu preset tùy chỉnh:', err);
  }
}

export async function loadCustomPresets(): Promise<FilterPreset[]> {
  try {
    return (await idbGet<FilterPreset[]>(PRESETS_KEY)) ?? [];
  } catch {
    return [];
  }
}

export async function saveCustomLuts<T>(luts: T[]): Promise<void> {
  try {
    await idbSet(LUTS_KEY, luts);
  } catch (err) {
    console.warn('Không thể lưu LUT tùy chỉnh:', err);
  }
}

export async function loadCustomLuts<T>(): Promise<T[]> {
  try {
    return (await idbGet<T[]>(LUTS_KEY)) ?? [];
  } catch {
    return [];
  }
}
