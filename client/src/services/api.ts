// Frontend API Service for MongoDB Atlas Backend

export interface DatabaseStatus {
  connected: boolean;
  cluster: string;
  database: string;
  pingMs?: number;
  lastChecked: string;
  collections?: Record<string, number>;
  error?: string;
}

const rawApiUrl = (import.meta as any).env?.VITE_API_URL;
const API_BASE = rawApiUrl ? `${rawApiUrl.replace(/\/$/, '')}/api` : '/api';

// Check connection to MongoDB Atlas
export async function checkDatabaseHealth(): Promise<DatabaseStatus> {
  const start = performance.now();
  try {
    const res = await fetch(`${API_BASE}/health`, { method: 'GET' });
    const pingMs = Math.round(performance.now() - start);

    if (res.ok) {
      const data = await res.json();
      return {
        connected: data.database?.connected ?? true,
        cluster: data.database?.cluster ?? 'MongoDB Atlas',
        database: data.database?.database ?? 'shankara_admin_db',
        pingMs,
        lastChecked: new Date().toLocaleTimeString(),
        error: data.database?.error ?? undefined,
      };
    } else {
      return {
        connected: false,
        cluster: 'MongoDB Atlas',
        database: 'shankara_admin_db',
        pingMs,
        lastChecked: new Date().toLocaleTimeString(),
        error: `Server responded with ${res.status}`,
      };
    }
  } catch (err: any) {
    return {
      connected: false,
      cluster: 'MongoDB Atlas',
      database: 'shankara_admin_db',
      lastChecked: new Date().toLocaleTimeString(),
      error: err.message || 'Cannot reach backend server',
    };
  }
}

// Fetch all items from a collection
export async function apiGetCollection<T = any>(collection: string, fallbackData: T[]): Promise<T[]> {
  try {
    const res = await fetch(`${API_BASE}/${collection}`);
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        return data;
      }
    }
  } catch (err) {
    console.warn(`[Cloud Sync] Using local cache for ${collection}:`, err);
  }
  return fallbackData;
}

// Save or update an item in MongoDB
export async function apiSaveItem<T = any>(collection: string, item: T): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/${collection}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(item),
    });
    return res.ok;
  } catch (err) {
    console.error(`[Cloud Save Error] ${collection}:`, err);
    return false;
  }
}

// Delete an item from MongoDB
export async function apiDeleteItem(collection: string, id: string): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE}/${collection}/${id}`, {
      method: 'DELETE',
    });
    return res.ok;
  } catch (err) {
    console.error(`[Cloud Delete Error] ${collection}:`, err);
    return false;
  }
}

// Track per-collection write queues and epochs so rapid mutations serialize cleanly
// and in-flight writes are never overwritten by a stale cloud sync read.
const collectionWriteQueues = new Map<string, Promise<boolean>>();
const collectionWriteEpochs = new Map<string, number>();

export function hasPendingCloudWrites(collection?: string): boolean {
  if (collection) return collectionWriteQueues.has(collection);
  return collectionWriteQueues.size > 0;
}

// Batch replace/update a whole collection (serialized per collection)
export function apiBatchSave<T = any>(collection: string, items: T[]): Promise<boolean> {
  const nextEpoch = (collectionWriteEpochs.get(collection) || 0) + 1;
  collectionWriteEpochs.set(collection, nextEpoch);

  const prev = collectionWriteQueues.get(collection) || Promise.resolve(true);
  const run = prev
    .catch(() => false)
    .then(async () => {
      try {
        const res = await fetch(`${API_BASE}/${collection}/batch`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items }),
        });
        return res.ok;
      } catch (err) {
        console.error(`[Cloud Batch Error] ${collection}:`, err);
        return false;
      }
    });

  collectionWriteQueues.set(collection, run);
  run.finally(() => {
    if (collectionWriteQueues.get(collection) === run) {
      collectionWriteQueues.delete(collection);
    }
  });
  return run;
}

// Synchronize all data from MongoDB into local state
export async function syncAllFromMongo(): Promise<Record<string, any> | null> {
  try {
    const res = await fetch(`${API_BASE}/sync/all`);
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.error('[Cloud Sync All Error]:', err);
  }
  return null;
}

// Storage Key Mappings matching each module's localStorage key
export const COLLECTION_KEYS: Record<string, string> = {
  invoices: 'invoice_admin_invoices',
  recurring_templates: 'invoice_admin_recurring_invoices',
  credit_notes: 'invoice_admin_credit_notes',
  misc_income: 'shankara_misc_income_data',
  misc_income_categories: 'shankara_misc_income_categories',
  clients: 'invoice_admin_clients',
  expenses: 'shankara_expenses_data',
  recurring_expense_templates: 'shankara_recurring_expense_templates',
  expense_categories: 'shankara_expense_categories',
  subscriptions: 'shankara_subscriptions_data',
  subscription_categories: 'shankara_subscription_categories',
  compliances: 'shankara_compliance_calendar_records',
  billing_profiles: 'invoice_admin_billing_profiles',
  employees: 'shankara_employees_data',
  ad_ledger: 'shankara_ad_ledger_data',
  proposals: 'shankara_proposals_data',
  quotations: 'shankara_quotations_data',
};

export const COLLECTION_EVENTS: Record<string, string> = {
  invoices: 'invoices_updated',
  recurring_templates: 'recurring_invoices_updated',
  credit_notes: 'credit_notes_updated',
  misc_income: 'misc_income_updated',
  misc_income_categories: 'misc_income_categories_updated',
  clients: 'clients_updated',
  expenses: 'expenses_updated',
  recurring_expense_templates: 'expense_templates_updated',
  expense_categories: 'expense_categories_updated',
  subscriptions: 'subscriptions_updated',
  subscription_categories: 'subscription_categories_updated',
  compliances: 'compliance_updated',
  billing_profiles: 'billing_profiles_updated',
  employees: 'employees_updated',
  ad_ledger: 'ad_ledger_updated',
  proposals: 'proposals-changed',
  quotations: 'quotations_updated',
};

let activeSyncPromise: Promise<void> | null = null;
let lastSyncTimestamp = 0;

// Pull authoritative state from MongoDB Atlas on app load / manual re-sync
export async function initializeCloudSync(): Promise<void> {
  if (activeSyncPromise) {
    return activeSyncPromise;
  }

  activeSyncPromise = (async () => {
    try {
      // Wait for any in-flight local writes to finish before pulling from MongoDB
      if (collectionWriteQueues.size > 0) {
        await Promise.allSettled(Array.from(collectionWriteQueues.values()));
      }

      const status = await checkDatabaseHealth();
      if (!status.connected) {
        console.warn('[Cloud Sync] Backend or MongoDB Atlas is offline. Running in local cache mode.');
        return;
      }

      const epochsAtStart = new Map<string, number>();
      for (const collection of Object.keys(COLLECTION_KEYS)) {
        epochsAtStart.set(collection, collectionWriteEpochs.get(collection) || 0);
      }

      const remoteData = await syncAllFromMongo();
      if (!remoteData) return;

      for (const [collection, key] of Object.entries(COLLECTION_KEYS)) {
        // Skip overwriting if a new local mutation started for this collection while fetching
        const currentEpoch = collectionWriteEpochs.get(collection) || 0;
        if (currentEpoch !== (epochsAtStart.get(collection) || 0) || collectionWriteQueues.has(collection)) {
          continue;
        }

        const remoteItems = remoteData[collection];
        if (remoteItems === undefined) continue;

        if (collection === 'billing_profiles') {
          const profileObj = Array.isArray(remoteItems) ? remoteItems[0] : remoteItems;
          if (profileObj && typeof profileObj === 'object' && profileObj.company) {
            localStorage.setItem(key, JSON.stringify(profileObj));
            const evt = COLLECTION_EVENTS[collection];
            if (evt) window.dispatchEvent(new Event(evt));
          }
          continue;
        }

        if (
          collection === 'expense_categories' ||
          collection === 'subscription_categories' ||
          collection === 'misc_income_categories'
        ) {
          if (Array.isArray(remoteItems) && remoteItems.length > 0) {
            const names = Array.from(
              new Set(
                remoteItems
                  .map((item: any) => (typeof item === 'string' ? item.trim() : String(item?.name || '').trim()))
                  .filter(Boolean)
              )
            );
            if (names.length > 0) {
              localStorage.setItem(key, JSON.stringify(names));
              const evt = COLLECTION_EVENTS[collection];
              if (evt) window.dispatchEvent(new Event(evt));
            }
          } else {
            // One-time migration if categories were customized locally before cloud sync existed
            try {
              const localRaw = localStorage.getItem(key);
              if (localRaw) {
                const parsed = JSON.parse(localRaw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                  const prefix =
                    collection === 'expense_categories'
                      ? 'exp-cat'
                      : collection === 'misc_income_categories'
                        ? 'misc-inc-cat'
                        : 'sub-cat';
                  const docs = parsed
                    .map((item: any) => (typeof item === 'string' ? item.trim() : String(item?.name || '').trim()))
                    .filter(Boolean)
                    .map((name: string, idx: number) => ({ id: `${prefix}-${idx + 1}`, name }));
                  if (docs.length > 0) {
                    apiBatchSave(collection, docs).catch(console.warn);
                  }
                }
              }
            } catch {
              // Ignore malformed localStorage cache
            }
          }
          continue;
        }

        if (Array.isArray(remoteItems)) {
          // Deduplicate by id (or type:id for invoices) so accidental duplicate DB rows never inflate totals or break React keys
          const seenKeys = new Set<string>();
          const deduped = remoteItems.filter((item: any) => {
            if (!item || typeof item !== 'object' || item.id === undefined || item.id === null) return true;
            const k = collection === 'invoices' ? `${item.type || 'COMPANY'}:${String(item.id)}` : String(item.id);
            if (seenKeys.has(k)) return false;
            seenKeys.add(k);
            return true;
          });
          // MongoDB Atlas is the source of truth; preserve empty arrays so deleted items stay deleted
          localStorage.setItem(key, JSON.stringify(deduped));
          const evt = COLLECTION_EVENTS[collection];
          if (evt) {
            window.dispatchEvent(new Event(evt));
          }
        }
      }
      lastSyncTimestamp = Date.now();
      window.dispatchEvent(new CustomEvent('notifications-changed'));
      window.dispatchEvent(new CustomEvent('cloud_sync_complete'));
      console.log('[Cloud Sync] Synchronized with MongoDB Atlas.');
    } catch (err) {
      console.error('[Cloud Sync] Initialization error:', err);
    } finally {
      activeSyncPromise = null;
    }
  })();

  return activeSyncPromise;
}

// Re-sync from MongoDB if sufficient time has elapsed since last pull (safe against in-flight writes)
export function syncIfStale(maxAgeMs = 15000): Promise<void> {
  if (Date.now() - lastSyncTimestamp < maxAgeMs) {
    return Promise.resolve();
  }
  return initializeCloudSync();
}
