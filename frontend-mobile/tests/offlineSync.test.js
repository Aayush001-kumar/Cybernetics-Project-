const { setCachedJson, getCachedJson } = require('../src/offline/storage');
const { enqueueOfflineAction, flushSyncQueue } = require('../src/offline/syncQueue');

function createMemoryAdapter() {
  const map = new Map();
  return {
    get: async (k) => map.get(k) || null,
    set: async (k, v) => { map.set(k, v); },
  };
}

describe('mobile offline storage & syncQueue', () => {
  test('blocks storing medical report files offline', async () => {
    const adapter = createMemoryAdapter();
    await expect(setCachedJson('medical_file_123', { data: 'secret' }, adapter)).rejects.toThrow(
      'never be stored offline'
    );
  });

  test('queues offline appointment and flushes with idempotencyKey on reconnect', async () => {
    const adapter = createMemoryAdapter();
    await enqueueOfflineAction(
      {
        type: 'CREATE_APPOINTMENT',
        payload: { doctorId: 'doc-1', slotStartUtc: '2026-12-10T09:00:00.000Z', reason: 'Checkup' },
      },
      adapter
    );

    const calls = [];
    const res = await flushSyncQueue({
      token: 'jwt-123',
      adapter,
      apiRequest: async (path, opts) => {
        calls.push({ path, opts });
        return { ok: true };
      },
    });

    expect(res.synced).toBe(1);
    expect(res.remaining).toBe(0);
    expect(calls[0].path).toBe('/appointments');
    expect(calls[0].opts.body.idempotencyKey).toBeTruthy();
  });

  test('applies server-wins on 409 conflict', async () => {
    const adapter = createMemoryAdapter();
    await enqueueOfflineAction(
      { type: 'CREATE_APPOINTMENT', payload: { doctorId: 'doc-1' } },
      adapter
    );

    const res = await flushSyncQueue({
      token: 'jwt-123',
      adapter,
      apiRequest: async () => {
        const err = new Error('Slot already booked');
        err.status = 409;
        throw err;
      },
    });

    expect(res.synced).toBe(0);
    expect(res.remaining).toBe(0);
    expect(res.conflicts).toHaveLength(1);
    const q = await getCachedJson('pending_sync_queue', [], adapter);
    expect(q).toEqual([]);
  });
});
