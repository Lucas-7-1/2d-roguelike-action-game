export interface Relic {
  id: string;
  name: string;
  desc: string;
  icon: string;
  color: string;
  rarity: 'rare' | 'legendary';
}

export const RELICS: Relic[] = [
  {
    id: 'blood_crystal',
    name: '狂暴赤晶',
    desc: '生命低于 30% 时，攻击力与射速提高 60%',
    icon: '💎',
    color: '#ff2e63',
    rarity: 'legendary',
  },
  {
    id: 'nanite_shield',
    name: '纳米折光仪',
    desc: '每过 12 秒获得一层抵挡一次任意伤害的无敌护盾',
    icon: '🛡️',
    color: '#38f8d4',
    rarity: 'legendary',
  },
  {
    id: 'gold_magnet',
    name: '贪婪金核',
    desc: '掉落金币翻倍，且金币会自动飞向角色',
    icon: '🪙',
    color: '#ffd166',
    rarity: 'rare',
  },
  {
    id: 'overload_core',
    name: '超载谐振器',
    desc: '释放大招后，全技能冷却立即刷新，且 4 秒内伤害 +50%',
    icon: '⚡',
    color: '#c084fc',
    rarity: 'legendary',
  },
  {
    id: 'ghost_boots',
    name: '虚空踏云靴',
    desc: '冲刺额外增加 1 次充能，且冲刺过程中完全忽略碰撞',
    icon: '🥾',
    color: '#60a5fa',
    rarity: 'rare',
  },
  {
    id: 'chain_reactor',
    name: '殉爆催化剂',
    desc: '所有击杀爆炸和弹射伤害范围扩大 80%',
    icon: '💥',
    color: '#fb923c',
    rarity: 'rare',
  },
  {
    id: 'executioner_axe',
    name: '断头台要塞',
    desc: '精英怪与首领受到的处决伤害提高 100%',
    icon: '🪓',
    color: '#f43f5e',
    rarity: 'legendary',
  },
  {
    id: 'mirror_shard',
    name: '棱镜残片',
    desc: '受到伤害时，向最近的敌人反弹所受伤害的 150%（每 0.5 秒最多一次）',
    icon: '🪞',
    color: '#93c5fd',
    rarity: 'rare',
  },
  {
    id: 'lucky_die',
    name: '幸运骰核',
    desc: '每一波的第一次重抽免费',
    icon: '🎲',
    color: '#a3e635',
    rarity: 'rare',
  },
  {
    id: 'prism_heart',
    name: '棱镜之心',
    desc: '弹丸碰壁后反弹 1 次，保留全部伤害',
    icon: '💎',
    color: '#a78bfa',
    rarity: 'legendary',
  },
  {
    id: 'void_anchor',
    name: '虚空锚点',
    desc: '冲刺终点留下减速力场，持续 1 秒，范围内敌人减速 50%',
    icon: '⚓',
    color: '#6366f1',
    rarity: 'rare',
  },
  {
    id: 'time_crystal',
    name: '时间结晶',
    desc: '完美闪避后获得 2 秒 +40% 移速加速',
    icon: '⏳',
    color: '#8b5cf6',
    rarity: 'rare',
  },
  {
    id: 'echo_mag',
    name: '回声弹匣',
    desc: '每第 5 次攻击自动释放一次核心技脉冲（伤害 50%）',
    icon: '📢',
    color: '#f97316',
    rarity: 'legendary',
  },
  {
    id: 'blood_rune',
    name: '嗜血符文',
    desc: '击杀时 15% 概率获得 5 秒 +25% 攻击力',
    icon: '🩸',
    color: '#ef4444',
    rarity: 'rare',
  },
  {
    id: 'quantum_link',
    name: '量子纠缠',
    desc: '环绕光刃命中时 20% 概率标记敌人，被标记者受到 +30% 伤害',
    icon: '⚛',
    color: '#06b6d4',
    rarity: 'legendary',
  },
  {
    id: 'gravity_lens',
    name: '引力透镜',
    desc: '吸血回复的 20% 转化为临时护盾（上限 30）',
    icon: '🔮',
    color: '#14b8a6',
    rarity: 'rare',
  },
  {
    id: 'overclock_chip',
    name: '超频芯片',
    desc: '核心技充能速度随连击数增长：每 10 连击 +5%（上限 +50%）',
    icon: '⚡',
    color: '#eab308',
    rarity: 'rare',
  },
  {
    id: 'dark_engine',
    name: '暗物质引擎',
    desc: '冲刺距离 +40%，冲刺穿过的敌人减速 50% 持续 1 秒',
    icon: '🌀',
    color: '#7c3aed',
    rarity: 'legendary',
  },
  {
    id: 'resonance_loop',
    name: '共振回路',
    desc: '获得天赋点时，随机一个已有升级效果 +10%',
    icon: '🔄',
    color: '#f59e0b',
    rarity: 'rare',
  },
];

export const RELIC_MAP: Record<string, Relic> = Object.fromEntries(
  RELICS.map((r) => [r.id, r]),
);
