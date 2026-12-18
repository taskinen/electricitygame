/** The game's mark: a frequency gauge with the needle on 50. */

import { s } from './dom';

export function logo(size = 120): SVGSVGElement {
  return s(
    'svg',
    {
      class: 'logo',
      viewBox: '0 0 200 130',
      width: size,
      height: size * 0.65,
      'aria-hidden': 'true',
    },
    s('path', { class: 'logo-arc', d: 'M30 110a70 70 0 0 1 140 0' }),
    s('path', { class: 'logo-band', d: 'M81.9 42.4a70 70 0 0 1 36.2 0' }),
    s('path', { class: 'logo-needle', d: 'M100 110L111 42' }),
    s('circle', { class: 'logo-hub', cx: 100, cy: 110, r: 11 }),
  );
}
