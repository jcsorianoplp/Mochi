import { describe, expect, it } from 'vitest';
import { sanitizeNextPath, validateNewPassword } from './auth-redirect';

describe('auth redirect and password reset helpers', () => {
  it('allows safe internal paths and blocks open redirects', () => {
    expect(sanitizeNextPath('/reset-password')).toBe('/reset-password');
    expect(sanitizeNextPath('/?action=ping')).toBe('/?action=ping');
    expect(sanitizeNextPath('https://evil.com')).toBe('/');
    expect(sanitizeNextPath('//evil.com')).toBe('/');
    expect(sanitizeNextPath('/\\evil.com')).toBe('/');
    expect(sanitizeNextPath(null)).toBe('/');
  });

  it('validates password length and confirmation match', () => {
    expect(validateNewPassword('12345', '12345')).toContain('at least 6');
    expect(validateNewPassword('mochi123', 'mochi456')).toContain('do not match');
    expect(validateNewPassword('mochi123', 'mochi123')).toBeNull();
  });
});