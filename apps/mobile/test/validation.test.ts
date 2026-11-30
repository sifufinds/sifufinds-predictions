import { describe, expect, it } from 'vitest';
import { ageOn, normalisePhone, normaliseTelegram, passwordProblem, safeExternalUrl, validateSignUp, type SignUpForm } from '../src/lib/validation';

const now = new Date('2026-11-28T12:00:00Z');
const ok: SignUpForm = { firstName: 'Ada', lastName: 'Obi', email: 'ada@example.com', phone: '+234 803 123 4567', telegram: '', password: 'secret123', confirm: 'secret123', country: 'NG', dob: '1990-05-01', terms: true, privacy: true, marketing: false };

describe('ageOn', () => {
  it('counts birthdays correctly', () => {
    expect(ageOn('2008-11-28', now)).toBe(18);
    expect(ageOn('2008-11-29', now)).toBe(17);
  });
  it('rejects invalid dates', () => {
    expect(ageOn('2001-02-30', now)).toBeNull();
    expect(ageOn('28/11/2000', now)).toBeNull();
  });
});

describe('validateSignUp', () => {
  it('accepts a valid adult', () => expect(validateSignUp(ok, 18, now)).toEqual({}));
  it('enforces the country minimum age', () => {
    expect(validateSignUp({ ...ok, dob: '2006-01-01' }, 21, now).dob).toMatch(/at least 21/);
    expect(validateSignUp({ ...ok, dob: '2006-01-01' }, 18, now).dob).toBeUndefined();
  });
  it('requires terms and privacy acceptance', () => {
    expect(validateSignUp({ ...ok, privacy: false }, 18, now).terms).toBeDefined();
  });
  it('validates email, password, confirmation and country', () => {
    const e = validateSignUp({ ...ok, email: 'x@y', password: 'short', confirm: 'nope', country: '' }, 18, now);
    expect(Object.keys(e).sort()).toEqual(['confirm', 'country', 'email', 'password']);
  });
});

describe('contact details', () => {
  it('requires a valid international mobile number', () => {
    expect(validateSignUp({ ...ok, phone: '' }, 18, now).phone).toBeDefined();
    expect(validateSignUp({ ...ok, phone: '0803 123 4567' }, 18, now).phone).toBeDefined();
    expect(validateSignUp({ ...ok, phone: '+44 (0)20' }, 18, now).phone).toBeDefined();
  });
  it('normalises mobile numbers to E.164', () => {
    expect(normalisePhone('+234 803-123 4567')).toBe('+2348031234567');
    expect(normalisePhone('00447911123456')).toBe('+447911123456');
    expect(normalisePhone('+0123456789')).toBeNull();
  });
  it('treats Telegram as optional but validates it when given', () => {
    expect(validateSignUp({ ...ok, telegram: '' }, 18, now).telegram).toBeUndefined();
    expect(validateSignUp({ ...ok, telegram: '@ab' }, 18, now).telegram).toBeDefined();
    expect(normaliseTelegram('@Sifu_Fan1')).toBe('Sifu_Fan1');
    expect(normaliseTelegram('https://t.me/sifu_fan1')).toBe('sifu_fan1');
    expect(normaliseTelegram('1sifu')).toBeNull();
  });
});

describe('safeExternalUrl', () => {
  it('allows https links only', () => {
    expect(safeExternalUrl('https://bookie.example/join?x=1')).toBe('https://bookie.example/join?x=1');
    for (const bad of ['javascript:alert(1)', 'http://bookie.example', 'intent://x#Intent;end', 'file:///etc/passwd', 'sifufinds://account', 'https://user:pw@evil.example', '', null, 42]) {
      expect(safeExternalUrl(bad)).toBeNull();
    }
  });
});

describe('passwordProblem', () => {
  it('requires 8+ characters with letters and numbers', () => {
    expect(passwordProblem('abcdefgh')).not.toBeNull();
    expect(passwordProblem('12345678')).not.toBeNull();
    expect(passwordProblem('abc123')).not.toBeNull();
    expect(passwordProblem('abcd1234')).toBeNull();
  });
});
