/**
 * 元素附魔系统 · ENCHANT SYSTEM
 *
 * 设计理念（第一性原理）：
 *  附魔是跨武器的「效果标签」，不是武器专属技能。
 *  每种附魔在每种武器上有完全不同的表现形式，但底层效果一致。
 *  玩家给武器附魔就像施法——同一种魔法，在不同载体上表现不同。
 *
 * 例如：
 *  霜冰 — 命中冻结敌人
 *    近战：挥砍冰冻敌人
 *    霰弹：弹丸冰冻
 *    步枪：子弹冰冻
 *    激光：光束持续冰冻
 *
 *  弹幕 — 增加攻击次数/频率
 *    近战：八刀流（疯狂挥舞）
 *    霰弹：弹丸数量翻倍
 *    步枪：连发多弹
 *    激光：分裂多道光束
 */

export type EnchantId =
  | 'frost'      // 霜冰
  | 'magma'      // 熔岩
  | 'storm'      // 疾风
  | 'nature'     // 木灵
  | 'shadow'     // 暗影
  | 'thunder'    // 雷霆
  | 'barrage';   // 弹幕

export interface Enchant {
  id: EnchantId;
  name: string;
  icon: string;
  color: string;
  desc: string;
  /** 每种武器的具体表现 */
  weaponDesc: Record<string, string>;
  /** 能共鸣哪些核心 */
  tags: string[];
  max: number;
}

export const ENCHANTS: Enchant[] = [
  {
    id: 'frost',
    name: '霜冰',
    icon: '❄',
    color: '#7dd3fc',
    desc: '命中冻结敌人 0.6 秒，期间无法移动且受到额外伤害',
    weaponDesc: {
      melee: '每次挥砍冰冻刀轨覆盖的所有敌人',
      shotgun: '弹丸命中冻结敌人，多枚弹丸可叠加冰冻时间',
      rifle: '子弹命中冻结敌人，穿透弹可冻一条直线',
      laser: '光束持续冻结被照射的敌人，形成冰柱',
    },
    tags: ['control', 'tech'],
    max: 3,
  },
  {
    id: 'magma',
    name: '熔岩',
    icon: '🌋',
    color: '#fb923c',
    desc: '命中在地面留下持续 2 秒的灼烧地带，踩在上面的敌人持续受到伤害',
    weaponDesc: {
      melee: '挥砍在落点留下熔岩地带',
      shotgun: '弹丸命中位置产生小型岩浆溅射',
      rifle: '子弹命中点燃敌人，持续灼烧 3 秒',
      laser: '光束变成熔岩光束，经过的区域留下灼烧',
    },
    tags: ['aoe', 'tech'],
    max: 3,
  },
  {
    id: 'storm',
    name: '疾风',
    icon: '🌀',
    color: '#67e8f9',
    desc: '命中敌人时自身获得 1.5 秒移速增益，可叠加',
    weaponDesc: {
      melee: '每次挥砍命中叠加移速，连斩越打越快',
      shotgun: '每枚命中的弹丸都叠加移速',
      rifle: '持续命中保持高速，停火则衰减',
      laser: '光束照射期间持续加速，站桩也能跑',
    },
    tags: ['mobility', 'rate'],
    max: 3,
  },
  {
    id: 'nature',
    name: '木灵',
    icon: '🌿',
    color: '#4ade80',
    desc: '命中敌人时回复 3 点生命，击杀时额外回复 8 点',
    weaponDesc: {
      melee: '挥砍命中回血，贴脸续航',
      shotgun: '弹丸命中回血，多枚弹丸同时回血',
      rifle: '子弹命中回血，远程续航',
      laser: '光束持续命中持续回血',
    },
    tags: ['sustain', 'melee'],
    max: 3,
  },
  {
    id: 'shadow',
    name: '暗影',
    icon: '🌑',
    color: '#a78bfa',
    desc: '命中敌人在其位置留下暗影旋涡 2 秒，持续吸引并伤害周围敌人',
    weaponDesc: {
      melee: '挥砍留下弧形暗影斩痕',
      shotgun: '弹丸命中留下暗影点',
      rifle: '子弹命中留下暗影追猎场',
      laser: '光束经过区域变成暗影切割场',
    },
    tags: ['aoe', 'control'],
    max: 3,
  },
  {
    id: 'thunder',
    name: '雷霆',
    icon: '⚡',
    color: '#facc15',
    desc: '命中时有概率引发连锁闪电跳向附近敌人',
    weaponDesc: {
      melee: '挥砍命中概率触发雷弧，在敌群间跳跃',
      shotgun: '弹丸命中概率引雷，近距离齐射雷网密布',
      rifle: '子弹命中概率引雷，远程点名连带旁人',
      laser: '光束照射持续概率引雷，锁定即是雷场',
    },
    tags: ['tech', 'control'],
    max: 3,
  },
  {
    id: 'barrage',
    name: '弹幕',
    icon: '✦',
    color: '#fcd34d',
    desc: '增加攻击次数/频率。近战变八刀流，远程变弹幕暴风，激光分裂多道',
    weaponDesc: {
      melee: '挥砍次数 +2，疯狂连斩',
      shotgun: '弹丸数量 +50%',
      rifle: '每次射击 +2 发弹丸',
      laser: '光束 +1 道，并延长持续时间',
    },
    tags: ['rate', 'projectile', 'ballistic'],
    max: 3,
  },
];

export const ENCHANT_MAP: Record<string, Enchant> = Object.fromEntries(
  ENCHANTS.map((e) => [e.id, e]),
);
