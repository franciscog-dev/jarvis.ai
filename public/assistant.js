// Painel de lembretes do Jarvis — versão local.
//
// O chat com IA precisava de servidor, conta e chave da OpenAI, então ele
// está desativado nesta versão local. Não há nenhuma chamada de IA aqui:
// só lembretes, criados e guardados neste navegador. Uma conta com
// sincronização (e, com ela, o assistente) é um próximo passo possível.
import {executeAction} from './actions.js';

let panelOpen = false;
let generation = 0;
let reminderTimer = null;
const notified = new Set();

export function resetJarvisAssistant() {
  generation++;
  clearInterval(reminderTimer);
  reminderTimer = null;
  panelOpen = false;
  notified.clear();
  document.querySelector('.jarvis-layer')?.remove();
}

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[char]));
const reminderWhen = (r) => new Date(`${r.date}T${r.time || '09:00'}:00`);

function dueReminders(data, api) {
  const now = new Date();
  for (const reminder of data.reminders.filter((r) => !r.done && reminderWhen(r) <= now)) {
    if (notified.has(reminder.id)) continue;
    notified.add(reminder.id);
    api.toast(`Lembrete: ${reminder.title}`);
    if ('Notification' in window && Notification.permission === 'granted') new Notification('Jarvis · Lembrete', {body: reminder.title});
  }
}

function renderReminderList(data) {
  const list = [...data.reminders].sort((a, b) => (a.done - b.done) || (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  return `<div class="reminder-compose"><form id="quickReminder"><div class="two"><label>Data<input name="date" type="date" required></label><label>Hora<input name="time" type="time"></label></div><label>Lembrete<input name="title" maxlength="120" placeholder="Ex.: pagar internet" required></label><button class="primary">Criar lembrete</button></form></div><div class="reminder-list">${list.length ? list.map((r) => `<article class="reminder-item ${r.done ? 'is-done' : ''}"><button data-reminder-check="${r.id}" aria-label="${r.done ? 'Concluído' : 'Marcar como concluído'}">${r.done ? '✓' : '○'}</button><div><strong>${esc(r.title)}</strong><small>${new Date(r.date + 'T12:00:00').toLocaleDateString('pt-BR')}${r.time ? ' · ' + r.time : ''}</small></div><button data-reminder-delete="${r.id}" aria-label="Excluir">×</button></article>`).join('') : '<p class="jarvis-empty">Nenhum lembrete por enquanto.</p>'}</div>`;
}

export function mountJarvisAssistant(api) {
  document.querySelector('.jarvis-layer')?.remove();
  const data = api.getData();
  if (!data) return;
  clearInterval(reminderTimer);
  reminderTimer = setInterval(() => { const current = api.getData(); if (current) dueReminders(current, api); }, 15000);
  const openCount = data.reminders.filter((r) => !r.done).length;
  const layer = document.createElement('div');
  layer.className = 'jarvis-layer';
  layer.innerHTML = `<button class="jarvis-orb" aria-label="Lembretes" aria-expanded="${panelOpen}"><span class="orb-rings"></span><span class="orb-core">J</span>${openCount ? `<b>${openCount}</b>` : ''}</button><section class="jarvis-panel ${panelOpen ? 'is-open' : ''}" aria-label="Lembretes"><header><div class="jarvis-status"><span class="reactor-mini">J</span><div><strong>Lembretes</strong><small>Guardados neste navegador</small></div></div><button class="jarvis-close" aria-label="Fechar">×</button></header><div class="jarvis-body">${renderReminderList(data)}</div><p class="ai-note">O assistente de IA está desativado na versão local: ele precisava de servidor e de conta. Os lembretes continuam funcionando, sem enviar nada para fora deste navegador.</p></section>`;
  document.body.appendChild(layer);
  layer.querySelector('.jarvis-orb').onclick = () => { panelOpen = !panelOpen; mountJarvisAssistant(api); };
  layer.querySelector('.jarvis-close').onclick = () => { panelOpen = false; mountJarvisAssistant(api); };
  const quick = layer.querySelector('#quickReminder');
  if (quick) {
    quick.querySelector('[name=date]').value = api.today();
    quick.onsubmit = async (e) => {
      e.preventDefault();
      const f = new FormData(quick);
      const next = structuredClone(api.getData());
      const result = executeAction(next, {name: 'create_reminder', arguments: {title: f.get('title'), date: f.get('date'), time: f.get('time')}}, api);
      if (result.ok) { await api.persist(next); api.toast('Lembrete criado.'); mountJarvisAssistant(api); }
    };
  }
  layer.querySelectorAll('[data-reminder-check]').forEach((button) => button.onclick = async () => {
    const next = structuredClone(api.getData());
    const item = next.reminders.find((r) => r.id === button.dataset.reminderCheck);
    if (item) { item.done = !item.done; await api.persist(next); mountJarvisAssistant(api); }
  });
  layer.querySelectorAll('[data-reminder-delete]').forEach((button) => button.onclick = async () => {
    const next = structuredClone(api.getData());
    next.reminders = next.reminders.filter((r) => r.id !== button.dataset.reminderDelete);
    await api.persist(next);
    mountJarvisAssistant(api);
  });
  dueReminders(data, api);
}

export {executeAction as __executeAction};
