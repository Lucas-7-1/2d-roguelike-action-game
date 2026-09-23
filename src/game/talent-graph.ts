import { UPGRADE_MAP } from './upgrades';
import type { WeaponKind } from './weapons';

export interface TalentNode {
  id: string;
  name: string;
  icon: string;
  desc: string;
  tier: 'minor' | 'major' | 'keystone';
  ring: number;
  angle: number;
  connections: string[];
  requires: string[];
  anyOf?: string[];
  classStart?: string[];
  weaponAffinity?: WeaponKind[];
  color?: string;
}

export const TALENT_ROOT_ID = 't_origin';
export const TALENT_RING_STEP = 100;
const TAU = Math.PI * 2;
const nodes: TalentNode[] = [];

type Draft = Omit<TalentNode, 'connections' | 'requires'> & { requires?: string[] };
function add(node: Draft) {
  nodes.push({ requires: [TALENT_ROOT_ID], ...node, connections: [] });
}

function fromUpgrade(id: string, ring: number, angle: number, requires: string[]) {
  const u = UPGRADE_MAP[id];
  add({ id, name: u.name, icon: u.icon, desc: u.desc, tier: 'major', ring, angle,
    color: u.color, weaponAffinity: u.weapons, requires });
}

add({ id: TALENT_ROOT_ID, name: '起源核心', icon: 'origin', desc: '生命上限 +5，开局自动点亮。',
  tier: 'major', ring: 0, angle: 0, color: '#e2e8f0', requires: [] });

const common = ['hp', 't_hp1', 'perfect', 't_speed1', 'speed', 'orbit', 't_crit1', 'timewarp', 'overcharge', 'aura', 't_sustain1'];
const minor = {
  t_hp1: { name: '强化装甲', desc: '生命上限 +8 并立即回复', color: '#fb7185' },
  t_speed1: { name: '轻量支架', desc: '移动速度 +3%', color: '#facc15' },
  t_crit1: { name: '瞄准辅助', desc: '暴击率 +3 个百分点', color: '#fca5a5' },
  t_sustain1: { name: '循环滤膜', desc: '命中伤害的 2% 转化为生命；单次总吸血不超过生命上限的 5%。', color: '#f472b6' },
};
const classStart: Record<string, string[]> = {
  hp: ['blade'], t_hp1: ['fortress'], t_speed1: ['arsenal'], t_crit1: ['ranger'],
  overcharge: ['prism'], t_sustain1: ['shadow'], timewarp: ['sage'], speed: ['gambler'],
};
common.forEach((id, i) => {
  const angle = -Math.PI / 2 + i * TAU / common.length;
  if (id in minor) {
    add({ id, ...minor[id as keyof typeof minor], icon: id, tier: 'minor', ring: 1.25, angle });
  } else {
    fromUpgrade(id, 1.25, angle, [TALENT_ROOT_ID]);
  }
  nodes[nodes.length - 1].classStart = classStart[id];
});

export const WEAPON_ROUTES: Record<WeaponKind, string[][]> = {
  melee: [
    ['path_tempo', 'tempo_deepen1', 'tempo_deepen2'],
    ['path_guard', 'guard_deepen1', 'guard_deepen2'],
    ['path_multistrike', 'strike_deepen1', 'strike_deepen2'],
    ['path_vampire', 'vampire_deepen1', 'vampire_deepen2'],
    ['path_dash', 'dash_deepen1', 'dash_deepen2'],
  ],
  shotgun: [
    ['path_barrage', 'barrage_deepen1', 'barrage_deepen2'],
    ['path_pump', 'pump_deepen1', 'pump_deepen2'],
    ['path_pointblank', 'pointblank_deepen1', 'pointblank_deepen2'],
    ['path_slug', 'slug_deepen1', 'slug_deepen2'],
  ],
  rifle: [
    ['path_rate', 'rate_deepen1', 'rate_deepen2'],
    ['path_ricochet', 'ricochet_deepen1', 'ricochet_deepen2'],
    ['path_chain', 'chain_deepen1', 'chain_deepen2'],
    ['path_guided', 'guided_deepen1', 'guided_deepen2'],
  ],
  laser: [
    ['path_prism', 'prism_deepen1', 'prism_deepen2'],
    ['path_tick', 'tick_deepen1', 'tick_deepen2'],
    ['path_focus', 'focus_deepen1', 'focus_deepen2'],
    ['path_sustain', 'sustain_deepen1', 'sustain_deepen2'],
  ],
};

export const WEAPON_KEYSTONES: Record<WeaponKind, string> = {
  melee: 't_key_blade', shotgun: 't_key_shot', rifle: 't_key_rifle', laser: 't_key_laser',
};
const keystones = {
  melee: { name: '无尽刃舞', desc: '追加挥砍 +1；攻击频率基础增幅 +15%。', color: '#34d399' },
  shotgun: { name: '霰弹风暴', desc: '每轮霰射弹丸 +3，散布缩小 15%。', color: '#fb923c' },
  rifle: { name: '弹道奇点', desc: '弹丸穿透 +2；全伤害基础增幅 +20%。', color: '#38bdf8' },
  laser: { name: '恒星熔炉', desc: '光束 +1 道，光束持续时间 +30%。', color: '#a78bfa' },
};

for (const kind of Object.keys(WEAPON_ROUTES) as WeaponKind[]) {
  const routes = WEAPON_ROUTES[kind];
  routes.forEach((route, i) => {
    const angle = -Math.PI / 2 + i * TAU / routes.length;
    route.forEach((id, stage) => fromUpgrade(id, 2.5 + stage, angle, [stage ? route[stage - 1] : TALENT_ROOT_ID]));
  });
  add({ id: WEAPON_KEYSTONES[kind], ...keystones[kind], icon: kind, tier: 'keystone',
    ring: 4.4, angle: -Math.PI / 2 + Math.PI / routes.length, requires: [],
    anyOf: routes.map(route => route[2]), weaponAffinity: [kind] });
}

add({ id: 't_key_universal', name: '万象共鸣', icon: 'orbit',
  desc: '环绕光刃 +1，灼热光环 +1，生命上限 +20 并立即回复。',
  tier: 'keystone', ring: 4.4, angle: Math.PI * 0.75, color: '#e2e8f0',
  requires: [], anyOf: Object.values(WEAPON_KEYSTONES) });
add({ id: 't_key_glass', name: '玻璃大炮', icon: 'crit',
  desc: '全伤害基础增幅 +35%，生命上限 -20（最低保留 30）。',
  tier: 'keystone', ring: 4.4, angle: Math.PI * 1.25, color: '#fb7185',
  requires: [], anyOf: Object.values(WEAPON_KEYSTONES) });

export const TALENT_NODES = nodes;
export const TALENT_MAP: Record<string, TalentNode> = Object.fromEntries(nodes.map(node => [node.id, node]));

for (const node of nodes) {
  for (const parent of [...node.requires, ...(node.anyOf ?? [])]) {
    node.connections.push(parent);
    TALENT_MAP[parent].connections.push(node.id);
  }
}

export function supportsWeapon(node: TalentNode, weapon: WeaponKind): boolean {
  return !node.weaponAffinity || node.weaponAffinity.includes(weapon);
}

export function getTalentNodes(weapon: WeaponKind): TalentNode[] {
  const step = TAU / WEAPON_ROUTES[weapon].length;
  return nodes.filter(node => supportsWeapon(node, weapon)).map(node => {
    const gap = node.id === 't_key_universal' ? 1 : node.id === 't_key_glass' ? 2 : 0;
    return node.tier === 'keystone' ? { ...node, angle: -Math.PI / 2 + step * (gap + 0.5) } : node;
  });
}

export function talentCost(node: TalentNode): number {
  return node.tier === 'keystone' ? 2 : 1;
}

export function canUnlock(nodeId: string, unlocked: Set<string>, weapon: WeaponKind): boolean {
  const node = TALENT_MAP[nodeId];
  if (!node || nodeId === TALENT_ROOT_ID || unlocked.has(nodeId) || !supportsWeapon(node, weapon)) return false;
  if (!node.requires.every(id => unlocked.has(id))) return false;
  return !node.anyOf || node.anyOf.some(id => unlocked.has(id) && supportsWeapon(TALENT_MAP[id], weapon));
}
