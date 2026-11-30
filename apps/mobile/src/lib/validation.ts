export interface SignUpForm { firstName: string; lastName: string; email: string; password: string; confirm: string; phone: string; telegram: string; country: string; dob: string; terms: boolean; privacy: boolean; marketing: boolean }

/** "+234 803-123 4567" -> "+2348031234567"; a leading 00 is treated as +. Returns null unless it is a valid international (E.164) number. */
export function normalisePhone(v: string): string | null {
  const p = v.trim().replace(/[\s().-]/g, '').replace(/^00/, '+');
  return /^\+[1-9]\d{7,14}$/.test(p) ? p : null;
}

/** Telegram usernames are 5-32 characters: letters, digits and underscores, starting with a letter. Returns '' when blank, null when invalid. */
export function normaliseTelegram(v: string): string | null {
  const u = v.trim().replace(/^(https?:\/\/)?(t\.me\/|telegram\.me\/)/i, '').replace(/^@/, '');
  if (!u) return '';
  return /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(u) ? u : null;
}

export function ageOn(dob: string, now = new Date()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const d = new Date(`${dob}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== dob) return null;
  let age = now.getUTCFullYear() - d.getUTCFullYear();
  const m = now.getUTCMonth() - d.getUTCMonth();
  if (m < 0 || (m === 0 && now.getUTCDate() < d.getUTCDate())) age--;
  return age;
}

export function validateSignUp(f: SignUpForm, minAge: number, now = new Date()): Record<string, string> {
  const e: Record<string, string> = {};
  if (!f.firstName.trim()) e.firstName = 'Required';
  if (!f.lastName.trim()) e.lastName = 'Required';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(f.email.trim())) e.email = 'Enter a valid email address';
  if (!normalisePhone(f.phone)) e.phone = 'Enter your mobile number with country code, e.g. +234 803 123 4567';
  if (normaliseTelegram(f.telegram) == null) e.telegram = 'Telegram usernames are 5-32 letters, numbers or underscores';
  if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) e.password = 'At least 8 characters with letters and numbers';
  if (f.confirm !== f.password) e.confirm = 'Passwords do not match';
  const age = ageOn(f.dob, now);
  if (age == null || age > 120) e.dob = 'Enter a valid date as YYYY-MM-DD';
  else if (age < minAge) e.dob = `You must be at least ${minAge} to use SifuFinds`;
  if (!/^[A-Z]{2}$/.test(f.country)) e.country = 'Select your country';
  if (!f.terms || !f.privacy) e.terms = 'You must accept the Terms of Use and Privacy Policy';
  return e;
}
