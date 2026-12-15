const inr = (fractionDigits: number) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });

const INR_WHOLE = inr(0);
const INR_PAISE = inr(2);

/** ₹ with Indian digit grouping. Whole rupees omit paise (₹5,00,000), otherwise 2 decimals (₹1,080.50). */
export function formatCurrency(value: number | null | undefined): string {
  const n = Number(value ?? 0);
  if (!Number.isFinite(n)) return '₹0';
  return Number.isInteger(Math.round(n * 100) / 100) ? INR_WHOLE.format(n) : INR_PAISE.format(n);
}

/**
 * Indian-English amount in words: 300000 becomes "3 lakh", 450000 "4.5 lakh", 12500000 "1.25 crore", 50000 "50 thousand".
 * 1 lakh = 1,00,000 = one hundred thousand; 1 crore = 100 lakh = ten million.
 */
export function formatLakh(value: number | null | undefined): string {
  const n = Math.abs(Number(value ?? 0));
  const trim = (x: number) => String(Math.round(x * 100) / 100);
  if (n >= 1_00_00_000) return `${trim(n / 1_00_00_000)} crore`;
  if (n >= 1_00_000) return `${trim(n / 1_00_000)} lakh`;
  if (n >= 1_000) return `${trim(n / 1_000)} thousand`;
  return trim(n);
}

/** "₹3,00,000 (3 lakh)" for amounts of a thousand or more, plain ₹ otherwise. */
export function formatCurrencyWithWords(value: number | null | undefined): string {
  const n = Number(value ?? 0);
  return Math.abs(n) >= 1_000 ? `${formatCurrency(n)} (${formatLakh(n)})` : formatCurrency(n);
}

export function genderLabel(gender: string | null | undefined): string {
  if (!gender) return '';
  return gender.charAt(0) + gender.slice(1).toLowerCase();
}

/** "34 yrs · Male · Bengaluru" from whatever parts are known. */
export function patientSnapshot(age: number | null | undefined, gender: string | null | undefined, city: string | null | undefined): string {
  return [age != null ? `${age} yrs` : '', genderLabel(gender), city ?? ''].filter(Boolean).join(' · ');
}

/** Always 2 decimals, used on the printable EOB. */
export function formatCurrencyExact(value: number | null | undefined): string {
  return INR_PAISE.format(Number(value ?? 0));
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
}

export function formatDate(value: string | null | undefined): string {
  if (!value) return '-';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function timeAgo(value: string | null | undefined): string {
  if (!value) return '';
  const diffMs = Date.now() - new Date(value).getTime();
  const minutes = Math.round(diffMs / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

/** Round to paise. */
export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function titleCase(value: string): string {
  return value
    .toLowerCase()
    .split('_')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}
