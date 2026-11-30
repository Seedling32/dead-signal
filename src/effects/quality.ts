export type EffectsQuality = 'low' | 'balanced' | 'high';
const storageKey = 'dead-signal.effects-quality';
const levels: EffectsQuality[] = ['low', 'balanced', 'high'];
function initialQuality(): EffectsQuality {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved && levels.includes(saved as EffectsQuality)) return saved as EffectsQuality;
  } catch { /* Storage is optional. */ }
  return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'low' : matchMedia('(pointer: coarse)').matches ? 'balanced' : 'high';
}
let quality = initialQuality();
export function effectsQuality(): EffectsQuality { return quality; }
export function installEffectsQuality(): void {
  if (document.getElementById('effects-quality')) return;
  const header = document.querySelector('main header');
  if (!header) return;
  const button = document.createElement('button');
  button.type = 'button'; button.id = 'effects-quality';
  button.style.whiteSpace = 'nowrap';
  const refresh = () => {
    button.textContent = `FX: ${quality.toUpperCase()}`;
    button.setAttribute('aria-label', `Effects quality: ${quality}. Activate to change.`);
  };
  refresh();
  button.addEventListener('click', (event) => {
    quality = levels[(levels.indexOf(quality) + 1) % levels.length];
    try { localStorage.setItem(storageKey, quality); } catch { /* Keep session choice. */ }
    refresh(); if (event.detail > 0) button.blur();
  });
  (header as HTMLElement).style.flexWrap = 'wrap';
  header.insertBefore(button, header.querySelector('#mute'));
}
