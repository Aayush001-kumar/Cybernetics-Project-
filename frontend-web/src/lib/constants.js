export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3001';

export const WS_URL = process.env.NEXT_PUBLIC_WS_URL || '';

export const ROLES = {
  PATIENT: 'patient',
  DOCTOR: 'doctor',
  ADMIN: 'admin',
};

export const MAX_REPORT_SIZE_BYTES = 5 * 1024 * 1024;
export const ALLOWED_REPORT_TYPES = ['application/pdf', 'image/jpeg', 'image/png'];
