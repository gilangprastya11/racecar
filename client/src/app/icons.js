// Small line drawings for buttons.
const svg = (d, fill = '') =>
  `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d.map((p) => `<path d="${p}"/>`).join('')}${fill}</svg>`;
export const icons = {
  left: svg(['M15 5l-7 7 7 7']),
  right: svg(['M9 5l7 7-7 7']),
  gas: svg(['M12 19V6', 'M6 11l6-6 6 6']),
  brake: svg(['M12 5v13', 'M6 13l6 6 6-6']),
  drift: svg(['M4 19c1-7 5-9 9-9h6', 'M15 5l5 5-5 5', 'M4 12c0-2 1-4 2-5']),
  camera: svg(['M3 8h4l2-3h6l2 3h4v11H3z', 'M12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z']),
  reset: svg(['M4 12a8 8 0 1 0 2.6-5.9', 'M4 4v5h5']),
  rewind: svg(['M12 6l-8 6 8 6z', 'M20 6l-8 6 8 6z']),
  menu: svg(['M5 7h14', 'M5 12h14', 'M5 17h14']),
  sound: svg(['M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z', 'M15.5 9a4.5 4.5 0 0 1 0 6', 'M18 6.5a8 8 0 0 1 0 11']),
  next: svg(['M5 6l9 6-9 6z', 'M18.5 6v12']),
  mute: svg(['M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z', 'M16 9.5l5 5', 'M21 9.5l-5 5']),
  full: svg(['M4 9V4h5', 'M20 9V4h-5', 'M4 15v5h5', 'M20 15v5h-5']),
  close: svg(['M6 6l12 12', 'M18 6L6 18']),
  crown: svg(['M4 18h16', 'M4 15l-1-8 5 4 4-6 4 6 5-4-1 8z']),
  copy: svg(['M9 9h10v11H9z', 'M5 15V4h10']),
  bot: svg(['M6 9h12v9H6z', 'M12 9V5', 'M9.5 13v1', 'M14.5 13v1']),
};
