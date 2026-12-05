import * as SQLite from 'expo-sqlite';

let dbPromise = null;

async function getDb() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('carelink_cache.db').then(async (db) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS kv_cache (
          key TEXT PRIMARY KEY NOT NULL,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
      return db;
    });
  }
  return dbPromise;
}

export async function setCachedJson(key, value, adapter = null) {
  // Never store medical report binary/files offline.
  if (key.includes('report_file') || key.includes('medical_file')) {
    throw new Error('Medical files must never be stored offline');
  }
  const serialized = JSON.stringify(value);
  const now = new Date().toISOString();
  if (adapter) {
    return adapter.set(key, serialized);
  }
  const db = await getDb();
  await db.runAsync(
    'INSERT OR REPLACE INTO kv_cache (key, value, updated_at) VALUES (?, ?, ?)',
    [key, serialized, now]
  );
}

export async function getCachedJson(key, fallback = null, adapter = null) {
  if (adapter) {
    const raw = await adapter.get(key);
    return raw ? JSON.parse(raw) : fallback;
  }
  const db = await getDb();
  const row = await db.getFirstAsync('SELECT value FROM kv_cache WHERE key = ?', [key]);
  return row ? JSON.parse(row.value) : fallback;
}
