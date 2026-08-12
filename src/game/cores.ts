/**
 * 核心系统 · CORE SYSTEM
 *
 * 每局开局选择 1 个「核心」= 你的大技能 + 流派身份。
 * 局内捡到的「模组」(小技能) 是通用的，但每个核心有 6 个共鸣模组，
 * 拿到共鸣模组会累积共鸣点，达到阈值后核心进阶（T2 / T3），大招效果质变。
 *
 * 设计原则：
 *  - 核心决定"你怎么打"（清场 / 突进 / 输出 / 续航 / 控场）
 *  - 模组决定"你打多狠"
 *  - 共鸣让两者相乘，而不是相加
 */

export interface Core {
  id: string;
  name: string;
  en: string;
  tagline: string;
  /** 大招描述 */
  active: string;
  /** 常驻被动 */
  passive: string;
  color: string;
  icon: string;
  /** 给玩家看的共鸣方向说明 */
  resonant: string[];
  /** 流派效果类型（Effect Type），决定能共鸣哪些流派 */
  effectTypes: string[];
  recommendedWeapons: string[];
  pairing: Record<string, string>;
  /** T2 / T3 进阶描述 */
  tier2: string;
  tier3: string;
}

export const RESONANCE_T2 = 3;
export const RESONANCE_T3 = 7;

export const CORES: Core[] = [
  {
    id: 'singularity',
    name: '奇点湮灭',
    en: 'SINGULARITY',
    tagline: '把整个战场吸成一个点',
    active: '在敌群中心生成黑洞，持续吸附 1.2 秒后剧烈内爆',
    passive: '拾取范围 +25%，击杀有几率触发小型内爆',
    color: '#c084fc',
    icon: '◉',
    resonant: ['范围伤害', '控制', '科技', '爆发'],
    effectTypes: ['aoe', 'control', 'tech'],
    recommendedWeapons: ['kinetic_cannon'],
    pairing: {
      plasma_blade: '可用：黑洞聚怪后近战清场，但需要主动贴近。',
      kinetic_cannon: '推荐：黑洞聚怪 + 霰弹贴脸，一轮爆破全部带走。',
      neon_repeater: '可用：聚怪后穿透输出，安全但爆发较低。',
      prism_lance: '推荐：黑洞把敌人钉在一条线上，正好被光束串起来。',
    },
    tier2: '内爆后留下灼烧领域，持续融化站在里面的敌人',
    tier3: '同时生成 2 个奇点，内爆半径 +60% 并释放冲击波',
  },
  {
    id: 'phaseblade',
    name: '相位裂斩',
    en: 'PHASE BLADE',
    tagline: '瞬移到每一个敌人身上，一刀一个',
    active: '瞬间闪现斩击最近的多名敌人，每次斩击造成高额伤害',
    passive: '冲刺冷却 -18%，冲刺斩伤害 +25%',
    color: '#5eead4',
    icon: '⟊',
    resonant: ['机动', '近战', '暴击', '处决'],
    effectTypes: ['mobility', 'melee', 'crit', 'execute'],
    recommendedWeapons: ['plasma_blade'],
    pairing: {
      plasma_blade: '推荐：普攻连斩与大招瞬移斩共用近战、机动、处决标签。',
      kinetic_cannon: '可用：大招负责切入，霰弹负责贴脸爆发。',
      neon_repeater: '不推荐：远程拉扯与贴脸裂斩目标冲突。',
      prism_lance: '不推荐：裂斩强调高机动，而光束要求站桩。',
    },
    tier2: '斩击目标数 +3，落点留下相位裂隙持续切割',
    tier3: '斩击直接处决生命低于 35% 的敌人，处决后刷新一次闪现',
  },
  {
    id: 'bulletstorm',
    name: '弹幕风暴',
    en: 'BULLET STORM',
    tagline: '把子弹当水泼出去',
    active: '进入 5 秒风暴：射速 ×3、弹丸 +3、子弹无限贯穿',
    passive: '射速 +12%',
    color: '#38f8d4',
    icon: '⁂',
    resonant: ['攻击频率', '弹道', '弹射', '火力'],
    effectTypes: ['rate', 'projectile', 'ballistic'],
    recommendedWeapons: ['neon_repeater', 'kinetic_cannon'],
    pairing: {
      plasma_blade: '不推荐：大招强化弹道，而光剑没有普通弹道。',
      kinetic_cannon: '推荐：风暴期间霰弹数量暴涨，适合近距清屏。',
      neon_repeater: '推荐：高射速与弹幕风暴完全同向。',
      prism_lance: '可用：光矛能吃到充能，但风暴节奏偏向瞬间倾泻。',
    },
    tier2: '风暴持续 8 秒，期间子弹全部获得弹射',
    tier3: '风暴期间身周额外展开旋转弹幕环，边跑边刮',
  },
  {
    id: 'bloodpact',
    name: '血契领域',
    en: 'BLOOD PACT',
    tagline: '用血换命，越残血越强',
    active: '献祭 15% 当前生命，展开 6 秒血域，高频灼烧并按击杀回血',
    passive: '吸血 +6%，生命低于 40% 时伤害 +20%',
    color: '#e11d48',
    icon: '☩',
    resonant: ['续航', '近战', '领域', '环绕'],
    effectTypes: ['sustain', 'melee', 'aoe'],
    recommendedWeapons: ['plasma_blade', 'kinetic_cannon'],
    pairing: {
      plasma_blade: '推荐：剑斩吸血 + 血域续航，贴脸越打越稳。',
      kinetic_cannon: '推荐：贴脸爆发提供大量单次吸血。',
      neon_repeater: '可用：远程更安全，但血域范围难以覆盖敌人。',
      prism_lance: '可用：站桩光束正好待在血域里，但献祭后容错更低。',
    },
    tier2: '血域范围 +40% 并持续减速，回血效率翻倍',
    tier3: '血域期间免疫死亡（最低保留 1 血），吸血效果 ×2',
  },
  {
    id: 'chronofield',
    name: '超频时域',
    en: 'CHRONO FIELD',
    tagline: '世界慢下来，只有你在全速',
    active: '全场敌人减速 70% 持续 4 秒，自身移速与射速 +50%',
    passive: '移动速度 +8%，完美闪避窗口 +0.04s',
    color: '#8b5cf6',
    icon: '⧗',
    resonant: ['控制', '机动', '科技', '冻结'],
    effectTypes: ['control', 'mobility', 'tech'],
    recommendedWeapons: ['neon_repeater', 'prism_lance'],
    pairing: {
      plasma_blade: '可用：时域提供近战安全输出窗口。',
      kinetic_cannon: '可用：减速帮助所有弹丸贴脸命中。',
      neon_repeater: '推荐：减速、追踪、射速构成稳定控场循环。',
      prism_lance: '推荐：敌人被冻住，正好被光束长时间灼烧，站桩零风险。',
    },
    tier2: '时域持续 6 秒，被减速的敌人受到的伤害 +25%',
    tier3: '时域结束时引发时空回溯，回复期间所受伤害的 60%',
  },
];

export const CORE_MAP: Record<string, Core> = Object.fromEntries(CORES.map((c) => [c.id, c]));

export function coreTier(resonance: number): 1 | 2 | 3 {
  if (resonance >= RESONANCE_T3) return 3;
  if (resonance >= RESONANCE_T2) return 2;
  return 1;
}

/**
 * 协同度 · CORE × WEAPON SYNERGY
 *
 * 核心和武器不再只是文字建议，而是有实际机制差异的三档协同度：
 *  - synced   同频：大招充能 +35%，武器本命流派根节点出现率翻倍，本命流派技能额外 +8% 效果
 *  - neutral  中立：无加成无惩罚，可以正常玩
 *  - clashing 相斥：大招充能 -30%，但保留可玩性（不锁死），适合想挑战的老手
 *
 * 数据直接从每个核心的 recommendedWeapons 推导「同频」，
 * pairing 文案里以「不推荐」开头的推导「相斥」，其余为中立。
 */
export type SynergyLevel = 'synced' | 'neutral' | 'clashing';

export function coreWeaponSynergy(coreId: string, weaponId: string): SynergyLevel {
  const core = CORE_MAP[coreId];
  if (!core) return 'neutral';
  if (core.recommendedWeapons.includes(weaponId)) return 'synced';
  const note = core.pairing[weaponId] ?? '';
  if (note.startsWith('不推荐')) return 'clashing';
  return 'neutral';
}

export const SYNERGY_META: Record<SynergyLevel, { label: string; color: string; chargeMul: number; desc: string }> = {
  synced: { label: '同频', color: '#4ade80', chargeMul: 1.35, desc: '大招充能 +35% · 本命流派出现率翻倍 · 流派效果 +8%' },
  neutral: { label: '中立', color: '#94a3b8', chargeMul: 1.0, desc: '无额外加成，正常发挥' },
  clashing: { label: '相斥', color: '#fb7185', chargeMul: 0.7, desc: '大招充能 -30%，适合追求挑战的玩家' },
};
