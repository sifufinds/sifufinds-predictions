export interface SignUpForm { firstName: string; lastName: string; email: string; password: string; confirm: string; country: string; dob: string; terms: boolean; privacy: boolean; marketing: boolean }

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
  if (f.password.length < 8 || !/[A-Za-z]/.test(f.password) || !/\d/.test(f.password)) e.password = 'At least 8 characters with letters and numbers';
  if (f.confirm !== f.password) e.confirm = 'Passwords do not match';
  const age = ageOn(f.dob, now);
  if (age == null || age > 120) e.dob = 'Enter a valid date as YYYY-MM-DD';
  else if (age < minAge) e.dob = `You must be at least ${minAge} to use SifuFinds`;
  if (!/^[A-Z]{2}$/.test(f.country)) e.country = 'Select your country';
  if (!f.terms || !f.privacy) e.terms = 'You must accept the Terms of Use and Privacy Policy';
  return e;
}
