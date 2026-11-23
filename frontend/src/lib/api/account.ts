import { apiFetch, type AuthUser } from './client';

export interface UpdateProfileInput {
  fullName: string;
  /** null removes the number. */
  phone: string | null;
}

export const accountApi = {
  updateProfile: (input: UpdateProfileInput) => apiFetch<AuthUser>('/api/auth/me', { method: 'PATCH', json: input }),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiFetch<void>('/api/auth/change-password', { method: 'POST', json: { currentPassword, newPassword } }),
  logoutAll: () => apiFetch<void>('/api/auth/logout-all', { method: 'POST' }),
  forgotPassword: (email: string) => apiFetch<void>('/api/auth/forgot-password', { method: 'POST', json: { email } }),
  resetPassword: (token: string, newPassword: string) =>
    apiFetch<void>('/api/auth/reset-password', { method: 'POST', json: { token, newPassword } }),
};

/** Same rule as the backend: 8-72 characters with at least one letter and one digit. */
export function passwordProblem(password: string): string | null {
  if (password.length < 8) return 'Mật khẩu tối thiểu 8 ký tự.';
  if (password.length > 72) return 'Mật khẩu tối đa 72 ký tự.';
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Mật khẩu phải có cả chữ và số.';
  return null;
}
