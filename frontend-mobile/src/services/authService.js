import { apiRequest } from './apiClient';
import {
  clearSecureSession,
  getSecureSession,
  saveTokensSecurely,
} from '../offline/secureTokens';

export async function initiateOtp(email) {
  return apiRequest('/auth/login/initiate', {
    method: 'POST',
    body: { email },
  });
}

export async function verifyOtp({ email, session, code }) {
  const res = await apiRequest('/auth/login/verify', {
    method: 'POST',
    body: { email, session, code },
  });
  await saveTokensSecurely(res.data);
  return res.data;
}

export async function loadSession() {
  return getSecureSession();
}

export async function logout() {
  await clearSecureSession();
}
