/**
 * A small time-series chart on canvas: stacked areas, lines, horizontal
 * bands and reference lines, with a legend and a crosshair tooltip.
 * One y axis only. Colours come from CSS custom properties, so the chart
 * follows the light and dark themes.
 */

import { h, setText } from './dom';

export interface Series {
  label: string;
  /** Name of a CSS custom property, for example '--src-wind'. */
  color: string;
  values: readonly number[];
  /** Hatched fill, used for sources that are a neutral grey. */
  hatched?: boolean;
  dashed?: boolean;
  /** How the value is written in the tooltip. */
  format?: (v: number) => string;
}

export interface Band {
  from: number;
  to: number;
  color: string;
}

export interface RefLine {
  y: number;
  label?: string;
}

export interface Marker {
  x: number;
  label: string;
}

export interface ChartSpec {
  /** x positions of the samples, ascending. */
  x: readonly number[];
  /** Areas stacked from the bottom up. */
  stacked?: readonly Series[];
  lines?: readonly Series[];
  bands?: readonly Band[];
  refLines?: readonly RefLine[];
  markers?: readonly Marker[];
  yMin?: number;
  yMax?: number;
  /** x positions of the ticks. */
  xTicks: readonly number[];
  xLabel: (x: number) => string;
  yLabel: (y: number) => string;
  /** Tooltip heading for a sample. */
  title: (x: number) => string;
  /** Text alternative for screen readers. */
  summary: string;
}

export interface Chart {
  el: HTMLElement;
  draw(spec: ChartSpec): void;
  destroy(): void;
}

const PAD = { left: 38, right: 10, top: 16, bottom: 20 };

function cssVar(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#888';
}

function niceStep(range: number, target: number): number {
  const raw = range / Math.max(1, target);
  const mag = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / mag;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10;
  return step * mag;
}

function hatch(ctx: CanvasRenderingContext2D, color: string): CanvasPattern | string {
  const tile = document.createElement('canvas');
  tile.width = 8;
  tile.height = 8;
  const c = tile.getContext('2d');
  if (!c) return color;
  c.strokeStyle = color;
  c.lineWidth = 2;
  c.beginPath();
  // 45 degree lines that join across tiles.
  c.moveTo(-2, 10);
  c.lineTo(10, -2);
  c.moveTo(-2, 2);
  c.lineTo(2, -2);
  c.moveTo(6, 10);
  c.lineTo(10, 6);
  c.stroke();
  return ctx.createPattern(tile, 'repeat') ?? color;
}

export function createChart(className = ''): Chart {
  const canvas = h('canvas', { class: 'chart-canvas', role: 'img' });
  const legend = h('div', { class: 'chart-legend' });
  const cross = h('div', { class: 'chart-cross', hidden: true });
  const tip = h('div', { class: 'chart-tip', hidden: true });
  const plot = h('div', { class: 'chart-plot' }, canvas, cross, tip);
  const el = h('div', { class: `chart ${className}` }, legend, plot);

  let spec: ChartSpec | null = null;
  let legendKey = '';
  let width = 0;
  let height = 0;

  const xDomain = (): [number, number] => {
    const xs = spec?.x ?? [];
    return [xs[0] ?? 0, xs[xs.length - 1] ?? 1];
  };
  const xPos = (x: number): number => {
    const [a, b] = xDomain();
    return PAD.left + ((x - a) / Math.max(1e-9, b - a)) * (width - PAD.left - PAD.right);
  };

  const render = (): void => {
    if (!spec) return;
    const rect = plot.getBoundingClientRect();
    width = rect.width;
    height = rect.height;
    if (width < 20 || height < 20) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const n = spec.x.length;
    const stacked = spec.stacked ?? [];
    const lines = spec.lines ?? [];

    // Tops of the stacked areas.
    const tops: number[][] = [];
    const running = new Array<number>(n).fill(0);
    for (const sr of stacked) {
      const top = new Array<number>(n);
      for (let i = 0; i < n; i++) {
        running[i] = (running[i] ?? 0) + Math.max(0, sr.values[i] ?? 0);
        top[i] = running[i] ?? 0;
      }
      tops.push(top);
    }

    let yMax = spec.yMax ?? 0;
    const yMin = spec.yMin ?? 0;
    if (spec.yMax === undefined) {
      for (let i = 0; i < n; i++) yMax = Math.max(yMax, running[i] ?? 0);
      for (const sr of lines) for (const v of sr.values) yMax = Math.max(yMax, v);
      yMax = yMax <= 0 ? 1 : yMax * 1.08;
    }
    const plotH = height - PAD.top - PAD.bottom;
    const yPos = (y: number) => PAD.top + (1 - (y - yMin) / (yMax - yMin)) * plotH;
    const text = cssVar('--muted');
    const font = `11px ${cssVar('--font')}`;

    for (const band of spec.bands ?? []) {
      ctx.fillStyle = cssVar(band.color);
      ctx.globalAlpha = 0.16;
      const y1 = yPos(Math.min(band.to, yMax));
      const y2 = yPos(Math.max(band.from, yMin));
      ctx.fillRect(PAD.left, y1, width - PAD.left - PAD.right, y2 - y1);
      ctx.globalAlpha = 1;
    }

    // Grid and y labels.
    ctx.font = font;
    ctx.fillStyle = text;
    ctx.strokeStyle = cssVar('--grid');
    ctx.lineWidth = 1;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const step = niceStep(yMax - yMin, plotH / 34);
    for (let y = Math.ceil(yMin / step) * step; y <= yMax + 1e-9; y += step) {
      const py = Math.round(yPos(y)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(PAD.left, py);
      ctx.lineTo(width - PAD.right, py);
      ctx.stroke();
      ctx.fillText(spec.yLabel(y), PAD.left - 6, py);
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (const x of spec.xTicks) {
      const px = xPos(x);
      if (px < PAD.left - 1 || px > width - PAD.right + 1) continue;
      ctx.fillText(spec.xLabel(x), px, height - PAD.bottom + 5);
    }
    ctx.strokeStyle = cssVar('--axis');
    ctx.beginPath();
    ctx.moveTo(PAD.left, Math.round(yPos(yMin)) + 0.5);
    ctx.lineTo(width - PAD.right, Math.round(yPos(yMin)) + 0.5);
    ctx.stroke();

    // Stacked areas: a wash with a 2px line along the top of each layer.
    ctx.save();
    ctx.beginPath();
    ctx.rect(PAD.left, PAD.top - 2, width - PAD.left - PAD.right, plotH + 3);
    ctx.clip();
    for (let k = 0; k < stacked.length; k++) {
      const sr = stacked[k] as Series;
      const top = tops[k] as number[];
      const bottom = k > 0 ? (tops[k - 1] as number[]) : null;
      const color = cssVar(sr.color);
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const px = xPos(spec.x[i] as number);
        const py = yPos(top[i] as number);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      for (let i = n - 1; i >= 0; i--) {
        ctx.lineTo(xPos(spec.x[i] as number), yPos(bottom ? (bottom[i] as number) : yMin));
      }
      ctx.closePath();
      ctx.fillStyle = sr.hatched ? hatch(ctx, color) : color;
      ctx.globalAlpha = sr.hatched ? 0.7 : 0.3;
      ctx.fill();
      ctx.globalAlpha = 1;

      ctx.beginPath();
      let drawing = false;
      for (let i = 0; i < n; i++) {
        const thick = (top[i] as number) - (bottom ? (bottom[i] as number) : 0);
        if (thick <= 0.01) {
          drawing = false;
          continue;
        }
        const px = xPos(spec.x[i] as number);
        const py = yPos(top[i] as number);
        if (drawing) ctx.lineTo(px, py);
        else ctx.moveTo(px, py);
        drawing = true;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    for (const sr of lines) {
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const px = xPos(spec.x[i] as number);
        const py = yPos(sr.values[i] ?? 0);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = cssVar(sr.color);
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.setLineDash(sr.dashed ? [6, 4] : []);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    // Reference lines and event markers sit above the data, in the secondary text colour.
    ctx.strokeStyle = text;
    ctx.fillStyle = text;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    for (const ref of spec.refLines ?? []) {
      if (ref.y < yMin || ref.y > yMax) continue;
      const py = yPos(ref.y);
      ctx.beginPath();
      ctx.moveTo(PAD.left, py);
      ctx.lineTo(width - PAD.right, py);
      ctx.stroke();
      if (ref.label) {
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        ctx.fillText(ref.label, width - PAD.right - 2, py - 2);
      }
    }
    let lastLabelEnd = -Infinity;
    for (const m of spec.markers ?? []) {
      const px = xPos(m.x);
      if (px < PAD.left || px > width - PAD.right) continue;
      ctx.beginPath();
      ctx.moveTo(px, PAD.top - 2);
      ctx.lineTo(px, height - PAD.bottom);
      ctx.stroke();
      const w = ctx.measureText(m.label).width;
      const left = Math.min(Math.max(px + 4, PAD.left), width - PAD.right - w);
      if (left > lastLabelEnd + 6) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(m.label, left, 2);
        lastLabelEnd = left + w;
      }
    }
    ctx.setLineDash([]);
  };

  const drawLegend = (): void => {
    if (!spec) return;
    const items = [...(spec.stacked ?? []), ...(spec.lines ?? [])];
    const key = items.map((i) => `${i.label}|${i.color}`).join(',');
    if (key === legendKey) return;
    legendKey = key;
    legend.replaceChildren(
      ...items.map((sr) =>
        h(
          'span',
          { class: 'legend-item' },
          h('span', {
            class: `swatch${sr.hatched ? ' hatched' : ''}${(spec?.lines ?? []).includes(sr) ? ' line' : ''}`,
            style: `--c: var(${sr.color})`,
          }),
          sr.label,
        ),
      ),
    );
    legend.hidden = items.length < 2;
  };

  const hideTip = (): void => {
    cross.hidden = true;
    tip.hidden = true;
  };

  const showTip = (clientX: number): void => {
    if (!spec || spec.x.length === 0) return;
    const rect = plot.getBoundingClientRect();
    const [a, b] = xDomain();
    const frac = (clientX - rect.left - PAD.left) / Math.max(1, rect.width - PAD.left - PAD.right);
    const xv = a + Math.min(1, Math.max(0, frac)) * (b - a);
    let best = 0;
    for (let i = 1; i < spec.x.length; i++) {
      if (Math.abs((spec.x[i] as number) - xv) < Math.abs((spec.x[best] as number) - xv)) best = i;
    }
    const px = xPos(spec.x[best] as number);
    cross.hidden = false;
    cross.style.left = `${px}px`;
    const rows = [...(spec.lines ?? []), ...[...(spec.stacked ?? [])].reverse()]
      .filter((sr) => Math.abs(sr.values[best] ?? 0) > 0.05 || (spec?.lines ?? []).includes(sr))
      .map((sr) =>
        h(
          'div',
          { class: 'tip-row' },
          h('span', {
            class: `swatch${sr.hatched ? ' hatched' : ''}`,
            style: `--c: var(${sr.color})`,
          }),
          h('span', { class: 'tip-label' }, sr.label),
          h(
            'span',
            { class: 'tip-value' },
            (sr.format ?? spec?.yLabel ?? String)(sr.values[best] ?? 0),
          ),
        ),
      );
    const head = h('div', { class: 'tip-title' });
    setText(head, spec.title(spec.x[best] as number));
    tip.replaceChildren(head, ...rows);
    tip.hidden = false;
    const tipWidth = tip.offsetWidth;
    const left = px + 12 + tipWidth > rect.width ? px - 12 - tipWidth : px + 12;
    tip.style.left = `${Math.max(0, left)}px`;
  };

  let pointerX: number | null = null;
  const track = (e: PointerEvent): void => {
    pointerX = e.clientX;
    showTip(e.clientX);
  };
  plot.addEventListener('pointermove', track);
  plot.addEventListener('pointerdown', track);
  plot.addEventListener('pointerleave', () => {
    pointerX = null;
    hideTip();
  });

  const observer = new ResizeObserver(render);
  observer.observe(plot);
  window.addEventListener('themechange', render);

  return {
    el,
    draw(next) {
      spec = next;
      canvas.setAttribute('aria-label', next.summary);
      drawLegend();
      render();
      // A chart that redraws while the pointer rests on it keeps its tooltip.
      if (pointerX !== null) showTip(pointerX);
    },
    destroy() {
      observer.disconnect();
      window.removeEventListener('themechange', render);
    },
  };
}
