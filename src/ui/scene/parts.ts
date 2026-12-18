/** Shared pieces of the scene drawing: layers, shapes, windows, smoke, badges. */

import { hash01 } from '../../sim/rng';
import { s, toggleClass } from '../dom';

/** Groups in drawing order, from the back of the scene to the front. */
export interface Layers {
  /** On the far hills: wind turbines. */
  ridge: SVGGElement;
  /** At the foot of the near hills: dam, nuclear plant. */
  shore: SVGGElement;
  /** Lying on the ground, under the buildings: river, trees. */
  ground: SVGGElement;
  /** Buildings and thermal plants. */
  town: SVGGElement;
  /** On the road: lamps and the tram. */
  street: SVGGElement;
  /** In front of the road: solar field, battery, car park, cable. */
  front: SVGGElement;
}

/** Height of the far hills at x. */
export function farY(x: number): number {
  return 254 - 12 * Math.sin(x / 130 + 0.6) - 7 * Math.sin(x / 61 + 2.1);
}

/** Height of the near hills at x. */
export function nearY(x: number): number {
  return 281 - 5 * Math.sin(x / 90 + 1.2) - 3 * Math.sin(x / 37);
}

export function rect(
  x: number,
  y: number,
  w: number,
  h: number,
  cls: string,
  rx = 0,
): SVGRectElement {
  return s('rect', { x, y, width: w, height: h, class: cls, rx: rx || null });
}

export function poly(points: string, cls: string): SVGPolygonElement {
  return s('polygon', { points, class: cls });
}

export function path(d: string, cls: string): SVGPathElement {
  return s('path', { d, class: cls });
}

export function at(x: number, y: number, cls: string, ...children: Element[]): SVGGElement {
  return atScale(x, y, 1, cls, ...children);
}

/** A group placed at (x, y) and drawn `scale` times its own size. */
export function atScale(
  x: number,
  y: number,
  scale: number,
  cls: string,
  ...children: Element[]
): SVGGElement {
  const zoom = scale === 1 ? '' : ` scale(${scale})`;
  return s(
    'g',
    { class: cls, transform: `translate(${x.toFixed(1)} ${y.toFixed(1)})${zoom}` },
    ...children,
  );
}

/**
 * The windows of one building. Each has its own threshold, so that a rising
 * level lights them one by one instead of all at once.
 */
export class Lights {
  private readonly wins: { el: SVGElement; threshold: number; on: boolean }[] = [];

  constructor(private readonly seed: number) {}

  window(x: number, y: number, w: number, h: number): SVGRectElement {
    const el = rect(x, y, w, h, 'win');
    this.wins.push({ el, threshold: 0.03 + 0.94 * hash01(this.seed, this.wins.length), on: false });
    return el;
  }

  grid(
    x: number,
    y: number,
    cols: number,
    rows: number,
    w: number,
    h: number,
    dx: number,
    dy: number,
  ): SVGRectElement[] {
    const out: SVGRectElement[] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) out.push(this.window(x + c * dx, y + r * dy, w, h));
    }
    return out;
  }

  /** Light the windows whose threshold is below the level (0-1). */
  set(level: number): void {
    for (const w of this.wins) {
      const on = level > w.threshold;
      if (on === w.on) continue;
      w.on = on;
      toggleClass(w.el, 'lit', on);
    }
  }
}

export interface Smoke {
  el: SVGGElement;
  /** strength 0-1; wind in m/s bends the plume. */
  set(strength: number, wind: number): void;
}

export function smoke(x: number, y: number, size: number, cls = ''): Smoke {
  const el = at(x, y, `smoke ${cls}`.trim());
  for (let i = 0; i < 4; i++) {
    el.append(
      s('circle', { class: 'puff', r: size, style: `animation-delay: ${(-i * 0.9).toFixed(1)}s` }),
    );
  }
  let last = '';
  return {
    el,
    set(strength, wind) {
      const drift = Math.round(Math.min(46, 6 + wind * 2.6));
      const opacity = strength <= 0.01 ? 0 : 0.35 + 0.65 * Math.min(1, strength);
      const key = `${opacity.toFixed(2)}|${drift}`;
      if (key === last) return;
      last = key;
      el.style.opacity = opacity.toFixed(2);
      el.style.setProperty('--drift', `${drift}px`);
    },
  };
}

/** Marks shown above a plant: a ring while it starts or stops, a warning when it is out. */
export function statusMark(x: number, y: number): SVGGElement {
  return at(
    x,
    y,
    'mark',
    s('circle', { class: 'mark-ring', r: 5 }),
    s(
      'g',
      { class: 'mark-warn' },
      s('path', { d: 'M0 -7.5 L7 4.5 H-7 Z' }),
      s('path', { class: 'mark-bang', d: 'M0 -3.5 V1 M0 2.8 V3' }),
    ),
  );
}

/** A sign for a building without power. */
export function offMark(x: number, y: number): SVGGElement {
  return at(x, y, 'off-mark', s('circle', { r: 5.5 }), s('path', { d: 'M-3 -3 L3 3 M3 -3 L-3 3' }));
}

/** The short strip under a plant in the colour its card and the charts use. */
export function kindStrip(x: number, y: number, w: number, kind: string): SVGRectElement {
  return s('rect', {
    x,
    y,
    width: w,
    height: 3.5,
    rx: 1.75,
    class: 'kind-strip',
    style: `fill: var(--src-${kind})`,
  });
}
