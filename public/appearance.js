const presets = [
  ['jarvis', 'Jarvis', 'Azul profundo, dourado e precisão.'],
  ['glass', 'Glass', 'Vidro suave, luz e profundidade.'],
  ['material', 'Material', 'Superfícies tonais e formas acolhedoras.'],
];
const read = (key, fallback) => { try { return localStorage.getItem(key) || fallback; } catch { return fallback; } };
let design = read('jarvis-design', 'glass');
if (!presets.some(([id]) => id === design)) design = 'glass';
document.documentElement.dataset.design = design;
delete document.documentElement.dataset.effects;

export function mountAppearance(card) {
  if (!card || card.querySelector('.design-picker')) return;
  card.insertAdjacentHTML('beforeend', `<fieldset class="design-picker"><legend>Seu estilo</legend><div class="design-options">${presets.map(([id, name, description]) => `<label class="design-option"><input type="radio" name="design" value="${id}" ${id === design ? 'checked' : ''}><span class="design-preview preview-${id}" aria-hidden="true"><i></i><b></b><em></em></span><strong>${name}</strong><small>${description}</small></label>`).join('')}</div></fieldset><small class="appearance-note">Todos os estilos funcionam no tema claro e escuro. O modo Material é uma interpretação visual do Material Design.</small>`);
  card.querySelectorAll('[name=design]').forEach(input => input.addEventListener('change', () => {
    design = input.value;
    document.documentElement.dataset.design = design;
    localStorage.setItem('jarvis-design', design);
  }));

}
