// Monetary values stay in integer cents throughout every chart calculation.
export function monthlySeries(entries, month, mode = 'cumulative', confirmedOnly = false) {
  const [year, m] = month.split('-').map(Number);
  const days = new Date(year, m, 0).getDate();
  const rows = Array.from({length: days}, (_, i) => ({day: i + 1, income: 0, expense: 0}));
  for (const entry of entries) {
    if (!entry.date.startsWith(month) || entry.dateUnconfirmed || (confirmedOnly && !entry.done)) continue;
    const row = rows[Number(entry.date.slice(8, 10)) - 1];
    if (row && (entry.type === 'income' || entry.type === 'expense')) row[entry.type] += entry.amount;
  }
  if (mode === 'cumulative') for (let i = 1; i < rows.length; i++) {
    rows[i].income += rows[i - 1].income;
    rows[i].expense += rows[i - 1].expense;
  }
  return rows;
}

export function balanceSeries(entries, month, opening, shakeDates = [], shakeAmount = 0) {
  const [year, m] = month.split('-').map(Number);
  const days = new Date(year, m, 0).getDate();
  const monthStart = `${month}-01`;
  let confirmed = opening;
  let planned = opening;
  for (const entry of entries) {
    if (entry.dateUnconfirmed || entry.date >= monthStart) continue;
    if (entry.done) confirmed += entry.type === 'income' ? entry.amount : -entry.amount;
    planned += entry.type === 'income' ? entry.amount : -entry.amount;
  }
  const rows = Array.from({length: days}, (_, i) => ({day: i + 1, confirmed: 0, expected: 0, shake: 0}));
  const shakeSet = new Set(shakeDates);
  for (const row of rows) {
    const date = `${month}-${String(row.day).padStart(2, '0')}`;
    for (const entry of entries) {
      if (entry.date !== date || entry.dateUnconfirmed) continue;
      const signed = entry.type === 'income' ? entry.amount : -entry.amount;
      planned += signed;
      if (entry.done) confirmed += signed;
    }
    if (shakeSet.has(date)) {
      row.shake = shakeAmount;
      planned += shakeAmount;
    }
    row.confirmed = confirmed;
    row.expected = planned;
  }
  return rows;
}

function scaleFor(series, fields) {
  const values = [0, ...series.flatMap(row => fields.map(field => row[field]))];
  let min = Math.min(...values), max = Math.max(...values);
  if (min === max) max = min + 100;
  const span = max - min;
  return {min: min - span * .08, max: max + span * .08};
}

function svgMarkup(series, fields, classes, title, description, money) {
  const width = 960, height = 290, left = 84, right = 24, top = 24, bottom = 42;
  const scale = scaleFor(series, fields);
  const x = i => left + i / Math.max(1, series.length - 1) * (width - left - right);
  const y = n => top + (1 - (n - scale.min) / (scale.max - scale.min)) * (height - top - bottom);
  const path = field => series.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)},${y(r[field]).toFixed(2)}`).join(' ');
  const ticks = Array.from({length: 5}, (_, i) => scale.min + (scale.max - scale.min) * i / 4);
  const grid = ticks.map(v => `<line x1="${left}" x2="${width-right}" y1="${y(v)}" y2="${y(v)}" class="chart-grid"/><text x="${left-12}" y="${y(v)+5}" text-anchor="end" class="chart-axis">${new Intl.NumberFormat('pt-BR',{notation:'compact',maximumFractionDigits:1}).format(v/100)}</text>`).join('');
  const labels = [...new Set([1,5,10,15,20,25,series.length])].filter(d => d <= series.length).map(d => `<text x="${x(d-1)}" y="${height-12}" text-anchor="middle" class="chart-axis">${String(d).padStart(2,'0')}</text>`).join('');
  const end = series.at(-1);
  const lines = fields.map((field, i) => `<path d="${path(field)}" class="chart-line ${classes[i]}"/>`).join('');
  const points = fields.map((field, i) => `<circle id="chartPoint${i}" cx="${x(series.length-1)}" cy="${y(end[field])}" r="5" class="chart-point ${classes[i]}-point"/>`).join('');
  return `<svg class="month-svg" data-min="${scale.min}" data-max="${scale.max}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="chartTitle chartDesc"><title id="chartTitle">${title}</title><desc id="chartDesc">${description}. No último dia: ${fields.map((field,i)=>`${i?'projeção':'valor'} ${money(end[field])}`).join(', ')}.</desc><text x="${left-12}" y="14" text-anchor="end" class="chart-axis">R$</text>${grid}${labels}${lines}<line id="chartCursor" x1="${x(series.length-1)}" x2="${x(series.length-1)}" y1="${top}" y2="${height-bottom}" class="chart-cursor"/>${points}</svg>`;
}

export function lineChartMarkup(series, money) {
  return svgMarkup(series, ['income','expense'], ['revenue-line','expense-line'], 'Receitas e despesas ao longo do mês', 'Receitas em verde contínuo e despesas em vermelho tracejado', money);
}

export function balanceChartMarkup(series, money) {
  return svgMarkup(series, ['confirmed','expected'], ['balance-line','expected-line'], 'Saldo confirmado e saldo projetado ao longo do mês', 'Saldo confirmado em azul contínuo e projeção com valores previstos e Diária Shake em dourado tracejado', money);
}
