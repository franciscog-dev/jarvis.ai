// One shared icon map prevents missing glyphs and mismatched navigation indexes.
const paths={
  overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  transactions:'M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4',
  bills:'M5 3h14v18l-3-2-4 2-4-2-3 2z M8 8h8M8 12h6',
  budgets:'M4 20V10m8 10V4m8 16v-7M2 20h20',
  settings:'M4 6h16M4 12h16M4 18h16 M9 3v6m6 0v6m-6 0v6',
  debts:'M3 6h18v14H3z M3 10h18M6 16h5',
  logout:'M9 4H4v16h5 M10 12h11m-4-4 4 4-4 4',
  lock:'M5 10h14v11H5z M8 10V6a4 4 0 0 1 8 0v4 M12 14v3',
};
export function icon(name){return `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.overview}"/></svg>`;}
