export function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T12:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === value;
}

export function cents(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw Error('Valor inválido.');
  const amount = Math.round(value * 100);
  if (!Number.isSafeInteger(amount)) throw Error('Valor fora do limite permitido.');
  return amount;
}

export const text = (value, fallback = '') => typeof value === 'string' && value.trim() ? value : fallback;
