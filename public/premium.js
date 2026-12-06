/* Jarvis Premium — microinterações em JS: contagem animada dos valores do
   painel. Não muda dados nem lógica; só anima a apresentação. Respeita
   prefers-reduced-motion e o modo sem efeitos (data-effects="off"). */

const moneyFormat = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function motionAllowed() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  if (document.documentElement.dataset.effects === 'off') return false;
  return true;
}

function parseBRL(text) {
  // "R$ 1.234,56" | "− R$ 45,00" | "-R$ 12,00" -> centavos (inteiro)
  const cleaned = text.replace(/[^\d,,\-−]/g, '').replace('−', '-');
  if (!cleaned) return null;
  const [intPart, decPart = '00'] = cleaned.replace('-', '§').replace(/[^0-9§,]/g, '').split(',');
  const sign = intPart.startsWith('§') ? -1 : 1;
  const cents = Number(intPart.replace('§', '').replace(/\./g, '')) * 100 + Number((decPart + '00').slice(0, 2));
  return sign * cents;
}

function animateAmount(el, targetCents) {
  const duration = 650;
  const start = performance.now();
  const easeOut = t => 1 - Math.pow(1 - t, 3);
  const tick = now => {
    const p = Math.min(1, (now - start) / duration);
    el.textContent = moneyFormat.format((targetCents * easeOut(p)) / 100);
    if (p < 1) requestAnimationFrame(tick);
    else el.textContent = moneyFormat.format(targetCents / 100);
  };
  requestAnimationFrame(tick);
}

function animateOverviewAmounts() {
  if (!motionAllowed()) return;
  document.querySelectorAll('.overview .amount.money').forEach(el => {
    const target = parseBRL(el.textContent);
    if (target === null || target === 0) return;
    animateAmount(el, target);
  });
}

let scheduled = false;
function schedule() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => { scheduled = false; animateOverviewAmounts(); });
}

const app = document.getElementById('app');
if (app) {
  new MutationObserver(schedule).observe(app, { childList: true, subtree: false });
  animateOverviewAmounts();
}
