import type { WeaponKind } from './weapons';

/** 模组分为三层：
 * - root: 根节点，解锁全新机制，每种只能拿一次
 * - deepen: 深化，只有拿了对应 root 之后才会出现在池子里
 * - universal: 通用模组，所有武器都能用，但数量精简
 */
export type UpgradeLayer = 'root' | 'deepen' | 'universal';
export type UpgradeTag =
  | 'melee' | 'shotgun' | 'rifle' | 'laser' | 'projectile' | 'ballistic'
  | 'rate' | 'aoe' | 'control' | 'mobility' | 'sustain'
  | 'tech' | 'crit' | 'execute';

export interface Upgrade {
  id: string;
  name: string;
  desc: string;
  icon: string;
  color: string;
  rarity: 'common' | 'rare' | 'epic';
  max: number;
  cat: 'attack' | 'defense' | 'mobility' | 'tech';
  weapons?: WeaponKind[];
  layer: UpgradeLayer;
  tags: UpgradeTag[];
  /** requires 内所有 id 都必须已解锁 */
  requires?: string[];
  synergy?: string;
  /** 属于哪个"路线"，用于同路线优先展示 */
  path?: string;
}

const u = (x: Omit<Upgrade, 'weapons'>): Upgrade => x;
const blade = (x: Omit<Upgrade, 'weapons'>): Upgrade => ({ ...x, weapons: ['melee'] });
const shot = (x: Omit<Upgrade, 'weapons'>): Upgrade => ({ ...x, weapons: ['shotgun'] });
const rifle = (x: Omit<Upgrade, 'weapons'>): Upgrade => ({ ...x, weapons: ['rifle'] });
const laser = (x: Omit<Upgrade, 'weapons'>): Upgrade => ({ ...x, weapons: ['laser'] });

export const UPGRADES: Upgrade[] = [
  // ========== 通用模组（精简到 6 个，每个都有独特机制）==========
  u({ id: 'hp', name: '生命核心', desc: '生命上限 +30 并立即回复', icon: 'HP', color: '#ff5f7e', rarity: 'common', max: 5, cat: 'defense', layer: 'universal', tags: ['sustain'] }),
  u({ id: 'speed', name: '迅捷之靴', desc: '移动速度 +12%', icon: 'SPD', color: '#facc15', rarity: 'common', max: 5, cat: 'mobility', layer: 'universal', tags: ['mobility'] }),
  u({ id: 'perfect', name: '时隙反射', desc: '完美闪避窗口 +0.08 秒，成功时爆发冲击波', icon: 'PARRY', color: '#a78bfa', rarity: 'epic', max: 1, cat: 'mobility', layer: 'universal', tags: ['mobility', 'control', 'tech'] }),
  u({ id: 'orbit', name: '环绕棱镜', desc: '获得 1 枚环绕光刃', icon: 'ORB', color: '#a3e635', rarity: 'epic', max: 3, cat: 'tech', layer: 'universal', tags: ['tech', 'aoe'] }),
  u({ id: 'overcharge', name: '超载电容', desc: '大招充能效率 +35%', icon: 'ULT', color: '#7ef9e0', rarity: 'rare', max: 2, cat: 'tech', layer: 'universal', tags: ['tech'] }),
  u({ id: 'timewarp', name: '时空扭曲', desc: '击杀时定住附近敌人 0.5 秒', icon: 'TIME', color: '#8b5cf6', rarity: 'rare', max: 1, cat: 'tech', layer: 'universal', tags: ['control', 'tech'] }),

  // ========== 近战路线：4 根节点 + 深化 ==========
  // 路线 A：连斩流（tempo path）
  blade({ id: 'path_tempo', name: '连斩节奏', desc: '解锁连斩流：挥砍频率 +25%，第 3 段重斩伤害 +40%', icon: 'TEMPO', color: '#5eead4', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['melee', 'rate'], path: 'tempo' }),
  blade({ id: 'tempo_deepen1', name: '狂舞', desc: '挥砍频率再 +20%，连击数达到 15 时挥砍伤害 +50%', icon: 'RAGE', color: '#5eead4', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['melee', 'rate'], requires: ['path_tempo'], path: 'tempo' }),
  blade({ id: 'tempo_deepen2', name: '风暴之刃', desc: '第 3 段重斩释放地面冲击波，范围 +50%', icon: 'SPIN', color: '#10b981', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['melee', 'aoe'], requires: ['path_tempo'], path: 'tempo' }),

  // 路线 B：格挡反击流（guard path）
  blade({ id: 'path_guard', name: '格挡精通', desc: '解锁格挡流：挥砍格挡子弹范围 +60%，反弹子弹伤害 +80%', icon: 'GUARD', color: '#a7f3d0', rarity: 'rare', max: 1, cat: 'defense', layer: 'root', tags: ['melee', 'control'], path: 'guard' }),
  blade({ id: 'guard_deepen1', name: '完美格挡', desc: '格挡时进入 0.15 秒短时停，反弹子弹改为追踪弹', icon: 'PERF', color: '#a7f3d0', rarity: 'epic', max: 1, cat: 'defense', layer: 'deepen', tags: ['melee', 'control', 'tech'], requires: ['path_guard'], path: 'guard' }),
  blade({ id: 'guard_deepen2', name: '荆棘反击', desc: '被格挡的子弹会分裂为 3 枚同色弹幕反弹', icon: 'THORN', color: '#a7f3d0', rarity: 'epic', max: 1, cat: 'defense', layer: 'deepen', tags: ['melee', 'aoe'], requires: ['path_guard'], path: 'guard' }),

  // 路线 C：吸血流（vampire path）
  blade({ id: 'path_vampire', name: '噬血锋刃', desc: '解锁吸血流：挥砍造成伤害的 10% 回血，暴击回血翻倍', icon: 'VAMP', color: '#f472b6', rarity: 'rare', max: 1, cat: 'defense', layer: 'root', tags: ['melee', 'sustain'], path: 'vampire' }),
  blade({ id: 'vampire_deepen1', name: '嗜血狂化', desc: '生命 <50% 时挥砍伤害 +40%，吸血率翻倍', icon: 'BLOOD', color: '#e11d48', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['melee', 'sustain'], requires: ['path_vampire'], path: 'vampire' }),
  blade({ id: 'vampire_deepen2', name: '血月', desc: '每次击杀回复 8% 最大生命', icon: 'MOON', color: '#e11d48', rarity: 'epic', max: 1, cat: 'defense', layer: 'deepen', tags: ['melee', 'sustain'], requires: ['path_vampire'], path: 'vampire' }),

  // 路线 D2：多重挥砍流（strike path）—— 直接增加每次攻击的挥砍次数
  blade({ id: 'path_multistrike', name: '双重斩击', desc: '解锁多重斩：每次攻击追加 1 次挥砍（伤害 65%）', icon: 'x2', color: '#2dd4bf', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['melee', 'rate'], path: 'strike' }),
  blade({ id: 'strike_deepen1', name: '三重斩击', desc: '追加挥砍 +1，追加挥砍伤害提升至 85%', icon: 'x3', color: '#2dd4bf', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['melee', 'rate'], requires: ['path_multistrike'], path: 'strike' }),
  blade({ id: 'strike_deepen2', name: '万华镜', desc: '追加挥砍 +1，每次追加挥砍角度错开形成全向切割', icon: 'x4', color: '#2dd4bf', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['melee', 'aoe'], requires: ['path_multistrike'], path: 'strike' }),

  // 路线 D：冲刺斩流（dash path）
  blade({ id: 'path_dash', name: '相位斩击', desc: '解锁冲刺流：冲刺穿过敌人造成 120% 剑斩伤害，冲刺 CD -30%', icon: 'DASH', color: '#5eead4', rarity: 'rare', max: 1, cat: 'mobility', layer: 'root', tags: ['melee', 'mobility'], path: 'dash' }),
  blade({ id: 'dash_deepen1', name: '疾影残刃', desc: '冲刺留下持续 1 秒的剑气路径，触碰造成伤害', icon: 'BLADE', color: '#5eead4', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['melee', 'aoe'], requires: ['path_dash'], path: 'dash' }),
  blade({ id: 'dash_deepen2', name: '连环冲刺', desc: '冲刺命中敌人时立即刷新冲刺 CD，最多 3 次', icon: 'CHAIN', color: '#5eead4', rarity: 'epic', max: 1, cat: 'mobility', layer: 'deepen', tags: ['melee', 'mobility'], requires: ['path_dash'], path: 'dash' }),

  // ========== 霰弹路线：4 根节点 + 深化 ==========
  // 路线 A：弹幕流（barrage path）
  shot({ id: 'path_barrage', name: '弹幕霰射', desc: '解锁弹幕流：每次霰射 +3 枚弹丸，散布 -15%', icon: '+3', color: '#fb923c', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['shotgun', 'ballistic', 'aoe'], path: 'barrage' }),
  shot({ id: 'barrage_deepen1', name: '弹链霰射', desc: '弹丸命中后跳跃到附近敌人（1 次）', icon: 'ARC', color: '#fb923c', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['shotgun', 'projectile'], requires: ['path_barrage'], path: 'barrage' }),
  shot({ id: 'barrage_deepen2', name: '爆裂弹丸', desc: '弹丸命中后爆炸，范围伤害', icon: 'BOOM', color: '#fb923c', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['shotgun', 'aoe'], requires: ['path_barrage'], path: 'barrage' }),

  // 路线 B：贴脸流（pointblank path）
  shot({ id: 'path_pointblank', name: '贴脸爆破', desc: '解锁贴脸流：距离 <80 时暴击且伤害 +80%', icon: 'PB', color: '#f97316', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['shotgun', 'crit'], path: 'pointblank' }),
  shot({ id: 'pointblank_deepen1', name: '破门震波', desc: '贴脸暴击时产生震波击退所有敌人 200 距离', icon: 'WAVE', color: '#f97316', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['shotgun', 'aoe', 'control'], requires: ['path_pointblank'], path: 'pointblank' }),
  shot({ id: 'pointblank_deepen2', name: '嗜血喷射', desc: '贴脸暴击时回复造成伤害的 15%', icon: 'VAMP', color: '#f97316', rarity: 'epic', max: 1, cat: 'defense', layer: 'deepen', tags: ['shotgun', 'sustain'], requires: ['path_pointblank'], path: 'pointblank' }),

  // 路线 C：独头弹流（slug path）
  shot({ id: 'path_slug', name: '动能独头', desc: '解锁独头弹：每次霰射额外发射 1 枚重型穿透独头弹', icon: 'SLUG', color: '#fed7aa', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['shotgun', 'ballistic', 'execute'], path: 'slug' }),
  shot({ id: 'slug_deepen1', name: '穿甲独头', desc: '独头弹伤害 +50%，无限穿透', icon: 'PEN', color: '#fed7aa', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['shotgun', 'projectile'], requires: ['path_slug'], path: 'slug' }),
  shot({ id: 'slug_deepen2', name: '爆裂独头', desc: '独头弹命中后爆炸，范围伤害', icon: 'BOOM', color: '#fed7aa', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['shotgun', 'aoe'], requires: ['path_slug'], path: 'slug' }),

  // 路线 D：泵动流（pump path）—— 攻速与连射维度
  shot({ id: 'path_pump', name: '液压泵组', desc: '解锁泵动流：装填速度 +35%', icon: 'PUMP', color: '#fdba74', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['shotgun', 'rate'], path: 'pump' }),
  shot({ id: 'pump_deepen1', name: '双管连发', desc: '每次开火连续射出 2 轮弹丸（第 2 轮伤害 70%）', icon: 'x2', color: '#fdba74', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['shotgun', 'rate', 'ballistic'], requires: ['path_pump'], path: 'pump' }),
  shot({ id: 'pump_deepen2', name: '过载泵机', desc: '装填速度再 +30%，后坐力转化为 15% 移速', icon: 'OVR', color: '#fdba74', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['shotgun', 'rate', 'mobility'], requires: ['path_pump'], path: 'pump' }),

  // ========== 激光路线：4 根节点 + 深化 ==========
  // 路线 A：分光流（prism path）—— 多道光束
  laser({ id: 'path_prism', name: '棱镜分光', desc: '解锁分光流：光束分裂为 2 道，单道伤害 75%', icon: 'PRSM', color: '#a78bfa', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['laser', 'aoe'], path: 'prism' }),
  laser({ id: 'prism_deepen1', name: '三棱折射', desc: '光束 +1 道，扇形张角扩大', icon: 'x3', color: '#a78bfa', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['laser', 'aoe'], requires: ['path_prism'], path: 'prism' }),
  laser({ id: 'prism_deepen2', name: '全向棱镜', desc: '光束 +2 道，单道伤害回升至 95%', icon: 'x5', color: '#a78bfa', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['laser', 'aoe'], requires: ['path_prism'], path: 'prism' }),

  // 路线 B：持续流（sustain path）—— 光束时长
  laser({ id: 'path_sustain', name: '持续过载', desc: '解锁持续流：光束持续时间 +80%，后摇 -25%', icon: 'SUS', color: '#c4b5fd', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['laser', 'rate'], path: 'sustain' }),
  laser({ id: 'sustain_deepen1', name: '无限循环', desc: '光束时长再 +60%，光束期间移速惩罚减半', icon: 'INF', color: '#c4b5fd', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['laser', 'mobility'], requires: ['path_sustain'], path: 'sustain' }),
  laser({ id: 'sustain_deepen2', name: '热能回收', desc: '光束结束时按命中次数回复生命与大招充能', icon: 'RECY', color: '#c4b5fd', rarity: 'epic', max: 1, cat: 'defense', layer: 'deepen', tags: ['laser', 'sustain'], requires: ['path_sustain'], path: 'sustain' }),

  // 路线 C：灼烧流（focus path）—— 同目标叠伤
  laser({ id: 'path_focus', name: '聚焦灼烧', desc: '解锁灼烧流：光束持续照射同一目标时伤害每 0.2 秒 +12%（上限 +120%）', icon: 'FOCU', color: '#f0abfc', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['laser', 'execute'], path: 'focus' }),
  laser({ id: 'focus_deepen1', name: '熔穿协议', desc: '灼烧上限提升至 +220%，达到满层时附加破甲', icon: 'MELT', color: '#f0abfc', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['laser', 'execute'], requires: ['path_focus'], path: 'focus' }),
  laser({ id: 'focus_deepen2', name: '余烬引爆', desc: '满层灼烧的敌人死亡时引发大范围爆炸', icon: 'DET', color: '#f0abfc', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['laser', 'aoe'], requires: ['path_focus'], path: 'focus' }),

  // 路线 D：高频流（tick path）—— 伤害判定频率
  laser({ id: 'path_tick', name: '高频脉冲', desc: '解锁高频流：光束伤害判定频率 +70%', icon: 'TICK', color: '#67e8f9', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['laser', 'rate'], path: 'tick' }),
  laser({ id: 'tick_deepen1', name: '谐振脉冲', desc: '判定频率再 +50%，每次判定有 12% 概率暴击', icon: 'RES', color: '#67e8f9', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['laser', 'crit'], requires: ['path_tick'], path: 'tick' }),
  laser({ id: 'tick_deepen2', name: '相位切割', desc: '光束获得穿透，可同时切割一条直线上的所有敌人', icon: 'PEN', color: '#67e8f9', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['laser', 'projectile'], requires: ['path_tick'], path: 'tick' }),

  // ========== 步枪路线：4 根节点 + 深化 ==========
  // 路线 A：追踪流（guided path）
  rifle({ id: 'path_guided', name: '制导核心', desc: '解锁追踪流：子弹在飞行前段自动修正弹道，但制导燃料耗尽后转为直线（追踪弹伤害 -12%）', icon: 'AIM', color: '#f0abfc', rarity: 'rare', max: 1, cat: 'tech', layer: 'root', tags: ['rifle', 'projectile', 'control'], path: 'guided' }),
  rifle({ id: 'guided_deepen1', name: '猎杀号令', desc: '击杀敌人时生成 1 枚追猎弹，追猎弹制导时间翻倍', icon: 'SEEK', color: '#f0abfc', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['rifle', 'projectile'], requires: ['path_guided'], path: 'guided' }),
  rifle({ id: 'guided_deepen2', name: '智能弹药', desc: '制导燃料 +80%，转向速度 +40%，抵消追踪弹伤害惩罚', icon: 'BOOST', color: '#f0abfc', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['rifle', 'projectile'], requires: ['path_guided'], path: 'guided' }),

  // 路线 B：连锁流（chain path）
  rifle({ id: 'path_chain', name: '连锁闪电', desc: '解锁连锁流：命中后电弧跳跃 2 次', icon: 'ARC', color: '#67e8f9', rarity: 'rare', max: 1, cat: 'tech', layer: 'root', tags: ['rifle', 'projectile', 'control'], path: 'chain' }),
  rifle({ id: 'chain_deepen1', name: '雷霆放大', desc: '连锁跳跃 +2 次，衰减 -50%', icon: 'ARC+', color: '#22d3ee', rarity: 'epic', max: 1, cat: 'tech', layer: 'deepen', tags: ['rifle', 'control'], requires: ['path_chain'], path: 'chain' }),
  rifle({ id: 'chain_deepen2', name: '雷暴领域', desc: '连锁跳跃时命中敌人减速 40% 持续 1 秒', icon: 'STORM', color: '#22d3ee', rarity: 'epic', max: 1, cat: 'tech', layer: 'deepen', tags: ['rifle', 'control'], requires: ['path_chain'], path: 'chain' }),

  // 路线 C：弹射流（ricochet path）
  rifle({ id: 'path_ricochet', name: '弹射矩阵', desc: '解锁弹射流：子弹碰壁弹射 2 次，伤害 +15%', icon: 'RICO', color: '#93c5fd', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['rifle', 'ballistic'], path: 'ricochet' }),
  rifle({ id: 'ricochet_deepen1', name: '穿甲弹射', desc: '弹射弹追加穿透，最多穿 3 名敌人', icon: 'PEN', color: '#93c5fd', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['rifle', 'projectile'], requires: ['path_ricochet'], path: 'ricochet' }),
  rifle({ id: 'ricochet_deepen2', name: '共振弹射', desc: '弹射次数 +2，每次弹射后伤害 +10%', icon: 'AMP', color: '#93c5fd', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['rifle', 'ballistic'], requires: ['path_ricochet'], path: 'ricochet' }),

  // 路线 D：射速流（rate path）
  rifle({ id: 'path_rate', name: '极速枪机', desc: '解锁射速流：射速 +30%，弹丸速度 +20%', icon: 'RATE', color: '#67e8f9', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['rifle', 'rate', 'projectile'], path: 'rate' }),
  rifle({ id: 'rate_deepen1', name: '超频射击', desc: '射速再 +25%，连续命中同一敌人时伤害递增 +10%', icon: 'AMP', color: '#67e8f9', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['rifle', 'rate'], requires: ['path_rate'], path: 'rate' }),
  rifle({ id: 'rate_deepen2', name: '连射爆发', desc: '每 3 次射击的第 3 发触发暴击', icon: 'CRIT', color: '#67e8f9', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['rifle', 'crit'], requires: ['path_rate'], path: 'rate' }),

  // ========== 无限成长兜底 ==========
  u({ id: 'veteran', name: '深渊老兵', desc: '全伤害 +12%，攻击频率 +6%，最大生命 +8', icon: 'MAX', color: '#ffd166', rarity: 'epic', max: 999, cat: 'attack', layer: 'universal', tags: ['tech'] }),
];

export const UPGRADE_MAP: Record<string, Upgrade> = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

/** 按路线分组，用于 UI 显示 */
export function getUpgradesByPath(path: string): Upgrade[] {
  return UPGRADES.filter((u) => u.path === path);
}
