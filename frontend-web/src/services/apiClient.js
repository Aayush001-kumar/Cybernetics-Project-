import { API_BASE_URL } from '../lib/constants';

export async function apiRequest(path, { method = 'GET', body, token, headers = {} } = {}) {
  const reqHeaders = {
    'Content-Type': 'application/json',
    ...headers,
  };
  if (token) {
    reqHeaders.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers: reqHeaders,
    body: body ? JSON.stringify(body) : undefined,
  });

  const payload = await res.json().catch(() => ({
    ok: false,
    error: { code: 'INVALID_RESPONSE', message: 'Unexpected server response' },
  }));

  if (!res.ok || !payload.ok) {
    const err = new Error(payload?.error?.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.code = payload?.error?.code || 'API_ERROR';
    err.details = payload?.error?.details;
    throw err;
  }

  return payload;
}
