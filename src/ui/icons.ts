/** Line icons, drawn on a 24 x 24 grid with the current text colour. */

import { s } from './dom';

const ICONS = {
  play: '<path d="M7 4.5v15l12-7.5z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  settings:
    '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 1 1 3.6 2.3c-.8.5-1.2 1-1.2 1.9M12 16.8h.01"/>',
  star: '<path d="M12 3.2l2.7 5.6 6.1.8-4.5 4.2 1.2 6-5.5-3-5.5 3 1.2-6-4.5-4.2 6.1-.8z"/>',
  lock: '<path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
  soundOn: '<path d="M4 9.5v5h3.5l5 4V5.5l-5 4zM16 9a4.5 4.5 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/>',
  soundOff: '<path d="M4 9.5v5h3.5l5 4V5.5l-5 4zM16.5 9.5l5 5M21.5 9.5l-5 5"/>',
  bolt: '<path d="M13 2.5L5 13.5h6l-1 8 8-11h-6z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M5.3 18.7l1.8-1.8M16.9 7.1l1.8-1.8"/>',
  moon: '<path d="M20 14.2A8 8 0 1 1 9.8 4a6.4 6.4 0 0 0 10.2 10.2z"/>',
  cloud: '<path d="M7 18.5a4 4 0 0 1-.6-8 5.6 5.6 0 0 1 10.8-1.2 4.6 4.6 0 0 1-.2 9.2z"/>',
  rain: '<path d="M7 15a4 4 0 0 1-.6-8 5.6 5.6 0 0 1 10.8-1.2A4.6 4.6 0 0 1 17 15zM8 18l-1 3M12 18l-1 3M16 18l-1 3"/>',
  snow: '<path d="M7 14a4 4 0 0 1-.6-8 5.6 5.6 0 0 1 10.8-1.2A4.6 4.6 0 0 1 17 14zM8 18h.01M12 20h.01M16 18h.01M10 17h.01M14 17h.01"/>',
  wind: '<path d="M3 9h9.5a2.7 2.7 0 1 0-2.6-3.4M3 14h15a2.8 2.8 0 1 1-2.7 3.6M3 19h6"/>',
  temp: '<path d="M12 3a2 2 0 0 0-2 2v9.2a4 4 0 1 0 4 0V5a2 2 0 0 0-2-2zM12 9v8"/>',
  gas: '<path d="M12 3c.8 3.2 5 5.2 5 10a5 5 0 0 1-10 0c0-2 .9-3.2 2-4.2.2 2 1 3 2 3 .2-3-.8-5.8 1-8.800z"/>',
  coal: '<path d="M3 21V11.5l5 3v-3l5 3V5h4v16zM3 21h18M19.5 3.500c1 .6 1 1.5 0 2"/>',
  biomass: '<path d="M5 19c0-9 5-14 14-14 0 9-5 14-14 14zM5 19l8.5-8.5"/>',
  nuclear:
    '<circle cx="12" cy="12" r="1.6"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9.5" ry="3.8" transform="rotate(120 12 12)"/>',
  hydro: '<path d="M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z"/>',
  windfarm:
    '<path d="M12 13v8.500M9 21.500h6M12 11.500V3M12.9 12.500l7 4M11.1 12.500l-7 4"/><circle cx="12" cy="12" r="1.4"/>',
  solar: '<path d="M6 5h14l-2 10H4zM11 5l-1 10M15.5 5l-1 10M5 10h14M12 15v5M8 20h8"/>',
  battery: '<path d="M3 8h16v8H3zM21.5 11v2M7 11v2M10.5 11v2"/>',
  cable: '<path d="M4 9h14M15 6l3 3-3 3M20 15H6M9 12l-3 3 3 3"/>',
  boiler: '<path d="M7 4h10v16H7zM10.5 9c1 1 1 2 0 3s-1 2 0 3M13.8 9c1 1 1 2 0 3s-1 2 0 3"/>',
  car: '<path d="M5 15.500l1.6-5h10.800l1.6 5M4 15.500h16v3.500H4zM7.5 19v1.500M16.5 19v1.500M7.5 17.200h.01M16.5 17.200h.01"/>',
  factory: '<path d="M3 21V12l5 3v-3l5 3V8h3v13M3 21h18M18.5 4v6M16 7.500l2.5 2.500L21 7.5"/>',
  warning: '<path d="M12 4l9 16H3zM12 10v4.500M12 17.200h.01"/>',
  check: '<path d="M5 12.500l4.5 4.500L19 7"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.500M12 7.800h.01"/>',
  endless:
    '<path d="M7 9a3 3 0 1 0 0 6c2 0 3.5-1.5 5-3s3-3 5-3a3 3 0 1 1 0 6c-2 0-3.5-1.5-5-3s-3-3-5-3z"/>',
  copy: '<path d="M9 9h10v11H9zM5 15V4h10"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  down: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  list: '<path d="M8 7h12M8 12h12M8 17h12M4 7h.01M4 12h.01M4 17h.01"/>',
} as const;

export type IconName = keyof typeof ICONS;

/** An icon as an inline SVG element. Decorative by default; pass a label to name it. */
export function icon(
  name: IconName,
  opts: { size?: number; filled?: boolean; label?: string } = {},
) {
  const size = opts.size ?? 20;
  const el = s('svg', {
    class: `icon icon-${name}`,
    viewBox: '0 0 24 24',
    width: size,
    height: size,
    fill: opts.filled ? 'currentColor' : 'none',
    stroke: 'currentColor',
    'stroke-width': 2,
    'stroke-linecap': 'round',
    'stroke-linejoin': 'round',
    'aria-hidden': opts.label ? null : 'true',
    role: opts.label ? 'img' : null,
    'aria-label': opts.label ?? null,
  });
  // Static markup defined above; never contains user input.
  el.innerHTML = ICONS[name];
  return el;
}
