/**
 * 数值曲线集中管理。
 *
 * 所有跨系统的成长/衰减公式统一放在这里，调参只改本文件顶部常量区，
 * 避免数值散落在 6000 行的 engine.ts 里互相打架。
 */

// ══════════════════ 调参常量区 ══════════════════

/** 通关波次；与 engine.ts 的 FINAL_WAVE 保持一致，超过即进入无尽增压段 */
const FINAL_WAVE = 15;

/** 收益递减默认衰减系数：每层叠加的边际收益乘以该值 */
const DIMINISH_DECAY = 0.85;

/** 软上限默认溢出效率：超过阈值的部分按该比例折算 */
const SOFTCAP_OVERFLOW = 0.3;

/** 敌人 HP：前 3 波每波增速（放缓段，给新手建立构筑的窗口） */
const HP_EARLY_PER_WAVE = 0.25;
/** 敌人 HP：第 4 波起每波增速（主线性段，与前段连续衔接） */
const HP_LATE_PER_WAVE = 0.28;
/** 敌人 HP：无尽模式每超一波的指数底数，让无尽成为构筑的试金石 */
const HP_ENDLESS_BASE = 1.22;
/** 前段线性生效的波数上限（第 1~3 波，即 w-1 最多算 2 波） */
const HP_EARLY_WAVES = 2;

/** 敌人伤害：每波基础增速 */
const DMG_PER_WAVE = 0.05;
/** 敌人伤害：无尽模式每超一波的额外增速 */
const DMG_ENDLESS_PER_WAVE = 0.04;

/** 玩家伤害类乘法加成的逐层衰减系数（第 n 层加成只剩 0.85^n） */
export const DMG_STACK_DECAY = 0.85;
/** 玩家攻速类乘法加成的逐层衰减系数 */
export const RATE_STACK_DECAY = 0.85;

// ══════════════════ 通用曲线 ══════════════════

/**
 * 等比递减求和：叠 n 层的总收益。
 * 单层收益按 decay 逐层衰减，总量收敛于 base / (1 - decay)，
 * 因此堆同一类加成永远有正收益但不会线性起飞。
 */
export function diminishing(base: number, stacks: number, decay = DIMINISH_DECAY): number {
  return (base * (1 - Math.pow(decay, stacks))) / (1 - decay);
}

/**
 * 软上限：阈值以内全额生效，超出部分只按 overflow 折算。
 * 用于砍掉爆发峰值而不废掉构筑本身。
 */
export function softcap(raw: number, cap: number, overflow = SOFTCAP_OVERFLOW): number {
  return raw <= cap ? raw : cap + (raw - cap) * overflow;
}

// ══════════════════ 敌人威胁曲线 ══════════════════

/**
 * 敌人血量缩放：15 波内分段连续线性，无尽模式指数增压。
 * @param wave      当前波次（从 1 开始）
 * @param waveHpMul 波次编成血量系数（虫潮/突袭等模式的补偿）
 * @param curseHpMul 深渊诅咒血量系数
 */
export function enemyHpScale(wave: number, waveHpMul: number, curseHpMul: number): number {
  const over = Math.max(0, wave - FINAL_WAVE);
  const linear =
    1 +
    Math.min(wave - 1, HP_EARLY_WAVES) * HP_EARLY_PER_WAVE +
    Math.max(0, wave - 3) * HP_LATE_PER_WAVE;
  const endless = over > 0 ? Math.pow(HP_ENDLESS_BASE, over) - 1 : 0;
  return (linear + endless) * waveHpMul * curseHpMul;
}

/** 敌人伤害缩放：全程线性，无尽段斜率翻倍 */
export function enemyDmgScale(wave: number): number {
  return 1 + (wave - 1) * DMG_PER_WAVE + Math.max(0, wave - FINAL_WAVE) * DMG_ENDLESS_PER_WAVE;
}
