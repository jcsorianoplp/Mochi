import { describe, expect, it } from 'vitest';
import {
  normalizeOtpCode,
  sanitizeNextPath,
  validateNewPassword,
  validateOtpCode,
} from './auth-redirect';

describe('auth redirect and password reset helpers', () => {
  it('allows safe internal paths and blocks open redirects', () => {
    expect(sanitizeNextPath('/reset-password')).toBe('/reset-password');
    expect(sanitizeNextPath('/?action=ping')).toBe('/?action=ping');
    expect(sanitizeNextPath('https://evil.com')).toBe('/');
    expect(sanitizeNextPath('//evil.com')).toBe('/');
    expect(sanitizeNextPath('/\\evil.com')).toBe('/');
    expect(sanitizeNextPath(null)).toBe('/');
  });

  it('normalizes pasted OTP recovery codes to digits only', () => {
    expect(normalizeOtpCode('123 456')).toBe('123456');
    expect(normalizeOtpCode('12-34-56-78')).toBe('12345678');
    expect(normalizeOtpCode('  code: 987654  ')).toBe('987654');
    expect(normalizeOtpCode('1234567890')).toBe('12345678');
  });

  it('validates 6- to 8-digit OTP codes cleanly', () => {
    expect(validateOtpCode('')).toContain('6-digit');
    expect(validateOtpCode('12345')).toContain('6-digit');
    expect(validateOtpCode('123 456')).toBeNull();
    expect(validateOtpCode('12345678')).toBeNull();
  });

  it('validates password length and confirmation match', () => {
    expect(validateNewPassword('12345', '12345')).toContain('at least 6');
    expect(validateNewPassword('mochi123', 'mochi456')).toContain('do not match');
    expect(validateNewPassword('mochi123', 'mochi123')).toBeNull();
  });
});
