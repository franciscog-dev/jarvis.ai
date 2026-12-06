// Armazenamento local do Jarvis — sem servidor, sem conta, sem chaves.
//
// Os dados ficam só neste navegador: primeiro no IndexedDB, com fallback
// para localStorage quando o IndexedDB não está disponível. Não há envio
// para nenhum servidor. Uma conta com sincronização é um próximo passo
// possível no futuro, não uma promessa desta versão.
import {validateWorkspace} from './workspace-validation.js';
import {defaultPlan} from './financial-plan.js';

export const STORE_KEY = 'jarvis-local-workspace-v1';
export const DB_NAME = 'jarvis-local';
const DB_STORE = 'workspace';
const DB_KEY = 'main';

const uid = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(36).slice(2)}`);
const todayISO = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const monthOf = (date) => todayISO(date).slice(0, 7);
const atDay = (date, day) => { const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate(); return `${monthOf(date)}-${String(Math.min(day, last)).padStart(2, '0')}`; };

export function emptyWorkspace(now = new Date()) {
  return {
    transactions: [],
    debts: [],
    reminders: [],
    chat: [],
    budgets: {},
    opening: 0,
    settings: {
      dailyShake: {enabled: false, amount: 6000, startDate: todayISO(now), endDate: '', holidays: []},
    },
  };
}

// Dados de exemplo — valores fictícios, só para testar o aplicativo na hora.
// As datas usam o mês atual, para os gráficos e o saldo projetado funcionarem.
export function sampleWorkspace(now = new Date()) {
  const month = monthOf(now);
  const plan = defaultPlan();
  plan.income = 280000;
  plan.variable = 60000;
  plan.annual = 120000;
  plan.debtMonthly = 20000;
  plan.reserve = 50000;
  plan.fixed = [
    {title: 'Aluguel', amount: 90000, category: 'Moradia', day: 10, essential: true},
    {title: 'Internet', amount: 9990, category: 'Moradia', day: 15, essential: true},
  ];
  const group = uid();
  const data = {
    transactions: [
      {id: uid(), title: 'Salário', amount: 280000, type: 'income', category: 'Salário', date: atDay(now, 5), done: true, note: 'Exemplo'},
      {id: uid(), title: 'Aluguel', amount: 90000, type: 'expense', category: 'Moradia', date: atDay(now, 10), done: true, note: 'Exemplo'},
      {id: uid(), title: 'Mercado', amount: 45230, type: 'expense', category: 'Alimentação', date: atDay(now, 12), done: true, note: 'Exemplo'},
      {id: uid(), title: 'Internet', amount: 9990, type: 'expense', category: 'Moradia', date: atDay(now, 15), done: false, note: 'Exemplo'},
      {id: uid(), title: 'Energia elétrica', amount: 18750, type: 'expense', category: 'Moradia', date: atDay(now, 20), done: false, note: 'Exemplo'},
      {id: uid(), title: 'Streaming', amount: 3490, type: 'expense', category: 'Assinaturas', date: atDay(now, 8), done: true, note: 'Exemplo'},
      {id: uid(), title: 'Cadeira de escritório · 1/3', amount: 20000, type: 'expense', category: 'Outros', date: atDay(now, 3), done: true, note: 'Exemplo', installmentGroup: group, installmentNumber: 1, installmentTotal: 3, installmentEnd: atDay(new Date(now.getFullYear(), now.getMonth() + 2, 1), 3), purchaseTotal: 60000},
    ],
    debts: [
      {id: uid(), title: 'Cartão de crédito (exemplo)', amount: 85000, owner: 'mine', urgency: 'medium', category: 'Dívidas', dueDate: atDay(now, 28), done: false, note: 'Exemplo'},
    ],
    reminders: [
      {id: uid(), title: 'Pagar a internet (exemplo)', date: atDay(now, 15), time: '09:00', done: false, note: ''},
    ],
    chat: [],
    budgets: {[month]: {Alimentação: 60000, Lazer: 20000}},
    opening: 125050,
    settings: {
      sample: true,
      onboarding: {version: 1, name: 'Exemplo'},
      financialPlan: plan,
      dailyShake: {enabled: false, amount: 6000, startDate: todayISO(now), endDate: '', holidays: []},
    },
  };
  // Segunda e terceira parcelas da cadeira, nos próximos dois meses.
  for (let i = 1; i < 3; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i, 1);
    data.transactions.push({id: uid(), title: `Cadeira de escritório · ${i + 1}/3`, amount: 20000, type: 'expense', category: 'Outros', date: atDay(d, 3), done: false, note: 'Exemplo', installmentGroup: group, installmentNumber: i + 1, installmentTotal: 3, installmentEnd: atDay(new Date(now.getFullYear(), now.getMonth() + 2, 1), 3), purchaseTotal: 60000});
  }
  validateWorkspace(data);
  return data;
}

export function serializeWorkspace(data) {
  validateWorkspace(data);
  return JSON.stringify(data);
}

export function parseWorkspace(text) {
  const data = JSON.parse(text);
  validateWorkspace(data);
  return data;
}

function idbAvailable() {
  return typeof indexedDB !== 'undefined';
}

function openDb() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(DB_STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function idbPut(text) {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put(text, DB_KEY);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  }));
}

function idbGet() {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readonly');
    const request = tx.objectStore(DB_STORE).get(DB_KEY);
    request.onsuccess = () => { db.close(); resolve(request.result ?? null); };
    request.onerror = () => { db.close(); reject(request.error); };
  }));
}

function idbDelete() {
  return openDb().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).delete(DB_KEY);
    tx.oncomplete = () => { db.close(); resolve(); };
    tx.onerror = () => { db.close(); reject(tx.error); };
  }));
}

function localGet() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? parseWorkspace(raw) : null;
  } catch {
    return null;
  }
}

function localPut(text) {
  localStorage.setItem(STORE_KEY, text);
}

export async function loadWorkspace() {
  if (idbAvailable()) {
    try {
      const raw = await idbGet();
      if (raw) return parseWorkspace(raw);
    } catch {
      // IndexedDB indisponível ou corrompido: tenta o localStorage.
    }
  }
  const local = localGet();
  if (local) return local;
  return emptyWorkspace();
}

export async function saveWorkspace(payload) {
  const text = serializeWorkspace(payload);
  if (idbAvailable()) {
    try {
      await idbPut(text);
      try { localPut(text); } catch { /* espelho opcional */ }
      return;
    } catch {
      // Cai para o localStorage abaixo.
    }
  }
  localPut(text);
}

export async function clearWorkspace() {
  if (idbAvailable()) {
    try { await idbDelete(); } catch { /* segue para o localStorage */ }
  }
  try { localStorage.removeItem(STORE_KEY); } catch { /* sem armazenamento */ }
  return emptyWorkspace();
}
