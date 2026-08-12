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
];

export const RELIC_MAP: Record<string, Relic> = Object.fromEntries(
  RELICS.map((r) => [r.id, r]),
);
