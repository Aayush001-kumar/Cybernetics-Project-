import * as SecureStore from 'expo-secure-store';

const SESSION_KEY = 'carelink_secure_session';

export async function saveTokensSecurely(session) {
  await SecureStore.setItemAsync(SESSION_KEY, JSON.stringify(session));
}

export async function getSecureSession() {
  try {
    const raw = await SecureStore.getItemAsync(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export async function clearSecureSession() {
  await SecureStore.deleteItemAsync(SESSION_KEY);
}
