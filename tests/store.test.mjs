import test from 'node:test';
import assert from 'node:assert/strict';
import {emptyWorkspace, sampleWorkspace, serializeWorkspace, parseWorkspace} from '../public/store.js';

test('workspace vazio é válido e começa sem lançamentos', () => {
  const data = emptyWorkspace();
  assert.equal(data.transactions.length, 0);
  assert.equal(data.debts.length, 0);
  assert.equal(data.reminders.length, 0);
  assert.equal(data.opening, 0);
  assert.equal(data.settings.dailyShake.amount, 6000);
  // Serializar e ler de volta preserva o conteúdo.
  assert.deepEqual(parseWorkspace(serializeWorkspace(data)), data);
});

test('dados de exemplo são válidos, marcados e usam o mês atual', () => {
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const data = sampleWorkspace(now);
  assert.equal(data.settings.sample, true);
  assert.ok(data.transactions.length >= 7);
  assert.ok(data.transactions.every((t) => t.date.startsWith(month) || t.installmentNumber > 1));
  assert.ok(data.transactions.some((t) => t.title.includes('Salário')));
  assert.ok(data.transactions.some((t) => t.installmentTotal === 3));
  assert.equal(data.debts.length, 1);
  assert.equal(data.reminders.length, 1);
  assert.ok(data.budgets[month]);
  assert.deepEqual(parseWorkspace(serializeWorkspace(data)), data);
});

test('importar rejeita JSON inválido ou fora do formato', () => {
  assert.throws(() => parseWorkspace('não é json'));
  assert.throws(() => parseWorkspace(JSON.stringify({transactions: 'errado'})));
  assert.throws(() => parseWorkspace(JSON.stringify({transactions: [{title: 'x'}]})));
  // Um backup válido, mesmo mínimo, é aceito.
  const data = parseWorkspace(JSON.stringify(emptyWorkspace()));
  assert.equal(data.opening, 0);
});
