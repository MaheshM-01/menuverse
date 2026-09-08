/**
 * Offline Encrypted IndexedDB Store.
 * Uses native Web Crypto API (AES-GCM) for offline data-at-rest encryption.
 */

const DB_NAME = "menukit_offline_db";
const DB_VERSION = 1;
const STORE_ORDERS = "offline_orders";
const STORE_CATALOG = "offline_catalog";

// AES-GCM Key derivation (in-memory per session or fixed salt)
async function getCryptoKey(): Promise<CryptoKey> {
  const rawKey = new TextEncoder().encode("menukit_offline_salt_key_32bytes!!");
  return crypto.subtle.importKey(
    "raw",
    rawKey.slice(0, 32),
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"]
  );
}

async function encryptData(data: any): Promise<{ cipher: string; iv: string }> {
  const key = await getCryptoKey();
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(data));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoded
  );
  return {
    cipher: btoa(String.fromCharCode(...new Uint8Array(encrypted))),
    iv: btoa(String.fromCharCode(...iv)),
  };
}

async function decryptData(cipherB64: string, ivB64: string): Promise<any> {
  const key = await getCryptoKey();
  const iv = Uint8Array.from(atob(ivB64), (c) => c.charCodeAt(0));
  const encrypted = Uint8Array.from(atob(cipherB64), (c) => c.charCodeAt(0));
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    encrypted
  );
  return JSON.parse(new TextDecoder().decode(decrypted));
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = (e.target as IDBOpenDBRequest).result;
      if (!db.objectStoreNames.contains(STORE_ORDERS)) {
        db.createObjectStore(STORE_ORDERS, { keyPath: "idempotency_key" });
      }
      if (!db.objectStoreNames.contains(STORE_CATALOG)) {
        db.createObjectStore(STORE_CATALOG, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export interface OfflineOrderRecord {
  idempotency_key: string;
  order_payload: any;
  created_at: string;
  sync_status: "PENDING" | "SYNCING" | "SYNCED" | "CONFLICT";
  error_message?: string;
}

export const offlineDB = {
  async saveOrder(orderPayload: any, idempotencyKey: string): Promise<void> {
    const db = await openDB();
    const { cipher, iv } = await encryptData(orderPayload);
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ORDERS, "readwrite");
      const store = tx.objectStore(STORE_ORDERS);
      store.put({
        idempotency_key: idempotencyKey,
        cipher,
        iv,
        created_at: new Date().toISOString(),
        sync_status: "PENDING",
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async getPendingOrders(): Promise<OfflineOrderRecord[]> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ORDERS, "readonly");
      const store = tx.objectStore(STORE_ORDERS);
      const req = store.getAll();
      req.onsuccess = async () => {
        const results: OfflineOrderRecord[] = [];
        for (const item of req.result) {
          if (item.sync_status === "PENDING" || item.sync_status === "CONFLICT") {
            try {
              const payload = await decryptData(item.cipher, item.iv);
              results.push({
                idempotency_key: item.idempotency_key,
                order_payload: payload,
                created_at: item.created_at,
                sync_status: item.sync_status,
                error_message: item.error_message,
              });
            } catch {
              // Ignore corrupted decryption
            }
          }
        }
        resolve(results);
      };
      req.onerror = () => reject(req.error);
    });
  },

  async markOrderSynced(idempotencyKey: string): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ORDERS, "readwrite");
      const store = tx.objectStore(STORE_ORDERS);
      store.delete(idempotencyKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  async markOrderConflict(idempotencyKey: string, errorMsg: string): Promise<void> {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_ORDERS, "readwrite");
      const store = tx.objectStore(STORE_ORDERS);
      const req = store.get(idempotencyKey);
      req.onsuccess = () => {
        if (req.result) {
          req.result.sync_status = "CONFLICT";
          req.result.error_message = errorMsg;
          store.put(req.result);
        }
        resolve();
      };
      req.onerror = () => reject(req.error);
    });
  },
};
