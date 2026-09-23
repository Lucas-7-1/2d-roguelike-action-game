export interface FeelBeat {
  shake?: number;
  hitStop?: number;
  flash?: number;
  timeScale?: number;
  recovery?: number;
  priority?: boolean;
}

export const IMPACT_COOLDOWN = 0.16;

export const FEEL: Record<
  | 'hit' | 'crit' | 'kill' | 'eliteKill' | 'bossKill'
  | 'hurt' | 'dash' | 'waveStart' | 'bossWaveStart'
  | 'parry' | 'overdrive' | 'death',
  FeelBeat
> = {
  hit: { shake: 0.8 },
  crit: { shake: 3.5, hitStop: 0.018 },
  kill: { shake: 4, hitStop: 0.025 },
  eliteKill: { shake: 9, hitStop: 0.06, flash: 0.12, priority: true },
  bossKill: { shake: 18, hitStop: 0.14, flash: 0.35, timeScale: 0.4, recovery: 5, priority: true },
  hurt: { shake: 9, hitStop: 0.045, flash: 0.18, priority: true },
  dash: { shake: 2 },
  waveStart: {},
  bossWaveStart: { shake: 4, flash: 0.12 },
  parry: { shake: 5, hitStop: 0.03, flash: 0.08, priority: true },
  overdrive: { shake: 13, hitStop: 0.045, flash: 0.3, timeScale: 0.55, recovery: 8, priority: true },
  death: { shake: 14, flash: 0.3, timeScale: 0.25, recovery: 2.2, priority: true },
};

export const MOVE = {
  accelRate: 18,
  decelRate: 14,
  dashSpeed: 960,
} as const;
