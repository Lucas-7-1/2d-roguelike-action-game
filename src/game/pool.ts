import type { Particle, FloatText, Bullet, EnemyBullet } from './engine';

/** Bullet.trail 定长环形缓冲的长度 */
export const TRAIL_LEN = 5;

/**
 * 粒子上限分级。生效档位由 reduceMotion 与画质档共同决定：
 * reduceMotion / low → LOW，medium → MED，否则 HIGH。
 * 上限是硬护栏：addParticle 与 ringBurst 都必须先检查，
 * 否则爆量帧（群体死亡 + 环形冲击波）会把帧时拖过 20ms。
 */
export const PARTICLE_CAP = {
  high: 1200,
  medium: 800,
  low: 400,
} as const;

/**
 * 泛型对象池：acquire() 取出复用（或新建）对象，release() 归还。
 * acquire 拿到的对象必须立即经对应的 reset 函数对全部字段赋值，
 * 确保没有字段残留上一次使用的状态。
 */
export class Pool<T> {
  private free: T[] = [];

  constructor(private readonly create: () => T) {}

  acquire(): T {
    return this.free.pop() ?? this.create();
  }

  release(obj: T) {
    this.free.push(obj);
  }
}

/* ------------------------------ Particle ------------------------------ */

export const newParticle = (): Particle => ({
  x: 0, y: 0, vx: 0, vy: 0,
  life: 0, maxLife: 0, size: 0,
  color: '', kind: 'spark',
  drag: 0, rot: 0, spin: 0,
});

export function resetParticle(
  p: Particle,
  x: number, y: number, vx: number, vy: number,
  life: number, size: number, color: string, kind: Particle['kind'],
  drag: number, rot: number, spin: number,
) {
  p.x = x; p.y = y; p.vx = vx; p.vy = vy;
  p.life = life; p.maxLife = life; p.size = size;
  p.color = color; p.kind = kind;
  p.drag = drag; p.rot = rot; p.spin = spin;
}

/* ------------------------------ FloatText ------------------------------ */

export const newFloatText = (): FloatText => ({
  x: 0, y: 0, vy: 0, life: 0, maxLife: 0, gravity: 0,
  text: '', color: '', size: 0,
});

/**
 * 大字公告（size > 24）沿用原来的"缓慢上浮 + 阻尼"手感；
 * 伤害数字改成上抛回落：初速拉高到 -132，配 260 的重力形成弹跳弧线。
 * maxLife 供渲染层派生 spawn scale pop（1.3 → 1.0）。
 */
export function resetFloatText(
  t: FloatText,
  x: number, y: number, text: string, color: string, size: number,
) {
  const big = size > 24;
  t.x = x; t.y = y;
  t.vy = big ? -42 : -132;
  t.gravity = big ? 0 : 260;
  t.life = big ? 1.5 : 0.75;
  t.maxLife = t.life;
  t.text = text; t.color = color; t.size = size;
}

/* ------------------------------- Bullet ------------------------------- */

export const newBullet = (): Bullet => {
  const trail: { x: number; y: number }[] = [];
  for (let i = 0; i < TRAIL_LEN; i++) trail.push({ x: 0, y: 0 });
  return {
    x: 0, y: 0, vx: 0, vy: 0,
    r: 0, dmg: 0, pierce: 0, crit: false,
    life: 0, hit: new Set<number>(),
    trail, trailHead: 0, trailLen: 0,
    bounce: 0, fuel: 0,
  };
};

export function resetBullet(
  b: Bullet,
  x: number, y: number, vx: number, vy: number,
  r: number, dmg: number, pierce: number, crit: boolean,
  life: number, bounce: number, fuel: number,
) {
  b.x = x; b.y = y; b.vx = vx; b.vy = vy;
  b.r = r; b.dmg = dmg; b.pierce = pierce; b.crit = crit;
  b.life = life; b.bounce = bounce; b.fuel = fuel;
  b.hit.clear();
  b.trailHead = 0;
  b.trailLen = 0;
}

/* ---------------------------- EnemyBullet ----------------------------- */

export const newEnemyBullet = (): EnemyBullet => ({
  x: 0, y: 0, vx: 0, vy: 0,
  r: 0, dmg: 0, life: 0, color: '',
});

export function resetEnemyBullet(
  b: EnemyBullet,
  x: number, y: number, vx: number, vy: number,
  r: number, dmg: number, life: number, color: string,
) {
  b.x = x; b.y = y; b.vx = vx; b.vy = vy;
  b.r = r; b.dmg = dmg; b.life = life; b.color = color;
}
