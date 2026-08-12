export type WeaponKind = 'melee' | 'shotgun' | 'rifle' | 'laser';

export interface Weapon {
  id: string;
  name: string;
  desc: string;
  styleDesc: string;
  icon: string;
  color: string;
  baseDmg: number;
  fireRate: number;
  dashCd: number;
  dashDist: number;
  nativeDashDmg: boolean;
  kind: WeaponKind;
  /** 攻击距离，决定自动开火判定与流派定位 */
  range: number;
  /** 玩家能立刻读懂的三条核心特性 */
  traits: string[];
}

export const WEAPONS: Weapon[] = [
  {
    id: 'plasma_blade',
    name: '「斩星」光能大剑',
    desc: '三段连斩，扇形横扫。挥砍会主动格挡子弹、引爆机关，是唯一能把防守转化为进攻的武器。',
    styleDesc: '近战 · 三段连斩 · 格挡反击',
    icon: '⚔️',
    color: '#34d399',
    baseDmg: 34,
    fireRate: 2.2,
    dashCd: 0.8,
    dashDist: 135,
    nativeDashDmg: true,
    kind: 'melee',
    range: 118,
    traits: ['挥砍可格挡并反弹子弹', '冲刺自带穿透伤害', '扇形范围命中多目标'],
  },
  {
    id: 'kinetic_cannon',
    name: '「重爆」突击霰弹',
    desc: '一次泼出整片弹丸。贴脸必暴击，后坐力可以当位移用，是压制型近身炮台。',
    styleDesc: '中近程 · 散射压制 · 贴脸爆发',
    icon: '💥',
    color: '#fb923c',
    baseDmg: 13,
    fireRate: 1.85,
    dashCd: 1.1,
    dashDist: 170,
    nativeDashDmg: false,
    kind: 'shotgun',
    range: 430,
    traits: ['贴脸距离必定暴击', '弹丸数量可堆叠成弹幕', '强击退，能推开包围'],
  },
  {
    id: 'neon_repeater',
    name: '「极光」自动步枪',
    desc: '高射速远程点名。弹道可以改造成追踪、弹射或连锁，靠机动拉扯换取安全输出。',
    styleDesc: '远程 · 极速倾泻 · 风筝拉扯',
    icon: '🔫',
    color: '#38bdf8',
    baseDmg: 10,
    fireRate: 4.8,
    dashCd: 1.3,
    dashDist: 190,
    nativeDashDmg: false,
    kind: 'rifle',
    range: 720,
    traits: ['射程最远，安全距离输出', '弹道可深度改造', '射速流可叠出爆发窗口'],
  },
  {
    id: 'prism_lance',
    name: '「棱镜」聚能光矛',
    desc: '蓄力后释放持续光束进行扫射。输出期间移速大幅下降且有明显后摇，属于站桩型高风险高回报武器。',
    styleDesc: '中距离 · 持续光束 · 站桩输出',
    icon: '🔆',
    color: '#a78bfa',
    baseDmg: 7, // per damage tick
    fireRate: 0.85, // beam cycles per second (charge + fire + recovery)
    dashCd: 1.25,
    dashDist: 175,
    nativeDashDmg: false,
    kind: 'laser',
    range: 460,
    traits: ['持续光束，高频伤害判定', '光束期间移速 -55%，有后摇', '可分裂多道光束覆盖战场'],
  },
];

export const WEAPON_MAP: Record<string, Weapon> = Object.fromEntries(
  WEAPONS.map((w) => [w.id, w]),
);
