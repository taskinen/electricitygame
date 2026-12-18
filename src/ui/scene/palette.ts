/** Colours of the scene: mixed between day and night, and between the seasons. */

import { clamp } from '../../sim/rng';
import type { GameState } from '../../sim/types';
import { seasonalMeanTemp } from '../../sim/weather';

function parse(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Mix two #rrggbb colours; t = 0 gives a, t = 1 gives b. */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = parse(a);
  const [r2, g2, b2] = parse(b);
  const k = clamp(t, 0, 1);
  const ch = (x: number, y: number) =>
    Math.round(x + (y - x) * k)
      .toString(16)
      .padStart(2, '0');
  return `#${ch(r1, r2)}${ch(g1, g2)}${ch(b1, b2)}`;
}

/** [day, night] pairs for everything that is lit by the sky. */
const TONES: Record<string, readonly [string, string]> = {
  '--bldg-a': ['#ece5d8', '#3a4556'],
  '--bldg-b': ['#d3c9b6', '#323c4c'],
  '--bldg-c': ['#9aa5b1', '#283241'],
  '--bldg-d': ['#c9785c', '#4a3438'],
  '--concrete': ['#bcc2c9', '#39434f'],
  '--metal': ['#7f8a96', '#2e3845'],
  '--tower': ['#f3f5f7', '#566273'],
  '--water': ['#5d9fd6', '#162a4a'],
  '--road': ['#737b87', '#161c25'],
  '--pile-coal': ['#2e3138', '#0d1015'],
  '--pile-wood': ['#b98952', '#33281d'],
  '--car': ['#3f76c2', '#1c2c47'],
  '--smoke': ['#e3e6ea', '#48515f'],
  '--panel': ['#27477e', '#101a30'],
  '--panel-line': ['#7f9fd6', '#2a3d63'],
  '--band': ['#c8483b', '#4a2226'],
  '--road-line': ['#d9dde2', '#3a424e'],
  '--tram': ['#2f8f5b', '#1b3b2c'],
  '--mud': ['#8d7b5d', '#2a2620'],
  '--foam': ['#ffffff', '#7f8ea3'],
  '--wire': ['#4a5563', '#6d7a8c'],
};

const SKY = {
  dayTop: '#4f9fe0',
  dayBottom: '#cfe7fa',
  nightTop: '#070b1c',
  nightBottom: '#18223f',
  duskBottom: '#f2a86f',
  duskTop: '#5b5f95',
  overcastTop: '#8795a3',
  overcastBottom: '#c9d1d8',
};

export interface Light {
  /** 0 = full day, 1 = night. */
  dark: number;
  /** 0 = bare ground, 1 = snow cover. */
  snow: number;
}

export function lightOf(state: GameState): Light {
  const w = state.weather;
  const dark = clamp(1 - w.daylight * (1 - 0.25 * w.cloud), 0, 1);
  const snow = clamp((-seasonalMeanTemp(state.time.doy) + 1) / 4, 0, 1);
  return { dark, snow };
}

/** Custom properties for the scene root, as a map from name to colour. */
export function sceneColors(state: GameState, light: Light): Record<string, string> {
  const w = state.weather;
  const out: Record<string, string> = {};
  for (const [name, [day, night]] of Object.entries(TONES)) out[name] = mix(day, night, light.dark);

  // Sky: night, through dusk, to day; greyer under cloud.
  const d = clamp((w.sunElev + 8) / 16, 0, 1);
  const dusk = (1 - Math.abs(2 * d - 1)) * (1 - 0.7 * w.cloud);
  let top = mix(SKY.nightTop, SKY.dayTop, d);
  let bottom = mix(SKY.nightBottom, SKY.dayBottom, d);
  top = mix(top, SKY.duskTop, dusk * 0.5);
  bottom = mix(bottom, SKY.duskBottom, dusk * 0.85);
  const grey = w.cloud * d * 0.85;
  out['--sky-top'] = mix(top, SKY.overcastTop, grey);
  out['--sky-bottom'] = mix(bottom, SKY.overcastBottom, grey);

  // Ground and hills follow the season.
  const doy = state.time.doy;
  const autumn = clamp(1 - Math.abs(doy - 290) / 45, 0, 1);
  const grass = mix('#86b56a', '#a8a35f', autumn);
  const groundDay = mix(grass, '#eef2f6', light.snow);
  out['--ground'] = mix(groundDay, mix('#20322a', '#465368', light.snow), light.dark);
  const hillFar = mix(mix('#a9cdb0', '#bdb98a', autumn), '#dfe7ee', light.snow);
  const hillNear = mix(mix('#8fbd93', '#a9a973', autumn), '#d3dde6', light.snow);
  out['--hill-far'] = mix(hillFar, mix('#17212b', '#2c3747', light.snow), light.dark);
  out['--hill-near'] = mix(hillNear, mix('#131c25', '#263140', light.snow), light.dark);
  out['--ground-front'] = mix(
    mix(mix('#79a85e', '#99954f', autumn), '#e3e9ef', light.snow),
    mix('#16241d', '#333e4f', light.snow),
    light.dark,
  );

  // Snow lies on roofs and weighs on the spruces.
  out['--roof'] = mix(
    mix('#8f4a3a', '#eef2f6', light.snow * 0.8),
    mix('#241b1f', '#465365', light.snow * 0.8),
    light.dark,
  );
  out['--tree'] = mix(
    mix('#2f6b4a', '#cfdcd9', light.snow * 0.45),
    mix('#12251c', '#2d3b45', light.snow * 0.45),
    light.dark,
  );

  out['--cloud'] = mix(mix('#ffffff', '#b9c2cc', w.cloud * 0.8), '#2a3448', light.dark);
  out['--win-off'] = mix('#5e7085', '#0f151d', light.dark);
  out['--win-on'] = mix('#8ea3b8', '#ffd98a', clamp(light.dark * 1.6, 0, 1));
  out['--lamp'] = mix('#c7cdd4', '#ffe7a8', clamp(light.dark * 2, 0, 1));
  return out;
}
