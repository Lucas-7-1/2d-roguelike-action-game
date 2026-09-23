/** Technical pictograms on a 24 x 24 grid. Render unfilled, with a 1.6px round stroke. */
const PATHS = {
  core: 'M12 3 20 7.5v9L12 21 4 16.5v-9Z M12 8l4 4-4 4-4-4Z',
  heart: 'M12 20 4.2 12.2C-1 7 6.5 1 12 7c5.5-6 13 0 7.8 5.2Z',
  armor: 'M8 3h8l1 4 4 2-2 11H5L3 9l4-2Z M8 11h8 M8 15h8',
  speed: 'M3 6h8 M2 12h6 M3 18h8 M13 5l7 7-7 7 M10 9l3 3-3 3',
  shield: 'M12 3 20 6v6c0 4-4 7-8 9-4-2-8-5-8-9V6Z M12 7v9 M8 11h8',
  orbit: 'M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M17 5c4 0 6 2 4 6s-8 8-12 9-7-1-6-4 5-8 10-10 M17 3l3 3-3 3-3-3Z',
  lightning: 'M13 2 4 14h7l-1 8 10-13h-8Z',
  flame: 'M13 2c1 5-4 6-3 10 2 0 4-2 4-4 4 4 7 7 4 11-3 4-11 3-13-2-2-5 2-7 3-10 0 4 2 4 3 2 2-3 2-5 2-7Z',
  blade: 'M8 13 17 4l4-1-1 4-9 9Z M6 11l7 7 M8 16l-5 5 M3 18l3 3',
  multistrike: 'M3 17 14 4l-4 10Z M9 20 21 6l-4 11Z',
  lifesteal: 'M12 3c-2 4-7 8-7 12a7 7 0 0 0 14 0c0-4-5-8-7-12Z M8 15h8 M12 11v8',
  dash: 'M3 7h6 M2 12h4 M3 17h6 M13 4l-4 8h5l-3 8 11-12h-7l2-4Z',
  scatter: 'M3 12h5 M10 9l6-4 M10 12h7 M10 15l6 4 M18 3l2 2-2 2-2-2Z M20 10l2 2-2 2-2-2Z M18 17l2 2-2 2-2-2Z',
  slug: 'M4 8h10c3 0 5 2 7 4-2 2-4 4-7 4H4Z M8 8v8 M2 10v4',
  burst: 'M3 5h9l4 3-4 3H3Z M8 14h9l4 3-4 3H8Z M6 5v6 M11 14v6',
  prism: 'M12 4 19 19H5Z M2 12h7 M15 10l6-5 M17 14h5 M18 18l3 3',
  beam: 'M3 8v8h4V8Z M7 12h14 M10 8h9 M10 16h9 M21 9v6',
  focus: 'M8 3H3v5 M16 3h5v5 M3 16v5h5 M21 16v5h-5 M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M12 5v4 M12 15v4 M5 12h4 M15 12h4',
  timer: 'M9 2h6 M12 2v3 M18 5l2 2 M20 13a8 8 0 1 1-16 0 8 8 0 1 1 16 0 M12 8v5l3 2',
  homing: 'M3 20h5c5 0 0-12 7-12h5 M17 5l3 3-3 3 M16 3h5v3 M21 13v3h-5',
  chain: 'M6 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M14 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M22 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M5 8l4 2-2 3 4 2 M13 15l4-2-2-3 4-2',
  ricochet: 'M3 4h18 M3 20l9-13 9 13 M16 18l5 2v-5',
  crit: 'M12 3 14 9l7 3-7 3-2 6-2-6-7-3 7-3Z M4 4l3 3 M17 17l3 3',
  veteran: 'M7 3h10l3 4-3 4H7L4 7Z M9 11 6 21l6-3 6 3-3-10 M9 7h6',
  heal: 'M8 3h8v5h5v8h-5v5H8v-5H3V8h5Z',
  info: 'M8 4H5v17h14V4h-3 M8 2h8v5H8Z M8 11h8 M8 15h5',
  risk: 'M12 3 22 20H2Z M9 10l6 6 M15 10l-6 6',
  stat: 'M4 20V10h4v10 M10 20V6h4v14 M16 20V2h4v18 M2 20h20',
  frost: 'M12 2v20 M3.3 7l17.4 10 M3.3 17 20.7 7 M9 4l3 3 3-3 M9 20l3-3 3 3 M4 10l4-1-1-4 M17 19l-1-4 4-1 M4 14l4 1-1 4 M17 5l-1 4 4 1',
  // Keystones have their own silhouettes, not a tier number or a shared badge.
  keyBlade: 'M12 2 16 8l-4 4-4-4Z M22 12l-6 4-4-4 4-4Z M12 22l-4-6 4-4 4 4Z M2 12l6-4 4 4-4 4Z',
  keyShot: 'M9 10V7a3 3 0 0 1 6 0v3Z M4 15l-2-4a2 2 0 0 1 4-2l2 4Z M16 13l2-4a2 2 0 0 1 4 2l-2 4Z M6 19l6 3 6-3 M12 13v4',
  keyRifle: 'M16 5a8 8 0 1 0 3 11 M2 12h6 M12 16v6 M10 10l9-7 2 2-7 9h-4Z M14 10l5-5',
  keyLaser: 'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M12 2v4 M12 18v4 M2 12h4 M18 12h4 M5 5l3 3 M16 16l3 3 M5 19l3-3 M16 8l3-3',
  keyGlass: 'M3 8l5-5h8l5 5-9 13Z M3 8h7l3 4-3 4 2 5 M15 3l-2 5h8',
  keyUniversal: 'M12 3 21 12l-9 9-9-9Z M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M12 3v5 M16 12h5 M12 16v5 M3 12h5',
} as const;

type IconName = keyof typeof PATHS;

/** Explicit IDs keep deepen levels on the same recognizable mechanism. */
const UPGRADE_ICONS = new Map<string, IconName>(Object.entries({
  hp: 'heart',
  speed: 'speed',
  perfect: 'shield',
  orbit: 'orbit',
  overcharge: 'lightning',
  timewarp: 'timer',
  aura: 'flame',
  path_tempo: 'blade',
  tempo_deepen1: 'blade',
  tempo_deepen2: 'blade',
  path_guard: 'shield',
  guard_deepen1: 'shield',
  guard_deepen2: 'shield',
  path_vampire: 'lifesteal',
  vampire_deepen1: 'lifesteal',
  vampire_deepen2: 'lifesteal',
  path_multistrike: 'multistrike',
  strike_deepen1: 'multistrike',
  strike_deepen2: 'multistrike',
  path_dash: 'dash',
  dash_deepen1: 'dash',
  dash_deepen2: 'dash',
  path_barrage: 'scatter',
  barrage_deepen1: 'scatter',
  barrage_deepen2: 'scatter',
  path_pointblank: 'crit',
  pointblank_deepen1: 'crit',
  pointblank_deepen2: 'crit',
  path_slug: 'slug',
  slug_deepen1: 'slug',
  slug_deepen2: 'slug',
  path_pump: 'burst',
  pump_deepen1: 'burst',
  pump_deepen2: 'burst',
  path_prism: 'prism',
  prism_deepen1: 'prism',
  prism_deepen2: 'prism',
  path_sustain: 'beam',
  sustain_deepen1: 'beam',
  sustain_deepen2: 'beam',
  path_focus: 'focus',
  focus_deepen1: 'focus',
  focus_deepen2: 'focus',
  path_tick: 'timer',
  tick_deepen1: 'timer',
  tick_deepen2: 'timer',
  path_guided: 'homing',
  guided_deepen1: 'homing',
  guided_deepen2: 'homing',
  path_chain: 'chain',
  chain_deepen1: 'chain',
  chain_deepen2: 'chain',
  path_ricochet: 'ricochet',
  ricochet_deepen1: 'ricochet',
  ricochet_deepen2: 'ricochet',
  path_rate: 'burst',
  rate_deepen1: 'burst',
  rate_deepen2: 'burst',
  veteran: 'veteran',
  t_origin: 'core',
  t_hp1: 'armor',
  t_speed1: 'speed',
  t_crit1: 'crit',
  t_sustain1: 'lifesteal',
  t_key_blade: 'keyBlade',
  t_key_shot: 'keyShot',
  t_key_rifle: 'keyRifle',
  t_key_laser: 'keyLaser',
  t_key_glass: 'keyGlass',
  t_key_universal: 'keyUniversal',
} satisfies Record<string, IconName>));

/** Semantic offer IDs avoid ambiguity when several upgrades used the same old glyph. */
const SHOP_ICONS = new Map<string, IconName>(Object.entries({
  'stat:damage': 'blade',
  'stat:fire': 'burst',
  'stat:speed': 'speed',
  'stat:maxhp': 'armor',
  'status:heal': 'heal',
  'status:ult': 'lightning',
  'status:reroll': 'info',
  'risk:blood': 'risk',
  stat: 'stat',
  skill: 'core',
  status: 'heal',
  risk: 'risk',
} satisfies Record<string, IconName>));

/** Return SVG path data, never markup or text. Unknown IDs use a neutral core. */
export function getUpgradeIcon(id: string): string {
  return PATHS[UPGRADE_ICONS.get(id) ?? 'core'];
}

export function getShopIcon(key: string): string {
  if (key.startsWith('skill:')) return getUpgradeIcon(key.slice(6));
  const icon = SHOP_ICONS.get(key) ?? UPGRADE_ICONS.get(key) ?? SHOP_ICONS.get(key.split(':')[0]);
  return PATHS[icon ?? 'core'];
}

// Cache by path, so different deepen IDs reuse the same parsed geometry.
const canvasPaths = new Map<string, Path2D>();

/** Draw centered on (x, y); size is the side length in canvas units. Preserves caller state. */
export function drawUpgradeIcon(
  ctx: CanvasRenderingContext2D,
  id: string,
  x: number,
  y: number,
  size: number,
  color: string,
): void {
  if (!Number.isFinite(size) || size <= 0 || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const data = getUpgradeIcon(id);
  let path = canvasPaths.get(data);
  if (!path) {
    path = new Path2D(data);
    canvasPaths.set(data, path);
  }
  ctx.save();
  try {
    ctx.translate(x - size / 2, y - size / 2);
    ctx.scale(size / 24, size / 24);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.setLineDash([]);
    ctx.stroke(path);
  } finally {
    ctx.restore();
  }
}
