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
  u({ id: 'hp', name: '生命核心', desc: '生命上限 +30，并立即回复 30 生命', icon: '❤', color: '#ff5f7e', rarity: 'common', max: 5, cat: 'defense', layer: 'universal', tags: ['sustain'] }),
  u({ id: 'speed', name: '迅捷之靴', desc: '移动速度 +12%', icon: '💨', color: '#facc15', rarity: 'common', max: 5, cat: 'mobility', layer: 'universal', tags: ['mobility'] }),
  u({ id: 'perfect', name: '时隙反射', desc: '完美闪避窗口 +0.06 秒（受冲刺时长限制），基础充能奖励 +15 个百分点；成功时爆发冲击波', icon: '🔰', color: '#a78bfa', rarity: 'epic', max: 1, cat: 'mobility', layer: 'universal', tags: ['mobility', 'control', 'tech'] }),
  u({ id: 'orbit', name: '环绕棱镜', desc: '获得 1 枚环绕光刃', icon: '🔮', color: '#a3e635', rarity: 'epic', max: 3, cat: 'tech', layer: 'universal', tags: ['tech', 'aoe'] }),
  u({ id: 'overcharge', name: '超载电容', desc: '被动与击杀大招充能加成 +30 个百分点', icon: '⚡', color: '#7ef9e0', rarity: 'rare', max: 2, cat: 'tech', layer: 'universal', tags: ['tech'] }),
  u({ id: 'timewarp', name: '时空扭曲', desc: '击杀时定住被击杀目标附近的敌人 0.45 秒', icon: '⏳', color: '#8b5cf6', rarity: 'rare', max: 1, cat: 'tech', layer: 'universal', tags: ['control', 'tech'] }),
  u({ id: 'aura', name: '灼热光环', desc: '获得灼热光环，每 0.25 秒灼烧范围内敌人（可叠加范围与伤害）', icon: '🔥', color: '#fb7185', rarity: 'rare', max: 3, cat: 'tech', layer: 'universal', tags: ['aoe', 'tech'] }),

  // ========== 近战路线：4 根节点 + 深化 ==========
  // 路线 A：连斩流（tempo path）
  blade({ id: 'path_tempo', name: '连斩节奏', desc: '解锁连斩流：挥砍频率基础增幅 +25%，第 3 段重斩伤害 +40% 并释放冲击波', icon: '⚔', color: '#5eead4', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['melee', 'rate'], path: 'tempo' }),
  blade({ id: 'tempo_deepen1', name: '狂舞', desc: '挥砍频率基础增幅 +20%，连击数 ≥15 时主挥砍伤害 +50%，近战吸血率 +2 个百分点', icon: '💢', color: '#5eead4', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['melee', 'rate'], requires: ['path_tempo'], path: 'tempo' }),
  blade({ id: 'tempo_deepen2', name: '风暴之刃', desc: '挥砍半径 +35%，同时扩大第 3 段重斩的冲击波范围', icon: '🌀', color: '#10b981', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['melee', 'aoe'], requires: ['path_tempo'], path: 'tempo' }),

  // 路线 B：格挡反击流（guard path）
  blade({ id: 'path_guard', name: '格挡精通', desc: '普通挥砍与格挡扇形张角 +60%，反弹子弹伤害系数 +80%', icon: '🛡', color: '#a7f3d0', rarity: 'rare', max: 1, cat: 'defense', layer: 'root', tags: ['melee', 'control'], path: 'guard' }),
  blade({ id: 'guard_deepen1', name: '完美格挡', desc: '普通挥砍与格挡张角设为约 246°；格挡时短暂慢动作与顿帧，并提高完美闪避收益', icon: '🔷', color: '#a7f3d0', rarity: 'epic', max: 1, cat: 'defense', layer: 'deepen', tags: ['melee', 'control', 'tech'], requires: ['path_guard'], path: 'guard' }),
  blade({ id: 'guard_deepen2', name: '荆棘反击', desc: '每枚被格挡的子弹分裂为 3 枚反弹弹，普通挥砍与格挡张角设为约 272°', icon: '🌵', color: '#a7f3d0', rarity: 'epic', max: 1, cat: 'defense', layer: 'deepen', tags: ['melee', 'aoe'], requires: ['path_guard'], path: 'guard' }),

  // 路线 C：吸血流（vampire path）
  blade({ id: 'path_vampire', name: '噬血锋刃', desc: '持近战武器时吸血率 +10 个百分点（单次总吸血上限为最大生命的 5%）', icon: '🩸', color: '#f472b6', rarity: 'rare', max: 1, cat: 'defense', layer: 'root', tags: ['melee', 'sustain'], path: 'vampire' }),
  blade({ id: 'vampire_deepen1', name: '嗜血狂化', desc: '近战吸血率 +6 个百分点；生命 <50% 时主挥砍伤害 +40%、近战吸血率翻倍（仍受单次上限限制）', icon: '💉', color: '#e11d48', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['melee', 'sustain'], requires: ['path_vampire'], path: 'vampire' }),
  blade({ id: 'vampire_deepen2', name: '血月', desc: '近战吸血率 +4 个百分点；每次击杀回复最大生命的 8%', icon: '🌙', color: '#e11d48', rarity: 'epic', max: 1, cat: 'defense', layer: 'deepen', tags: ['melee', 'sustain'], requires: ['path_vampire'], path: 'vampire' }),

  // 路线 D2：多重挥砍流（strike path）—— 直接增加每次攻击的挥砍次数
  blade({ id: 'path_multistrike', name: '双重斩击', desc: '解锁多重斩：每次攻击追加 1 次挥砍（伤害 65%）', icon: '✕2', color: '#2dd4bf', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['melee', 'rate'], path: 'strike' }),
  blade({ id: 'strike_deepen1', name: '三重斩击', desc: '追加挥砍 +1，追加挥砍伤害提升至 85%', icon: '✕3', color: '#2dd4bf', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['melee', 'rate'], requires: ['path_multistrike'], path: 'strike' }),
  blade({ id: 'strike_deepen2', name: '万华镜', desc: '追加挥砍 +1，每次追加挥砍角度错开形成全向切割', icon: '✕4', color: '#2dd4bf', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['melee', 'aoe'], requires: ['path_multistrike'], path: 'strike' }),

  // 路线 D：冲刺斩流（dash path）
  blade({ id: 'path_dash', name: '相位斩击', desc: '冲刺斩基础伤害 +36，冲刺冷却 -30%', icon: '💫', color: '#5eead4', rarity: 'rare', max: 1, cat: 'mobility', layer: 'root', tags: ['melee', 'mobility'], path: 'dash' }),
  blade({ id: 'dash_deepen1', name: '疾影残刃', desc: '冲刺途中留下持续 0.8 秒的伤害区域；冲刺斩基础伤害 +18，挥砍半径 +10%', icon: '⚔', color: '#5eead4', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['melee', 'aoe'], requires: ['path_dash'], path: 'dash' }),
  blade({ id: 'dash_deepen2', name: '连环冲刺', desc: '冲刺斩基础伤害 +18，冷却再 -20%；冲刺命中刷新当前冷却，连锁最多 3 次，1.4 秒未触发后重置', icon: '⛓', color: '#5eead4', rarity: 'epic', max: 1, cat: 'mobility', layer: 'deepen', tags: ['melee', 'mobility'], requires: ['path_dash'], path: 'dash' }),

  // ========== 霰弹路线：4 根节点 + 深化 ==========
  // 路线 A：弹幕流（barrage path）
  shot({ id: 'path_barrage', name: '弹幕霰射', desc: '解锁弹幕流：每次霰射 +3 枚弹丸，散布 -15%', icon: '➕', color: '#fb923c', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['shotgun', 'ballistic', 'aoe'], path: 'barrage' }),
  shot({ id: 'barrage_deepen1', name: '弹链霰射', desc: '弹丸命中后触发连锁电弧，基础跳跃 1 次', icon: '↯', color: '#fb923c', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['shotgun', 'projectile'], requires: ['path_barrage'], path: 'barrage' }),
  shot({ id: 'barrage_deepen2', name: '爆裂弹丸', desc: '弹丸命中后溅射周围敌人，并获得贴脸击退；伤害基础增幅 +10%', icon: '💥', color: '#fb923c', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['shotgun', 'aoe'], requires: ['path_barrage'], path: 'barrage' }),

  // 路线 B：贴脸流（pointblank path）
  shot({ id: 'path_pointblank', name: '贴脸爆破', desc: '贴脸判定距离由 65 提至 80，范围内伤害倍率由 1.5 提至 1.8，并视为暴击', icon: '🎯', color: '#f97316', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['shotgun', 'crit'], path: 'pointblank' }),
  shot({ id: 'pointblank_deepen1', name: '破门震波', desc: '贴脸命中时震退目标周围 70 范围内的其他敌人', icon: '〰', color: '#f97316', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['shotgun', 'aoe', 'control'], requires: ['path_pointblank'], path: 'pointblank' }),
  shot({ id: 'pointblank_deepen2', name: '嗜血喷射', desc: '霰弹暴击吸血率 +15 个百分点，不限距离（单次总吸血上限为最大生命的 5%）', icon: '🩸', color: '#f97316', rarity: 'epic', max: 1, cat: 'defense', layer: 'deepen', tags: ['shotgun', 'sustain'], requires: ['path_pointblank'], path: 'pointblank' }),

  // 路线 C：独头弹流（slug path）
  shot({ id: 'path_slug', name: '动能独头', desc: '解锁独头弹：每次霰射额外发射 1 枚重型穿透独头弹', icon: '🔩', color: '#fed7aa', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['shotgun', 'ballistic', 'execute'], path: 'slug' }),
  shot({ id: 'slug_deepen1', name: '穿甲独头', desc: '独头弹伤害系数 +50%，穿透上限提升至 99 次', icon: '🗡', color: '#fed7aa', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['shotgun', 'projectile'], requires: ['path_slug'], path: 'slug' }),
  shot({ id: 'slug_deepen2', name: '爆裂独头', desc: '独头弹与霰弹命中后产生范围溅射，获得贴脸击退；伤害基础增幅 +8%', icon: '💥', color: '#fed7aa', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['shotgun', 'aoe'], requires: ['path_slug'], path: 'slug' }),

  // 路线 D：泵动流（pump path）—— 攻速与连射维度
  shot({ id: 'path_pump', name: '液压泵组', desc: '解锁泵动流：射速基础增幅 +35%', icon: '⏫', color: '#fdba74', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['shotgun', 'rate'], path: 'pump' }),
  shot({ id: 'pump_deepen1', name: '双管连发', desc: '每次开火同时额外射出 1 轮弹丸（普通弹丸基础伤害的 70%，散布更大）', icon: '✕2', color: '#fdba74', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['shotgun', 'rate', 'ballistic'], requires: ['path_pump'], path: 'pump' }),
  shot({ id: 'pump_deepen2', name: '过载泵机', desc: '射速基础增幅 +30%，移动速度 +15%', icon: '⚙', color: '#fdba74', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['shotgun', 'rate', 'mobility'], requires: ['path_pump'], path: 'pump' }),

  // ========== 激光路线：4 根节点 + 深化 ==========
  // 路线 A：分光流（prism path）—— 多道光束
  laser({ id: 'path_prism', name: '棱镜分光', desc: '解锁分光流：光束 +1 道，单道伤害系数降低 25%', icon: '🔷', color: '#a78bfa', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['laser', 'aoe'], path: 'prism' }),
  laser({ id: 'prism_deepen1', name: '三棱折射', desc: '光束 +1 道，扇形张角扩大', icon: '✕3', color: '#a78bfa', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['laser', 'aoe'], requires: ['path_prism'], path: 'prism' }),
  laser({ id: 'prism_deepen2', name: '全向棱镜', desc: '光束 +2 道，单道伤害系数设为 95%', icon: '✕5', color: '#a78bfa', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['laser', 'aoe'], requires: ['path_prism'], path: 'prism' }),

  // 路线 B：持续流（sustain path）—— 光束时长
  laser({ id: 'path_sustain', name: '持续过载', desc: '解锁持续流：光束持续时间 +80%，后摇 -25%', icon: '∞', color: '#c4b5fd', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['laser', 'rate'], path: 'sustain' }),
  laser({ id: 'sustain_deepen1', name: '无限循环', desc: '光束时长再 +60%，开火期间保留 68% 移速（原为 45%）', icon: '∞', color: '#c4b5fd', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['laser', 'mobility'], requires: ['path_sustain'], path: 'sustain' }),
  laser({ id: 'sustain_deepen2', name: '热能回收', desc: '光束结束时按命中次数回复生命与大招充能', icon: '♻', color: '#c4b5fd', rarity: 'epic', max: 1, cat: 'defense', layer: 'deepen', tags: ['laser', 'sustain'], requires: ['path_sustain'], path: 'sustain' }),

  // 路线 C：灼烧流（focus path）—— 同目标叠伤
  laser({ id: 'path_focus', name: '聚焦灼烧', desc: '光束每次连续命中同一目标，伤害加成 +6 个百分点（上限 +120%）；满层额外伤害 +25%，换目标重置', icon: '🎯', color: '#f0abfc', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['laser', 'execute'], path: 'focus' }),
  laser({ id: 'focus_deepen1', name: '熔穿协议', desc: '聚焦伤害叠加上限提升至 +220%（保留满层额外 25% 伤害加成）', icon: '🫠', color: '#f0abfc', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['laser', 'execute'], requires: ['path_focus'], path: 'focus' }),
  laser({ id: 'focus_deepen2', name: '余烬引爆', desc: '满层聚焦命中时按暴击、减伤前伤害预判击杀，满足条件则引发大范围爆炸', icon: '💣', color: '#f0abfc', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['laser', 'aoe'], requires: ['path_focus'], path: 'focus' }),

  // 路线 D：高频流（tick path）—— 伤害判定频率
  laser({ id: 'path_tick', name: '高频脉冲', desc: '解锁高频流：光束伤害判定频率 +70%', icon: '⏱', color: '#67e8f9', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['laser', 'rate'], path: 'tick' }),
  laser({ id: 'tick_deepen1', name: '谐振脉冲', desc: '判定频率再 +50%，光束暴击率 +12 个百分点', icon: '〰', color: '#67e8f9', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['laser', 'crit'], requires: ['path_tick'], path: 'tick' }),
  laser({ id: 'tick_deepen2', name: '相位切割', desc: '光束获得穿透，可同时切割一条直线上的所有敌人', icon: '🗡', color: '#67e8f9', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['laser', 'projectile'], requires: ['path_tick'], path: 'tick' }),

  // ========== 步枪路线：4 根节点 + 深化 ==========
  // 路线 A：追踪流（guided path）
  rifle({ id: 'path_guided', name: '制导核心', desc: '子弹在飞行前 0.4 秒修正弹道，命中后停止制导；伤害降低 12%', icon: '🎯', color: '#f0abfc', rarity: 'rare', max: 1, cat: 'tech', layer: 'root', tags: ['rifle', 'projectile', 'control'], path: 'guided' }),
  rifle({ id: 'guided_deepen1', name: '猎杀号令', desc: '击杀有 32% 概率生成直线追猎弹（普通敌人 1 枚、精英 2 枚、首领 4 枚）', icon: '👁', color: '#f0abfc', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['rifle', 'projectile'], requires: ['path_guided'], path: 'guided' }),
  rifle({ id: 'guided_deepen2', name: '智能弹药', desc: '制导时长提升至 0.72 秒，转向速度 +40%，伤害基础增幅 +14%', icon: '🚀', color: '#f0abfc', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['rifle', 'projectile'], requires: ['path_guided'], path: 'guided' }),

  // 路线 B：连锁流（chain path）
  rifle({ id: 'path_chain', name: '连锁闪电', desc: '解锁连锁流：命中后电弧跳跃 2 次', icon: '↯', color: '#67e8f9', rarity: 'rare', max: 1, cat: 'tech', layer: 'root', tags: ['rifle', 'projectile', 'control'], path: 'chain' }),
  rifle({ id: 'chain_deepen1', name: '雷霆放大', desc: '连锁跳跃 +2 次，首跳伤害系数 +16 个百分点（后续每跳仍衰减 20%）', icon: '⚡', color: '#22d3ee', rarity: 'epic', max: 1, cat: 'tech', layer: 'deepen', tags: ['rifle', 'control'], requires: ['path_chain'], path: 'chain' }),
  rifle({ id: 'chain_deepen2', name: '雷暴领域', desc: '连锁跳跃 +1 次，首跳伤害系数 +8 个百分点；命中减速 25%，持续 1.2 秒', icon: '🌩', color: '#22d3ee', rarity: 'epic', max: 1, cat: 'tech', layer: 'deepen', tags: ['rifle', 'control'], requires: ['path_chain'], path: 'chain' }),

  // 路线 C：弹射流（ricochet path）
  rifle({ id: 'path_ricochet', name: '弹射矩阵', desc: '解锁弹射流：子弹碰壁弹射上限设为 2 次，伤害基础增幅 +15%', icon: '↗', color: '#93c5fd', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['rifle', 'ballistic'], path: 'ricochet' }),
  rifle({ id: 'ricochet_deepen1', name: '穿甲弹射', desc: '子弹穿透次数 +2，可额外命中 2 名敌人', icon: '🗡', color: '#93c5fd', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['rifle', 'projectile'], requires: ['path_ricochet'], path: 'ricochet' }),
  rifle({ id: 'ricochet_deepen2', name: '共振弹射', desc: '碰壁弹射上限提升至 4 次，伤害基础增幅 +10%（不随弹射次数叠加）', icon: '📈', color: '#93c5fd', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['rifle', 'ballistic'], requires: ['path_ricochet'], path: 'ricochet' }),

  // 路线 D：射速流（rate path）
  rifle({ id: 'path_rate', name: '极速枪机', desc: '解锁射速流：射速基础增幅 +30%，弹丸速度 +20%', icon: '⏩', color: '#67e8f9', rarity: 'rare', max: 1, cat: 'attack', layer: 'root', tags: ['rifle', 'rate', 'projectile'], path: 'rate' }),
  rifle({ id: 'rate_deepen1', name: '超频射击', desc: '射速基础增幅 +20%；连续命中同一敌人时，每次命中叠加 10% 子弹伤害加成，最多 +80%，换目标重置', icon: '📈', color: '#67e8f9', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['rifle', 'rate'], requires: ['path_rate'], path: 'rate' }),
  rifle({ id: 'rate_deepen2', name: '连射爆发', desc: '暴击率 +15 个百分点，每 3 次射击的第 3 次必定暴击', icon: '‼', color: '#67e8f9', rarity: 'epic', max: 1, cat: 'attack', layer: 'deepen', tags: ['rifle', 'crit'], requires: ['path_rate'], path: 'rate' }),

  // ========== 无限成长兜底 ==========
  u({ id: 'veteran', name: '深渊老兵', desc: '基础增幅：伤害 +12%、攻击频率 +6%、移速 +4%（后续每层增幅递减 15%）；最大生命 +8，回复 16 生命', icon: '★', color: '#ffd166', rarity: 'epic', max: 999, cat: 'attack', layer: 'universal', tags: ['tech'] }),
];

export const UPGRADE_MAP: Record<string, Upgrade> = Object.fromEntries(UPGRADES.map((u) => [u.id, u]));

/** 按路线分组，用于 UI 显示 */
export function getUpgradesByPath(path: string): Upgrade[] {
  return UPGRADES.filter((u) => u.path === path);
}
