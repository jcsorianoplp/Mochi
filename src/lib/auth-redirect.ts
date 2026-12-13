export function sanitizeNextPath(rawNext: string | null | undefined, fallback = '/'): string {
  if (!rawNext || typeof rawNext !== 'string') return fallback;
  const trimmed = rawNext.trim();
  // Must be a relative internal path and never protocol-relative (//evil.com)
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
    return fallback;
  }
  return trimmed;
}

export function validateNewPassword(
  password: string,
  confirmPassword: string
): string | null {
  if (password.length < 6) {
    return 'Password must be at least 6 characters.';
  }
  if (password !== confirmPassword) {
    return 'Passwords do not match. Please double-check both fields.';
  }
  return null;
}