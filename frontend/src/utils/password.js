export const passwordChecks = (pw) => [
  { label: '8+ characters', ok: pw.length >= 8 },
  { label: 'A letter', ok: /[A-Za-z]/.test(pw) },
  { label: 'A number', ok: /\d/.test(pw) },
];

export const strengthOf = (pw) => {
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) s++;
  if (/\d/.test(pw)) s++;
  if (/[^A-Za-z0-9]/.test(pw)) s++;
  return Math.min(4, s);
};

export const STRENGTH = [
  { label: 'Too weak', color: 'var(--danger)' },
  { label: 'Weak', color: '#F97316' },
  { label: 'Fair', color: '#EAB308' },
  { label: 'Good', color: '#65A30D' },
  { label: 'Strong', color: 'var(--success)' },
];
