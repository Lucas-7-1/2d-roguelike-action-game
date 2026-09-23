/**
 * 职业系统 · CHARACTER SYSTEM
 *
 * 开局第一步不再直接选核心，而是选「潜行者档案」= 一名角色。
 * 角色决定三件事：
 *  - 绑定哪一枚核心（大招身份）
 *  - 起始属性偏移（statBias，让同一件武器手感不同）
 *  - 推荐武器（引导玩家找到本命组合，不做强制锁定）
 *
 * statBias 键名约定：
 *  - 'hp'            → 直接抬高生命上限与当前生命
 *  - 以 'Mul' 结尾   → 去掉后缀后对同名 stats 字段做乘法（如 speedMul → stats.speed *= v）
 *  - 其余            → 对同名 stats 字段做加法（如 crit: 0.08 → stats.crit += 0.08）
 * 新增偏移只需在这里加键，engine 的 applyCharacterBias 无需改动。
 */

import type { WeaponKind } from './weapons';
import type { MetaData } from './storage';

export interface Character {
  id: string;
  name: string;
  /** 副标题 / 称号 */
  title: string;
  icon: string;
  color: string;
  /** 一句话特色 */
  desc: string;
  /** 绑定的核心技 */
  coreId: string;
  recommendedWeapons: WeaponKind[];
  /** 起始属性偏移，键名规则见文件头注释 */
  statBias: Record<string, number>;
  /** 被动天赋效果文案 */
  passiveDesc: string;
  /** 开局免费点亮的星盘节点（见 talent-graph.ts），决定角色在星盘上的起步方向 */
  startTalents?: string[];
  unlockCondition?: (meta: MetaData) => boolean;
  /** 未解锁时展示给玩家的条件文案 */
  unlockDesc?: string;
}

/** 初始即可用的四名角色，同时作为存档兜底值 */
export const DEFAULT_CHARACTERS = ['blade', 'fortress', 'ranger', 'arsenal'];

export const CHARACTERS: Character[] = [
  {
    id: 'blade',
    name: '利刃',
    title: '近战达人',
    icon: '🗡️',
    color: '#5eead4',
    desc: '贴身缠斗的教科书，出手快、收刀更快。',
    coreId: 'phaseblade',
    recommendedWeapons: ['melee'],
    statBias: { speedMul: 1.15, meleeGuard: 1 },
    passiveDesc: '身法凌厉：移动速度 +15%，开局自带一层挥砍格挡，近战交锋天然占先手。',
    startTalents: ['hp'],
  },
  {
    id: 'fortress',
    name: '铁壁',
    title: '重装壁垒',
    icon: '🛡️',
    color: '#60a5fa',
    desc: '拿命换阵地，站得住的人才收得走战场。',
    coreId: 'bloodpact',
    recommendedWeapons: ['melee', 'shotgun'],
    statBias: { hp: 60, speedMul: 0.92, lifesteal: 0.04 },
    passiveDesc: '重甲负载：生命上限 +60、吸血 +4%，代价是移动速度 -8%，适合硬吃伤害换输出窗口。',
    startTalents: ['t_hp1'],
  },
  {
    id: 'ranger',
    name: '游侠',
    title: '精准射手',
    icon: '🎯',
    color: '#f0abfc',
    desc: '在安全距离上把每一发都算进账里。',
    coreId: 'bulletstorm',
    recommendedWeapons: ['rifle'],
    statBias: { bulletSpeedMul: 1.12, crit: 0.08 },
    passiveDesc: '猎手直觉：弹速 +12%、暴击率 +8%，远距离点名更容易命中并打出会心。',
    startTalents: ['t_crit1'],
  },
  {
    id: 'arsenal',
    name: '火力',
    title: '霰弹专家',
    icon: '💥',
    color: '#fb923c',
    desc: '一次泼满整个走廊，剩下的交给回音。',
    coreId: 'bulletstorm',
    recommendedWeapons: ['shotgun'],
    statBias: { shotgunPellets: 2, shotgunSpreadMul: 0.82 },
    passiveDesc: '密集装填：霰弹弹丸 +2，散射范围收窄 18%，中距离也能把弹幕全部喂进去。',
    startTalents: ['t_speed1'],
  },
  {
    id: 'prism',
    name: '光梭',
    title: '棱镜专精',
    icon: '✨',
    color: '#a78bfa',
    desc: '把时间拖慢，然后用一道光把它填满。',
    coreId: 'chronofield',
    recommendedWeapons: ['laser'],
    statBias: { laserDuration: 0.3 },
    passiveDesc: '恒定聚焦：光束持续时间 +30%，配合时域减速可以长时间站桩灼烧。',
    startTalents: ['overcharge'],
  },
  {
    id: 'shadow',
    name: '暗影',
    title: '突袭刺客',
    icon: '👤',
    color: '#64748b',
    desc: '不在原地停留超过一秒，也不给敌人第二次机会。',
    coreId: 'phaseblade',
    recommendedWeapons: ['melee'],
    statBias: { dashCdMaxMul: 0.70, dashstrike: 2 },
    passiveDesc: '疾影残像：冲刺冷却 -30%，冲刺斩等级 +2，靠反复突进完成击杀循环。',
    startTalents: ['t_sustain1'],
    unlockCondition: (m) => m.totalKills >= 500,
    unlockDesc: '累计击杀达到 500',
  },
  {
    id: 'sage',
    name: '贤者',
    title: '奇点术士',
    icon: '🔮',
    color: '#8b5cf6',
    desc: '普攻只是过场，真正的输出写在核心技里。',
    coreId: 'singularity',
    recommendedWeapons: ['melee', 'shotgun', 'rifle', 'laser'],
    statBias: { overcharge: 2, damageMul: 0.90 },
    passiveDesc: '超载回路：核心技充能等级 +2，代价是武器伤害 -10%，大招循环越快收益越高。',
    startTalents: ['timewarp'],
    unlockCondition: (m) => m.totalClears >= 1,
    unlockDesc: '通关一次深渊',
  },
  {
    id: 'gambler',
    name: '赌徒',
    title: '孤注一掷',
    icon: '🎲',
    color: '#fbbf24',
    desc: '用生命上限换伤害，赢一把够，输一把也就这样。',
    coreId: 'bloodpact',
    recommendedWeapons: ['melee', 'shotgun', 'rifle', 'laser'],
    statBias: { hp: -30, damageMul: 1.25, crit: 0.20 },
    passiveDesc: '孤注一掷：伤害 +25%、暴击率 +20%，但生命上限 -30，容错极低。',
    startTalents: ['speed'],
    unlockCondition: (m) => m.bestWave >= 15,
    unlockDesc: '单局抵达第 15 波',
  },
];

export const CHARACTER_MAP: Record<string, Character> = Object.fromEntries(
  CHARACTERS.map((c) => [c.id, c]),
);

/** 该角色是否已解锁：无解锁条件的角色恒为已解锁 */
export function isCharacterUnlocked(char: Character, meta: MetaData): boolean {
  if (!char.unlockCondition) return true;
  if (meta.unlockedCharacters.includes(char.id)) return true;
  return char.unlockCondition(meta);
}

/** statBias 的中文标签与展示方式，UI 与数据同源，避免两处各写一份文案 */
const BIAS_LABELS: Record<string, { label: string; mode: 'flat' | 'pct' | 'mul' }> = {
  hp: { label: '生命上限', mode: 'flat' },
  speedMul: { label: '移动速度', mode: 'mul' },
  damageMul: { label: '伤害', mode: 'mul' },
  bulletSpeedMul: { label: '弹速', mode: 'mul' },
  dashCdMaxMul: { label: '冲刺冷却', mode: 'mul' },
  shotgunSpreadMul: { label: '散射范围', mode: 'mul' },
  crit: { label: '暴击率', mode: 'pct' },
  lifesteal: { label: '吸血', mode: 'pct' },
  laserDuration: { label: '光束时长', mode: 'pct' },
  meleeGuard: { label: '格挡层数', mode: 'flat' },
  dashstrike: { label: '冲刺斩', mode: 'flat' },
  shotgunPellets: { label: '弹丸数', mode: 'flat' },
  overcharge: { label: '核心技充能', mode: 'flat' },
};

/** 把 statBias 渲染成 ["+60 生命上限", "-8% 移动速度"] 形式的预览行 */
export function describeStatBias(bias: Record<string, number>): string[] {
  return Object.entries(bias).map(([key, val]) => {
    const meta = BIAS_LABELS[key];
    if (!meta) return `${val > 0 ? '+' : ''}${val} ${key}`;
    if (meta.mode === 'flat') return `${val > 0 ? '+' : ''}${val} ${meta.label}`;
    const pct = Math.round((meta.mode === 'mul' ? val - 1 : val) * 100);
    return `${pct > 0 ? '+' : ''}${pct}% ${meta.label}`;
  });
}
